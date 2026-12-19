/**
 * NPCs: personagens da história (fixos, com balão de missão), pedestres e trânsito.
 * Pedestres e carros usam instancing para manter o desempenho no celular.
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier';
import { NPCS, ROADS, missionById, type Appearance, type NpcDef } from '@gbj/shared';
import { Character } from '../player/Character';
import { local, useGame } from '../../state/store';
import { PROFILES } from '../../lib/quality';
import { STORY_LOOKS } from './npcLooks';
import { carParts, wheelGeometry, headlightBeam } from '../vehicles/carGeometry';
import { nightUniform } from '../world/materials';

const _xAxis = new THREE.Vector3(1, 0, 0);

function npcAppearance(n: NpcDef, i: number): Appearance {
  if (STORY_LOOKS[n.id]) return STORY_LOOKS[n.id];
  const skins = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac', '#a0522d'];
  const hairs = ['short', 'buzz', 'long', 'wavy', 'curly-top'] as const;
  return {
    skin: skins[i % skins.length], hairStyle: hairs[i % hairs.length], hairColor: '#2b1a10',
    shirt: `npc:${n.color}:#ffffff`, pants: i % 2 ? 'jeans-blue' : 'shorts-navy', shoes: 'sneaker-black',
    hat: null, glasses: null, backpack: null, accessory: null,
  };
}

function StoryNpc({ n, i }: { n: NpcDef; i: number }) {
  const g = useRef<THREE.Group>(null!);
  const marker = useRef<THREE.Mesh>(null!);
  const tracked = useGame((s) => s.trackedMission);
  const save = useGame((s) => s.save);
  const app = useMemo(() => npcAppearance(n, i), [n, i]);
  const relevant = useMemo(() => {
    if (!tracked || !save) return false;
    const m = missionById(tracked);
    const p = save.missions[tracked];
    const step = m?.steps[p?.step ?? 0];
    return step?.kind === 'talk' && step.npc === n.id;
  }, [tracked, save, n.id]);
  const greet = useRef(0);
  useFrame(({ clock }, dt) => {
    const d = Math.hypot(local.x - n.x, local.z - n.z);
    g.current.visible = d < 140 && !useGame.getState().interior;
    if (!g.current.visible) return;
    // olha para o jogador e acena quando ele chega perto
    if (d < 10) g.current.rotation.y = Math.atan2(local.x - n.x, local.z - n.z);
    greet.current = d < 6 ? Math.min(greet.current + dt, 99) : 0;
    if (marker.current) {
      marker.current.position.y = 2.85 + Math.sin(clock.elapsedTime * 3) * 0.12;
      marker.current.rotation.y = clock.elapsedTime * 2;
    }
  });
  const anim = () => (greet.current > 0 && greet.current < 1.8 ? 'wave' : 'idle') as 'idle';
  return (
    <group ref={g} position={[n.x, 0.02, n.z]}>
      {/* adultos um pouco mais altos que os protagonistas */}
      <group scale={1.13}>
        <Character appearance={app} getAnim={anim} />
      </group>
      {relevant && (
        <mesh ref={marker} position={[0, 2.85, 0]}>
          <octahedronGeometry args={[0.3, 0]} />
          <meshStandardMaterial color="#ffd60a" emissive="#ffb703" emissiveIntensity={1.2} />
        </mesh>
      )}
    </group>
  );
}

/* ------------------------------ Pedestres ------------------------------ */
interface Walker {
  road: number;
  t: number;
  dir: 1 | -1;
  side: 1 | -1;
  speed: number;
  color: THREE.Color;
}

/**
 * Pedestres no mesmo estilo dos personagens (cabeça, cabelo, camisa, bermuda, braços e pernas
 * que balançam), mas desenhados com instancing: cada parte do corpo é um único desenho para
 * todos os pedestres, para continuar leve no celular.
 */
