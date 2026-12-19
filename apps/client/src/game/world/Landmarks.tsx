/**
 * Marcos estilizados e originais inspirados em cartões-postais do Rio,
 * além das fachadas dos estabelecimentos (com placas e portas acessíveis).
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { POIS, poiById, type Poi } from '@gbj/shared';
import { terrainHeight, STADIUM } from './cityLayout';
import { nightUniform } from './materials';

export function makeSignTexture(text: string, bg: string, fg = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 6;
  g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg;
  g.font = 'bold 54px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 54;
  while (g.measureText(text).width > 470 && size > 20) {
    size -= 2;
    g.font = `bold ${size}px Arial, sans-serif`;
  }
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const white = new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.7 });
const stone = new THREE.MeshStandardMaterial({ color: '#d9d2c3', roughness: 0.9 });

/* ------------------------------ Cristo ------------------------------ */
const statueMat = new THREE.MeshStandardMaterial({ color: '#ebe6da', roughness: 0.75, emissive: '#ffe2b0', emissiveIntensity: 0 });

function makeStatueGeometry() {
  // túnica torneada com caimento, braços afinando até as mãos, panos sob os braços, pescoço e cabeça
  const robeProfile = [
    [0.01, 0], [3.0, 0], [2.95, 0.6], [2.6, 2.2], [2.25, 5], [1.95, 8], [1.85, 10.4], [2.05, 11.8], [1.7, 12.8], [0.7, 13.6], [0.5, 14.2], [0.01, 14.3],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const robe = new THREE.LatheGeometry(robeProfile, 16);
  const parts: THREE.BufferGeometry[] = [robe];
  for (const s of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.5, 0.95, 9.5, 10);
    arm.rotateZ((s * Math.PI) / 2);
    arm.translate(s * 6.2, 12.6, 0);
    parts.push(arm);
    const hand = new THREE.SphereGeometry(0.55, 10, 8);
    hand.scale(1, 1.2, 0.6);
    hand.translate(s * 11.2, 12.5, 0);
    parts.push(hand);
    const drape = new THREE.Shape();
    drape.moveTo(0, 0);
    drape.lineTo(7.2, 0);
    drape.quadraticCurveTo(2.5, -1.2, 0, -5.5);
    drape.closePath();
    const dg = new THREE.ExtrudeGeometry(drape, { depth: 0.5, bevelEnabled: false, curveSegments: 6 });
    if (s < 0) dg.scale(-1, 1, 1);
    dg.translate(s * 1.2, 12.3, -0.25);
    parts.push(dg.toNonIndexed());
  }
  const head = new THREE.SphereGeometry(1.05, 14, 12);
  head.scale(0.9, 1.15, 1);
  head.translate(0, 15.3, 0.15);
  parts.push(head);
  const nonIdx = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIdx) {
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  }
  const merged = mergeGeometries(nonIdx)!;
  merged.computeVertexNormals();
  return merged;
}

