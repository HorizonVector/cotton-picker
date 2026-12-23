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
/** Colore della chioma: verdi vivaci, e ogni tanto un albero autunnale arancio o rosso. */
function treeTint(c, rng, autumn) {
  const r = rng();
  if (r < autumn * 0.45) return c.setHSL(0.06 + rng() * 0.03, 0.85, 0.55 + rng() * 0.1);  // arancio
  if (r < autumn * 0.75) return c.setHSL(0.015 + rng() * 0.02, 0.8, 0.5 + rng() * 0.08); // rosso
  if (r < autumn) return c.setHSL(0.12 + rng() * 0.03, 0.85, 0.58);                      // giallo
  return c.setHSL(0.24 + rng() * 0.07, 0.62 + rng() * 0.15, 0.5 + rng() * 0.14);         // verdi
}

/** Texture 2×2 di ciuffi di foglie (chiari, la tinta arriva dal colore dell'albero). */
function makeLeafClusterTexture() {
  const S = 512, H = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rng = mulberry32(4242);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * H, oy = Math.floor(cell / 2) * H;
    g.save();
    g.beginPath();
    g.rect(ox, oy, H, H);
    g.clip();
    const leaves = 120 + Math.floor(rng() * 30);
    for (let i = 0; i < leaves; i++) {
      // Le foglie si addensano al centro del ciuffo e diradano ai bordi.
      const a = rng() * Math.PI * 2, d = Math.pow(rng(), 0.6) * H * 0.43;
      const x = ox + H / 2 + Math.cos(a) * d, y = oy + H / 2 + Math.sin(a) * d;
      const len = 16 + rng() * 14, wid = len * (0.42 + rng() * 0.12);
      const rot = a + (rng() - 0.5) * 1.4;
      const l = 175 + Math.floor(rng() * 80);
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = `rgb(${l},${l},${Math.floor(l * 0.92)})`;
      g.beginPath();
      g.moveTo(-len * 0.5, 0);
      g.quadraticCurveTo(0, -wid, len * 0.5, 0);
      g.quadraticCurveTo(0, wid, -len * 0.5, 0);
      g.fill();
      g.strokeStyle = `rgba(60,60,50,0.35)`;
      g.lineWidth = 1.2;
      g.stroke();
      g.strokeStyle = `rgba(255,255,240,0.35)`;
      g.beginPath();
      g.moveTo(-len * 0.45, 0);
      g.lineTo(len * 0.4, 0);
      g.stroke();
      g.restore();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Corteccia: striature verticali chiare e scure. */
function makeBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const rng = mulberry32(77);
  g.fillStyle = '#9c8068';
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) {
    const x = rng() * 64, w = 1 + rng() * 3;
    g.fillStyle = rng() < 0.6 ? 'rgba(60,40,28,0.45)' : 'rgba(210,190,160,0.3)';
    g.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(50,34,24,0.4)';
    g.fillRect(rng() * 64, rng() * 256, 6 + rng() * 10, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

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
  const trunkGeo = mergeGeometries(wood);
  // Chioma: un nucleo scuro a ciuffi (niente "buchi") ricoperto da centinaia
  // di ciuffi di foglie (carte con texture di foglie) che sporgono verso
  // l'esterno, con normali "a sfera" per una luce morbida e voluminosa.
  const centers = [[0, 5.3, 0, 2.1]];
  for (const [x, y, z] of limbs) centers.push([x * 1.05, y + 0.6, z * 1.05, 1.5 + rng() * 0.5]);
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2, r = 1.2 + rng() * 1.6;
    centers.push([Math.cos(a) * r, 4.4 + rng() * 1.8, Math.sin(a) * r, 1.2 + rng() * 0.6]);
  }
  const blobs = [];
  for (const [x, y, z, r] of centers) {
    const ico = new THREE.IcosahedronGeometry(r * 0.74, 1);
    ico.deleteAttribute('uv'); ico.deleteAttribute('normal');
    const g = mergeVertices(ico);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pa, i);
      v.multiplyScalar(0.9 + rng() * 0.2);
      v.y *= 0.82;
      pa.setXYZ(i, v.x + x, v.y + y, v.z + z);
    }
    blobs.push(g);
  }
  const crown = mergeGeometries(blobs);
  const shade = (y, k) => {
    const t = smooth(3.0, 7.2, y);
    return (0.42 + t * 0.5) * k;
  };
  const col = [];
  const cpos = crown.attributes.position;
  for (let i = 0; i < cpos.count; i++) { const v = shade(cpos.getY(i), 0.42); col.push(v, v, v); }
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  crown.computeVertexNormals();

  // Carte di foglie sulla superficie dei ciuffi.
  const lp = [], ln = [], luv = [], lc = [], li = [];
  const n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [x, y, z, r] of centers) {
    const cards = Math.round(22 + r * r * 8);
    for (let k = 0; k < cards; k++) {
      // Direzione a caso, più fitta in alto e ai lati che sotto.
      n.set(rng() * 2 - 1, rng() * 1.6 - 0.45, rng() * 2 - 1).normalize();
      c.set(x, y, z).addScaledVector(n, r * (0.62 + Math.sqrt(rng()) * 0.45));
      c.y -= (c.y - y) * 0.18;
      const size = 0.8 + rng() * 0.55;
      // Il ciuffo è inclinato verso l'esterno e ruotato a caso nel suo piano.
      t1.crossVectors(n, Math.abs(n.y) > 0.95 ? t2.set(1, 0, 0) : up).normalize();
      t2.crossVectors(n, t1).normalize();
      const spin = rng() * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
      const ax = t1.clone().multiplyScalar(cs).addScaledVector(t2, sn).multiplyScalar(size);
      const ay = t1.clone().multiplyScalar(-sn).addScaledVector(t2, cs).multiplyScalar(size);
      // Leggera tinta per carta: luce più calda in alto, ombra sotto e dentro.
      const depth = c.distanceTo(t2.set(x, y, z)) / r; // più dentro = più in ombra
      const sh = shade(c.y, 0.95 + rng() * 0.25) * (0.7 + 0.3 * Math.max(0, n.y + 0.4)) * (0.6 + depth * 0.4);
      const base = lp.length / 3;
      const cell = Math.floor(rng() * 4), u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        lp.push(c.x + ax.x * su + ay.x * sv, c.y + ax.y * su + ay.y * sv, c.z + ax.z * su + ay.z * sv);
        // Normale sferica (dal centro della chioma), con un po' della normale del ciuffo.
        const nx = (c.x + ax.x * su + ay.x * sv) - x * 0.6, ny = (c.y + ax.y * su + ay.y * sv) - (y + 0.4), nz = (c.z + ax.z * su + ay.z * sv) - z * 0.6;
        const nl = Math.hypot(nx, ny, nz) || 1;
        ln.push(nx / nl, ny / nl, nz / nl);
        luv.push(u0 + (su + 1) * 0.25, v0 + (sv + 1) * 0.25);
        lc.push(sh, sh, sh);
      }
      li.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  leaves.setIndex(li);
  return { trunk: trunkGeo, crown, leaves };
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
  const { trunk, crown, leaves } = treeGeometries(seed);
  const trunkMesh = new THREE.InstancedMesh(trunk, softFog(new THREE.MeshStandardMaterial({ map: makeBarkTexture(), color: 0xd2ad88, roughness: 0.9 }), 0.6), maxCount);
  const crownMesh = new THREE.InstancedMesh(crown, softFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 0.6), maxCount);
  const leafMesh = new THREE.InstancedMesh(leaves, softFog(new THREE.MeshStandardMaterial({
    map: makeLeafClusterTexture(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8,
  }), 0.6), maxCount);
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  let placed = 0, guard = 0;
  // Prima i filari: alberi un po' più piccoli e più scuri.
  for (const [x, y, z] of hedge) {
    const s = 0.55 + rng() * 0.45;
    m.compose(new THREE.Vector3(x, y - 0.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), new THREE.Vector3(s, s * (0.85 + rng() * 0.3), s));
    trunkMesh.setMatrixAt(placed, m);
    crownMesh.setMatrixAt(placed, m);
    leafMesh.setMatrixAt(placed, m);
    treeTint(tint, rng, 0.05);
    crownMesh.setColorAt(placed, tint);
    leafMesh.setColorAt(placed, tint);
    placed++;
  }
  while (placed < maxCount && guard++ < maxCount * 20) {
    // Più fitti vicino al campo (sfondo ricco), radi verso le montagne.
    const near = placed - hedge.length < (maxCount - hedge.length) * 0.4;
    const ang = rng() * Math.PI * 2;
    const dist = near ? 130 + rng() * 150 : 240 + Math.pow(rng(), 1.5) * 380;
    const x = Math.cos(ang) * dist * (near ? 1.05 : 1), z = Math.sin(ang) * dist;
    // Fuori dal territorio, a qualche metro dalle staccionate.
    if (zoneIdAt(x, z) !== OUTSIDE || (Math.max(Math.abs(x), Math.abs(z)) < GROUND_HALF && edgeDistAt(x, z) < 7)) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.35) continue;
    const y = terrainHeight(x, z);
    if (y > 60) continue;
    const s = 0.8 + rng() * 0.9;
    m.compose(new THREE.Vector3(x, y - 0.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28), new THREE.Vector3(s, s * (0.85 + rng() * 0.35), s));
    trunkMesh.setMatrixAt(placed, m);
    crownMesh.setMatrixAt(placed, m);
    leafMesh.setMatrixAt(placed, m);
    treeTint(tint, rng, 0.22);
    crownMesh.setColorAt(placed, tint);
    leafMesh.setColorAt(placed, tint);
    placed++;
  }
  trunkMesh.count = crownMesh.count = leafMesh.count = placed;
  // Alberi fuori dal campo: niente ombre proiettate, risparmiano molti triangoli.
  trunkMesh.castShadow = crownMesh.castShadow = leafMesh.castShadow = false;
  crownMesh.receiveShadow = leafMesh.receiveShadow = true;
  crownMesh.userData.total = placed;
  return { trunkMesh, crownMesh, leafMesh, meshes: [trunkMesh, crownMesh, leafMesh], total: placed };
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
