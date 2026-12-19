import { characterById, type CharacterId } from '@gbj/shared';
import type { ShirtLabel } from './Character';

/** Número de cada protagonista nas costas da camisa (números fictícios do time dos amigos). */
const NUMBERS: Record<string, string> = { g: '10', b: '8', j: '11' };

export function shirtLabelFor(character: string | null | undefined, name?: string): ShirtLabel | undefined {
  if (!character || !NUMBERS[character]) return undefined;
  return { num: NUMBERS[character], name: (name || characterById(character as CharacterId).defaultName).slice(0, 10) };
}
