/** Modelos 3D procedurais de carros e motos, com rodas animadas, faróis e dano visual. */
import { useMemo, useRef, memo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { vehicleById } from '@gbj/shared';
import { nightUniform } from '../world/materials';
import { carParts, wheelGeometry, headlightBeam } from './carGeometry';

const WHEEL_COLORS: Record<string, string> = { std: '#9aa0a6', sport: '#2b2d31', gold: '#d4a017', neon: '#00f5d4' };

export interface VehicleModelProps {
  model: string;
  color: string;
  wheels: string;
  damage: number;
  getSpeed: () => number;
  getSteer?: () => number;
}

function Wheel({ r, w, rim, refCb }: { r: number; w: number; rim: string; refCb: (g: THREE.Group | null) => void }) {
  const geo = useMemo(() => wheelGeometry(r, w), [r, w]);
  return (
    <group ref={refCb}>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial vertexColors color={rim} metalness={0.6} roughness={0.4} emissive={rim === '#00f5d4' ? rim : '#000'} emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}

export const VehicleModel = memo(function VehicleModel({ model, color, wheels, damage, getSpeed, getSteer }: VehicleModelProps) {
  const def = vehicleById(model);
  const cls = def?.cls ?? 'popular';
  const wheelRefs = useRef<(THREE.Group | null)[]>([]);
  const frontRefs = useRef<(THREE.Group | null)[]>([]);
  const smoke = useRef<THREE.Mesh>(null!);
  const lights = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#fff2b3', emissiveIntensity: 0.2 }), []);
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b00020', emissive: '#ff1a1a', emissiveIntensity: 0.3 }), []);
  // dano: escurece e "amassa" a pintura
  const paint = useMemo(() => {
    const c = new THREE.Color(color).lerp(new THREE.Color('#5a5047'), Math.min(0.6, damage / 160));
    return new THREE.MeshStandardMaterial({ color: c, metalness: 0.5, roughness: 0.25 + damage / 250 });
  }, [color, damage]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d2b3a', metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.85 }), []);
  const trimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2d31', metalness: 0.4, roughness: 0.5 }), []);
  const beamGeo = useMemo(() => new THREE.PlaneGeometry(3.2, 6), []);
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ map: headlightBeam(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), []);
  const beam = useRef<THREE.Mesh>(null);
  const rim = WHEEL_COLORS[wheels] ?? WHEEL_COLORS.std;
  const spin = useRef(0);

  useFrame((_, dt) => {
    const s = getSpeed();
    spin.current += (s * dt) / 0.35;
    wheelRefs.current.forEach((w) => w && (w.rotation.x = spin.current));
    const steer = getSteer?.() ?? 0;
    frontRefs.current.forEach((f) => f && (f.rotation.y = steer * 0.45));
    lights.emissiveIntensity = 0.2 + nightUniform.value * 3;
    tail.emissiveIntensity = 0.3 + nightUniform.value * 1.5;
    beamMat.opacity = Math.max(0, nightUniform.value - 0.2) * 0.7;
    if (beam.current) beam.current.visible = beamMat.opacity > 0.01;
    if (smoke.current) {
      smoke.current.visible = damage >= 60;
      smoke.current.position.y = 1.2 + ((performance.now() / 600) % 1) * 0.8;
      (smoke.current.material as THREE.MeshBasicMaterial).opacity = 0.5 - ((performance.now() / 600) % 1) * 0.5;
    }
  });

  if (cls === 'moto') {
    return (
      <group>
        {/* quadro */}
        <mesh position={[0, 0.55, 0.05]} rotation={[0.25, 0, 0]}>
          <boxGeometry args={[0.12, 0.12, 1.1]} />
          <meshStandardMaterial color="#2b2d31" metalness={0.6} />
        </mesh>
        {/* tanque arredondado */}
        <mesh material={paint} position={[0, 0.88, 0.25]} scale={[0.36, 0.26, 0.6]} castShadow>
          <sphereGeometry args={[1, 14, 10]} />
        </mesh>
        {/* carenagem frontal */}
        <mesh material={paint} position={[0, 0.95, 0.68]} rotation={[-0.5, 0, 0]} castShadow>
          <boxGeometry args={[0.42, 0.42, 0.12]} />
        </mesh>
        <mesh material={glass} position={[0, 1.2, 0.66]} rotation={[-0.6, 0, 0]}>
          <boxGeometry args={[0.34, 0.22, 0.03]} />
        </mesh>
        {/* banco */}
        <mesh position={[0, 0.92, -0.3]} castShadow>
          <boxGeometry args={[0.3, 0.1, 0.62]} />
          <meshStandardMaterial color="#111" roughness={0.9} />
        </mesh>
        <mesh material={paint} position={[0, 0.82, -0.62]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.28, 0.12, 0.4]} />
        </mesh>
        {/* garfo, guidão, escapamento */}
        {[-0.09, 0.09].map((x) => (
          <mesh key={x} position={[x, 0.68, 0.7]} rotation={[-0.35, 0, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.8]} />
            <meshStandardMaterial color="#bbb" metalness={0.9} roughness={0.2} />
          </mesh>
        ))}
        <mesh position={[0, 1.12, 0.55]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.025, 0.025, 0.72]} />
          <meshStandardMaterial color="#222" />
        </mesh>
        <mesh position={[0.16, 0.42, -0.45]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.06, 0.6, 10]} />
          <meshStandardMaterial color="#c0c0c0" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh material={lights} position={[0, 1.0, 0.76]}>
          <sphereGeometry args={[0.09, 10, 8]} />
        </mesh>
        <mesh material={tail} position={[0, 0.86, -0.84]}>
          <boxGeometry args={[0.16, 0.06, 0.04]} />
        </mesh>
        {[0.75, -0.65].map((z, i) => (
          <group key={z} position={[0, 0.35, z]} ref={(g) => { if (i === 0) frontRefs.current[0] = g; }}>
            <Wheel r={0.35} w={0.14} rim={rim} refCb={(g) => (wheelRefs.current[i] = g)} />
          </group>
        ))}
        <mesh ref={smoke} position={[0, 1.2, -0.6]}>
          <sphereGeometry args={[0.3, 8, 6]} />
          <meshBasicMaterial color="#555" transparent opacity={0.4} />
        </mesh>
      </group>
    );
  }

  const parts = carParts(cls === 'sport' ? 'sport' : 'sedan');
  const { L } = parts;
  return (
    <group>
      <mesh geometry={parts.body} material={paint} castShadow receiveShadow />
      <mesh geometry={parts.glass} material={glass} />
      <mesh geometry={parts.trim} material={trimMat} />
      <mesh geometry={parts.head} material={lights} />
      <mesh geometry={parts.tail} material={tail} />
      {/* facho dos faróis no chão à noite */}
      <mesh ref={beam} position={[0, 0.06, L / 2 + 3.2]} rotation={[-Math.PI / 2, 0, 0]} geometry={beamGeo} material={beamMat} />
      {parts.wheels.map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]} ref={(g) => { if (i < 2) frontRefs.current[i] = g; }}>
          <Wheel r={parts.wheelR} w={0.26} rim={rim} refCb={(g) => (wheelRefs.current[i] = g)} />
        </group>
      ))}
      <mesh ref={smoke} position={[0, 1.2, L / 2 - 0.4]}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshBasicMaterial color="#555" transparent opacity={0.4} />
      </mesh>
    </group>
  );
});
