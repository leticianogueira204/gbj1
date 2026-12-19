/**
 * Vitrine 3D da escolha de personagem: o boneco escolhido gira num palco iluminado
 * e faz uma pose (comemora e acena) sempre que é selecionado.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { characterById, type CharacterId } from '@gbj/shared';
import { Character } from '../game/player/Character';
import { shirtLabelFor } from '../game/player/labels';
import { lookOf } from '../game/player/Character';

type Pose = 'idle' | 'celebrate' | 'wave';

function Stage({ id }: { id: CharacterId }) {
  const spin = useRef<THREE.Group>(null!);
  const ring = useRef<THREE.Mesh>(null!);
  const pose = useRef<{ anim: Pose; until: number; next: Pose | null }>({ anim: 'idle', until: 0, next: null });
  const c = characterById(id);
  const color = lookOf(c.baseAppearance.shirt)?.color2 ?? lookOf(c.baseAppearance.shirt)?.color ?? '#ff7a1a';
  useEffect(() => {
    // pose ao ser escolhido: comemora, depois acena, e volta a ficar parado
    pose.current = { anim: 'celebrate', until: performance.now() + 1700, next: 'wave' };
  }, [id]);
  useFrame((_, dt) => {
    const p = pose.current;
    const now = performance.now();
    if (p.anim !== 'idle' && now > p.until) {
      if (p.next) pose.current = { anim: p.next, until: now + 1500, next: null };
      else pose.current = { anim: 'idle', until: 0, next: null };
    }
    // durante a pose, vira de frente; depois gira devagar
    const posing = pose.current.anim !== 'idle';
    const y = spin.current.rotation.y;
    if (posing) {
      const target = Math.round(y / (Math.PI * 2)) * Math.PI * 2;
      spin.current.rotation.y += (target - y) * Math.min(1, dt * 6);
    } else spin.current.rotation.y += dt * 0.7;
    ring.current.rotation.z += dt * 0.6;
  });
  return (
    <>
      <hemisphereLight args={['#fff4e6', '#4a2a6a', 1.1]} />
      <directionalLight position={[2.5, 4, 3]} intensity={2.4} />
      <directionalLight position={[-3, 2, -2]} intensity={1.2} color="#7ad7ff" />
      <group position={[0, -0.02, 0]}>
        <mesh position={[0, -0.06, 0]}>
          <cylinderGeometry args={[0.95, 1.05, 0.12, 48]} />
          <meshStandardMaterial color="#2b1a4f" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh ref={ring} position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.8, 0.9, 48, 1, 0, Math.PI * 1.6]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>
      <group ref={spin}>
        <Character key={id} appearance={c.baseAppearance} label={shirtLabelFor(id)} getAnim={() => pose.current.anim} />
      </group>
    </>
  );
}

export default function CharacterShowcase({ id }: { id: CharacterId }) {
  return (
    <Canvas
      className="showcase-canvas"
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 1.35, 4.3], fov: 32 }}
      onCreated={({ camera }) => camera.lookAt(0, 0.98, 0)}
    >
      <Stage id={id} />
    </Canvas>
  );
}
