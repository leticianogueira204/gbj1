/**
 * Regras de jogo executadas no servidor. Cada método recebe o save do jogador (em memória),
 * valida a intenção, aplica a mudança, persiste e devolve as mensagens para o cliente.
 */
import {
  missionById, isMissionAvailable, advanceStep, newProgress, priceForItem, priceForVehicle, itemById, vehicleById,
  priceForPaint, priceForWheels, priceForRepair, addXp, levelUpReward, spendAttributePoint, JOBS, dailiesFor,
  brasiliaDate, FOOD_PRICE, PAINT_COLORS, WHEEL_STYLES, EconomyError, characterById,
  type PlayerSave, type ServerMsg, type Appearance, type Attributes, type TxKind, type Slot,
} from '@gbj/shared';
import { randomUUID } from 'node:crypto';
import type { Store } from '../persistence/types';
import { checkAnswer } from './puzzleAnswers';

export interface PlayerCtx {
  x: number;
  z: number;
  mode: 'foot' | 'car' | 'moto';
  interior: string;
  friendsNearby: number;
  now?: number;
}

export class GameError extends Error {}

export class GameService {
  constructor(private store: Store) {}

  private async pay(save: PlayerSave, amount: number, kind: TxKind, description: string, out: ServerMsg[]) {
    try {
      const tx = await this.store.applyTransaction(save.userId, amount, kind, description);
      save.balance = tx.balanceAfter;
      out.push({ t: 'tx', tx, balance: save.balance });
    } catch (e) {
      if (e instanceof EconomyError || (e instanceof Error && /Saldo/.test(e.message))) throw new GameError('Saldo insuficiente');
      throw e;
    }
  }

  private discount(save: PlayerSave) {
    return characterById(save.character).ability.id === 'carisma' ? 0.05 : 0;
  }

  private unlockAchievement(save: PlayerSave, id: string | undefined, out: ServerMsg[]) {
    if (!id || save.achievements.includes(id)) return;
    save.achievements.push(id);
    out.push({ t: 'notify', kind: 'success', text: `🏅 Conquista desbloqueada!` });
  }

  async grantXp(save: PlayerSave, amount: number, out: ServerMsg[]): Promise<number> {
    const r = addXp({ level: save.level, xp: save.xp, attributePoints: save.attributePoints }, amount);
    save.level = r.state.level;
    save.xp = r.state.xp;
    save.attributePoints = r.state.attributePoints;
    for (let l = save.level - r.levelsGained + 1; l <= save.level; l++) {
      await this.pay(save, levelUpReward(l), 'event', `Subiu para o nível ${l}`, out);
      if (l === 5) this.unlockAchievement(save, 'nivel-5', out);
      if (l === 10) this.unlockAchievement(save, 'nivel-10', out);
    }
    if (r.levelsGained) out.push({ t: 'notify', kind: 'success', text: `⭐ Nível ${save.level}! +2 pontos de atributo` });
    return r.levelsGained;
  }

  /* ----------------------------- Missões ----------------------------- */

  async startMission(save: PlayerSave, id: string): Promise<ServerMsg[]> {
    const m = missionById(id);
    if (!m) throw new GameError('Missão desconhecida');
    const done = new Set(Object.entries(save.missions).filter(([, p]) => p.status === 'done').map(([k]) => k));
    const existing = save.missions[id];
    if (existing?.status === 'active') return [{ t: 'mission:update', id, progress: existing }];
    if (!isMissionAvailable(m, done, save.level)) throw new GameError('Missão ainda bloqueada');
    save.missions[id] = newProgress(Date.now());
    await this.store.writeSave(save);
    return [{ t: 'mission:update', id, progress: save.missions[id] }, { t: 'notify', kind: 'info', text: `Missão iniciada: ${m.name}` }];
  }

