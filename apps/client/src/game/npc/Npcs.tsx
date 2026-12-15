/**
 * NPCs: personagens da história (fixos, com balão de missão), pedestres e trânsito.
 * Pedestres e carros usam instancing para manter o desempenho no celular.
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, type RapierRigidBody } from '@react-three/rapier';
import { NPCS, ROADS, missionById, type Appearance, type NpcDef } from '@gbj/shared';
import { Character } from '../player/Character';
import { local, useGame } from '../../state/store';
import { PROFILES } from '../../lib/quality';

function npcAppearance(n: NpcDef, i: number): Appearance {
  const skins = ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac', '#a0522d'];
  const hairs = ['short', 'buzz', 'long', 'wavy', 'curly-top'] as const;
  return {
    skin: skins[i % skins.length],
    hairStyle: n.id === 'otavio' || n.id === 'carlinhos' || n.id === 'jorge' ? 'buzz' : hairs[i % hairs.length],
    hairColor: n.id === 'otavio' || n.id === 'carlinhos' ? '#bdbdbd' : '#2b1a10',
    shirt: 'shirt-white-wave',
    pants: i % 2 ? 'jeans-blue' : 'shorts-navy',
    shoes: 'sneaker-black',
    hat: n.id === 'otavio' ? 'cap-blue' : n.id === 'tito' ? 'hat-bucket' : null,
    glasses: n.id === 'helena' || n.id === 'otavio' ? 'glasses-round' : null,
    backpack: n.id === 'bia' ? 'backpack-blue' : null,
    accessory: null,
  };
}

function StoryNpc({ n, i }: { n: NpcDef; i: number }) {
  const g = useRef<THREE.Group>(null!);
  const marker = useRef<THREE.Mesh>(null!);
  const tracked = useGame((s) => s.trackedMission);
  const save = useGame((s) => s.save);
  const app = useMemo(() => {
    const a = npcAppearance(n, i);
    return a;
  }, [n, i]);
  const shirtMat = useMemo(() => new THREE.MeshStandardMaterial({ color: n.color }), [n.color]);
  const relevant = useMemo(() => {
    if (!tracked || !save) return false;
    const m = missionById(tracked);
    const p = save.missions[tracked];
    const step = m?.steps[p?.step ?? 0];
    return step?.kind === 'talk' && step.npc === n.id;
  }, [tracked, save, n.id]);
  useFrame(({ clock }) => {
    const d = Math.hypot(local.x - n.x, local.z - n.z);
    g.current.visible = d < 140 && !useGame.getState().interior;
    if (!g.current.visible) return;
    // olha para o jogador quando ele chega perto
    if (d < 10) g.current.rotation.y = Math.atan2(local.x - n.x, local.z - n.z);
    if (marker.current) {
      marker.current.position.y = 2.6 + Math.sin(clock.elapsedTime * 3) * 0.12;
      marker.current.rotation.y = clock.elapsedTime * 2;
    }
  });
  return (
    <group ref={g} position={[n.x, 0.02, n.z]}>
      <Character appearance={app} getAnim={() => 'idle'} />
      {/* faixa com a cor do NPC para identificá-lo de longe */}
      <mesh position={[0, 1.18, 0]} material={shirtMat}>
        <cylinderGeometry args={[0.2, 0.2, 0.12, 12]} />
      </mesh>
      {relevant && (
        <mesh ref={marker} position={[0, 2.6, 0]}>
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

function Pedestrians({ count }: { count: number }) {
  const bodies = useRef<THREE.InstancedMesh>(null!);
  const heads = useRef<THREE.InstancedMesh>(null!);
  const walkers = useMemo<Walker[]>(() => {
    const out: Walker[] = [];
    const colors = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#e9c46a', '#8338ec', '#06d6a0', '#ff006e', '#ffffff'];
    for (let i = 0; i < count; i++) {
      out.push({ road: i % ROADS.length, t: Math.random(), dir: Math.random() < 0.5 ? 1 : -1, side: Math.random() < 0.5 ? 1 : -1, speed: 1.1 + Math.random() * 0.6, color: new THREE.Color(colors[i % colors.length]) });
    }
    return out;
  }, [count]);
  const bodyGeo = useMemo(() => new THREE.CapsuleGeometry(0.22, 0.9, 4, 8).translate(0, 0.75, 0), []);
  const headGeo = useMemo(() => new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.55, 0), []);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8 }), []);
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c68642', roughness: 0.7 }), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const firstFrame = useRef(true);
  useFrame(({ clock }, dt) => {
    const interior = useGame.getState().interior;
    bodies.current.visible = heads.current.visible = !interior;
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
      const bob = Math.abs(Math.sin(clock.elapsedTime * 7 + i)) * 0.05;
      m.compose(new THREE.Vector3(x, bob, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
      bodies.current.setMatrixAt(i, m);
      heads.current.setMatrixAt(i, m);
      if (firstFrame.current) bodies.current.setColorAt(i, w.color);
    });
    firstFrame.current = false;
    bodies.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceMatrix.needsUpdate = true;
    if (bodies.current.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={bodies} args={[bodyGeo, bodyMat, count]} frustumCulled={false} castShadow />
      <instancedMesh ref={heads} args={[headGeo, headMat, count]} frustumCulled={false} />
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
  const cabins = useRef<THREE.InstancedMesh>(null!);
  const colliders = useRef<(RapierRigidBody | null)[]>([]);
  const cars = useMemo<Car[]>(() => {
    const colors = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#3a86ff', '#ffffff', '#222222', '#adb5bd'];
    return Array.from({ length: count }, (_, i) => ({ road: i % ROADS.length, t: Math.random(), dir: (i % 2 ? 1 : -1) as 1 | -1, speed: 0, max: 9 + Math.random() * 4, color: new THREE.Color(colors[i % colors.length]) }));
  }, [count]);
  const bodyGeo = useMemo(() => new THREE.BoxGeometry(1.8, 0.7, 4).translate(0, 0.7, 0), []);
  const cabinGeo = useMemo(() => new THREE.BoxGeometry(1.5, 0.6, 2).translate(0, 1.35, -0.2), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.35 }), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#223', metalness: 0.8, roughness: 0.1 }), []);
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
      bodies.current.setMatrixAt(i, m);
      cabins.current.setMatrixAt(i, m);
      if (init.current) bodies.current.setColorAt(i, c.color);
      const rb = colliders.current[i];
      if (rb) {
        rb.setNextKinematicTranslation({ x, y: 0, z });
        rb.setNextKinematicRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry));
      }
    });
    init.current = false;
    bodies.current.instanceMatrix.needsUpdate = true;
    cabins.current.instanceMatrix.needsUpdate = true;
    if (bodies.current.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={bodies} args={[bodyGeo, mat, count]} frustumCulled={false} castShadow />
      <instancedMesh ref={cabins} args={[cabinGeo, glass, count]} frustumCulled={false} />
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
