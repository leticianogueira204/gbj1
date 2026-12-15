/** Modelos 3D procedurais de carros e motos, com rodas animadas, faróis e dano visual. */
import { useMemo, useRef, memo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { vehicleById } from '@gbj/shared';
import { nightUniform } from '../world/materials';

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
  return (
    <group ref={refCb}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[r, r, w, 16]} />
        <meshStandardMaterial color="#1b1b1b" roughness={0.9} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.6, r * 0.6, w + 0.02, 8]} />
        <meshStandardMaterial color={rim} metalness={0.8} roughness={0.3} emissive={rim === '#00f5d4' ? rim : '#000'} emissiveIntensity={0.5} />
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
    if (smoke.current) {
      smoke.current.visible = damage >= 60;
      smoke.current.position.y = 1.2 + ((performance.now() / 600) % 1) * 0.8;
      (smoke.current.material as THREE.MeshBasicMaterial).opacity = 0.5 - ((performance.now() / 600) % 1) * 0.5;
    }
  });

  if (cls === 'moto') {
    return (
      <group>
        <mesh material={paint} position={[0, 0.75, 0.1]} castShadow>
          <boxGeometry args={[0.35, 0.4, 1.2]} />
        </mesh>
        <mesh position={[0, 0.98, -0.25]} castShadow>
          <boxGeometry args={[0.3, 0.12, 0.7]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        <mesh position={[0, 1.15, 0.65]}>
          <boxGeometry args={[0.7, 0.05, 0.05]} />
          <meshStandardMaterial color="#888" metalness={0.8} />
        </mesh>
        <mesh material={lights} position={[0, 0.95, 0.78]}>
          <sphereGeometry args={[0.1, 8, 6]} />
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

  const sport = cls === 'sport';
  const L = sport ? 4.4 : 3.9, W = 1.85, H = sport ? 0.55 : 0.7;
  const cabinH = sport ? 0.45 : 0.65;
  return (
    <group>
      <mesh material={paint} position={[0, 0.35 + H / 2, 0]} castShadow>
        <boxGeometry args={[W, H, L]} />
      </mesh>
      <mesh material={paint} position={[0, 0.35 + H + cabinH / 2, sport ? -0.3 : -0.2]} castShadow>
        <boxGeometry args={[W * 0.86, cabinH, L * (sport ? 0.42 : 0.52)]} />
      </mesh>
      <mesh material={glass} position={[0, 0.35 + H + cabinH / 2, sport ? -0.3 : -0.2]}>
        <boxGeometry args={[W * 0.88, cabinH * 0.75, L * (sport ? 0.4 : 0.5)]} />
      </mesh>
      {sport && (
        <mesh material={paint} position={[0, 0.35 + H + 0.25, -L / 2 + 0.2]}>
          <boxGeometry args={[W, 0.06, 0.4]} />
        </mesh>
      )}
      {[-0.6, 0.6].map((x) => (
        <group key={x}>
          <mesh material={lights} position={[x, 0.35 + H * 0.6, L / 2 + 0.01]}>
            <boxGeometry args={[0.4, 0.15, 0.04]} />
          </mesh>
          <mesh material={tail} position={[x, 0.35 + H * 0.6, -L / 2 - 0.01]}>
            <boxGeometry args={[0.4, 0.14, 0.04]} />
          </mesh>
        </group>
      ))}
      {[
        [-W / 2, L / 2 - 0.75, true],
        [W / 2, L / 2 - 0.75, true],
        [-W / 2, -L / 2 + 0.75, false],
        [W / 2, -L / 2 + 0.75, false],
      ].map(([x, z, front], i) => (
        <group key={i} position={[x as number, 0.36, z as number]} ref={(g) => { if (front) frontRefs.current[i] = g; }}>
          <Wheel r={0.36} w={0.26} rim={rim} refCb={(g) => (wheelRefs.current[i] = g)} />
        </group>
      ))}
      <mesh ref={smoke} position={[0, 1.2, L / 2 - 0.4]}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshBasicMaterial color="#555" transparent opacity={0.4} />
      </mesh>
    </group>
  );
});