  async missionStep(save: PlayerSave, ctx: PlayerCtx, id: string, stepId: string, data?: { index?: number; answer?: string; score?: number }): Promise<ServerMsg[]> {
    const m = missionById(id);
    const prog = save.missions[id];
    if (!m || !prog) throw new GameError('Missão não iniciada');
    const now = ctx.now ?? Date.now();
    const res = advanceStep(m, prog, stepId, { x: ctx.x, z: ctx.z, mode: ctx.mode, interior: ctx.interior, now, checkAnswer }, data);
    const out: ServerMsg[] = [];
    if (!res.ok) {
      if (res.progress) {
        save.missions[id] = res.progress;
        out.push({ t: 'mission:update', id, progress: res.progress });
      }
      out.push({ t: 'notify', kind: 'warn', text: res.error });
      return out;
    }
    save.missions[id] = res.progress;
    out.push({ t: 'mission:update', id, progress: res.progress });
    const doneStep = m.steps[prog.step];
    if (res.stepDone && doneStep?.kind === 'race') this.bumpDaily(save, 'race', 1);
    if (res.stepDone && doneStep?.kind === 'minigame' && doneStep.game === 'arcade-runner') this.bumpDaily(save, 'minigame', data?.score ?? 0);
    if (res.missionDone) {
      const bonus = m.coopBonus && ctx.friendsNearby > 0 ? 1.25 : 1;
      const money = Math.round(m.reward.money * bonus);
      const xp = Math.round(m.reward.xp * bonus);
      await this.pay(save, money, 'mission', `Missão ${m.id}: ${m.name}`, out);
      const levelUp = await this.grantXp(save, xp, out);
      for (const it of m.reward.items ?? []) if (!save.inventory.includes(it)) save.inventory.push(it);
      this.unlockAchievement(save, m.reward.achievement, out);
      save.stats.missionsDone = (save.stats.missionsDone ?? 0) + 1;
      out.push({ t: 'mission:done', id, reward: { ...m.reward, money, xp }, levelUp });
    }
    await this.store.writeSave(save);
    return out;
  }

  /* ----------------------------- Loja ----------------------------- */

  async buyItem(save: PlayerSave, itemId: string): Promise<ServerMsg[]> {
    const item = itemById(itemId);
    if (!item) throw new GameError('Item desconhecido');
    if (save.inventory.includes(itemId)) throw new GameError('Você já tem este item');
    let price: number;
    try {
      price = priceForItem(itemId, { level: save.level, discount: this.discount(save) });
    } catch (e) {
      throw new GameError((e as Error).message);
    }
    const out: ServerMsg[] = [];
    if (price > 0) await this.pay(save, -price, 'purchase-item', `Compra: ${item.name}`, out);
    save.inventory.push(itemId);
    const clothes = save.inventory.filter((i) => (itemById(i)?.price ?? 0) > 0).length;
    if (clothes >= 5) this.unlockAchievement(save, 'estiloso', out);
    await this.store.writeSave(save);
    out.push({ t: 'notify', kind: 'success', text: `Você comprou ${item.name}!` });
    return out;
  }

  async equip(save: PlayerSave, patch: Partial<Appearance>): Promise<ServerMsg[]> {
    const next: Appearance = { ...save.appearance };
    const slotKey: Record<Slot, keyof Appearance | null> = { shirt: 'shirt', pants: 'pants', shoes: 'shoes', hat: 'hat', glasses: 'glasses', backpack: 'backpack', accessory: 'accessory', hair: null };
    for (const [k, v] of Object.entries(patch) as [keyof Appearance, string | null][]) {
      if (k === 'skin') continue; // tom de pele é fixo do personagem
      if (k === 'hairStyle' || k === 'hairColor') {
        // cabelo: precisa possuir um corte com esse estilo/cor
        const owned = save.inventory.map(itemById).find((i) => i?.slot === 'hair' && (k === 'hairStyle' ? i.variant === v : i.color === v));
        const base = characterById(save.character).baseAppearance;
        if (!owned && base[k] !== v) throw new GameError('Corte de cabelo não comprado');
        (next as any)[k] = v;
        continue;
      }
      if (v === null) {
        if (['shirt', 'pants', 'shoes'].includes(k)) throw new GameError('Esta peça é obrigatória');
        (next as any)[k] = null;
        continue;
      }
      const item = itemById(v);
      if (!item || slotKey[item.slot] !== k) throw new GameError('Item inválido para este espaço');
      if (!save.inventory.includes(v)) throw new GameError('Você não possui este item');
      (next as any)[k] = v;
    }
    save.appearance = next;
    await this.store.writeSave(save);
    return [{ t: 'save', save }];
  }

  /* ----------------------------- Veículos ----------------------------- */

