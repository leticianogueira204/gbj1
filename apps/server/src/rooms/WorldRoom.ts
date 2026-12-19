/**
 * Sala privada do mundo compartilhado. Uma sala por grupo de amigos.
 * Autoritativa para: entrada (token), limites de movimento, veículos, economia, missões, chat.
 */
import { Room, type Client } from '@colyseus/core';
import {
  MAX_SPEED_BY_MODE, WORLD_HALF, isUnlocked, currentChapter, SPAWN, POIS, QUICK_MESSAGES, EMOJIS, vehicleById,
  fineFor, TRAVEL, poiById, type PlayerSave, type ServerMsg, type ClientMsg, type MoveMsg,
} from '@gbj/shared';
import { PlayerState, VehicleState, WorldState } from './schema';
import { verifySession, type SessionClaims } from '../auth/tokens';
import type { Store } from '../persistence/types';
import { GameService, GameError } from '../services/game';
import { filterChat } from '../services/chatFilter';

interface Session {
  claims: SessionClaims;
  save: PlayerSave;
  lastMoveAt: number;
  lastChatAt: number;
  lastSavedAt: number;
  speedStrikes: number;
  speedingSince: number;
}

const WEATHERS = ['sun', 'sun', 'sun', 'clouds', 'rain'] as const;
const LOANER_MODEL = 'car-bolinha';

export class WorldRoom extends Room<WorldState> {
  static store: Store;
  maxClients = 8; // 3 jogadores + admin + visitantes
  autoDispose = true;
  private groupId = '';
  private sessions = new Map<string, Session>(); // por sessionId
  private game!: GameService;

