/**
 * Sky – cielo a gradiente con alone del sole e nuvole stilizzate "a batuffolo".
 * Il cielo serve anche come sorgente per la mappa d'ambiente (riflessi/IBL)
 * nelle qualità Media e Alta.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../logic/random.js';

export const SKY_ZENITH = new THREE.Color(0x2f86e8);
export const SKY_HORIZON = new THREE.Color(0xcfeeff);
export const SUN_DIR = new THREE.Vector3(0.45, 0.62, 0.32).normalize();

export function createSkyDome(radius = 1400) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: SKY_ZENITH.clone() },
      uHorizon: { value: SKY_HORIZON.clone() },
      uSunDir: { value: SUN_DIR.clone() },
      uMoonDir: { value: SUN_DIR.clone().negate() },
      uNight: { value: 0 },
      uGlow: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * p;
        gl_Position.z = gl_Position.w; // sempre sullo sfondo
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunDir; uniform vec3 uMoonDir;
      uniform float uNight; uniform float uGlow;
      varying vec3 vDir;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.5));
        // Fascia chiara vicino all'orizzonte (di giorno).
        col = mix(col, vec3(1.0, 0.97, 0.9), pow(1.0 - h, 12.0) * 0.3 * (1.0 - uNight));
        vec3 sd = normalize(uSunDir);
        float s = max(dot(d, sd), 0.0);
        // Alba/tramonto: bagliore arancio-rosa nella direzione del sole, basso sull'orizzonte.
        float az = max(dot(normalize(d.xz + 1e-4), normalize(sd.xz + 1e-4)), 0.0);
        col += vec3(1.0, 0.45, 0.2) * uGlow * pow(az, 3.0) * pow(1.0 - h, 5.0) * 0.9;
        col += vec3(1.0, 0.6, 0.75) * uGlow * pow(1.0 - h, 3.0) * 0.12;
        // Disco del sole ben visibile + alone.
        float sunVis = smoothstep(-0.08, 0.02, sd.y);
        float disc = smoothstep(0.99875, 0.999, s);
        vec3 sunCol = mix(vec3(1.0, 0.28, 0.12), vec3(1.0, 0.97, 0.88), smoothstep(0.32, 0.6, sd.y));
        // Alone arancio morbido + disco rosso pieno (non bruciato dal tone mapping).
        col += sunCol * sunVis * (pow(s, 300.0) * 0.35 + pow(s, 40.0) * 0.3 + pow(s, 6.0) * 0.12);
        vec3 discCol = mix(vec3(0.92, 0.08, 0.03), vec3(1.0, 0.97, 0.88), smoothstep(0.32, 0.6, sd.y));
        float core = smoothstep(0.9991, 0.9999, s); // centro un po' più chiaro
        col = mix(col, discCol * (0.85 + core * 0.45) + vec3(0.15, 0.06, 0.0) * core, disc * sunVis);
        // Stelle e luna di notte.
        if (uNight > 0.01) {
          vec3 g = floor(d * 380.0);
          float st = hash(g);
          float twinkle = step(0.9965, st) * (0.6 + 0.4 * hash(g + 3.1));
          col += vec3(0.9, 0.95, 1.0) * twinkle * uNight * uNight * smoothstep(0.02, 0.25, d.y) * 1.4;
          float m = max(dot(d, normalize(uMoonDir)), 0.0);
          float moon = smoothstep(0.99935, 0.9996, m);
          col += vec3(0.92, 0.95, 1.0) * uNight * (moon * 2.2 + pow(m, 300.0) * 0.4 + pow(m, 20.0) * 0.06);
        }
        if (d.y < 0.0) col = mix(uHorizon, uHorizon * 0.9, min(-d.y * 4.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

/** Applica lo stato del ciclo giorno/notte al cielo. */
export function updateSkyDome(dome, cycle) {
  const u = dome.material.uniforms;
  u.uZenith.value.copy(cycle.zenith);
  u.uHorizon.value.copy(cycle.horizon);
  u.uSunDir.value.copy(cycle.sunDir);
  u.uMoonDir.value.copy(cycle.moonDir);
  u.uNight.value = cycle.night;
  u.uGlow.value = cycle.sunGlow;
}

