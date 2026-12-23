/**
 * Buildings – la piazza centrale (hub): lastricato in pietra con cordolo,
 * chiosco attrezzi, punto vendita con due venditori, pozzo, panchine, carretto
 * del cotone, bacheca, fioriere, lampioni che si accendono di notte, balle,
 * casse e botti.
 *
 * Stile: forme squadrate e smussate (RoundedBox) invece di cilindri e sfere,
 * texture procedurali ad alta risoluzione (legno 1024 px, lastricato 2048 px).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  makeSignTexture, makePlanksTexture, makeRoofTilesTexture, makeBurlapTexture, makeAwningTexture, makePavingTexture,
} from './textures.js';
import { createSellers, animatePerson } from './People.js';
import { HUB_HALF, COTTON_PRICE } from '../config/balance.js';
import { mulberry32 } from '../logic/random.js';
import { buildBigTree, TREE_RING_R } from './BigTree.js';
import { mergeStatic } from './mergeStatic.js';

export const KIOSK_POS = new THREE.Vector3(-10.5, 0, -9.5);
export const SELL_POS = new THREE.Vector3(10.5, 0, -9.5);
export const INTERACT_DISTANCE = 4.4;

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
const rbox = (w, h, d, r = 0.03, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));

// Materiali condivisi (texture generate una volta sola).
const M = {};
function mats() {
  if (M.ready) return M;
  M.planks = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#b47a46', 8, [2, 1], 1), roughness: 0.85 });
  M.planksRed = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#a8452f', 8, [2, 1], 4), roughness: 0.85 });
  M.darkWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#6f4224', 6, [1, 1], 2), roughness: 0.8 });
  M.beam = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#7a4a28', 2, [1, 3], 3), roughness: 0.8 });
  M.crate = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#c0915a', 4, [1, 1], 5), roughness: 0.85 });
  M.trim = std(0xf2e6cc, { roughness: 0.7 });
  M.iron = std(0x2d2d30, { metalness: 0.6, roughness: 0.45 });
  M.stone = new THREE.MeshStandardMaterial({ map: makePavingTexture([0.6, 0.6], 6), roughness: 0.9 });
  M.stoneDark = std(0x8d857a, { roughness: 0.95 });
  M.cotton = std(0xfbfaf5, { roughness: 1 });
  M.burlap = new THREE.MeshStandardMaterial({ map: makeBurlapTexture(), roughness: 1 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffc46a, emissiveIntensity: 0.3, roughness: 0.2 });
  M.ready = true;
  return M;
}

function add(parent, geo, material, x, y, z, rot = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------------------
// Oggetti d'arredo
// ---------------------------------------------------------------------------
function barrel(parent, x, z, s = 1) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#9a6234', 12, [2, 1], 6), roughness: 0.85 });
  const body = new THREE.CylinderGeometry(0.36, 0.36, 0.95, 32, 6);
  // Pancia della botte (liscia: molti segmenti).
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 1 + 0.12 * (1 - (y / 0.475) ** 2);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  body.computeVertexNormals();
  add(g, body, wood, 0, 0.475, 0);
  for (const y of [0.15, 0.8]) add(g, new THREE.TorusGeometry(0.385, 0.016, 8, 40), M.iron, 0, y, 0, [Math.PI / 2, 0, 0]);
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  parent.add(g);
  return g;
}

/** Cassa di legno con listelli di rinforzo sugli spigoli. */
function crate(parent, x, y, z, s = 0.6, rotY = 0) {
  const g = new THREE.Group();
  add(g, rbox(s, s, s, 0.02), M.crate, 0, s / 2, 0);
  const t = s * 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, rbox(t, s * 1.01, t, 0.01), M.darkWood, sx * (s / 2 - t / 2), s / 2, sz * (s / 2 - t / 2));
  for (const sy of [0.06, 0.94]) add(g, rbox(s * 1.02, t * 0.8, s * 1.02, 0.01), M.darkWood, 0, s * sy, 0);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

/** Fioriera di legno squadrata con fiori a petali piatti. */
function planter(parent, x, z, len = 1.4, colors = [0xff6fa8, 0xffd23f, 0xffffff], rotY = 0) {
  const g = new THREE.Group();
  add(g, rbox(len, 0.42, 0.42, 0.03), M.planksRed, 0, 0.21, 0);
  add(g, rbox(len + 0.06, 0.05, 0.48, 0.02), M.darkWood, 0, 0.43, 0);
  add(g, new THREE.BoxGeometry(len - 0.08, 0.04, 0.34), std(0x4a3322, { roughness: 1 }), 0, 0.42, 0);
  const leaf = std(0x3f8f2f, { roughness: 0.8, side: THREE.DoubleSide });
  const n = Math.round(len * 6);
  for (let i = 0; i < n; i++) {
    const fx = -len / 2 + 0.12 + (i / (n - 1)) * (len - 0.24);
    const fz = ((i * 37) % 5) / 5 * 0.2 - 0.1;
    const h = 0.18 + ((i * 13) % 7) * 0.025;
    add(g, new THREE.BoxGeometry(0.015, h, 0.015), leaf, fx, 0.44 + h / 2, fz);
    // Corolla: 5 petali piatti attorno a un bottone.
    const col = colors[i % colors.length];
    const petal = std(col, { emissive: col, emissiveIntensity: 0.08, side: THREE.DoubleSide });
    const head = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const pg = new THREE.CircleGeometry(0.035, 10);
      pg.scale(1, 0.55, 1);
      pg.translate(0.03, 0, 0);
      const m = add(head, pg, petal, 0, 0, 0);
      m.rotation.set(-Math.PI / 2, 0, (k / 5) * Math.PI * 2);
      m.castShadow = false;
    }
    add(head, new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), std(0xe0a020), 0, 0.004, 0).castShadow = false;
    head.position.set(fx, 0.44 + h, fz);
    head.rotation.set((i % 3 - 1) * 0.25, 0, (i % 2 - 0.5) * 0.3);
    g.add(head);
    for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.01, 0.025), leaf, fx + sx * 0.035, 0.5 + h * 0.4, fz, [0, 0, sx * 0.5]).castShadow = false;
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

/** Balla di cotone pressata, avvolta in juta con cinghie. */
function cottonBale(parent, x, y, z, rotY = 0) {
  const g = new THREE.Group();
  add(g, rbox(1.0, 0.62, 0.7, 0.06, 3), M.burlap, 0, 0.31, 0);
  add(g, rbox(0.96, 0.12, 0.66, 0.05, 3), M.cotton, 0, 0.64, 0);
  for (const ox of [-0.3, 0.3]) add(g, rbox(0.045, 0.64, 0.72, 0.015), std(0x5b4030), ox, 0.32, 0);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
}

