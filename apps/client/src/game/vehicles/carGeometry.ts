/**
 * Geometria procedural dos carros (originais, sem marcas): perfil lateral extrudado com cantos arredondados,
 * cabine de vidro, teto, para-choques, grade e lanternas. Usada pelos carros do jogador e pelo trânsito.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CarKind = 'sedan' | 'sport';

export interface CarParts {
  L: number;
  W: number;
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  trim: THREE.BufferGeometry; // para-choques, grade, frisos (cinza escuro)
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  wheels: [number, number, number][]; // posições x, y, z
  wheelR: number;
}

function extrudeSide(points: [number, number][], width: number, bevel = 0.07) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  // forma no plano XY (x = comprimento) e extrusão em Z -> carro com frente para +Z
  g.rotateY(-Math.PI / 2);
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.deleteAttribute('uv');
  return g;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  g.deleteAttribute('uv');
  return g.toNonIndexed();
}

const cache = new Map<CarKind, CarParts>();

export function carParts(kind: CarKind): CarParts {
  const hit = cache.get(kind);
  if (hit) return hit;
  const sport = kind === 'sport';
  const L = sport ? 4.4 : 3.9;
  const W = 1.85;
  const half = L / 2;
  const bottom = 0.32;
  const belt = sport ? 0.88 : 1.02;
  // perfil da carroceria (traseira -> frente)
  const bodyPts: [number, number][] = sport
    ? [[-half, bottom + 0.08], [-half, belt - 0.05], [-half + 0.25, belt + 0.02], [half - 1.1, belt], [half - 0.15, 0.68], [half, 0.5], [half - 0.08, bottom]]
    : [[-half, bottom + 0.06], [-half, belt - 0.08], [-half + 0.22, belt], [half - 0.95, belt], [half - 0.12, 0.86], [half, 0.62], [half - 0.06, bottom]];
  const body = extrudeSide(bodyPts, W).toNonIndexed();
  // cabine (vidro) com para-brisa inclinado
  const cab: [number, number][] = sport
    ? [[-1.35, belt - 0.02], [-0.75, belt + 0.46], [0.15, belt + 0.48], [0.95, belt - 0.02]]
    : [[-1.45, belt - 0.02], [-1.15, belt + 0.6], [0.3, belt + 0.62], [0.95, belt - 0.02]];
  const glass = extrudeSide(cab, W * 0.8, 0.05).toNonIndexed();
  // teto pintado logo acima do vidro + coluna central
  const roofTop = cab[1][1];
  const roofLen = cab[2][0] - cab[1][0];
  const roof = box(W * 0.8, 0.07, roofLen + 0.05, 0, roofTop + 0.04, (cab[1][0] + cab[2][0]) / 2);
  const pillar = box(W * 0.81, roofTop - belt, 0.12, 0, (roofTop + belt) / 2, sport ? -0.3 : -0.4);
  const parts = [body, roof, pillar];
  if (sport) parts.push(box(W * 0.9, 0.06, 0.35, 0, belt + 0.22, -half + 0.2), box(0.08, 0.2, 0.1, -0.6, belt + 0.1, -half + 0.2), box(0.08, 0.2, 0.1, 0.6, belt + 0.1, -half + 0.2));
  const bodyAll = mergeGeometries(parts)!;
  bodyAll.computeVertexNormals();
  const trim = mergeGeometries([
    box(W + 0.04, 0.2, 0.22, 0, 0.42, half - 0.02),
    box(W + 0.04, 0.2, 0.22, 0, 0.42, -half + 0.02),
    box(W * 0.5, 0.14, 0.06, 0, sport ? 0.5 : 0.6, half + 0.06),
    box(0.05, 0.12, L * 0.55, -W / 2 - 0.02, 0.5, 0),
    box(0.05, 0.12, L * 0.55, W / 2 + 0.02, 0.5, 0),
    box(0.12, 0.1, 0.22, -W / 2 - 0.06, belt - 0.05, 0.85),
    box(0.12, 0.1, 0.22, W / 2 + 0.06, belt - 0.05, 0.85),
  ])!;
  const hy = sport ? 0.6 : 0.74;
  const hz = half + (sport ? 0.03 : 0.04);
  const head = mergeGeometries([box(0.42, 0.14, 0.1, -0.6, hy, hz), box(0.42, 0.14, 0.1, 0.6, hy, hz)])!;
  const tail = mergeGeometries([box(0.46, 0.14, 0.06, -0.6, belt - 0.18, -half - 0.08), box(0.46, 0.14, 0.06, 0.6, belt - 0.18, -half - 0.08)])!;
  const r = 0.36;
  const wz = half - (sport ? 0.85 : 0.75);
  const parts2: CarParts = {
    L, W, body: bodyAll, glass, trim, head, tail, wheelR: r,
    wheels: [[-W / 2 + 0.05, r, wz], [W / 2 - 0.05, r, wz], [-W / 2 + 0.05, r, -wz + 0.05], [W / 2 - 0.05, r, -wz + 0.05]],
  };
  cache.set(kind, parts2);
  return parts2;
}

/** Roda com pneu, aro e raios: geometria única com cores por vértice (pneu escuro, aro claro). */
export function wheelGeometry(r: number, w: number) {
  const tire = new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).toNonIndexed();
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.02, 12).rotateZ(Math.PI / 2).toNonIndexed();
  const spokes = [0, 1, 2, 3, 4].map((i) =>
    new THREE.BoxGeometry(w + 0.04, r * 1.1, 0.06).rotateX((i / 5) * Math.PI).toNonIndexed(),
  );
  const paint = (g: THREE.BufferGeometry, c: THREE.Color) => {
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const dark = new THREE.Color('#161616'), light = new THREE.Color('#ffffff'), mid = new THREE.Color('#bfbfbf');
  return mergeGeometries([paint(tire, dark), paint(rim, mid), ...spokes.map((s) => paint(s, light))])!;
}

let beamTex: THREE.Texture | null = null;
/** Textura do facho de luz dos faróis no chão (gradiente suave, compartilhada). */
export function headlightBeam() {
  if (beamTex) return beamTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 8, 4, 32, 38, 90);
  grd.addColorStop(0, 'rgba(255,240,200,0.9)');
  grd.addColorStop(0.5, 'rgba(255,230,170,0.35)');
  grd.addColorStop(1, 'rgba(255,230,170,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  beamTex = new THREE.CanvasTexture(c);
  return beamTex;
}
