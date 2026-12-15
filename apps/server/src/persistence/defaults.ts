import { BASE_ATTRIBUTES, SPAWN, STARTING_BALANCE, characterById, type PlayerSave } from '@gbj/shared';
import type { UserRecord } from './types';

export function freshSave(u: UserRecord): PlayerSave {
  const ch = characterById(u.character ?? 'g');
  return {
    userId: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    character: ch.id,
    appearance: { ...ch.baseAppearance },
    level: 1,
    xp: 0,
    attributePoints: 0,
    attributes: { ...BASE_ATTRIBUTES },
    balance: STARTING_BALANCE,
    health: 100,
    energy: 100,
    position: { x: SPAWN.x, y: SPAWN.y, z: SPAWN.z, ry: 0 },
    inventory: [ch.baseAppearance.shirt, ch.baseAppearance.pants, ch.baseAppearance.shoes, ...(ch.baseAppearance.accessory ? [ch.baseAppearance.accessory] : [])],
    vehicles: [],
    missions: {},
    achievements: [],
    stats: {},
    playSeconds: 0,
    home: { decor: {}, open: true },
    daily: { date: '', done: [] },
  };
}
