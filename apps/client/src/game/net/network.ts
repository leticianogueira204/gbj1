/**
 * Conexão multiplayer (Colyseus). Envia o movimento local a 15 Hz e mantém um mapa de
 * jogadores e veículos remotos com buffer de interpolação.
 */
import { Client, getStateCallbacks, type Room } from 'colyseus.js';
import { ROOM_NAME, CLIENT_SEND_HZ, ACHIEVEMENTS, POIS, itemById, missionById, type ClientMsg, type ServerMsg } from '@gbj/shared';
import { enterInterior } from '../Director';
import { WS_URL } from '../../lib/api';
import { useGame, local, playEmote } from '../../state/store';
import { sfx } from '../../audio/audio';

export interface Snapshot { t: number; x: number; y: number; z: number; ry: number }

export interface RemotePlayer {
  sessionId: string;
  id: string;
  name: string;
  character: string;
  role: string;
  appearance: string;
  level: number;
  anim: string;
  mode: string;
  vehicleId: string;
  interior: string;
  online: boolean;
  emoji: string;
  buf: Snapshot[];
}

export interface RemoteVehicle {
  id: string;
  model: string;
  color: string;
  wheels: string;
  owner: string;
  driver: string;
  damage: number;
  buf: Snapshot[];
}

export const remotePlayers = new Map<string, RemotePlayer>();
export const vehicles = new Map<string, RemoteVehicle>();
const vehicleListeners = new Set<() => void>();
export const onVehiclesChanged = (fn: () => void) => {
  vehicleListeners.add(fn);
  return () => vehicleListeners.delete(fn);
};

let client: Client | null = null;
let room: Room | null = null;
let sendTimer: number | undefined;
let reconnecting = false;
/** só envia movimentos depois de receber a própria posição do servidor */
let positioned = false;
/** último nível já comemorado na tela (evita comemorar duas vezes o mesmo nível) */
let celebratedLevel = 0;

export const getRoom = () => room;
export const mySessionId = () => room?.sessionId ?? '';

export function send(msg: ClientMsg) {
  if (!room) {
    useGame.getState().notify('warn', 'Sem conexão com o servidor. Tentando reconectar...');
    return;
  }
  const { t, ...rest } = msg as any;
  room.send(t, rest);
}

const bump = () => useGame.setState((s) => ({ playersVersion: s.playersVersion + 1 }));

function pushSnap(buf: Snapshot[], s: Omit<Snapshot, 't'>) {
  buf.push({ t: performance.now(), ...s });
  if (buf.length > 20) buf.shift();
}

