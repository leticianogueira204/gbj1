/** Página só de desenvolvimento (character-preview.html): mostra os três protagonistas lado a lado. */
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { CHARACTERS, type Appearance } from '@gbj/shared';
import { Character } from '../game/player/Character';
import { shirtLabelFor } from '../game/player/labels';
import { STORY_LOOKS } from '../game/npc/npcLooks';
import { Pedestrians } from '../game/npc/Npcs';
import { VehicleModel } from '../game/vehicles/VehicleModel';
import { nightUniform } from '../game/world/materials';

const params = new URLSearchParams(location.search);
const anim = (params.get('anim') ?? 'idle') as 'idle';
const view = params.get('view') ?? 'front';
const zoom = params.get('zoom') === 'head';
const outfit = params.get('outfit') === '1';
const npcs = params.get('npcs') === '1';
const peds = params.get('peds') === '1';
const cars = params.get('cars') === '1';
const night = params.get('night') === '1';
const angle = view === 'back' ? Math.PI : view === 'side' ? Math.PI / 2 : view === 'three' ? 0.5 : 0;

// conjunto de itens da loja para conferir no modelo
const OUTFITS: Partial<Appearance>[] = [
  { hat: 'cap-black', glasses: 'glasses-sun', backpack: 'backpack-explorer', shoes: 'sneaker-gold', accessory: 'watch-sport', pants: 'pants-cargo' },
  { hat: 'hat-bucket', glasses: 'glasses-round', backpack: 'backpack-blue', shoes: 'sneaker-neon', accessory: 'necklace-shell', pants: 'shorts-beach', shirt: 'shirt-detective' },
  { hat: 'cap-red', shoes: 'sneaker-white', accessory: 'wristband-black', pants: 'jeans-blue', shirt: 'shirt-green-tropical' },
];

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
      {npcs && Object.entries(STORY_LOOKS).map(([id, look], i) => (
        <group key={id} position={[(i - 4.5) * 0.75, 0, 0]} rotation={[0, angle, 0]} scale={1.13}>
          <Character appearance={look} getAnim={() => anim} />
        </group>
      ))}
      {peds && <Pedestrians count={600} />}
      {cars && ['car-bolinha', 'car-relampago', 'moto-zigue'].map((id, i) => (
        <group key={id} position={[(i - 1) * 3, 0, 0]} rotation={[0, angle, 0]}>
          <VehicleModel model={id} color={['#e9c46a', '#d62828', '#f77f00'][i]} wheels={i === 1 ? 'gold' : 'std'} damage={0} getSpeed={() => 6} getSteer={() => 0.4} />
        </group>
      ))}
      {!cars && !npcs && !peds && CHARACTERS.map((c, i) => (
        <group key={c.id} position={[(i - 1) * (zoom ? 0.6 : 0.9), 0, 0]} rotation={[0, angle, 0]}>
          <Character appearance={{ ...c.baseAppearance, ...(outfit ? OUTFITS[i] : {}) }} label={shirtLabelFor(c.id)} getAnim={() => anim} />
        </group>
      ))}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Canvas shadows camera={cars ? { position: [0, 4, 9], fov: 45 } : peds ? { position: [9, 2.4, 205], fov: 50 } : npcs ? { position: [0, 1.4, 6.2], fov: 45 } : zoom ? { position: [0, 1.75, 1.7], fov: 30 } : { position: [0, 1.25, 3.2], fov: 40 }} onCreated={({ camera }) => { if (night) nightUniform.value = 1; if (peds) camera.lookAt(0, 1.2, 190); else if (cars) camera.lookAt(0, 0.6, 0); else camera.lookAt(0, zoom ? 1.68 : 1.0, 0); }}>
    <Scene />
  </Canvas>,
);