export function Pedestrians({ count }: { count: number }) {
  const parts = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const walkers = useMemo<(Walker & { skin: THREE.Color; hair: THREE.Color; pants: THREE.Color })[]>(() => {
    const out = [];
    const shirts = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#e9c46a', '#8338ec', '#06d6a0', '#ff006e', '#ffffff', '#ffb703'];
    const skins = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac', '#a0522d'];
    const hairs = ['#1d120a', '#2b1a10', '#4a2c17', '#bdbdbd', '#e9c46a', '#111111'];
    const pants = ['#1d3557', '#1b1b1b', '#6b705c', '#3a5a8c', '#c9b37e', '#f1faee'];
    for (let i = 0; i < count; i++) {
      out.push({
        road: i % ROADS.length, t: Math.random(), dir: (Math.random() < 0.5 ? 1 : -1) as 1 | -1, side: (Math.random() < 0.5 ? 1 : -1) as 1 | -1,
        speed: 1.1 + Math.random() * 0.6, color: new THREE.Color(shirts[i % shirts.length]),
        skin: new THREE.Color(skins[(i * 7) % skins.length]), hair: new THREE.Color(hairs[(i * 5) % hairs.length]), pants: new THREE.Color(pants[(i * 3) % pants.length]),
      });
    }
    return out;
  }, [count]);
  const geos = useMemo(() => {
    const torso = new THREE.CapsuleGeometry(0.22, 0.3, 4, 12).scale(1, 1, 0.7).translate(0, 1.2, 0);
    const hips = new THREE.CapsuleGeometry(0.2, 0.14, 4, 10).scale(1, 1, 0.72).translate(0, 0.9, 0);
    // perna com pivô no quadril (origem) e o tênis na ponta
    const leg = mergeGeometries([
      new THREE.CapsuleGeometry(0.075, 0.62, 4, 8).translate(0, -0.38, 0),
      new THREE.CapsuleGeometry(0.07, 0.12, 4, 8).rotateX(Math.PI / 2).scale(1, 0.75, 1).translate(0, -0.8, 0.05),
    ])!;
    const arm = new THREE.CapsuleGeometry(0.055, 0.5, 4, 8).translate(0, -0.3, 0);
    const head = mergeGeometries([new THREE.SphereGeometry(0.19, 14, 10).translate(0, 1.66, 0), new THREE.CylinderGeometry(0.06, 0.07, 0.14, 8).translate(0, 1.47, 0)])!;
    const hair = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.4).translate(0, 1.71, -0.02);
    const face = mergeGeometries([
      new THREE.SphereGeometry(0.022, 6, 4).translate(-0.065, 1.69, 0.17),
      new THREE.SphereGeometry(0.022, 6, 4).translate(0.065, 1.69, 0.17),
      new THREE.TorusGeometry(0.04, 0.01, 4, 8, Math.PI).rotateZ(Math.PI).translate(0, 1.6, 0.17),
    ].map((g) => g.deleteAttribute('uv') && g.index ? g.toNonIndexed() : g))!;
    return { torso, hips, legL: leg, legR: leg, armL: arm, armR: arm, head, hair, face };
  }, []);
  const mats = useMemo(() => ({
    cloth: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    skin: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    hair: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    face: new THREE.MeshBasicMaterial({ color: '#2a1a10' }),
  }), []);
  const list: [string, keyof typeof mats, boolean][] = [
    ['torso', 'cloth', true], ['hips', 'cloth', false], ['legL', 'skin', true], ['legR', 'skin', true],
    ['armL', 'skin', false], ['armR', 'skin', false], ['head', 'skin', true], ['hair', 'hair', false], ['face', 'face', false],
  ];
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), base: new THREE.Matrix4(), local: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) }), []);
  const firstFrame = useRef(true);
  useFrame(({ clock }, dt) => {
    const P = parts.current;
    if (!P.torso) return;
    const interior = useGame.getState().interior;
    for (const [k] of list) P[k]!.visible = !interior;
    if (interior) return;
    const time = clock.elapsedTime;
    walkers.forEach((w, i) => {
      const r = ROADS[w.road];
      const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
      w.t += (w.dir * w.speed * dt) / len;
      if (w.t > 1 || w.t < 0) {
        w.dir = (w.dir * -1) as 1 | -1;
        w.t = THREE.MathUtils.clamp(w.t, 0, 1);
      }
      const nx = -(r.b[1] - r.a[1]) / len, nz = (r.b[0] - r.a[0]) / len;
      const off = (r.width / 2 + 1.6) * w.side;
      const x = r.a[0] + (r.b[0] - r.a[0]) * w.t + nx * off;
      const z = r.a[1] + (r.b[1] - r.a[1]) * w.t + nz * off;
      const ry = Math.atan2((r.b[0] - r.a[0]) * w.dir, (r.b[1] - r.a[1]) * w.dir);
      const ph = time * w.speed * 4.2 + i;
      const swing = Math.sin(ph) * 0.55;
      const bob = Math.abs(Math.sin(ph)) * 0.04;
      tmp.base.compose(tmp.v.set(x, bob, z), tmp.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ry), tmp.one);
      const put = (k: string, px: number, py: number, rx: number, rz = 0) => {
        tmp.local.compose(tmp.v.set(px, py, 0), tmp.q.setFromEuler(tmp.e.set(rx, 0, rz)), tmp.one);
        P[k]!.setMatrixAt(i, tmp.m.multiplyMatrices(tmp.base, tmp.local));
      };
      put('torso', 0, 0, 0); put('hips', 0, 0, 0); put('head', 0, 0, 0); put('hair', 0, 0, 0); put('face', 0, 0, 0);
      put('legL', -0.1, 0.9, swing); put('legR', 0.1, 0.9, -swing);
      put('armL', -0.26, 1.4, -swing * 0.8, -0.08); put('armR', 0.26, 1.4, swing * 0.8, 0.08);
      if (firstFrame.current) {
        P.torso!.setColorAt(i, w.color);
        P.hips!.setColorAt(i, w.pants);
        // metade usa calça comprida (pernas na cor da calça), metade bermuda
        for (const k of ['legL', 'legR']) P[k]!.setColorAt(i, i % 2 ? w.pants : w.skin);
        for (const k of ['armL', 'armR', 'head']) P[k]!.setColorAt(i, w.skin);
        P.hair!.setColorAt(i, w.hair);
      }
    });
    for (const [k] of list) {
      P[k]!.instanceMatrix.needsUpdate = true;
      if (firstFrame.current && P[k]!.instanceColor) P[k]!.instanceColor!.needsUpdate = true;
    }
    firstFrame.current = false;
  });
  return (
    <>
      {list.map(([k, m, shadow]) => (
        <instancedMesh key={k} ref={(r) => { parts.current[k] = r; }} args={[geos[k as keyof typeof geos], mats[m], count]} frustumCulled={false} castShadow={shadow} />
      ))}
    </>
  );
}

