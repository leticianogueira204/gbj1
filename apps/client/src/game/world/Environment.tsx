/**
 * Céu dinâmico, ciclo de dia e noite, iluminação, neblina e chuva.
 */
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { emitFx } from './Effects';
import { useFrame, useThree } from '@react-three/fiber';
import { useGame, local } from '../../state/store';
import { PROFILES } from '../../lib/quality';
import { nightUniform, timeUniform, sunDirUniform } from './materials';

const SKY_DAY = new THREE.Color('#7ec8f0');
const SKY_SUNSET = new THREE.Color('#ff8a5c');
const SKY_SUNSET_TOP = new THREE.Color('#5b3a9c');
const SKY_NIGHT = new THREE.Color('#0b1030');
const SKY_RAIN = new THREE.Color('#7d8a96');
const WARM = new THREE.Color('#ffb98a');
const NIGHT_TINT = new THREE.Color('#6f7fd6');

function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() }, uNight: nightUniform, uSunDir: { value: new THREE.Vector3() } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uBottom; uniform float uNight; uniform vec3 uSunDir; varying vec3 vDir;
          float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
          void main(){
            float t = clamp(vDir.y*1.4+0.2, 0.0, 1.0);
            vec3 col = mix(uBottom, uTop, t);
            float sun = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 400.0);
            float glow = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 8.0);
            col += vec3(1.0,0.9,0.6) * (sun*2.0 + glow*0.25) * (1.0 - uNight);
            float moon = pow(max(dot(vDir, -normalize(uSunDir)), 0.0), 900.0);
            col += vec3(0.9,0.95,1.0) * moon * uNight * 2.0;
            vec3 cell = floor(vDir*300.0);
            float star = step(0.997, h(cell)) * uNight * step(0.05, vDir.y);
            col += star;
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(({ camera }) => {
    ref.current.position.copy(camera.position);
    // a cúpula precisa ficar dentro do plano de corte da câmera
    ref.current.scale.setScalar(Math.min(900, (camera as THREE.PerspectiveCamera).far * 0.9) / 900);
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-1}>
      <sphereGeometry args={[900, 24, 16]} />
    </mesh>
  );
}

function Rain({ count }: { count: number }) {
  const ref = useRef<THREE.LineSegments>(null!);
  const splashAcc = useRef(0);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const arr = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 80, y = Math.random() * 40, z = (Math.random() - 0.5) * 80;
      arr.set([x, y, z, x + 0.05, y - 0.9, z], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, [count]);
  useFrame((_, dt) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const a = pos.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const o = i * 6;
      a[o + 1] -= 40 * dt;
      a[o + 4] -= 40 * dt;
      if (a[o + 4] < 0) {
        a[o + 1] += 40;
        a[o + 4] += 40;
      }
    }
    pos.needsUpdate = true;
    ref.current.position.set(local.x, local.y - 5, local.z);
    // respingos (anéis) no chão perto do jogador
    splashAcc.current += dt * Math.min(70, count / 60);
    while (splashAcc.current > 1) {
      splashAcc.current -= 1;
      const a = Math.random() * Math.PI * 2, d = 1.5 + Math.random() * 16;
      emitFx('splash', local.x + Math.cos(a) * d, Math.max(0.05, local.y - 0.85), local.z + Math.sin(a) * d, 1);
    }
  });
  return (
    <lineSegments ref={ref} geometry={geo}>
      <lineBasicMaterial color="#cfe3ff" transparent opacity={0.45} />
    </lineSegments>
  );
}

