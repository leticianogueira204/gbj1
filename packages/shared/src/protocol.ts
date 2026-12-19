/** Mensagens trocadas entre cliente e servidor (Colyseus + REST). */
import type { Appearance, CharacterId, Attributes } from './catalog/characters';
import type { Transaction } from './economy';

export const ROOM_NAME = 'world';
export const CLIENT_SEND_HZ = 15;
export const SERVER_PATCH_MS = 50;

/** Transportes que levam o jogador entre pontos distantes (trem do Corcovado e bondinho). */
export type TravelRoute = 'train-up' | 'train-down' | 'cable-up' | 'cable-down';
export const TRAVEL: Record<TravelRoute, { from: string; to: { x: number; z: number }; label: string }> = {
  'train-up': { from: 'train', to: { x: 0, z: -366 }, label: 'Subir de trenzinho até o Cristo' },
  'train-down': { from: 'cristo', to: { x: -40, z: -132 }, label: 'Descer de trenzinho' },
  'cable-up': { from: 'cablecar', to: { x: 540, z: 470 }, label: 'Subir de bondinho ao Pão de Açúcar' },
  'cable-down': { from: 'sugarloaf', to: { x: 500, z: 340 }, label: 'Descer de bondinho' },
};

export type MoveMode = 'foot' | 'car' | 'moto';

/** cliente → servidor */
export interface MoveMsg {
  x: number; y: number; z: number;
  ry: number; // rotação (yaw)
  vx: number; vz: number;
  anim: 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'wave' | 'celebrate';
  mode: MoveMode;
  vehicleId?: string;
  interior?: string; // id do interior em que está, ou vazio
}

export type ClientMsg =
  | { t: 'move'; d: MoveMsg }
  | { t: 'chat'; text: string }
  | { t: 'quick'; id: string }
  | { t: 'emoji'; e: string }
  | { t: 'mission:start'; id: string }
  | { t: 'mission:step'; id: string; step: string; data?: { index?: number; answer?: string; score?: number } }
  | { t: 'buy:item'; id: string }
  | { t: 'buy:vehicle'; id: string }
  | { t: 'equip'; appearance: Partial<Appearance> }
  | { t: 'vehicle:spawn'; id: string }
  | { t: 'vehicle:paint'; id: string; color: string }
  | { t: 'vehicle:wheels'; id: string; style: string }
  | { t: 'vehicle:repair'; id: string }
  | { t: 'vehicle:lend'; id: string; to: string | null }
  | { t: 'vehicle:damage'; id: string; amount: number }
  | { t: 'job:complete'; id: string; startedAt: number }
  | { t: 'daily:claim'; id: string }
  | { t: 'attr:spend'; key: keyof Attributes }
  | { t: 'home:decor'; key: string; value: string }
  | { t: 'home:permission'; open: boolean }
  | { t: 'home:list' }
  | { t: 'home:visit'; owner: string }
  | { t: 'food:buy' }
  | { t: 'travel'; route: TravelRoute }
  | { t: 'minigame:score'; game: string; score: number; startedAt: number };

/** Perfil salvo e enviado ao cliente após o login */
export interface PlayerSave {
  userId: string;
  username: string;
  displayName: string;
  role: 'player' | 'admin' | 'visitor';
  character: CharacterId;
  appearance: Appearance;
  level: number;
  xp: number;
  attributePoints: number;
  attributes: Attributes;
  balance: number;
  health: number;
  energy: number;
  position: { x: number; y: number; z: number; ry: number };
  inventory: string[];
  vehicles: OwnedVehicle[];
  missions: Record<string, MissionProgress>;
  achievements: string[];
  stats: Record<string, number>;
  playSeconds: number;
  home: { decor: Record<string, string>; open: boolean };
  daily: { date: string; done: string[] };
}

export interface OwnedVehicle {
  id: string; // uuid da instância
  model: string; // id no catálogo
  color: string;
  wheels: string;
  damage: number;
  lentTo: string | null;
}

export interface MissionProgress {
  status: 'active' | 'done';
  step: number;
  collected: number[];
  startedAt: number;
  stepStartedAt: number;
  completedAt?: number;
}

/** servidor → cliente (mensagens fora do estado sincronizado) */
export type ServerMsg =
  | { t: 'save'; save: PlayerSave }
  | { t: 'tx'; tx: Transaction; balance: number }
  | { t: 'notify'; kind: 'info' | 'success' | 'warn' | 'error'; text: string }
  | { t: 'chat'; from: string; name: string; text: string; at: number }
  | { t: 'mission:update'; id: string; progress: MissionProgress }
  | { t: 'mission:done'; id: string; reward: { money: number; xp: number; items?: string[]; achievement?: string }; levelUp?: number }
  | { t: 'correct'; x: number; y: number; z: number; reason: string }
  | { t: 'home:list'; homes: HomeEntry[] }
  | { t: 'home:visit'; owner: string; name: string; character: CharacterId | null; decor: Record<string, string> };

/** Casa de um amigo na lista de visitas */
export interface HomeEntry { userId: string; name: string; character: CharacterId | null; open: boolean; online: boolean }

/** Cada casa fica num "andar" próprio abaixo do condomínio, para os apartamentos não se misturarem. */
export function homeSlot(userId: string, character: CharacterId | null): number {
  if (character === 'g') return 0;
  if (character === 'b') return 1;
  if (character === 'j') return 2;
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 3 + (h % 7);
}
export const HOME_SLOT_SPACING = 14;

export const QUICK_MESSAGES: Record<string, string> = {
  'q-hi': 'Oi! 👋',
  'q-come': 'Vem cá!',
  'q-wait': 'Me espera!',
  'q-mission': 'Bora fazer missão?',
  'q-race': 'Bora apostar corrida?',
  'q-home': 'Vem na minha casa!',
  'q-gg': 'Mandou bem! 🏆',
  'q-bye': 'Tchau, até amanhã!',
};

export const EMOJIS = ['😀', '😂', '😎', '🤙', '👍', '🔥', '⚽', '🏖️', '🚗', '🕵️', '❤️', '🎉'];
