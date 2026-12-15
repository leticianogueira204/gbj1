/**
 * Teste de integração real: servidor HTTP + Colyseus + FileStore em disco,
 * com 3 jogadores simultâneos, visitante, reconexão e persistência após reinício.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, type Room } from 'colyseus.js';
import { FileStore } from '../src/persistence/fileStore';
import { startServer } from '../src/app';
import { STARTING_BALANCE, NPCS, missionById, type PlayerSave } from '@gbj/shared';

const dir = mkdtempSync(join(tmpdir(), 'gbj-test-'));
process.env.ADMIN_BOOTSTRAP_PASSWORD = 'admin-secret-123';
let port = 0;
let srv: Awaited<ReturnType<typeof startServer>>;
const base = () => `http://localhost:${port}/api`;

async function api(path: string, body?: unknown, token?: string, method = body ? 'POST' : 'GET') {
  const r = await fetch(base() + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: (await r.json()) as any };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor<T>(fn: () => T | undefined, ms = 3000): Promise<T> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(25);
  }
  throw new Error('timeout');
}

interface Player { token: string; groupId: string; room: Room; client: Client; save?: PlayerSave; notes: string[]; chats: string[] }

async function joinWorld(username: string, password: string): Promise<Player> {
  const login = await api('/auth/login', { username, password });
  expect(login.status).toBe(200);
  const client = new Client(`ws://localhost:${port}`);
  const room = await client.joinOrCreate('world', { token: login.json.token, groupId: login.json.user.groupId });
  const p: Player = { token: login.json.token, groupId: login.json.user.groupId, room, client, notes: [], chats: [] };
  room.onMessage('save', (m) => (p.save = m.save));
  room.onMessage('notify', (m) => p.notes.push(m.text));
  room.onMessage('chat', (m) => p.chats.push(m.text));
  room.onMessage('*', () => {});
  await waitFor(() => p.save);
  return p;
}

let adminToken = '';
const players: Player[] = [];

beforeAll(async () => {
  srv = await startServer({ port: 0 + 25670 + Math.floor(Math.random() * 1000), store: new FileStore(dir) });
  port = srv.port;
  const a = await api('/auth/login', { username: 'admin', password: 'admin-secret-123' });
  adminToken = a.json.token;
  for (const [u, c] of [['gui', 'g'], ['beto', 'b'], ['juca', 'j']] as const) {
    const r = await api('/admin/users', { username: u, password: 'senha123', displayName: u.toUpperCase(), character: c, guardianName: 'Responsável' }, adminToken);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
  }
});

afterAll(async () => {
  for (const p of players) await p.room.leave().catch(() => {});
  await srv.gameServer.gracefullyShutdown(false).catch(() => {});
});

describe('autenticação', () => {
  it('rejeita senha errada e protege rotas de admin', async () => {
    expect((await api('/auth/login', { username: 'gui', password: 'errada' })).status).toBe(401);
    const g = await api('/auth/login', { username: 'gui', password: 'senha123' });
    expect((await api('/admin/players', undefined, g.json.token)).status).toBe(403);
    expect((await api('/me', undefined, 'token-falso')).status).toBe(401);
  });
  it('não aceita token na sala sem assinatura válida', async () => {
    const c = new Client(`ws://localhost:${port}`);
    await expect(c.joinOrCreate('world', { token: 'x', groupId: 'y' })).rejects.toBeTruthy();
  });
});

describe('multiplayer com 3 jogadores', () => {
  it('os três entram na mesma sala e veem uns aos outros', async () => {
    for (const u of ['gui', 'beto', 'juca']) players.push(await joinWorld(u, 'senha123'));
    const ids = new Set(players.map((p) => p.room.roomId));
    expect(ids.size).toBe(1);
    await waitFor(() => (players[0].room.state as any).players.size === 3 || undefined);
    expect(players.every((p) => p.save!.balance === STARTING_BALANCE)).toBe(true);
  });

  it('sincroniza posição dentro do limite de velocidade', async () => {
    const [g, b] = players;
    const me = (g.room.state as any).players.get(g.room.sessionId);
    const x0 = me.x, z0 = me.z;
    for (let i = 1; i <= 5; i++) {
      g.room.send('move', { d: { x: x0 + i * 0.5, y: 1, z: z0, ry: 0, vx: 0, vz: 0, anim: 'walk', mode: 'foot' } });
      await sleep(70);
    }
    const seen = await waitFor(() => {
      const other = (b.room.state as any).players.get(g.room.sessionId);
      return other && Math.abs(other.x - (x0 + 2.5)) < 0.01 ? other : undefined;
    });
    expect(seen.anim).toBe('walk');
  });

  it('servidor corrige teletransporte e região bloqueada', async () => {
    const [g] = players;
    let corrected = 0;
    g.room.onMessage('correct', () => corrected++);
    const me = (g.room.state as any).players.get(g.room.sessionId);
    for (let i = 0; i < 4; i++) {
      g.room.send('move', { d: { x: me.x + 300, y: 1, z: me.z, ry: 0, vx: 0, vz: 0, anim: 'run', mode: 'foot' } });
      await sleep(60);
    }
    await waitFor(() => corrected > 0 || undefined);
    expect(Math.abs(me.x) < 300).toBe(true);
  });

  it('chat privado filtra conteúdo e entrega aos amigos', async () => {
    const [g, b, j] = players;
    g.room.send('chat', { text: 'bora na praia!' });
    await waitFor(() => b.chats.includes('bora na praia!') || undefined);
    expect(j.chats).toContain('bora na praia!');
    await sleep(1100);
    g.room.send('chat', { text: 'meu zap 21 99999 8888' });
    await waitFor(() => g.notes.some((n) => /telefone/.test(n)) || undefined);
  });
});

describe('economia validada no servidor', () => {
  it('compra item, debita, e impede saldo negativo', async () => {
    const [, b] = players;
    b.room.send('buy:item', { id: 'cap-red' });
    await waitFor(() => (b.save!.inventory.includes('cap-red') ? true : undefined));
    expect(b.save!.balance).toBe(STARTING_BALANCE - 90);
    b.room.send('buy:vehicle', { id: 'car-tubarao' }); // nível insuficiente
    await waitFor(() => b.notes.some((n) => /nível/.test(n)) || undefined);
    b.room.send('buy:vehicle', { id: 'car-praiano' }); // 4200 > saldo
    await waitFor(() => b.notes.some((n) => /Saldo insuficiente/.test(n)) || undefined);
    expect(b.save!.balance).toBe(STARTING_BALANCE - 90);
    b.room.send('equip', { appearance: { hat: 'cap-red' } });
    b.room.send('equip', { appearance: { glasses: 'glasses-sun' } }); // não possui
    await waitFor(() => b.notes.some((n) => /não possui/.test(n)) || undefined);
    await waitFor(() => (b.save!.appearance.hat === 'cap-red' ? true : undefined));
    const tx = await api('/me/transactions', undefined, b.token);
    expect(tx.json.transactions[0].amount).toBe(-90);
  });
});

describe('missões', () => {
  it('M01 exige ir até o porteiro e entrar no condomínio', async () => {
    const [, , j] = players;
    j.room.send('mission:start', { id: 'M01' });
    await waitFor(() => (j.save ? true : undefined));
    // longe do NPC: falha
    j.room.send('mission:step', { id: 'M01', step: 'm01-a' });
    await waitFor(() => j.notes.some((n) => /Chegue perto/.test(n)) || undefined);
    // caminha até o porteiro em passos válidos
    const npc = NPCS.find((n) => n.id === 'jorge')!;
    const me = (j.room.state as any).players.get(j.room.sessionId);
    let x = me.x, z = me.z;
    while (Math.hypot(npc.x - x, npc.z - z) > 2) {
      const d = Math.hypot(npc.x - x, npc.z - z);
      const step = Math.min(d, 0.6);
      x += ((npc.x - x) / d) * step;
      z += ((npc.z - z) / d) * step;
      j.room.send('move', { d: { x, y: 1, z, ry: 0, vx: 0, vz: 0, anim: 'run', mode: 'foot' } });
      await sleep(55);
    }
    await sleep(150);
    j.room.send('mission:step', { id: 'M01', step: 'm01-a' });
    j.room.send('move', { d: { x, y: 1, z, ry: 0, vx: 0, vz: 0, anim: 'idle', mode: 'foot', interior: 'condo' } });
    await sleep(150);
    j.room.send('mission:step', { id: 'M01', step: 'm01-b' });
    await waitFor(() => (j.save?.missions.M01?.status === 'done' ? true : undefined), 4000);
    expect(j.save!.balance).toBe(STARTING_BALANCE + missionById('M01')!.reward.money);
    expect(j.save!.xp).toBe(50);
  });
  it('não deixa começar missão bloqueada', async () => {
    const [g] = players;
    g.room.send('mission:start', { id: 'M06' });
    await waitFor(() => g.notes.some((n) => /bloqueada/.test(n)) || undefined);
  });
});

describe('visitante', () => {
  it('entra com convite, não recebe chat privado e não pode comprar', async () => {
    const inv = await api('/admin/invites', { hours: 1 }, adminToken);
    const v = await api('/auth/visitor', { code: inv.json.invite.code, nickname: 'Primo' });
    expect(v.status).toBe(200);
    expect((await api('/auth/visitor', { code: inv.json.invite.code, nickname: 'Outro' })).status).toBe(403); // uso único
    const c = new Client(`ws://localhost:${port}`);
    const room = await c.joinOrCreate('world', { token: v.json.token, groupId: v.json.user.groupId });
    const chats: string[] = [];
    const notes: string[] = [];
    room.onMessage('chat', (m) => chats.push(m.text));
    room.onMessage('notify', (m) => notes.push(m.text));
    room.onMessage('*', () => {});
    expect(room.roomId).toBe(players[0].room.roomId);
    await sleep(1100);
    players[0].room.send('chat', { text: 'segredo dos amigos' });
    await waitFor(() => players[1].chats.includes('segredo dos amigos') || undefined);
    await sleep(200);
    expect(chats).not.toContain('segredo dos amigos');
    room.send('buy:item', { id: 'cap-blue' });
    room.send('chat', { text: 'oi' });
    await waitFor(() => (notes.length >= 2 ? true : undefined));
    expect(notes.join(' ')).toMatch(/Visitantes/);
    expect((await api('/ranking', undefined, v.json.token)).status).toBe(403);
    await room.leave();
  });
});

describe('reconexão e persistência', () => {
  it('jogador que cai pode reconectar e os outros continuam', async () => {
    const [g, b] = players;
    const token = g.room.reconnectionToken;
    const sid = g.room.sessionId;
    (g.room.connection as any).close(); // queda abrupta
    await sleep(300);
    const other = (b.room.state as any).players.get(sid);
    expect(other?.online).toBe(false);
    b.room.send('move', { d: { x: (b.room.state as any).players.get(b.room.sessionId).x + 0.5, y: 1, z: (b.room.state as any).players.get(b.room.sessionId).z, ry: 0, vx: 0, vz: 0, anim: 'walk', mode: 'foot' } });
    const room2 = await g.client.reconnect(token);
    room2.onMessage('*', () => {});
    g.room = room2;
    await waitFor(() => ((b.room.state as any).players.get(sid)?.online ? true : undefined));
  });

  it('dados continuam salvos após reiniciar o servidor', async () => {
    for (const p of players) await p.room.leave();
    players.length = 0;
    await srv.gameServer.gracefullyShutdown(false);
    srv = await startServer({ port: port + 1, store: new FileStore(dir) });
    port = srv.port;
    const b = await api('/auth/login', { username: 'beto', password: 'senha123' });
    const me = await api('/me', undefined, b.json.token);
    expect(me.json.save.inventory).toContain('cap-red');
    expect(me.json.save.balance).toBe(STARTING_BALANCE - 90);
    const j = await api('/auth/login', { username: 'juca', password: 'senha123' });
    const mj = await api('/me', undefined, j.json.token);
    expect(mj.json.save.missions.M01.status).toBe('done');
    const adm = await api('/auth/login', { username: 'admin', password: 'admin-secret-123' });
    const list = await api('/admin/players', undefined, adm.json.token);
    expect(list.json.players.filter((p: any) => p.role === 'player')).toHaveLength(3);
    // reinício exige confirmação
    const target = list.json.players.find((p: any) => p.username === 'juca').id;
    expect((await api(`/admin/users/${target}/reset`, { confirm: 'sim' }, adm.json.token)).status).toBe(400);
    expect((await api(`/admin/users/${target}/reset`, { confirm: 'REINICIAR' }, adm.json.token)).status).toBe(200);
    const after = await api('/me', undefined, j.json.token);
    expect(after.json.save.missions.M01).toBeUndefined();
  });
});
