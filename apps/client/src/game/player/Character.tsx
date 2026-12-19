/**
 * Personagem 3D procedural articulado: corpo, cabeça, rosto com expressões (sorriso, surpresa,
 * piscada, alegria), cabelo detalhado por estilo, camisa com número, roupas e acessórios da loja.
 * Animações procedurais de idle, caminhada, corrida, pulo, direção, aceno e comemoração.
 */
import { useMemo, useRef, memo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { itemById, type Appearance } from '@gbj/shared';

type Anim = 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'wave' | 'celebrate';

/* ---------------------------------------------------------------------------------------------
 * Itens: além do catálogo da loja, aceita peças "de figurino" para os NPCs no formato
 * 'npc:<cor>:<cor2>:<variante>' (ex.: 'npc:#264653:#f1faee:polo'), sem criar itens compráveis.
 * ------------------------------------------------------------------------------------------- */
export interface Look { color: string; color2?: string; variant?: string }
export function lookOf(id: string | null | undefined): Look | null {
  if (!id) return null;
  if (id.startsWith('npc:')) {
    const [, color, color2, variant] = id.split(':');
    return { color: color || '#cccccc', color2: color2 || undefined, variant: variant || undefined };
  }
  const it = itemById(id);
  return it ? { color: it.color ?? '#cccccc', color2: it.color2, variant: it.variant } : null;
}

/** Número e nome nas costas da camisa (só os protagonistas usam). */
export interface ShirtLabel { num: string; name: string }

const FONT = "'Lilita One', 'Rubik', 'Arial Black', Impact, sans-serif";
const shirtTexCache = new Map<string, THREE.CanvasTexture>();
/**
 * Textura da camisa para o tronco moldado (u = volta ao redor do corpo; u=0 e u=1 = frente,
 * u=0.5 = costas; y=0 do canvas = gola). Tecido com trama, sombreado, gola V, recortes laterais,
 * emblema fictício, número no peito e nome + número nas costas. Sem escudos ou marcas reais.
 */
function shirtTexture(id: string, label?: ShirtLabel) {
  const key = `${id}|${label?.num ?? ''}|${label?.name ?? ''}`;
  if (shirtTexCache.has(key)) return shirtTexCache.get(key)!;
  const look = lookOf(id) ?? { color: '#cccccc' };
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const draw = () => {
    const base = look.color;
    const accent = look.color2;
    const v = look.variant;
    g.clearRect(0, 0, W, H);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    if (v === 'stripes' && accent) {
      g.fillStyle = accent;
      for (let x = 16; x < W; x += 96) g.fillRect(x, 0, 44, H);
    } else if (v === 'jacket' && accent) {
      // jaqueta aberta: camiseta clara por baixo e bolsos
      g.fillStyle = '#efe6d2';
      g.fillRect(0, 0, 60, H); g.fillRect(W - 60, 0, 60, H);
      g.fillStyle = accent;
      g.fillRect(56, 0, 10, H); g.fillRect(W - 66, 0, 10, H);
      g.fillRect(110, H * 0.62, 90, 60); g.fillRect(W - 200, H * 0.62, 90, 60);
    } else if (v === 'polo' && accent) {
      g.fillStyle = accent;
      g.fillRect(0, 0, 40, H * 0.32); g.fillRect(W - 40, 0, 40, H * 0.32);
    } else if (v === 'overalls' && accent) {
      g.fillStyle = accent;
      g.fillRect(0, H * 0.35, W, H);
      g.fillRect(120, 0, 34, H); g.fillRect(W - 154, 0, 34, H);
      g.fillRect(W * 0.5 - 140, 0, 34, H); g.fillRect(W * 0.5 + 106, 0, 34, H);
    } else if (accent) {
      // recortes laterais e faixa fina no peito
      g.fillStyle = accent;
      g.fillRect(W * 0.22, 0, 22, H);
      g.fillRect(W * 0.78 - 22, 0, 22, H);
      g.globalAlpha = 0.9;
      g.fillRect(0, H * 0.3, W * 0.16, 10);
      g.fillRect(W * 0.84, H * 0.3, W * 0.16, 10);
      g.globalAlpha = 1;
    }
    // sombreado: laterais e barra um pouco mais escuras (dá volume ao tecido)
    const side = g.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, 'rgba(0,0,0,0)');
    side.addColorStop(0.25, 'rgba(0,0,0,0.16)');
    side.addColorStop(0.5, 'rgba(0,0,0,0.02)');
    side.addColorStop(0.75, 'rgba(0,0,0,0.16)');
    side.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = side;
    g.fillRect(0, 0, W, H);
    const down = g.createLinearGradient(0, 0, 0, H);
    down.addColorStop(0, 'rgba(255,255,255,0.06)');
    down.addColorStop(0.7, 'rgba(0,0,0,0)');
    down.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = down;
    g.fillRect(0, 0, W, H);
    // trama do tecido (malha esportiva)
    g.globalAlpha = 0.07;
    g.fillStyle = '#000';
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    g.fillStyle = '#fff';
    for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 1, H);
    g.globalAlpha = 1;
    // barra e gola
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, H - 18, W, 18);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, H - 22, W, 3);
    const trim = accent ?? 'rgba(255,255,255,0.9)';
    g.fillStyle = trim;
    g.fillRect(0, 0, W, 22);
    // gola V na frente (a frente fica nas duas pontas do canvas)
    for (const cx of [0, W]) {
      g.fillStyle = trim;
      g.beginPath(); g.moveTo(cx - 70, 0); g.lineTo(cx, 92); g.lineTo(cx + 70, 0); g.closePath(); g.fill();
      g.fillStyle = base;
      g.beginPath(); g.moveTo(cx - 50, 0); g.lineTo(cx, 70); g.lineTo(cx + 50, 0); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.moveTo(cx - 44, 0); g.lineTo(cx, 60); g.lineTo(cx + 44, 0); g.closePath(); g.fill();
    }
    if (v === 'jacket' || v === 'overalls') return;
    // emblema fictício no peito esquerdo (estrela dentro de um escudo simples)
    const ex = W * 0.1, ey = H * 0.4;
    g.fillStyle = accent ?? '#ffffff';
    g.beginPath();
    g.moveTo(ex - 26, ey - 30); g.lineTo(ex + 26, ey - 30); g.lineTo(ex + 26, ey + 8); g.lineTo(ex, ey + 34); g.lineTo(ex - 26, ey + 8);
    g.closePath();
    g.fill();
    g.fillStyle = base;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 7 : 17, a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(ex + Math.cos(a) * r, ey - 2 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    if (!label) return;
    const ink = accent ?? (isDark(base) ? '#ffffff' : '#1b1035');
    const outline = isDark(ink) ? '#ffffff' : '#111111';
    const text = (s: string, x: number, y: number, size: number, maxW = 9999) => {
      g.font = `${size}px ${FONT}`;
      // nomes compridos diminuem para caber nas costas
      const w = g.measureText(s).width;
      if (w > maxW) { size = Math.floor((size * maxW) / w); g.font = `${size}px ${FONT}`; }
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.lineJoin = 'round';
      g.lineWidth = Math.max(4, size * 0.1);
      g.strokeStyle = outline;
      g.globalAlpha = 0.85;
      g.strokeText(s, x, y);
      g.globalAlpha = 1;
      g.fillStyle = ink;
      g.fillText(s, x, y);
    };
    // número pequeno no peito direito; nome e número grande nas costas
    text(label.num, W * 0.9, H * 0.47, 78);
    text(label.name.toUpperCase(), W * 0.5, H * 0.25, 66, 330);
    text(label.num, W * 0.5, H * 0.74, 230);
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  shirtTexCache.set(key, t);
  // redesenha quando a fonte do jogo terminar de carregar
  if (label && typeof document !== 'undefined' && document.fonts) {
    document.fonts.load(`80px 'Lilita One'`).then(() => { draw(); t.needsUpdate = true; }).catch(() => {});
  }
  return t;
}

