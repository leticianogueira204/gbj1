/**
 * SupabaseStore — persistência de produção. Usa a service role APENAS no servidor.
 * Contas: Supabase Auth com e-mail técnico <usuario>@players.gbj.invalid (crianças não informam e-mail).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { STARTING_BALANCE, type PlayerSave, type Transaction, type TxKind, type MissionProgress } from '@gbj/shared';
import type { Store, UserRecord, ChatRecord, InviteRecord } from './types';
import { freshSave } from './defaults';
import { validatePasswordStrength, validateUsername } from '../auth/password';

const EMAIL_DOMAIN = 'players.gbj.invalid';
const emailFor = (username: string) => `${username}@${EMAIL_DOMAIN}`;

function must<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error instanceof Error ? r.error : new Error(JSON.stringify(r.error));
  return r.data;
}

export class SupabaseStore implements Store {
  private admin: SupabaseClient;
  private anon: SupabaseClient;

  constructor(url: string, serviceKey: string, anonKey: string) {
    if (!url || !serviceKey || !anonKey) throw new Error('SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e SUPABASE_ANON_KEY são obrigatórios');
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    this.admin = createClient(url, serviceKey, opts);
    this.anon = createClient(url, anonKey, opts);
  }

  async init() {
    const groups = must(await this.admin.from('groups').select('id').limit(1));
    if (!groups?.length) must(await this.admin.from('groups').insert({ name: 'Amigos GBJ' }));
  }

  async defaultGroupId() {
    const g = must(await this.admin.from('groups').select('id').order('created_at').limit(1).single());
    return (g as { id: string }).id;
  }

  private toUser(p: any): UserRecord {
    return { id: p.id, username: p.username, displayName: p.display_name, role: p.role, character: p.character, groupId: p.group_id, lastSeenAt: p.last_seen_at };
  }

  async createUser(input: Parameters<Store['createUser']>[0]) {
    validateUsername(input.username);
    validatePasswordStrength(input.password);
    const { data, error } = await this.admin.auth.admin.createUser({ email: emailFor(input.username), password: input.password, email_confirm: true });
    if (error || !data.user) throw new Error(error?.message ?? 'Falha ao criar usuário');
    const id = data.user.id;
    const groupId = input.groupId ?? (await this.defaultGroupId());
    const rec: UserRecord = { id, username: input.username, displayName: input.displayName, role: input.role, character: input.character, groupId, lastSeenAt: null };
    must(await this.admin.from('profiles').insert({ id, username: rec.username, display_name: rec.displayName, role: rec.role, character: rec.character, group_id: groupId }));
    const s = freshSave(rec);
    must(await this.admin.from('player_state').insert({ user_id: id, attributes: s.attributes, appearance: s.appearance, position: s.position }));
    must(await this.admin.from('wallets').insert({ user_id: id, balance: 0 }));
    await this.applyTransaction(id, STARTING_BALANCE, 'start', 'Saldo inicial');
    must(await this.admin.from('inventory_items').insert(s.inventory.map((item_id) => ({ user_id: id, item_id }))));
    return rec;
  }

  async verifyLogin(username: string, password: string) {
    const { data, error } = await this.anon.auth.signInWithPassword({ email: emailFor(username), password });
    if (error || !data.user) return null;
    await this.anon.auth.signOut();
    return this.getUser(data.user.id);
  }

  async getUser(id: string) {
    const { data } = await this.admin.from('profiles').select('*').eq('id', id).maybeSingle();
    return data ? this.toUser(data) : null;
  }

  async listUsers() {
    return (must(await this.admin.from('profiles').select('*').order('created_at')) as any[]).map((p) => this.toUser(p));
  }

  async updateUser(id: string, patch: Parameters<Store['updateUser']>[1]) {
    const row: Record<string, unknown> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.character !== undefined) row.character = patch.character;
    if (patch.lastSeenAt !== undefined) row.last_seen_at = patch.lastSeenAt;
    must(await this.admin.from('profiles').update(row).eq('id', id));
  }

  async setPassword(id: string, password: string) {
    validatePasswordStrength(password);
    const { error } = await this.admin.auth.admin.updateUserById(id, { password });
    if (error) throw new Error(error.message);
  }

  async deleteUser(id: string) {
    const { error } = await this.admin.auth.admin.deleteUser(id); // cascade apaga o resto
    if (error) throw new Error(error.message);
  }

  async loadSave(userId: string): Promise<PlayerSave> {
    const [user, st, wal, inv, veh, mis, ach] = await Promise.all([
      this.getUser(userId),
      this.admin.from('player_state').select('*').eq('user_id', userId).single(),
      this.admin.from('wallets').select('balance').eq('user_id', userId).single(),
      this.admin.from('inventory_items').select('item_id').eq('user_id', userId),
      this.admin.from('vehicles').select('*').eq('owner_id', userId),
      this.admin.from('mission_progress').select('*').eq('user_id', userId),
      this.admin.from('achievements').select('achievement_id').eq('user_id', userId),
    ]);
    if (!user) throw new Error('Usuário não encontrado');
    const s: any = must(st);
    const missions: Record<string, MissionProgress> = {};
    for (const m of (must(mis) as any[]) ?? []) {
      missions[m.mission_id] = { status: m.status, step: m.step, collected: m.collected ?? [], startedAt: Number(m.started_at), stepStartedAt: Number(m.step_started_at), completedAt: m.completed_at ? Number(m.completed_at) : undefined };
    }
    return {
      userId, username: user.username, displayName: user.displayName, role: user.role, character: user.character ?? 'g',
      appearance: s.appearance, level: s.level, xp: s.xp, attributePoints: s.attribute_points, attributes: s.attributes,
      balance: (must(wal) as any).balance, health: s.health, energy: s.energy, position: s.position,
      inventory: ((must(inv) as any[]) ?? []).map((r) => r.item_id),
      vehicles: ((must(veh) as any[]) ?? []).map((v) => ({ id: v.id, model: v.model, color: v.color, wheels: v.wheels, damage: v.damage, lentTo: v.lent_to })),
      missions,
      achievements: ((must(ach) as any[]) ?? []).map((r) => r.achievement_id),
      stats: s.stats ?? {}, playSeconds: Number(s.play_seconds ?? 0), home: s.home, daily: s.daily,
    };
  }

  async writeSave(save: PlayerSave) {
    const id = save.userId;
    must(await this.admin.from('player_state').update({
      level: save.level, xp: save.xp, attribute_points: save.attributePoints, attributes: save.attributes,
      appearance: save.appearance, health: save.health, energy: save.energy, position: save.position,
      stats: save.stats, home: save.home, daily: save.daily, play_seconds: save.playSeconds, updated_at: new Date().toISOString(),
    }).eq('user_id', id));
    if (save.inventory.length) must(await this.admin.from('inventory_items').upsert(save.inventory.map((item_id) => ({ user_id: id, item_id })), { onConflict: 'user_id,item_id', ignoreDuplicates: true }));
    if (save.vehicles.length) must(await this.admin.from('vehicles').upsert(save.vehicles.map((v) => ({ id: v.id, owner_id: id, model: v.model, color: v.color, wheels: v.wheels, damage: v.damage, lent_to: v.lentTo }))));
    const ms = Object.entries(save.missions);
    if (ms.length) must(await this.admin.from('mission_progress').upsert(ms.map(([mission_id, m]) => ({ user_id: id, mission_id, status: m.status, step: m.step, collected: m.collected, started_at: m.startedAt, step_started_at: m.stepStartedAt, completed_at: m.completedAt ?? null })), { onConflict: 'user_id,mission_id' }));
    if (save.achievements.length) must(await this.admin.from('achievements').upsert(save.achievements.map((achievement_id) => ({ user_id: id, achievement_id })), { onConflict: 'user_id,achievement_id', ignoreDuplicates: true }));
  }

  async applyTransaction(userId: string, amount: number, kind: TxKind, description: string): Promise<Transaction> {
    const { data, error } = await this.admin.rpc('apply_transaction', { p_user: userId, p_amount: amount, p_kind: kind, p_description: description });
    if (error) throw new Error(error.message.includes('INSUFFICIENT_FUNDS') ? 'Saldo insuficiente' : error.message);
    const t: any = data;
    return { id: t.id, amount: t.amount, kind: t.kind, description: t.description, balanceAfter: t.balance_after, createdAt: t.created_at };
  }

  async listTransactions(userId: string, limit = 50) {
    const rows = must(await this.admin.from('transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)) as any[];
    return rows.map((t) => ({ id: t.id, amount: t.amount, kind: t.kind, description: t.description, balanceAfter: t.balance_after, createdAt: t.created_at }));
  }

  async resetProgress(userId: string) {
    must(await this.admin.rpc('reset_progress', { p_user: userId, p_start_balance: STARTING_BALANCE }));
    const u = await this.getUser(userId);
    if (u) {
      const s = freshSave(u);
      must(await this.admin.from('player_state').update({ appearance: s.appearance, attributes: s.attributes }).eq('user_id', userId));
      must(await this.admin.from('inventory_items').insert(s.inventory.map((item_id) => ({ user_id: userId, item_id }))));
    }
  }

  async addChat(msg: Omit<ChatRecord, 'id'>) {
    const r: any = must(await this.admin.from('chat_messages').insert({ group_id: msg.groupId, user_id: msg.userId, text: msg.text }).select().single());
    return { ...msg, id: String(r.id) };
  }

  async listChat(groupId: string, limit = 50) {
    const rows = must(await this.admin.from('chat_messages').select('id,group_id,user_id,text,created_at,profiles(display_name)').eq('group_id', groupId).order('created_at', { ascending: false }).limit(limit)) as any[];
    return rows.reverse().map((r) => ({ id: String(r.id), groupId: r.group_id, userId: r.user_id, name: r.profiles?.display_name ?? '', text: r.text, at: new Date(r.created_at).getTime() }));
  }

  async createInvite(inv: Omit<InviteRecord, 'usedBy'>) {
    must(await this.admin.from('invites').insert({ code: inv.code, group_id: inv.groupId, created_by: inv.createdBy, expires_at: inv.expiresAt }));
    return { ...inv, usedBy: null };
  }

  async useInvite(code: string, userId: string) {
    const { data } = await this.admin.from('invites').update({ used_by: userId, used_at: new Date().toISOString() }).eq('code', code).is('used_by', null).gt('expires_at', new Date().toISOString()).select().maybeSingle();
    if (!data) return null;
    const d: any = data;
    return { code: d.code, groupId: d.group_id, createdBy: d.created_by, expiresAt: d.expires_at, usedBy: d.used_by };
  }

  async recordConsent(userId: string, guardianName: string, policyVersion: string) {
    must(await this.admin.from('consents').insert({ user_id: userId, guardian_name: guardianName, policy_version: policyVersion }));
  }
}
