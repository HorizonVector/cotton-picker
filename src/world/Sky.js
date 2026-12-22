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

/** Nuvole: ogni nuvola è un gruppo di sfere unite, base piatta, istanziate. */
export function createClouds(count = 24, seed = 3) {
  const rng = mulberry32(seed);
  const parts = [];
  const blobs = 9;
  for (let i = 0; i < blobs; i++) {
    const r = 10 + rng() * 9;
    const g = new THREE.IcosahedronGeometry(r, 3);
    const x = (i - blobs / 2) * 9 + (rng() - 0.5) * 6;
    const y = Math.sin((i / (blobs - 1)) * Math.PI) * 9 + rng() * 4;
    g.translate(x, y, (rng() - 0.5) * 12);
    parts.push(g);
  }
  // Vertici uniti → normali morbide: nuvole lisce, senza sfaccettature.
  const geo = mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return mergeVertices(g); }));
  // Base appiattita come i cumuli veri.
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < -2) pos.setY(i, -2 + (pos.getY(i) + 2) * 0.25);
  geo.computeVertexNormals();
  // Ombreggiatura "dipinta": bianco sopra, grigio-azzurro sotto (niente riflessi verdi dal suolo).
  const nrm = geo.attributes.normal;
  const col = [];
  const top = new THREE.Color(0xffffff), bottom = new THREE.Color(0xb9c9de), c = new THREE.Color();
  for (let i = 0; i < nrm.count; i++) {
    const t = THREE.MathUtils.smoothstep(nrm.getY(i), -0.4, 0.7);
    c.copy(bottom).lerp(top, t);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 380 + rng() * 650;
    const s = 0.7 + rng() * 1.3;
    m.compose(
      new THREE.Vector3(Math.cos(ang) * dist, 150 + rng() * 140, Math.sin(ang) * dist),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI),
      new THREE.Vector3(s, s * (0.75 + rng() * 0.3), s),
    );
    mesh.setMatrixAt(i, m);
  }
  mesh.frustumCulled = false;
  mesh.userData.total = count;
  return mesh;
}