function isDark(hex: string) {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.45;
}

const patternCache = new Map<string, THREE.CanvasTexture>();
/** Estampa da bermuda de praia (flores em cor 2). */
function floralTexture(base: string, accent: string) {
  const key = `${base}|${accent}`;
  if (patternCache.has(key)) return patternCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const x = r() * 256, y = r() * 256, rad = 10 + r() * 10;
    g.fillStyle = i % 3 ? accent : '#ffffff';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      g.beginPath(); g.arc(x + Math.cos(a) * rad * 0.6, y + Math.sin(a) * rad * 0.6, rad * 0.45, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ff9f1c';
    g.beginPath(); g.arc(x, y, rad * 0.3, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  patternCache.set(key, t);
  return t;
}

/* ---------- geometrias compartilhadas (criadas uma vez para todos os personagens) ---------- */

function torsoGeometry() {
  // perfil do tronco: cintura fina, peito largo, ombros arredondados
  const pts = [
    [0.0, 0.92], [0.155, 0.93], [0.16, 0.98], [0.168, 1.08], [0.185, 1.18], [0.195, 1.27],
    [0.19, 1.34], [0.165, 1.4], [0.12, 1.45], [0.075, 1.48], [0.0, 1.485],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(1, 1, 0.72);
  geo.computeVertexNormals();
  return geo;
}
function shoeGeometry() {
  const geo = new THREE.CapsuleGeometry(0.068, 0.15, 6, 12);
  geo.rotateX(Math.PI / 2);
  geo.scale(1, 0.75, 1);
  return geo;
}
let GEO: ReturnType<typeof makeGeo> | null = null;
function makeGeo() {
  return {
    torso: torsoGeometry(),
    pelvis: new THREE.SphereGeometry(0.17, 18, 12),
    thigh: new THREE.CapsuleGeometry(0.082, 0.24, 6, 12),
    hem: new THREE.CylinderGeometry(0.098, 0.094, 0.1, 14),
    shin: new THREE.CapsuleGeometry(0.062, 0.27, 6, 12),
    knee: new THREE.SphereGeometry(0.07, 12, 8),
    shoe: shoeGeometry(),
    sole: new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14),
    lace: new THREE.BoxGeometry(0.07, 0.012, 0.09),
    stripe: new THREE.BoxGeometry(0.012, 0.035, 0.12),
    shoulder: new THREE.SphereGeometry(0.074, 14, 10),
    sleeve: new THREE.CylinderGeometry(0.077, 0.071, 0.15, 14),
    upperArm: new THREE.CapsuleGeometry(0.058, 0.18, 6, 10),
    elbow: new THREE.SphereGeometry(0.052, 10, 8),
    forearm: new THREE.CapsuleGeometry(0.05, 0.18, 6, 10),
    hand: new THREE.SphereGeometry(0.058, 12, 10),
    thumb: new THREE.CapsuleGeometry(0.018, 0.04, 4, 6),
    neck: new THREE.CylinderGeometry(0.062, 0.07, 0.12, 12),
    head: new THREE.SphereGeometry(0.2, 28, 22),
    ear: new THREE.SphereGeometry(0.05, 10, 8),
    band: new THREE.TorusGeometry(0.056, 0.016, 8, 16),
    // rosto
    eyeWhite: new THREE.SphereGeometry(0.036, 14, 10),
    iris: new THREE.SphereGeometry(0.021, 12, 8),
    pupil: new THREE.SphereGeometry(0.011, 8, 6),
    glint: new THREE.SphereGeometry(0.0065, 6, 4),
    lid: new THREE.SphereGeometry(0.039, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    happyEye: new THREE.TorusGeometry(0.026, 0.0075, 6, 12, Math.PI),
    brow: new THREE.CapsuleGeometry(0.009, 0.045, 3, 6),
    nose: new THREE.SphereGeometry(0.024, 10, 8),
    smile: new THREE.TorusGeometry(0.045, 0.0105, 6, 14, Math.PI),
    grin: new THREE.SphereGeometry(0.05, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    teeth: new THREE.BoxGeometry(0.06, 0.014, 0.01),
    tongue: new THREE.SphereGeometry(0.028, 10, 6),
    oMouth: new THREE.TorusGeometry(0.022, 0.009, 6, 14),
    cheek: new THREE.CircleGeometry(0.024, 12),
    // acessórios
    capCrown: new THREE.SphereGeometry(0.205, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    capBrim: new THREE.CylinderGeometry(0.17, 0.17, 0.018, 20, 1, false, -Math.PI / 2, Math.PI),
    capButton: new THREE.SphereGeometry(0.02, 8, 6),
    bucketCrown: new THREE.CylinderGeometry(0.18, 0.215, 0.14, 20),
    bucketBrim: new THREE.CylinderGeometry(0.235, 0.33, 0.06, 24, 1, true),
    lensRing: new THREE.TorusGeometry(0.046, 0.009, 6, 18),
    lens: new THREE.CircleGeometry(0.044, 18),
    temple: new THREE.BoxGeometry(0.008, 0.01, 0.2),
    packBody: new THREE.CapsuleGeometry(0.125, 0.16, 6, 12),
    packPocket: new THREE.CapsuleGeometry(0.08, 0.05, 4, 10),
    strap: new THREE.BoxGeometry(0.04, 0.34, 0.016),
    strapTop: new THREE.BoxGeometry(0.04, 0.016, 0.3),
    bedroll: new THREE.CylinderGeometry(0.06, 0.06, 0.3, 12),
    watchFace: new THREE.CylinderGeometry(0.026, 0.026, 0.014, 14),
    necklace: new THREE.TorusGeometry(0.085, 0.006, 6, 24),
    shell: new THREE.ConeGeometry(0.014, 0.024, 6),
  };
}
const geo = () => (GEO ??= makeGeo());

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.8, metal = 0) {
  const k = `${color}_${rough}_${metal}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return matCache.get(k)!;
}
const basicCache = new Map<string, THREE.MeshBasicMaterial>();
function flat(color: string, opacity = 1) {
  const k = `${color}_${opacity}`;
  if (!basicCache.has(k)) basicCache.set(k, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  return basicCache.get(k)!;
}

/* ------------------------------ cabelo ------------------------------ */
/*
 * Cada estilo vira UMA malha (peças fundidas), com cores por vértice para dar mechas,
 * degradê e brilho sem custar mais desenhos por quadro.
 */
type Piece = { g: THREE.BufferGeometry; shade: number; jitter?: number };
function part(g: THREE.BufferGeometry, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scl: [number, number, number] = [1, 1, 1]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl));
  return g.applyMatrix4(m);
}
function fuse(pieces: Piece[]) {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const geos = pieces.map(({ g, shade, jitter = 0 }) => {
    const ng = (g.index ? g.toNonIndexed() : g);
    ng.deleteAttribute('uv');
    const n = ng.attributes.position.count;
    const col = new Float32Array(n * 3);
    const s = Math.min(1, shade * (1 - jitter * rnd()));
    for (let i = 0; i < n; i++) col.set([s, s, s], i * 3);
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return ng;
  });
  const merged = mergeGeometries(geos)!;
  merged.computeBoundingSphere();
  return merged;
}
// calota inclinada para trás: a linha do cabelo fica alta na testa e baixa na nuca
const capTop = (scl: [number, number, number], theta = 0.55, y = 0.06) =>
  part(new THREE.SphereGeometry(0.2, 22, 14, 0, Math.PI * 2, 0, Math.PI * theta), [0, y, -0.02], [-0.42, 0, 0], scl);
// parte de trás, descendo até a nuca
const capBack = (scl: [number, number, number], theta = 0.7) =>
  part(new THREE.SphereGeometry(0.2, 18, 12, Math.PI, Math.PI, 0, Math.PI * theta), [0, 0.05, -0.02], [0, 0, 0], scl);

const hairCache = new Map<string, THREE.BufferGeometry>();
function hairGeometry(style: string): THREE.BufferGeometry {
  if (hairCache.has(style)) return hairCache.get(style)!;
  const P: Piece[] = [];
  switch (style) {
    case 'buzz':
      P.push({ g: capTop([1.03, 0.92, 1.05], 0.5, 0.05), shade: 0.85 }, { g: capBack([1.02, 0.96, 1.04], 0.62), shade: 0.8 });
      break;
    case 'short': {
      // corte curto texturizado com franja picotada (Benjamin)
      P.push({ g: capTop([1.07, 1, 1.1], 0.53), shade: 0.95 }, { g: capBack([1.05, 1, 1.08], 0.66), shade: 0.85 });
      for (let i = 0; i < 7; i++) {
        const x = -0.135 + i * 0.045;
        P.push({ g: part(new THREE.CapsuleGeometry(0.03, 0.07, 3, 6), [x, 0.19 - Math.abs(x) * 0.25, 0.135 - Math.abs(x) * 0.12], [1.15, 0, (i % 2 ? 0.25 : -0.2) + x * 0.8], [1.25, 1, 0.65]), shade: 1, jitter: 0.15 });
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 2.39, r = 0.04 + (i % 4) * 0.028;
        P.push({ g: part(new THREE.SphereGeometry(0.05, 8, 6), [Math.cos(a) * r, 0.235 - r * 0.25, Math.sin(a) * r - 0.01], [0.3, a, 0], [1, 0.5, 1.3]), shade: 1, jitter: 0.2 });
      }
      break;
    }
    case 'spiky':
      P.push({ g: capTop([1.05, 0.95, 1.08]), shade: 0.9 }, { g: capBack([1.04, 0.98, 1.06], 0.66), shade: 0.85 });
      for (let i = 0; i < 15; i++) {
        const a = i * 2.39, r = 0.03 + (i % 5) * 0.03;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        P.push({ g: part(new THREE.ConeGeometry(0.045, 0.14, 5), [x, 0.23 - r * 0.3, z], [z * 3 + 0.3, 0, -x * 3]), shade: 1, jitter: 0.2 });
      }
      break;
    case 'curly-top': {
      // degradê baixinho nas laterais e cachos fechados no topo (Gui)
      P.push({ g: capTop([1.03, 0.86, 1.05], 0.55, 0.04), shade: 0.7 }, { g: capBack([1.02, 0.95, 1.04], 0.64), shade: 0.62 });
      const N = 46;
      for (let i = 0; i < N; i++) {
        const tt = i / N;
        const th = Math.sqrt(tt) * Math.PI * 0.36; // do topo até a borda do volume
        const ph = i * 2.39996;
        const R = 0.2;
        const x = Math.sin(th) * Math.cos(ph) * R * 1.02;
        const z = Math.sin(th) * Math.sin(ph) * R * 1.05 + 0.01;
        const y = 0.09 + Math.cos(th) * R * 0.78;
        const s = 0.042 + ((i * 7) % 5) * 0.004;
        P.push({ g: part(new THREE.IcosahedronGeometry(s, 1), [x, y, z], [i, i * 0.7, 0]), shade: 1, jitter: 0.25 });
      }
      // franja de cachos na testa
      for (let i = 0; i < 6; i++) {
        const x = -0.11 + i * 0.044;
        P.push({ g: part(new THREE.IcosahedronGeometry(0.04, 1), [x, 0.17 - Math.abs(x) * 0.2, 0.15 - Math.abs(x) * 0.15], [i, 0, i]), shade: 1, jitter: 0.25 });
      }
      break;
    }
    case 'long':
      P.push({ g: capTop([1.1, 1.05, 1.12], 0.6, 0.05), shade: 0.95 });
      P.push({ g: part(new THREE.SphereGeometry(0.2, 18, 14, Math.PI, Math.PI, 0, Math.PI * 0.9), [0, 0.03, -0.03], [0, 0, 0], [1.14, 1.25, 1.12]), shade: 0.85 });
      for (let i = 0; i < 5; i++) {
        const x = -0.12 + i * 0.06;
        P.push({ g: part(new THREE.CapsuleGeometry(0.035, 0.1, 3, 6), [x, 0.18, 0.13 - Math.abs(x) * 0.15], [1.2, 0, x * 1.5], [1.3, 1, 0.7]), shade: 1, jitter: 0.15 });
      }
      break;
    case 'wavy':
    default: {
      // topete ondulado com volume, jogado para o lado (João)
      P.push({ g: capTop([1.09, 1.02, 1.12], 0.58), shade: 0.9 }, { g: capBack([1.08, 1.02, 1.1], 0.68), shade: 0.82 });
      // mechas onduladas da frente para trás
      for (let row = 0; row < 4; row++) {
        for (let i = 0; i < 5; i++) {
          const x = -0.14 + i * 0.07 + (row % 2) * 0.02;
          const z = 0.14 - row * 0.085;
          const y = 0.22 + Math.sin(row * 1.3 + i) * 0.012 - Math.abs(x) * 0.25 + (row === 0 ? 0.015 : 0);
          P.push({ g: part(new THREE.CapsuleGeometry(0.04, 0.09, 4, 8), [x, y, z], [Math.PI / 2 - 0.35 + row * 0.15, 0.25 + Math.sin(i + row) * 0.2, 0], [1.2, 1, 0.75]), shade: 1, jitter: 0.18 });
        }
      }
      // ondas da franja caindo para a direita
      for (let i = 0; i < 4; i++) {
        P.push({ g: part(new THREE.TorusGeometry(0.04, 0.02, 6, 10, Math.PI), [-0.1 + i * 0.065, 0.175 - i * 0.012, 0.155 - Math.abs(-0.1 + i * 0.065) * 0.15], [0.9, 0, -0.4]), shade: 1, jitter: 0.12 });
      }
      break;
    }
  }
  const g = fuse(P);
  hairCache.set(style, g);
  return g;
}
const hairMatCache = new Map<string, THREE.MeshStandardMaterial>();
function hairMat(color: string) {
  if (!hairMatCache.has(color)) hairMatCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75, vertexColors: true }));
  return hairMatCache.get(color)!;
}

function Hair({ style, color, underHat }: { style: string; color: string; underHat: boolean }) {
  // embaixo do boné o cabelo fica baixinho para não atravessar o chapéu
  return <mesh geometry={hairGeometry(underHat ? 'buzz' : style)} material={hairMat(color)} castShadow />;
}

/* ------------------------------ rosto e expressões ------------------------------ */
type Expr = 'smile' | 'joy' | 'surprise' | 'wink' | 'determined';

function Face({ skin, getAnim }: { skin: string; getAnim: () => Anim }) {
  const G = geo();
  const eyeL = useRef<THREE.Group>(null!);
  const eyeR = useRef<THREE.Group>(null!);
  const happyL = useRef<THREE.Mesh>(null!);
  const happyR = useRef<THREE.Mesh>(null!);
  const browL = useRef<THREE.Mesh>(null!);
  const browR = useRef<THREE.Mesh>(null!);
  const smile = useRef<THREE.Group>(null!);
  const grin = useRef<THREE.Group>(null!);
  const oMouth = useRef<THREE.Group>(null!);
  const st = useRef({ blinkAt: 1 + Math.random() * 3, winkAt: 6 + Math.random() * 8, winkUntil: 0, open: [1, 1], brow: [0, 0, 0, 0] });
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const s = st.current;
    const anim = getAnim();
    // expressão a partir da animação; parado, às vezes dá uma piscadinha
    let e: Expr = anim === 'celebrate' ? 'joy' : anim === 'jump' ? 'surprise' : anim === 'wave' ? 'wink' : anim === 'run' ? 'determined' : 'smile';
    if (e === 'smile' && anim === 'idle' && t > s.winkAt) {
      s.winkUntil = t + 0.45;
      s.winkAt = t + 8 + Math.random() * 10;
    }
    if (e === 'smile' && t < s.winkUntil) e = 'wink';
    // piscar normal
    let blink = 1;
    if (t > s.blinkAt) {
      blink = 0.08;
      if (t > s.blinkAt + 0.11) s.blinkAt = t + 2 + Math.random() * 3.5;
    }
    const wide = e === 'surprise' ? 1.22 : 1;
    const target = [blink * wide, (e === 'wink' ? 0.06 : blink) * wide];
    const k = Math.min(1, dt * 22);
    s.open[0] += (target[0] - s.open[0]) * k;
    s.open[1] += (target[1] - s.open[1]) * k;
    const joy = e === 'joy';
    eyeL.current.visible = eyeR.current.visible = !joy;
    happyL.current.visible = happyR.current.visible = joy;
    eyeL.current.scale.set(wide, Math.max(0.06, s.open[0]), 1);
    eyeR.current.scale.set(wide, Math.max(0.06, s.open[1]), 1);
    // sobrancelhas: altura e inclinação por expressão
    const by = e === 'surprise' ? 0.03 : joy ? 0.018 : e === 'determined' ? -0.008 : 0;
    const tilt = e === 'determined' ? -0.35 : e === 'surprise' ? 0.05 : 0.12;
    const winkBrow = e === 'wink' ? 0.015 : 0;
    const kb = Math.min(1, dt * 12);
    browL.current.position.y += (0.085 + by - browL.current.position.y) * kb;
    browR.current.position.y += (0.085 + by + winkBrow - browR.current.position.y) * kb;
    browL.current.rotation.z += (Math.PI / 2 - tilt - browL.current.rotation.z) * kb;
    browR.current.rotation.z += (Math.PI / 2 + tilt - browR.current.rotation.z) * kb;
    // boca
    smile.current.visible = e === 'smile' || e === 'wink' || e === 'determined';
    grin.current.visible = joy;
    oMouth.current.visible = e === 'surprise';
    if (grin.current.visible) grin.current.scale.y = 0.85 + Math.abs(Math.sin(t * 7)) * 0.2;
  });
  const white = mat('#ffffff', 0.25);
  const iris = mat('#5a3a22', 0.2);
  const pupil = mat('#120a06', 0.15);
  const dark = mat('#2a1a10', 0.9);
  const lips = mat('#8e3b2f', 0.6);
  const mouthIn = mat('#5a1620', 0.8);
  const tongue = mat('#e0707a', 0.6);
  const lid = mat(skin, 0.6);
  const glint = flat('#ffffff');
  const blush = flat('#ff6f6f', 0.14);
  const eye = (x: number, ref: React.RefObject<THREE.Group>, happy: React.RefObject<THREE.Mesh>) => (
    <group position={[x, 0.025, 0]}>
      <group ref={ref}>
        <mesh geometry={G.eyeWhite} material={white} scale={[1, 0.95, 0.5]} />
        <mesh geometry={G.iris} material={iris} position={[x * 0.08, -0.003, 0.014]} scale={[1, 1.08, 0.6]} />
        <mesh geometry={G.pupil} material={pupil} position={[x * 0.08, -0.003, 0.024]} scale={[1, 1.1, 0.5]} />
        <mesh geometry={G.glint} material={glint} position={[x * 0.08 + 0.008, 0.007, 0.029]} />
        {/* pálpebra de cima (cor da pele) */}
        <mesh geometry={G.lid} material={lid} position={[0, 0.006, -0.004]} scale={[1.02, 0.35, 0.56]} />
      </group>
      <mesh ref={happy} geometry={G.happyEye} material={dark} position={[0, -0.008, 0.012]} visible={false} />
    </group>
  );
  return (
    <group position={[0, 0, 0.168]}>
      {eye(-0.068, eyeL, happyL)}
      {eye(0.068, eyeR, happyR)}
      <mesh ref={browL} geometry={G.brow} material={dark} position={[-0.068, 0.085, 0.012]} rotation={[0, 0, Math.PI / 2 - 0.12]} scale={[1, 1.05, 0.6]} />
      <mesh ref={browR} geometry={G.brow} material={dark} position={[0.068, 0.085, 0.012]} rotation={[0, 0, Math.PI / 2 + 0.12]} scale={[1, 1.05, 0.6]} />
      <mesh geometry={G.nose} material={mat(skin, 0.55)} position={[0, -0.022, 0.022]} scale={[1, 0.85, 0.9]} />
      {/* bochechas coradas */}
      <mesh geometry={G.cheek} material={blush} position={[-0.105, -0.045, 0.004]} rotation={[0, -0.55, 0]} />
      <mesh geometry={G.cheek} material={blush} position={[0.105, -0.045, 0.004]} rotation={[0, 0.55, 0]} />
      {/* sorriso fechado com dentinhos */}
      <group ref={smile} position={[0, -0.072, -0.002]}>
        <mesh geometry={G.smile} material={lips} rotation={[0, 0, Math.PI]} />
        <mesh geometry={G.grin} material={white} position={[0, -0.003, -0.006]} scale={[0.8, 0.4, 0.3]} />
      </group>
      {/* sorrisão aberto (comemorando) */}
      <group ref={grin} position={[0, -0.068, -0.01]} visible={false}>
        <mesh geometry={G.grin} material={mouthIn} scale={[1, 0.85, 0.45]} />
        <mesh geometry={G.teeth} material={white} position={[0, -0.006, 0.014]} />
        <mesh geometry={G.tongue} material={tongue} position={[0, -0.03, 0.006]} scale={[1, 0.5, 0.5]} />
      </group>
      {/* boca de "Oh!" (surpresa) */}
      <group ref={oMouth} position={[0, -0.078, 0.004]} visible={false}>
        <mesh geometry={G.oMouth} material={lips} scale={[0.9, 1.2, 1]} />
        <mesh geometry={G.tongue} material={mouthIn} position={[0, 0, -0.008]} scale={[0.8, 1.05, 0.3]} />
      </group>
    </group>
  );
}

export interface CharacterProps {
  appearance: Appearance;
  getAnim: () => Anim;
  getSpeed?: () => number;
  nameColor?: string;
  /** número e nome nas costas da camisa */
  label?: ShirtLabel;
}

export const Character = memo(function Character({ appearance: a, getAnim, getSpeed, label }: CharacterProps) {
  const G = geo();
  const root = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const torso = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const kneeL = useRef<THREE.Group>(null!);
  const kneeR = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const elbowL = useRef<THREE.Group>(null!);
  const elbowR = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const phase = useRef(0);
  const footLRef = useRef<THREE.Group>(null!);
  const footRRef = useRef<THREE.Group>(null!);
  const prevAnim = useRef<Anim>('idle');
  const animT = useRef(0);
  const landT = useRef(0);

  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: a.skin, roughness: 0.55, metalness: 0 }), [a.skin]);
  const shirtLook = lookOf(a.shirt);
  const shirt = useMemo(() => new THREE.MeshStandardMaterial({ map: shirtTexture(a.shirt, label), roughness: 0.82 }), [a.shirt, label?.num, label?.name]);
  const sleeve = mat(shirtLook?.variant === 'jacket' ? shirtLook.color : shirtLook?.color ?? '#ccc', 0.82);
  const cuff = mat(shirtLook?.color2 ?? shirtLook?.color ?? '#ccc', 0.8);
  const pantsLook = lookOf(a.pants);
  const longPants = pantsLook?.variant === 'long';
  const pants = useMemo(
    () => (pantsLook?.variant === 'shorts' && pantsLook.color2
      ? new THREE.MeshStandardMaterial({ map: floralTexture(pantsLook.color, pantsLook.color2), roughness: 0.9 })
      : mat(pantsLook?.color ?? '#222', 0.9)),
    [a.pants],
  );
  const pantsHem = mat(shade(pantsLook?.color ?? '#222', 0.8), 0.9);
  const shoeLook = lookOf(a.shoes);
  const gold = a.shoes === 'sneaker-gold';
  const shoes = mat(shoeLook?.color ?? '#fff', gold ? 0.3 : 0.45, gold ? 0.6 : 0);
  const sole = mat(shoeLook?.color2 && a.shoes === 'sneaker-neon' ? '#ffffff' : '#f2f2f2', 0.6);
  const laces = mat(shoeLook?.color2 ?? (isDark(shoeLook?.color ?? '#fff') ? '#e8e8e8' : '#3a3a3a'), 0.7);
  const sock = mat('#f4f4f4', 0.9);
  const hat = lookOf(a.hat);
  const glasses = lookOf(a.glasses);
  const backpack = lookOf(a.backpack);
  const wrist = a.accessory === 'necklace-shell' ? null : lookOf(a.accessory);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const anim = getAnim();
    if (anim !== prevAnim.current) {
      // aterrissagem: pequeno agachamento ao sair do pulo
      if (prevAnim.current === 'jump' && anim !== 'drive') landT.current = 0.22;
      prevAnim.current = anim;
      animT.current = 0;
    }
    animT.current += dt;
    landT.current = Math.max(0, landT.current - dt);
    const t = animT.current;
    const spd = Math.abs(getSpeed?.() ?? (anim === 'run' ? 7 : anim === 'walk' ? 3 : 0));
    const moving = anim === 'walk' || anim === 'run';
    phase.current += dt * (moving ? 3 + spd * 0.9 : 1.5);
    const p = phase.current;
    const swing = anim === 'run' ? 0.9 : anim === 'walk' ? 0.55 : 0;
    const k = Math.min(1, dt * 12);
    // aproxima suavemente cada junta do alvo; spd = quão rápido (por segundo)
    const f = (spd: number) => Math.min(1, dt * spd);
    const rx = (o: THREE.Object3D, x: number, spd = 12) => (o.rotation.x += (x - o.rotation.x) * f(spd));
    const ry = (o: THREE.Object3D, y: number, spd = 12) => (o.rotation.y += (y - o.rotation.y) * f(spd));
    const rz = (o: THREE.Object3D, z: number, spd = 12) => (o.rotation.z += (z - o.rotation.z) * f(spd));
    let bodyY = 0, bodyX = 0, lean = 0, roll = 0, twist = 0, headX = 0, headY = 0, headZ = 0;
    let footL = 0, footR = 0;

    if (anim === 'drive') {
      rx(legL.current, -1.45); rx(legR.current, -1.45);
      rx(kneeL.current, 1.35); rx(kneeR.current, 1.35);
      // mãos no volante, virando de leve
      const steer = Math.sin(p * 0.7) * 0.08;
      rx(armL.current, -0.95); rx(armR.current, -0.95);
      rx(elbowL.current, -0.6); rx(elbowR.current, -0.6);
      rz(armL.current, 0.15 + steer); rz(armR.current, -0.15 + steer);
      bodyY = -0.35 + Math.sin(p * 3) * 0.006;
      headY = Math.sin(p * 0.3) * 0.15;
    } else if (anim === 'jump') {
      // impulso (pernas esticadas) e depois encolhe no ar
      const tuck = Math.min(1, Math.max(0, (t - 0.12) / 0.2));
      rx(legL.current, -0.25 - tuck * 0.75, 18); rx(kneeL.current, 0.2 + tuck * 1.3, 18);
      rx(legR.current, 0.1 - tuck * 0.35, 18); rx(kneeR.current, 0.15 + tuck * 0.75, 18);
      rx(armL.current, -2.4, 16); rx(armR.current, -2.2, 16);
      rz(armL.current, -0.35, 16); rz(armR.current, 0.35, 16);
      rx(elbowL.current, -0.3); rx(elbowR.current, -0.3);
      footL = 0.4; footR = 0.3;
      headX = -0.15;
    } else if (anim === 'wave') {
      rx(legL.current, 0); rx(legR.current, 0.05);
      rx(kneeL.current, 0.05); rx(kneeR.current, 0.12);
      rx(armL.current, 0.05); rx(elbowL.current, -0.15); rz(armL.current, -0.1);
      const w = Math.sin(t * 9);
      rx(armR.current, -2.75); rz(armR.current, 0.35 + w * 0.3);
      rx(elbowR.current, -0.45 + w * 0.25);
      roll = -0.05; headZ = 0.12; headY = 0.15;
    } else if (anim === 'celebrate') {
      // pulinhos com os braços para cima, alternando os punhos
      const hop = Math.abs(Math.sin(t * 7));
      bodyY = hop * 0.16;
      const pump = Math.sin(t * 14);
      rx(armL.current, -2.9 + pump * 0.25, 18); rx(armR.current, -2.9 - pump * 0.25, 18);
      rz(armL.current, -0.45, 18); rz(armR.current, 0.45, 18);
      rx(elbowL.current, -0.5 - pump * 0.3, 18); rx(elbowR.current, -0.5 + pump * 0.3, 18);
      rx(legL.current, -0.15 * hop, 18); rx(legR.current, -0.15 * hop, 18);
      rx(kneeL.current, 0.5 * (1 - hop), 18); rx(kneeR.current, 0.5 * (1 - hop), 18);
      footL = footR = hop * 0.3;
      headX = -0.25; twist = Math.sin(t * 7) * 0.12;
    } else if (moving) {
      const s = Math.sin(p);
      rx(legL.current, s * swing);
      rx(legR.current, -s * swing);
      // o joelho dobra quando a perna volta para a frente
      rx(kneeL.current, 0.08 + Math.max(0, Math.sin(p + 1.3)) * swing * 1.5);
      rx(kneeR.current, 0.08 + Math.max(0, Math.sin(p + 1.3 + Math.PI)) * swing * 1.5);
      // o pé rola: calcanhar na frente, ponta atrás
      footL = -s * swing * 0.5;
      footR = s * swing * 0.5;
      rx(armL.current, -s * swing * 0.85);
      rx(armR.current, s * swing * 0.85);
      rx(elbowL.current, -(anim === 'run' ? 1.15 : 0.25) - Math.max(0, -s) * swing * 0.45);
      rx(elbowR.current, -(anim === 'run' ? 1.15 : 0.25) - Math.max(0, s) * swing * 0.45);
      rz(armL.current, -0.1); rz(armR.current, 0.1);
      bodyY = Math.abs(Math.sin(p)) * (anim === 'run' ? 0.07 : 0.035);
      lean = anim === 'run' ? 0.2 : 0.05;
      roll = Math.sin(p) * (anim === 'run' ? 0.04 : 0.03); // balanço do quadril
      twist = Math.sin(p) * swing * 0.2;
      headY = -twist * 0.9; // a cabeça fica olhando para a frente
    } else {
      // parado: respira, troca o peso de perna e olha em volta de vez em quando
      const shift = Math.sin(p * 0.35);
      bodyX = shift * 0.015;
      roll = shift * 0.025;
      rx(legL.current, 0.02); rx(legR.current, -0.02);
      rx(kneeL.current, 0.05 + Math.max(0, -shift) * 0.12); rx(kneeR.current, 0.05 + Math.max(0, shift) * 0.12);
      rx(armL.current, 0.04 + Math.sin(p * 0.9) * 0.03); rx(armR.current, 0.04 + Math.sin(p * 0.9 + 1) * 0.03);
      rx(elbowL.current, -0.15); rx(elbowR.current, -0.15);
      rz(armL.current, -0.1 - shift * 0.02); rz(armR.current, 0.1 - shift * 0.02);
      const look = Math.sin(p * 0.21) * Math.sin(p * 0.13);
      headY = look * 0.55;
      headX = Math.sin(p * 0.17) * 0.06;
      headZ = -shift * 0.04;
    }
    // agachamento da aterrissagem
    if (landT.current > 0) {
      const l = Math.sin((landT.current / 0.22) * Math.PI);
      bodyY -= l * 0.09;
      kneeL.current.rotation.x += l * 0.5 * k;
      kneeR.current.rotation.x += l * 0.5 * k;
    }
    rx(footLRef.current, footL); rx(footRRef.current, footR);
    body.current.position.y += (bodyY - body.current.position.y) * k;
    body.current.position.x += (bodyX - body.current.position.x) * k;
    body.current.rotation.x += (lean - body.current.rotation.x) * k;
    rz(body.current, roll, 8);
    // respiração
    torso.current.scale.set(1, 1 + (moving ? 0 : Math.sin(p * 1.6) * 0.012), 1 + (moving ? 0 : Math.sin(p * 1.6) * 0.015));
    ry(torso.current, twist);
    rx(head.current, headX, 5);
    ry(head.current, headY, 5);
    rz(head.current, headZ, 5);
    root.current.visible = true;
  });

  const leg = (ref: React.RefObject<THREE.Group>, knee: React.RefObject<THREE.Group>, foot: React.RefObject<THREE.Group>, x: number) => (
    <group ref={ref} position={[x, 0.88, 0]}>
      <mesh geometry={G.thigh} material={pants} position={[0, -0.18, 0]} castShadow />
      {!longPants && <mesh geometry={G.hem} material={pantsHem} position={[0, -0.27, 0]} />}
      <group ref={knee} position={[0, -0.38, 0]}>
        <mesh geometry={G.knee} material={longPants ? pants : skin} scale={[0.95, 0.9, 0.95]} />
        <mesh geometry={G.shin} material={longPants ? pants : skin} position={[0, -0.19, 0]} castShadow />
        {!longPants && <mesh geometry={G.band} material={sock} position={[0, -0.33, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.1, 1.1, 1.6]} />}
        <group ref={foot} position={[0, -0.4, 0]}>
          <mesh geometry={G.shoe} material={shoes} position={[0, -0.035, 0.045]} castShadow />
          <mesh geometry={G.sole} material={sole} position={[0, -0.075, 0.045]} scale={[1, 1, 1.75]} />
          <mesh geometry={G.lace} material={laces} position={[0, 0.012, 0.09]} rotation={[0.35, 0, 0]} />
          {/* faixa lateral do tênis (desenho próprio) */}
          <mesh geometry={G.stripe} material={laces} position={[x > 0 ? 0.066 : -0.066, -0.03, 0.04]} rotation={[0.25, 0, 0]} />
        </group>
      </group>
    </group>
  );

  const arm = (ref: React.RefObject<THREE.Group>, elbow: React.RefObject<THREE.Group>, x: number, band: boolean) => (
    <group ref={ref} position={[x, 1.365, 0]}>
      <mesh geometry={G.shoulder} material={sleeve} castShadow />
      <mesh geometry={G.sleeve} material={sleeve} position={[0, -0.08, 0]} castShadow />
      <mesh geometry={G.band} material={cuff} position={[0, -0.155, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.3, 1.3, 0.55]} />
      <mesh geometry={G.upperArm} material={skin} position={[0, -0.14, 0]} />
      <group ref={elbow} position={[0, -0.28, 0]}>
        <mesh geometry={G.elbow} material={skin} />
        <mesh geometry={G.forearm} material={skin} position={[0, -0.12, 0]} castShadow />
        {band && wrist && (
          <group position={[0, -0.2, 0]}>
            <mesh geometry={G.band} material={mat(wrist.color, 0.4)} rotation={[Math.PI / 2, 0, 0]} />
            {a.accessory === 'watch-sport' && (
              <mesh geometry={G.watchFace} material={mat('#1b1b1b', 0.2, 0.3)} position={[x > 0 ? 0.06 : -0.06, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
            )}
          </group>
        )}
        <group position={[0, -0.28, 0]}>
          <mesh geometry={G.hand} material={skin} scale={[0.9, 1.15, 0.7]} />
          <mesh geometry={G.thumb} material={skin} position={[x > 0 ? -0.045 : 0.045, 0.01, 0.03]} rotation={[0.3, 0, x > 0 ? 0.6 : -0.6]} />
        </group>
      </group>
    </group>
  );

  return (
    <group ref={root}>
      <group ref={body}>
        {leg(legL, kneeL, footLRef, -0.095)}
        {leg(legR, kneeR, footRRef, 0.095)}
        <mesh geometry={G.pelvis} material={pants} position={[0, 0.94, 0]} scale={[0.97, 0.55, 0.78]} castShadow />
        <group ref={torso}>
          <mesh geometry={G.torso} material={shirt} castShadow />
          {arm(armL, elbowL, -0.205, true)}
          {arm(armR, elbowR, 0.205, false)}
          <mesh geometry={G.neck} material={skin} position={[0, 1.53, 0]} />
          {a.accessory === 'necklace-shell' && (
            <group position={[0, 1.5, 0.01]} rotation={[Math.PI / 2 - 0.35, 0, 0]}>
              <mesh geometry={G.necklace} material={mat('#c9a27a', 0.7)} />
              {[-0.5, 0, 0.5].map((ang) => (
                <mesh key={ang} geometry={G.shell} material={mat('#fff4e6', 0.4)} position={[Math.sin(ang) * 0.085, Math.cos(ang) * 0.085, 0]} rotation={[0, 0, Math.PI - ang]} />
              ))}
            </group>
          )}
          {backpack && (
            <group>
              {/* alças por cima dos ombros e descendo pelo peito */}
              {[-0.1, 0.1].map((sx) => (
                <group key={sx}>
                  <mesh geometry={G.strapTop} material={mat(backpack.color2 ?? '#2b2b2b', 0.8)} position={[sx, 1.445, -0.02]} />
                  <mesh geometry={G.strap} material={mat(backpack.color2 ?? '#2b2b2b', 0.8)} position={[sx, 1.27, 0.142]} rotation={[-0.12, 0, sx > 0 ? 0.08 : -0.08]} />
                </group>
              ))}
              <group position={[0, 1.2, -0.19]}>
                <mesh geometry={G.packBody} material={mat(backpack.color, 0.75)} scale={[1.05, 1, 0.75]} castShadow />
                <mesh geometry={G.packPocket} material={mat(backpack.color2 ?? shade(backpack.color, 0.75), 0.8)} position={[0, -0.07, -0.08]} scale={[1, 1, 0.6]} />
                <mesh geometry={G.strap} material={mat('#f2f2f2', 0.4, 0.4)} position={[0, 0.02, -0.095]} rotation={[0, 0, Math.PI / 2]} scale={[0.15, 0.45, 0.4]} />
                {a.backpack === 'backpack-explorer' && (
                  <mesh geometry={G.bedroll} material={mat(backpack.color2 ?? '#dda15e', 0.9)} position={[0, 0.2, 0]} rotation={[0, 0, Math.PI / 2]} />
                )}
              </group>
            </group>
          )}
        </group>
        <group ref={head} position={[0, 1.72, 0]}>
          <mesh geometry={G.head} material={skin} scale={[0.96, 1.04, 0.96]} castShadow />
          {/* queixo e bochechas suaves */}
          <mesh geometry={G.head} material={skin} position={[0, -0.075, 0.03]} scale={[0.66, 0.55, 0.6]} />
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} geometry={G.ear} material={skin} position={[x, 0, -0.01]} scale={[0.45, 0.95, 0.75]} />
          ))}
          <Face skin={a.skin} getAnim={getAnim} />
          <Hair style={a.hairStyle} color={a.hairColor} underHat={!!hat} />
          {hat && (
            hat.variant === 'bucket' ? (
              <group position={[0, 0.12, -0.01]} rotation={[-0.08, 0, 0]}>
                <mesh geometry={G.bucketCrown} material={mat(hat.color, 0.9)} position={[0, 0.04, 0]} castShadow />
                <mesh geometry={G.bucketBrim} material={mat(hat.color, 0.9)} position={[0, -0.03, 0]} />
                <mesh geometry={G.band} material={mat(shade(hat.color, 0.7), 0.9)} position={[0, -0.005, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[3.55, 3.55, 1.2]} />
              </group>
            ) : (
              <group position={[0, 0.075, -0.01]} rotation={[-0.12, 0, 0]}>
                <mesh geometry={G.capCrown} material={mat(hat.color, 0.7)} scale={[1.04, 0.78, 1.08]} castShadow />
                <mesh geometry={G.capButton} material={mat(hat.color2 ?? hat.color, 0.6)} position={[0, 0.158, 0]} />
                {/* aba: reta no boné preto, curvadinha nos outros */}
                <mesh geometry={G.capBrim} material={mat(hat.color2 ?? shade(hat.color, 0.85), 0.7)} position={[0, 0.005, 0.18]} rotation={[a.hat === 'cap-black' ? 0 : 0.18, 0, 0]} scale={[1, 1, 0.95]} />
              </group>
            )
          )}
          {glasses && (
            <group position={[0, 0.028, 0.19]}>
              {[-0.068, 0.068].map((x) => (
                <group key={x} position={[x, 0, 0]}>
                  <mesh geometry={G.lensRing} material={mat(glasses.color, 0.35, 0.3)} />
                  <mesh geometry={G.lens} material={a.glasses === 'glasses-sun' ? mat('#14141e', 0.05, 0.6) : flat('#cfe8ff', 0.28)} position={[0, 0, 0.002]} />
                  <mesh geometry={G.temple} material={mat(glasses.color, 0.35, 0.3)} position={[x > 0 ? 0.052 : -0.052, 0.01, -0.1]} rotation={[0, x > 0 ? 0.08 : -0.08, 0]} />
                </group>
              ))}
              <mesh geometry={G.temple} material={mat(glasses.color, 0.35, 0.3)} position={[0, 0.012, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 1, 0.12]} />
            </group>
          )}
        </group>
      </group>
    </group>
  );
});

function shade(hex: string, f: number) {
  return '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
}
