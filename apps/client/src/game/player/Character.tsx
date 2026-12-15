/**
 * Personagem 3D procedural articulado: corpo, cabeça, rosto (olhos que piscam, sobrancelhas,
 * sorriso), cabelo por estilo, roupas por slot, calçados e acessórios. Animações procedurais
 * de idle, caminhada, corrida, pulo, direção e aceno.
 */
import { useMemo, useRef, memo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { itemById, type Appearance } from '@gbj/shared';

type Anim = 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'wave';

const shirtTexCache = new Map<string, THREE.Texture>();
function shirtTexture(id: string) {
  if (shirtTexCache.has(id)) return shirtTexCache.get(id)!;
  const item = itemById(id);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = item?.color ?? '#cccccc';
  g.fillRect(0, 0, 128, 128);
  if (item?.variant === 'stripes' && item.color2) {
    g.fillStyle = item.color2;
    for (let x = 0; x < 128; x += 22) g.fillRect(x, 0, 10, 128);
  } else if (item?.color2) {
    // gola e detalhes nas mangas (sem escudos ou marcas reais)
    g.fillStyle = item.color2;
    g.fillRect(0, 0, 128, 10);
    g.fillRect(52, 34, 24, 4);
    g.beginPath();
    g.arc(90, 40, 7, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  shirtTexCache.set(id, t);
  return t;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.8) {
  const k = `${color}_${rough}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return matCache.get(k)!;
}

function Hair({ style, color }: { style: string; color: string }) {
  const m = mat(color, 0.95);
  switch (style) {
    case 'buzz':
      return (
        <mesh material={m} position={[0, 0.06, -0.01]} scale={[1.02, 0.9, 1.04]}>
          <sphereGeometry args={[0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
      );
    case 'short':
      return (
        <group>
          <mesh material={m} position={[0, 0.06, -0.015]} scale={[1.07, 1, 1.1]}>
            <sphereGeometry args={[0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          </mesh>
          <mesh material={m} position={[0, 0.17, 0.11]} rotation={[0.5, 0, 0]}>
            <boxGeometry args={[0.3, 0.06, 0.1]} />
          </mesh>
        </group>
      );
    case 'spiky':
      return (
        <group>
          <mesh material={m} position={[0, 0.05, -0.01]} scale={[1.05, 0.95, 1.08]}>
            <sphereGeometry args={[0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} material={m} position={[Math.sin(i * 0.7) * 0.12, 0.22, Math.cos(i * 0.7) * 0.1 - 0.02]} rotation={[Math.cos(i) * 0.4, 0, Math.sin(i) * 0.4]}>
              <coneGeometry args={[0.04, 0.12, 5]} />
            </mesh>
          ))}
        </group>
      );
    case 'curly-top':
      return (
        <group>
          {/* laterais em degradê */}
          <mesh material={mat(color, 1)} position={[0, 0.02, -0.01]} scale={[1.03, 0.85, 1.05]}>
            <sphereGeometry args={[0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          </mesh>
          {/* cachos no topo */}
          {Array.from({ length: 16 }, (_, i) => {
            const a = i * 2.4, r = 0.05 + (i % 4) * 0.025;
            return (
              <mesh key={i} material={m} position={[Math.cos(a) * r, 0.2 + (i % 3) * 0.015, Math.sin(a) * r + 0.02]}>
                <icosahedronGeometry args={[0.055, 0]} />
              </mesh>
            );
          })}
        </group>
      );
    case 'long':
      return (
        <group>
          <mesh material={m} position={[0, 0.05, -0.02]} scale={[1.1, 1.05, 1.12]}>
            <sphereGeometry args={[0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
          </mesh>
          <mesh material={m} position={[0, -0.12, -0.12]}>
            <boxGeometry args={[0.36, 0.34, 0.12]} />
          </mesh>
        </group>
      );
    case 'wavy':
    default:
      return (
        <group>
          <mesh material={m} position={[0, 0.06, -0.015]} scale={[1.09, 1.02, 1.12]}>
            <sphereGeometry args={[0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} material={m} position={[-0.15 + i * 0.05, 0.18, 0.12]} rotation={[0.9, 0, 0]}>
              <torusGeometry args={[0.035, 0.018, 5, 8, Math.PI]} />
            </mesh>
          ))}
        </group>
      );
  }
}

function Face({ skin }: { skin: string }) {
  const eyes = useRef<THREE.Group>(null!);
  const blinkAt = useRef(Math.random() * 3);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t > blinkAt.current) {
      eyes.current.scale.y = 0.1;
      if (t > blinkAt.current + 0.12) {
        eyes.current.scale.y = 1;
        blinkAt.current = t + 2 + Math.random() * 3;
      }
    }
  });
  const white = mat('#ffffff', 0.3);
  const iris = mat('#2b1a10', 0.2);
  const dark = mat('#2b1a10', 1);
  const lips = mat('#9c4a3c', 0.6);
  return (
    <group position={[0, 0, 0.17]}>
      <group ref={eyes} position={[0, 0.02, 0]}>
        {[-0.065, 0.065].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh material={white} scale={[1, 0.8, 0.5]}>
              <sphereGeometry args={[0.035, 10, 8]} />
            </mesh>
            <mesh material={iris} position={[0, 0, 0.016]}>
              <sphereGeometry args={[0.02, 8, 6]} />
            </mesh>
          </group>
        ))}
      </group>
      {[-0.065, 0.065].map((x) => (
        <mesh key={x} material={dark} position={[x, 0.075, 0.005]} rotation={[0, 0, x > 0 ? -0.15 : 0.15]}>
          <boxGeometry args={[0.06, 0.012, 0.01]} />
        </mesh>
      ))}
      <mesh material={mat(skin, 0.7)} position={[0, -0.02, 0.02]}>
        <sphereGeometry args={[0.022, 8, 6]} />
      </mesh>
      {/* sorriso */}
      <mesh material={lips} position={[0, -0.07, 0]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.045, 0.011, 6, 12, Math.PI]} />
      </mesh>
      <mesh material={white} position={[0, -0.078, -0.004]} scale={[1, 0.45, 0.3]}>
        <sphereGeometry args={[0.04, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
      </mesh>
    </group>
  );
}

export interface CharacterProps {
  appearance: Appearance;
  getAnim: () => Anim;
  getSpeed?: () => number;
  nameColor?: string;
}

export const Character = memo(function Character({ appearance: a, getAnim, getSpeed }: CharacterProps) {
  const root = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const phase = useRef(0);

  const skin = mat(a.skin, 0.65);
  const shirt = useMemo(() => new THREE.MeshStandardMaterial({ map: shirtTexture(a.shirt), roughness: 0.85 }), [a.shirt]);
  const sleeve = mat(itemById(a.shirt)?.color2 && itemById(a.shirt)?.variant !== 'stripes' ? itemById(a.shirt)!.color2! : itemById(a.shirt)?.color ?? '#ccc');
  const pantsItem = itemById(a.pants);
  const pants = mat(pantsItem?.color ?? '#222');
  const longPants = pantsItem?.variant === 'long';
  const shoes = mat(itemById(a.shoes)?.color ?? '#fff', 0.5);
  const sole = mat('#f5f5f5', 0.6);
  const hat = a.hat ? itemById(a.hat) : null;
  const glasses = a.glasses ? itemById(a.glasses) : null;
  const backpack = a.backpack ? itemById(a.backpack) : null;
  const acc = a.accessory ? itemById(a.accessory) : null;

  useFrame((_, dt) => {
    const anim = getAnim();
    const spd = getSpeed?.() ?? (anim === 'run' ? 7 : anim === 'walk' ? 3 : 0);
    const moving = anim === 'walk' || anim === 'run';
    phase.current += dt * (moving ? 3 + spd * 0.9 : 1.5);
    const p = phase.current;
    const swing = anim === 'run' ? 0.95 : anim === 'walk' ? 0.55 : 0;
    const lerp = (o: THREE.Object3D, x: number, k = 12) => (o.rotation.x += (x - o.rotation.x) * Math.min(1, dt * k));
    if (anim === 'drive') {
      lerp(legL.current, -1.4);
      lerp(legR.current, -1.4);
      lerp(armL.current, -1.1);
      lerp(armR.current, -1.1);
      armL.current.rotation.z = 0.1;
      armR.current.rotation.z = -0.1;
      body.current.position.y = -0.35;
    } else if (anim === 'jump') {
      lerp(legL.current, -0.6);
      lerp(legR.current, 0.3);
      lerp(armL.current, -2.6);
      lerp(armR.current, -2.6);
      body.current.position.y = 0;
    } else if (anim === 'wave') {
      lerp(legL.current, 0);
      lerp(legR.current, 0);
      lerp(armL.current, 0);
      armR.current.rotation.x = -2.8;
      armR.current.rotation.z = -0.3 + Math.sin(p * 6) * 0.35;
      body.current.position.y = 0;
    } else {
      lerp(legL.current, Math.sin(p) * swing);
      lerp(legR.current, -Math.sin(p) * swing);
      lerp(armL.current, -Math.sin(p) * swing * 0.9);
      lerp(armR.current, Math.sin(p) * swing * 0.9);
      armL.current.rotation.z = 0.08;
      armR.current.rotation.z = -0.08;
      body.current.position.y = moving ? Math.abs(Math.sin(p)) * 0.05 : Math.sin(p) * 0.008;
    }
    body.current.rotation.x = anim === 'run' ? 0.18 : 0;
    head.current.rotation.y = moving ? 0 : Math.sin(p * 0.4) * 0.25;
    root.current.visible = true;
  });

  return (
    <group ref={root}>
      <group ref={body}>
        {/* pernas */}
        {[
          [legL, -0.1],
          [legR, 0.1],
        ].map(([ref, x]) => (
          <group key={x as number} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.82, 0]}>
            <mesh material={pants} position={[0, -0.18, 0]} castShadow>
              <capsuleGeometry args={[0.085, 0.26, 4, 8]} />
            </mesh>
            <mesh material={longPants ? pants : skin} position={[0, -0.52, 0]} castShadow>
              <capsuleGeometry args={[0.065, 0.3, 4, 8]} />
            </mesh>
            <mesh material={shoes} position={[0, -0.76, 0.05]} castShadow>
              <boxGeometry args={[0.13, 0.1, 0.27]} />
            </mesh>
            <mesh material={sole} position={[0, -0.81, 0.05]}>
              <boxGeometry args={[0.14, 0.03, 0.28]} />
            </mesh>
          </group>
        ))}
        {/* quadril e tronco */}
        <mesh material={pants} position={[0, 0.88, 0]} castShadow>
          <boxGeometry args={[0.34, 0.16, 0.2]} />
        </mesh>
        <mesh material={shirt} position={[0, 1.17, 0]} castShadow>
          <capsuleGeometry args={[0.18, 0.3, 4, 10]} />
        </mesh>
        {/* braços */}
        {[
          [armL, -0.25, 1],
          [armR, 0.25, -1],
        ].map(([ref, x]) => (
          <group key={x as number} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 1.36, 0]}>
            <mesh material={sleeve} position={[0, -0.08, 0]} castShadow>
              <capsuleGeometry args={[0.07, 0.1, 4, 8]} />
            </mesh>
            <mesh material={skin} position={[0, -0.32, 0]} castShadow>
              <capsuleGeometry args={[0.055, 0.32, 4, 8]} />
            </mesh>
            <mesh material={skin} position={[0, -0.55, 0]}>
              <sphereGeometry args={[0.065, 8, 6]} />
            </mesh>
            {acc && (x as number) < 0 && (
              <mesh material={mat(acc.color, 0.4)} position={[0, -0.46, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.06, 0.018, 6, 12]} />
              </mesh>
            )}
          </group>
        ))}
        {/* cabeça */}
        <mesh material={skin} position={[0, 1.5, 0]}>
          <cylinderGeometry args={[0.06, 0.07, 0.1, 8]} />
        </mesh>
        <group ref={head} position={[0, 1.7, 0]}>
          <mesh material={skin} scale={[0.95, 1.05, 0.95]} castShadow>
            <sphereGeometry args={[0.2, 18, 14]} />
          </mesh>
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} material={skin} position={[x, 0, 0]} scale={[0.5, 1, 0.8]}>
              <sphereGeometry args={[0.05, 8, 6]} />
            </mesh>
          ))}
          <Face skin={a.skin} />
          <Hair style={a.hairStyle} color={a.hairColor} />
          {hat && (
            <group position={[0, 0.12, 0]}>
              {hat.variant === 'bucket' ? (
                <mesh material={mat(hat.color)}>
                  <cylinderGeometry args={[0.2, 0.3, 0.14, 16]} />
                </mesh>
              ) : (
                <>
                  <mesh material={mat(hat.color)} scale={[1.1, 0.75, 1.1]}>
                    <sphereGeometry args={[0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  </mesh>
                  <mesh material={mat(hat.color2 ?? hat.color)} position={[0, 0.0, 0.22]}>
                    <boxGeometry args={[0.3, 0.02, 0.18]} />
                  </mesh>
                </>
              )}
            </group>
          )}
          {glasses && (
            <group position={[0, 0.03, 0.19]}>
              {[-0.065, 0.065].map((x) => (
                <mesh key={x} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.045, 0.045, 0.015, 12]} />
                  <meshStandardMaterial color={glasses.id === 'glasses-sun' ? '#111' : '#cde'} transparent opacity={glasses.id === 'glasses-sun' ? 0.95 : 0.35} />
                </mesh>
              ))}
              <mesh material={mat(glasses.color)} position={[0, 0, 0]}>
                <boxGeometry args={[0.05, 0.012, 0.012]} />
              </mesh>
            </group>
          )}
        </group>
        {backpack && (
          <group position={[0, 1.2, -0.22]}>
            <mesh material={mat(backpack.color)} castShadow>
              <boxGeometry args={[0.32, 0.38, 0.16]} />
            </mesh>
            <mesh material={mat(backpack.color2 ?? '#333')} position={[0, -0.08, -0.085]}>
              <boxGeometry args={[0.22, 0.14, 0.04]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
});
