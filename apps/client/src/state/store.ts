import { create } from 'zustand';
import type { PlayerSave, DialogueLine, CharacterId, HomeEntry } from '@gbj/shared';
import type { SessionInfo } from '../lib/api';
import { detectQuality, type QualityLevel } from '../lib/quality';

export type Screen = 'title' | 'login' | 'select' | 'loading' | 'game' | 'admin';
export type Menu = null | 'map' | 'missions' | 'inventory' | 'shop' | 'garage' | 'customize' | 'friends' | 'ranking' | 'profile' | 'settings' | 'dealer' | 'home' | 'jobs' | 'hair' | 'homes';

export interface Notice {
  id: number;
  kind: 'info' | 'success' | 'warn' | 'error';
  text: string;
}

export interface ChatLine {
  from: string;
  name: string;
  text: string;
  at: number;
}

export interface Prompt {
  label: string;
  action: () => void;
}

interface Settings {
  music: number;
  sfx: number;
  ambient: number;
  camSensitivity: number;
  quality: QualityLevel;
  showFps: boolean;
  /** controles do carro no celular */
  driveControls?: 'buttons' | 'wheel' | 'joystick';
}

export interface Celebration { id: number; kind: 'mission' | 'level'; title: string; subtitle?: string; money?: number; xp?: number; extra?: string }

interface GameStore {
  screen: Screen;
  session: SessionInfo | null;
  save: PlayerSave | null;
  connected: boolean;
  menu: Menu;
  notices: Notice[];
  celebrations: Celebration[];
  chat: ChatLine[];
  unreadChat: number;
  trackedMission: string | null;
  /** destino marcado pelo jogador no mapa (GPS) */
  waypoint: { x: number; z: number; name: string } | null;
  /** casa de amigo sendo visitada (null = a própria) */
  homeVisit: { owner: string; name: string; character: CharacterId | null; decor: Record<string, string> } | null;
  homeList: HomeEntry[] | null;
  prompt: Prompt | null;
  dialogue: { lines: DialogueLine[]; index: number; onDone?: () => void } | null;
  puzzle: { missionId: string; stepId: string; question: string; hints: string[] } | null;
  minigame: { game: 'arcade-runner' | 'footvolley' | 'keepy-uppy'; target: number; onScore: (s: number) => void } | null;
  cutscene: { lines: DialogueLine[]; title: string } | null;
  firstPerson: boolean;
  interior: string; // id do POI cujo interior está aberto
  vehicle: string; // veículo em que o jogador está
  timeOfDay: number;
  weather: string;
  forcedWeather: string | null;
  settings: Settings;
  playersVersion: number; // incrementa quando jogadores remotos mudam (minimapa/amigos)

  set: (p: Partial<GameStore>) => void;
  notify: (kind: Notice['kind'], text: string) => void;
  dismiss: (id: number) => void;
  celebrate: (c: Omit<Celebration, 'id'>) => void;
  updateSettings: (p: Partial<Settings>) => void;
}

const savedSettings = (() => {
  try {
    return JSON.parse(localStorage.getItem('gbj.settings') ?? '{}');
  } catch {
    return {};
  }
})();

let nid = 1;

export const useGame = create<GameStore>((set, get) => ({
  screen: 'title',
  session: null,
  save: null,
  connected: false,
  menu: null,
  notices: [],
  celebrations: [],
  chat: [],
  unreadChat: 0,
  trackedMission: localStorage.getItem('gbj.tracked'),
  waypoint: null,
  homeVisit: null,
  homeList: null,
  prompt: null,
  dialogue: null,
  puzzle: null,
  minigame: null,
  cutscene: null,
  firstPerson: false,
  interior: '',
  vehicle: '',
  timeOfDay: 9,
  weather: 'sun',
  forcedWeather: null,
  settings: { music: 0.6, sfx: 0.8, ambient: 0.6, camSensitivity: 1, showFps: false, ...savedSettings, quality: detectQuality() },
  playersVersion: 0,

  set: (p) => {
    if (p.trackedMission !== undefined) {
      if (p.trackedMission) localStorage.setItem('gbj.tracked', p.trackedMission);
      else localStorage.removeItem('gbj.tracked');
    }
    set(p);
  },
  notify: (kind, text) => {
    const id = nid++;
    set({ notices: [...get().notices.slice(-3), { id, kind, text }] });
    setTimeout(() => get().dismiss(id), kind === 'error' || kind === 'warn' ? 4500 : 3200);
  },
  dismiss: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
  celebrate: (c) => set({ celebrations: [...get().celebrations.slice(-3), { ...c, id: nid++ }] }),
  updateSettings: (p) => {
    const settings = { ...get().settings, ...p };
    localStorage.setItem('gbj.settings', JSON.stringify(settings));
    if (p.quality) localStorage.setItem('gbj.quality', p.quality);
    set({ settings });
  },
}));

/* ---------------- estado mutável de alta frequência (fora do React) ---------------- */

export const input = {
  moveX: 0, // -1..1 (joystick/teclado)
  moveY: 0,
  run: false,
  jump: false,
  camDX: 0, // acumulado de arraste de câmera (px)
  camDY: 0,
  brake: false,
  interact: false,
};

/** Emote curto (acenar, comemorar): toca enquanto o jogador está parado e volta ao normal sozinho. */
let emoteTimer: ReturnType<typeof setTimeout> | undefined;
export function playEmote(anim: 'wave' | 'celebrate', ms = 2000) {
  if (local.vehicleId) return;
  local.anim = anim;
  clearTimeout(emoteTimer);
  emoteTimer = setTimeout(() => { if (local.anim === anim) local.anim = 'idle'; }, ms);
}

export const local = {
  x: 70,
  y: 2,
  z: 160,
  ry: 0,
  speed: 0,
  mode: 'foot' as 'foot' | 'car' | 'moto',
  vehicleId: '' as string,
  anim: 'idle' as 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'wave' | 'celebrate',
  teleport: null as null | { x: number; y: number; z: number },
  cameraYaw: 0,
  cameraPitch: 0.35,
};
