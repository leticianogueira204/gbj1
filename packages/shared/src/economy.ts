/**
 * Regras da economia do Real Virtual (R$V).
 * Funções puras — o servidor as usa para validar TODA movimentação.
 */
import { itemById, vehicleById, PAINT_PRICE, WHEEL_STYLES, REPAIR_PRICE_PER_DAMAGE } from './catalog/items';

export const CURRENCY = 'R$V';
export const STARTING_BALANCE = 1500;
export const MAX_SINGLE_REWARD = 5000;
export const FOOD_PRICE = 15;

export type TxKind =
  | 'start'
  | 'mission'
  | 'daily'
  | 'job'
  | 'race'
  | 'event'
  | 'purchase-item'
  | 'purchase-vehicle'
  | 'customize'
  | 'repair'
  | 'fine'
  | 'fuel'
  | 'food'
  | 'admin';

export interface Transaction {
  id?: string;
  amount: number; // positivo = entrada, negativo = saída
  kind: TxKind;
  description: string;
  balanceAfter: number;
  createdAt?: string;
}

export class EconomyError extends Error {
  constructor(
    public code: 'INSUFFICIENT_FUNDS' | 'INVALID_AMOUNT' | 'UNKNOWN_ITEM' | 'ALREADY_OWNED' | 'LEVEL_TOO_LOW',
    message: string,
  ) {
    super(message);
  }
}

/** Aplica uma movimentação. Lança erro se o saldo ficaria negativo. */
export function applyTx(balance: number, amount: number, kind: TxKind, description: string): Transaction {
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount === 0) {
    throw new EconomyError('INVALID_AMOUNT', 'Valor inválido');
  }
  if (amount > MAX_SINGLE_REWARD && kind !== 'admin') {
    throw new EconomyError('INVALID_AMOUNT', 'Recompensa acima do limite');
  }
  const after = balance + amount;
  if (after < 0) throw new EconomyError('INSUFFICIENT_FUNDS', 'Saldo insuficiente');
  return { amount, kind, description, balanceAfter: after };
}

export function priceForItem(itemId: string, opts: { level: number; discount?: number }): number {
  const item = itemById(itemId);
  if (!item) throw new EconomyError('UNKNOWN_ITEM', 'Item desconhecido');
  if ((item.minLevel ?? 1) > opts.level) throw new EconomyError('LEVEL_TOO_LOW', `Disponível no nível ${item.minLevel}`);
  return Math.round(item.price * (1 - (opts.discount ?? 0)));
}

export function priceForVehicle(vehicleId: string, opts: { level: number; discount?: number }): number {
  const v = vehicleById(vehicleId);
  if (!v) throw new EconomyError('UNKNOWN_ITEM', 'Veículo desconhecido');
  if ((v.minLevel ?? 1) > opts.level) throw new EconomyError('LEVEL_TOO_LOW', `Disponível no nível ${v.minLevel}`);
  return Math.round(v.price * (1 - (opts.discount ?? 0)));
}

export function priceForPaint() {
  return PAINT_PRICE;
}

export function priceForWheels(styleId: string) {
  const w = WHEEL_STYLES.find((w) => w.id === styleId);
  if (!w) throw new EconomyError('UNKNOWN_ITEM', 'Roda desconhecida');
  return w.price;
}

export function priceForRepair(damage: number) {
  return Math.max(0, Math.round(Math.min(100, damage) * REPAIR_PRICE_PER_DAMAGE));
}

/** Multa fictícia por excesso de velocidade ou batida (educativa, valores pequenos). */
export function fineFor(reason: 'speeding' | 'crash' | 'red-light'): { amount: number; text: string } {
  switch (reason) {
    case 'speeding':
      return { amount: 40, text: 'Multa: velocidade acima do permitido' };
    case 'crash':
      return { amount: 25, text: 'Multa: colisão com patrimônio público' };
    case 'red-light':
      return { amount: 30, text: 'Multa: avanço de sinal' };
  }
}

/** Trabalhos fictícios disponíveis (repetíveis). Recompensa por entrega. */
export const JOBS = [
  { id: 'job-acai', name: 'Entregador de Açaí', description: 'Leve açaí do quiosque até os clientes antes que derreta.', pay: 60, xp: 20 },
  { id: 'job-coco', name: 'Vendedor de Água de Coco', description: 'Venda cocos para banhistas na praia.', pay: 45, xp: 15 },
  { id: 'job-dog', name: 'Passeador de Cachorros', description: 'Leve os cachorrinhos do condomínio para passear no calçadão.', pay: 55, xp: 18 },
  { id: 'job-party', name: 'Organizador de Festas', description: 'Monte a decoração de um aniversário na praça.', pay: 120, xp: 40 },
];