/** Balla di fieno squadrata. */
function hayBale(parent, x, y, z, rotY = 0) {
  const hay = std(0xd9b45a, { roughness: 1 });
  const g = new THREE.Group();
  add(g, rbox(1.1, 0.5, 0.55, 0.06, 3), hay, 0, 0.25, 0);
  for (const ox of [-0.3, 0.3]) add(g, rbox(0.03, 0.51, 0.56, 0.01), std(0x8a3a24), ox, 0.25, 0);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
}

/**
 * Lampione squadrato: palo a sezione quadrata, mensola e lanterna a vetri
 * con tettuccio a piramide. `lights` riceve la PointLight (se `withLight`).
 */
function lampPost(parent, x, z, rotY, lights, glassList, withLight = true, height = 3.2) {
  const g = new THREE.Group();
  add(g, rbox(0.34, 0.3, 0.34, 0.03), M.stoneDark, 0, 0.15, 0);
  add(g, rbox(0.14, height, 0.14, 0.03), M.iron, 0, height / 2 + 0.2, 0);
  add(g, rbox(0.62, 0.06, 0.06, 0.02), M.iron, 0.28, height + 0.05, 0);
  add(g, rbox(0.04, 0.22, 0.04, 0.01), M.iron, 0.56, height - 0.08, 0);
  const lamp = new THREE.Group();
  lamp.position.set(0.56, height - 0.4, 0);
  // Gabbia e vetri.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(lamp, new THREE.BoxGeometry(0.025, 0.36, 0.025), M.iron, sx * 0.12, 0, sz * 0.12);
  const glass = add(lamp, new THREE.BoxGeometry(0.22, 0.32, 0.22), M.glass.clone(), 0, 0, 0);
  glass.castShadow = false;
  glassList.push(glass.material);
  add(lamp, rbox(0.3, 0.04, 0.3, 0.01), M.iron, 0, -0.19, 0);
  add(lamp, new THREE.ConeGeometry(0.24, 0.16, 4, 1), M.iron, 0, 0.26, 0, [0, Math.PI / 4, 0]);
  g.add(lamp);
  if (withLight) {
    const light = new THREE.PointLight(0xffc77a, 0, 16, 1.4);
    light.position.set(0.56, height - 0.45, 0);
    light.userData.base = 9;
    g.add(light);
    lights.push(light);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

/** Panchina di legno squadrata con fianchi in ghisa. */
function bench(parent, x, z, rotY) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) add(g, rbox(1.7, 0.05, 0.13, 0.015), M.planks, 0, 0.45, -0.15 + i * 0.15);
  for (let i = 0; i < 2; i++) add(g, rbox(1.7, 0.12, 0.04, 0.015), M.planks, 0, 0.66 + i * 0.16, -0.27, [-0.15, 0, 0]);
  for (const sx of [-0.75, 0.75]) {
    add(g, rbox(0.06, 0.45, 0.06, 0.015), M.iron, sx, 0.22, 0.12);
    add(g, rbox(0.06, 0.85, 0.06, 0.015), M.iron, sx, 0.43, -0.25, [-0.15, 0, 0]);
    add(g, rbox(0.06, 0.05, 0.5, 0.015), M.iron, sx, 0.42, -0.05);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
}

/**
 * Pozzo rotondo in pietra (v0.5): muretto fatto di pietre vere (instanced) a
 * corsi sfalsati di grandezza e colore diversi, bordo in lastre, acqua scura,
 * montanti con saette, verricello con corda avvolta e manovella, tetto a
 * scandole con colmo, secchi cerchiati di ferro e un po' di muschio.
 */
function well(parent, x, z) {
  const g = new THREE.Group();
  const rng = mulberry32(31337);
  const R = 1.05;
  // Muretto: corsi di pietre sfalsate.
  const stones = [];
  const courses = 6;
  for (let c = 0; c < courses; c++) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = ((i + (c % 2) * 0.5) / n) * Math.PI * 2 + (rng() - 0.5) * 0.05;
      stones.push([a, 0.08 + c * 0.145, 0.36 + rng() * 0.06, 0.13 + rng() * 0.02]);
    }
  }
  const sGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
  const sMesh = new THREE.InstancedMesh(sGeo, std(0xffffff, { roughness: 0.95 }), stones.length);
  const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), cc = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  stones.forEach(([a, y, w, h], i) => {
    qq.setFromAxisAngle(up, -a + Math.PI / 2 + (rng() - 0.5) * 0.06);
    mm.compose(new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R), qq, new THREE.Vector3(w, h, 0.26 + rng() * 0.04));
    sMesh.setMatrixAt(i, mm);
    cc.setHSL(0.08 + rng() * 0.03, 0.08 + rng() * 0.12, 0.48 + rng() * 0.18);
    if (rng() < 0.12) cc.lerp(new THREE.Color(0x5e7a3a), 0.45); // muschio
    sMesh.setColorAt(i, cc);
  });
  sMesh.castShadow = sMesh.receiveShadow = true;
  g.add(sMesh);
  // Nucleo interno (riempie le fughe) e lastre del bordo.
  add(g, new THREE.CylinderGeometry(R - 0.08, R - 0.05, 0.86, 32, 1, true), std(0x5d5248, { side: THREE.DoubleSide }), 0, 0.43, 0);
  const slabs = 12;
  for (let i = 0; i < slabs; i++) {
    const a = (i / slabs) * Math.PI * 2;
    const slab = add(g, rbox(0.56, 0.09, 0.4, 0.03), std(0xc7b9a4), Math.cos(a) * R, 0.92, Math.sin(a) * R, [0, -a + Math.PI / 2 + (rng() - 0.5) * 0.04, 0]);
    slab.material = slab.material.clone();
    slab.material.color.offsetHSL(0, 0, (rng() - 0.5) * 0.08);
  }
  const water = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, 32).rotateX(-Math.PI / 2), std(0x1f4f6a, { roughness: 0.05, metalness: 0.3 }));
  water.position.y = 0.6;
  g.add(water);
  // Montanti con saette e base di pietra.
  for (const sx of [-1, 1]) {
    add(g, rbox(0.18, 2.45, 0.18, 0.03), M.beam, sx * 1.2, 1.55, 0);
    add(g, rbox(0.3, 0.2, 0.3, 0.04), M.stoneDark, sx * 1.2, 0.95, 0);
    add(g, rbox(0.08, 0.6, 0.08, 0.02), M.beam, sx * 1.02, 2.5, 0, [0, 0, sx * 0.7]);
  }
  // Verricello con corda avvolta e manovella.
  add(g, new THREE.CylinderGeometry(0.08, 0.08, 2.3, 20), M.darkWood, 0, 2.45, 0, [0, 0, Math.PI / 2]);
  for (let k = 0; k < 9; k++) add(g, new THREE.TorusGeometry(0.1, 0.022, 6, 20), std(0xc9a46a, { roughness: 1 }), -0.3 + k * 0.055, 2.45, 0, [0, Math.PI / 2, 0]);
  add(g, rbox(0.05, 0.38, 0.05, 0.015), M.iron, 1.38, 2.3, 0);
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.24, 10), M.darkWood, 1.46, 2.12, 0, [0, 0, Math.PI / 2]);
  // Corda e secchio cerchiato.
  add(g, new THREE.CylinderGeometry(0.01, 0.01, 0.95, 6), std(0xc9a46a), 0, 1.95, 0.1);
  const bucket = (bx, by, bz, rx = 0) => {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.26, 16, 1, true), M.crate.clone());
    body.material.side = THREE.DoubleSide;
    b.add(body);
    add(b, new THREE.CircleGeometry(0.13, 16).rotateX(-Math.PI / 2), M.crate, 0, -0.12, 0);
    for (const y of [-0.08, 0.09]) add(b, new THREE.TorusGeometry(0.15 + y * 0.12, 0.012, 6, 24), M.iron, 0, y, 0, [Math.PI / 2, 0, 0]);
    add(b, new THREE.TorusGeometry(0.16, 0.008, 6, 24, Math.PI), M.iron, 0, 0.13, 0);
    b.position.set(bx, by, bz);
    b.rotation.x = rx;
    g.add(b);
  };
  bucket(0, 1.4, 0.1);
  bucket(0.75, 1.1, -0.7, 0.1);
  // Tetto a scandole con colmo e testate.
  const tiles = new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([2, 1], 3), roughness: 0.7 });
  for (const side of [-1, 1]) {
    add(g, rbox(2.9, 0.08, 1.45, 0.02), tiles, 0, 3.16, side * 0.58, [side * 0.62, 0, 0]);
    add(g, rbox(2.95, 0.1, 0.1, 0.02), M.darkWood, 0, 2.77, side * 1.12);
  }
  add(g, rbox(3.0, 0.14, 0.16, 0.03), M.darkWood, 0, 3.62, 0);
  for (const sx of [-1, 1]) add(g, new THREE.ConeGeometry(0.12, 0.2, 4), M.darkWood, sx * 1.5, 3.75, 0, [0, Math.PI / 4, 0]);
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}

