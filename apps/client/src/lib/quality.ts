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

/** Nome da placa de vídeo (quando o navegador informa), usado para escolher o modo automático. */
export function gpuName(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl') || c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** true quando o jogador não escolheu a qualidade na mão (modo Automático). */
export const isAutoQuality = () => !localStorage.getItem('gbj.quality.manual');

let detected: QualityLevel | null = null;
/** Escolhe o perfil pelo aparelho: placa de vídeo, núcleos, memória e tipo de tela. */
export function autoQuality(): QualityLevel {
  if (detected) return detected;
  const gpu = gpuName().toLowerCase();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as any).deviceMemory || 4;
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;
  let q: QualityLevel;
  if (/swiftshader|llvmpipe|software|mali-4|mali-t|adreno \(tm\) [2-5]\d\d|powervr sgx/.test(gpu)) q = 'low';
  else if (mobile) q = /apple gpu|adreno \(tm\) (7\d\d|6[4-9]\d)|mali-g7[1-9]|mali-g[6-9]1\d|immortalis/.test(gpu) || (cores >= 8 && mem >= 6) ? 'medium' : 'low';
  else if (/nvidia|geforce|radeon|amd|apple m\d|apple gpu/.test(gpu)) q = 'high';
  else if (/intel/.test(gpu)) q = cores >= 8 ? 'medium' : 'low';
  else q = cores >= 8 ? 'high' : 'medium';
  detected = q;
  return q;
}

export function detectQuality(): QualityLevel {
  const saved = localStorage.getItem('gbj.quality') as QualityLevel | null;
  if (!isAutoQuality() && saved && saved in PROFILES) return saved;
  return autoQuality();
}

/** Quantidade de partículas por perfil. */
export const FX_SCALE: Record<QualityLevel, number> = { low: 0.4, medium: 0.75, high: 1 };

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
