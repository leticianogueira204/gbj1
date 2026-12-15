import type { PlayerSave, Transaction, TxKind, CharacterId } from '@gbj/shared';

export interface UserRecord {
  id: string;
  username: string;
  displayName: string;
  role: 'player' | 'admin' | 'visitor';
  character: CharacterId | null;
  groupId: string;
  lastSeenAt: string | null;
}

export interface ChatRecord {
  id: string;
  groupId: string;
  userId: string;
  name: string;
  text: string;
  at: number;
}

export interface InviteRecord {
  code: string;
  groupId: string;
  createdBy: string;
  expiresAt: string;
  usedBy: string | null;
}

/**
 * Interface de persistência. Implementações:
 *  - FileStore: desenvolvimento e testes (JSON em disco, escrita atômica)
 *  - SupabaseStore: produção (Postgres + Auth + RLS)
 */
export interface Store {
  init(): Promise<void>;

  // contas
  createUser(input: { username: string; password: string; displayName: string; role: UserRecord['role']; character: CharacterId | null; groupId?: string }): Promise<UserRecord>;
  verifyLogin(username: string, password: string): Promise<UserRecord | null>;
  getUser(id: string): Promise<UserRecord | null>;
  listUsers(): Promise<UserRecord[]>;
  updateUser(id: string, patch: Partial<Pick<UserRecord, 'displayName' | 'character' | 'lastSeenAt'>>): Promise<void>;
  setPassword(id: string, password: string): Promise<void>;
  deleteUser(id: string): Promise<void>;
  defaultGroupId(): Promise<string>;

  // save
  loadSave(userId: string): Promise<PlayerSave>;
  /** grava tudo, EXCETO saldo (saldo só muda por applyTransaction) */
  writeSave(save: PlayerSave): Promise<void>;
  applyTransaction(userId: string, amount: number, kind: TxKind, description: string): Promise<Transaction>;
  listTransactions(userId: string, limit?: number): Promise<Transaction[]>;
  resetProgress(userId: string): Promise<void>;

  // chat
  addChat(msg: Omit<ChatRecord, 'id'>): Promise<ChatRecord>;
  listChat(groupId: string, limit?: number): Promise<ChatRecord[]>;

  // convites
  createInvite(inv: Omit<InviteRecord, 'usedBy'>): Promise<InviteRecord>;
  useInvite(code: string, userId: string): Promise<InviteRecord | null>;

  // consentimento LGPD
  recordConsent(userId: string, guardianName: string, policyVersion: string): Promise<void>;
}
