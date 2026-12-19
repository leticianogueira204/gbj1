/**
 * Personagem 3D procedural articulado: corpo, cabeça, rosto (olhos que piscam, sobrancelhas,
 * sorriso), cabelo por estilo, roupas por slot, calçados e acessórios. Animações procedurais
 * de idle, caminhada, corrida, pulo, direção e aceno.
 */
import { useMemo, useRef, memo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { itemById, type Appearance } from '@gbj/shared';

type Anim = 'idle' | 'walk' | 'run' | 'jump' | 'drive' | 'wave' | 'celebrate';

const shirtTexCache = new Map<string, THREE.Texture>();
/**
 * Textura da camisa para o tronco moldado (u = volta ao redor do corpo, 0 = frente; v = altura).
 * Tecido com trama leve, gola, faixas e um emblema fictício. Sem escudos ou marcas reais.
 */
function shirtTexture(id: string) {
  if (shirtTexCache.has(id)) return shirtTexCache.get(id)!;
  const item = itemById(id);
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const base = item?.color ?? '#cccccc';
  const accent = item?.color2;
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  if (item?.variant === 'stripes' && accent) {
    g.fillStyle = accent;
    for (let x = 8; x < W; x += 48) g.fillRect(x, 0, 22, H);
  } else if (accent) {
    // faixa lateral e faixa no peito
    g.fillStyle = accent;
    g.fillRect(W * 0.22, 0, 10, H);
    g.fillRect(W * 0.78 - 10, 0, 10, H);
    g.globalAlpha = 0.9;
    g.fillRect(0, H * 0.3, W, 8);
    g.globalAlpha = 1;
  }
  // trama do tecido
  g.globalAlpha = 0.06;
  g.fillStyle = '#000';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  g.fillStyle = '#fff';
  for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 1, H);
  g.globalAlpha = 1;
  // barra (embaixo) e gola (em cima, v alto = topo da textura)
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, H - 10, W, 10);
  g.fillStyle = accent ?? 'rgba(255,255,255,0.85)';
  g.fillRect(0, 0, W, 14);
  // emblema fictício no peito esquerdo (estrela dentro de um escudo simples)
  const ex = W * 0.09, ey = H * 0.42;
  g.fillStyle = accent ?? '#ffffff';
  g.beginPath();
  g.moveTo(ex - 14, ey - 16); g.lineTo(ex + 14, ey - 16); g.lineTo(ex + 14, ey + 4); g.lineTo(ex, ey + 18); g.lineTo(ex - 14, ey + 4);
  g.closePath();
  g.fill();
  g.fillStyle = base;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(ex + Math.cos(a) * r, ey - 1 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  shirtTexCache.set(id, t);
  return t;
}

