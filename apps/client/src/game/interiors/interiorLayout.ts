import { poiById, homeSlot, HOME_SLOT_SPACING, type PoiKind } from '@gbj/shared';
import { useGame } from '../../state/store';

/** Os interiores ficam logo abaixo do estabelecimento, isolados da rua. */
export const INTERIOR_Y = -60;

export type SpotAction =
  | 'exit'
  | 'shop'
  | 'hair'
  | 'dealer'
  | 'garage'
  | 'loaner'
  | 'home'
  | 'rest'
  | 'eat'
  | 'arcade'
  | 'jobs'
  | 'exhibit';

export interface Spot {
  x: number; // relativo ao centro do interior
  z: number;
  label: string;
  action: SpotAction;
  text?: string;
}

export interface InteriorDef {
  w: number;
  d: number;
  h: number;
  floor: string;
  wall: string;
  spots: Spot[];
  /** paredes internas [x, z, largura, profundidade] */
  inner?: [number, number, number, number][];
}

const exit = (d: number): Spot => ({ x: 0, z: d / 2 - 1.5, label: 'Sair', action: 'exit' });

export const INTERIORS: Partial<Record<PoiKind | 'boathouse' | 'stadium', InteriorDef>> = {
  home: {
    w: 22, d: 16, h: 4, floor: '#c8a27a', wall: '#f1faee',
    inner: [[-5.5, -2, 0.3, 12], [5.5, -2, 0.3, 12], [-8.25, 1, 5.5, 0.3], [8.25, 1, 5.5, 0.3]],
    spots: [
      exit(16),
      { x: -8, z: -5, label: 'Deitar na cama (descansar)', action: 'rest' },
      { x: 0, z: -4, label: 'Decorar a casa', action: 'home' },
      { x: 8, z: -5, label: 'Lanchar na cozinha', action: 'eat' },
      { x: 8, z: 4, label: 'Banheiro: arrumar o visual', action: 'hair' },
    ],
  },
  clothing: { w: 18, d: 14, h: 4.5, floor: '#e9ecef', wall: '#ffc8dd', spots: [exit(14), { x: 0, z: -4, label: 'Ver roupas e acessórios', action: 'shop' }] },
  mall: {
    w: 40, d: 26, h: 7, floor: '#f8f9fa', wall: '#bde0fe',
    spots: [
      exit(26),
      { x: -14, z: -9, label: 'Loja Moda Verão', action: 'shop' },
      { x: -4, z: -9, label: 'Barbearia Navalha de Ouro', action: 'hair' },
      { x: 6, z: -9, label: 'Praça de alimentação (R$V 15)', action: 'eat' },
      { x: 15, z: -9, label: 'Agência de Trabalhos', action: 'jobs' },
    ],
  },
  arcade: { w: 20, d: 16, h: 4, floor: '#240046', wall: '#3c096c', spots: [exit(16), { x: -5, z: -5, label: 'Jogar Pixel Corredor', action: 'arcade' }, { x: 5, z: -5, label: 'Jogar Pixel Corredor', action: 'arcade' }] },
  restaurant: { w: 18, d: 14, h: 4, floor: '#d4a373', wall: '#ffe5b4', spots: [exit(14), { x: 0, z: -4.5, label: 'Pedir um prato (R$V 15)', action: 'eat' }] },
  dealer: { w: 30, d: 20, h: 6, floor: '#dee2e6', wall: '#ffffff', spots: [exit(20), { x: 0, z: -6, label: 'Falar com o vendedor', action: 'dealer' }] },
  garage: {
    w: 24, d: 18, h: 5, floor: '#6c757d', wall: '#adb5bd',
    spots: [exit(18), { x: -6, z: -5, label: 'Minha garagem', action: 'garage' }, { x: 6, z: -5, label: 'Pegar o carro emprestado da Dona Neide', action: 'loaner' }],
  },
  museum: {
    w: 30, d: 20, h: 6, floor: '#e9d8a6', wall: '#f1e3c6',
    spots: [
      exit(20),
      { x: -9, z: -6, label: 'Ver exposição', action: 'exhibit', text: 'Mapa antigo da baía, desenhado à mão por O. Lessa (1985).' },
      { x: 0, z: -7, label: 'Ver exposição', action: 'exhibit', text: 'Vitrine vazia: "Bússola do Navegador — em restauração".' },
      { x: 9, z: -6, label: 'Ver exposição', action: 'exhibit', text: 'Fotos das tartarugas-marinhas da costa carioca.' },
    ],
  },
  shop: { w: 18, d: 14, h: 5, floor: '#ccd5ae', wall: '#e9edc9', spots: [exit(14), { x: 0, z: -4, label: 'Ler um livro', action: 'exhibit', text: 'Você aprendeu curiosidades sobre a história da cidade!' }] },
};

export function interiorFor(poiId: string): InteriorDef | undefined {
  const p = poiById(poiId);
  return INTERIORS[p.kind];
}

/** Centro do interior no mundo */
export function interiorOrigin(poiId: string) {
  const p = poiById(poiId);
  if (p.kind === 'home') {
    // cada casa num andar próprio: a minha ou a do amigo que estou visitando
    const g = useGame.getState();
    const owner = g.homeVisit ?? (g.save ? { owner: g.save.userId, character: g.save.character } : null);
    const slot = owner ? homeSlot(owner.owner, owner.character) : 0;
    return { x: p.x, y: INTERIOR_Y - slot * HOME_SLOT_SPACING, z: p.z };
  }
  return { x: p.x, y: INTERIOR_Y, z: p.z };
}

/** Pontos de interação do interior (na casa de um amigo não dá para decorar). */
export function interiorSpots(poiId: string): Spot[] {
  const def = interiorFor(poiId);
  if (!def) return [];
  const visiting = poiById(poiId).kind === 'home' && !!useGame.getState().homeVisit;
  return visiting ? def.spots.filter((s) => s.action !== 'home') : def.spots;
}