/** Carretto di legno carico di sacchi e cotone. */
function cart(parent, x, z, rotY) {
  const g = new THREE.Group();
  add(g, rbox(2.2, 0.12, 1.3, 0.03), M.planks, 0, 0.75, 0);
  for (const sz of [-1, 1]) add(g, rbox(2.2, 0.38, 0.07, 0.02), M.planks, 0, 0.98, sz * 0.62);
  for (const sx of [-1, 1]) add(g, rbox(0.07, 0.38, 1.3, 0.02), M.planks, sx * 1.07, 0.98, 0);
  for (const sz of [-1, 1]) {
    // Ruota a raggi (liscia).
    const wheel = new THREE.Group();
    add(wheel, new THREE.TorusGeometry(0.5, 0.05, 10, 40), M.darkWood, 0, 0, 0);
    for (let k = 0; k < 8; k++) add(wheel, rbox(0.04, 0.95, 0.04, 0.01), M.darkWood, 0, 0, 0, [0, 0, (k / 8) * Math.PI]);
    add(wheel, new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16), M.iron, 0, 0, 0, [Math.PI / 2, 0, 0]);
    wheel.position.set(0.1, 0.52, sz * 0.75);
    g.add(wheel);
  }
  // Timone.
  for (const sz of [-0.35, 0.35]) add(g, rbox(1.6, 0.06, 0.06, 0.02), M.darkWood, -1.85, 0.6, sz, [0, 0, 0.25]);
  // Carico.
  for (let k = 0; k < 4; k++) add(g, rbox(0.55, 0.38, 0.45, 0.12, 3), M.burlap, -0.7 + k * 0.45, 1.0, (k % 2 ? 0.25 : -0.25), [0, k * 0.4, 0]);
  add(g, rbox(1.2, 0.3, 0.8, 0.14, 4), M.cotton, 0.2, 1.3, 0);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
}

/** Bacheca degli avvisi con fogli appuntati. */
function noticeBoard(parent, x, z, rotY) {
  const g = new THREE.Group();
  for (const sx of [-0.8, 0.8]) add(g, rbox(0.12, 2.3, 0.12, 0.03), M.beam, sx, 1.15, 0);
  add(g, rbox(1.5, 1.0, 0.06, 0.02), M.darkWood, 0, 1.55, 0);
  add(g, rbox(1.75, 0.08, 0.3, 0.02), M.darkWood, 0, 2.12, 0.05, [0.3, 0, 0]);
  const notes = [
    [makeSignTexture([{ text: 'CERCASI', size: 60, color: '#7a2a16' }, { text: 'raccoglitori', size: 40 }], { width: 256, height: 256, bg: '#fff8e0' }), -0.42, 1.62, 0.05],
    [makeSignTexture([{ text: `${COTTON_PRICE.toLocaleString('it-IT', { minimumFractionDigits: 2 })} $`, size: 70, color: '#1f5d33' }, { text: 'a batuffolo', size: 40 }], { width: 256, height: 256, bg: '#eef6e6' }), 0.1, 1.5, -0.08],
    [makeSignTexture([{ text: 'FIERA', size: 64, color: '#2f4f9a' }, { text: 'del cotone', size: 38 }], { width: 256, height: 256, bg: '#f2ecff' }), 0.5, 1.68, 0.12],
  ];
  for (const [tex, nx, ny, rz] of notes) {
    const paper = add(g, new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), nx, ny, 0.035, [0, 0, rz]);
    paper.castShadow = false;
    add(g, new THREE.SphereGeometry(0.018, 10, 8), std(0xd23a2a), nx, ny + 0.17, 0.045);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
}

