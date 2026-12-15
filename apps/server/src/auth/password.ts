import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return ['scrypt', salt.toString('hex'), hash.toString('hex')].join('$');
}

export function verifyPassword(password: string, stored: string): boolean {
  const [alg, saltHex, hashHex] = stored.split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

export function validatePasswordStrength(p: string) {
  if (typeof p !== 'string' || p.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres');
}

export function validateUsername(u: string) {
  if (typeof u !== 'string' || !/^[a-z0-9_]{3,20}$/.test(u)) throw new Error('Usuário: 3 a 20 letras minúsculas, números ou _');
}
