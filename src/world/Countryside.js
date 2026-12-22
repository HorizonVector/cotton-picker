/**
 * Countryside – fattorie sparse nella campagna attorno al campo di cotone:
 * fienili rossi, silos, casette, mulini a vento (con pale che girano) e
 * rotoballe. Riempiono la fascia tra il campo e le montagne, così guardando
 * l'orizzonte non c'è più il "vuoto".
 */
import * as THREE from 'three';
import { mergeStatic } from './mergeStatic.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from '../logic/random.js';
import { terrainHeight, softFog, GROUND_HALF, LAKE } from './Terrain.js';
import { makePlanksTexture, makeRoofTilesTexture } from './textures.js';

const fogged = (m) => softFog(m, 0.6);

function mats() {
  return {
    barn: fogged(new THREE.MeshStandardMaterial({ map: makePlanksTexture('#b23a2a', 10, [3, 1], 8), roughness: 0.85 })),
    roofDark: fogged(new THREE.MeshStandardMaterial({ color: 0x4a4f57, roughness: 0.7, metalness: 0.2 })),
    roofTiles: fogged(new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([3, 2], 9), roughness: 0.75 })),
    white: fogged(new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.8 })),
    wall: fogged(new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.9 })),
    metal: fogged(new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.35, metalness: 0.7 })),
    wood: fogged(new THREE.MeshStandardMaterial({ map: makePlanksTexture('#7a4a28', 4, [1, 2], 9), roughness: 0.85 })),
    hay: fogged(new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 1 })),
    window: fogged(new THREE.MeshStandardMaterial({ color: 0x2b3f55, emissive: 0xffc46a, emissiveIntensity: 0, roughness: 0.2 })),
  };
}

function add(parent, geo, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Tetto a capanna come prisma (due falde + timpani chiusi). */
function gableRoof(w, d, h, overhang = 0.4) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2 - overhang, 0);
  shape.lineTo(d / 2 + overhang, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: w + overhang * 2, bevelEnabled: false });
  g.translate(0, 0, -(w + overhang * 2) / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

function barn(M) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(12, 6, 8, 2, 0.08), M.barn, 0, 3, 0);
  add(g, gableRoof(12, 8, 4.2, 0.5), M.roofDark, 0, 6, 0);
  // Portone con croce bianca.
  add(g, new THREE.BoxGeometry(0.1, 4.2, 3.6), M.white, 6.02, 2.1, 0);
  add(g, new THREE.BoxGeometry(0.12, 3.8, 3.2), M.barn, 6.05, 2.1, 0);
  for (const s of [-1, 1]) {
    const bar = add(g, new THREE.BoxGeometry(0.14, 4.9, 0.22), M.white, 6.08, 2.1, 0);
    bar.rotation.x = s * 0.7;
  }
  add(g, new THREE.BoxGeometry(0.12, 1.1, 1.1), M.white, 6.05, 7.3, 0);
  add(g, new THREE.BoxGeometry(0.14, 0.8, 0.8), M.window, 6.08, 7.3, 0);
  return g;
}

function silo(M, h = 11) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(2, 2, h, 32, 1), M.metal, 0, h / 2, 0);
  add(g, new THREE.SphereGeometry(2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.metal, 0, h, 0);
  for (let k = 1; k < 5; k++) add(g, new THREE.TorusGeometry(2.02, 0.05, 6, 48), M.roofDark, 0, (h / 5) * k, 0).rotation.x = Math.PI / 2;
  return g;
}

function house(M) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(7, 4.2, 6, 2, 0.06), M.wall, 0, 2.1, 0);
  add(g, gableRoof(7, 6, 2.8, 0.45), M.roofTiles, 0, 4.2, 0);
  add(g, new RoundedBoxGeometry(0.8, 2.4, 0.8, 2, 0.05), M.wall, 2, 5.4, 1.4); // comignolo
  for (const x of [-2, 0.2, 2.2]) {
    add(g, new THREE.BoxGeometry(1.0, 1.1, 0.1), M.white, x, 2.4, 3.02);
    g.userData.windows = g.userData.windows || [];
    g.userData.windows.push(add(g, new THREE.BoxGeometry(0.8, 0.9, 0.12), M.window, x, 2.4, 3.04));
  }
  add(g, new THREE.BoxGeometry(1.1, 2.1, 0.12), M.wood, -0.9, 1.05, 3.04);
  return g;
}