// ---------------------------------------------------------------------------
// Dettagli (v0.5): scandole vere, assi delle pareti, sacchi morbidi, attrezzi
// appesi, festoni di bandierine, vasi di fiori e lanterne. Rendono i chioschi
// meno "geometrici" e molto più ricchi.
// ---------------------------------------------------------------------------
/** Falda di scandole sfalsate (instanced) sopra una falda già orientata. */
function shingles(parent, w, d, x, y, z, rotX, color = 0xb4462e, seed = 1) {
  const rng = mulberry32(seed);
  const rows = Math.round(d / 0.22), cols = Math.round(w / 0.3);
  const geo = new RoundedBoxGeometry(0.3, 0.06, 0.3, 1, 0.02);
  const mesh = new THREE.InstancedMesh(geo, std(0xffffff, { roughness: 0.75 }), rows * cols);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color(), base = new THREE.Color(color);
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lx = -w / 2 + (c + 0.5 + (r % 2) * 0.5) * (w / cols) - (r % 2 && c === cols - 1 ? w / cols * 0.5 : 0);
      const lz = -d / 2 + (r + 0.5) * (d / rows);
      e.set(rotX + 0.12, (rng() - 0.5) * 0.06, (rng() - 0.5) * 0.06);
      q.setFromEuler(e);
      const v = new THREE.Vector3(lx, 0.05 + (rows - r) * 0.004, lz).applyEuler(new THREE.Euler(rotX, 0, 0));
      m.compose(new THREE.Vector3(x + v.x, y + v.y, z + v.z), q, new THREE.Vector3(0.95 + rng() * 0.1, 1, 1.15));
      mesh.setMatrixAt(i, m);
      col.copy(base).offsetHSL((rng() - 0.5) * 0.02, (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.12);
      mesh.setColorAt(i++, col);
    }
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Assi verticali con fughe e chiodi sopra una parete (larghezza w lungo X locale). */
function boards(parent, w, h, x, y, z, rotY, color = 0xb47a46, seed = 2) {
  const rng = mulberry32(seed);
  const n = Math.round(w / 0.24);
  const geo = new RoundedBoxGeometry(1, 1, 0.07, 2, 0.025);
  const mesh = new THREE.InstancedMesh(geo, M.planks, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), col = new THREE.Color();
  const dir = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
  for (let i = 0; i < n; i++) {
    const t = -w / 2 + (i + 0.5) * (w / n);
    const hh = h * (0.97 + rng() * 0.03);
    m.compose(new THREE.Vector3(x + dir.x * t, y + (hh - h) / 2, z + dir.z * t), q, new THREE.Vector3(w / n - 0.02, hh, 1));
    mesh.setMatrixAt(i, m);
    col.setHex(0xffffff).offsetHSL(0, 0, (rng() - 0.5) * 0.18);
    mesh.setColorAt(i, col);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Sacco di iuta morbido (sfera deformata) con legaccio. */
function sack(parent, x, y, z, s = 1, rotY = 0) {
  const geo = new THREE.SphereGeometry(0.32, 18, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
    const k = vy > 0 ? 1 - vy * 1.3 : 1 + vy * 0.25; // si stringe in alto, si allarga in basso
    vx *= k * (1 + Math.sin(vy * 20 + vx * 9) * 0.03);
    vz *= k * 0.85;
    vy = vy * 1.25;
    p.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  add(g, geo, M.burlap, 0, 0.4, 0);
  add(g, new THREE.TorusGeometry(0.07, 0.02, 6, 14), std(0x8a6a3a), 0, 0.72, 0, [Math.PI / 2, 0, 0]);
  add(g, new THREE.ConeGeometry(0.09, 0.14, 8), M.burlap, 0, 0.82, 0);
  g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = rotY;
  parent.add(g);
}

/** Festone di bandierine colorate tra due punti (con la corda che pende). */
function bunting(parent, a, b, sag = 0.35, colors = [0xe2483a, 0xffd23f, 0x2f8f57, 0x2f7de0, 0xff8ab8]) {
  const n = Math.max(6, Math.round(a.distanceTo(b) / 0.35));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.008, 4), std(0x6b5a40));
  parent.add(rope);
  const tri = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.12, 0, 0), new THREE.Vector3(0.12, 0, 0), new THREE.Vector3(0, -0.24, 0)]);
  tri.computeVertexNormals();
  const dir = b.clone().sub(a).setY(0).normalize();
  const ry = Math.atan2(-dir.z, dir.x);
  for (let i = 1; i < n; i++) {
    const f = new THREE.Mesh(tri, std(colors[i % colors.length], { side: THREE.DoubleSide, roughness: 0.9 }));
    f.position.copy(pts[i]);
    f.rotation.set(0.08 * Math.sin(i), ry, 0);
    parent.add(f);
  }
}

/** Vaso di terracotta con un cespuglio fiorito. */
function flowerPot(parent, x, y, z, color = 0xff6fa8, s = 1) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.2, 0.14, 0.3, 16), std(0xc0643a), 0, 0.15, 0);
  add(g, new THREE.TorusGeometry(0.2, 0.03, 6, 16), std(0xd0744a), 0, 0.3, 0, [Math.PI / 2, 0, 0]);
  const rng = mulberry32(Math.floor(x * 100 + z * 10));
  for (let i = 0; i < 6; i++) add(g, new THREE.IcosahedronGeometry(0.11, 1), std(0x3f7a2a), (rng() - 0.5) * 0.22, 0.38 + rng() * 0.12, (rng() - 0.5) * 0.22);
  for (let i = 0; i < 9; i++) add(g, new THREE.IcosahedronGeometry(0.045, 0), std(color), (rng() - 0.5) * 0.3, 0.45 + rng() * 0.12, (rng() - 0.5) * 0.3);
  g.position.set(x, y, z); g.scale.setScalar(s);
  parent.add(g);
}

/** Attrezzi agricoli appesi: rastrello, pala, zappa e falcetto. */
function hangingTools(parent, x, y, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = std(0xa77a48), steel = std(0xb8c0c8, { metalness: 0.8, roughness: 0.3 });
  // rastrello
  add(g, new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8), wood, -0.6, 0, 0);
  add(g, rbox(0.4, 0.04, 0.04, 0.01), steel, -0.6, -0.72, 0);
  for (let i = 0; i < 7; i++) add(g, new THREE.CylinderGeometry(0.008, 0.006, 0.1, 5), steel, -0.78 + i * 0.06, -0.79, 0.01);
  // pala
  add(g, new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), wood, -0.15, 0.08, 0);
  add(g, rbox(0.12, 0.05, 0.04, 0.01), wood, -0.15, 0.7, 0);
  const blade = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), steel);
  blade.scale.set(1, 1.5, 0.3); blade.position.set(-0.15, -0.62, 0); blade.rotation.x = Math.PI;
  g.add(blade);
  // zappa
  add(g, new THREE.CylinderGeometry(0.02, 0.02, 1.3, 8), wood, 0.3, 0, 0);
  add(g, rbox(0.2, 0.14, 0.02, 0.01), steel, 0.3, -0.66, 0.06, [0.4, 0, 0]);
  // falcetto
  add(g, new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8), wood, 0.7, -0.2, 0);
  add(g, new THREE.TorusGeometry(0.16, 0.018, 6, 20, Math.PI * 1.1), steel, 0.78, 0.02, 0, [0, 0, 0.3]);
  // ganci
  for (const hx of [-0.6, -0.15, 0.3, 0.7]) add(g, new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), M.iron, hx, 0.7, 0.03);
  g.position.set(x, y, z); g.rotation.y = rotY;
  parent.add(g);
}

