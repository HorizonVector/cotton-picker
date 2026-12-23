/**
 * Grass – erbetta leggera che ondeggia col vento e si piega al passaggio del giocatore.
 *
 * Tecnica: un "tappeto" di N fili d'erba (InstancedMesh) che segue il giocatore.
 * Nel vertex shader ogni filo viene riportato alla copia più vicina al giocatore
 * di una griglia periodica (wrap): la posizione nel mondo resta stabile mentre
 * cammini, e i fili lontani sfumano. Una maschera (cotta insieme al terreno)
 * toglie l'erba dalla piazza; una texture di altezze la posa sulle colline.
 * Fisica "finta" ma convincente: i fili entro ~1 m dal giocatore vengono spinti
 * via e schiacciati, poi tornano su quando ti allontani.
 */
import * as THREE from 'three';
import { mulberry32 } from '../logic/random.js';
import { GROUND_HALF } from './Terrain.js';

const BLADE_H = 0.4; // v0.5: erba più alta e più visibile

function bladeGeometry() {
  // Filo affusolato a 3 segmenti, con colore più scuro alla base.
  const segs = 3, w = 0.045;
  const pos = [], col = [], nor = [], idx = [];
  const base = new THREE.Color(0x3f8a2a), tip = new THREE.Color(0xb4ea6a), c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const hw = (w / 2) * (1 - t * 0.85);
    const bend = t * t * 0.05;
    pos.push(-hw, t * BLADE_H, bend, hw, t * BLADE_H, bend);
    c.copy(base).lerp(tip, t);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    nor.push(0, 1, 0.2, 0, 1, 0.2);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(scene, maxBlades = 160000) {
    this.uniforms = {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector2() },
      uPlayer: { value: new THREE.Vector2(9999, 9999) },
      uTile: { value: 40 },
      uMask: { value: null },
      uHeight: { value: null },
      uGroundHalf: { value: GROUND_HALF },
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime; uniform vec2 uCenter; uniform vec2 uPlayer; uniform float uTile;
          uniform sampler2D uMask; uniform sampler2D uHeight; uniform float uGroundHalf;`)
        .replace('#include <project_vertex>', `
          vec4 instRoot = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // Copia del filo più vicina al centro (giocatore): posizione stabile nel mondo.
          vec2 wp = instRoot.xz + uTile * floor((uCenter - instRoot.xz) / uTile + 0.5);
          vec2 muv = vec2((wp.x + uGroundHalf) / (2.0 * uGroundHalf), 1.0 - (wp.y + uGroundHalf) / (2.0 * uGroundHalf));
          float inside = step(abs(wp.x), uGroundHalf - 1.0) * step(abs(wp.y), uGroundHalf - 1.0);
          float mask = texture2D(uMask, muv).r * inside;
          float fade = 1.0 - smoothstep(uTile * 0.32, uTile * 0.5, length(wp - uCenter));
          float clump = 0.75 + 0.35 * sin(wp.x * 0.9 + sin(wp.y * 0.7) * 2.0) * sin(wp.y * 1.1 + wp.x * 0.3);
          float h = mask * fade * clump;
          vec3 local = (instanceMatrix * vec4(transformed, 1.0)).xyz - instRoot.xyz;
          float hy = clamp(transformed.y / ${BLADE_H.toFixed(3)}, 0.0, 1.0);
          // Vento: onde che attraversano il prato.
          float gust = sin(uTime * 1.6 + wp.x * 0.35 + wp.y * 0.21) * 0.5 + sin(uTime * 2.7 + wp.y * 0.6) * 0.25;
          vec2 wind = vec2(gust, gust * 0.6) * 0.09 * hy * hy;
          // Piegatura al passaggio del giocatore.
          vec2 dv = wp - uPlayer;
          float dd = length(dv);
          float push = 1.0 - smoothstep(0.2, 1.15, dd);
          vec2 pdir = dd > 0.001 ? dv / dd : vec2(0.0);
          vec2 bendXZ = pdir * push * 0.32 * hy;
          local.y *= h * (1.0 - push * 0.6 * hy);
          local.xz *= max(h, 0.0001);
          float gy = texture2D(uHeight, muv).r;
          vec3 worldPos = vec3(wp.x, gy, wp.y) + local + vec3(wind.x + bendXZ.x, 0.0, wind.y + bendXZ.y) * h;
          vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        `);
    };
    this.material = mat;
    this.mesh = new THREE.InstancedMesh(bladeGeometry(), mat, maxBlades);
    this.mesh.frustumCulled = false;
    this.maxBlades = maxBlades;
    this._fill(40);
    scene.add(this.mesh);
  }

  /** Distribuisce i fili su una piastrella quadrata di lato `tile`. */
  _fill(tile) {
    const rng = mulberry32(31);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.maxBlades; i++) {
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      const k = 0.55 + rng() * 0.8;
      m.compose(p.set((rng() - 0.5) * tile, 0, (rng() - 0.5) * tile), q, s.set(1, k, 1));
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.uniforms.uTile.value = tile;
  }

  setHeight(tex) {
    this.uniforms.uHeight.value = tex;
  }

  setMask(tex) {
    this.uniforms.uMask.value = tex;
  }

  /** Densità per qualità: numero di fili e dimensione del tappeto. */
  setQuality({ grassBlades, grassTile }) {
    this.mesh.count = Math.min(grassBlades, this.maxBlades);
    this.mesh.visible = grassBlades > 0;
    if (this.uniforms.uTile.value !== grassTile) this._fill(grassTile);
  }

  update(time, center, player) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCenter.value.set(center.x, center.z);
    if (player) this.uniforms.uPlayer.value.set(player.x, player.z);
    else this.uniforms.uPlayer.value.set(9999, 9999);
  }
}
