import express, { type Request, type Response, type NextFunction } from 'express';
import { randomBytes } from 'node:crypto';
import { ALL_MISSIONS, type CharacterId } from '@gbj/shared';
import type { Store } from './persistence/types';
import { signSession, verifySession, type SessionClaims } from './auth/tokens';

const POLICY_VERSION = '2026-12-v1';

type AuthedReq = Request & { session?: SessionClaims };

function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; at: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const k = req.ip ?? 'x';
    const now = Date.now();
    const h = hits.get(k);
    if (!h || now - h.at > windowMs) hits.set(k, { n: 1, at: now });
    else if (++h.n > max) return res.status(429).json({ error: 'Muitas tentativas. Espere um minuto.' });
    next();
  };
}

export function createApi(store: Store) {
  const r = express.Router();
  r.use(express.json({ limit: '32kb' }));

  const auth = (roles?: SessionClaims['role'][]) => async (req: AuthedReq, res: Response, next: NextFunction) => {
    const h = req.headers.authorization ?? '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    try {
      req.session = await verifySession(token);
      if (roles && !roles.includes(req.session.role)) return res.status(403).json({ error: 'Acesso negado' });
      next();
    } catch {
      res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
    }
  };

  const wrap = (fn: (req: AuthedReq, res: Response) => Promise<unknown>) => (req: AuthedReq, res: Response) =>
    fn(req, res).catch((e: Error) => res.status(400).json({ error: e.message }));

  r.get('/health', (_req, res) => res.json({ ok: true }));

  /* ------------------------------ autenticação ------------------------------ */

  r.post('/auth/login', limiter(10, 60_000), wrap(async (req, res) => {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const u = await store.verifyLogin(username, password);
    if (!u) return res.status(401).json({ error: 'Usuário ou senha incorretos' });
    const token = await signSession({ sub: u.id, username: u.username, role: u.role, groupId: u.groupId });
    res.json({ token, user: u });
  }));

  r.post('/auth/visitor', limiter(5, 60_000), wrap(async (req, res) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const nick = String(req.body?.nickname ?? 'Visitante').replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 16) || 'Visitante';
    const username = `v_${randomBytes(5).toString('hex')}`;
    const tmp = await store.createUser({ username, password: randomBytes(16).toString('hex'), displayName: `${nick} (visita)`, role: 'visitor', character: 'g' });
    const inv = await store.useInvite(code, tmp.id);
    if (!inv) {
      await store.deleteUser(tmp.id);
      return res.status(403).json({ error: 'Convite inválido ou expirado' });
    }
    const token = await signSession({ sub: tmp.id, username, role: 'visitor', groupId: inv.groupId });
    res.json({ token, user: { ...tmp, groupId: inv.groupId } });
  }));

  r.post('/auth/refresh', auth(), wrap(async (req, res) => {
    const u = await store.getUser(req.session!.sub);
    if (!u) return res.status(401).json({ error: 'Conta removida' });
    res.json({ token: await signSession({ sub: u.id, username: u.username, role: u.role, groupId: u.groupId }), user: u });
  }));

  r.get('/me', auth(), wrap(async (req, res) => {
    res.json({ save: await store.loadSave(req.session!.sub) });
  }));

  r.post('/me/character', auth(['player', 'admin']), wrap(async (req, res) => {
    const c = String(req.body?.character) as CharacterId;
    if (!['g', 'b', 'j'].includes(c)) throw new Error('Personagem inválido');
    const users = await store.listUsers();
    const taken = users.find((u) => u.id !== req.session!.sub && u.groupId === req.session!.groupId && u.role === 'player' && u.character === c);
    if (taken) throw new Error(`Este personagem já é de ${taken.displayName}`);
    await store.updateUser(req.session!.sub, { character: c });
    res.json({ ok: true });
  }));

  r.get('/me/transactions', auth(['player', 'admin']), wrap(async (req, res) => {
    res.json({ transactions: await store.listTransactions(req.session!.sub, 100) });
  }));

  /** Veículos que amigos emprestaram para mim */
  r.get('/me/borrowed', auth(['player', 'admin']), wrap(async (req, res) => {
    const users = (await store.listUsers()).filter((u) => u.groupId === req.session!.groupId && u.role === 'player' && u.id !== req.session!.sub);
    const out: { id: string; model: string; color: string; owner: string }[] = [];
    for (const u of users) {
      const s = await store.loadSave(u.id);
      for (const v of s.vehicles) if (v.lentTo === req.session!.sub) out.push({ id: v.id, model: v.model, color: v.color, owner: u.displayName });
    }
    res.json({ vehicles: out });
  }));

  /** Ranking e amigos: somente dados de jogo (sem dados pessoais) */
  r.get('/ranking', auth(['player', 'admin']), wrap(async (req, res) => {
    const users = (await store.listUsers()).filter((u) => u.groupId === req.session!.groupId && u.role === 'player');
    const rows = await Promise.all(users.map(async (u) => {
      const s = await store.loadSave(u.id);
      return {
        id: u.id, name: u.displayName, character: s.character, level: s.level,
        missions: Object.values(s.missions).filter((m) => m.status === 'done').length,
        achievements: s.achievements.length, distance: Math.round(((s.stats.distFoot ?? 0) + (s.stats.distDrive ?? 0)) / 1000),
        homeOpen: s.home.open, lastSeenAt: u.lastSeenAt,
      };
    }));
    rows.sort((a, b) => b.level - a.level || b.missions - a.missions);
    res.json({ ranking: rows });
  }));

  /* ------------------------------ administrador ------------------------------ */
  const admin = auth(['admin']);

  r.get('/admin/players', admin, wrap(async (_req, res) => {
    const users = await store.listUsers();
    const rows = await Promise.all(users.filter((u) => u.role !== 'visitor').map(async (u) => {
      const s = await store.loadSave(u.id);
      const done = Object.entries(s.missions).filter(([, m]) => m.status === 'done').map(([k]) => k);
      return {
        id: u.id, username: u.username, displayName: u.displayName, role: u.role, character: u.character, lastSeenAt: u.lastSeenAt,
        level: s.level, balance: s.balance, missionsDone: done.length, missionsTotal: ALL_MISSIONS.length,
        campaign: Math.round((done.filter((d) => d.startsWith('M')).length / 25) * 100),
        vehicles: s.vehicles.map((v) => v.model), achievements: s.achievements, playSeconds: s.playSeconds,
      };
    }));
    res.json({ players: rows });
  }));

  r.post('/admin/users', admin, wrap(async (req, res) => {
    const { username, password, displayName, character, role, guardianName } = req.body ?? {};
    const rl = role === 'admin' ? 'admin' : 'player';
    if (rl === 'player' && !String(guardianName ?? '').trim()) throw new Error('Informe o nome do responsável (consentimento LGPD)');
    const u = await store.createUser({ username: String(username).toLowerCase(), password: String(password), displayName: String(displayName || username).slice(0, 24), role: rl, character: character ?? null });
    if (rl === 'player') await store.recordConsent(u.id, String(guardianName).slice(0, 80), POLICY_VERSION);
    res.json({ user: u });
  }));

  r.patch('/admin/users/:id', admin, wrap(async (req, res) => {
    const { displayName, character } = req.body ?? {};
    await store.updateUser(req.params.id, { ...(displayName ? { displayName: String(displayName).slice(0, 24) } : {}), ...(character ? { character } : {}) });
    res.json({ ok: true });
  }));

  r.post('/admin/users/:id/password', admin, wrap(async (req, res) => {
    await store.setPassword(req.params.id, String(req.body?.password ?? ''));
    res.json({ ok: true });
  }));

  r.post('/admin/users/:id/reset', admin, wrap(async (req, res) => {
    if (req.body?.confirm !== 'REINICIAR') throw new Error('Confirmação necessária: envie confirm = "REINICIAR"');
    await store.resetProgress(req.params.id);
    res.json({ ok: true });
  }));

  r.delete('/admin/users/:id', admin, wrap(async (req, res) => {
    if (req.body?.confirm !== 'EXCLUIR') throw new Error('Confirmação necessária: envie confirm = "EXCLUIR"');
    if (req.params.id === req.session!.sub) throw new Error('Você não pode excluir a própria conta');
    await store.deleteUser(req.params.id);
    res.json({ ok: true });
  }));

  r.post('/admin/invites', admin, wrap(async (req, res) => {
    const hours = Math.min(72, Math.max(1, Number(req.body?.hours ?? 24)));
    const code = randomBytes(4).toString('hex').toUpperCase();
    const inv = await store.createInvite({ code, groupId: req.session!.groupId, createdBy: req.session!.sub, expiresAt: new Date(Date.now() + hours * 3600_000).toISOString() });
    res.json({ invite: inv });
  }));

  r.get('/admin/chat', admin, wrap(async (req, res) => {
    res.json({ messages: await store.listChat(req.session!.groupId, 200) });
  }));

  return r;
}