  onCreate(options: { groupId: string }) {
    this.groupId = options.groupId;
    this.game = new GameService(WorldRoom.store);
    this.setState(new WorldState());
    this.setPatchRate(50);

    // relógio do mundo: 1 hora de jogo por minuto real
    this.clock.setInterval(() => {
      this.state.timeOfDay = (this.state.timeOfDay + 1 / 60) % 24;
    }, 1000);
    // clima muda a cada 4 minutos (missões podem forçar tempestade)
    this.clock.setInterval(() => {
      this.state.weather = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
    }, 240_000);
    // salvamento periódico
    this.clock.setInterval(() => this.saveAll(), 30_000);

    this.onMessage('*', (client, type, payload) => this.handle(client, { ...(payload as object), t: type } as ClientMsg));
  }

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error('Sem token');
    const claims = await verifySession(options.token);
    if (claims.groupId !== this.groupId) throw new Error('Grupo inválido');
    return claims;
  }

  async onJoin(client: Client, _options: unknown, claims: SessionClaims) {
    // sessão duplicada do mesmo usuário: derruba a anterior
    for (const [sid, s] of this.sessions) {
      if (s.claims.sub === claims.sub) {
        this.clients.find((c) => c.sessionId === sid)?.leave(4000, 'Conectado em outro aparelho');
        await this.persist(s);
        this.sessions.delete(sid);
        this.state.players.delete(sid);
      }
    }
    const save = await WorldRoom.store.loadSave(claims.sub);
    await WorldRoom.store.updateUser(claims.sub, { lastSeenAt: new Date().toISOString() });
    const s: Session = { claims, save, lastMoveAt: Date.now(), lastChatAt: 0, lastSavedAt: Date.now(), speedStrikes: 0, speedingSince: 0 };
    this.sessions.set(client.sessionId, s);

    const p = new PlayerState();
    p.id = claims.sub;
    p.name = save.displayName;
    p.character = save.character;
    p.role = claims.role;
    p.appearance = JSON.stringify(save.appearance);
    p.level = save.level;
    const pos = isUnlocked(save.position.x, save.position.z, this.chapterOf(save)) ? save.position : { ...SPAWN, ry: 0 };
    p.x = pos.x;
    p.y = Math.max(pos.y, 1);
    p.z = pos.z;
    p.ry = pos.ry;
    this.state.players.set(client.sessionId, p);

    this.sendMsg(client, { t: 'save', save });
    if (claims.role !== 'visitor') {
      const history = await WorldRoom.store.listChat(this.groupId, 30);
      for (const m of history) this.sendMsg(client, { t: 'chat', from: m.userId, name: m.name, text: m.text, at: m.at });
    }
    this.broadcastMsg({ t: 'notify', kind: 'info', text: `${save.displayName} entrou no mundo` }, client);
  }

  async onLeave(client: Client, consented: boolean) {
    const s = this.sessions.get(client.sessionId);
    const p = this.state.players.get(client.sessionId);
    if (s) await this.persist(s);
    this.releaseVehicle(client.sessionId);
    if (p) p.online = false;
    try {
      if (consented) throw new Error('saiu');
      await this.allowReconnection(client, 60); // 60 s para voltar sem perder o lugar
      if (p) p.online = true;
      if (s) this.sendMsg(client, { t: 'save', save: s.save });
    } catch {
      this.sessions.delete(client.sessionId);
      this.state.players.delete(client.sessionId);
      if (s) this.broadcastMsg({ t: 'notify', kind: 'info', text: `${s.save.displayName} saiu` });
    }
  }

  async onDispose() {
    await this.saveAll();
  }

  /* --------------------------------------------------------------- */

  private chapterOf(save: PlayerSave) {
    return currentChapter(Object.entries(save.missions).filter(([, m]) => m.status === 'done').map(([k]) => k));
  }

  private sendMsg(client: Client, msg: ServerMsg) {
    client.send(msg.t, msg);
  }

  private broadcastMsg(msg: ServerMsg, except?: Client) {
    this.broadcast(msg.t, msg, except ? { except } : undefined);
  }

  private async persist(s: Session) {
    s.lastSavedAt = Date.now();
    try {
      await WorldRoom.store.writeSave(s.save);
    } catch (e) {
      console.error('[gbj] falha ao salvar', s.claims.username, e);
    }
  }

  private async saveAll() {
    const now = Date.now();
    for (const s of this.sessions.values()) {
      s.save.playSeconds += Math.round((now - s.lastSavedAt) / 1000);
      await this.persist(s);
    }
  }

  private friendsNearby(sessionId: string) {
    const me = this.state.players.get(sessionId);
    if (!me) return 0;
    let n = 0;
    this.state.players.forEach((p, sid) => {
      if (sid !== sessionId && p.online && p.role !== 'visitor' && Math.hypot(p.x - me.x, p.z - me.z) < 30) n++;
    });
    return n;
  }

  private releaseVehicle(sessionId: string) {
    const p = this.state.players.get(sessionId);
    this.state.vehicles.forEach((v) => {
      if (v.driver === p?.id) v.driver = '';
    });
  }

  private async handle(client: Client, msg: ClientMsg) {
    const s = this.sessions.get(client.sessionId);
    const p = this.state.players.get(client.sessionId);
    if (!s || !p) return;
    const isVisitor = s.claims.role === 'visitor';
    try {
      let out: ServerMsg[] = [];
      const ctx = () => ({ x: p.x, z: p.z, mode: p.mode as 'foot' | 'car' | 'moto', interior: p.interior, friendsNearby: this.friendsNearby(client.sessionId) });

      switch (msg.t) {
        case 'move':
          await this.handleMove(client, s, p, msg.d);
          return;
        case 'chat': {
          if (isVisitor) throw new GameError('Visitantes usam apenas mensagens rápidas');
          const now = Date.now();
          if (now - s.lastChatAt < 1000) throw new GameError('Calma! Espere um pouquinho para mandar outra mensagem');
          s.lastChatAt = now;
          const f = filterChat(msg.text);
          if (!f.ok) throw new GameError(f.reason ?? 'Mensagem bloqueada');
          const rec = await WorldRoom.store.addChat({ groupId: this.groupId, userId: s.claims.sub, name: s.save.displayName, text: f.text, at: now });
          // só membros do grupo (não visitantes) recebem o chat privado
          for (const c of this.clients) {
            if (this.sessions.get(c.sessionId)?.claims.role !== 'visitor') this.sendMsg(c, { t: 'chat', from: rec.userId, name: rec.name, text: rec.text, at: rec.at });
          }
          return;
        }
        case 'quick': {
          const text = QUICK_MESSAGES[msg.id];
          if (!text) return;
          this.broadcastMsg({ t: 'chat', from: s.claims.sub, name: s.save.displayName, text, at: Date.now() });
          return;
        }
        case 'emoji': {
          if (!EMOJIS.includes(msg.e)) return;
          p.emoji = msg.e;
          this.clock.setTimeout(() => { if (p.emoji === msg.e) p.emoji = ''; }, 3000);
          return;
        }
        default:
          if (isVisitor) throw new GameError('Visitantes não podem fazer isso');
      }

      switch (msg.t) {
        case 'mission:start': out = await this.game.startMission(s.save, msg.id); break;
        case 'mission:step': out = await this.game.missionStep(s.save, ctx(), msg.id, msg.step, msg.data); break;
        case 'buy:item': out = await this.game.buyItem(s.save, msg.id); break;
        case 'buy:vehicle': out = await this.game.buyVehicle(s.save, msg.id); break;
        case 'equip':
          out = await this.game.equip(s.save, msg.appearance);
          p.appearance = JSON.stringify(s.save.appearance);
          break;
        case 'vehicle:spawn': await this.spawnVehicle(s, p, msg.id); break;
        case 'vehicle:paint': out = await this.game.paintVehicle(s.save, msg.id, msg.color); this.syncVehicle(msg.id, s); break;
        case 'vehicle:wheels': out = await this.game.wheelsVehicle(s.save, msg.id, msg.style); this.syncVehicle(msg.id, s); break;
        case 'vehicle:repair': out = await this.game.repairVehicle(s.save, msg.id); this.syncVehicle(msg.id, s); break;
        case 'vehicle:lend': {
          const ids = [...this.sessions.values()].filter((x) => x.claims.role === 'player').map((x) => x.claims.sub);
          const all = (await WorldRoom.store.listUsers()).filter((u) => u.groupId === this.groupId && u.role === 'player').map((u) => u.id);
          out = await this.game.lendVehicle(s.save, msg.id, msg.to, [...new Set([...ids, ...all])].filter((id) => id !== s.claims.sub));
          break;
        }
        case 'vehicle:damage': {
          out = await this.game.damageVehicle(s.save, msg.id, msg.amount);
          const v = this.state.vehicles.get(msg.id);
          const owned = s.save.vehicles.find((x) => x.id === msg.id);
          if (v && owned) v.damage = owned.damage;
          if (msg.amount >= 10 && Math.random() < 0.3) {
            const f = fineFor('crash');
            out.push(...(await this.game.fine(s.save, f.amount, f.text)));
          }
          break;
        }
        case 'job:complete': out = await this.game.completeJob(s.save, msg.id, msg.startedAt); break;
        case 'daily:claim': out = await this.game.claimDaily(s.save, msg.id); break;
        case 'attr:spend': out = await this.game.spendAttr(s.save, msg.key); break;
        case 'home:decor': out = await this.game.homeDecor(s.save, msg.key, msg.value); break;
        case 'travel': {
          const r = TRAVEL[msg.route];
          if (!r) throw new GameError('Rota inválida');
          const from = poiById(r.from);
          if (Math.hypot(p.x - from.x, p.z - from.z) > 30) throw new GameError('Vá até a estação');
          if (!isUnlocked(r.to.x, r.to.z, this.chapterOf(s.save))) throw new GameError('Região bloqueada — continue a história!');
          p.x = r.to.x; p.z = r.to.z; p.y = 140;
          s.lastMoveAt = Date.now();
          this.sendMsg(client, { t: 'correct', x: r.to.x, y: 140, z: r.to.z, reason: 'Boa viagem! 🚡' });
          break;
        }
        case 'food:buy': out = await this.game.buyFood(s.save); break;
        case 'minigame:score': out = await this.game.minigameScore(s.save, msg.game, msg.score, msg.startedAt); break;
        case 'home:list': {
          const users = (await WorldRoom.store.listUsers()).filter((u) => u.groupId === this.groupId && u.role === 'player' && u.id !== s.claims.sub);
          const homes = [];
          for (const u of users) {
            const live = [...this.sessions.values()].find((x) => x.claims.sub === u.id);
            const save = live?.save ?? (await WorldRoom.store.loadSave(u.id).catch(() => null));
            if (!save) continue;
            homes.push({ userId: u.id, name: save.displayName || u.displayName, character: save.character ?? u.character ?? null, open: !!save.home?.open, online: !!live });
          }
          this.sendMsg(client, { t: 'home:list', homes });
          break;
        }
        case 'home:visit': {
          const owner = String(msg.owner ?? '');
          const u = await WorldRoom.store.getUser(owner);
          if (!u || u.groupId !== this.groupId || u.role !== 'player') throw new GameError('Casa não encontrada');
          const live = [...this.sessions.values()].find((x) => x.claims.sub === u.id);
          const save = live?.save ?? (await WorldRoom.store.loadSave(u.id));
          if (!save.home?.open) throw new GameError(`${save.displayName} deixou a casa fechada para visitas.`);
          this.sendMsg(client, { t: 'home:visit', owner: u.id, name: save.displayName || u.displayName, character: save.character ?? null, decor: save.home.decor ?? {} });
          // avisa o dono, se estiver jogando
          for (const [sid, x] of this.sessions) {
            if (x !== live) continue;
            const c = this.clients.find((cl) => cl.sessionId === sid);
            if (c) this.sendMsg(c, { t: 'notify', kind: 'info', text: `🏠 ${s.save.displayName} foi visitar a sua casa!` });
          }
          break;
        }
        case 'home:permission':
          s.save.home.open = !!msg.open;
          await WorldRoom.store.writeSave(s.save);
          out = [{ t: 'save', save: s.save }];
          break;
      }
      p.level = s.save.level;
      for (const m of out) this.sendMsg(client, m);
      if (out.some((m) => m.t === 'tx' || m.t === 'mission:done')) this.sendMsg(client, { t: 'save', save: s.save });
    } catch (e) {
      const text = e instanceof GameError ? e.message : 'Algo deu errado. Tente de novo.';
      if (!(e instanceof GameError)) console.error('[gbj] erro em', msg.t, e);
      this.sendMsg(client, { t: 'notify', kind: 'error', text });
    }
  }

  private async handleMove(client: Client, s: Session, p: PlayerState, d: MoveMsg) {
    if (!d || ![d.x, d.y, d.z, d.ry].every(Number.isFinite)) return;
    const now = Date.now();
    const dt = Math.max(0.05, (now - s.lastMoveAt) / 1000);
    s.lastMoveAt = now;
    const dist = Math.hypot(d.x - p.x, d.z - p.z);
    const mode = d.mode === 'car' || d.mode === 'moto' ? d.mode : 'foot';
    const maxSpeed = MAX_SPEED_BY_MODE[mode];
    const chapter = this.chapterOf(s.save);

    const reject = (reason: string) => {
      this.sendMsg(client, { t: 'correct', x: p.x, y: p.y, z: p.z, reason });
    };
    // teletransporte / velocidade impossível (margem de 1.5x + 2 m de folga para lag)
    if (dist > maxSpeed * dt * 1.5 + 2) {
      if (++s.speedStrikes > 2) return reject('Movimento inválido');
      return;
    }
    s.speedStrikes = 0;
    if (Math.abs(d.x) > WORLD_HALF || Math.abs(d.z) > WORLD_HALF || d.y < (d.interior ? -200 : -20) || d.y > 200) return reject('Fora do mapa');
    if (!isUnlocked(d.x, d.z, chapter) && !(s.claims.role === 'admin')) return reject('Região bloqueada — continue a história para liberar!');

    // veículos: só quem dirige atualiza a posição do veículo
    if (d.vehicleId) {
      const v = this.state.vehicles.get(d.vehicleId);
      if (v) {
        if (!v.driver) v.driver = p.id;
        if (v.driver === p.id) {
          v.x = d.x; v.y = d.y; v.z = d.z; v.ry = d.ry;
        }
      }
    } else if (p.vehicleId) {
      const v = this.state.vehicles.get(p.vehicleId);
      if (v && v.driver === p.id) v.driver = '';
    }

    // multa educativa por excesso de velocidade prolongado (> 33 m/s por 5 s)
    const speed = dist / dt;
    if (mode !== 'foot' && speed > 33) {
      if (!s.speedingSince) s.speedingSince = now;
      else if (now - s.speedingSince > 5000) {
        s.speedingSince = 0;
        const f = fineFor('speeding');
        for (const m of await this.game.fine(s.save, f.amount, f.text)) this.sendMsg(client, m);
      }
    } else s.speedingSince = 0;

    p.x = d.x; p.y = d.y; p.z = d.z; p.ry = d.ry;
    p.anim = ['idle', 'walk', 'run', 'jump', 'drive', 'wave', 'celebrate'].includes(d.anim) ? d.anim : 'idle';
    p.mode = mode;
    p.vehicleId = d.vehicleId ?? '';
    p.interior = typeof d.interior === 'string' ? d.interior.slice(0, 32) : '';
    s.save.position = { x: d.x, y: d.y, z: d.z, ry: d.ry };

    // estatísticas e diárias
    const key = mode === 'foot' ? 'distFoot' : 'distDrive';
    s.save.stats[key] = Math.round((s.save.stats[key] ?? 0) + dist);
    this.game.bumpDaily(s.save, 'distance', dist, mode === 'foot' ? 'foot' : 'drive');
    for (const poi of POIS) {
      if (Math.hypot(poi.x - d.x, poi.z - d.z) < 15) {
        const flag = `daily:visit:${poi.id}`;
        this.game.bumpDaily(s.save, 'noop', 0); // garante a troca de dia antes de marcar
        if (s.save.stats[flag] !== 1) {
          s.save.stats[flag] = 1;
          this.game.bumpDaily(s.save, 'visit', 1, poi.id);
        }
      }
    }
  }

  private async spawnVehicle(s: Session, p: PlayerState, id: string) {
    let vid = id;
    let model: string;
    let color: string;
    let wheels = 'std';
    let damage = 0;
    if (id === 'loaner') {
      // carro emprestado da Garagem dos Amigos (missão M03 e uso livre)
      vid = `loaner-${s.claims.sub}`;
      model = LOANER_MODEL;
      color = vehicleById(LOANER_MODEL)!.defaultColor;
    } else {
      const own = s.save.vehicles.find((v) => v.id === id);
      let lent: { model: string; color: string; wheels: string; damage: number } | undefined;
      if (!own) {
        for (const other of this.sessions.values()) {
          const v = other.save.vehicles.find((v) => v.id === id && v.lentTo === s.claims.sub);
          if (v) lent = v;
        }
        // dono fora do jogo: procura no banco (o empréstimo vale mesmo com o amigo offline)
        if (!lent) {
          const users = (await WorldRoom.store.listUsers()).filter((u) => u.groupId === this.groupId && u.role === 'player' && u.id !== s.claims.sub);
          for (const u of users) {
            const sv = await WorldRoom.store.loadSave(u.id).catch(() => null);
            const v = sv?.vehicles.find((v) => v.id === id && v.lentTo === s.claims.sub);
            if (v) { lent = v; break; }
          }
        }
      }
      const v = own ?? lent;
      if (!v) throw new GameError('Você não tem acesso a este veículo');
      if (v.damage >= 100) throw new GameError('Veículo muito danificado. Faça a manutenção na garagem.');
      model = v.model; color = v.color; wheels = v.wheels; damage = v.damage;
    }
    // remove outros veículos chamados por este jogador
    this.state.vehicles.forEach((v, key) => {
      if (v.owner === s.claims.sub && key !== vid && !v.driver) this.state.vehicles.delete(key);
    });
    const vs = this.state.vehicles.get(vid) ?? new VehicleState();
    vs.id = vid; vs.model = model; vs.color = color; vs.wheels = wheels; vs.damage = damage; vs.owner = s.claims.sub;
    vs.x = p.x + Math.sin(p.ry + Math.PI / 2) * 4;
    vs.z = p.z + Math.cos(p.ry + Math.PI / 2) * 4;
    vs.y = Math.max(p.y, 1);
    vs.ry = p.ry;
    vs.driver = '';
    this.state.vehicles.set(vid, vs);
  }

  private syncVehicle(id: string, s: Session) {
    const v = this.state.vehicles.get(id);
    const own = s.save.vehicles.find((x) => x.id === id);
    if (v && own) { v.color = own.color; v.wheels = own.wheels; v.damage = own.damage; }
  }
}