// ---------------------------------------------------------------------------
// Lastricato della piazza
// ---------------------------------------------------------------------------
function plaza(parent) {
  const g = new THREE.Group();
  const size = HUB_HALF * 2;
  const rng = mulberry32(2112);
  // Fondo (le fughe tra i mattoni): malta calda e scura.
  const base = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), std(0x7a6450, { roughness: 1 }));
  base.position.y = 0.008;
  base.receiveShadow = true;
  g.add(base);
  // Mattoni veri (instanced): colori leggermente diversi e ognuno sporge di
  // pochissimo dal pavimento, in modo irregolare. Attorno all'albero i mattoni
  // girano in cerchi concentrici.
  const items = [];
  const BW = 0.62, BD = 0.31, GAP = 0.035;
  const RING_OUT = 7.2;
  for (let z = -HUB_HALF + BD / 2 + 0.2, row = 0; z < HUB_HALF - 0.2; z += BD + GAP, row++) {
    const off = (row % 2) * (BW + GAP) / 2;
    for (let x = -HUB_HALF + BW / 2 + 0.2 - off; x < HUB_HALF - 0.2; x += BW + GAP) {
      if (Math.hypot(x, z) < RING_OUT + 0.25) continue;
      items.push([x, z, 0, BW, BD]);
    }
  }
  for (let r = 3.65; r < RING_OUT; r += BD + GAP) {
    const n = Math.floor((2 * Math.PI * r) / (BW + GAP));
    const sh = rng() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = sh + (i / n) * Math.PI * 2;
      items.push([Math.cos(a) * r, Math.sin(a) * r, -a + Math.PI / 2, ((2 * Math.PI * r) / n) - GAP, BD]);
    }
  }
  const brickGeo = new THREE.BoxGeometry(1, 1, 1);
  brickGeo.translate(0, 0.5, 0);
  const bricks = new THREE.InstancedMesh(brickGeo, std(0xffffff, { roughness: 0.88 }), items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  // tavolozza: pietra calda, sabbia, terracotta chiara, qualche mattone più scuro
  const pal = [[0.09, 0.3, 0.64], [0.1, 0.24, 0.58], [0.08, 0.34, 0.54], [0.11, 0.22, 0.7], [0.06, 0.38, 0.5], [0.1, 0.16, 0.6]];
  items.forEach(([x, z, rot, w, d], i) => {
    q.setFromAxisAngle(up, rot + (rng() - 0.5) * 0.03);
    const h = 0.02 + rng() * 0.035; // sporgenza minima e irregolare
    m.compose(new THREE.Vector3(x + (rng() - 0.5) * 0.02, 0, z + (rng() - 0.5) * 0.02), q, new THREE.Vector3(w * (0.97 + rng() * 0.03), h, d * (0.96 + rng() * 0.04)));
    bricks.setMatrixAt(i, m);
    const p = pal[Math.floor(rng() * pal.length)];
    col.setHSL(p[0] + (rng() - 0.5) * 0.015, p[1] + (rng() - 0.5) * 0.08, p[2] + (rng() - 0.5) * 0.07);
    bricks.setColorAt(i, col);
  });
  bricks.receiveShadow = true;
  g.add(bricks);
  // Cordolo di pietre squadrate lungo il bordo, aperto in corrispondenza dei viottoli.
  const stones = [];
  const step = 0.8;
  for (let t = -HUB_HALF + step / 2; t < HUB_HALF; t += step) {
    if (Math.abs(t) < 2.8) continue;
    stones.push([t, -HUB_HALF], [t, HUB_HALF], [-HUB_HALF, t], [HUB_HALF, t]);
  }
  const curbGeo = rbox(0.76, 0.16, 0.3, 0.04, 2);
  const curb = new THREE.InstancedMesh(curbGeo, std(0xffffff, { roughness: 0.95 }), stones.length);
  stones.forEach(([x, z], i) => {
    const alongX = Math.abs(z) === HUB_HALF;
    q.setFromAxisAngle(up, alongX ? 0 : Math.PI / 2);
    const k = 0.92 + ((i * 7919) % 13) / 100;
    m.compose(new THREE.Vector3(x, 0.07, z), q, new THREE.Vector3(1, k, 1));
    curb.setMatrixAt(i, m);
    col.setHSL(0.08, 0.08 + rng() * 0.08, 0.5 + rng() * 0.12);
    curb.setColorAt(i, col);
  });
  curb.receiveShadow = true;
  curb.castShadow = true;
  g.add(curb);
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// Chiosco attrezzi
// ---------------------------------------------------------------------------
function buildKiosk(lights, glass) {
  const k = new THREE.Group();
  const { planks, darkWood, beam, trim } = M;
  add(k, rbox(4.8, 0.2, 3.4, 0.04), darkWood, 0, 0.1, 0);                                // pedana
  add(k, rbox(4.2, 2.6, 0.22, 0.05), planks, 0, 1.48, -1.29);                            // parete di fondo
  for (const sx of [-1, 1]) add(k, rbox(0.22, 2.6, 2.5, 0.05), planks, sx * 2.04, 1.48, 0); // pareti laterali
  // Zoccolo e cornici bianche.
  add(k, rbox(4.4, 0.18, 0.3, 0.04), trim, 0, 0.3, -1.26);
  for (const sx of [-1, 1]) add(k, rbox(0.3, 0.18, 2.7, 0.04), trim, sx * 2.05, 0.3, 0);
  // Bancone con piano scuro e pannelli a riquadri.
  add(k, rbox(4.0, 1.05, 0.55, 0.03), planks, 0, 0.72, 1.0);
  add(k, rbox(4.4, 0.16, 0.86, 0.06), darkWood, 0, 1.3, 1.0);
  for (let i = 0; i < 4; i++) add(k, rbox(0.8, 0.6, 0.04, 0.02), trim, -1.5 + i, 0.72, 1.29);
  for (let i = 0; i < 4; i++) add(k, rbox(0.68, 0.48, 0.05, 0.02), M.planksRed, -1.5 + i, 0.72, 1.3);
  // Pilastri d'angolo squadrati con capitello.
  for (const sx of [-2.1, 2.1]) {
    for (const z of [-1.3, 1.3]) {
      add(k, rbox(0.34, 3.1, 0.34, 0.06), beam, sx, 1.65, z);
      add(k, rbox(0.46, 0.18, 0.46, 0.06), darkWood, sx, 3.18, z);
      add(k, rbox(0.44, 0.16, 0.44, 0.05), darkWood, sx, 0.28, z);
      for (const d of [-1, 1]) add(k, rbox(0.12, 0.6, 0.12, 0.04), beam, sx - Math.sign(sx) * 0.25, 2.85, z + d * 0.0001, [0, 0, Math.sign(sx) * 0.75]);
    }
  }
  // Tetto a due falde con tegole e travi sporgenti.
  const tiles = new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([4, 2], 3), roughness: 0.7 });
  for (const side of [-1, 1]) add(k, rbox(5.0, 0.1, 2.0, 0.02), tiles, 0, 3.55, side * 0.82, [side * 0.52, 0, 0]);
  add(k, rbox(5.3, 0.26, 0.26, 0.06), darkWood, 0, 4.07, 0);
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) add(k, rbox(0.15, 0.15, 2.1, 0.04), darkWood, -2.0 + i, 3.45, side * 0.86, [side * 0.52, 0, 0]);
  // Frontone triangolare.
  const gable = new THREE.Shape();
  gable.moveTo(-2.1, 0); gable.lineTo(2.1, 0); gable.lineTo(0, 0.95); gable.closePath();
  for (const z of [-1.3, 1.3]) {
    const gm = add(k, new THREE.ShapeGeometry(gable), planks.clone(), 0, 3.1, z, [0, z < 0 ? Math.PI : 0, 0]);
    gm.material.side = THREE.DoubleSide;
  }
  // Tendone a righe sopra il bancone.
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.3, 1, 6), new THREE.MeshStandardMaterial({ map: makeAwningTexture('#e2483a', '#fff6e6', 12), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
  awn.position.set(0, 2.7, 1.75);
  awn.rotation.x = -1.05;
  awn.castShadow = true;
  k.add(awn);
  // Insegna incorniciata.
  const signTex = makeSignTexture([{ text: 'ATTREZZI', size: 92, color: '#7a2a16' }, { text: 'chiosco del campo', size: 34, weight: 'normal', color: '#5b3a1e' }], { bg: '#fbefd5', border: '#7a4a28' });
  add(k, rbox(3.0, 1.2, 0.16, 0.05), darkWood, 0, 3.48, 1.36);
  add(k, new THREE.PlaneGeometry(2.7, 0.95), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }), 0, 3.48, 1.447).castShadow = false;
  // Parete degli attrezzi esposti (pannello forato).
  add(k, rbox(3.4, 1.3, 0.04, 0.01), std(0xd9b98a), 0, 2.0, -1.16);
  const steel = std(0xc8d0d8, { metalness: 0.85, roughness: 0.25 });
  const red = std(0xd23a2a), blue = std(0x2f7de0), glove = std(0xc8a165);
  add(k, rbox(0.05, 0.45, 0.03, 0.01), steel, -1.2, 2.15, -1.11, [0, 0, 0.3]);
  add(k, rbox(0.05, 0.45, 0.03, 0.01), steel, -1.05, 2.15, -1.11, [0, 0, -0.3]);
  add(k, new THREE.TorusGeometry(0.07, 0.02, 8, 20), red, -1.24, 1.88, -1.11);
  add(k, new THREE.TorusGeometry(0.07, 0.02, 8, 20), red, -1.0, 1.88, -1.11);
  for (const ox of [-0.45, -0.2]) add(k, rbox(0.18, 0.28, 0.06, 0.03), glove, ox, 2.1, -1.11, [0, 0, ox * 0.4]);
  add(k, rbox(0.035, 1.1, 0.035, 0.01), std(0x8a5a33), 0.5, 2.0, -1.11);
  add(k, rbox(0.4, 0.04, 0.04, 0.01), steel, 0.5, 2.55, -1.11);
  add(k, rbox(0.12, 0.7, 0.12, 0.04), blue, 1.2, 2.0, -1.1, [0, 0, 0.5]);
  add(k, rbox(0.3, 0.35, 0.2, 0.05), blue, 1.35, 1.65, -1.05);
  // Mensola con barattoli.
  add(k, rbox(3.4, 0.05, 0.25, 0.01), darkWood, 0, 2.78, -1.05);
  for (let i = 0; i < 7; i++) add(k, rbox(0.14, 0.2, 0.14, 0.03), std([0xd23a2a, 0x2f7de0, 0xe0b030, 0x3f8f2f][i % 4]), -1.4 + i * 0.47, 2.9, -1.05);
  // Oggetti sul bancone.
  add(k, rbox(0.4, 0.25, 0.3, 0.04), red, -1.3, 1.45, 1.0);
  add(k, rbox(0.22, 0.3, 0.22, 0.05), blue, 1.4, 1.47, 1.0);
  add(k, rbox(0.5, 0.06, 0.14, 0.02), steel, 0.3, 1.35, 1.05, [0, 0.3, 0]);
  // Arredo esterno.
  barrel(k, -2.75, 1.7, 0.95);
  crate(k, 2.85, 0, 0.3, 0.6, 0.3);
  crate(k, 2.8, 0.6, 0.35, 0.45, -0.2);
  crate(k, 2.85, 0, 1.05, 0.5, 0.1);
  planter(k, 0, 2.05, 2.2, [0xff6fa8, 0xffffff, 0xff9ec4]);
  lampPost(k, -2.75, 2.75, 0, lights, glass, true);
  // --- Dettagli v0.5 ---
  for (const side of [-1, 1]) shingles(k, 5.0, 2.0, 0, 3.55, side * 0.82, side * 0.52, 0xb4462e, 10 + side);
  boards(k, 4.1, 2.5, 0, 1.45, -1.43, 0, 0xb47a46, 3);
  for (const sx of [-1, 1]) boards(k, 2.4, 2.5, sx * 2.19, 1.45, 0, Math.PI / 2, 0xb47a46, 4 + sx);
  hangingTools(k, -2.2, 1.85, 0.2, -Math.PI / 2);
  hangingTools(k, 2.2, 1.85, -0.3, Math.PI / 2);
  sack(k, -2.75, 0.2, 0.6, 0.9, 0.3);
  sack(k, -2.55, 0.2, -0.2, 0.8, -0.5);
  flowerPot(k, -2.0, 1.33, 1.05, 0xffd23f, 0.6);
  flowerPot(k, 1.95, 1.33, 1.05, 0xff6fa8, 0.6);
  bunting(k, new THREE.Vector3(-2.1, 3.05, 1.42), new THREE.Vector3(2.1, 3.05, 1.42), 0.3);
  // lanterna appesa sotto la gronda
  add(k, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), M.iron, 1.6, 2.95, 1.55);
  const lan = add(k, rbox(0.16, 0.22, 0.16, 0.03), M.glass, 1.6, 2.72, 1.55);
  glass.push(lan.material);
  add(k, new THREE.ConeGeometry(0.13, 0.1, 4), M.iron, 1.6, 2.88, 1.55, [0, Math.PI / 4, 0]);
  return k;
}

