/**
 * Perfis de qualidade gráfica. Escolhidos automaticamente pelo aparelho e ajustados
 * pelo FPS medido; o jogador pode trocar nas Configurações.
 */
export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityProfile {
  level: QualityLevel;
  dpr: number;
  shadows: boolean;
  shadowMapSize: number;
  viewDistance: number;
  npcCount: number;
  trafficCount: number;
  rainDrops: number;
  treeDensity: number;
  antialias: boolean;
}

export const PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', dpr: 0.75, shadows: false, shadowMapSize: 512, viewDistance: 220, npcCount: 12, trafficCount: 8, rainDrops: 1500, treeDensity: 0.4, antialias: false },
  medium: { level: 'medium', dpr: 1, shadows: true, shadowMapSize: 1024, viewDistance: 340, npcCount: 24, trafficCount: 16, rainDrops: 3500, treeDensity: 0.7, antialias: false },
  high: { level: 'high', dpr: Math.min(2, window.devicePixelRatio || 1), shadows: true, shadowMapSize: 2048, viewDistance: 520, npcCount: 40, trafficCount: 26, rainDrops: 7000, treeDensity: 1, antialias: true },
};

export function detectQuality(): QualityLevel {
  const saved = localStorage.getItem('gbj.quality') as QualityLevel | null;
  if (saved && saved in PROFILES) return saved;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as any).deviceMemory || 4;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;
  if (mobile) return cores >= 8 && mem >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