  async buyVehicle(save: PlayerSave, model: string): Promise<ServerMsg[]> {
    const v = vehicleById(model);
    if (!v) throw new GameError('Veículo desconhecido');
    let price: number;
    try {
      price = priceForVehicle(model, { level: save.level, discount: this.discount(save) });
    } catch (e) {
      throw new GameError((e as Error).message);
    }
    const out: ServerMsg[] = [];
    await this.pay(save, -price, 'purchase-vehicle', `Compra: ${v.name}`, out);
    save.vehicles.push({ id: randomUUID(), model, color: v.defaultColor, wheels: 'std', damage: 0, lentTo: null });
    this.unlockAchievement(save, 'primeiro-carro', out);
    await this.store.writeSave(save);
    out.push({ t: 'notify', kind: 'success', text: `🔑 ${v.name} está na sua garagem!` });
    return out;
  }

  private ownVehicle(save: PlayerSave, id: string) {
    const v = save.vehicles.find((v) => v.id === id);
    if (!v) throw new GameError('Veículo não encontrado na sua garagem');
    return v;
  }

  async paintVehicle(save: PlayerSave, id: string, color: string) {
    const v = this.ownVehicle(save, id);
    if (!PAINT_COLORS.includes(color)) throw new GameError('Cor indisponível');
    const out: ServerMsg[] = [];
    await this.pay(save, -priceForPaint(), 'customize', 'Pintura de veículo', out);
    v.color = color;
    await this.store.writeSave(save);
    return out;
  }

  async wheelsVehicle(save: PlayerSave, id: string, style: string) {
    const v = this.ownVehicle(save, id);
    if (!WHEEL_STYLES.some((w) => w.id === style)) throw new GameError('Roda indisponível');
    const out: ServerMsg[] = [];
    const price = priceForWheels(style);
    if (price > 0) await this.pay(save, -price, 'customize', 'Troca de rodas', out);
    v.wheels = style;
    await this.store.writeSave(save);
    return out;
  }

  async repairVehicle(save: PlayerSave, id: string) {
    const v = this.ownVehicle(save, id);
    const price = priceForRepair(v.damage);
    if (price <= 0) throw new GameError('O veículo já está perfeito');
    const out: ServerMsg[] = [];
    await this.pay(save, -price, 'repair', 'Manutenção de veículo', out);
    v.damage = 0;
    await this.store.writeSave(save);
    return out;
  }

  async damageVehicle(save: PlayerSave, id: string, amount: number) {
    const v = save.vehicles.find((v) => v.id === id);
    if (!v) return [];
    const a = Math.max(0, Math.min(15, Math.round(amount))); // por evento
    v.damage = Math.min(100, v.damage + a);
    return [];
  }

  async lendVehicle(save: PlayerSave, id: string, to: string | null, groupUserIds: string[]) {
    const v = this.ownVehicle(save, id);
    if (to && !groupUserIds.includes(to)) throw new GameError('Só é possível emprestar para os amigos do grupo');
    v.lentTo = to;
    await this.store.writeSave(save);
    // envia o save para a garagem mostrar na hora para quem está emprestado
    return [{ t: 'notify', kind: 'info', text: to ? 'Veículo emprestado!' : 'Veículo devolvido à sua garagem' } as ServerMsg, { t: 'save', save } as ServerMsg];
  }

  /* ----------------------------- Trabalhos e multas ----------------------------- */

  async completeJob(save: PlayerSave, jobId: string, startedAt: number, now = Date.now()) {
    const job = JOBS.find((j) => j.id === jobId);
    if (!job) throw new GameError('Trabalho desconhecido');
    if (now - startedAt < 30_000) throw new GameError('Trabalho concluído rápido demais');
    const last = save.stats[`job:${jobId}`] ?? 0;
    if (now - last < 60_000) throw new GameError('Aguarde um pouco antes de repetir este trabalho');
    save.stats[`job:${jobId}`] = now;
    const out: ServerMsg[] = [];
    await this.pay(save, job.pay, 'job', job.name, out);
    await this.grantXp(save, job.xp, out);
    this.bumpDaily(save, 'job', 1);
    await this.store.writeSave(save);
    return out;
  }