// ---------------------------------------------------------------------------
// Punto vendita
// ---------------------------------------------------------------------------
function buildMarket(lights, glass) {
  const s = new THREE.Group();
  const { planks, darkWood, beam, trim } = M;
  add(s, rbox(4.8, 0.2, 3.4, 0.04), darkWood, 0, 0.1, 0);
  add(s, rbox(4.2, 1.05, 0.6, 0.03), planks, 0, 0.72, 1.05);
  add(s, rbox(4.5, 0.16, 0.86, 0.06), darkWood, 0, 1.3, 1.05);
  for (let i = 0; i < 4; i++) add(s, rbox(0.82, 0.6, 0.04, 0.02), trim, -1.55 + i * 1.03, 0.72, 1.36);
  for (let i = 0; i < 4; i++) add(s, rbox(0.7, 0.48, 0.05, 0.02), std(0x2f7d4f), -1.55 + i * 1.03, 0.72, 1.37);
  for (const sx of [-2.15, 2.15]) {
    for (const z of [-1.35, 1.35]) {
      add(s, rbox(0.32, 3.2, 0.32, 0.06), beam, sx, 1.6, z);
      add(s, rbox(0.44, 0.16, 0.44, 0.06), darkWood, sx, 3.2, z);
      add(s, rbox(0.42, 0.16, 0.42, 0.05), darkWood, sx, 0.28, z);
    }
  }
  // Tetto in tela a due falde (righe verde/crema) con mantovana a smerli.
  const canvasMat = new THREE.MeshStandardMaterial({ map: makeAwningTexture('#2f8f57', '#f7f2e4', 12), side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
  for (const side of [-1, 1]) {
    // Falda costruita sul davanti e ruotata di 180° per il retro (smerli sempre sulla gronda).
    const pivot = new THREE.Group();
    pivot.rotation.y = side < 0 ? Math.PI : 0;
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.95), canvasMat);
    roof.rotation.x = -Math.PI / 2 + 0.55;
    roof.position.set(0, 3.68, 0.83);
    roof.castShadow = true;
    pivot.add(roof);
    s.add(pivot);
  }
  add(s, rbox(5.1, 0.24, 0.24, 0.06), darkWood, 0, 4.17, 0);
  for (const z of [-1.4, 1.4]) {
    const val = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.6), canvasMat);
    val.position.set(0, 3.05, z);
    s.add(val);
  }
  // Insegna.
  const price = COTTON_PRICE.toLocaleString('it-IT', { minimumFractionDigits: 2 });
  const signTex = makeSignTexture([{ text: 'PUNTO VENDITA', size: 70, color: '#1f5d33' }, { text: `${price} $ per ogni batuffolo`, size: 38, weight: 'normal', color: '#5b3a1e' }], { bg: '#fbf5e8', border: '#2f7d4f' });
  // L'insegna sta davanti alla gronda, sopra la mantovana (non attraversa il tetto).
  add(s, rbox(3.1, 1.15, 0.16, 0.05), darkWood, 0, 3.85, 1.8);
  add(s, new THREE.PlaneGeometry(2.8, 0.9), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }), 0, 3.85, 1.887).castShadow = false;
  for (const sx of [-1.2, 1.2]) add(s, rbox(0.06, 0.5, 0.06, 0.015), M.iron, sx, 3.25, 1.78);
  // Bilancia a piatti (ottone) sul bancone.
  const brass = std(0xd4a640, { metalness: 0.75, roughness: 0.3 });
  add(s, rbox(0.6, 0.06, 0.36, 0.02), darkWood, -1.1, 1.36, 1.05);
  add(s, new THREE.CylinderGeometry(0.025, 0.03, 0.5, 16), brass, -1.1, 1.62, 1.05);
  add(s, rbox(0.7, 0.03, 0.03, 0.01), brass, -1.1, 1.86, 1.05);
  for (const sx of [-0.32, 0.32]) {
    add(s, new THREE.CylinderGeometry(0.004, 0.004, 0.25, 4), brass, -1.1 + sx, 1.74, 1.05);
    add(s, new THREE.CylinderGeometry(0.13, 0.1, 0.03, 32), brass, -1.1 + sx, 1.61, 1.05);
  }
  add(s, rbox(0.18, 0.1, 0.16, 0.05, 3), M.cotton, -1.42, 1.67, 1.05);
  // Cassetta dei soldi e pile di monete.
  add(s, rbox(0.45, 0.22, 0.32, 0.03), std(0x8a2d1f), 0.9, 1.43, 1.05);
  for (let i = 0; i < 6; i++) add(s, new THREE.CylinderGeometry(0.05, 0.05, 0.014, 24), brass, 1.32 + (i % 2) * 0.004, 1.33 + i * 0.015, 1.0);
  // Cassette di cotone sul bancone.
  for (const x of [0.1, -0.35]) {
    add(s, rbox(0.38, 0.18, 0.3, 0.02), M.crate, x, 1.42, 1.0);
    add(s, rbox(0.34, 0.12, 0.26, 0.06, 3), M.cotton, x, 1.54, 1.0);
  }
  // Balle di cotone accatastate a lato.
  cottonBale(s, 3.15, 0, -0.6, 0.1);
  cottonBale(s, 3.05, 0, 0.3, -0.05);
  cottonBale(s, 3.1, 0.68, -0.15, 0.2);
  cottonBale(s, -3.15, 0, -0.4, -0.15);
  hayBale(s, -3.1, 0, 0.7, 0.2);
  planter(s, 0, 2.15, 2.2, [0xff8a3d, 0xffd23f, 0xffffff]);
  lampPost(s, 2.95, 2.7, Math.PI, lights, glass, true);

  // --- Dettagli v0.5 ---
  boards(s, 4.1, 1.0, 0, 0.72, 0.74, 0, 0xb47a46, 21);
  sack(s, 2.95, 0, 1.1, 1.0, 0.4);
  sack(s, 2.6, 0, 1.45, 0.85, -0.3);
  sack(s, -2.8, 0, 1.25, 0.9, 0.2);
  flowerPot(s, -1.9, 1.33, 1.1, 0xffffff, 0.6);
  bunting(s, new THREE.Vector3(-2.15, 3.0, 1.45), new THREE.Vector3(2.15, 3.0, 1.45), 0.28, [0xfff6e6, 0x2f8f57, 0xffd23f]);
  for (const sx of [-1, 1]) bunting(s, new THREE.Vector3(sx * 2.2, 3.0, 1.4), new THREE.Vector3(sx * 2.2, 3.0, -1.4), 0.25, [0xfff6e6, 0x2f8f57, 0xffd23f]);
  // lavagnetta dei prezzi sul cavalletto
  const board = new THREE.Group();
  add(board, rbox(0.7, 0.9, 0.04, 0.02), std(0x2a3a30), 0, 0.85, 0);
  add(board, rbox(0.78, 0.98, 0.03, 0.02), M.darkWood, 0, 0.85, -0.02);
  for (const sx of [-1, 1]) add(board, rbox(0.05, 1.3, 0.05, 0.01), M.darkWood, sx * 0.34, 0.6, -0.1, [0.25, 0, 0]);
  const chalk = makeSignTexture([{ text: 'COTONE', size: 60, color: '#f4f1e8' }, { text: `${String(COTTON_PRICE).replace('.', ',')} $ cad.`, size: 44, weight: 'normal', color: '#ffd96a' }], { width: 256, height: 320, bg: '#2a3a30', border: '#2a3a30' });
  add(board, new THREE.PlaneGeometry(0.62, 0.8), new THREE.MeshStandardMaterial({ map: chalk, roughness: 0.95 }), 0, 0.85, 0.025);
  board.position.set(-1.2, 0, 2.2);
  board.rotation.y = 0.35;
  s.add(board);
  // Un solo venditore dietro al bancone (v0.5).
  const people = createSellers().slice(0, 1);
  people[0].position.set(-0.2, 0.2, 0.1);
  for (const p of people) s.add(p);
  return { group: s, people };
}

