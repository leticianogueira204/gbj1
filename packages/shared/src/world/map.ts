/**
 * Mapa lógico da cidade fictícia "Rio de Verão" (inspirada no Rio de Janeiro).
 * Coordenadas em metros. Eixo X = leste(+)/oeste(-). Eixo Z = sul(+)/norte(-).
 * O oceano fica ao sul (z > OCEAN_Z). Y é altura.
 *
 * Este arquivo é usado pelo cliente (renderização, minimapa, GPS) e pelo servidor
 * (validação de posição, áreas desbloqueadas, conclusão de etapas de missão).
 */

export const WORLD_HALF = 600; // o mapa vai de -600 a 600 nos dois eixos
export const OCEAN_Z = 430; // a partir daqui é mar
export const BEACH_Z = 372; // faixa de areia entre BEACH_Z e OCEAN_Z

export type DistrictId = 'copacabana' | 'centro' | 'lagoa' | 'maracana' | 'corcovado' | 'urca';

export interface District {
  id: DistrictId;
  name: string;
  /** retângulo [minX, minZ, maxX, maxZ] */
  rect: [number, number, number, number];
  /** capítulo em que a região é desbloqueada (1 = início) */
  unlockChapter: number;
  color: string;
}

export const DISTRICTS: District[] = [
  { id: 'copacabana', name: 'Copacabana', rect: [-150, 40, 440, 600], unlockChapter: 1, color: '#f4c95d' },
  { id: 'urca', name: 'Urca e Pão de Açúcar', rect: [440, 40, 600, 600], unlockChapter: 5, color: '#9ad1d4' },
  { id: 'centro', name: 'Centro e Lapa', rect: [150, -600, 600, 40], unlockChapter: 2, color: '#e07a5f' },
  { id: 'corcovado', name: 'Corcovado', rect: [-150, -600, 150, 40], unlockChapter: 5, color: '#81b29a' },
  { id: 'lagoa', name: 'Lagoa', rect: [-600, -100, -150, 600], unlockChapter: 3, color: '#3d9be9' },
  { id: 'maracana', name: 'Maracanã', rect: [-600, -600, -150, -100], unlockChapter: 4, color: '#c77dff' },
];

export function districtAt(x: number, z: number): District | undefined {
  return DISTRICTS.find((d) => x >= d.rect[0] && x < d.rect[2] && z >= d.rect[1] && z < d.rect[3]);
}

export function isUnlocked(x: number, z: number, chapter: number): boolean {
  const d = districtAt(x, z);
  if (!d) return false;
  return d.unlockChapter <= chapter;
}

/* ------------------------------------------------------------------ */
/* Ruas: malha viária (segmentos retos). Usada para render, GPS e trânsito */
/* ------------------------------------------------------------------ */

export interface Road {
  id: string;
  name: string;
  a: [number, number];
  b: [number, number];
  width: number;
}

const avenues: Road[] = [
  { id: 'orla', name: 'Avenida da Orla', a: [-560, 352], b: [600, 352], width: 16 },
  { id: 'av-central', name: 'Avenida Central do Verão', a: [-560, 40], b: [600, 40], width: 14 },
  { id: 'av-norte', name: 'Avenida das Arcadas', a: [-560, -300], b: [600, -300], width: 14 },
  { id: 'av-sul', name: 'Rua das Gaivotas', a: [-150, 200], b: [440, 200], width: 10 },
  { id: 'r-lagoa', name: 'Contorno da Lagoa', a: [-560, -100], b: [-150, -100], width: 10 },
  { id: 'r-lagoa-s', name: 'Rua do Remo', a: [-560, 352], b: [-560, -560], width: 10 },
  { id: 'r-x-150', name: 'Rua do Farol', a: [-150, 352], b: [-150, -560], width: 12 },
  { id: 'r-x0', name: 'Rua Tamarindo', a: [0, 352], b: [0, 40], width: 10 },
  { id: 'r-x150', name: 'Rua dos Bondes', a: [150, 352], b: [150, -560], width: 12 },
  { id: 'r-x300', name: 'Rua do Samba', a: [300, 352], b: [300, -560], width: 10 },
  { id: 'r-x440', name: 'Avenida do Bondinho', a: [440, 352], b: [440, -560], width: 12 },
  { id: 'r-centro-n', name: 'Rua da Biblioteca', a: [150, -450], b: [600, -450], width: 10 },
  { id: 'r-marac', name: 'Avenida do Estádio', a: [-560, -450], b: [-150, -450], width: 12 },
  { id: 'r-corc', name: 'Estrada do Mirante', a: [-150, -150], b: [150, -150], width: 8 },
];

export const ROADS: Road[] = avenues;

/* ------------------------------------------------------------------ */
/* Pontos de interesse                                                  */
/* ------------------------------------------------------------------ */

