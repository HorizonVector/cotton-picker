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
import { makeNoise, ROW_SPACING, PLANT_SPACING } from '../logic/FieldState.js';

export const GROUND_HALF = 200;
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

/** Altezza del terreno in (x, z). Zero (leggermente sotto) dentro il piano di gioco. */
export function terrainHeight(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - GROUND_HALF;
  if (d <= 0) return -0.06;
  const hills = smooth(0, 70, d) * (n1(x * 0.45, z * 0.45) * 16 + n2(x * 2, z * 2) * 2.5 + 1) + smooth(250, 520, d) * n1(x * 0.2 + 50, z * 0.2) * 30;
  const r = Math.hypot(x, z);
  // Montagne lontane: crinali ampi e morbidi (rumore a bassa frequenza) + dettaglio roccioso.
  const ridge = 1 - Math.abs(n2(x * 0.11, z * 0.11) * 2 - 1);
  const mountains = smooth(560, 950, r) * (ridge * ridge * 150 + n1(x * 0.35, z * 0.35) * 45 + n2(x * 1.2, z * 1.2) * 8);
  let h = -0.06 + hills + mountains;
  // Conca del lago.
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (dl < LAKE.r * 1.6) h = h * smooth(LAKE.r * 0.6, LAKE.r * 1.6, dl) + (LAKE.level - 2.5) * (1 - smooth(LAKE.r * 0.6, LAKE.r * 1.05, dl));
  return h;
}

// --------------------------------------------------------------------------
// Texture del terreno di gioco + maschera dell'erba
// --------------------------------------------------------------------------
/**
 * Disegna il terreno di gioco su canvas. `field` fornisce le posizioni delle piante.
 * Restituisce { colorTex, maskTex }.
 */