/** Cartello direzionale a frecce. */
function signpost() {
  const g = new THREE.Group();
  add(g, rbox(0.16, 2.7, 0.16, 0.03), M.beam, 0, 1.35, 0);
  add(g, new THREE.ConeGeometry(0.14, 0.18, 4), M.darkWood, 0, 2.79, 0, [0, Math.PI / 4, 0]);
  const dirs = [
    ['Nord ↑ cancello', 0], ['Est → cancello', -Math.PI / 2], ['Sud ↓ cancello', Math.PI], ['Ovest ← cancello', Math.PI / 2],
  ];
  dirs.forEach(([text, ry], i) => {
    const tex = makeSignTexture([{ text, size: 54 }], { width: 512, height: 128, bg: '#e8d2a6', border: '#6b4423' });
    const arm = new THREE.Group();
    arm.rotation.y = ry + Math.PI / 2;
    arm.position.y = 2.35 - i * 0.32;
    add(arm, rbox(1.25, 0.28, 0.06, 0.02), M.darkWood, 0.55, 0, 0);
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    for (const sz of [-1, 1]) {
      const p = add(arm, new THREE.PlaneGeometry(1.15, 0.24), face, 0.55, 0, sz * 0.032, [0, sz < 0 ? Math.PI : 0, 0]);
      p.castShadow = false;
    }
    g.add(arm);
  });
  return g;
}

