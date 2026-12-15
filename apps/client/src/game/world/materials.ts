import * as THREE from 'three';

/** uniform global de "noite" (0 = dia, 1 = noite) usado por janelas e postes */
export const nightUniform = { value: 0 };
export const timeUniform = { value: 0 };

/**
 * Material de fachada com janelas procedurais calculadas em espaço de mundo:
 * funciona com qualquer tamanho de prédio instanciado sem esticar a textura.
 */
export function makeFacadeMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05, vertexColors: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        vWPos = wp.xyz;
        mat3 nm = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          nm = nm * mat3(instanceMatrix);
        #endif
        vWNormal = normalize(nm * normal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nfloat h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float isWall = 1.0 - step(0.9, abs(vWNormal.y));
        vec2 fc = abs(vWNormal.x) > 0.5 ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y);
        vec2 cell = fc / vec2(3.2, 3.4);
        vec2 f = fract(cell);
        float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.82) * step(2.2, vWPos.y) * isWall;
        float lit = step(0.55, h21(floor(cell) + floor(vWPos.xz / 40.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.3), win * 0.85);
        float ground = (1.0 - step(2.6, vWPos.y)) * isWall;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.7, ground);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.82, 0.5) * win * lit * uNight * 1.4;`,
      );
  };
  return mat;
}

/** Textura de calçadão com ondas pretas e brancas (padrão original desenhado em canvas). */
export function makeBoardwalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1c1c1c';
  for (let band = 0; band < 2; band++) {
    g.beginPath();
    const y0 = band * 64;
    g.moveTo(0, y0 + 64);
    for (let x = 0; x <= 256; x += 4) g.lineTo(x, y0 + 32 + Math.sin((x / 256) * Math.PI * 2) * 18);
    g.lineTo(256, y0 + 64);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function makeNoiseTexture(base: string, spots: string, size = 128, density = 0.25) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.fillStyle = spots;
  for (let i = 0; i < size * size * density * 0.05; i++) {
    g.globalAlpha = Math.random() * 0.35;
    g.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Água com ondas e reflexo do céu (shader próprio, leve para mobile). */
export function makeWaterMaterial(deep: string, shallow: string) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: timeUniform,
      uNight: nightUniform,
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uSky: { value: new THREE.Color('#9ad7ff') },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vW;
      varying float vWave;
      void main(){
        vec4 w = modelMatrix * vec4(position,1.0);
        float wave = sin(w.x*0.08 + uTime*1.2)*0.25 + sin(w.z*0.11 + uTime*0.9)*0.3 + sin((w.x+w.z)*0.3+uTime*2.0)*0.06;
        w.y += wave;
        vW = w.xyz; vWave = wave;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform float uNight; uniform float uTime;
      varying vec3 vW; varying float vWave;
      void main(){
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(v.y, 0.0), 3.0);
        vec3 col = mix(uShallow, uDeep, clamp(vWave*0.8+0.5,0.0,1.0));
        vec3 sky = mix(uSky, vec3(0.05,0.07,0.15), uNight);
        col = mix(col, sky, fres*0.7);
        float spark = pow(max(0.0, sin(vW.x*0.9+uTime*3.0)*sin(vW.z*0.7-uTime*2.0)), 18.0);
        col += spark * (1.0-uNight) * 0.6;
        col *= mix(1.0, 0.35, uNight);
        gl_FragColor = vec4(col, 0.92);
        #include <colorspace_fragment>
      }`,
  });
}
