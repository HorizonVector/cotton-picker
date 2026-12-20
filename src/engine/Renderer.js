/**
 * Renderer – incapsula WebGLRenderer e applica le impostazioni grafiche.
 *
 * Qualità (effetti concreti):
 *  - Basso: niente ombre, render scale 0.7, nebbia vicina, niente erba decorativa, luce semplificata.
 *  - Medio: ombre PCF 1024px, render scale 1.0, nebbia media, erba ridotta.
 *  - Alto:  ombre PCF morbide (raggio 4) 2048px, render scale fino a devicePixelRatio (max 2),
 *           nebbia lontana, tutta l'erba, luce di riempimento extra.
 * Risoluzione: "native" usa la dimensione della finestra; altrimenti il frame
 * viene renderizzato alla risoluzione scelta e scalato a tutto schermo via CSS.
 */
import * as THREE from 'three';
import { parseResolution } from '../logic/Settings.js';

export const QUALITY_PRESETS = {
  low:    { shadows: false, shadowMap: 512,  shadowType: THREE.BasicShadowMap, shadowRadius: 1, scale: 0.7, fogFar: 110, grass: 0,   fill: false },
  medium: { shadows: true,  shadowMap: 1024, shadowType: THREE.PCFShadowMap, shadowRadius: 1, scale: 1.0, fogFar: 190, grass: 0.5, fill: false },
  high:   { shadows: true,  shadowMap: 2048, shadowType: THREE.PCFShadowMap, shadowRadius: 4, scale: 2.0, fogFar: 300, grass: 1,   fill: true },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.preset = QUALITY_PRESETS.medium;
    this.resolution = 'native';
    this.onResize = null; // callback(aspect)
    this._resizeHandler = () => this.resize();
    window.addEventListener('resize', this._resizeHandler);
  }

  /** Applica qualità e risoluzione. `scene` serve per aggiornare materiali/nebbia/luci. */
  apply(settings, world) {
    this.preset = QUALITY_PRESETS[settings.quality] || QUALITY_PRESETS.medium;
    this.resolution = settings.resolution;
    const p = this.preset;
    const r = this.renderer;
    const typeChanged = r.shadowMap.type !== p.shadowType || r.shadowMap.enabled !== p.shadows;
    r.shadowMap.enabled = p.shadows;
    r.shadowMap.type = p.shadowType;
    world?.applyQuality(p);
    // Cambiare il tipo di ombre richiede di ricompilare gli shader.
    if (typeChanged && world) {
      world.scene.traverse((o) => {
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach((m) => (m.needsUpdate = true));
      });
    }
    this.resize();
  }

  /** Dimensiona il buffer di disegno. Non blocca l'input: è solo un ridimensionamento del canvas. */
  resize() {
    const fixed = parseResolution(this.resolution);
    const p = this.preset;
    let w, h, ratio;
    if (fixed) {
      w = fixed.width; h = fixed.height;
      ratio = Math.min(p.scale, 1); // a risoluzione fissa non si sovracampiona
    } else {
      w = window.innerWidth; h = window.innerHeight;
      ratio = Math.min(p.scale, window.devicePixelRatio || 1);
    }
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false); // false: il CSS (100% x 100%) scala il canvas
    this.drawWidth = Math.round(w * ratio);
    this.drawHeight = Math.round(h * ratio);
    this.onResize?.(w / h);
  }

  render(scene, camera) {
    this.renderer.render(scene, camera);
  }
}