export function bakeGround(field, size = 1024) {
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
  for (let i = 0; i < 2600; i++) {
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

  // 2) Viottoli di terra battuta lungo gli assi (verso i cancelli).
  const pathW = 5.2;
  const drawPath = (ctx, px, pxk, w, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(px(-w / 2), 0, w * pxk, GROUND_HALF * 2 * pxk);
    ctx.fillRect(0, px(-w / 2), GROUND_HALF * 2 * pxk, w * pxk);
  };
  g.filter = `blur(${Math.max(1, k * 0.4)}px)`;
  drawPath(g, toPx, k, pathW + 0.8, '#b58d5a');
  g.filter = 'none';
  drawPath(g, toPx, k, pathW, '#c8a06a');
  for (let i = 0; i < 9000; i++) { // sassolini e solchi delle ruote
    const along = (rng() * 2 - 1) * GROUND_HALF;
    const across = (rng() - 0.5) * pathW;
    const vertical = rng() < 0.5;
    g.fillStyle = rng() < 0.5 ? 'rgba(120,86,50,0.35)' : 'rgba(235,215,175,0.35)';
    const s = (0.05 + rng() * 0.12) * k;
    g.fillRect(toPx(vertical ? across : along), toPx(vertical ? along : across), s, s);
  }
  drawPath(mg, mPx, mk, pathW + 0.4, '#000');

  // 3) Hub centrale in ghiaia con bordo di pietre.
  const hub = HUB_HALF;
  g.fillStyle = '#d8c39b';
  g.fillRect(toPx(-hub), toPx(-hub), hub * 2 * k, hub * 2 * k);
  for (let i = 0; i < 12000; i++) {
    g.fillStyle = ['rgba(150,130,100,0.5)', 'rgba(250,240,220,0.5)', 'rgba(190,170,135,0.6)'][i % 3];
    const s = (0.04 + rng() * 0.1) * k;
    g.fillRect(toPx((rng() * 2 - 1) * hub), toPx((rng() * 2 - 1) * hub), s, s);
  }
  g.strokeStyle = '#9b8f80';
  g.lineWidth = 0.35 * k;
  g.strokeRect(toPx(-hub), toPx(-hub), hub * 2 * k, hub * 2 * k);
  mg.fillStyle = '#000';
  mg.fillRect(mPx(-hub - 0.5), mPx(-hub - 0.5), (hub * 2 + 1) * mk, (hub * 2 + 1) * mk);

  // 4) Prode di terra lavorata sotto le file di cotone: solco scuro + proda chiara.
  const furrowW = PLANT_SPACING + 0.1, furrowH = ROW_SPACING + 0.05;
  const plants = [];
  field.areas.forEach((a) => { for (let i = 0; i < a.count; i++) plants.push([a.positions[i * 2], a.positions[i * 2 + 1]]); });
  g.fillStyle = '#6f4a2c';
  for (const [x, z] of plants) g.fillRect(toPx(x - furrowW / 2), toPx(z - furrowH / 2), furrowW * k, furrowH * k);
  g.fillStyle = '#98683f';
  for (const [x, z] of plants) g.fillRect(toPx(x - furrowW / 2), toPx(z - 0.32), furrowW * k, 0.64 * k);
  g.fillStyle = 'rgba(70,45,25,0.35)';
  for (let i = 0; i < plants.length * 3; i++) {
    const [x, z] = plants[i % plants.length];
    const s = (0.05 + rng() * 0.08) * k;
    g.fillRect(toPx(x + (rng() - 0.5) * furrowW), toPx(z + (rng() - 0.5) * furrowH), s, s);
  }
  // Tra le piante l'erba c'è (v0.5), solo un po' più bassa che sui bordi.
  mg.fillStyle = '#9a9a9a';
  for (const [x, z] of plants) mg.fillRect(mPx(x - furrowW / 2), mPx(z - 0.4), furrowW * mk, 0.8 * mk);

  // 5) Bordo della recinzione esterna: striscia d'erba più scura.
  const edge = AREAS[AREAS.length - 1].half;
  g.strokeStyle = 'rgba(40,80,25,0.25)';
  g.lineWidth = 1.2 * k;
  g.strokeRect(toPx(-edge), toPx(-edge), edge * 2 * k, edge * 2 * k);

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
export function softFog(material, k = 0.5) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * ${k.toFixed(3)} );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif`);
  };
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
  const rMin = 195, rMax = 1350;
  const verts = [];
  const colors = [];
  const idx = [];
  for (let i = 0; i <= radial; i++) {
    const t = i / radial;
    const r = rMin + (rMax - rMin) * t * t;
    for (let j = 0; j < angular; j++) {
      const a = (j / angular) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      verts.push(x, terrainHeight(x, z), z);
    }
  }
  for (let i = 0; i < radial; i++) {
    for (let j = 0; j < angular; j++) {
      const a = i * angular + j, b = i * angular + ((j + 1) % angular);
      const c = (i + 1) * angular + j, d = (i + 1) * angular + ((j + 1) % angular);
      idx.push(a, c, b, b, c, d);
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
function treeGeometries(seed) {
  const rng = mulberry32(seed);
  // Tronco + rami principali (cilindri affusolati inclinati, uniti).
  const wood = [];
  const trunk = new THREE.CylinderGeometry(0.26, 0.48, 3.0, 12, 4);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) { // radici svasate alla base
    const y = tp.getY(i);
    if (y < -1.2) { const k = 1 + (-1.2 - y) * 1.2; tp.setX(i, tp.getX(i) * k); tp.setZ(i, tp.getZ(i) * k); }
  }
  trunk.translate(0, 1.5, 0);
  wood.push(trunk);
  const limbs = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng() * 0.5, tilt = 0.55 + rng() * 0.3, len = 2.2 + rng() * 0.8;
    const b = new THREE.CylinderGeometry(0.09, 0.2, len, 7);
    b.translate(0, len / 2, 0);
    b.rotateZ(tilt); b.rotateY(a);
    b.translate(0, 2.7, 0);
    wood.push(b);
    limbs.push([Math.cos(a) * Math.sin(tilt) * len * -1, 2.7 + Math.cos(tilt) * len, Math.sin(a) * Math.sin(tilt) * len]);
  }
  const trunkGeo = mergeGeometries(wood.map((g) => { g.deleteAttribute('uv'); return g; }));
  // Chioma larga a ciuffi.
  const blobs = [];
  const centers = [[0, 5.3, 0, 2.0]];
  for (const [x, y, z] of limbs) centers.push([x * 1.05, y + 0.6, z * 1.05, 1.5 + rng() * 0.5]);
  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2, r = 1.2 + rng() * 1.6;
    centers.push([Math.cos(a) * r, 4.4 + rng() * 1.8, Math.sin(a) * r, 1.2 + rng() * 0.6]);
  }
  const lo = new THREE.Color(0x24561a), mid = new THREE.Color(0x4e8f2c), hi = new THREE.Color(0xa9d957), cc = new THREE.Color();
  const col = [];
  for (const [x, y, z, r] of centers) {
    const ico = new THREE.IcosahedronGeometry(r, 2);
    ico.deleteAttribute('uv'); ico.deleteAttribute('normal');
    const g = mergeVertices(ico);
    const pa = g.attributes.position;
    const ph = rng() * 10;
    for (let i = 0; i < pa.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pa, i);
      const n = v.clone().normalize();
      // bitorzoli: grappoli di foglie che sporgono
      const bump = 1 + 0.16 * Math.sin(n.x * 6 + ph) * Math.sin(n.y * 7 + ph * 0.5) * Math.sin(n.z * 6 - ph) + 0.08 * Math.sin(n.x * 15 + n.z * 13 + ph);
      v.multiplyScalar(bump);
      v.y *= 0.82;
      pa.setXYZ(i, v.x + x, v.y + y, v.z + z);
    }
    blobs.push(g);
  }
  const crown = mergeGeometries(blobs);
  const pos = crown.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
    const t = smooth(3.0, 7.0, y);
    const spot = 0.5 + 0.5 * Math.sin(x * 2.3 + z * 1.7) * Math.sin(y * 2.9 - x);
    cc.copy(lo).lerp(mid, Math.min(1, t * 1.5)).lerp(hi, Math.max(0, t - 0.45) * 0.9 + spot * 0.25);
    col.push(cc.r, cc.g, cc.b);
  }
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  crown.computeVertexNormals();
  return { trunk: trunkGeo, crown };
}

/**
 * Alberi: sparsi attorno al campo e in filari (siepi) lungo i bordi degli appezzamenti.
 */
export function createTrees(maxCount = 360, seed = 5, hedgeCount = 320) {
  const rng = mulberry32(seed);
  const hedge = [];
  for (let guard = 0; hedge.length < hedgeCount && guard < hedgeCount * 60; guard++) {
    const ang = rng() * Math.PI * 2;
    const dist = GROUND_HALF + 20 + Math.sqrt(rng()) * 320;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    const y = terrainHeight(x, z);
    const p = patchAt(x, z);
    const border = Math.min(p.u, 1 - p.u, p.v, 1 - p.v);
    if (border > 0.025 || farmlandWeight(x, z, y) < 0.6) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.4) continue;
    hedge.push([x, y, z]);
  }
  maxCount += hedge.length;
  const { trunk, crown } = treeGeometries(seed);
  const trunkMesh = new THREE.InstancedMesh(trunk, softFog(new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), 0.6), maxCount);
  const crownMesh = new THREE.InstancedMesh(crown, softFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 0.6), maxCount);
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  let placed = 0, guard = 0;
  // Prima i filari: alberi un po' più piccoli e più scuri.
  for (const [x, y, z] of hedge) {
    const s = 0.55 + rng() * 0.45;
    m.compose(new THREE.Vector3(x, y - 0.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), new THREE.Vector3(s, s * (0.85 + rng() * 0.3), s));
    trunkMesh.setMatrixAt(placed, m);
    crownMesh.setMatrixAt(placed, m);
    crownMesh.setColorAt(placed, tint.setHSL(0.26 + rng() * 0.06, 0.5, 0.45 + rng() * 0.15));
    placed++;
  }
  while (placed < maxCount && guard++ < maxCount * 20) {
    // Più fitti vicino al campo (sfondo ricco), radi verso le montagne.
    const near = placed - hedge.length < (maxCount - hedge.length) * 0.35;
    const ang = rng() * Math.PI * 2;
    const dist = near ? 204 + rng() * 60 : 230 + Math.pow(rng(), 1.5) * 380;
    const x = Math.cos(ang) * dist * (near ? 1.05 : 1), z = Math.sin(ang) * dist;
    if (Math.max(Math.abs(x), Math.abs(z)) < GROUND_HALF - 4) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.35) continue;
    const y = terrainHeight(x, z);
    if (y > 60) continue;
    const s = 0.8 + rng() * 0.9;
    m.compose(new THREE.Vector3(x, y - 0.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), new THREE.Vector3(s, s * (0.85 + rng() * 0.35), s));
    trunkMesh.setMatrixAt(placed, m);
    crownMesh.setMatrixAt(placed, m);
    crownMesh.setColorAt(placed, tint.setHSL(0.24 + rng() * 0.08, 0.55, 0.55 + rng() * 0.2));
    placed++;
  }
  trunkMesh.count = crownMesh.count = placed;
  // Alberi lontani (oltre i 200 m): niente ombre, risparmiano milioni di triangoli.
  trunkMesh.castShadow = crownMesh.castShadow = false;
  crownMesh.receiveShadow = true;
  crownMesh.userData.total = placed;
  return { trunkMesh, crownMesh, total: placed };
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
    const dist = big ? 330 + rng() * 200 : 206 + rng() * 120;
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.4) continue;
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