/* ---------- geometrias compartilhadas (criadas uma vez para todos os personagens) ---------- */
function torsoGeometry() {
  // perfil do tronco: cintura fina, peito largo, ombros arredondados
  const pts = [
    [0.0, 0.92], [0.155, 0.93], [0.16, 0.98], [0.168, 1.08], [0.185, 1.18], [0.195, 1.27],
    [0.19, 1.34], [0.165, 1.4], [0.12, 1.45], [0.075, 1.48], [0.0, 1.485],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.scale(1, 1, 0.72);
  geo.computeVertexNormals();
  return geo;
}
function shoeGeometry() {
  const geo = new THREE.CapsuleGeometry(0.068, 0.15, 6, 12);
  geo.rotateX(Math.PI / 2);
  geo.scale(1, 0.75, 1);
  return geo;
}
let GEO: ReturnType<typeof makeGeo> | null = null;
function makeGeo() {
  return {
    torso: torsoGeometry(),
    pelvis: new THREE.SphereGeometry(0.17, 18, 12),
    thigh: new THREE.CapsuleGeometry(0.082, 0.24, 6, 12),
    hem: new THREE.CylinderGeometry(0.098, 0.094, 0.1, 14),
    shin: new THREE.CapsuleGeometry(0.062, 0.27, 6, 12),
    knee: new THREE.SphereGeometry(0.07, 12, 8),
    shoe: shoeGeometry(),
    sole: new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14),
    lace: new THREE.BoxGeometry(0.07, 0.012, 0.09),
    shoulder: new THREE.SphereGeometry(0.074, 14, 10),
    sleeve: new THREE.CylinderGeometry(0.077, 0.071, 0.15, 14),
    upperArm: new THREE.CapsuleGeometry(0.058, 0.18, 6, 10),
    elbow: new THREE.SphereGeometry(0.052, 10, 8),
    forearm: new THREE.CapsuleGeometry(0.05, 0.18, 6, 10),
    hand: new THREE.SphereGeometry(0.058, 12, 10),
    thumb: new THREE.CapsuleGeometry(0.018, 0.04, 4, 6),
    neck: new THREE.CylinderGeometry(0.062, 0.07, 0.12, 12),
    head: new THREE.SphereGeometry(0.2, 28, 22),
    ear: new THREE.SphereGeometry(0.05, 10, 8),
    band: new THREE.TorusGeometry(0.056, 0.016, 8, 16),
  };
}
const geo = () => (GEO ??= makeGeo());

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
  const G = geo();
  const root = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const torso = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const kneeL = useRef<THREE.Group>(null!);
  const kneeR = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const elbowL = useRef<THREE.Group>(null!);
  const elbowR = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const phase = useRef(0);
  const footLRef = useRef<THREE.Group>(null!);
  const footRRef = useRef<THREE.Group>(null!);
  const prevAnim = useRef<Anim>('idle');
  const animT = useRef(0);
  const landT = useRef(0);

  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: a.skin, roughness: 0.55, metalness: 0 }), [a.skin]);
  const shirtItem = itemById(a.shirt);
  const shirt = useMemo(() => new THREE.MeshStandardMaterial({ map: shirtTexture(a.shirt), roughness: 0.82 }), [a.shirt]);
  const sleeve = mat(shirtItem?.color ?? '#ccc', 0.82);
  const cuff = mat(shirtItem?.color2 ?? shirtItem?.color ?? '#ccc', 0.8);
  const pantsItem = itemById(a.pants);
  const pants = mat(pantsItem?.color ?? '#222', 0.9);
  const longPants = pantsItem?.variant === 'long';
  const shoeItem = itemById(a.shoes);
  const shoes = mat(shoeItem?.color ?? '#fff', 0.45);
  const sole = mat('#f2f2f2', 0.6);
  const laces = mat(shoeItem?.color2 ?? '#dddddd', 0.7);
  const hat = a.hat ? itemById(a.hat) : null;
  const glasses = a.glasses ? itemById(a.glasses) : null;
  const backpack = a.backpack ? itemById(a.backpack) : null;
  const acc = a.accessory ? itemById(a.accessory) : null;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const anim = getAnim();
    if (anim !== prevAnim.current) {
      // aterrissagem: pequeno agachamento ao sair do pulo
      if (prevAnim.current === 'jump' && anim !== 'drive') landT.current = 0.22;
      prevAnim.current = anim;
      animT.current = 0;
    }
    animT.current += dt;
    landT.current = Math.max(0, landT.current - dt);
    const t = animT.current;
    const spd = Math.abs(getSpeed?.() ?? (anim === 'run' ? 7 : anim === 'walk' ? 3 : 0));
    const moving = anim === 'walk' || anim === 'run';
    phase.current += dt * (moving ? 3 + spd * 0.9 : 1.5);
    const p = phase.current;
    const swing = anim === 'run' ? 0.9 : anim === 'walk' ? 0.55 : 0;
    const k = Math.min(1, dt * 12);
    // aproxima suavemente cada junta do alvo; spd = quão rápido (por segundo)
    const f = (spd: number) => Math.min(1, dt * spd);
    const rx = (o: THREE.Object3D, x: number, spd = 12) => (o.rotation.x += (x - o.rotation.x) * f(spd));
    const ry = (o: THREE.Object3D, y: number, spd = 12) => (o.rotation.y += (y - o.rotation.y) * f(spd));
    const rz = (o: THREE.Object3D, z: number, spd = 12) => (o.rotation.z += (z - o.rotation.z) * f(spd));
    let bodyY = 0, bodyX = 0, lean = 0, roll = 0, twist = 0, headX = 0, headY = 0, headZ = 0;
    let footL = 0, footR = 0;

    if (anim === 'drive') {
      rx(legL.current, -1.45); rx(legR.current, -1.45);
      rx(kneeL.current, 1.35); rx(kneeR.current, 1.35);
      // mãos no volante, virando de leve
      const steer = Math.sin(p * 0.7) * 0.08;
      rx(armL.current, -0.95); rx(armR.current, -0.95);
      rx(elbowL.current, -0.6); rx(elbowR.current, -0.6);
      rz(armL.current, 0.15 + steer); rz(armR.current, -0.15 + steer);
      bodyY = -0.35 + Math.sin(p * 3) * 0.006;
      headY = Math.sin(p * 0.3) * 0.15;
    } else if (anim === 'jump') {
      // impulso (pernas esticadas) e depois encolhe no ar
      const tuck = Math.min(1, Math.max(0, (t - 0.12) / 0.2));
      rx(legL.current, -0.25 - tuck * 0.75, 18); rx(kneeL.current, 0.2 + tuck * 1.3, 18);
      rx(legR.current, 0.1 - tuck * 0.35, 18); rx(kneeR.current, 0.15 + tuck * 0.75, 18);
      rx(armL.current, -2.4, 16); rx(armR.current, -2.2, 16);
      rz(armL.current, -0.35, 16); rz(armR.current, 0.35, 16);
      rx(elbowL.current, -0.3); rx(elbowR.current, -0.3);
      footL = 0.4; footR = 0.3;
      headX = -0.15;
    } else if (anim === 'wave') {
      rx(legL.current, 0); rx(legR.current, 0.05);
      rx(kneeL.current, 0.05); rx(kneeR.current, 0.12);
      rx(armL.current, 0.05); rx(elbowL.current, -0.15); rz(armL.current, -0.1);
      const w = Math.sin(t * 9);
      rx(armR.current, -2.75); rz(armR.current, 0.35 + w * 0.3);
      rx(elbowR.current, -0.45 + w * 0.25);
      roll = -0.05; headZ = 0.12; headY = 0.15;
    } else if (anim === 'celebrate') {
      // pulinhos com os braços para cima, alternando os punhos
      const hop = Math.abs(Math.sin(t * 7));
      bodyY = hop * 0.16;
      const pump = Math.sin(t * 14);
      rx(armL.current, -2.9 + pump * 0.25, 18); rx(armR.current, -2.9 - pump * 0.25, 18);
      rz(armL.current, -0.45, 18); rz(armR.current, 0.45, 18);
      rx(elbowL.current, -0.5 - pump * 0.3, 18); rx(elbowR.current, -0.5 + pump * 0.3, 18);
      rx(legL.current, -0.15 * hop, 18); rx(legR.current, -0.15 * hop, 18);
      rx(kneeL.current, 0.5 * (1 - hop), 18); rx(kneeR.current, 0.5 * (1 - hop), 18);
      footL = footR = hop * 0.3;
      headX = -0.25; twist = Math.sin(t * 7) * 0.12;
    } else if (moving) {
      const s = Math.sin(p);
      rx(legL.current, s * swing);
      rx(legR.current, -s * swing);
      // o joelho dobra quando a perna volta para a frente
      rx(kneeL.current, 0.08 + Math.max(0, Math.sin(p + 1.3)) * swing * 1.5);
      rx(kneeR.current, 0.08 + Math.max(0, Math.sin(p + 1.3 + Math.PI)) * swing * 1.5);
      // o pé rola: calcanhar na frente, ponta atrás
      footL = -s * swing * 0.5;
      footR = s * swing * 0.5;
      rx(armL.current, -s * swing * 0.85);
      rx(armR.current, s * swing * 0.85);
      rx(elbowL.current, -(anim === 'run' ? 1.15 : 0.25) - Math.max(0, -s) * swing * 0.45);
      rx(elbowR.current, -(anim === 'run' ? 1.15 : 0.25) - Math.max(0, s) * swing * 0.45);
      rz(armL.current, -0.1); rz(armR.current, 0.1);
      bodyY = Math.abs(Math.sin(p)) * (anim === 'run' ? 0.07 : 0.035);
      lean = anim === 'run' ? 0.2 : 0.05;
      roll = Math.sin(p) * (anim === 'run' ? 0.04 : 0.03); // balanço do quadril
      twist = Math.sin(p) * swing * 0.2;
      headY = -twist * 0.9; // a cabeça fica olhando para a frente
    } else {
      // parado: respira, troca o peso de perna e olha em volta de vez em quando
      const shift = Math.sin(p * 0.35);
      bodyX = shift * 0.015;
      roll = shift * 0.025;
      rx(legL.current, 0.02); rx(legR.current, -0.02);
      rx(kneeL.current, 0.05 + Math.max(0, -shift) * 0.12); rx(kneeR.current, 0.05 + Math.max(0, shift) * 0.12);
      rx(armL.current, 0.04 + Math.sin(p * 0.9) * 0.03); rx(armR.current, 0.04 + Math.sin(p * 0.9 + 1) * 0.03);
      rx(elbowL.current, -0.15); rx(elbowR.current, -0.15);
      rz(armL.current, -0.1 - shift * 0.02); rz(armR.current, 0.1 - shift * 0.02);
      const look = Math.sin(p * 0.21) * Math.sin(p * 0.13);
      headY = look * 0.55;
      headX = Math.sin(p * 0.17) * 0.06;
      headZ = -shift * 0.04;
    }
    // agachamento da aterrissagem
    if (landT.current > 0) {
      const l = Math.sin((landT.current / 0.22) * Math.PI);
      bodyY -= l * 0.09;
      kneeL.current.rotation.x += l * 0.5 * k;
      kneeR.current.rotation.x += l * 0.5 * k;
    }
    rx(footLRef.current, footL); rx(footRRef.current, footR);
    body.current.position.y += (bodyY - body.current.position.y) * k;
    body.current.position.x += (bodyX - body.current.position.x) * k;
    body.current.rotation.x += (lean - body.current.rotation.x) * k;
    rz(body.current, roll, 8);
    // respiração
    torso.current.scale.set(1, 1 + (moving ? 0 : Math.sin(p * 1.6) * 0.012), 1 + (moving ? 0 : Math.sin(p * 1.6) * 0.015));
    ry(torso.current, twist);
    rx(head.current, headX, 5);
    ry(head.current, headY, 5);
    rz(head.current, headZ, 5);
    root.current.visible = true;
  });

  const leg = (ref: React.RefObject<THREE.Group>, knee: React.RefObject<THREE.Group>, foot: React.RefObject<THREE.Group>, x: number) => (
    <group ref={ref} position={[x, 0.88, 0]}>
      <mesh geometry={G.thigh} material={pants} position={[0, -0.18, 0]} castShadow />
      {!longPants && <mesh geometry={G.hem} material={pants} position={[0, -0.27, 0]} />}
      <group ref={knee} position={[0, -0.38, 0]}>
        <mesh geometry={G.knee} material={longPants ? pants : skin} scale={[0.95, 0.9, 0.95]} />
        <mesh geometry={G.shin} material={longPants ? pants : skin} position={[0, -0.19, 0]} castShadow />
        <group ref={foot} position={[0, -0.4, 0]}>
          <mesh geometry={G.shoe} material={shoes} position={[0, -0.035, 0.045]} castShadow />
          <mesh geometry={G.sole} material={sole} position={[0, -0.075, 0.045]} scale={[1, 1, 1.75]} />
          <mesh geometry={G.lace} material={laces} position={[0, 0.012, 0.09]} rotation={[0.35, 0, 0]} />
        </group>
      </group>
    </group>
  );

  const arm = (ref: React.RefObject<THREE.Group>, elbow: React.RefObject<THREE.Group>, x: number, band: boolean) => (
    <group ref={ref} position={[x, 1.365, 0]}>
      <mesh geometry={G.shoulder} material={sleeve} castShadow />
      <mesh geometry={G.sleeve} material={sleeve} position={[0, -0.08, 0]} castShadow />
      <mesh geometry={G.band} material={cuff} position={[0, -0.155, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.35, 1.35, 0.8]} />
      <mesh geometry={G.upperArm} material={skin} position={[0, -0.14, 0]} />
      <group ref={elbow} position={[0, -0.28, 0]}>
        <mesh geometry={G.elbow} material={skin} />
        <mesh geometry={G.forearm} material={skin} position={[0, -0.12, 0]} castShadow />
        {band && acc && <mesh geometry={G.band} material={mat(acc.color, 0.4)} position={[0, -0.2, 0]} rotation={[Math.PI / 2, 0, 0]} />}
        <group position={[0, -0.28, 0]}>
          <mesh geometry={G.hand} material={skin} scale={[0.9, 1.15, 0.7]} />
          <mesh geometry={G.thumb} material={skin} position={[x > 0 ? -0.045 : 0.045, 0.01, 0.03]} rotation={[0.3, 0, x > 0 ? 0.6 : -0.6]} />
        </group>
      </group>
    </group>
  );

  return (
    <group ref={root}>
      <group ref={body}>
        {leg(legL, kneeL, footLRef, -0.095)}
        {leg(legR, kneeR, footRRef, 0.095)}
        <mesh geometry={G.pelvis} material={pants} position={[0, 0.94, 0]} scale={[0.97, 0.55, 0.78]} castShadow />
        <group ref={torso}>
          <mesh geometry={G.torso} material={shirt} castShadow />
          {arm(armL, elbowL, -0.205, true)}
          {arm(armR, elbowR, 0.205, false)}
          <mesh geometry={G.neck} material={skin} position={[0, 1.53, 0]} />
          {backpack && (
            <group position={[0, 1.2, -0.17]}>
              <mesh material={mat(backpack.color)} castShadow>
                <capsuleGeometry args={[0.13, 0.16, 4, 10]} />
              </mesh>
              <mesh material={mat(backpack.color2 ?? '#333')} position={[0, -0.08, -0.1]} scale={[1, 0.7, 0.5]}>
                <sphereGeometry args={[0.1, 10, 8]} />
              </mesh>
            </group>
          )}
        </group>
        <group ref={head} position={[0, 1.72, 0]}>
          <mesh geometry={G.head} material={skin} scale={[0.96, 1.04, 0.96]} castShadow />
          {/* queixo e bochechas suaves */}
          <mesh geometry={G.head} material={skin} position={[0, -0.075, 0.03]} scale={[0.66, 0.55, 0.6]} />
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} geometry={G.ear} material={skin} position={[x, 0, -0.01]} scale={[0.45, 0.95, 0.75]} />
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
                    <sphereGeometry args={[0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  </mesh>
                  <mesh material={mat(hat.color2 ?? hat.color)} position={[0, 0.0, 0.22]} scale={[1, 0.25, 1]}>
                    <cylinderGeometry args={[0.16, 0.16, 0.06, 16, 1, false, -Math.PI / 2, Math.PI]} />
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
      </group>
    </group>
  );
});
