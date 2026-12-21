/**
 * Terrain – terreno del gioco.
 *  - Piano di gioco (200×200 m) con texture "cotta" su canvas: prato, viottoli,
 *    hub in ghiaia e le prode di terra lavorata sotto le file di cotone.
 *    La stessa passata produce la maschera dell'erba (dove l'erba può crescere).
 *  - Paesaggio esterno: colline verdi, montagne rocciose in lontananza, un lago,
 *    alberi stilizzati e massi.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from '../logic/random.js';
import { makeNoise, ROW_SPACING, PLANT_SPACING } from '../logic/FieldState.js';

export const GROUND_HALF = 100;
export const LAKE = { x: -175, z: 95, r: 38, level: -0.6 };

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
  const hills = smooth(0, 60, d) * (n1(x * 0.6, z * 0.6) * 22 + n2(x * 2, z * 2) * 3 + 1);
  const r = Math.hypot(x, z);
  // Montagne lontane: crinali ampi e morbidi (rumore a bassa frequenza) + dettaglio roccioso.
  const ridge = 1 - Math.abs(n2(x * 0.11, z * 0.11) * 2 - 1);
  const mountains = smooth(330, 650, r) * (ridge * ridge * 150 + n1(x * 0.35, z * 0.35) * 45 + n2(x * 1.2, z * 1.2) * 8);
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
  mask.width = mask.height = 512;
  const mg = mask.getContext('2d');
  const mk = 512 / (GROUND_HALF * 2);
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
  mg.fillRect(0, 0, 512, 512);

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
  mg.fillStyle = '#000';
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
// Paesaggio esterno
// --------------------------------------------------------------------------
export function createLandscape() {
  const group = new THREE.Group();

  // Griglia polare: anelli fitti vicino al campo, larghi verso le montagne.
  const radial = 110, angular = 240;
  const rMin = 95, rMax = 1300;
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
    if (y < LAKE.level + 0.7 && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.3) c.copy(sand);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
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

/** Albero stilizzato a chioma tondeggiante (stile cartoon brillante). */
function treeGeometries(seed) {
  const rng = mulberry32(seed);
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 3.2, 7);
  trunk.translate(0, 1.6, 0);
  const blobs = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const r = 1.4 + rng() * 0.9;
    const g = new THREE.IcosahedronGeometry(r, 1);
    const a = (i / n) * Math.PI * 2;
    g.translate(Math.cos(a) * 1.1, 3.6 + rng() * 1.2, Math.sin(a) * 1.1);
    blobs.push(g);
  }
  const top = new THREE.IcosahedronGeometry(1.8, 1);
  top.translate(0, 5.0, 0);
  blobs.push(top);
  const crown = mergeGeometries(blobs.map((g) => { g.deleteAttribute('uv'); return g; }));
  // Sfumatura verticale: più scuro sotto, più chiaro in cima (finto ambient occlusion).
  const pos = crown.attributes.position;
  const col = [];
  const lo = new THREE.Color(0x2f7d22), hi = new THREE.Color(0x9ad94a), cc = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = smooth(2.4, 6.6, pos.getY(i));
    cc.copy(lo).lerp(hi, t);
    col.push(cc.r, cc.g, cc.b);
  }
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  crown.computeVertexNormals();
  return { trunk, crown };
}

export function createTrees(maxCount = 360, seed = 5) {
  const rng = mulberry32(seed);
  const { trunk, crown } = treeGeometries(seed);
  const trunkMesh = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 }), maxCount);
  const crownMesh = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), maxCount);
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  let placed = 0, guard = 0;
  while (placed < maxCount && guard++ < maxCount * 20) {
    // Più fitti vicino al campo (sfondo ricco), radi verso le montagne.
    const near = placed < maxCount * 0.35;
    const ang = rng() * Math.PI * 2;
    const dist = near ? 96 + rng() * 40 : 120 + Math.pow(rng(), 1.5) * 220;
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
  trunkMesh.castShadow = crownMesh.castShadow = true;
  crownMesh.receiveShadow = true;
  crownMesh.userData.total = placed;
  return { trunkMesh, crownMesh, total: placed };
}

/** Massi e falesie stilizzate (grigie con "cappello" d'erba), come nel riferimento. */
export function createRocks(count = 40, seed = 9) {
  const rng = mulberry32(seed);
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xa39e96, roughness: 0.95, flatShading: true });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x6cbf45, roughness: 0.9, flatShading: true });
  for (let i = 0; i < count; i++) {
    const ang = rng() * Math.PI * 2;
    const big = i < count * 0.3;
    const dist = big ? 170 + rng() * 120 : 104 + rng() * 80;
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
