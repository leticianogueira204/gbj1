export type MissionCategory =
  | 'investigacao'
  | 'exploracao'
  | 'resgate'
  | 'sobrevivencia'
  | 'corrida'
  | 'entrega'
  | 'esporte'
  | 'quebra-cabeca'
  | 'npc'
  | 'evento';

/** Etapas genéricas. Cada uma é validada no servidor. */
export type MissionStep =
  | { kind: 'goto'; id: string; text: string; x: number; z: number; radius?: number; vehicle?: boolean }
  | { kind: 'talk'; id: string; text: string; npc: string; lines: DialogueLine[] }
  | { kind: 'enter'; id: string; text: string; poi: string }
  | { kind: 'collect'; id: string; text: string; items: { x: number; z: number; label: string }[] }
  | { kind: 'puzzle'; id: string; text: string; question: string; hints: string[] }
  | {
      kind: 'race';
      id: string;
      text: string;
      checkpoints: { x: number; z: number }[];
      timeLimit: number;
      vehicle: 'any' | 'foot' | 'car';
    }
  | { kind: 'deliver'; id: string; text: string; from: { x: number; z: number }; to: { x: number; z: number }; timeLimit: number }
  | { kind: 'minigame'; id: string; text: string; game: 'arcade-runner' | 'footvolley' | 'keepy-uppy'; target: number }
  | { kind: 'shelter'; id: string; text: string; x: number; z: number; timeLimit: number; weather: 'storm' };

export interface DialogueLine {
  speaker: string; // id do NPC ou 'player'
  text: string;
}

export interface MissionReward {
  money: number;
  xp: number;
  items?: string[];
  achievement?: string;
}

export interface Mission {
  id: string; // 1. identificação
  name: string; // 2. nome
  description: string; // 3. descrição
  objective: string; // 4. objetivo
  location: string; // 5. localização (id do POI principal)
  chapter: 1 | 2 | 3 | 4 | 5;
  main: boolean;
  category: MissionCategory;
  unlock: { requires: string[]; minLevel?: number }; // 6. condições de desbloqueio
  steps: MissionStep[]; // 7. etapas
  reward: MissionReward; // 8. recompensas
  completion: string; // 9. critérios de conclusão
  difficulty: 1 | 2 | 3 | 4 | 5;
  coopBonus?: boolean; // bônus de 25% se 2+ amigos estiverem juntos
  cutscene?: DialogueLine[]; // cena ao concluir
}

export interface NpcDef {
  id: string;
  name: string;
  x: number;
  z: number;
  color: string;
  role: string;
}
