import type { Attributes } from './catalog/characters';

/** XP necessário para ir do nível n para n+1 */
export function xpForLevel(level: number): number {
  return Math.round(100 * Math.pow(level, 1.35));
}

export const MAX_LEVEL = 30;

export interface LevelState {
  level: number;
  xp: number; // xp dentro do nível atual
  attributePoints: number;
}

/** Adiciona XP e retorna o novo estado + quantos níveis subiu. */
export function addXp(state: LevelState, amount: number): { state: LevelState; levelsGained: number } {
  if (amount < 0 || !Number.isFinite(amount)) throw new Error('XP inválido');
  let { level, xp, attributePoints } = state;
  xp += Math.round(amount);
  let gained = 0;
  while (level < MAX_LEVEL && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level++;
    gained++;
    attributePoints += 2;
  }
  if (level >= MAX_LEVEL) xp = Math.min(xp, xpForLevel(MAX_LEVEL));
  return { state: { level, xp, attributePoints }, levelsGained: gained };
}

export const MAX_ATTRIBUTE = 20;

export function spendAttributePoint(attrs: Attributes, points: number, key: keyof Attributes) {
  if (points <= 0) throw new Error('Sem pontos disponíveis');
  if (attrs[key] >= MAX_ATTRIBUTE) throw new Error('Atributo no máximo');
  return { attrs: { ...attrs, [key]: attrs[key] + 1 }, points: points - 1 };
}

/** Recompensa por subir de nível (moedas) */
export const levelUpReward = (newLevel: number) => 100 + newLevel * 25;

/** Velocidade de corrida a pé em m/s considerando atributos e habilidade especial */
export function runSpeed(attrs: Attributes, abilityId?: string) {
  const base = 6 + attrs.velocidade * 0.12;
  return abilityId === 'arrancada' ? base * 1.15 : base;
}
export const WALK_SPEED = 3.2;

/** Velocidades máximas aceitas pelo servidor por modo (com margem para lag) */
export const MAX_SPEED_BY_MODE = {
  foot: 12,
  car: 48,
  moto: 42,
  boat: 20,
  train: 30,
} as const;

/** Data de "hoje" no horário de Brasília (UTC-3, sem horário de verão desde 2019) */
export function brasiliaDate(now: Date = new Date()): string {
  const t = new Date(now.getTime() - 3 * 3600 * 1000);
  return t.toISOString().slice(0, 10);
}
