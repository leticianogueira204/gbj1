/** Página só de desenvolvimento (character-preview.html): mostra os três protagonistas lado a lado. */
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { CHARACTERS } from '@gbj/shared';
import { Character } from '../game/player/Character';

const params = new URLSearchParams(location.search);
const anim = (params.get('anim') ?? 'idle') as 'idle';
const view = params.get('view') ?? 'front';
const angle = view === 'back' ? Math.PI : view === 'side' ? Math.PI / 2 : view === 'three' ? 0.5 : 0;

function Scene() {
  return (
    <>
      <color attach="background" args={['#2a1f4a']} />
      <hemisphereLight args={['#ffffff', '#5a4a7a', 0.9]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} castShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[4, 48]} />
        <meshStandardMaterial color="#6b5a8e" />
      </mesh>
      {CHARACTERS.map((c, i) => (
        <group key={c.id} position={[(i - 1) * 0.9, 0, 0]} rotation={[0, angle, 0]}>
          <Character appearance={c.baseAppearance} getAnim={() => anim} />
        </group>
      ))}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows camera={{ position: [0, 1.25, 3.2], fov: 40 }} onCreated={({ camera }) => camera.lookAt(0, 1.0, 0)}>
    <Scene />
  </Canvas>,
);
