/**
 * Partículas leves do mundo: poeira ao correr, faíscas nas batidas, respingos de chuva e brilho dos itens de missão.
 * Tudo em dois "pools" de pontos (um normal e um aditivo), sem texturas externas.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

export type FxKind = 'dust' | 'spark' | 'splash' | 'sparkle';

interface Pool {
  max: number;
  pos: Float32Array;
  vel: Float32Array;
  col: Float32Array;
  life: Float32Array; // vida restante (s)
  total: Float32Array; // vida inicial (s)
  size: Float32Array; // tamanho base (m)
  grow: Float32Array; // quanto cresce até o fim
  grav: Float32Array;
  shape: Float32Array; // 0 = disco suave, 1 = anel
  next: number;
}

function makePool(max: number): Pool {
  return {
    max, next: 0,
    pos: new Float32Array(max * 3), vel: new Float32Array(max * 3), col: new Float32Array(max * 3),
    life: new Float32Array(max), total: new Float32Array(max).fill(1), size: new Float32Array(max), grow: new Float32Array(max), grav: new Float32Array(max), shape: new Float32Array(max),
  };
}

const normalPool = makePool(360);
const addPool = makePool(360);
/** Limite global vindo do perfil gráfico (0 desliga). */
export const fxBudget = { scale: 1 };

const C = new THREE.Color();
export function emitFx(kind: FxKind, x: number, y: number, z: number, n = 1, opts: { dirX?: number; dirZ?: number; color?: string } = {}) {
  const count = Math.round(n * fxBudget.scale);
  for (let k = 0; k < count; k++) {
    const p = kind === 'spark' || kind === 'sparkle' ? addPool : normalPool;
    const i = p.next;
    p.next = (p.next + 1) % p.max;
    const r = Math.random;
    let vx = 0, vy = 0, vz = 0, life = 1, size = 0.3, grow = 0.6, grav = 0, shape = 0;
    if (kind === 'dust') {
      C.set(opts.color ?? '#e8dcc4');
      vx = (r() - 0.5) * 0.8 + (opts.dirX ?? 0); vy = 0.3 + r() * 0.5; vz = (r() - 0.5) * 0.8 + (opts.dirZ ?? 0);
      life = 0.7 + r() * 0.5; size = 0.4 + r() * 0.3; grow = 0.8;
    } else if (kind === 'spark') {
      C.set(r() < 0.5 ? '#ffd166' : '#ff8c42');
      const a = r() * Math.PI * 2, s = 3 + r() * 5;
      vx = Math.cos(a) * s + (opts.dirX ?? 0) * 2; vy = 2 + r() * 4; vz = Math.sin(a) * s + (opts.dirZ ?? 0) * 2;
      life = 0.4 + r() * 0.35; size = 0.18 + r() * 0.1; grow = -0.1; grav = -14;
    } else if (kind === 'splash') {
      C.set('#dfefff');
      life = 0.35 + r() * 0.15; size = 0.12; grow = 0.8; shape = 1;
    } else {
      C.set(opts.color ?? (r() < 0.5 ? '#ffffff' : '#7ffff0'));
      vx = (r() - 0.5) * 0.4; vy = 0.6 + r() * 0.6; vz = (r() - 0.5) * 0.4;
      life = 0.7 + r() * 0.5; size = 0.18 + r() * 0.12; grow = -0.08;
    }
    p.pos.set([x + (kind === 'sparkle' ? (r() - 0.5) * 0.9 : 0), y + (kind === 'dust' ? 0.15 : 0), z + (kind === 'sparkle' ? (r() - 0.5) * 0.9 : 0)], i * 3);
    p.vel.set([vx, vy, vz], i * 3);
    p.col.set([C.r, C.g, C.b], i * 3);
    p.life[i] = life; p.total[i] = life; p.size[i] = size; p.grow[i] = grow; p.grav[i] = grav; p.shape[i] = shape;
  }
}

const vert = `
  attribute vec3 color; attribute float aSize; attribute float aAlpha; attribute float aShape;
  uniform float uScale;
  varying vec3 vColor; varying float vAlpha; varying float vShape;
  void main(){
    vColor = color; vAlpha = aAlpha; vShape = aShape;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.5, -mv.z);
  }`;
const frag = `
  varying vec3 vColor; varying float vAlpha; varying float vShape;
  void main(){
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    float disc = smoothstep(1.0, 0.35, r);
    float ring = smoothstep(0.65, 0.85, r) * smoothstep(1.0, 0.9, r);
    float a = mix(disc, ring, vShape) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }`;

function PoolPoints({ pool, additive }: { pool: Pool; additive: boolean }) {
  const { size, camera, gl } = useThree();
  const { geo, mat, alpha, sz } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pool.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(pool.col, 3).setUsage(THREE.DynamicDrawUsage));
    const alpha = new THREE.BufferAttribute(new Float32Array(pool.max), 1).setUsage(THREE.DynamicDrawUsage);
    const sz = new THREE.BufferAttribute(new Float32Array(pool.max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAlpha', alpha);
    g.setAttribute('aSize', sz);
    g.setAttribute('aShape', new THREE.BufferAttribute(pool.shape, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    return { geo: g, mat: m, alpha, sz };
  }, [pool, additive]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const cam = camera as THREE.PerspectiveCamera;
    mat.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov ?? 60) / 2));
    let alive = false;
    for (let i = 0; i < pool.max; i++) {
      if (pool.life[i] <= 0) {
        alpha.array[i] = 0;
        continue;
      }
      alive = true;
      pool.life[i] -= dt;
      const k = 1 - Math.max(0, pool.life[i]) / pool.total[i]; // 0 -> 1
      pool.vel[i * 3 + 1] += pool.grav[i] * dt;
      pool.pos[i * 3] += pool.vel[i * 3] * dt;
      pool.pos[i * 3 + 1] += pool.vel[i * 3 + 1] * dt;
      pool.pos[i * 3 + 2] += pool.vel[i * 3 + 2] * dt;
      pool.vel[i * 3] *= 1 - dt * 1.5;
      pool.vel[i * 3 + 2] *= 1 - dt * 1.5;
      if (pool.pos[i * 3 + 1] < 0.02 && pool.grav[i] < 0) { pool.pos[i * 3 + 1] = 0.02; pool.vel[i * 3 + 1] *= -0.3; }
      (alpha.array as Float32Array)[i] = (pool.shape[i] ? 0.8 : additive ? 1 : 0.7) * (1 - k) * Math.min(1, k * 8 + 0.3);
      (sz.array as Float32Array)[i] = Math.max(0.02, pool.size[i] * (1 + pool.grow[i] * k * 3));
    }
    if (!alive && !geo.userData.dirty) return;
    geo.userData.dirty = alive;
    for (const a of ['position', 'color', 'aAlpha', 'aSize', 'aShape']) geo.attributes[a].needsUpdate = true;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}

export function Effects() {
  return (
    <>
      <PoolPoints pool={normalPool} additive={false} />
      <PoolPoints pool={addPool} additive />
    </>
  );
}