export function Environment() {
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const amb = useRef<THREE.AmbientLight>(null!);
  const { scene } = useThree();
  const quality = useGame((s) => s.settings.quality);
  const weather = useGame((s) => s.forcedWeather ?? s.weather);
  const interior = useGame((s) => s.interior);
  const prof = PROFILES[quality];
  const fog = useMemo(() => new THREE.Fog('#9ad7ff', 60, prof.viewDistance), [prof.viewDistance]);
  const target = useMemo(() => new THREE.Object3D(), []);
  const skyMat = useRef<THREE.ShaderMaterial | null>(null);
  const smooth = useRef(useGame.getState().timeOfDay);

  scene.fog = interior ? null : fog;

  useFrame(({ clock, scene: sc }, dt) => {
    timeUniform.value = clock.elapsedTime;
    // suaviza o relógio vindo do servidor
    const targetT = useGame.getState().timeOfDay;
    let diff = targetT - smooth.current;
    if (diff < -12) diff += 24;
    if (diff > 12) diff -= 24;
    smooth.current = (smooth.current + diff * Math.min(1, dt * 2) + 24) % 24;
    const t = smooth.current;
    const ang = ((t - 6) / 24) * Math.PI * 2; // nasce às 6h
    const sunDir = new THREE.Vector3(Math.cos(ang) * 0.6, Math.sin(ang), 0.45).normalize();
    const elev = sunDir.y;
    const night = THREE.MathUtils.clamp(1 - (elev + 0.1) / 0.3, 0, 1);
    nightUniform.value = night;
    const sunset = THREE.MathUtils.clamp(1 - Math.abs(elev - 0.08) / 0.25, 0, 1) * (1 - night);
    const rain = weather === 'rain' || weather === 'storm' ? 1 : weather === 'clouds' ? 0.4 : 0;

    // pôr do sol colorido: topo arroxeado, horizonte laranja-rosado
    const top = SKY_DAY.clone().lerp(SKY_SUNSET_TOP, sunset * 0.75).lerp(SKY_NIGHT, night).lerp(SKY_RAIN, rain * 0.6 * (1 - night));
    const bottom = top.clone().lerp(new THREE.Color('#dfefff'), (1 - night) * (1 - sunset) * 0.3).lerp(SKY_SUNSET, sunset * 0.85 * (1 - rain * 0.7)).lerp(new THREE.Color('#2a1d4a'), night * 0.5);
    if (!skyMat.current) sc.traverse((o) => { if ((o as THREE.Mesh).material instanceof THREE.ShaderMaterial && ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uTop) skyMat.current = (o as THREE.Mesh).material as THREE.ShaderMaterial; });
    if (skyMat.current) {
      skyMat.current.uniforms.uTop.value.copy(top);
      skyMat.current.uniforms.uBottom.value.copy(bottom);
      skyMat.current.uniforms.uSunDir.value.copy(sunDir);
    }
    fog.color.copy(bottom);
    fog.far = prof.viewDistance * (1 - rain * 0.35);

    sunDirUniform.value.copy(sunDir);
    const lightDir = elev > -0.05 ? sunDir : sunDir.clone().negate(); // lua à noite
    sun.current.position.set(local.x + lightDir.x * 120, local.y + Math.max(0.15, lightDir.y) * 120, local.z + lightDir.z * 120);
    target.position.set(local.x, local.y, local.z);
    sun.current.target = target;
    sun.current.intensity = interior ? 0 : (elev > 0 ? 2.6 * Math.min(1, elev * 3) : 0.35) * (1 - rain * 0.6);
    sun.current.color.set(elev > 0 ? '#fff4e0' : '#9fb4ff').lerp(new THREE.Color('#ff9a5a'), sunset);
    hemi.current.intensity = interior ? 0.6 : 0.25 + (1 - night) * 0.6;
    // luz ambiente esquenta no fim da tarde e fica azulada à noite
    hemi.current.color.set('#cfe8ff').lerp(WARM, sunset * 0.6).lerp(NIGHT_TINT, night * 0.7);
    amb.current.intensity = interior ? 0.7 : 0.12 + (1 - night) * 0.15;
  });

  return (
    <>
      <SkyDome />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        castShadow={prof.shadows}
        shadow-mapSize={[prof.shadowMapSize, prof.shadowMapSize]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={300}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-radius={prof.level === 'high' ? 4 : 2.5}
      />
      <hemisphereLight ref={hemi} args={['#cfe8ff', '#8a7a5a', 0.6]} />
      <ambientLight ref={amb} intensity={0.2} />
      {(weather === 'rain' || weather === 'storm') && !interior && <Rain count={prof.rainDrops} />}
    </>
  );
}