export type PoiKind =
  | 'home'
  | 'shop'
  | 'clothing'
  | 'dealer'
  | 'garage'
  | 'gas'
  | 'restaurant'
  | 'arcade'
  | 'mall'
  | 'park'
  | 'square'
  | 'landmark'
  | 'npc'
  | 'museum'
  | 'clue';

export interface Poi {
  id: string;
  name: string;
  kind: PoiKind;
  x: number;
  z: number;
  /** pode entrar (tem interior) */
  enterable?: boolean;
  district: DistrictId;
}

export const POIS: Poi[] = [
  // Copacabana — área inicial
  { id: 'condo', name: 'Condomínio Brisa do Mar', kind: 'home', x: 70, z: 120, enterable: true, district: 'copacabana' },
  { id: 'mall', name: 'Shopping Onda Azul', kind: 'mall', x: 240, z: 110, enterable: true, district: 'copacabana' },
  { id: 'arcade', name: 'Fliperama Pixel Praia', kind: 'arcade', x: 360, z: 270, enterable: true, district: 'copacabana' },
  { id: 'clothing', name: 'Loja Estilo Carioca', kind: 'clothing', x: 210, z: 270, enterable: true, district: 'copacabana' },
  { id: 'restaurant', name: 'Restaurante Sabor da Orla', kind: 'restaurant', x: 80, z: 300, enterable: true, district: 'copacabana' },
  { id: 'dealer', name: 'Concessionária Rodas do Sol', kind: 'dealer', x: -90, z: 280, enterable: true, district: 'copacabana' },
  { id: 'garage', name: 'Garagem dos Amigos', kind: 'garage', x: 40, z: 60, enterable: true, district: 'copacabana' },
  { id: 'gas', name: 'Posto Coqueiro', kind: 'gas', x: -60, z: 70, district: 'copacabana' },
  { id: 'square', name: 'Praça do Coreto', kind: 'square', x: 150, z: 290, district: 'copacabana' },
  { id: 'beach', name: 'Praia de Copacabana', kind: 'landmark', x: 150, z: 400, district: 'copacabana' },
  { id: 'kiosk', name: 'Quiosque do Seu Didi', kind: 'npc', x: 300, z: 372, district: 'copacabana' },
  { id: 'fort', name: 'Forte da Ponta', kind: 'landmark', x: 420, z: 410, district: 'copacabana' },
  // Urca
  { id: 'sugarloaf', name: 'Pão de Açúcar', kind: 'landmark', x: 540, z: 470, district: 'urca' },
  { id: 'cablecar', name: 'Estação do Bondinho', kind: 'landmark', x: 500, z: 330, district: 'urca' },
  // Centro e Lapa
  { id: 'arcs', name: 'Arcos da Lapa', kind: 'landmark', x: 300, z: -250, district: 'centro' },
  { id: 'museum', name: 'Museu da Memória Carioca', kind: 'museum', x: 380, z: -400, enterable: true, district: 'centro' },
  { id: 'stairs', name: 'Escadaria Colorida', kind: 'landmark', x: 220, z: -340, district: 'centro' },
  { id: 'library', name: 'Biblioteca Real', kind: 'shop', x: 520, z: -480, enterable: true, district: 'centro' },
  // Lagoa
  { id: 'lagoon', name: 'Lagoa Rodrigo de Freitas', kind: 'landmark', x: -360, z: 140, district: 'lagoa' },
  { id: 'boathouse', name: 'Clube de Remo', kind: 'npc', x: -230, z: 250, enterable: true, district: 'lagoa' },
  { id: 'park', name: 'Parque das Palmeiras', kind: 'park', x: -420, z: -40, district: 'lagoa' },
  // Maracanã
  { id: 'stadium', name: 'Estádio Maracanã', kind: 'landmark', x: -360, z: -330, enterable: true, district: 'maracana' },
  { id: 'kart', name: 'Kartódromo Norte', kind: 'npc', x: -500, z: -520, district: 'maracana' },
  // Corcovado
  { id: 'train', name: 'Estação do Trenzinho', kind: 'landmark', x: -40, z: -140, district: 'corcovado' },
  { id: 'cristo', name: 'Cristo Redentor', kind: 'landmark', x: 0, z: -380, district: 'corcovado' },
];

export const poiById = (id: string): Poi => {
  const p = POIS.find((p) => p.id === id);
  if (!p) throw new Error(`POI desconhecido: ${id}`);
  return p;
};

/** Ponto de nascimento padrão (em frente ao condomínio) */
export const SPAWN = { x: 70, y: 2, z: 160 };

/** Morros (colisão e render). Centro, raio da base, altura. */
export const HILLS = [
  { id: 'corcovado', x: 0, z: -380, r: 150, h: 120 },
  { id: 'sugarloaf', x: 540, z: 470, r: 55, h: 90 },
  { id: 'urca-hill', x: 590, z: 380, r: 40, h: 45 },
  { id: 'dois-irmaos', x: -560, z: 420, r: 70, h: 70 },
];

export function distance2d(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}