export class Buildings {
  constructor(scene) {
    mats();
    this.lights = [];
    this.glass = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    this.plaza = plaza(this.group);
    this.kiosk = buildKiosk(this.lights, this.glass);
    this.kiosk.position.copy(KIOSK_POS);
    const market = buildMarket(this.lights, this.glass);
    this.market = market.group;
    this.market.position.copy(SELL_POS);
    this.people = market.people;
    this.post = signpost();
    this.post.position.set(3.8, 0, 15.2);
    this.group.add(this.kiosk, this.market, this.post);

    // La grande quercia al centro della piazza.
    this.tree = buildBigTree();
    this.group.add(this.tree);

    // Arredo della piazza.
    well(this.group, -11.5, 9.5);
    bench(this.group, -7.5, 15.6, Math.PI);
    bench(this.group, 7.5, 15.6, Math.PI);
    bench(this.group, -15.8, -2.5, -Math.PI / 2);
    bench(this.group, 15.8, -2.5, Math.PI / 2);
    cart(this.group, 11.8, 9.8, -0.5);
    noticeBoard(this.group, -17.6, 4.5, Math.PI / 2);
    planter(this.group, -17.4, -17.4, 1.6, [0xffd23f, 0xff6fa8], Math.PI / 4);
    planter(this.group, 17.4, -17.4, 1.6, [0xffffff, 0xff8a3d], -Math.PI / 4);
    planter(this.group, -17.4, 17.4, 1.6, [0xff8a3d, 0xffffff], -Math.PI / 4);
    planter(this.group, 17.4, 17.4, 1.6, [0xff6fa8, 0xffd23f], Math.PI / 4);
    hayBale(this.group, 17.4, 0, 5.2, Math.PI / 2);
    hayBale(this.group, 17.4, 0.5, 5.4, Math.PI / 2 + 0.2);
    crate(this.group, -17.4, 0, 8.6, 0.55, 0.4);
    crate(this.group, -17.0, 0, 9.4, 0.5, -0.3);
    barrel(this.group, -17.2, 10.6, 0.9);
    barrel(this.group, 16.9, 11.0, 0.9);
    // Lampioni: agli angoli, all'ingresso sud e attorno all'albero.
    lampPost(this.group, -18.2, 18.2, -Math.PI / 4 * 3, this.lights, this.glass, true);
    lampPost(this.group, 18.2, 18.2, -Math.PI / 4, this.lights, this.glass, true);
    lampPost(this.group, -18.2, -18.2, Math.PI / 4 * 3, this.lights, this.glass, false);
    lampPost(this.group, 18.2, -18.2, Math.PI / 4, this.lights, this.glass, false);
    lampPost(this.group, -3.6, 18.4, Math.PI, this.lights, this.glass, false);
    lampPost(this.group, 3.6, 18.4, Math.PI, this.lights, this.glass, false);
    for (const [x, z] of [[-6, 6], [6, 6], [-6, -6], [6, -6]]) lampPost(this.group, x, z, Math.atan2(x, z), this.lights, this.glass, false, 2.8);

    // Collisori circolari (x, z, raggio).
    this.colliders = [
      { x: 0, z: 0, r: TREE_RING_R + 0.25 },
      { x: KIOSK_POS.x, z: KIOSK_POS.z + 0.2, r: 2.3 },
      { x: SELL_POS.x, z: SELL_POS.z + 0.1, r: 2.4 },
      { x: 3.8, z: 15.2, r: 0.3 },
      { x: -11.5, z: 9.5, r: 1.35 },
      { x: 11.8, z: 9.8, r: 1.3 },
      { x: -7.5, z: 15.6, r: 0.7 },
      { x: 7.5, z: 15.6, r: 0.7 },
      { x: -15.8, z: -2.5, r: 0.7 },
      { x: 15.8, z: -2.5, r: 0.7 },
      { x: -17.6, z: 4.5, r: 0.5 },
      ...[[-6, 6], [6, 6], [-6, -6], [6, -6]].map(([x, z]) => ({ x, z, r: 0.25 })),
    ];
    // Tante mesh piccole → poche mesh grandi (molte meno chiamate di disegno).
    this.mergeInfo = mergeStatic(this.group, [this.tree, ...this.people]);
    this.night = 0;
    this.pointLightsOn = true;
  }

  /** I venditori salutano dopo una vendita. */
  celebrate() {
    for (const p of this.people) p.userData.wave = 1.6;
  }

  setQuality(preset) {
    this.pointLightsOn = preset.pointLights;
    for (const l of this.lights) {
      l.visible = preset.pointLights;
      l.castShadow = false;
    }
    this.setNight(this.night);
  }

  /** 0 = giorno … 1 = notte: lampioni accesi e lanterne che brillano. */
  setNight(n) {
    this.night = n;
    const on = Math.min(1, n * 1.6);
    for (const l of this.lights) l.intensity = l.userData.base * on;
    for (const g of this.glass) g.emissiveIntensity = 0.15 + on * 2.6;
  }

  update(dt, time, playerPos) {
    const target = playerPos ? new THREE.Vector3(playerPos.x, 1.6, playerPos.z) : null;
    for (const p of this.people) animatePerson(p, dt, time, target);
    this.tree.userData.update(time);
  }
}
