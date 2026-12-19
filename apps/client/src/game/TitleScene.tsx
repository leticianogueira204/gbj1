/**
 * Fundo 3D da tela inicial: a própria cidade do jogo, no pôr do sol, com a câmera
 * passeando devagar pela orla, pelo Pão de Açúcar, pelo Cristo e pela Lagoa.
 * Carregado sob demanda; a física fica pausada (só precisamos dos modelos).
 */
import { Suspense, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { useGame, local } from '../state/store';
import { PROFILES } from '../lib/quality';
import { City } from './world/City';
import { Landmarks } from './world/Landmarks';
import { Environment } from './world/Environment';

const LOOP_SECONDS = 90;

// posições da câmera e pontos para onde ela olha (fechando um circuito)
const SHOTS: { cam: [number, number, number]; look: [number, number, number] }[] = [
  { cam: [60, 28, 505], look: [200, 14, 330] }, // mar olhando a praia de Copacabana
  { cam: [330, 34, 530], look: [540, 55, 465] }, // Pão de Açúcar
  { cam: [470, 80, 300], look: [300, 12, 150] }, // bondinho e bairro
  { cam: [260, 95, -60], look: [0, 115, -380] }, // Cristo no morro
  { cam: [-80, 85, -40], look: [-360, 4, 140] }, // Lagoa
  { cam: [-260, 55, 360], look: [40, 10, 330] }, // volta pela orla
];

function Flyby() {
  const { camCurve, lookCurve } = useMemo(() => ({
    camCurve: new THREE.CatmullRomCurve3(SHOTS.map((s) => new THREE.Vector3(...s.cam)), true, 'centripetal'),
    lookCurve: new THREE.CatmullRomCurve3(SHOTS.map((s) => new THREE.Vector3(...s.look)), true, 'centripetal'),
  }), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const l = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock, scene }) => {
    const u = (clock.elapsedTime / LOOP_SECONDS) % 1;
    camCurve.getPointAt(u, p);
    lookCurve.getPointAt(u, l);
    camera.position.copy(p);
    camera.lookAt(l);
    // a luz do sol e as sombras acompanham o ponto que a câmera olha
    local.x = l.x;
    local.y = 0;
    local.z = l.z;
    // névoa mais leve que no jogo: na abertura queremos ver a cidade de longe
    if (scene.fog instanceof THREE.Fog) { scene.fog.near = 160; scene.fog.far = 950; }
  });
  return null;
}

export default function TitleScene({ onReady, paused = false }: { onReady?: () => void; paused?: boolean }) {
  const quality = useGame((s) => s.settings.quality);
  const prof = PROFILES[quality];
  useEffect(() => {
    // pôr do sol fixo enquanto a tela inicial estiver aberta (o servidor manda a hora certa ao entrar)
    const prev = useGame.getState().timeOfDay;
    useGame.setState({ timeOfDay: 17.6 });
    const spawn = { x: local.x, y: local.y, z: local.z };
    return () => {
      Object.assign(local, spawn);
      useGame.setState({ timeOfDay: prev });
    };
  }, []);
  return (
    <Canvas
      className="title-canvas"
      frameloop={paused ? 'demand' : 'always'}
      shadows={prof.shadows ? 'percentage' : false}
      dpr={Math.min(prof.dpr, 1.25)}
      gl={{ antialias: prof.antialias, powerPreference: 'high-performance' }}
      camera={{ fov: 55, near: 0.5, far: 1200, position: SHOTS[0].cam }}
      onCreated={({ gl }) => {
        gl.setClearColor('#ffb37a');
        // espera alguns quadros para o fundo aparecer já desenhado
        setTimeout(() => onReady?.(), 600);
      }}
    >
      <Suspense fallback={null}>
        <Physics paused>
          <Environment />
          <City />
          <Landmarks />
          <Flyby />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
