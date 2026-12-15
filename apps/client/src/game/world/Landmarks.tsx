/**
 * Marcos estilizados e originais inspirados em cartões-postais do Rio,
 * além das fachadas dos estabelecimentos (com placas e portas acessíveis).
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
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
function Cristo() {
  const p = poiById('cristo');
  const y = terrainHeight(p.x, p.z) - 1;
  return (
    <group position={[p.x, y, p.z]} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 4, 0]} material={stone} castShadow>
        <boxGeometry args={[6, 8, 6]} />
      </mesh>
      {/* túnica */}
      <mesh position={[0, 15, 0]} material={white} castShadow>
        <cylinderGeometry args={[1.6, 2.8, 14, 10]} />
      </mesh>
      {/* braços abertos */}
      <mesh position={[0, 20.5, 0]} material={white} castShadow>
        <boxGeometry args={[22, 1.8, 1.6]} />
      </mesh>
      <mesh position={[0, 23, 0]} material={white} castShadow>
        <sphereGeometry args={[1.5, 12, 10]} />
      </mesh>
      {/* mirante */}
      <mesh position={[0, 0.3, 14]} material={stone} receiveShadow>
        <boxGeometry args={[30, 0.6, 14]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[3, 4, 3]} position={[0, 4, 0]} />
        <CuboidCollider args={[15, 0.3, 7]} position={[0, 0.3, 14]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Bondinho ------------------------------ */
function CableCar() {
  const a = poiById('cablecar');
  const b = poiById('sugarloaf');
  const ya = 14, yb = terrainHeight(b.x, b.z) + 4;
  const gondola = useRef<THREE.Group>(null!);
  const points = useMemo(() => [new THREE.Vector3(a.x, ya, a.z), new THREE.Vector3(b.x, yb, b.z)], [a, b, yb]);
  const cable = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  useFrame(({ clock }) => {
    const k = (Math.sin(clock.elapsedTime * 0.12) + 1) / 2;
    gondola.current.position.lerpVectors(points[0], points[1], k).add(new THREE.Vector3(0, -2.2, 0));
  });
  return (
    <group>
      <primitive object={new THREE.Line(cable, new THREE.LineBasicMaterial({ color: '#333' }))} />
      <mesh position={[a.x, ya / 2, a.z]} material={stone} castShadow>
        <boxGeometry args={[8, ya, 8]} />
      </mesh>
      <group ref={gondola}>
        <mesh>
          <boxGeometry args={[3, 2.4, 2.2]} />
          <meshStandardMaterial color="#ff6b35" />
        </mesh>
        <mesh position={[0, 1.6, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 1.2]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[4, ya / 2, 4]} position={[a.x, ya / 2, a.z]} />
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Maracanã ------------------------------ */
function Stadium() {
  const { x, z, r } = STADIUM;
  const ring = useMemo(() => {
    const pts = [new THREE.Vector2(r, 0), new THREE.Vector2(r, 16), new THREE.Vector2(r - 4, 18), new THREE.Vector2(r - 22, 3), new THREE.Vector2(r - 22, 0)];
    return new THREE.LatheGeometry(pts, 48, 0.25, Math.PI * 2 - 0.5);
  }, [r]);
  const roof = useMemo(() => new THREE.RingGeometry(r - 14, r + 1, 48, 1, 0.25, Math.PI * 2 - 0.5), [r]);
  const lights = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.4 }), []);
  useFrame(() => (lights.emissiveIntensity = 0.3 + nightUniform.value * 3));
  const colliders = useMemo(() => {
    const out: { x: number; z: number; ry: number }[] = [];
    for (let i = 0; i < 40; i++) {
      const a = 0.25 + (i / 40) * (Math.PI * 2 - 0.5) + 0.04;
      out.push({ x: x + Math.sin(a) * (r - 2), z: z + Math.cos(a) * (r - 2), ry: a });
    }
    return out;
  }, [x, z, r]);
  return (
    <group>
      <mesh geometry={ring} position={[x, 0, z]} castShadow receiveShadow>
        <meshStandardMaterial color="#e4e7ea" side={THREE.DoubleSide} roughness={0.7} />
      </mesh>
      <mesh geometry={roof} position={[x, 18.2, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color="#f5f7fa" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[x, 0.08, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[68, 44]} />
        <meshStandardMaterial color="#2f9e44" />
      </mesh>
      <mesh position={[x, 0.1, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 9, 32]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[x + s * 32, 0, z]}>
          <mesh position={[0, 1.2, 0]}>
            <boxGeometry args={[0.2, 2.4, 7.3]} />
            <meshStandardMaterial color="#fff" />
          </mesh>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[x + Math.sin(i * 1.57 + 0.78) * (r - 3), 26, z + Math.cos(i * 1.57 + 0.78) * (r - 3)]} material={lights}>
          <boxGeometry args={[5, 3, 0.6]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        {colliders.map((c, i) => (
          <CuboidCollider key={i} args={[5.2, 9, 1]} position={[c.x, 9, c.z]} rotation={[0, c.ry, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}

/* ------------------------------ Arcos da Lapa ------------------------------ */
function Arcs() {
  const p = poiById('arcs');
  const arches = 9, span = 13, h1 = 9, h2 = 18;
  const archGeo = useMemo(() => new THREE.TorusGeometry(span / 2 - 1.2, 1.2, 6, 16, Math.PI), [span]);
  return (
    <group position={[p.x - ((arches - 1) * span) / 2, 0, p.z - 12]}>
      {Array.from({ length: arches + 1 }, (_, i) => (
        <mesh key={`p${i}`} position={[i * span - span / 2, h2 / 2, 0]} material={white} castShadow>
          <boxGeometry args={[2.4, h2, 3]} />
        </mesh>
      ))}
      {Array.from({ length: arches }, (_, i) => (
        <group key={i} position={[i * span, 0, 0]}>
          <mesh geometry={archGeo} position={[0, h1, 0]} material={white} scale={[1, 0.9, 1.2]} />
          <mesh geometry={archGeo} position={[0, h2 - 2.5, 0]} material={white} scale={[1, 0.6, 1.2]} />
        </group>
      ))}
      <mesh position={[((arches - 1) * span) / 2, h2 + 0.5, 0]} material={white} castShadow>
        <boxGeometry args={[arches * span + 2.4, 1.6, 3.4]} />
      </mesh>
      {/* bondinho amarelo em cima dos arcos */}
      <mesh position={[((arches - 1) * span) / 2 + 10, h2 + 2.6, 0]}>
        <boxGeometry args={[7, 2.6, 2.4]} />
        <meshStandardMaterial color="#f4c430" />
      </mesh>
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

function Kiosks() {
  const xs = [-400, -250, -100, 40, 180, 300, 420];
  return (
    <group>
      {xs.map((x, i) => (
        <group key={x} position={[x, 0, 366]}>
          <mesh position={[0, 1.3, 0]} castShadow>
            <boxGeometry args={[4, 2.6, 3]} />
            <meshStandardMaterial color={['#ff6b6b', '#4ecdc4', '#ffe66d', '#1a535c'][i % 4]} />
          </mesh>
          <mesh position={[0, 3, 0]}>
            <coneGeometry args={[3.6, 1.4, 4]} />
            <meshStandardMaterial color="#f7fff7" />
          </mesh>
          {[[-3, 2], [3, 2], [0, 4]].map(([dx, dz], j) => (
            <group key={j} position={[dx, 0, dz]}>
              <mesh position={[0, 2.2, 0]}>
                <coneGeometry args={[1.6, 0.6, 12]} />
                <meshStandardMaterial color={['#ff006e', '#3a86ff', '#ffbe0b'][j]} />
              </mesh>
              <mesh position={[0, 1.1, 0]}>
                <cylinderGeometry args={[0.04, 0.04, 2.2]} />
                <meshStandardMaterial color="#ddd" />
              </mesh>
            </group>
          ))}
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
