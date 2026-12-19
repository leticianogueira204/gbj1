/** Interiores exploráveis: casa (quarto, sala, cozinha, banheiro), lojas, shopping, fliperama etc. */
import { useMemo } from 'react';
import * as THREE from 'three';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { poiById, VEHICLES } from '@gbj/shared';
import { useGame } from '../../state/store';
import { interiorFor, interiorOrigin, interiorSpots } from './interiorLayout';
import { VehicleModel } from '../vehicles/VehicleModel';
import { makeSignTexture } from '../world/Landmarks';

const Box = ({ p, s, c, e }: { p: [number, number, number]; s: [number, number, number]; c: string; e?: string }) => (
  <mesh position={p} castShadow receiveShadow>
    <boxGeometry args={s} />
    <meshStandardMaterial color={c} emissive={e ?? '#000'} emissiveIntensity={e ? 0.8 : 0} />
  </mesh>
);

function HomeFurniture() {
  const decor = useGame((s) => s.homeVisit?.decor ?? s.save?.home.decor ?? {});
  const bed = decor.bed ?? '#3a86ff';
  const rug = decor.rug ?? '#e63946';
  const visitName = useGame((s) => s.homeVisit?.name);
  const plate = useMemo(() => (visitName ? makeSignTexture(`Casa de ${visitName}`, '#7b2cbf') : null), [visitName]);
  return (
    <group>
      {plate && (
        <mesh position={[0, 2.9, -7.85]}>
          <planeGeometry args={[4, 1]} />
          <meshBasicMaterial map={plate} toneMapped={false} />
        </mesh>
      )}
      {/* quarto */}
      <Box p={[-8, 0.35, -5]} s={[2.2, 0.5, 3.4]} c="#8d6e4f" />
      <Box p={[-8, 0.7, -5]} s={[2, 0.25, 3.2]} c={bed} />
      <Box p={[-8, 0.9, -6.4]} s={[1.4, 0.2, 0.5]} c="#ffffff" />
      <Box p={[-9.8, 1, -1]} s={[0.6, 2, 1.6]} c="#6d4c41" />
      {/* sala */}
      <Box p={[0, 0.02, -1]} s={[5, 0.04, 3.5]} c={rug} />
      <Box p={[0, 0.45, -5.8]} s={[4, 0.9, 1.2]} c="#495057" />
      <Box p={[0, 1.6, 0.6]} s={[2.6, 1.4, 0.1]} c="#111111" e="#1d3557" />
      <Box p={[0, 0.5, 0.8]} s={[2.6, 1, 0.5]} c="#6d4c41" />
      {/* cozinha */}
      <Box p={[8, 0.5, -6.5]} s={[4.5, 1, 1]} c="#e9ecef" />
      <Box p={[10, 1, -3]} s={[1, 2, 1]} c="#dee2e6" />
      <Box p={[7.5, 0.4, -3]} s={[1.6, 0.8, 1.2]} c="#a5673f" />
      {/* banheiro */}
      <Box p={[9.5, 0.4, 5]} s={[1, 0.8, 1]} c="#ffffff" />
      <Box p={[7, 0.45, 6.5]} s={[3, 0.9, 1.4]} c="#caf0f8" />
      <Box p={[8, 1.8, 7.5]} s={[1.2, 1, 0.05]} c="#e0fbfc" e="#ffffff" />
    </group>
  );
}

function ShopFurniture({ w }: { w: number }) {
  const colors = ['#e63946', '#3a86ff', '#ffbe0b', '#06d6a0', '#8338ec', '#ff006e'];
  return (
    <group>
      {Array.from({ length: 4 }, (_, i) => (
        <group key={i} position={[-w / 2 + 3 + i * ((w - 6) / 3), 0, 0]}>
          <Box p={[0, 1.6, 0]} s={[2, 0.06, 0.06]} c="#adb5bd" />
          {colors.map((c, j) => (
            <Box key={j} p={[-0.8 + j * 0.32, 1.1, 0]} s={[0.25, 0.9, 0.6]} c={c} />
          ))}
        </group>
      ))}
      <Box p={[0, 0.55, -5]} s={[4, 1.1, 1]} c="#6d4c41" />
    </group>
  );
}

function ArcadeFurniture() {
  return (
    <group>
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} position={[-7.5 + i * 3, 0, -6]}>
          <Box p={[0, 1, 0]} s={[1.2, 2, 1]} c={['#ff006e', '#3a86ff', '#ffbe0b'][i % 3]} />
          <Box p={[0, 1.4, 0.51]} s={[0.9, 0.7, 0.02]} c="#000" e={['#00f5d4', '#f15bb5', '#fee440'][i % 3]} />
        </group>
      ))}
      <Box p={[0, 3.8, 0]} s={[18, 0.1, 0.4]} c="#ff006e" e="#ff006e" />
    </group>
  );
}

function RestaurantFurniture() {
  return (
    <group>
      {[-5, 0, 5].map((x) =>
        [-1, 3].map((z) => (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <Box p={[0, 0.75, 0]} s={[1.6, 0.08, 1.2]} c="#ffffff" />
            <Box p={[0, 0.37, 0]} s={[0.12, 0.75, 0.12]} c="#555" />
            {[-1.1, 1.1].map((cx) => <Box key={cx} p={[cx, 0.45, 0]} s={[0.5, 0.9, 0.5]} c="#e85d04" />)}
          </group>
        )),
      )}
      <Box p={[0, 0.55, -5.5]} s={[6, 1.1, 1]} c="#6d4c41" />
    </group>
  );
}

