/** Desafios diários — 3 por dia, sorteados de forma determinística pela data de Brasília. */
import { brasiliaDate } from './progression';

export interface DailyDef {
  id: string;
  name: string;
  description: string;
  kind: 'visit' | 'distance' | 'job' | 'race' | 'minigame' | 'collect';
  target: number;
  poi?: string;
  reward: { money: number; xp: number };
}

export const DAILY_POOL: DailyDef[] = [
  { id: 'd-beach', name: 'Dia de Praia', description: 'Visite a Praia de Copacabana', kind: 'visit', poi: 'beach', target: 1, reward: { money: 80, xp: 40 } },
  { id: 'd-walk', name: 'Caminhante', description: 'Ande 1 km a pé', kind: 'distance', target: 1000, reward: { money: 100, xp: 50 } },
  { id: 'd-drive', name: 'Motorista', description: 'Dirija 3 km', kind: 'distance', target: 3000, reward: { money: 120, xp: 60 } },
  { id: 'd-job', name: 'Trabalhador', description: 'Complete 2 trabalhos', kind: 'job', target: 2, reward: { money: 150, xp: 70 } },
  { id: 'd-arcade', name: 'Fliperama', description: 'Faça 300 pontos no Pixel Corredor', kind: 'minigame', target: 300, reward: { money: 90, xp: 50 } },
  { id: 'd-mall', name: 'Compras', description: 'Visite o Shopping Onda Azul', kind: 'visit', poi: 'mall', target: 1, reward: { money: 60, xp: 30 } },
  { id: 'd-coins', name: 'Caça-Moedas', description: 'Encontre 5 moedas escondidas pela cidade', kind: 'collect', target: 5, reward: { money: 150, xp: 60 } },
  { id: 'd-square', name: 'Praça', description: 'Encontre os amigos na Praça do Coreto', kind: 'visit', poi: 'square', target: 1, reward: { money: 70, xp: 40 } },
  { id: 'd-garage', name: 'Mecânico', description: 'Visite a Garagem dos Amigos', kind: 'visit', poi: 'garage', target: 1, reward: { money: 60, xp: 30 } },
  { id: 'd-race', name: 'Corredor', description: 'Complete qualquer corrida', kind: 'race', target: 1, reward: { money: 140, xp: 70 } },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function dailiesFor(date: string = brasiliaDate()): DailyDef[] {
  const pool = [...DAILY_POOL];
  const out: DailyDef[] = [];
  let seed = hash(date);
  while (out.length < 3) {
    const idx = seed % pool.length;
    out.push(pool.splice(idx, 1)[0]);
    seed = hash(String(seed));
  }
  return out;
}
