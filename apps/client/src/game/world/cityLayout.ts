/**
 * Gera de forma determinística o layout urbano a partir dos dados de `shared/world`:
 * prédios, casas, árvores, postes. Usado para render (instancing) e colisão.
 */
import { ROADS, POIS, HILLS, DISTRICTS, OCEAN_Z, BEACH_Z, districtAt, type DistrictId } from '@gbj/shared';
import { NPCS, ALL_MISSIONS } from '@gbj/shared';

/** pontos onde as missões pedem para o jogador pisar: nunca pode ter prédio em cima */
const MISSION_SPOTS: { x: number; z: number }[] = ALL_MISSIONS.flatMap((m) =>
  m.steps.flatMap((s) =>
    s.kind === 'collect' ? s.items
      : s.kind === 'race' ? s.checkpoints
        : s.kind === 'deliver' ? [s.from, s.to]
          : s.kind === 'goto' || s.kind === 'shelter' ? [{ x: s.x, z: s.z }]
            : []),
);
const overSpot = (b: { x: number; z: number; w: number; d: number }) =>
  MISSION_SPOTS.some((p) => Math.abs(p.x - b.x) < b.w / 2 + 4 && Math.abs(p.z - b.z) < b.d / 2 + 4);

export interface Building {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
  kind: 'tower' | 'house' | 'shop' | 'colonial';
  district: DistrictId;
}

