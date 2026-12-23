/**
 * Terrain – terreno del gioco.
 *  - Piano di gioco (200×200 m) con texture "cotta" su canvas: prato, viottoli,
 *    hub in ghiaia e le prode di terra lavorata sotto le file di cotone.
 *    La stessa passata produce la maschera dell'erba (dove l'erba può crescere).
 *  - Paesaggio esterno: colline verdi, montagne rocciose in lontananza, un lago,
 *    alberi stilizzati e massi.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from '../logic/random.js';
import { makeNoise } from '../logic/noise.js';
import { fieldHeight, zoneIdAt, edgeDistAt, OUTSIDE, TERRITORY_HALF } from '../logic/Territory.js';
import { buildTree, instanceVegetation, foliageTint } from './Vegetation.js';

export const GROUND_HALF = TERRITORY_HALF; // 240 m: contiene tutto il territorio
export const LAKE = { x: -330, z: 210, r: 48, level: -0.6 };

// --------------------------------------------------------------------------
// Altezza del paesaggio esterno
// --------------------------------------------------------------------------
const n1 = makeNoise(11);
const n2 = makeNoise(23);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Altezza del terreno in (x, z). Dentro il piano di gioco seguono le colline
 * morbide del territorio (piazza piana, appena sotto il pavimento); oltre,
 * colline più ampie e poi le montagne.
 */
export function terrainHeight(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  const field = fieldHeight(x, z) - 0.06 * (1 - smooth(HUB_HALF, HUB_HALF + 1.5, m));
  const d = m - GROUND_HALF;
  if (d <= 0) return field;
  const hills = smooth(0, 70, d) * (n1(x * 0.45, z * 0.45) * 16 + n2(x * 2, z * 2) * 2.5 + 1) + smooth(250, 520, d) * n1(x * 0.2 + 50, z * 0.2) * 30;
  const r = Math.hypot(x, z);
  // Montagne lontane: crinali ampi e morbidi (rumore a bassa frequenza) + dettaglio roccioso.
  const ridge = 1 - Math.abs(n2(x * 0.11, z * 0.11) * 2 - 1);
  const mountains = smooth(560, 950, r) * (ridge * ridge * 150 + n1(x * 0.35, z * 0.35) * 45 + n2(x * 1.2, z * 1.2) * 8);
  let h = field + hills + mountains;
  // Conca del lago.
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (dl < LAKE.r * 1.6) h = h * smooth(LAKE.r * 0.6, LAKE.r * 1.6, dl) + (LAKE.level - 2.5) * (1 - smooth(LAKE.r * 0.6, LAKE.r * 1.05, dl));
  return h;
}

