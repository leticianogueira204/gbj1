import { useMemo, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RigidBody, CuboidCollider, TrimeshCollider, CylinderCollider } from '@react-three/rapier';
import { ROADS, DISTRICTS, HILLS, OCEAN_Z, BEACH_Z, WORLD_HALF } from '@gbj/shared';
import { generateCity, terrainHeight, LAGOON, type Building, type Tree } from './cityLayout';
import { makeFacadeMaterial, makeBoardwalkTexture, makeNoiseTexture, makeWaterMaterial, nightUniform } from './materials';
import { useGame } from '../../state/store';
import { PROFILES } from '../../lib/quality';

const CHUNK = 300;

function chunkKey(x: number, z: number) {
  return `${Math.floor(x / CHUNK)}_${Math.floor(z / CHUNK)}`;
}

/* ------------------------------ Prédios ------------------------------ */
function BuildingChunk({ items, material }: { items: Building[]; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const roofRef = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const roofGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const roofMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d8d8d', roughness: 0.9 }), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    items.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, 0, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
      ref.current.setMatrixAt(i, m);
      ref.current.setColorAt(i, c.set(b.color));
      // telhado / laje com caixa d'água
      const roofH = b.kind === 'house' || b.kind === 'colonial' ? 1.6 : 1.2;
      m.compose(new THREE.Vector3(b.x, b.h, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w * (b.kind === 'house' ? 1.08 : 0.4), roofH, b.d * (b.kind === 'house' ? 1.08 : 0.4)));
      roofRef.current.setMatrixAt(i, m);
      roofRef.current.setColorAt(i, c.set(b.kind === 'house' || b.kind === 'colonial' ? '#b5523b' : '#9a9a9a'));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    roofRef.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
    roofRef.current.computeBoundingSphere();
  }, [items]);
  return (
    <group>
      <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow receiveShadow />
      <instancedMesh ref={roofRef} args={[roofGeo, roofMat, items.length]} castShadow />
    </group>
  );
}

/* ------------------------------ Árvores ------------------------------ */
function makePalmGeometries() {
  const trunk = new THREE.CylinderGeometry(0.22, 0.35, 8, 6).translate(0, 4, 0);
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.BoxGeometry(0.9, 0.08, 4).translate(0, 0, 2);
    leaf.rotateX(0.45);
    leaf.rotateY((i / 7) * Math.PI * 2);
    leaf.translate(0, 8, 0);
    leaves.push(leaf);
  }
  return { trunk, crown: mergeGeometries(leaves)! };
}

function makeTreeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.25, 0.4, 3, 6).translate(0, 1.5, 0);
  const crown = mergeGeometries([
    new THREE.IcosahedronGeometry(2.4, 0).translate(0, 4.2, 0),
    new THREE.IcosahedronGeometry(1.8, 0).translate(1, 5.2, 0.4),
    new THREE.IcosahedronGeometry(1.6, 0).translate(-0.9, 5, -0.5),
  ])!;
  return { trunk, crown };
}

function Trees({ trees, palm }: { trees: Tree[]; palm: boolean }) {
  const t = useRef<THREE.InstancedMesh>(null!);
  const c = useRef<THREE.InstancedMesh>(null!);
  const g = useMemo(() => (palm ? makePalmGeometries() : makeTreeGeometries()), [palm]);
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: palm ? '#8b6b4a' : '#6b4f35', roughness: 1 }),
      new THREE.MeshStandardMaterial({ color: palm ? '#3f8f3a' : '#2f7d32', roughness: 0.9, flatShading: true }),
    ],
    [palm],
  );
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    trees.forEach((tr, i) => {
      const y = terrainHeight(tr.x, tr.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.39996) % (Math.PI * 2));
      m.compose(new THREE.Vector3(tr.x, y, tr.z), q, new THREE.Vector3(tr.s, tr.s, tr.s));
      t.current.setMatrixAt(i, m);
      c.current.setMatrixAt(i, m);
      c.current.setColorAt(i, col.setHSL(0.27 + ((i * 13) % 10) / 120, 0.5, 0.28 + ((i * 7) % 10) / 80));
    });
    t.current.instanceMatrix.needsUpdate = true;
    c.current.instanceMatrix.needsUpdate = true;
    t.current.computeBoundingSphere();
    c.current.computeBoundingSphere();
  }, [trees]);
  return (
    <group>
      <instancedMesh ref={t} args={[g.trunk, mats[0], trees.length]} castShadow />
      <instancedMesh ref={c} args={[g.crown, mats[1], trees.length]} castShadow />
    </group>
  );
}