export interface Tree {
  x: number;
  z: number;
  s: number;
  palm: boolean;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LAGOON = { x: -360, z: 140, r: 110 };
export const STADIUM = { x: -360, z: -330, r: 70 };

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

export function nearRoad(x: number, z: number, margin: number) {
  return ROADS.some((r) => distToSegment(x, z, r.a[0], r.a[1], r.b[0], r.b[1]) < r.width / 2 + margin);
}

export function blocked(x: number, z: number, radius: number) {
  if (z > BEACH_Z - 18 - radius) return true; // calçadão, areia e mar
  if (Math.hypot(x - LAGOON.x, z - LAGOON.z) < LAGOON.r + 18 + radius) return true;
  if (Math.hypot(x - STADIUM.x, z - STADIUM.z) < STADIUM.r + 25 + radius) return true;
  for (const h of HILLS) if (Math.hypot(x - h.x, z - h.z) < h.r + radius) return true;
  for (const p of POIS) if (Math.hypot(x - p.x, z - (p.z - 12)) < 34 + radius) return true;
  for (const n of NPCS) if (Math.hypot(x - n.x, z - n.z) < 10 + radius) return true;
  if (nearRoad(x, z, radius + 3)) return true;
  // arcos da lapa e escadaria
  if (Math.abs(z + 250) < 20 + radius && Math.abs(x - 300) < 80) return true;
  // parque
  if (Math.hypot(x + 420, z + 40) < 60 + radius) return true;
  // kartódromo
  if (x < -280 && z < -440) return true;
  return false;
}

const PALETTES: Record<DistrictId, string[]> = {
  copacabana: ['#f2e8cf', '#e9d8a6', '#f6bd60', '#f7ede2', '#84a59d', '#f28482', '#bde0fe', '#ffffff'],
  centro: ['#e07a5f', '#f2cc8f', '#81b29a', '#f4f1de', '#3d405b', '#ffb4a2', '#e5989b'],
  lagoa: ['#ffffff', '#caf0f8', '#ade8f4', '#f1faee', '#a8dadc'],
  maracana: ['#e9edc9', '#ccd5ae', '#fefae0', '#faedcd', '#d4a373'],
  corcovado: ['#dde5b6', '#adc178'],
  urca: ['#fefae0', '#e9edc9', '#faedcd'],
};

export function generateCity(seed = 1977) {
  const r = rng(seed);
  const buildings: Building[] = [];
  const trees: Tree[] = [];
  const lamps: { x: number; z: number; ry: number }[] = [];

  // grade de lotes
  for (let x = -590; x <= 590; x += 22) {
    for (let z = -590; z <= 590; z += 22) {
      const jx = x + (r() - 0.5) * 6;
      const jz = z + (r() - 0.5) * 6;
      const d = districtAt(jx, jz);
      if (!d) continue;
      if (d.id === 'corcovado' && r() < 0.85) continue;
      const w = 10 + r() * 8;
      const dp = 10 + r() * 8;
      if (blocked(jx, jz, Math.max(w, dp) / 2)) continue;
      if (r() < 0.12) continue; // respiros (pracinhas, estacionamentos)
      let h: number;
      let kind: Building['kind'];
      const pal = PALETTES[d.id];
      if (d.id === 'copacabana' || d.id === 'lagoa') {
        const nearBeach = jz > 250;
        kind = nearBeach || r() < 0.55 ? 'tower' : 'house';
        h = kind === 'tower' ? 18 + r() * (nearBeach ? 40 : 26) : 6 + r() * 4;
      } else if (d.id === 'centro') {
        kind = r() < 0.5 ? 'colonial' : 'tower';
        h = kind === 'colonial' ? 9 + r() * 6 : 25 + r() * 45;
      } else {
        kind = r() < 0.5 ? 'house' : 'shop';
        h = kind === 'house' ? 5 + r() * 4 : 8 + r() * 10;
      }
      buildings.push({ x: jx, z: jz, w, d: dp, h, color: pal[Math.floor(r() * pal.length)], kind, district: d.id });
    }
  }

  // árvores: palmeiras na orla e nas avenidas, árvores comuns no parque e morros
  for (let x = -560; x <= 600; x += 14) trees.push({ x: x + r() * 4, z: BEACH_Z - 8, s: 0.9 + r() * 0.4, palm: true });
  for (const road of ROADS) {
    const len = Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1]);
    const nx = -(road.b[1] - road.a[1]) / len, nz = (road.b[0] - road.a[0]) / len;
    for (let t = 0; t < len; t += 30) {
      const k = t / len;
      const x = road.a[0] + (road.b[0] - road.a[0]) * k;
      const z = road.a[1] + (road.b[1] - road.a[1]) * k;
      for (const side of [-1, 1]) {
        const px = x + nx * (road.width / 2 + 2.5) * side;
        const pz = z + nz * (road.width / 2 + 2.5) * side;
        if (pz > OCEAN_Z || nearRoad(px, pz, 0.5)) continue;
        if (r() < 0.5) trees.push({ x: px, z: pz, s: 0.8 + r() * 0.4, palm: road.id === 'orla' || r() < 0.5 });
        else lamps.push({ x: px, z: pz, ry: Math.atan2(nx * -side, nz * -side) });
      }
    }
  }
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = r() * 55;
    trees.push({ x: -420 + Math.cos(a) * d, z: -40 + Math.sin(a) * d, s: 0.8 + r() * 0.6, palm: r() < 0.3 });
  }
  for (const h of HILLS) {
    for (let i = 0; i < (h.id === 'corcovado' ? 160 : 40); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * h.r * 0.95;
      const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      trees.push({ x, z, s: 1 + r() * 0.8, palm: false });
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    trees.push({ x: LAGOON.x + Math.cos(a) * (LAGOON.r + 8), z: LAGOON.z + Math.sin(a) * (LAGOON.r + 8), s: 0.9 + r() * 0.5, palm: r() < 0.5 });
  }
  return { buildings: buildings.filter((b) => !overSpot(b)), trees: trees.filter((t) => !nearRoad(t.x, t.z, 0.5)), lamps };
}

/** altura do terreno (morros em forma de sino) */
export function terrainHeight(x: number, z: number) {
  let h = 0;
  for (const hill of HILLS) {
    const d = Math.hypot(x - hill.x, z - hill.z) / hill.r;
    if (d < 1) h = Math.max(h, hill.h * Math.pow(Math.cos((d * Math.PI) / 2), 1.6));
  }
  return h;
}

export const DISTRICT_LIST = DISTRICTS;