/** Terreno di gioco: griglia di 2 m che segue colline e conche. */
export function groundGeometry(step = 2) {
  const seg = Math.round((GROUND_HALF * 2) / step);
  const geo = new THREE.PlaneGeometry(GROUND_HALF * 2, GROUND_HALF * 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  return geo;
}

/** Altezze del terreno di gioco in una texture (per l'erba, che le legge nel vertex shader). */
export function bakeHeightTexture(size = 512) {
  const data = new Uint16Array(size * size);
  const span = GROUND_HALF * 2;
  for (let r = 0; r < size; r++) {
    const z = GROUND_HALF - ((r + 0.5) / size) * span;
    for (let c = 0; c < size; c++) {
      const x = -GROUND_HALF + ((c + 0.5) / size) * span;
      data[r * size + c] = THREE.DataUtils.toHalfFloat(terrainHeight(x, z));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// --------------------------------------------------------------------------
// Texture del terreno di gioco + maschera dell'erba
// --------------------------------------------------------------------------
/**
 * Disegna il terreno di gioco su canvas. `field` fornisce le posizioni delle piante.
 * Restituisce { colorTex, maskTex }.
 */
export function bakeGround(field, size = 2048) {
  const S = size;
  const k = S / (GROUND_HALF * 2); // pixel per metro
  const toPx = (v) => (v + GROUND_HALF) * k;
  const rng = mulberry32(77);

  const color = document.createElement('canvas');
  color.width = color.height = S;
  const g = color.getContext('2d');
  const mask = document.createElement('canvas');
  mask.width = mask.height = 1024;
  const mg = mask.getContext('2d');
  const mk = 1024 / (GROUND_HALF * 2);
  const mPx = (v) => (v + GROUND_HALF) * mk;

  // 1) Prato brillante con variazioni.
  g.fillStyle = '#5daa3c';
  g.fillRect(0, 0, S, S);
  const greens = ['#6dbb45', '#4f9a33', '#79c450', '#5aa53a', '#86c95a'];
  for (let i = 0; i < 9000; i++) {
    g.globalAlpha = 0.12 + rng() * 0.12;
    g.fillStyle = greens[Math.floor(rng() * greens.length)];
    const r = (0.8 + rng() * 5) * k;
    g.beginPath();
    g.arc(rng() * S, rng() * S, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  mg.fillStyle = '#fff';
  mg.fillRect(0, 0, 1024, 1024);

  // 2) Piazza centrale in ghiaia con bordo di pietre (v0.6: niente terra
  //    marrone né viottoli: fuori dalla piazza c'è solo prato).
  const hub = HUB_HALF;
  g.fillStyle = '#d8c39b';
  g.fillRect(toPx(-hub), toPx(-hub), hub * 2 * k, hub * 2 * k);
  for (let i = 0; i < 12000; i++) {
    g.fillStyle = ['rgba(150,130,100,0.5)', 'rgba(250,240,220,0.5)', 'rgba(190,170,135,0.6)'][i % 3];
    const s = (0.04 + rng() * 0.1) * k;
    g.fillRect(toPx((rng() * 2 - 1) * hub), toPx((rng() * 2 - 1) * hub), s, s);
  }
  mg.fillStyle = '#000';
  mg.fillRect(mPx(-hub - 0.5), mPx(-hub - 0.5), (hub * 2 + 1) * mk, (hub * 2 + 1) * mk);

  // 3) Ciuffi d'erba più scura sotto le piante: il campo si legge anche da lontano.
  g.fillStyle = 'rgba(46,110,36,0.22)';
  field.areas.forEach((a) => {
    for (let i = 0; i < a.count; i++) {
      const r = (0.35 + rng() * 0.25) * k;
      g.beginPath();
      g.arc(toPx(a.positions[i * 2]), toPx(a.positions[i * 2 + 1]), r, 0, Math.PI * 2);
      g.fill();
    }
  });

  // 4) Lungo le staccionate erba un po' più scura; fuori dal territorio un filo
  //    più spenta. Calcolato a bassa risoluzione e steso in "moltiplica".
  const O = 1024, ok = O / (GROUND_HALF * 2);
  const over = document.createElement('canvas');
  over.width = over.height = O;
  const og = over.getContext('2d');
  const oimg = og.createImageData(O, O);
  for (let j = 0; j < O; j++) {
    for (let i = 0; i < O; i++) {
      const x = (i + 0.5) / ok - GROUND_HALF, z = (j + 0.5) / ok - GROUND_HALF;
      const id = zoneIdAt(x, z);
      let f = 1;
      if (id !== -1) {
        const e = edgeDistAt(x, z);
        if (e < 2.5) f = 0.86 + (e / 2.5) * 0.14;
        if (id === OUTSIDE) f *= 0.94;
      }
      const o = (j * O + i) * 4;
      oimg.data[o] = oimg.data[o + 1] = oimg.data[o + 2] = Math.round(f * 255);
      oimg.data[o + 3] = 255;
    }
  }
  og.putImageData(oimg, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.drawImage(over, 0, 0, S, S);
  g.globalCompositeOperation = 'source-over';

  const colorTex = new THREE.CanvasTexture(color);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 8;
  colorTex.generateMipmaps = true;
  const maskTex = new THREE.CanvasTexture(mask);
  maskTex.colorSpace = THREE.NoColorSpace;
  return { colorTex, maskTex };
}

// --------------------------------------------------------------------------
// Campagna attorno al campo: appezzamenti coltivati a "patchwork"
// --------------------------------------------------------------------------
const PATCH = 46;
const PATCH_ROT = 0.32;
const PATCH_COLORS = [
  new THREE.Color(0xe3c35c), // grano maturo
  new THREE.Color(0x86c24e), // erba medica
  new THREE.Color(0x8c5b36), // terra arata
  new THREE.Color(0x5fae3e), // prato
  new THREE.Color(0xd8a040), // girasoli/stoppie
  new THREE.Color(0x6f9e3a), // mais giovane
  new THREE.Color(0xa77a4c), // terra seminata
  new THREE.Color(0xb7cf5a), // orzo verde
];

/** Coordinate dell'appezzamento: { id, u, v } con u,v in [0,1) dentro la cella. */
export function patchAt(x, z) {
  const c = Math.cos(PATCH_ROT), s = Math.sin(PATCH_ROT);
  const px = (x * c - z * s) / PATCH, pz = (x * s + z * c) / (PATCH * 0.7);
  const ix = Math.floor(px), iz = Math.floor(pz);
  let h = Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return { id: (h >>> 0) % PATCH_COLORS.length, u: px - ix, v: pz - iz, rnd: ((h >>> 8) & 255) / 255 };
}

/** Peso della campagna coltivata in (x, z): fuori dal campo, prima delle montagne. */
export function farmlandWeight(x, z, y) {
  const r = Math.hypot(x, z);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  return smooth(GROUND_HALF + 6, GROUND_HALF + 30, edge) * (1 - smooth(520, 640, r)) * (1 - smooth(26, 40, y));
}

/** Nebbia più leggera per il paesaggio lontano: le montagne restano leggibili. */
export function applySoftFog(shader, k = 0.5) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * ${k.toFixed(3)} );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif`);
}

/** Nebbia più leggera per il paesaggio lontano: le montagne restano leggibili. */
export function softFog(material, k = 0.5) {
  material.onBeforeCompile = (shader) => applySoftFog(shader, k);
  material.customProgramCacheKey = () => `softfog${k}`;
  return material;
}

// --------------------------------------------------------------------------
// Paesaggio esterno
// --------------------------------------------------------------------------
export function createLandscape() {
  const group = new THREE.Group();

  // Griglia polare: anelli fitti vicino al campo, larghi verso le montagne.
  const radial = 150, angular = 360;
  const rMin = GROUND_HALF - 1, rMax = 1350;
  const verts = [];
  const colors = [];
  const idx = [];
  for (let i = 0; i <= radial; i++) {
    const t = i / radial;
    const r = rMin + (rMax - rMin) * t * t;
    for (let j = 0; j < angular; j++) {
      const a = (j / angular) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      // Dentro il quadrato del terreno di gioco (angoli) il paesaggio scende
      // di poco sotto: lo copre il terreno di gioco, senza sfarfallii.
      const inside = GROUND_HALF - Math.max(Math.abs(x), Math.abs(z));
      verts.push(x, terrainHeight(x, z) - Math.min(1, Math.max(0, inside) / 3) * 0.6, z);
    }
  }
  for (let i = 0; i < radial; i++) {
    for (let j = 0; j < angular; j++) {
      const a = i * angular + j, b = i * angular + ((j + 1) % angular);
      const c = (i + 1) * angular + j, d = (i + 1) * angular + ((j + 1) % angular);
      idx.push(a, b, c, b, d, c); // antiorario visto dall'alto: faccia verso il cielo
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Colori: erba sui pendii dolci, roccia sui pendii ripidi e in quota.
  const nrm = geo.attributes.normal;
  const pos = geo.attributes.position;
  const grassA = new THREE.Color(0x63b444), grassB = new THREE.Color(0x3f8f34), rock = new THREE.Color(0x9a948c), rockDark = new THREE.Color(0x6f6a66), sand = new THREE.Color(0xd9c58f);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const slope = 1 - nrm.getY(i);
    c.copy(grassA).lerp(grassB, n1(x * 3, z * 3));
    const rockiness = smooth(0.3, 0.5, slope) + smooth(110, 170, y) * 0.7;
    if (rockiness > 0) c.lerp(rock.clone().lerp(rockDark, n2(x * 6, z * 6)), Math.min(1, rockiness));
    // Campagna coltivata: appezzamenti colorati con bordi d'erba (siepi).
    const fw = farmlandWeight(x, z, y) * (1 - Math.min(1, rockiness * 2));
    if (fw > 0) {
      const p = patchAt(x, z);
      const border = Math.min(p.u, 1 - p.u, p.v, 1 - p.v);
      const pc = PATCH_COLORS[p.id].clone().multiplyScalar(0.92 + p.rnd * 0.16);
      c.lerp(pc, fw * smooth(0.02, 0.07, border));
    }
    if (y < LAKE.level + 0.7 && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.3) c.copy(sand);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const land = new THREE.Mesh(geo, softFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }), 0.45));
  land.receiveShadow = true;
  group.add(land);

  // Lago.
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(LAKE.r * 1.25, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2f9be0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.9 }),
  );
  water.position.set(LAKE.x, LAKE.level, LAKE.z);
  group.add(water);
  return { group, water };
}

/**
 * Quercia (v0.5): tronco nodoso che si apre in rami visibili e una chioma larga
 * fatta di tanti ciuffi bitorzoluti; il colore varia per ciuffo e per "grappolo"
 * di foglie (macchie chiare dove batte la luce, scure all'interno).
 */
export function createTrees(maxCount = 360, seed = 5, hedgeCount = 260) {
  const rng = mulberry32(seed);
  const items = [];
  const tint = new THREE.Color();
  // Filari lungo i bordi degli appezzamenti: alberi un po' più piccoli e scuri.
  for (let guard = 0; items.length < hedgeCount && guard < hedgeCount * 60; guard++) {
    const ang = rng() * Math.PI * 2;
    const dist = GROUND_HALF + 20 + Math.sqrt(rng()) * 320;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    const y = terrainHeight(x, z);
    const p = patchAt(x, z);
    const border = Math.min(p.u, 1 - p.u, p.v, 1 - p.v);
    if (border > 0.025 || farmlandWeight(x, z, y) < 0.6) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.4) continue;
    const s = 0.55 + rng() * 0.45;
    items.push({ x, y: y - 0.2, z, rot: rng() * 6.28, s, sy: 0.85 + rng() * 0.3, model: Math.floor(rng() * 3), tint: foliageTint(tint.clone(), rng, 0.08).multiplyScalar(0.92) });
  }
  const hedge = items.length;
  let guard = 0;
  while (items.length < hedge + maxCount && guard++ < maxCount * 20) {
    // Più fitti vicino al campo (sfondo ricco), radi verso le montagne.
    const near = items.length - hedge < maxCount * 0.45;
    const ang = rng() * Math.PI * 2;
    const dist = near ? 150 + rng() * 170 : 270 + Math.pow(rng(), 1.5) * 380;
    const x = Math.cos(ang) * dist * (near ? 1.05 : 1), z = Math.sin(ang) * dist;
    // Fuori dal territorio, a qualche metro dalle staccionate.
    if (zoneIdAt(x, z) !== OUTSIDE || (Math.max(Math.abs(x), Math.abs(z)) < GROUND_HALF && edgeDistAt(x, z) < 7)) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.35) continue;
    const y = terrainHeight(x, z);
    if (y > 60) continue;
    const s = 0.85 + rng() * 0.8;
    items.push({ x, y: y - 0.2, z, rot: rng() * 6.28, s, sy: 0.85 + rng() * 0.35, model: Math.floor(rng() * 3), tint: foliageTint(tint.clone(), rng, 0.2) });
  }
  const models = [buildTree(seed * 3 + 1, 'oak'), buildTree(seed * 3 + 2, 'round'), buildTree(seed * 3 + 3, 'tall')];
  const fogFix = (sh) => applySoftFog(sh, 0.6);
  const { group, meshes } = instanceVegetation(models, items, { shadows: false, fogFix });
  const full = meshes.map((m) => m.count);
  return {
    group, meshes, total: items.length,
    /** Densità per qualità (0..1). */
    setDensity(f) { meshes.forEach((m, i) => (m.count = Math.floor(full[i] * f))); },
  };
}

/** Massi e falesie stilizzate (grigie con "cappello" d'erba), come nel riferimento. */
export function createRocks(count = 40, seed = 9) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const rockMat = softFog(new THREE.MeshStandardMaterial({ color: 0xa39e96, roughness: 0.95, flatShading: true }), 0.6);
  const capMat = softFog(new THREE.MeshStandardMaterial({ color: 0x6cbf45, roughness: 0.9, flatShading: true }), 0.6);
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const big = i < count * 0.3;
    const dist = big ? 330 + rng() * 200 : 200 + rng() * 120;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.4) continue;
    if (zoneIdAt(x, z) !== OUTSIDE || edgeDistAt(x, z) < 6) continue;
    const y = terrainHeight(x, z);
    const w = big ? 14 + rng() * 22 : 1.2 + rng() * 2.5;
    const h = big ? 18 + rng() * 30 : w * (0.5 + rng() * 0.5);
    const geo = new THREE.CylinderGeometry(w * 0.8, w, h, big ? 7 : 6, big ? 3 : 1);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      p.setX(k, p.getX(k) * (0.85 + rng() * 0.3));
      p.setZ(k, p.getZ(k) * (0.85 + rng() * 0.3));
    }
    geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, rockMat);
    rock.position.set(x, y + h / 2 - (big ? 2 : 0.3), z);
    rock.rotation.y = rng() * 6.28;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
    if (big) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.85, w * 0.82, 2.2, 7), capMat);
      cap.position.y = h / 2 + 0.6;
      rock.add(cap);
    }
  }
  return group;
}