/* ------------------------------ Postes ------------------------------ */
function Lamps({ lamps }: { lamps: { x: number; z: number; ry: number }[] }) {
  const pole = useRef<THREE.InstancedMesh>(null!);
  const bulb = useRef<THREE.InstancedMesh>(null!);
  const geo = useMemo(() => {
    const p = mergeGeometries([new THREE.CylinderGeometry(0.08, 0.12, 6, 6).translate(0, 3, 0), new THREE.BoxGeometry(0.1, 0.1, 1.6).translate(0, 6, 0.7)])!;
    return { p, b: new THREE.SphereGeometry(0.28, 8, 6).translate(0, 5.85, 1.4) };
  }, []);
  const bulbMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcf70', emissiveIntensity: 0 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uNight = nightUniform;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vec3(1.0,0.8,0.45) * (0.1 + uNight * 2.5);');
    };
    return m;
  }, []);
  const poleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a4f55', metalness: 0.6, roughness: 0.4 }), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    lamps.forEach((l, i) => {
      m.compose(new THREE.Vector3(l.x, 0, l.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.ry), new THREE.Vector3(1, 1, 1));
      pole.current.setMatrixAt(i, m);
      bulb.current.setMatrixAt(i, m);
    });
    pole.current.instanceMatrix.needsUpdate = true;
    bulb.current.instanceMatrix.needsUpdate = true;
    pole.current.computeBoundingSphere();
    bulb.current.computeBoundingSphere();
  }, [lamps]);
  return (
    <group>
      <instancedMesh ref={pole} args={[geo.p, poleMat, lamps.length]} />
      <instancedMesh ref={bulb} args={[geo.b, bulbMat, lamps.length]} />
    </group>
  );
}