/** Texture di un "batuffolo" morbido: tanti cerchi sfumati con bordo irregolare. */
function puffTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rng = mulberry32(77);
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2, d = Math.pow(rng(), 0.8) * S * 0.25;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.85;
    const r = S * (0.1 + rng() * 0.14);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.75)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/**
 * Nuvole "di zucchero filato" (v0.7): ogni nuvola è un ammasso di decine di
 * batuffoli morbidi sempre rivolti alla camera, bianchissimi in alto e appena
 * azzurro-rosati sotto, più luminosi dal lato del sole. Niente sfere.
 * `count` nuvole; i batuffoli sono istanze ordinate per nuvola.
 */
export function createClouds(count = 24, seed = 3) {
  const rng = mulberry32(seed);
  const centers = [], sizes = [], shades = [], tints = [];
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 320 + rng() * 620;
    const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist, cy = 150 + rng() * 130;
    const W = 120 + rng() * 140, H = 45 + rng() * 40;
    const rot = rng() * Math.PI;
    // Qualche nuvola appena rosata, altre appena azzurrine: zucchero filato.
    const tint = rng() < 0.35 ? [1.0, 0.93, 0.97] : rng() < 0.5 ? [0.95, 0.97, 1.0] : [1, 1, 1];
    const puffs = 50 + Math.floor(rng() * 30);
    for (let k = 0; k < puffs; k++) {
      // Distribuzione a cumulo: base larga e piatta, cupole in alto al centro.
      const u = (rng() * 2 - 1), v = (rng() * 2 - 1) * 0.55;
      const along = u * W * 0.5, across = v * W * 0.35;
      const dome = Math.cos(u * Math.PI * 0.5) * (0.5 + 0.5 * Math.cos(v * Math.PI * 0.5));
      const y = rng() * H * dome;
      const x = cx + Math.cos(rot) * along - Math.sin(rot) * across;
      const z = cz + Math.sin(rot) * along + Math.cos(rot) * across;
      centers.push(x, cy + y, z);
      sizes.push((30 + rng() * 30) * (0.7 + dome * 0.6));
      shades.push(Math.min(1, y / H + 0.15));
      tints.push(...tint);
    }
  }
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(sizes), 1));
  geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(new Float32Array(shades), 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tints), 3));
  geo.instanceCount = sizes.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uMap: { value: puffTexture() },
      uColor: { value: new THREE.Color(0xffffff) },
      uSunDir: { value: SUN_DIR.clone() },
      uRot: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter; attribute float aSize; attribute float aShade; attribute vec3 aTint;
      uniform float uRot; uniform vec3 uSunDir;
      varying vec2 vUv; varying float vShade; varying vec3 vTint; varying float vSun;
      void main() {
        float c = cos(uRot), s = sin(uRot);
        vec3 ctr = vec3(c * aCenter.x - s * aCenter.z, aCenter.y, s * aCenter.x + c * aCenter.z);
        vec4 mv = modelViewMatrix * vec4(ctr, 1.0);
        mv.xy += position.xy * aSize;           // sempre rivolto alla camera
        gl_Position = projectionMatrix * mv;
        vUv = uv; vShade = aShade; vTint = aTint;
        vSun = max(dot(normalize(ctr), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uColor;
      varying vec2 vUv; varying float vShade; varying vec3 vTint; varying float vSun;
      void main() {
        float a = texture2D(uMap, vUv).a;
        if (a < 0.01) discard;
        // Bianco luminoso in alto, azzurro-lilla morbido alla base.
        float k = clamp(vShade + (vUv.y - 0.5) * 0.5, 0.0, 1.0);
        vec3 base = mix(vec3(0.74, 0.80, 0.93), vec3(1.0), smoothstep(0.05, 0.75, k));
        base *= vTint * (0.96 + vSun * 0.06);
        gl_FragColor = vec4(base * uColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  mesh.userData.total = sizes.length;
  // Compatibilità con il resto del mondo (densità per qualità e colore).
  Object.defineProperty(mesh, 'count', { get: () => geo.instanceCount, set: (v) => { geo.instanceCount = v; } });
  mat.color = mat.uniforms.uColor.value;
  return mesh;
}
