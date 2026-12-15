/** Cliente REST do servidor de jogo. Nenhuma chave de banco aqui. */
const DEFAULT_SERVER = `${location.protocol}//${location.hostname}:2567`;
export const SERVER_URL: string = (import.meta.env.VITE_GAME_SERVER_URL as string | undefined) || DEFAULT_SERVER;
export const WS_URL = SERVER_URL.replace(/^http/, 'ws');

const TOKEN_KEY = 'gbj.session';

export interface SessionInfo {
  token: string;
  user: { id: string; username: string; displayName: string; role: 'player' | 'admin' | 'visitor'; character: 'g' | 'b' | 'j' | null; groupId: string };
}

export function loadSession(): SessionInfo | null {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function storeSession(s: SessionInfo | null) {
  if (s) localStorage.setItem(TOKEN_KEY, JSON.stringify(s));
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(path: string, opts: { body?: unknown; method?: string; token?: string } = {}): Promise<T> {
  const token = opts.token ?? loadSession()?.token;
  const r = await fetch(`${SERVER_URL}/api${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `Erro ${r.status}`);
  return json as T;
}

export async function login(username: string, password: string): Promise<SessionInfo> {
  const s = await api<SessionInfo>('/auth/login', { body: { username: username.trim().toLowerCase(), password } });
  storeSession(s);
  return s;
}

export async function visitorLogin(code: string, nickname: string): Promise<SessionInfo> {
  const s = await api<SessionInfo>('/auth/visitor', { body: { code, nickname } });
  storeSession(s);
  return s;
}

/** Recupera a sessão salva e renova o token (recuperação de sessão ao reabrir o app). */
export async function resumeSession(): Promise<SessionInfo | null> {
  const s = loadSession();
  if (!s) return null;
  try {
    const r = await api<SessionInfo>('/auth/refresh', { body: {}, token: s.token });
    storeSession(r);
    return r;
  } catch {
    storeSession(null);
    return null;
  }
}
