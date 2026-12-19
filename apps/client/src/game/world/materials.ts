import * as THREE from 'three';

/** uniform global de "noite" (0 = dia, 1 = noite) usado por janelas e postes */
export const nightUniform = { value: 0 };
export const timeUniform = { value: 0 };

/**
 * Material de fachada com janelas procedurais calculadas em espaço de mundo:
 * funciona com qualquer tamanho de prédio instanciado sem esticar a textura.
 */
/** direção do sol (atualizada pelo ambiente), usada pela água para o brilho do sol */
export const sunDirUniform = { value: new THREE.Vector3(0.3, 0.8, 0.4) };

/**
 * Material de fachada procedural calculado em espaço de mundo (funciona com qualquer
 * tamanho de prédio instanciado): janelas com moldura, varandas com guarda-corpo nos
 * prédios altos, venezianas coloridas nas casas, e lojas no térreo com vitrine e toldo
 * listrado. À noite, parte das janelas e as vitrines acendem.
 */
export function makeFacadeMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.05, vertexColors: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = nightUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nvarying vec3 vInst;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wp = vec4(transformed, 1.0);
        vInst = vec3(0.0, 10.0, 0.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          vInst = vec3(instanceMatrix[3].x, length(instanceMatrix[1].xyz), instanceMatrix[3].z);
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
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        varying vec3 vWPos;
        varying vec3 vWNormal;
        varying vec3 vInst;
        float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float box(vec2 f, vec2 a, vec2 b){ return step(a.x,f.x)*step(f.x,b.x)*step(a.y,f.y)*step(f.y,b.y); }`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float isWall = 1.0 - step(0.9, abs(vWNormal.y));
        float id = h21(floor(vInst.xz * 0.37));
        float tall = step(14.0, vInst.y);
        vec2 fc = abs(vWNormal.x) > 0.5 ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y);
        vec3 base = diffuseColor.rgb;
        // ---------- andares de cima ----------
        float upper = step(3.4, vWPos.y) * isWall;
        vec2 cell = vec2(fc.x / 3.2, (vWPos.y - 3.4) / 3.2);
        vec2 f = fract(cell);
        float frame = box(f, vec2(0.18, 0.26), vec2(0.82, 0.86));
        float win = box(f, vec2(0.22, 0.3), vec2(0.78, 0.82));
        float mullion = (1.0 - step(0.03, abs(f.x - 0.5))) * win;
        vec3 glass = mix(vec3(0.16, 0.22, 0.3), vec3(0.35, 0.5, 0.62), smoothstep(0.3, 0.82, f.y) * 0.6);
        vec3 col = base;
        col = mix(col, base * 1.25 + 0.08, frame * (1.0 - win) * upper); // moldura clara
        col = mix(col, glass, win * upper);
        col = mix(col, base * 0.6, mullion * upper * (1.0 - tall));
        // varandas nos prédios altos: laje clara + guarda-corpo escuro
        float slab = (1.0 - step(0.1, f.y)) * upper * tall * step(0.5, id + 0.2);
        float rail = step(0.1, f.y) * (1.0 - step(0.26, f.y)) * upper * tall * step(0.5, id + 0.2);
        float bars = step(0.5, fract(fc.x * 3.0));
        col = mix(col, vec3(0.92, 0.9, 0.86), slab);
        col = mix(col, mix(base * 0.45, vec3(0.75, 0.85, 0.9), 0.35), rail * (0.55 + 0.45 * bars));
        // venezianas coloridas nas casas
        vec3 shutterC = mix(vec3(0.1, 0.45, 0.4), vec3(0.75, 0.3, 0.2), step(0.5, id));
        float shutter = (box(f, vec2(0.08, 0.3), vec2(0.2, 0.82)) + box(f, vec2(0.8, 0.3), vec2(0.92, 0.82))) * upper * (1.0 - tall);
        col = mix(col, shutterC * (0.8 + 0.2 * step(0.5, fract(f.y * 10.0))), shutter);
        // ---------- térreo: loja com vitrine e toldo listrado ----------
        float shop = step(0.35, id) * isWall;
        float gf = (1.0 - step(3.4, vWPos.y)) * isWall;
        vec2 g = vec2(fract(fc.x / 5.0), vWPos.y);
        float vitrine = box(g, vec2(0.08, 0.25), vec2(0.62, 2.35)) * shop;
        float door = box(g, vec2(0.7, 0.0), vec2(0.92, 2.35)) * shop;
        vec3 awnA = mix(vec3(0.85, 0.2, 0.25), vec3(0.1, 0.55, 0.65), step(0.65, id));
        awnA = mix(awnA, vec3(0.95, 0.62, 0.1), step(0.82, id));
        float stripe = step(0.5, fract(fc.x * 1.1));
        float awn = (step(2.55, vWPos.y) * (1.0 - step(3.25, vWPos.y))) * shop;
        col = mix(col, base * 0.62, gf);
        col = mix(col, vec3(0.2, 0.28, 0.34) + 0.1 * smoothstep(0.25, 2.3, g.y), vitrine * gf);
        col = mix(col, vec3(0.32, 0.22, 0.14), door * gf);
        col = mix(col, mix(awnA, vec3(0.97), stripe), awn);
        // faixa escura entre térreo e primeiro andar
        col = mix(col, base * 0.5, (step(3.25, vWPos.y) * (1.0 - step(3.45, vWPos.y))) * isWall);
        diffuseColor.rgb = col;
        float lit = step(0.55, h21(floor(cell) + floor(vInst.xz * 0.1))) * win * upper;
        float shopLit = vitrine * gf;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float nl = smoothstep(0.35, 0.85, uNight);
        float warmth = h21(floor(cell) * 1.7 + vInst.xz);
        vec3 winC = mix(vec3(1.0, 0.72, 0.38), vec3(0.75, 0.85, 1.0), step(0.8, warmth));
        totalEmissiveRadiance += winC * lit * nl * (0.45 + 0.3 * warmth) * (0.75 + 0.25 * smoothstep(0.3, 0.82, f.y)) + vec3(1.0, 0.78, 0.5) * shopLit * nl * step(0.3, fract(id * 7.31)) * (0.18 + 0.2 * smoothstep(0.25, 2.3, g.y)) + vec3(0.12) * awn * nl;`,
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

/**
 * Água com ondas, reflexo do céu, brilho do sol e espuma na beira (shader próprio, leve para mobile).
 * shore: para o mar, a linha da praia em z; para a lagoa, o centro e o raio (espuma na margem).
 */
export function makeWaterMaterial(deep: string, shallow: string, shore: { z?: number; center?: [number, number]; r?: number } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: timeUniform,
      uNight: nightUniform,
      uSun: sunDirUniform,
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uSky: { value: new THREE.Color('#9ad7ff') },
      uShoreZ: { value: shore.z ?? -99999 },
      uLagoon: { value: new THREE.Vector3(shore.center?.[0] ?? 0, shore.center?.[1] ?? 0, shore.r ?? 0) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vW;
      varying float vWave;
      float waveH(vec2 p){
        return sin(p.x*0.08 + uTime*1.2)*0.25 + sin(p.y*0.11 + uTime*0.9)*0.3 + sin((p.x+p.y)*0.3+uTime*2.0)*0.06;
      }
      void main(){
        vec4 w = modelMatrix * vec4(position,1.0);
        float wave = waveH(w.xz);
        w.y += wave;
        vW = w.xyz; vWave = wave;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform float uNight; uniform float uTime;
      uniform vec3 uSun; uniform float uShoreZ; uniform vec3 uLagoon;
      varying vec3 vW; varying float vWave;
      float n2(vec2 p){ return sin(p.x)*sin(p.y); }
      void main(){
        // normal aproximada das ondas (derivadas analíticas + ondinhas finas)
        vec2 p = vW.xz;
        float dx = cos(p.x*0.08 + uTime*1.2)*0.02 + cos((p.x+p.y)*0.3+uTime*2.0)*0.018 + n2(p*1.7 + uTime*1.5)*0.05;
        float dz = cos(p.y*0.11 + uTime*0.9)*0.033 + cos((p.x+p.y)*0.3+uTime*2.0)*0.018 + n2(p.yx*1.9 - uTime*1.3)*0.05;
        vec3 nrm = normalize(vec3(-dx, 1.0, -dz));
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(nrm, v), 0.0), 3.0);
        // distância até a beira
        float shoreD = 999.0;
        if (uShoreZ > -9999.0) shoreD = vW.z - uShoreZ;
        if (uLagoon.z > 0.0) shoreD = uLagoon.z - length(vW.xz - uLagoon.xy);
        float shallowK = 1.0 - smoothstep(0.0, 45.0, shoreD);
        vec3 col = mix(uDeep, uShallow, clamp(vWave*0.8+0.5,0.0,1.0) * 0.6 + shallowK * 0.5);
        vec3 sky = mix(uSky, vec3(0.05,0.07,0.15), uNight);
        col = mix(col, sky, fres*0.65);
        // brilho do sol refletido
        vec3 sunD = normalize(uSun);
        vec3 hv = normalize(sunD + v);
        float spec = pow(max(dot(nrm, hv), 0.0), 140.0) * step(0.0, sunD.y);
        col += vec3(1.0, 0.92, 0.75) * spec * 1.6 * (1.0 - uNight);
        col += vec3(0.85, 0.9, 1.0) * pow(max(dot(nrm, normalize(-sunD * vec3(1.0,-1.0,1.0) + v)), 0.0), 220.0) * uNight * 0.6;
        // espuma: faixas que chegam na areia e bordinha branca
        float lines = smoothstep(0.75, 1.0, sin(shoreD * 0.45 + uTime * 1.8 + n2(p * 0.15) * 2.0));
        float foam = lines * (1.0 - smoothstep(0.0, 22.0, shoreD)) + (1.0 - smoothstep(0.0, 3.5, shoreD + sin(p.x * 0.2 + uTime) * 1.2));
        foam *= 0.6 + 0.4 * n2(p * 2.3 + uTime);
        col = mix(col, vec3(0.95, 0.98, 1.0) * mix(1.0, 0.4, uNight), clamp(foam, 0.0, 1.0) * 0.85);
        col *= mix(1.0, 0.4, uNight);
        gl_FragColor = vec4(col, mix(0.9, 0.97, clamp(foam, 0.0, 1.0)));
        #include <colorspace_fragment>
      }`,
  });
}