function wire(r: Room) {
  room = r;
  const g = useGame.getState;
  remotePlayers.clear();
  vehicles.clear();

  r.onMessage('save', (m: Extract<ServerMsg, { t: 'save' }>) => {
    const prev = g().save;
    // subiu de nível por qualquer motivo (trabalho, minigame...): comemora uma vez por nível
    if (prev && prev.userId === m.save.userId && m.save.level > prev.level && m.save.level > celebratedLevel) {
      celebratedLevel = m.save.level;
      g().celebrate({ kind: 'level', title: `Nível ${m.save.level}!`, subtitle: 'Você está ficando cada vez mais forte' });
    }
    if (!prev || prev.userId !== m.save.userId) celebratedLevel = m.save.level;
    useGame.setState({ save: m.save });
    // retoma a missão acompanhada: a guardada neste aparelho, se ainda ativa, senão a primeira em andamento
    const tracked = g().trackedMission;
    if (!tracked || m.save.missions[tracked]?.status !== 'active') {
      const active = Object.entries(m.save.missions).find(([, p]) => p.status === 'active')?.[0] ?? null;
      if (active !== tracked) g().set({ trackedMission: active });
    }
  });
  r.onMessage('notify', (m: Extract<ServerMsg, { t: 'notify' }>) => {
    g().notify(m.kind, m.text);
    if (m.kind === 'error' || m.kind === 'warn') sfx('error');
    else if (m.kind === 'success') sfx('notify');
  });
  r.onMessage('tx', (m: Extract<ServerMsg, { t: 'tx' }>) => {
    const save = g().save;
    if (save) useGame.setState({ save: { ...save, balance: m.balance } });
    sfx(m.tx.amount > 0 ? 'coin' : 'buy');
  });
  r.onMessage('chat', (m: Extract<ServerMsg, { t: 'chat' }>) => {
    const s = g();
    useGame.setState({ chat: [...s.chat.slice(-99), m], unreadChat: s.menu === 'friends' ? 0 : s.unreadChat + 1 });
    sfx('chat');
  });
  r.onMessage('mission:update', (m: Extract<ServerMsg, { t: 'mission:update' }>) => {
    const save = g().save;
    if (save) useGame.setState({ save: { ...save, missions: { ...save.missions, [m.id]: m.progress } } });
  });
  r.onMessage('mission:done', (m: Extract<ServerMsg, { t: 'mission:done' }>) => {
    const mission = missionById(m.id);
    playEmote('celebrate', 2400);
    const extra = m.reward.achievement ? `Conquista: ${ACHIEVEMENTS[m.reward.achievement]?.name ?? m.reward.achievement}` : m.reward.items?.length ? `Ganhou: ${m.reward.items.map((i) => itemById(i)?.name ?? i).join(', ')}` : undefined;
    g().celebrate({ kind: 'mission', title: mission?.name ?? m.id, subtitle: 'Missão concluída!', money: m.reward.money, xp: m.reward.xp, extra });
    if (m.levelUp && m.levelUp > celebratedLevel) {
      celebratedLevel = m.levelUp;
      g().celebrate({ kind: 'level', title: `Nível ${m.levelUp}!`, subtitle: 'Você está ficando cada vez mais forte' });
    }
    if (mission?.cutscene?.length) useGame.setState({ cutscene: { title: mission.name, lines: mission.cutscene } });
    if (g().trackedMission === m.id) g().set({ trackedMission: null });
  });
  r.onMessage('home:list', (m: Extract<ServerMsg, { t: 'home:list' }>) => useGame.setState({ homeList: m.homes }));
  r.onMessage('home:visit', (m: Extract<ServerMsg, { t: 'home:visit' }>) => {
    const home = POIS.find((p) => p.kind === 'home');
    if (!home) return;
    useGame.setState({ homeVisit: { owner: m.owner, name: m.name, character: m.character, decor: m.decor }, menu: null });
    enterInterior(home.id);
    g().notify('success', `🏠 Bem-vindo à casa de ${m.name}!`);
  });
  r.onMessage('correct', (m: Extract<ServerMsg, { t: 'correct' }>) => {
    local.teleport = { x: m.x, y: m.y + 0.5, z: m.z };
    const travel = /viagem/i.test(m.reason);
    g().notify(travel ? 'success' : 'warn', m.reason);
    if (travel) sfx('whoosh');
  });

  const $: any = getStateCallbacks(r);
  const st: any = $(r.state);
  st.players.onAdd((p: any, sid: string) => {
    if (sid === r.sessionId) {
      // posição salva: aplica já, para não enviar a posição padrão antes do jogador aparecer
      local.x = p.x; local.y = p.y + 1; local.z = p.z;
      local.teleport = { x: p.x, y: p.y + 1, z: p.z };
      local.ry = p.ry;
      positioned = true;
      return;
    }
    const rp: RemotePlayer = {
      sessionId: sid, id: p.id, name: p.name, character: p.character, role: p.role, appearance: p.appearance, level: p.level,
      anim: p.anim, mode: p.mode, vehicleId: p.vehicleId, interior: p.interior, online: p.online, emoji: p.emoji, buf: [],
    };
    pushSnap(rp.buf, p);
    remotePlayers.set(sid, rp);
    $(p).onChange(() => {
      Object.assign(rp, { name: p.name, appearance: p.appearance, level: p.level, anim: p.anim, mode: p.mode, vehicleId: p.vehicleId, interior: p.interior, online: p.online, emoji: p.emoji });
      pushSnap(rp.buf, p);
    });
    bump();
  });
  st.players.onRemove((_p: any, sid: string) => {
    remotePlayers.delete(sid);
    bump();
  });
  st.vehicles.onAdd((v: any, id: string) => {
    const rv: RemoteVehicle = { id, model: v.model, color: v.color, wheels: v.wheels, owner: v.owner, driver: v.driver, damage: v.damage, buf: [] };
    pushSnap(rv.buf, v);
    vehicles.set(id, rv);
    $(v).onChange(() => {
      const changedLook = rv.color !== v.color || rv.wheels !== v.wheels || rv.damage !== v.damage || rv.driver !== v.driver;
      Object.assign(rv, { color: v.color, wheels: v.wheels, driver: v.driver, damage: v.damage });
      pushSnap(rv.buf, v);
      if (changedLook) vehicleListeners.forEach((f) => f());
    });
    vehicleListeners.forEach((f) => f());
  });
  st.vehicles.onRemove((_v: any, id: string) => {
    vehicles.delete(id);
    vehicleListeners.forEach((f) => f());
  });
  st.listen('timeOfDay', (v: number) => useGame.setState({ timeOfDay: v }));
  st.listen('weather', (v: string) => useGame.setState({ weather: v }));

  r.onLeave((code) => {
    if (room !== r) return; // sala antiga (ex.: substituída por outra conexão)
    room = null;
    useGame.setState({ connected: false });
    if (code === 4000 || code === 1000) return; // saída voluntária
    tryReconnect(r.reconnectionToken);
  });

  window.clearInterval(sendTimer);
  positioned = false;
  sendTimer = window.setInterval(() => {
    if (!room || !positioned) return;
    room.send('move', {
      d: {
        x: round(local.x), y: round(local.y), z: round(local.z), ry: round(local.ry), vx: 0, vz: 0,
        anim: local.anim, mode: local.mode, vehicleId: local.vehicleId || undefined, interior: useGame.getState().interior,
      },
    });
  }, 1000 / CLIENT_SEND_HZ);
  useGame.setState({ connected: true });
}