/* ------------------------------ Trânsito ------------------------------ */
interface Car {
  road: number;
  t: number;
  dir: 1 | -1;
  speed: number;
  max: number;
  color: THREE.Color;
}

function Traffic({ count }: { count: number }) {
  const bodies = useRef<THREE.InstancedMesh>(null!);
  const colliders = useRef<(RapierRigidBody | null)[]>([]);
  const cars = useMemo<Car[]>(() => {
    const colors = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#3a86ff', '#ffffff', '#222222', '#adb5bd'];
    return Array.from({ length: count }, (_, i) => ({ road: i % ROADS.length, t: Math.random(), dir: (i % 2 ? 1 : -1) as 1 | -1, speed: 0, max: 9 + Math.random() * 4, color: new THREE.Color(colors[i % colors.length]) }));
  }, [count]);
  const parts = useMemo(() => carParts('sedan'), []);
  const wheelGeo = useMemo(() => wheelGeometry(parts.wheelR, 0.26), [parts]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.45, roughness: 0.3 }), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d2b3a', metalness: 0.85, roughness: 0.08 }), []);
  const trimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2d31', metalness: 0.4, roughness: 0.5 }), []);
  const wheelMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, color: '#9aa0a6', metalness: 0.6, roughness: 0.4 }), []);
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#fff2b3', emissiveIntensity: 0.2 }), []);
  const tailMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b00020', emissive: '#ff1a1a', emissiveIntensity: 0.3 }), []);
  const beamGeo = useMemo(() => new THREE.PlaneGeometry(3.2, 6).rotateX(-Math.PI / 2).translate(0, 0.07, parts.L / 2 + 3.2), [parts]);
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ map: headlightBeam(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), []);
  const glassRef = useRef<THREE.InstancedMesh>(null!);
  const trimRef = useRef<THREE.InstancedMesh>(null!);
  const headRef = useRef<THREE.InstancedMesh>(null!);
  const tailRef = useRef<THREE.InstancedMesh>(null!);
  const beamRef = useRef<THREE.InstancedMesh>(null!);
  const wheelRef = useRef<THREE.InstancedMesh>(null!);
  const spins = useMemo(() => new Float32Array(count), [count]);
  const wm = useMemo(() => new THREE.Matrix4(), []);
  const wq = useMemo(() => new THREE.Quaternion(), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const init = useRef(true);
  useFrame((_, dt) => {
    cars.forEach((c, i) => {
      const r = ROADS[c.road];
      const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
      const nx = -(r.b[1] - r.a[1]) / len, nz = (r.b[0] - r.a[0]) / len;
      const lane = (r.width / 4) * -c.dir;
      const x = r.a[0] + (r.b[0] - r.a[0]) * c.t + nx * lane;
      const z = r.a[1] + (r.b[1] - r.a[1]) * c.t + nz * lane;
      const fx = ((r.b[0] - r.a[0]) / len) * c.dir, fz = ((r.b[1] - r.a[1]) / len) * c.dir;
      // dá a vez para pedestres/jogador à frente (trânsito educado, sem atropelamentos)
      const px = local.x - x, pz = local.z - z;
      const ahead = px * fx + pz * fz;
      const lateral = Math.abs(px * fz - pz * fx);
      const blocked = ahead > 0 && ahead < 12 && lateral < 2.5 && local.y < 3;
      const target = blocked ? 0 : c.max;
      c.speed += (target - c.speed) * Math.min(1, dt * (blocked ? 4 : 0.8));
      c.t += (c.dir * c.speed * dt) / len;
      if (c.t > 1 || c.t < 0) {
        // muda de rua ao chegar no fim
        c.road = (c.road + 3) % ROADS.length;
        c.t = c.dir > 0 ? 0 : 1;
      }
      const ry = Math.atan2(fx, fz);
      m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
      for (const r of [bodies, glassRef, trimRef, headRef, tailRef, beamRef]) r.current.setMatrixAt(i, m);
      // rodas girando conforme a velocidade
      spins[i] += (c.speed * dt) / parts.wheelR;
      parts.wheels.forEach(([wx, wy, wz], k) => {
        wq.setFromAxisAngle(_xAxis, spins[i]);
        wm.makeRotationFromQuaternion(wq).setPosition(wx, wy, wz).premultiply(m);
        wheelRef.current.setMatrixAt(i * 4 + k, wm);
      });
      if (init.current) bodies.current.setColorAt(i, c.color);
      const rb = colliders.current[i];
      if (rb) {
        rb.setNextKinematicTranslation({ x, y: 0, z });
        rb.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry));
      }
    });
    init.current = false;
    for (const r of [bodies, glassRef, trimRef, headRef, tailRef, beamRef, wheelRef]) r.current.instanceMatrix.needsUpdate = true;
    const night = nightUniform.value;
    headMat.emissiveIntensity = 0.2 + night * 3;
    tailMat.emissiveIntensity = 0.3 + night * 1.5;
    beamMat.opacity = Math.max(0, night - 0.2) * 0.7;
    beamRef.current.visible = beamMat.opacity > 0.01;
    if (bodies.current.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={bodies} args={[parts.body, mat, count]} frustumCulled={false} castShadow />
      <instancedMesh ref={glassRef} args={[parts.glass, glass, count]} frustumCulled={false} />
      <instancedMesh ref={trimRef} args={[parts.trim, trimMat, count]} frustumCulled={false} />
      <instancedMesh ref={headRef} args={[parts.head, headMat, count]} frustumCulled={false} />
      <instancedMesh ref={tailRef} args={[parts.tail, tailMat, count]} frustumCulled={false} />
      <instancedMesh ref={wheelRef} args={[wheelGeo, wheelMat, count * 4]} frustumCulled={false} />
      <instancedMesh ref={beamRef} args={[beamGeo, beamMat, count]} frustumCulled={false} renderOrder={2} />
      {cars.map((_, i) => (
        <RigidBody key={i} ref={(r) => { colliders.current[i] = r; }} type="kinematicPosition" colliders={false} position={[0, -700, 0]}>
          <CuboidCollider args={[0.9, 0.7, 2]} position={[0, 0.7, 0]} />
        </RigidBody>
      ))}
    </>
  );
}

export function Npcs() {
  const q = useGame((s) => s.settings.quality);
  const prof = PROFILES[q];
  return (
    <group>
      {NPCS.map((n, i) => (
        <StoryNpc key={n.id} n={n} i={i} />
      ))}
      <Pedestrians count={prof.npcCount} />
      <Traffic count={prof.trafficCount} />
    </group>
  );
}