/* ------------------------------ Ruas ------------------------------ */
function Roads() {
  const asphalt = useMemo(() => {
    const t = makeNoiseTexture('#3b3d42', '#111111', 128, 0.6);
    t.repeat.set(1, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  }, []);
  const lineMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f4d35e' }), []);
  const sidewalk = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9c3b6', roughness: 1 }), []);
  return (
    <group>
      {ROADS.map((r) => {
        const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1];
        const len = Math.hypot(dx, dz);
        const ang = Math.atan2(dx, dz);
        const cx = (r.a[0] + r.b[0]) / 2, cz = (r.a[1] + r.b[1]) / 2;
        return (
          <group key={r.id} position={[cx, 0, cz]} rotation={[0, ang, 0]}>
            <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={sidewalk}>
              <planeGeometry args={[r.width + 6, len + r.width + 6]} />
            </mesh>
            <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={asphalt}>
              <planeGeometry args={[r.width, len + r.width]} />
            </mesh>
            {Array.from({ length: Math.floor(len / 8) }, (_, i) => (
              <mesh key={i} position={[0, 0.09, -len / 2 + i * 8 + 4]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
                <planeGeometry args={[0.25, 3]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------ Morros ------------------------------ */
function makeHillGeometry(h: (typeof HILLS)[number]) {
  const g = new THREE.CircleGeometry(h.r * 1.02, 48, 0, Math.PI * 2);
  // subdivide radialmente: usa um plano denso e recorta pelo raio
  const plane = new THREE.PlaneGeometry(h.r * 2.04, h.r * 2.04, 40, 40);
  plane.rotateX(-Math.PI / 2);
  const pos = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + h.x, z = pos.getZ(i) + h.z;
    const n = Math.sin(x * 0.07) * Math.cos(z * 0.09) * 3 + Math.sin(x * 0.21 + z * 0.13) * 1.2;
    const y = terrainHeight(x, z);
    pos.setY(i, y > 0.2 ? y + n * Math.min(1, y / 20) : -0.5);
  }
  plane.translate(h.x, 0, h.z);
  plane.computeVertexNormals();
  g.dispose();
  return plane;
}

function Hills() {
  const rock = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4e6b3a', roughness: 1, flatShading: true, map: makeNoiseTexture('#5b7b45', '#2e4420', 128, 1) }), []);
  const geos = useMemo(() => HILLS.map((h) => ({ h, g: makeHillGeometry(h) })), []);
  return (
    <group>
      {geos.map(({ h, g }) => (
        <group key={h.id}>
          <mesh geometry={g} material={rock} receiveShadow castShadow />
          <RigidBody type="fixed" colliders={false}>
            <TrimeshCollider args={[g.attributes.position.array as Float32Array, (g.index!.array as Uint32Array)]} />
          </RigidBody>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------ Terreno, praia e água ------------------------------ */
function Ground() {
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#cfc8b8', roughness: 1, map: makeNoiseTexture('#cfc8b8', '#8d877a', 256, 1) }), []);
  const sand = useMemo(() => {
    const t = makeNoiseTexture('#f1dca7', '#c9a86a', 256, 1);
    t.repeat.set(60, 4);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  }, []);
  const board = useMemo(() => {
    const t = makeBoardwalkTexture();
    t.repeat.set(150, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
  }, []);
  const ocean = useMemo(() => makeWaterMaterial('#0a4f78', '#22b5c4'), []);
  const lagoon = useMemo(() => makeWaterMaterial('#11506b', '#3fa0a8'), []);
  const park = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6aa84f', roughness: 1 }), []);
  grass.map!.repeat.set(80, 80);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (-800 + BEACH_Z) / 2]} receiveShadow material={grass}>
        <planeGeometry args={[1600, BEACH_Z + 800]} />
      </mesh>
      {DISTRICTS.filter((d) => d.id === 'lagoa' || d.id === 'corcovado').map((d) => (
        <mesh key={d.id} rotation={[-Math.PI / 2, 0, 0]} position={[(d.rect[0] + d.rect[2]) / 2, 0.01, (d.rect[1] + Math.min(d.rect[3], BEACH_Z)) / 2]} receiveShadow material={park}>
          <planeGeometry args={[d.rect[2] - d.rect[0], Math.min(d.rect[3], BEACH_Z) - d.rect[1]]} />
        </mesh>
      ))}
      {/* calçadão */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, BEACH_Z - 7]} receiveShadow material={board}>
        <planeGeometry args={[WORLD_HALF * 2 + 400, 14]} />
      </mesh>
      {/* areia em declive até o mar */}
      <mesh rotation={[-Math.PI / 2 + 0.012, 0, 0]} position={[0, -0.2, (BEACH_Z + OCEAN_Z + 20) / 2]} receiveShadow material={sand}>
        <planeGeometry args={[WORLD_HALF * 2 + 400, OCEAN_Z - BEACH_Z + 20]} />
      </mesh>
      {/* oceano */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, OCEAN_Z + 700]} material={ocean}>
        <planeGeometry args={[4000, 1400, 80, 40]} />
      </mesh>
      {/* lagoa */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[LAGOON.x, 0.12, LAGOON.z]} material={lagoon}>
        <circleGeometry args={[LAGOON.r, 64]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[LAGOON.x, 0.06, LAGOON.z]}>
        <ringGeometry args={[LAGOON.r, LAGOON.r + 10, 64]} />
        <meshStandardMaterial color="#d8cfb8" />
      </mesh>
      {/* parque */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-420, 0.03, -40]} material={park}>
        <circleGeometry args={[60, 48]} />
      </mesh>
      {/* morros distantes no horizonte */}
      {[[-900, -700, 260], [-400, -1000, 300], [300, -1050, 280], [900, -600, 220], [1000, 200, 180], [-1000, 300, 200]].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h / 2 - 20, z]}>
          <coneGeometry args={[h * 1.4, h, 7]} />
          <meshStandardMaterial color="#5d7d55" flatShading fog />
        </mesh>
      ))}
      {/* física: chão, água da lagoa (bloqueia), bordas do mapa */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[WORLD_HALF + 50, 1, WORLD_HALF + 50]} position={[0, -1, 0]} />
        <CuboidCollider args={[WORLD_HALF + 50, 20, 2]} position={[0, 20, -WORLD_HALF - 2]} />
        <CuboidCollider args={[WORLD_HALF + 50, 20, 2]} position={[0, 20, OCEAN_Z + 60]} />
        <CuboidCollider args={[2, 20, WORLD_HALF + 50]} position={[-WORLD_HALF - 2, 20, 0]} />
        <CuboidCollider args={[2, 20, WORLD_HALF + 50]} position={[WORLD_HALF + 2, 20, 0]} />
        <CylinderCollider args={[3, LAGOON.r - 2]} position={[LAGOON.x, 2, LAGOON.z]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Cidade ------------------------------ */
export function City() {
  const quality = useGame((s) => s.settings.quality);
  const prof = PROFILES[quality];
  const city = useMemo(() => generateCity(), []);
  const facade = useMemo(() => makeFacadeMaterial(), []);
  const chunks = useMemo(() => {
    const map = new Map<string, Building[]>();
    for (const b of city.buildings) {
      const k = chunkKey(b.x, b.z);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(b);
    }
    return [...map.values()];
  }, [city]);
  const trees = useMemo(() => {
    const step = Math.round(1 / prof.treeDensity);
    const list = city.trees.filter((_, i) => i % step === 0 || city.trees[i].palm);
    return { palms: list.filter((t) => t.palm), others: list.filter((t) => !t.palm) };
  }, [city, prof.treeDensity]);

  return (
    <group>
      <Ground />
      <Roads />
      <Hills />
      {chunks.map((items, i) => (
        <BuildingChunk key={i} items={items} material={facade} />
      ))}
      <Trees trees={trees.palms} palm />
      <Trees trees={trees.others} palm={false} />
      <Lamps lamps={city.lamps} />
      <RigidBody type="fixed" colliders={false}>
        {city.buildings.map((b, i) => (
          <CuboidCollider key={i} args={[b.w / 2, b.h / 2, b.d / 2]} position={[b.x, b.h / 2, b.z]} />
        ))}
        {city.trees.map((t, i) => (
          <CuboidCollider key={`t${i}`} args={[0.3, 2, 0.3]} position={[t.x, terrainHeight(t.x, t.z) + 2, t.z]} />
        ))}
      </RigidBody>
    </group>
  );
}
