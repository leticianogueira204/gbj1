import { Suspense, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { PerformanceMonitor } from '@react-three/drei';
import { useGame, local } from '../state/store';
import { PROFILES, FX_SCALE, autoQuality, isAutoQuality, type QualityLevel } from '../lib/quality';
import { City } from './world/City';
import { Landmarks } from './world/Landmarks';
import { Environment } from './world/Environment';
import { LocalPlayer } from './player/LocalPlayer';
import { RemotePlayers } from './player/RemotePlayers';
import { Vehicles } from './vehicles/Vehicles';
import { Npcs } from './npc/Npcs';
import { Interior } from './interiors/Interiors';
import { Director, currentStep } from './Director';
import { Effects, fxBudget, emitFx } from './world/Effects';
import { OCEAN_Z } from '@gbj/shared';
import { updateAmbient, setMusicMood, getMusicState, sfx } from '../audio/audio';
import { getRoom } from './net/network';

function AmbientAudio() {
  useFrame(() => {
    const s = useGame.getState();
    const night = s.timeOfDay < 6 || s.timeOfDay > 18.5;
    updateAmbient(Math.max(0, OCEAN_Z - local.z), (s.forcedWeather ?? s.weather) !== 'sun' && (s.forcedWeather ?? s.weather) !== 'clouds', !!s.interior, { x: local.x, y: local.y, z: local.z, night });
    // trilha acompanha o momento: missão com tempo > em casa > dirigindo > noite > dia
    const step = currentStep()?.step.kind;
    setMusicMood(step === 'race' || step === 'deliver' || step === 'shelter' ? 'acao' : s.interior ? 'casa' : s.vehicle ? 'estrada' : night ? 'noite' : 'dia');
  });
  return null;
}

function Fps() {
  const show = useGame((s) => s.settings.showFps);
  const [fps, setFps] = useState(0);
  useEffect(() => {
    if (!show) return;
    let frames = 0;
    let raf = 0;
    const loop = () => {
      frames++;
      raf = requestAnimationFrame(loop);
    };
    loop();
    const t = setInterval(() => {
      setFps(frames);
      frames = 0;
    }, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, [show]);
  return show ? <div className="fps">{fps} FPS</div> : null;
}

export function GameCanvas() {
  const quality = useGame((s) => s.settings.quality);
  const interior = useGame((s) => s.interior);
  const prof = PROFILES[quality];
  const [dpr, setDpr] = useState(prof.dpr);
  useEffect(() => { setDpr(prof.dpr); }, [prof.dpr]);
  const downgrade = () => {
    // redução automática de resolução em aparelhos mais simples
    setDpr((d) => Math.max(0.6, d - 0.15));
    const order: QualityLevel[] = ['high', 'medium', 'low'];
    const i = order.indexOf(useGame.getState().settings.quality);
    if (dpr <= 0.75 && i < 2 && isAutoQuality()) useGame.getState().updateSettings({ quality: order[i + 1] });
  };
  const upgrade = () => {
    // no modo automático, sobe de volta até o teto do aparelho quando sobra desempenho
    if (!isAutoQuality()) return;
    const order: QualityLevel[] = ['low', 'medium', 'high'];
    const cur = order.indexOf(useGame.getState().settings.quality);
    if (dpr < prof.dpr) setDpr((d) => Math.min(prof.dpr, d + 0.15));
    else if (cur < order.indexOf(autoQuality())) useGame.getState().updateSettings({ quality: order[cur + 1] });
  };
  fxBudget.scale = FX_SCALE[quality];
  return (
    <>
      <Canvas
        className="game-canvas"
        shadows={prof.shadows ? 'percentage' : false}
        dpr={dpr}
        gl={{ antialias: prof.antialias, powerPreference: 'high-performance' }}
        camera={{ fov: 65, near: 0.1, far: prof.viewDistance + 400, position: [70, 6, 150] }}
        onCreated={({ gl, scene, camera }) => { gl.setClearColor('#87ceeb'); if (import.meta.env.DEV || import.meta.env.VITE_E2E) Object.assign(window, { __gbj: { scene, camera, local, getRoom, useGame, emitFx, getMusicState, sfx } }); }}
      >
        <PerformanceMonitor onDecline={downgrade} onIncline={upgrade} flipflops={3} />
        <Suspense fallback={null}>
          <Physics gravity={[0, -24, 0]} timeStep="vary">
            <Environment />
            <group visible={!interior}>
              <City />
              <Landmarks />
              <Npcs />
              <Vehicles />
            </group>
            <Interior />
            <LocalPlayer />
            <RemotePlayers />
            <Director />
            <Effects />
            <AmbientAudio />
          </Physics>
        </Suspense>
      </Canvas>
      <Fps />
    </>
  );
}
