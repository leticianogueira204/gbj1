import { SignJWT, jwtVerify } from 'jose';
import { config } from '../config';

const key = new TextEncoder().encode(config.jwtSecret);

export interface SessionClaims {
  sub: string; // id do usuário
  username: string;
  role: 'player' | 'admin' | 'visitor';
  groupId: string;
}

export async function signSession(c: SessionClaims): Promise<string> {
  return new SignJWT({ username: c.username, role: c.role, groupId: c.groupId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(c.sub)
    .setIssuedAt()
    .setExpirationTime(config.tokenTtl)
    .setIssuer('gbj-i')
    .sign(key);
}

export async function verifySession(token: string): Promise<SessionClaims> {
  const { payload } = await jwtVerify(token, key, { issuer: 'gbj-i' });
  return {
    sub: String(payload.sub),
    username: String(payload.username),
    role: payload.role as SessionClaims['role'],
    groupId: String(payload.groupId),
  };
}