function windmill(M) {
  const g = new THREE.Group();
  // Torre a traliccio stilizzata (tronco di piramide a 4 facce).
  add(g, new THREE.CylinderGeometry(0.6, 1.6, 14, 4, 1), M.white, 0, 7, 0, Math.PI / 4);
  add(g, new RoundedBoxGeometry(1.8, 1.4, 2.4, 2, 0.15), M.barn, 0, 14.5, 0);
  const rotor = new THREE.Group();
  rotor.position.set(0, 14.6, 1.4);
  for (let k = 0; k < 4; k++) {
    const blade = new THREE.Group();
    blade.rotation.z = (k / 4) * Math.PI * 2;
    add(blade, new THREE.BoxGeometry(0.25, 6.5, 0.12), M.wood, 0, 3.3, 0);
    add(blade, new THREE.BoxGeometry(1.3, 4.8, 0.06), M.white, 0.65, 4.0, 0);
    rotor.add(blade);
  }
  add(rotor, new THREE.CylinderGeometry(0.35, 0.35, 0.5, 16), M.roofDark, 0, 0, 0).rotation.x = Math.PI / 2;
  g.add(rotor);
  g.userData.rotor = rotor;
  return g;
}

function roundBales(M, rng, n = 5) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.8, 0.8, 1.2, 24);
  geo.rotateZ(Math.PI / 2);
  for (let k = 0; k < n; k++) add(g, geo, M.hay, (rng() - 0.5) * 14, 0.8, (rng() - 0.5) * 14, rng() * Math.PI);
  return g;
}

export class Countryside {
  constructor(scene, count = 11, seed = 31) {
    this.group = new THREE.Group();
    this.rotors = [];
    this.windows = [];
    const M = mats();
    this.M = M;
    const rng = mulberry32(seed);
    let placed = 0;
    for (let guard = 0; placed < count && guard < 600; guard++) {
      const ang = (placed / count) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const dist = GROUND_HALF + 50 + rng() * 230;
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.8) continue;
      const y = terrainHeight(x, z);
      let flat = true;
      for (const [dx, dz] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) if (Math.abs(terrainHeight(x + dx, z + dz) - y) > 3.5) flat = false;
      if (!flat || y > 30) continue;
      const farm = new THREE.Group();
      const b = barn(M);
      farm.add(b);
      const s = silo(M, 9 + rng() * 5);
      s.position.set(-4, 0, -7);
      farm.add(s);
      if (rng() < 0.7) {
        const h = house(M);
        h.position.set(14, 0, 4);
        h.rotation.y = -0.3;
        farm.add(h);
        this.windows.push(...h.userData.windows);
      }
      if (rng() < 0.45) {
        const w = windmill(M);
        w.position.set(-14, 0, 8);
        w.rotation.y = rng() * 6.28;
        farm.add(w);
        this.rotors.push(w.userData.rotor);
      }
      const bales = roundBales(M, rng, 4 + Math.floor(rng() * 5));
      bales.position.set(4, 0, 14);
      farm.add(bales);
      farm.position.set(x, y - 0.3, z);
      // Il fienile guarda verso il campo.
      farm.rotation.y = Math.atan2(-x, -z) - Math.PI / 2 + (rng() - 0.5) * 0.5;
      this.group.add(farm);
      placed++;
    }
    mergeStatic(this.group, this.rotors);
    scene.add(this.group);
  }

  setQuality(preset) {
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = preset.shadows; });
  }

  /** Di notte le finestre delle case si illuminano. */
  setNight(n) {
    this.M.window.emissiveIntensity = Math.min(1, n * 1.5) * 1.6;
  }

  update(dt) {
    for (const r of this.rotors) r.rotation.z += dt * 0.6;
  }
}