  async fine(save: PlayerSave, amount: number, text: string) {
    const out: ServerMsg[] = [];
    const value = Math.min(amount, save.balance); // multa nunca deixa saldo negativo
    if (value > 0) await this.pay(save, -value, 'fine', text, out);
    out.push({ t: 'notify', kind: 'warn', text });
    return out;
  }

  /* ----------------------------- Diárias ----------------------------- */

  private ensureDailyDate(save: PlayerSave) {
    const today = brasiliaDate();
    if (save.daily.date !== today) {
      save.daily = { date: today, done: [] };
      for (const k of Object.keys(save.stats)) if (k.startsWith('daily:')) delete save.stats[k];
    }
    return today;
  }

  bumpDaily(save: PlayerSave, kind: string, amount: number, poi?: string) {
    this.ensureDailyDate(save);
    for (const d of dailiesFor(save.daily.date)) {
      if (d.kind !== kind) continue;
      if (d.poi && d.poi !== poi) continue;
      if (d.id === 'd-walk' && kind === 'distance' && poi !== 'foot') continue;
      if (d.id === 'd-drive' && kind === 'distance' && poi !== 'drive') continue;
      save.stats[`daily:${d.id}`] = (save.stats[`daily:${d.id}`] ?? 0) + amount;
    }
  }

  async claimDaily(save: PlayerSave, id: string) {
    const today = this.ensureDailyDate(save);
    const d = dailiesFor(today).find((x) => x.id === id);
    if (!d) throw new GameError('Desafio não está disponível hoje');
    if (save.daily.done.includes(id)) throw new GameError('Já resgatado hoje');
    if ((save.stats[`daily:${id}`] ?? 0) < d.target) throw new GameError('Desafio ainda não concluído');
    save.daily.done.push(id);
    const out: ServerMsg[] = [];
    await this.pay(save, d.reward.money, 'daily', `Diária: ${d.name}`, out);
    await this.grantXp(save, d.reward.xp, out);
    await this.store.writeSave(save);
    return out;
  }

  async buyFood(save: PlayerSave) {
    const out: ServerMsg[] = [];
    await this.pay(save, -FOOD_PRICE, 'food', 'Lanche', out);
    save.energy = 100;
    save.health = 100;
    await this.store.writeSave(save);
    out.push({ t: 'notify', kind: 'success', text: '😋 Delícia! Energia recarregada.' });
    return out;
  }

  /** Pontuação de minigame fora de missão (conta para diárias). Validação de plausibilidade por tempo. */
  async minigameScore(save: PlayerSave, game: string, score: number, startedAt: number, now = Date.now()) {
    const s = Math.max(0, Math.floor(Number(score) || 0));
    const minMs = s * (game === 'arcade-runner' ? 12 : 400);
    if (now - startedAt < minMs || now - startedAt > 3600_000) throw new GameError('Pontuação inválida');
    if (game === 'arcade-runner') this.bumpDaily(save, 'minigame', s);
    const key = `best:${game}`;
    if (s > (save.stats[key] ?? 0)) save.stats[key] = s;
    await this.store.writeSave(save);
    return [] as ServerMsg[];
  }

  /* ----------------------------- Atributos e casa ----------------------------- */

  async spendAttr(save: PlayerSave, key: keyof Attributes) {
    if (!(key in save.attributes)) throw new GameError('Atributo inválido');
    try {
      const r = spendAttributePoint(save.attributes, save.attributePoints, key);
      save.attributes = r.attrs;
      save.attributePoints = r.points;
    } catch (e) {
      throw new GameError((e as Error).message);
    }
    await this.store.writeSave(save);
    return [{ t: 'save', save } as ServerMsg];
  }

  async homeDecor(save: PlayerSave, key: string, value: string) {
    const allowed: Record<string, string[]> = {
      wall: ['#f1faee', '#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff'],
      bed: ['#3a86ff', '#ff006e', '#06d6a0', '#ffbe0b'],
      rug: ['#e63946', '#457b9d', '#2a9d8f', '#f4a261'],
      poster: ['praia', 'cristo', 'carro', 'futebol', 'fliperama'],
    };
    if (!allowed[key]?.includes(value)) throw new GameError('Opção de decoração inválida');
    save.home.decor[key] = value;
    await this.store.writeSave(save);
    return [{ t: 'save', save } as ServerMsg];
  }
}
