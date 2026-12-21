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

export const KIOSK_POS = new THREE.Vector3(-5.8, 0, -4.2);
export const SELL_POS = new THREE.Vector3(5.8, 0, -4.2);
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

/** Pozzo di pietra squadrato con tettuccio, carrucola e secchio. */
function well(parent, x, z) {
  const g = new THREE.Group();
  const stone = M.stone;
  // Vasca a quattro muretti.
  for (const [w, d, px, pz] of [[2.2, 0.32, 0, -0.94], [2.2, 0.32, 0, 0.94], [0.32, 1.56, -0.94, 0], [0.32, 1.56, 0.94, 0]]) {
    add(g, rbox(w, 0.85, d, 0.04, 2), stone, px, 0.425, pz);
    add(g, rbox(w + 0.08, 0.1, d + 0.08, 0.03), M.stoneDark, px, 0.9, pz);
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.56).rotateX(-Math.PI / 2), std(0x2a6f9a, { roughness: 0.1, metalness: 0.2 }));
  water.position.y = 0.55;
  g.add(water);
  // Montanti, traversa e tetto a due falde.
  for (const sx of [-0.94, 0.94]) add(g, rbox(0.16, 2.1, 0.16, 0.03), M.beam, sx, 1.95, 0);
  add(g, new THREE.CylinderGeometry(0.06, 0.06, 1.9, 16), M.darkWood, 0, 2.55, 0, [0, 0, Math.PI / 2]);
  add(g, rbox(0.06, 0.26, 0.26, 0.02), M.iron, 1.06, 2.55, 0);
  const tiles = new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([2, 1], 3), roughness: 0.7 });
  for (const side of [-1, 1]) add(g, rbox(2.5, 0.07, 1.25, 0.02), tiles, 0, 3.22, side * 0.5, [side * 0.62, 0, 0]);
  add(g, rbox(2.6, 0.12, 0.12, 0.03), M.darkWood, 0, 3.6, 0);
  // Secchio appeso (corda + secchio a doghe).
  add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), std(0xc9a46a), 0.2, 2.2, 0);
  const bucket = add(g, new THREE.CylinderGeometry(0.15, 0.12, 0.24, 20, 1, true), M.crate, 0.2, 1.75, 0);
  bucket.material = M.crate.clone();
  bucket.material.side = THREE.DoubleSide;
  add(g, new THREE.TorusGeometry(0.15, 0.012, 6, 24), M.iron, 0.2, 1.86, 0, [Math.PI / 2, 0, 0]);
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
// Lastricato della piazza
// ---------------------------------------------------------------------------
function plaza(parent) {
  const g = new THREE.Group();
  const size = HUB_HALF * 2;
  const pave = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: makePavingTexture([5, 5], 5), roughness: 0.92 }));
  pave.position.y = 0.012;
  pave.receiveShadow = true;
  g.add(pave);
  // Cordolo di pietre squadrate lungo il bordo, aperto in corrispondenza dei viottoli.
  const stones = [];
  const step = 0.8;
  for (let t = -HUB_HALF + step / 2; t < HUB_HALF; t += step) {
    if (Math.abs(t) < 2.8) continue;
    stones.push([t, -HUB_HALF], [t, HUB_HALF], [-HUB_HALF, t], [HUB_HALF, t]);
  }
  const curbGeo = rbox(0.76, 0.16, 0.3, 0.04, 2);
  const curb = new THREE.InstancedMesh(curbGeo, M.stoneDark, stones.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  stones.forEach(([x, z], i) => {
    const alongX = Math.abs(z) === HUB_HALF;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? 0 : Math.PI / 2);
    const k = 0.92 + ((i * 7919) % 13) / 100;
    m.compose(new THREE.Vector3(x, 0.07, z), q, new THREE.Vector3(1, k, 1));
    curb.setMatrixAt(i, m);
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
  add(k, rbox(4.2, 2.6, 0.14, 0.03), planks, 0, 1.48, -1.25);                            // parete di fondo
  for (const sx of [-1, 1]) add(k, rbox(0.14, 2.6, 2.5, 0.03), planks, sx * 2.04, 1.48, 0); // pareti laterali
  // Zoccolo e cornici bianche.
  add(k, rbox(4.3, 0.18, 0.2, 0.03), trim, 0, 0.3, -1.22);
  for (const sx of [-1, 1]) add(k, rbox(0.2, 0.18, 2.6, 0.03), trim, sx * 2.05, 0.3, 0);
  // Bancone con piano scuro e pannelli a riquadri.
  add(k, rbox(4.0, 1.05, 0.55, 0.03), planks, 0, 0.72, 1.0);
  add(k, rbox(4.3, 0.09, 0.8, 0.03), darkWood, 0, 1.28, 1.0);
  for (let i = 0; i < 4; i++) add(k, rbox(0.8, 0.6, 0.04, 0.02), trim, -1.5 + i, 0.72, 1.29);
  for (let i = 0; i < 4; i++) add(k, rbox(0.68, 0.48, 0.05, 0.02), M.planksRed, -1.5 + i, 0.72, 1.3);
  // Pilastri d'angolo squadrati con capitello.
  for (const sx of [-2.1, 2.1]) {
    for (const z of [-1.3, 1.3]) {
      add(k, rbox(0.2, 3.1, 0.2, 0.03), beam, sx, 1.65, z);
      add(k, rbox(0.28, 0.12, 0.28, 0.03), darkWood, sx, 3.18, z);
    }
  }
  // Tetto a due falde con tegole e travi sporgenti.
  const tiles = new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([4, 2], 3), roughness: 0.7 });
  for (const side of [-1, 1]) add(k, rbox(5.0, 0.1, 2.0, 0.02), tiles, 0, 3.55, side * 0.82, [side * 0.52, 0, 0]);
  add(k, rbox(5.2, 0.16, 0.16, 0.03), darkWood, 0, 4.07, 0);
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) add(k, rbox(0.08, 0.08, 2.0, 0.02), darkWood, -2.0 + i, 3.47, side * 0.86, [side * 0.52, 0, 0]);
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
  add(k, rbox(2.9, 1.1, 0.1, 0.03), darkWood, 0, 3.48, 1.38);
  add(k, new THREE.PlaneGeometry(2.7, 0.95), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }), 0, 3.48, 1.435).castShadow = false;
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
  add(s, rbox(4.4, 0.09, 0.8, 0.03), darkWood, 0, 1.28, 1.05);
  for (let i = 0; i < 4; i++) add(s, rbox(0.82, 0.6, 0.04, 0.02), trim, -1.55 + i * 1.03, 0.72, 1.36);
  for (let i = 0; i < 4; i++) add(s, rbox(0.7, 0.48, 0.05, 0.02), std(0x2f7d4f), -1.55 + i * 1.03, 0.72, 1.37);
  for (const sx of [-2.15, 2.15]) {
    for (const z of [-1.35, 1.35]) {
      add(s, rbox(0.18, 3.2, 0.18, 0.03), beam, sx, 1.6, z);
      add(s, rbox(0.26, 0.1, 0.26, 0.03), darkWood, sx, 3.2, z);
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
  add(s, rbox(5.0, 0.12, 0.12, 0.03), darkWood, 0, 4.17, 0);
  for (const z of [-1.4, 1.4]) {
    const val = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.6), canvasMat);
    val.position.set(0, 3.05, z);
    s.add(val);
  }
  // Insegna.
  const price = COTTON_PRICE.toLocaleString('it-IT', { minimumFractionDigits: 2 });
  const signTex = makeSignTexture([{ text: 'PUNTO VENDITA', size: 70, color: '#1f5d33' }, { text: `${price} $ per ogni batuffolo`, size: 38, weight: 'normal', color: '#5b3a1e' }], { bg: '#fbf5e8', border: '#2f7d4f' });
  // L'insegna sta davanti alla gronda, sopra la mantovana (non attraversa il tetto).
  add(s, rbox(3.0, 1.05, 0.1, 0.03), darkWood, 0, 3.85, 1.82);
  add(s, new THREE.PlaneGeometry(2.8, 0.9), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }), 0, 3.85, 1.876).castShadow = false;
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

  // I due venditori dietro al bancone.
  const people = createSellers();
  people[0].position.set(0.7, 0.2, 0.1);
  people[1].position.set(-0.9, 0.2, 0.15);
  people[1].rotation.y = 0.15;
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
    this.post.position.set(3.4, 0, 3.4);
    this.group.add(this.kiosk, this.market, this.post);

    // Arredo della piazza.
    well(this.group, -5.6, 5.4);
    bench(this.group, -2.4, 8.4, Math.PI);
    bench(this.group, 2.4, 8.4, Math.PI);
    cart(this.group, 6.2, 5.6, -0.5);
    noticeBoard(this.group, -9.0, 0.2, Math.PI / 2);
    planter(this.group, -8.9, -8.9, 1.6, [0xffd23f, 0xff6fa8], Math.PI / 4);
    planter(this.group, 8.9, -8.9, 1.6, [0xffffff, 0xff8a3d], -Math.PI / 4);
    hayBale(this.group, 9.0, 0, 2.2, Math.PI / 2);
    hayBale(this.group, 9.0, 0.5, 2.4, Math.PI / 2 + 0.2);
    crate(this.group, -9.0, 0, 3.0, 0.55, 0.4);
    barrel(this.group, -8.9, 4.0, 0.9);
    // Lampioni agli angoli della piazza (i due a sud con luce vera).
    lampPost(this.group, -9.3, 9.3, -Math.PI / 4 * 3, this.lights, this.glass, true);
    lampPost(this.group, 9.3, 9.3, -Math.PI / 4, this.lights, this.glass, true);
    lampPost(this.group, -9.3, -9.3, Math.PI / 4 * 3, this.lights, this.glass, false);
    lampPost(this.group, 9.3, -9.3, Math.PI / 4, this.lights, this.glass, false);

    // Collisori circolari (x, z, raggio).
    this.colliders = [
      { x: KIOSK_POS.x, z: KIOSK_POS.z + 0.2, r: 2.3 },
      { x: SELL_POS.x, z: SELL_POS.z + 0.1, r: 2.4 },
      { x: 3.4, z: 3.4, r: 0.3 },
      { x: -5.6, z: 5.4, r: 1.35 },
      { x: 6.2, z: 5.6, r: 1.3 },
      { x: -2.4, z: 8.4, r: 0.7 },
      { x: 2.4, z: 8.4, r: 0.7 },
      { x: -9.0, z: 0.2, r: 0.5 },
    ];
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
  }
}