function Cristo() {
  const p = poiById('cristo');
  const y = terrainHeight(p.x, p.z) - 1;
  const statue = useMemo(makeStatueGeometry, []);
  useFrame(() => (statueMat.emissiveIntensity = nightUniform.value * 0.55));
  return (
    <group position={[p.x, y, p.z]} rotation={[0, Math.PI, 0]}>
      {/* pedestal em degraus */}
      <mesh position={[0, 0.6, 0]} material={stone} castShadow receiveShadow>
        <boxGeometry args={[8, 1.2, 8]} />
      </mesh>
      <mesh position={[0, 4.4, 0]} material={stone} castShadow>
        <boxGeometry args={[5.6, 6.4, 5.6]} />
      </mesh>
      <mesh position={[0, 7.85, 0]} material={stone} castShadow>
        <boxGeometry args={[6.4, 0.7, 6.4]} />
      </mesh>
      <mesh geometry={statue} position={[0, 8.2, 0]} material={statueMat} castShadow />
      {/* mirante com guarda-corpo */}
      <mesh position={[0, 0.3, 14]} material={stone} receiveShadow>
        <boxGeometry args={[30, 0.6, 14]} />
      </mesh>
      <mesh position={[0, 1.2, 21]} material={white}>
        <boxGeometry args={[30, 0.2, 0.3]} />
      </mesh>
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} position={[-15 + i * 3, 0.9, 21]} material={white}>
          <boxGeometry args={[0.25, 0.9, 0.25]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[3, 4, 3]} position={[0, 4, 0]} />
        <CuboidCollider args={[15, 0.3, 7]} position={[0, 0.3, 14]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Bondinho ------------------------------ */
function Gondola({ color }: { color: string }) {
  return (
    <group>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[3.4, 2.3, 2.5]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[3.46, 1.0, 2.56]} />
        <meshStandardMaterial color="#1c3d5a" metalness={0.5} roughness={0.15} />
      </mesh>
      <mesh position={[0, -1.2, 0]}>
        <boxGeometry args={[3.0, 0.2, 2.2]} />
        <meshStandardMaterial color="#333" />
      </mesh>
      <mesh position={[0, 1.27, 0]}>
        <boxGeometry args={[3.7, 0.25, 2.8]} />
        <meshStandardMaterial color="#f1f3f5" />
      </mesh>
      <mesh position={[0, 2.1, 0]}>
        <boxGeometry args={[0.18, 1.5, 0.18]} />
        <meshStandardMaterial color="#444" />
      </mesh>
      <mesh position={[0, 2.9, 0]}>
        <boxGeometry args={[1.6, 0.35, 0.5]} />
        <meshStandardMaterial color="#444" />
      </mesh>
    </group>
  );
}

function CableCar() {
  const a = poiById('cablecar');
  const b = poiById('sugarloaf');
  const ya = 14, yb = terrainHeight(b.x, b.z) + 4;
  const g1 = useRef<THREE.Group>(null!);
  const g2 = useRef<THREE.Group>(null!);
  const points = useMemo(() => [new THREE.Vector3(a.x, ya, a.z), new THREE.Vector3(b.x, yb, b.z)], [a, b, yb]);
  const dir = useMemo(() => points[1].clone().sub(points[0]).setY(0).normalize(), [points]);
  const side = useMemo(() => new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(1.6), [dir]);
  const cables = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([
      points[0].clone().add(side), points[1].clone().add(side), points[0].clone().sub(side), points[1].clone().sub(side),
    ]);
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2b2b2b' }));
  }, [points, side]);
  const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const k = (Math.sin(clock.elapsedTime * 0.12) + 1) / 2;
    g1.current.position.lerpVectors(points[0], points[1], k).add(side).add(tmp.set(0, -3.1, 0));
    g2.current.position.lerpVectors(points[0], points[1], 1 - k).sub(side).add(tmp.set(0, -3.1, 0));
  });
  return (
    <group>
      <primitive object={cables} />
      {/* estação: base, plataforma e cobertura */}
      <group position={[a.x, 0, a.z]} rotation={[0, yaw, 0]}>
        <mesh position={[0, ya / 2 - 1, 0]} material={stone} castShadow>
          <boxGeometry args={[8, ya - 2, 8]} />
        </mesh>
        <mesh position={[0, ya - 0.6, 0]}>
          <boxGeometry args={[11, 0.6, 9]} />
          <meshStandardMaterial color="#ced4da" />
        </mesh>
        {[[-5, -4], [5, -4], [-5, 4], [5, 4]].map(([x, z], i) => (
          <mesh key={i} position={[x, ya + 1.6, z]}>
            <boxGeometry args={[0.4, 4, 0.4]} />
            <meshStandardMaterial color="#495057" />
          </mesh>
        ))}
        <mesh position={[0, ya + 3.8, 0]}>
          <boxGeometry args={[12, 0.5, 10]} />
          <meshStandardMaterial color="#ff6b35" />
        </mesh>
      </group>
      <group ref={g1} rotation={[0, yaw, 0]}>
        <Gondola color="#ff6b35" />
      </group>
      <group ref={g2} rotation={[0, yaw, 0]}>
        <Gondola color="#ffbe0b" />
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[4, ya / 2, 4]} position={[a.x, ya / 2, a.z]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Maracanã ------------------------------ */
function makePitchTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 332;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 ? '#2f9e44' : '#37b24d';
    g.fillRect((i * 512) / 12, 0, 512 / 12 + 1, 332);
  }
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 3;
  g.strokeRect(14, 14, 484, 304);
  g.beginPath();
  g.moveTo(256, 14);
  g.lineTo(256, 318);
  g.stroke();
  g.beginPath();
  g.arc(256, 166, 44, 0, Math.PI * 2);
  g.stroke();
  g.strokeRect(14, 96, 60, 140);
  g.strokeRect(438, 96, 60, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function Stadium() {
  const { x, z, r } = STADIUM;
  const bowl = useMemo(() => {
    // perfil com pontos duplicados para separar as cores: fachada, borda, arquibancada, fosso
    const pts = [[r, 0], [r, 16], [r - 4, 18], [r - 4, 18], [r - 22, 3], [r - 22, 3], [r - 22, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    const seg = 64;
    const g = new THREE.LatheGeometry(pts, seg, 0.25, Math.PI * 2 - 0.5).toNonIndexed();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const seats = ['#1971c2', '#f2c14e', '#e03131', '#2b8a3e'].map((c) => new THREE.Color(c));
    const facade = new THREE.Color('#e9ecef'), dark = new THREE.Color('#868e96');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      // usa o centro do triângulo para decidir a cor
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const rad = Math.hypot(cx, cz);
      const ang = Math.atan2(cx, cz);
      if (rad > r - 0.5) c.copy(facade);
      else if (rad > r - 4.2 && cy > 16.5) c.copy(facade);
      else if (cy > 2.9 && rad > r - 22 + 0.2) {
        const sector = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 12) % 4;
        c.copy(seats[sector]).multiplyScalar(0.8 + 0.2 * (Math.floor(cy / 1.2) % 2));
      } else c.copy(dark);
      for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [r]);
  const roof = useMemo(() => new THREE.RingGeometry(r - 14, r + 1, 64, 1, 0.25, Math.PI * 2 - 0.5), [r]);
  const pitch = useMemo(makePitchTexture, []);
  const lights = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6d8', emissiveIntensity: 0.4 }), []);
  useFrame(() => (lights.emissiveIntensity = 0.3 + nightUniform.value * 3));
  const colliders = useMemo(() => {
    const out: { x: number; z: number; ry: number }[] = [];
    for (let i = 0; i < 40; i++) {
      const a = 0.25 + (i / 40) * (Math.PI * 2 - 0.5) + 0.04;
      out.push({ x: x + Math.sin(a) * (r - 2), z: z + Math.cos(a) * (r - 2), ry: a });
    }
    return out;
  }, [x, z, r]);
  // pilares da fachada
  const columns = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 17, 1.4), new THREE.MeshStandardMaterial({ color: '#f8f9fa', roughness: 0.6 }), 36);
    const o = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      const a = 0.3 + (i / 35) * (Math.PI * 2 - 0.6);
      o.position.set(x + Math.sin(a) * (r + 0.8), 8.5, z + Math.cos(a) * (r + 0.8));
      o.rotation.set(0, a, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.castShadow = true;
    return m;
  }, [x, z, r]);
  return (
    <group>
      <mesh geometry={bowl} position={[x, 0, z]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.75} />
      </mesh>
      <primitive object={columns} />
      <mesh geometry={roof} position={[x, 18.2, z]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <meshStandardMaterial color="#f5f7fa" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[x, 0.08, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[68, 44]} />
        <meshStandardMaterial map={pitch} roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[x + s * 32, 0, z]}>
          {[-3.6, 3.6].map((dz) => (
            <mesh key={dz} position={[0, 1.2, dz]}>
              <boxGeometry args={[0.2, 2.4, 0.2]} />
              <meshStandardMaterial color="#fff" />
            </mesh>
          ))}
          <mesh position={[0, 2.4, 0]}>
            <boxGeometry args={[0.2, 0.2, 7.4]} />
            <meshStandardMaterial color="#fff" />
          </mesh>
          <mesh position={[s * 1, 1.2, 0]}>
            <boxGeometry args={[2, 2.4, 7.2]} />
            <meshStandardMaterial color="#fff" transparent opacity={0.25} />
          </mesh>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => {
        const a = i * 1.57 + 0.78;
        const px = x + Math.sin(a) * (r + 4), pz = z + Math.cos(a) * (r + 4);
        return (
          <group key={i} position={[px, 0, pz]} rotation={[0, a, 0]}>
            <mesh position={[0, 14, 0]}>
              <cylinderGeometry args={[0.35, 0.6, 28, 8]} />
              <meshStandardMaterial color="#adb5bd" />
            </mesh>
            <mesh position={[0, 28, -0.4]} rotation={[-0.4, 0, 0]} material={lights}>
              <boxGeometry args={[6, 3.2, 0.6]} />
            </mesh>
          </group>
        );
      })}
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c, i) => (
          <CuboidCollider key={i} args={[5.2, 9, 1]} position={[c.x, 9, c.z]} rotation={[0, c.ry, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Arcos da Lapa ------------------------------ */
function makeArcsGeometry(arches: number, span: number, h2: number) {
  const pillar = 2.4;
  const xL = -span / 2 - pillar / 2, xR = (arches - 1) * span + span / 2 + pillar / 2;
  const lowR = (span - pillar) / 2, lowY = 6.2;
  const upR = 2.6, upY = 13.6;
  const s = new THREE.Shape();
  s.moveTo(xL, 0);
  for (let i = 0; i < arches; i++) {
    const cx = i * span;
    s.lineTo(cx - lowR, 0);
    s.lineTo(cx - lowR, lowY);
    s.absarc(cx, lowY, lowR, Math.PI, 0, true);
    s.lineTo(cx + lowR, 0);
  }
  s.lineTo(xR, 0);
  s.lineTo(xR, h2);
  s.lineTo(xL, h2);
  s.closePath();
  for (let i = 0; i < arches; i++) {
    const cx = i * span;
    const hole = new THREE.Path();
    hole.moveTo(cx - upR, upY - 1.6);
    hole.lineTo(cx + upR, upY - 1.6);
    hole.lineTo(cx + upR, upY);
    hole.absarc(cx, upY, upR, 0, Math.PI, false);
    hole.closePath();
    s.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -1.5);
  return g;
}

function Arcs() {
  const p = poiById('arcs');
  const arches = 9, span = 13, h2 = 18;
  const geo = useMemo(() => makeArcsGeometry(arches, span, h2), []);
  const tram = useRef<THREE.Group>(null!);
  const len = (arches - 1) * span;
  useFrame(({ clock }) => {
    tram.current.position.x = ((Math.sin(clock.elapsedTime * 0.08) + 1) / 2) * (len - 8) + 4;
  });
  return (
    <group position={[p.x - len / 2, 0, p.z - 12]}>
      <mesh geometry={geo} material={white} castShadow receiveShadow />
      {/* cornija e trilho */}
      <mesh position={[len / 2, h2 + 0.4, 0]} material={stone} castShadow>
        <boxGeometry args={[arches * span + 3.4, 0.8, 3.8]} />
      </mesh>
      {[-0.6, 0.6].map((dz) => (
        <mesh key={dz} position={[len / 2, h2 + 0.88, dz]}>
          <boxGeometry args={[arches * span + 3, 0.12, 0.12]} />
          <meshStandardMaterial color="#555" metalness={0.6} />
        </mesh>
      ))}
      {/* bondinho amarelo que passa por cima dos arcos */}
      <group ref={tram} position={[len / 2, h2 + 2.4, 0]}>
        <mesh castShadow>
          <boxGeometry args={[7, 2.4, 2.4]} />
          <meshStandardMaterial color="#f4c430" />
        </mesh>
        <mesh position={[0, 0.4, 0]}>
          <boxGeometry args={[6.4, 0.9, 2.45]} />
          <meshStandardMaterial color="#5c3d1e" />
        </mesh>
        <mesh position={[0, 1.35, 0]}>
          <boxGeometry args={[7.4, 0.3, 2.7]} />
          <meshStandardMaterial color="#c92a2a" />
        </mesh>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[0.1, 1.6, 0.1]} />
          <meshStandardMaterial color="#333" />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false}>
        {Array.from({ length: arches + 1 }, (_, i) => (
          <CuboidCollider key={i} args={[1.2, h2 / 2, 1.5]} position={[i * span - span / 2, h2 / 2, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Escadaria colorida ------------------------------ */
function Stairs() {
  const p = poiById('stairs');
  const colors = ['#e63946', '#f4a261', '#2a9d8f', '#264653', '#e9c46a', '#3a86ff', '#8338ec', '#06d6a0'];
  const steps = 22;
  return (
    <group position={[p.x, 0, p.z - 20]}>
      {Array.from({ length: steps }, (_, i) => (
        <mesh key={i} position={[0, (i + 1) * 0.18, -i * 0.5]} castShadow receiveShadow>
          <boxGeometry args={[8, (i + 1) * 0.36, 0.5]} />
          <meshStandardMaterial color={colors[i % colors.length]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        {Array.from({ length: steps }, (_, i) => (
          <CuboidCollider key={i} args={[4, ((i + 1) * 0.36) / 2, 0.25]} position={[0, ((i + 1) * 0.36) / 2, -i * 0.5]} />
        ))}
        <CuboidCollider args={[0.3, 4, 6]} position={[-4.2, 2, -5]} />
        <CuboidCollider args={[0.3, 4, 6]} position={[4.2, 2, -5]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Forte, coreto, quiosques, kart ------------------------------ */
function Fort() {
  const p = poiById('fort');
  return (
    <group position={[p.x + 25, 0, p.z]}>
      <mesh position={[0, 3, 0]} material={stone} castShadow>
        <boxGeometry args={[30, 6, 22]} />
      </mesh>
      {[-12, 0, 12].map((x) => (
        <mesh key={x} position={[x, 7, 11]} material={stone}>
          <boxGeometry args={[3, 2, 1]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[15, 3, 11]} position={[0, 3, 0]} />
      </RigidBody>
    </group>
  );
}

function Bandstand() {
  const p = poiById('square');
  return (
    <group position={[p.x, 0, p.z - 14]}>
      <mesh position={[0, 0.4, 0]} material={white}>
        <cylinderGeometry args={[6, 6, 0.8, 8]} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[Math.sin((i / 8) * Math.PI * 2) * 5.4, 2.6, Math.cos((i / 8) * Math.PI * 2) * 5.4]} material={white}>
          <cylinderGeometry args={[0.18, 0.18, 4]} />
        </mesh>
      ))}
      <mesh position={[0, 5.6, 0]}>
        <coneGeometry args={[7, 2.4, 8]} />
        <meshStandardMaterial color="#2a9d8f" />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[5, 0.4, 5]} position={[0, 0.4, 0]} />
      </RigidBody>
    </group>
  );
}

const KIOSK_NAMES = ['Coco Gelado', 'Açaí da Praia', 'Mate Gelado', 'Milho & Cia', 'Picolé Feliz', 'Suco Tropical', 'Pastel do Mar'];
const KIOSK_COLORS = ['#ff6b6b', '#4ecdc4', '#ffb703', '#1a535c', '#8338ec', '#06d6a0', '#e76f51'];

function Kiosk({ name, color }: { name: string; color: string }) {
  const sign = useMemo(() => makeSignTexture(name, color), [name, color]);
  return (
    <group>
      {/* balcão */}
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.2, 1.2, 3.2]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.25, 1.85]}>
        <boxGeometry args={[4.4, 0.1, 0.7]} />
        <meshStandardMaterial color="#f1f3f5" />
      </mesh>
      {/* vidro */}
      <mesh position={[0, 2.1, 0]}>
        <boxGeometry args={[4.0, 1.8, 3.0]} />
        <meshStandardMaterial color="#a5d8ff" transparent opacity={0.35} roughness={0.05} metalness={0.3} />
      </mesh>
      {/* telhado com beiral */}
      <mesh position={[0, 3.15, 0.3]} castShadow>
        <boxGeometry args={[5.4, 0.3, 4.4]} />
        <meshStandardMaterial color="#f8f9fa" />
      </mesh>
      <mesh position={[0, 3.6, 0]}>
        <boxGeometry args={[4.2, 0.6, 3.2]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {/* placa com o nome */}
      <mesh position={[0, 3.6, 1.62]}>
        <planeGeometry args={[4.0, 1.0]} />
        <meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {/* mesinhas com guarda-sol */}
      {[[-3.4, 3.2, '#ff006e'], [3.4, 3.2, '#3a86ff'], [0, 5.4, '#ffbe0b']].map(([dx, dz, c], j) => (
        <group key={j} position={[dx as number, 0, dz as number]}>
          <mesh position={[0, 2.4, 0]} castShadow>
            <coneGeometry args={[1.7, 0.6, 12]} />
            <meshStandardMaterial color={c as string} />
          </mesh>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 2.4]} />
            <meshStandardMaterial color="#ddd" />
          </mesh>
          <mesh position={[0, 0.75, 0]}>
            <cylinderGeometry args={[0.55, 0.55, 0.06, 14]} />
            <meshStandardMaterial color="#f8f9fa" />
          </mesh>
          {[-0.9, 0.9].map((cx) => (
            <mesh key={cx} position={[cx, 0.4, 0]}>
              <boxGeometry args={[0.45, 0.08, 0.45]} />
              <meshStandardMaterial color="#e9ecef" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Kiosks() {
  const xs = [-400, -250, -100, 40, 180, 300, 420];
  return (
    <group>
      {xs.map((x, i) => (
        <group key={x} position={[x, 0, 366]}>
          <Kiosk name={KIOSK_NAMES[i % KIOSK_NAMES.length]} color={KIOSK_COLORS[i % KIOSK_COLORS.length]} />
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        {xs.map((x) => (
          <CuboidCollider key={x} args={[2, 1.3, 1.5]} position={[x, 1.3, 366]} />
        ))}
      </RigidBody>
      {/* rede de futevôlei */}
      <group position={[230, 0, 415]}>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[9, 1, 0.05]} />
          <meshStandardMaterial color="#fff" transparent opacity={0.7} />
        </mesh>
        {[-4.5, 4.5].map((x) => (
          <mesh key={x} position={[x, 1.4, 0]}>
            <cylinderGeometry args={[0.07, 0.07, 2.8]} />
            <meshStandardMaterial color="#333" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function KartTrack() {
  const pts = [[-500, -450], [-300, -450], [-300, -560], [-540, -560]];
  const asphalt = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2d31' }), []);
  return (
    <group>
      {pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return (
          <mesh key={i} position={[(a[0] + b[0]) / 2, 0.06, (a[1] + b[1]) / 2]} rotation={[-Math.PI / 2, 0, -Math.atan2(b[1] - a[1], b[0] - a[0])]} material={asphalt} receiveShadow>
            <planeGeometry args={[len + 14, 14]} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------ Estabelecimentos ------------------------------ */
const POI_STYLE: Partial<Record<Poi['kind'], { color: string; w: number; d: number; h: number; sign: string }>> = {
  home: { color: '#ffd6a5', w: 26, d: 18, h: 34, sign: '#e76f51' },
  mall: { color: '#bde0fe', w: 44, d: 28, h: 16, sign: '#3a86ff' },
  arcade: { color: '#3c096c', w: 20, d: 16, h: 9, sign: '#ff006e' },
  clothing: { color: '#ffc8dd', w: 16, d: 14, h: 8, sign: '#d63384' },
  restaurant: { color: '#ffe5b4', w: 16, d: 14, h: 7, sign: '#e85d04' },
  dealer: { color: '#e9ecef', w: 26, d: 18, h: 8, sign: '#d62828' },
  garage: { color: '#adb5bd', w: 20, d: 16, h: 7, sign: '#495057' },
  museum: { color: '#f1e3c6', w: 30, d: 20, h: 14, sign: '#7f5539' },
  shop: { color: '#e9edc9', w: 18, d: 14, h: 10, sign: '#606c38' },
};

function PoiBuilding({ poi }: { poi: Poi }) {
  const style = POI_STYLE[poi.kind];
  const sign = useMemo(() => (style ? makeSignTexture(poi.name, style.sign) : null), [poi.name, style]);
  const doorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe8a3', emissive: '#ffb703', emissiveIntensity: 0.6 }), []);
  if (!style || !poi.enterable) return null;
  const { w, d, h, color } = style;
  // a porta fica no ponto do POI; o prédio fica atrás (ao norte)
  const cz = poi.z - d / 2 - 1.5;
  return (
    <group>
      <mesh position={[poi.x, h / 2, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      {/* vitrine */}
      <mesh position={[poi.x, 2.2, cz + d / 2 + 0.02]}>
        <planeGeometry args={[w * 0.8, 3]} />
        <meshStandardMaterial color="#9ad1d4" metalness={0.6} roughness={0.15} />
      </mesh>
      <mesh position={[poi.x, 1.4, cz + d / 2 + 0.05]} material={doorMat}>
        <planeGeometry args={[2.6, 2.8]} />
      </mesh>
      <mesh position={[poi.x, Math.min(h - 1.2, 5.5), cz + d / 2 + 0.1]}>
        <planeGeometry args={[Math.min(w * 0.9, 14), 3.2]} />
        <meshBasicMaterial map={sign!} toneMapped={false} />
      </mesh>
      {/* toldo */}
      <mesh position={[poi.x, 3.8, cz + d / 2 + 1.2]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[w * 0.7, 0.1, 2.6]} />
        <meshStandardMaterial color={style.sign} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[poi.x, h / 2, cz]} />
      </RigidBody>
    </group>
  );
}

function Boathouse() {
  const p = poiById('boathouse');
  return (
    <group position={[p.x, 0, p.z]}>
      <mesh position={[-6, 2.5, -8]} castShadow>
        <boxGeometry args={[12, 5, 8]} />
        <meshStandardMaterial color="#e9f5db" />
      </mesh>
      <mesh position={[-6, 5.6, -8]}>
        <coneGeometry args={[9, 2.4, 4]} />
        <meshStandardMaterial color="#2a9d8f" />
      </mesh>
      <mesh position={[-18, 0.3, -4]}>
        <boxGeometry args={[14, 0.3, 3]} />
        <meshStandardMaterial color="#8d6e4f" />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-24, 0.25, -10 + i * 4]} rotation={[0, 0.3, 0]}>
          <capsuleGeometry args={[0.5, 3, 4, 8]} />
          <meshStandardMaterial color={['#ff6b35', '#ffd60a', '#06d6a0'][i]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[6, 2.5, 4]} position={[-6, 2.5, -8]} />
      </RigidBody>
    </group>
  );
}

export function Landmarks() {
  return (
    <group>
      <Cristo />
      <CableCar />
      <Stadium />
      <Arcs />
      <Stairs />
      <Fort />
      <Bandstand />
      <Kiosks />
      <KartTrack />
      <Boathouse />
      {POIS.map((p) => (
        <PoiBuilding key={p.id} poi={p} />
      ))}
    </group>
  );
}