function DealerFurniture() {
  const show = VEHICLES.slice(0, 5);
  return (
    <group>
      {show.map((v, i) => (
        <group key={v.id} position={[-11 + i * 5.5, 0, 0]} rotation={[0, 0.5, 0]}>
          <VehicleModel model={v.id} color={v.defaultColor} wheels="std" damage={0} getSpeed={() => 0} />
        </group>
      ))}
      <Box p={[0, 0.55, -7]} s={[4, 1.1, 1]} c="#d62828" />
    </group>
  );
}

function MallFurniture() {
  const stores = [
    { x: -14, name: 'Moda Verão', c: '#d63384' },
    { x: -4, name: 'Barbearia', c: '#495057' },
    { x: 6, name: 'Alimentação', c: '#e85d04' },
    { x: 15, name: 'Trabalhos', c: '#2a9d8f' },
  ];
  const signs = useMemo(() => stores.map((s) => makeSignTexture(s.name, s.c)), []);
  return (
    <group>
      {stores.map((s, i) => (
        <group key={s.name} position={[s.x, 0, -11.5]}>
          <Box p={[0, 2, 0]} s={[8, 4, 0.3]} c="#ffffff" />
          <mesh position={[0, 4.6, 0.2]}>
            <planeGeometry args={[6, 1.3]} />
            <meshBasicMaterial map={signs[i]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <Box p={[0, 0.4, 2]} s={[6, 0.8, 6]} c="#90e0ef" />
      <Box p={[0, 1.5, 2]} s={[0.4, 2.2, 0.4]} c="#ffffff" />
    </group>
  );
}

function GarageFurniture() {
  const save = useGame((s) => s.save);
  return (
    <group>
      {(save?.vehicles ?? []).slice(0, 4).map((v, i) => (
        <group key={v.id} position={[-8 + i * 5.5, 0, 2]}>
          <VehicleModel model={v.model} color={v.color} wheels={v.wheels} damage={v.damage} getSpeed={() => 0} />
        </group>
      ))}
      <Box p={[-6, 0.5, -7]} s={[4, 1, 1.2]} c="#e76f51" />
      <Box p={[8, 1.2, -8]} s={[6, 2.4, 0.6]} c="#264653" />
    </group>
  );
}

function ExhibitFurniture({ w }: { w: number }) {
  return (
    <group>
      {[-9, 0, 9].filter((x) => Math.abs(x) < w / 2 - 2).map((x) => (
        <group key={x} position={[x, 0, -6.5]}>
          <Box p={[0, 0.6, 0]} s={[2, 1.2, 1.2]} c="#ffffff" />
          <mesh position={[0, 1.6, 0]}>
            <boxGeometry args={[1.6, 0.8, 1]} />
            <meshStandardMaterial color="#caf0f8" transparent opacity={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Interior() {
  const id = useGame((s) => s.interior);
  const visit = useGame((s) => s.homeVisit);
  const ownWall = useGame((s) => s.save?.home.decor.wall);
  if (!id) return null;
  const def = interiorFor(id);
  if (!def) return null;
  const o = interiorOrigin(id);
  const kind = poiById(id).kind;
  const { w, d, h } = def;
  return (
    <group position={[o.x, o.y, o.z]}>
      <pointLight position={[0, h - 0.5, 0]} intensity={30} distance={40} decay={1.6} color="#fff1d6" />
      <pointLight position={[-w / 4, h - 0.5, -d / 4]} intensity={12} distance={25} decay={1.6} />
      <pointLight position={[w / 4, h - 0.5, d / 4]} intensity={12} distance={25} decay={1.6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={def.floor} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, h, 0]}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#f8f9fa" side={THREE.DoubleSide} />
      </mesh>
      <WallSet w={w} d={d} h={h} color={kind === 'home' ? ((visit ? visit.decor.wall : ownWall) ?? def.wall) : def.wall} inner={def.inner} />
      {/* porta de saída iluminada */}
      <Box p={[0, 1.4, d / 2 - 0.1]} s={[2.4, 2.8, 0.1]} c="#ffe8a3" e="#ffb703" />
      {kind === 'home' && <HomeFurniture />}
      {kind === 'clothing' && <ShopFurniture w={w} />}
      {kind === 'arcade' && <ArcadeFurniture />}
      {kind === 'restaurant' && <RestaurantFurniture />}
      {kind === 'dealer' && <DealerFurniture />}
      {kind === 'mall' && <MallFurniture />}
      {kind === 'garage' && <GarageFurniture />}
      {(kind === 'museum' || kind === 'shop') && <ExhibitFurniture w={w} />}
      {interiorSpots(id).map((s, i) => (
        <mesh key={i} position={[s.x, 0.03, s.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.75, 24]} />
          <meshBasicMaterial color={s.action === 'exit' ? '#ffb703' : '#00f5d4'} />
        </mesh>
      ))}
    </group>
  );
}

function WallSet({ w, d, h, color, inner }: { w: number; d: number; h: number; color: string; inner?: [number, number, number, number][] }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }), [color]);
  const walls: [number, number, number, number][] = [
    [0, -d / 2, w, 0.3],
    [0, d / 2, w, 0.3],
    [-w / 2, 0, 0.3, d],
    [w / 2, 0, 0.3, d],
    ...(inner ?? []),
  ];
  return (
    <group>
      {walls.map(([x, z, ww, dd], i) => (
        <mesh key={i} position={[x, h / 2, z]} material={mat} receiveShadow>
          <boxGeometry args={[ww, h, dd]} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[w / 2, 0.5, d / 2]} position={[0, -0.5, 0]} />
        {walls.map(([x, z, ww, dd], i) => (
          <CuboidCollider key={i} args={[ww / 2, h / 2, dd / 2]} position={[x, h / 2, z]} />
        ))}
      </RigidBody>
    </group>
  );
}