const round = (n: number) => Math.round(n * 100) / 100;

async function tryReconnect(token: string) {
  if (reconnecting || !client) return;
  reconnecting = true;
  const g = useGame.getState();
  g.notify('warn', 'Conexão perdida. Reconectando...');
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 1500 + i * 500));
    try {
      const r = await client.reconnect(token);
      wire(r);
      g.notify('success', 'Reconectado!');
      reconnecting = false;
      return;
    } catch {
      // a janela de 60 s pode ter expirado: entra de novo normalmente
      if (i >= 3) {
        try {
          await connect();
          reconnecting = false;
          return;
        } catch {
          /* tenta de novo */
        }
      }
    }
  }
  reconnecting = false;
  g.notify('error', 'Não foi possível reconectar. Verifique sua internet.');
}

let connecting: Promise<Room> | null = null;
/** Entra no mundo. Chamadas simultâneas compartilham a mesma conexão. */
export function connect(): Promise<Room> {
  if (room) return Promise.resolve(room);
  if (connecting) return connecting;
  const s = useGame.getState().session;
  if (!s) return Promise.reject(new Error('Sem sessão'));
  client = new Client(WS_URL);
  connecting = client
    .joinOrCreate(ROOM_NAME, { token: s.token, groupId: s.user.groupId })
    .then((r) => { wire(r); return r; })
    .finally(() => { connecting = null; });
  return connecting;
}

export async function disconnect() {
  window.clearInterval(sendTimer);
  const r = room;
  room = null;
  await r?.leave(true).catch(() => {});
  remotePlayers.clear();
  vehicles.clear();
}

/** Interpola um buffer de snapshots com 100 ms de atraso. */
export function sample(buf: Snapshot[], delay = 100): Snapshot | null {
  if (!buf.length) return null;
  const t = performance.now() - delay;
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1];
    const b = buf[i];
    if (a.t <= t && t <= b.t) {
      const k = (t - a.t) / Math.max(1, b.t - a.t);
      let dr = b.ry - a.ry;
      while (dr > Math.PI) dr -= Math.PI * 2;
      while (dr < -Math.PI) dr += Math.PI * 2;
      return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, ry: a.ry + dr * k };
    }
  }
  return buf[buf.length - 1];
}

/** id da missão + etapa: atalho para enviar progresso */
export function missionStep(id: string, step: string, data?: { index?: number; answer?: string; score?: number }) {
  send({ t: 'mission:step', id, step, data });
}
