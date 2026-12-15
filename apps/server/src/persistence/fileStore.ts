/**
 * FileStore — persistência em arquivos JSON para desenvolvimento e testes.
 * Escrita atômica (arquivo temporário + rename) e fila serializada para evitar corrida.
 * NÃO usar em produção (sem RLS, sem backup). Produção: SupabaseStore.
 */
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { applyTx, STARTING_BALANCE, type PlayerSave, type Transaction, type TxKind } from '@gbj/shared';
import type { Store, UserRecord, ChatRecord, InviteRecord } from './types';
import { hashPassword, verifyPassword, validatePasswordStrength, validateUsername } from '../auth/password';
import { freshSave } from './defaults';

interface DB {
  groups: { id: string; name: string }[];
  users: (UserRecord & { passwordHash: string })[];
  saves: Record<string, PlayerSave>;
  transactions: Record<string, Transaction[]>;
  chat: ChatRecord[];
  invites: InviteRecord[];
  consents: { userId: string; guardianName: string; policyVersion: string; at: string }[];
}

export class FileStore implements Store {
  private db!: DB;
  private file: string;
  private queue: Promise<void> = Promise.resolve();

  constructor(private dir: string) {
    this.file = join(dir, 'gbj-db.json');
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
    try {
      this.db = JSON.parse(await fs.readFile(this.file, 'utf8'));
    } catch {
      this.db = { groups: [{ id: randomUUID(), name: 'Amigos GBJ' }], users: [], saves: {}, transactions: {}, chat: [], invites: [], consents: [] };
      await this.flush();
    }
  }

  private flush(): Promise<void> {
    this.queue = this.queue.then(async () => {
      const tmp = `${this.file}.${process.pid}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(this.db));
      await fs.rename(tmp, this.file);
    });
    return this.queue;
  }

  private strip(u: DB['users'][number]): UserRecord {
    const { passwordHash: _ph, ...rest } = u;
    return { ...rest };
  }

  async defaultGroupId() {
    return this.db.groups[0].id;
  }

  async createUser(input: Parameters<Store['createUser']>[0]) {
    validateUsername(input.username);
    validatePasswordStrength(input.password);
    if (this.db.users.some((u) => u.username === input.username)) throw new Error('Usuário já existe');
    const u = {
      id: randomUUID(),
      username: input.username,
      displayName: input.displayName,
      role: input.role,
      character: input.character,
      groupId: input.groupId ?? (await this.defaultGroupId()),
      lastSeenAt: null,
      passwordHash: hashPassword(input.password),
    };
    this.db.users.push(u);
    const rec = this.strip(u);
    this.db.saves[u.id] = freshSave(rec);
    this.db.transactions[u.id] = [{ id: randomUUID(), amount: STARTING_BALANCE, kind: 'start', description: 'Saldo inicial', balanceAfter: STARTING_BALANCE, createdAt: new Date().toISOString() }];
    await this.flush();
    return rec;
  }

  async verifyLogin(username: string, password: string) {
    const u = this.db.users.find((u) => u.username === username);
    if (!u || !verifyPassword(password, u.passwordHash)) return null;
    return this.strip(u);
  }

  async getUser(id: string) {
    const u = this.db.users.find((u) => u.id === id);
    return u ? this.strip(u) : null;
  }

  async listUsers() {
    return this.db.users.map((u) => this.strip(u));
  }

  async updateUser(id: string, patch: Parameters<Store['updateUser']>[1]) {
    const u = this.db.users.find((u) => u.id === id);
    if (!u) throw new Error('Usuário não encontrado');
    Object.assign(u, patch);
    const s = this.db.saves[id];
    if (s && patch.displayName) s.displayName = patch.displayName;
    if (s && patch.character) s.character = patch.character;
    await this.flush();
  }

  async setPassword(id: string, password: string) {
    validatePasswordStrength(password);
    const u = this.db.users.find((u) => u.id === id);
    if (!u) throw new Error('Usuário não encontrado');
    u.passwordHash = hashPassword(password);
    await this.flush();
  }

  async deleteUser(id: string) {
    this.db.users = this.db.users.filter((u) => u.id !== id);
    delete this.db.saves[id];
    delete this.db.transactions[id];
    this.db.chat = this.db.chat.filter((c) => c.userId !== id);
    await this.flush();
  }

  async loadSave(userId: string) {
    const s = this.db.saves[userId];
    if (!s) throw new Error('Save não encontrado');
    return structuredClone(s);
  }

  async writeSave(save: PlayerSave) {
    const cur = this.db.saves[save.userId];
    if (!cur) throw new Error('Save não encontrado');
    // o saldo NUNCA é sobrescrito por writeSave
    this.db.saves[save.userId] = { ...structuredClone(save), balance: cur.balance };
    await this.flush();
  }

  async applyTransaction(userId: string, amount: number, kind: TxKind, description: string) {
    const s = this.db.saves[userId];
    if (!s) throw new Error('Save não encontrado');
    const tx = applyTx(s.balance, amount, kind, description); // lança se inválido
    const rec: Transaction = { ...tx, id: randomUUID(), createdAt: new Date().toISOString() };
    s.balance = tx.balanceAfter;
    (this.db.transactions[userId] ??= []).push(rec);
    await this.flush();
    return rec;
  }

  async listTransactions(userId: string, limit = 50) {
    return [...(this.db.transactions[userId] ?? [])].reverse().slice(0, limit);
  }

  async resetProgress(userId: string) {
    const u = await this.getUser(userId);
    if (!u) throw new Error('Usuário não encontrado');
    this.db.saves[userId] = freshSave(u);
    this.db.transactions[userId] = [{ id: randomUUID(), amount: STARTING_BALANCE, kind: 'admin', description: 'Progresso reiniciado', balanceAfter: STARTING_BALANCE, createdAt: new Date().toISOString() }];
    await this.flush();
  }

  async addChat(msg: Omit<ChatRecord, 'id'>) {
    const rec = { ...msg, id: randomUUID() };
    this.db.chat.push(rec);
    if (this.db.chat.length > 2000) this.db.chat.splice(0, this.db.chat.length - 2000);
    await this.flush();
    return rec;
  }

  async listChat(groupId: string, limit = 50) {
    return this.db.chat.filter((c) => c.groupId === groupId).slice(-limit);
  }

  async createInvite(inv: Omit<InviteRecord, 'usedBy'>) {
    const rec = { ...inv, usedBy: null };
    this.db.invites.push(rec);
    await this.flush();
    return rec;
  }

  async useInvite(code: string, userId: string) {
    const inv = this.db.invites.find((i) => i.code === code);
    if (!inv || inv.usedBy || new Date(inv.expiresAt) < new Date()) return null;
    inv.usedBy = userId;
    await this.flush();
    return inv;
  }

  async recordConsent(userId: string, guardianName: string, policyVersion: string) {
    this.db.consents.push({ userId, guardianName, policyVersion, at: new Date().toISOString() });
    await this.flush();
  }
}
