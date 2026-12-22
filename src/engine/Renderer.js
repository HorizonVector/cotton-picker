/**
 * Renderer – incapsula WebGLRenderer, post-processing e impostazioni grafiche.
 *
 * Qualità (effetti concreti):
 *  - Basso: niente ombre, risoluzione interna 75%, batuffoli semplificati, poca erba,
 *           meno alberi e nuvole, niente riflessi d'ambiente, niente post-processing.
 *  - Medio: ombre 2048px, riflessi del cielo (IBL), erba media, batuffoli dettagliati
 *           vicino al giocatore, correzione colore (saturazione, contrasto, vignetta).
 *  - Alto:  ombre 4096px morbide anche delle piante, densità di pixel fino a 2×,
 *           erba fitta, tutti gli alberi e le nuvole, luci dei lampioni,
 *           bloom (bagliore) + correzione colore.
 * Risoluzione: "native" usa la finestra; altrimenti il frame è renderizzato alla
 * risoluzione scelta e scalato a tutto schermo via CSS.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { parseResolution } from '../logic/Settings.js';

export const QUALITY_PRESETS = {
  low: {
    shadows: false, shadowMap: 1024, shadowRadius: 1, shadowExtent: 30, scale: 0.75, fogDensity: 0.0024,
    grassBlades: 40000, grassTile: 28, trees: 0.35, clouds: 0.4, envMap: false, fill: false,
    plantDetail: 'low', plantLod: 0, plantMid: 20, plantFar: 75, plantShadows: false, groundTexture: 2048, pointLights: false, post: 'none',
  },
  medium: {
    shadows: true, shadowMap: 2048, shadowRadius: 2, shadowExtent: 38, scale: 1.0, fogDensity: 0.0017,
    grassBlades: 80000, grassTile: 38, trees: 0.7, clouds: 0.75, envMap: true, fill: true,
    plantDetail: 'high', plantLod: 10, plantMid: 28, plantFar: 115, plantShadows: false, groundTexture: 4096, pointLights: true, post: 'grade',
  },
  high: {
    shadows: true, shadowMap: 4096, shadowRadius: 3, shadowExtent: 48, scale: 2.0, fogDensity: 0.0013,
    grassBlades: 160000, grassTile: 50, trees: 1, clouds: 1, envMap: true, fill: true,
    plantDetail: 'high', plantLod: 13, plantMid: 36, plantFar: 145, plantShadows: true, groundTexture: 4096, pointLights: true, post: 'full',
  },
};

/** Correzione colore finale: saturazione, contrasto, calore e vignetta (stile cartoon brillante). */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.36 }, // colori accesi e saturi (v0.5)
    uContrast: { value: 1.06 },
    uVignette: { value: 0.28 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSaturation; uniform float uContrast; uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, uSaturation);
      c.rgb = (c.rgb - 0.5) * uContrast + 0.5;
      c.rgb *= vec3(1.02, 1.0, 0.97);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - dot(d, d) * uVignette * 1.6;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
    }`,
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.preset = QUALITY_PRESETS.medium;
    this.resolution = 'native';
    this.onResize = null; // callback(aspect)
    this.composer = null;
    window.addEventListener('resize', () => this.resize());
  }

  _buildComposer(scene, camera) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(this.renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.18, 0.5, 0.97);
    composer.addPass(this.bloomPass);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GradeShader));
    this.composer = composer;
  }

  /** Applica qualità e risoluzione. */
  apply(settings, world, camera) {
    this.preset = QUALITY_PRESETS[settings.quality] || QUALITY_PRESETS.medium;
    this.resolution = settings.resolution;
    const p = this.preset;
    const r = this.renderer;
    const changed = r.shadowMap.enabled !== p.shadows;
    r.shadowMap.enabled = p.shadows;
    // Senza post-processing (qualità bassa) la saturazione la fa il browser.
    r.domElement.style.filter = p.post === 'none' ? 'saturate(1.35)' : '';
    if (world) {
      if (!world.envMap) world.initEnvironment(r);
      world.applyQuality(p);
      if (p.post !== 'none' && !this.composer) this._buildComposer(world.scene, camera);
      // Abilitare/disabilitare le ombre richiede di ricompilare gli shader.
      if (changed) world.scene.traverse((o) => {
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach((m) => (m.needsUpdate = true));
      });
    }
    if (this.bloomPass) this.bloomPass.enabled = p.post === 'full';
    this.resize();
  }

  /** Dimensiona il buffer di disegno. Non blocca l'input: è solo un ridimensionamento del canvas. */
  resize() {
    const fixed = parseResolution(this.resolution);
    const p = this.preset;
    let w, h, ratio;
    if (fixed) {
      w = fixed.width; h = fixed.height;
      ratio = Math.min(p.scale, 1);
    } else {
      w = window.innerWidth; h = window.innerHeight;
      ratio = Math.min(p.scale, window.devicePixelRatio || 1);
    }
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false); // false: il CSS (100% x 100%) scala il canvas
    if (this.composer) {
      this.composer.setPixelRatio(ratio);
      this.composer.setSize(w, h);
    }
    this.onResize?.(w / h);
  }

  render(scene, camera) {
    if (this.composer && this.preset.post !== 'none') this.composer.render();
    else this.renderer.render(scene, camera);
  }
}
