/**
 * Cria uma conta pela linha de comando.
 * Uso: npm run create-user -w @gbj/server -- <usuario> <senha> <nome> <g|b|j|admin> [responsavel]
 */
import { makeStore } from '../app';

const [username, password, displayName, kind, guardian] = process.argv.slice(2);
if (!username || !password || !kind) {
  console.log('Uso: create-user <usuario> <senha> <nome> <g|b|j|admin> [nome do responsável]');
  process.exit(1);
}
const store = makeStore();
await store.init();
const role = kind === 'admin' ? 'admin' : 'player';
const u = await store.createUser({ username, password, displayName: displayName ?? username, role, character: role === 'player' ? (kind as 'g' | 'b' | 'j') : null });
if (role === 'player') await store.recordConsent(u.id, guardian ?? 'não informado', '2026-12-v1');
console.log('Conta criada:', u.username, u.id);
