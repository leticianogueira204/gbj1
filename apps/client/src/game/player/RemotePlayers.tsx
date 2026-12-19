/** Amigos (e visitantes) no mundo: personagem interpolado, nome, nível e emoji. */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { characterById, type Appearance } from '@gbj/shared';
import { remotePlayers, sample, type RemotePlayer } from '../net/network';
import { useGame } from '../../state/store';
import { Character } from './Character';
import { shirtLabelFor } from './labels';

function Remote({ p }: { p: RemotePlayer }) {
  const g = useRef<THREE.Group>(null!);
  const tag = useMemo(() => makeTag(), []);
  const lastText = useRef('');
  const interior = useGame((s) => s.interior);
  const appearance = useMemo<Appearance>(() => {
    try {
      return JSON.parse(p.appearance);
    } catch {
      return characterById((p.character as 'g') || 'g').baseAppearance;
    }
  }, [p.appearance, p.character]);
  useFrame(() => {
    const s = sample(p.buf);
    if (!s) return;
    // só aparece se estiver no mesmo ambiente (rua ou mesmo interior)
    g.current.visible = p.interior === interior && p.mode === 'foot' ? true : p.interior === interior && !!p.vehicleId;
    g.current.position.set(s.x, s.y - 0.85, s.z);
    g.current.rotation.y = s.ry;
    const text = `${p.name} · Nv ${p.level}${p.online ? '' : ' (offline)'}|${p.emoji}`;
    if (text !== lastText.current) {
      lastText.current = text;
      drawTag(tag, text.split('|')[0], text.split('|')[1], p.role === 'visitor' ? '#ffd166' : '#ffffff');
    }
  });
  const label = useMemo(() => (p.role === 'visitor' ? undefined : shirtLabelFor(p.character)), [p.role, p.character]);
  return (
    <group ref={g}>
      <group visible={!p.vehicleId}>
        <Character appearance={appearance} label={label} getAnim={() => (p.vehicleId ? 'drive' : (p.anim as 'idle'))} />
      </group>
      <sprite position={[0, 2.6, 0]} scale={[2.4, 1.2, 1]} material={tag.mat} />
    </group>
  );
}

export function RemotePlayers() {
  useGame((s) => s.playersVersion);
  return (
    <>
      {[...remotePlayers.values()].map((p) => (
        <Remote key={p.sessionId + p.appearance} p={p} />
      ))}
    </>
  );
}

interface Tag { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; mat: THREE.SpriteMaterial }
function makeTag(): Tag {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, tex, mat: new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }) };
}
function drawTag(t: Tag, name: string, emoji: string, color: string) {
  const g = t.canvas.getContext('2d')!;
  g.clearRect(0, 0, 256, 128);
  g.font = 'bold 22px Arial, sans-serif';
  g.textAlign = 'center';
  const w = Math.min(250, g.measureText(name).width + 20);
  g.fillStyle = 'rgba(20,10,40,0.65)';
  g.beginPath();
  g.roundRect(128 - w / 2, 84, w, 34, 12);
  g.fill();
  g.fillStyle = color;
  g.fillText(name, 128, 108);
  if (emoji) {
    g.font = '56px sans-serif';
    g.fillText(emoji, 128, 70);
  }
  t.tex.needsUpdate = true;
}
