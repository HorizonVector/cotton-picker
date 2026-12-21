/**
 * Buildings – l'hub centrale: chiosco attrezzi, punto vendita con due venditori,
 * lampioni, balle di cotone, botti, casse e fiori.
 */
import * as THREE from 'three';
import { makeSignTexture, makePlanksTexture, makeRoofTilesTexture, makeBurlapTexture, makeAwningTexture } from './textures.js';
import { createSellers, animatePerson } from './People.js';

export const KIOSK_POS = new THREE.Vector3(-5.8, 0, -4.2);
export const SELL_POS = new THREE.Vector3(5.8, 0, -4.2);
export const INTERACT_DISTANCE = 4.4;

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });

function add(parent, geo, material, x, y, z, rot = null) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function barrel(parent, x, z, s = 1) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#9a6234', 10, [2, 1]), roughness: 0.85 });
  const body = new THREE.CylinderGeometry(0.36, 0.36, 0.95, 18);
  // Pancia della botte.
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const k = 1 + 0.12 * (1 - (y / 0.475) ** 2);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  body.computeVertexNormals();
  add(g, body, wood, 0, 0.475, 0);
  const band = std(0x4b4b50, { metalness: 0.6, roughness: 0.4 });
  for (const y of [0.15, 0.8]) add(g, new THREE.TorusGeometry(0.385, 0.018, 6, 24), band, 0, y, 0, [Math.PI / 2, 0, 0]);
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  parent.add(g);
  return g;
}

function crate(parent, x, y, z, s = 0.6, rotY = 0) {
  const m = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#c0915a', 4), roughness: 0.85 });
  const c = add(parent, new THREE.BoxGeometry(s, s, s), m, x, y + s / 2, z, [0, rotY, 0]);
  return c;
}

function flowerPot(parent, x, z, petal = 0xff6fa8) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.2, 0.15, 0.3, 14), std(0xb5553a), 0, 0.15, 0);
  add(g, new THREE.SphereGeometry(0.22, 12, 10), std(0x4f9e35), 0, 0.38, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    add(g, new THREE.SphereGeometry(0.055, 8, 6), std(petal, { emissive: petal, emissiveIntensity: 0.15 }), Math.cos(a) * 0.16, 0.48 + (i % 2) * 0.06, Math.sin(a) * 0.16);
  }
  g.position.set(x, 0, z);
  parent.add(g);
}

function cottonBale(parent, x, y, z, rotY = 0) {
  const burlap = new THREE.MeshStandardMaterial({ map: makeBurlapTexture(), roughness: 1 });
  const g = new THREE.Group();
  add(g, new THREE.BoxGeometry(1.0, 0.62, 0.7), burlap, 0, 0.31, 0);
  add(g, new THREE.BoxGeometry(0.98, 0.12, 0.68), std(0xffffff, { roughness: 1 }), 0, 0.66, 0); // cotone che sborda
  for (const ox of [-0.3, 0.3]) add(g, new THREE.BoxGeometry(0.04, 0.64, 0.72), std(0x5b4030), ox, 0.32, 0); // cinghie
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
}

function lantern(parent, x, z, lights) {
  const g = new THREE.Group();
  const iron = std(0x2d2d30, { metalness: 0.5, roughness: 0.5 });
  add(g, new THREE.CylinderGeometry(0.06, 0.09, 3.0, 10), iron, 0, 1.5, 0);
  add(g, new THREE.BoxGeometry(0.5, 0.05, 0.05), iron, 0.2, 2.9, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffc86a, emissiveIntensity: 2.2 }));
  bulb.position.set(0.42, 2.7, 0);
  g.add(bulb);
  add(g, new THREE.ConeGeometry(0.2, 0.16, 12), iron, 0.42, 2.88, 0);
  const light = new THREE.PointLight(0xffc77a, 3, 9, 1.6);
  light.position.copy(bulb.position);
  g.add(light);
  lights.push(light);
  g.position.set(x, 0, z);
  parent.add(g);
}

/** Chiosco attrezzi: casetta in legno con tetto di tegole e tendone a smerli. */
function buildKiosk(lights) {
  const k = new THREE.Group();
  const planks = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#b47a46', 8, [2, 1]), roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#7a4a28', 6), roughness: 0.8 });
  const trim = std(0xf2e6cc);

  add(k, new THREE.BoxGeometry(4.6, 0.18, 3.2), darkWood, 0, 0.09, 0);                 // pedana
  add(k, new THREE.BoxGeometry(4.2, 2.6, 0.12), planks, 0, 1.48, -1.25);                // parete di fondo
  for (const sx of [-1, 1]) add(k, new THREE.BoxGeometry(0.12, 2.6, 2.5), planks, sx * 2.04, 1.48, 0); // pareti laterali
  // Bancone con piano scuro e fascia decorativa.
  add(k, new THREE.BoxGeometry(4.0, 1.05, 0.55), planks, 0, 0.7, 1.0);
  add(k, new THREE.BoxGeometry(4.25, 0.08, 0.75), darkWood, 0, 1.26, 1.0);
  add(k, new THREE.BoxGeometry(4.02, 0.12, 0.57), trim, 0, 0.32, 1.0);
  // Pilastri d'angolo.
  for (const sx of [-2.1, 2.1]) for (const z of [-1.3, 1.3]) add(k, new THREE.CylinderGeometry(0.09, 0.11, 3.1, 10), darkWood, sx, 1.65, z);
  // Tetto a due falde con tegole.
  const tiles = new THREE.MeshStandardMaterial({ map: makeRoofTilesTexture([4, 2]), roughness: 0.7 });
  for (const side of [-1, 1]) {
    const roof = add(k, new THREE.BoxGeometry(5.0, 0.1, 2.0), tiles, 0, 3.55, side * 0.82, [side * 0.52, 0, 0]);
    roof.castShadow = true;
  }
  add(k, new THREE.CylinderGeometry(0.08, 0.08, 5.1, 10), darkWood, 0, 4.07, 0, [0, 0, Math.PI / 2]); // colmo
  // Frontone triangolare con insegna.
  const gable = new THREE.Shape();
  gable.moveTo(-2.1, 0); gable.lineTo(2.1, 0); gable.lineTo(0, 0.95); gable.closePath();
  for (const z of [-1.3, 1.3]) add(k, new THREE.ShapeGeometry(gable), planks, 0, 3.1, z, [0, z < 0 ? Math.PI : 0, 0]).material.side = THREE.DoubleSide;
  // Tendone a smerli sopra il bancone.
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.3), new THREE.MeshStandardMaterial({ map: makeAwningTexture('#e2483a', '#fff6e6', 12), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
  awn.position.set(0, 2.7, 1.75);
  awn.rotation.x = -1.05;
  awn.castShadow = true;
  k.add(awn);
  // Insegna appesa.
  const signTex = makeSignTexture([{ text: 'ATTREZZI', size: 92, color: '#7a2a16' }, { text: '★ chiosco del campo ★', size: 34, weight: 'normal', color: '#5b3a1e' }], { bg: '#fbefd5', border: '#7a4a28' });
  add(k, new THREE.BoxGeometry(2.7, 0.95, 0.08), new THREE.MeshStandardMaterial({ map: signTex }), 0, 3.48, 1.42);
  // Parete degli attrezzi esposti.
  const peg = std(0xd9b98a);
  add(k, new THREE.BoxGeometry(3.4, 1.3, 0.04), peg, 0, 2.0, -1.17);
  const steel = std(0xc8d0d8, { metalness: 0.8, roughness: 0.25 });
  const red = std(0xd23a2a), blue = std(0x2f7de0), glove = std(0xc8a165);
  // cesoie
  add(k, new THREE.BoxGeometry(0.05, 0.45, 0.03), steel, -1.2, 2.15, -1.12, [0, 0, 0.3]);
  add(k, new THREE.BoxGeometry(0.05, 0.45, 0.03), steel, -1.05, 2.15, -1.12, [0, 0, -0.3]);
  add(k, new THREE.TorusGeometry(0.07, 0.02, 6, 12), red, -1.24, 1.88, -1.12);
  add(k, new THREE.TorusGeometry(0.07, 0.02, 6, 12), red, -1.0, 1.88, -1.12);
  // guanti
  for (const ox of [-0.45, -0.2]) add(k, new THREE.BoxGeometry(0.18, 0.28, 0.06), glove, ox, 2.1, -1.12, [0, 0, ox * 0.4]);
  // rastrello
  add(k, new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), std(0x8a5a33), 0.5, 2.0, -1.12);
  add(k, new THREE.BoxGeometry(0.4, 0.04, 0.04), steel, 0.5, 2.55, -1.12);
  // aspiracotone
  add(k, new THREE.CylinderGeometry(0.06, 0.09, 0.7, 12), blue, 1.2, 2.0, -1.1, [0, 0, 0.5]);
  add(k, new THREE.BoxGeometry(0.3, 0.35, 0.2), blue, 1.35, 1.65, -1.05);
  // Oggetti sul bancone.
  add(k, new THREE.BoxGeometry(0.4, 0.25, 0.3), red, -1.3, 1.43, 1.0);
  add(k, new THREE.CylinderGeometry(0.12, 0.12, 0.3, 14), blue, 1.4, 1.45, 1.0);
  add(k, new THREE.BoxGeometry(0.5, 0.06, 0.14), steel, 0.3, 1.33, 1.05, [0, 0.3, 0]);
  // Arredo esterno.
  barrel(k, -2.7, 1.6, 0.95);
  barrel(k, 2.75, 1.3, 0.85);
  crate(k, 2.8, 0, 0.3, 0.6, 0.3);
  crate(k, 2.75, 0.6, 0.35, 0.45, -0.2);
  flowerPot(k, -2.55, 2.4, 0xff6fa8);
  flowerPot(k, 2.2, 2.4, 0xffd23f);
  lantern(k, -2.9, 2.8, lights);
  return k;
}

/** Punto vendita: bancarella con bilancia, balle di cotone e i due venditori. */
function buildMarket(lights) {
  const s = new THREE.Group();
  const planks = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#a66e3d', 8, [2, 1]), roughness: 0.85 });
  const darkWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#6f4224', 6), roughness: 0.8 });
  add(s, new THREE.BoxGeometry(4.8, 0.18, 3.4), darkWood, 0, 0.09, 0);
  add(s, new THREE.BoxGeometry(4.2, 1.05, 0.6), planks, 0, 0.7, 1.05);
  add(s, new THREE.BoxGeometry(4.4, 0.08, 0.8), darkWood, 0, 1.26, 1.05);
  for (const sx of [-2.15, 2.15]) for (const z of [-1.35, 1.35]) add(s, new THREE.CylinderGeometry(0.08, 0.1, 3.2, 10), darkWood, sx, 1.6, z);
  // Tetto in tela verde/bianca leggermente bombato.
  const canvasMat = new THREE.MeshStandardMaterial({ map: makeAwningTexture('#2f8f57', '#f7f2e4', 12), side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
  // Mezzo cilindro con l'asse lungo x: la metà con x locale ≥ 0 diventa il "tetto" bombato.
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 4.7, 24, 1, true, 0, Math.PI), canvasMat);
  roof.rotation.z = Math.PI / 2;
  roof.scale.set(0.4, 1, 1);
  roof.position.set(0, 3.15, 0);
  roof.castShadow = true;
  s.add(roof);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.9), canvasMat);
  front.position.set(0, 2.85, 1.42);
  s.add(front);
  // Insegna.
  const signTex = makeSignTexture([{ text: 'PUNTO VENDITA', size: 70, color: '#1f5d33' }, { text: '1 $ per ogni batuffolo', size: 38, weight: 'normal', color: '#5b3a1e' }], { bg: '#fbf5e8', border: '#2f7d4f' });
  add(s, new THREE.BoxGeometry(2.8, 0.9, 0.08), new THREE.MeshStandardMaterial({ map: signTex }), 0, 3.85, 1.0);
  // Bilancia sul bancone.
  const brass = std(0xd4a640, { metalness: 0.7, roughness: 0.3 });
  add(s, new THREE.CylinderGeometry(0.3, 0.34, 0.08, 20), brass, -1.1, 1.34, 1.05);
  add(s, new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), brass, -1.1, 1.56, 1.05);
  add(s, new THREE.CylinderGeometry(0.32, 0.28, 0.06, 20), brass, -1.1, 1.78, 1.05);
  add(s, new THREE.SphereGeometry(0.22, 14, 10), std(0xffffff, { roughness: 1 }), -1.1, 1.9, 1.05);
  // Cassetta dei soldi e monete.
  add(s, new THREE.BoxGeometry(0.45, 0.22, 0.32), std(0x8a2d1f), 0.9, 1.41, 1.05);
  for (let i = 0; i < 5; i++) add(s, new THREE.CylinderGeometry(0.05, 0.05, 0.015, 12), brass, 1.3 + (i % 2) * 0.05, 1.31 + i * 0.016, 1.0);
  // Cesti di cotone sul bancone.
  for (const x of [0.1, -0.35]) {
    add(s, new THREE.CylinderGeometry(0.22, 0.17, 0.22, 16), std(0xa67c45), x, 1.41, 1.0);
    add(s, new THREE.SphereGeometry(0.2, 14, 10), std(0xffffff, { roughness: 1 }), x, 1.55, 1.0).scale.y = 0.6;
  }
  // Balle di cotone accatastate a lato.
  cottonBale(s, 3.1, 0, -0.6, 0.1);
  cottonBale(s, 3.0, 0, 0.3, -0.05);
  cottonBale(s, 3.05, 0.68, -0.15, 0.2);
  cottonBale(s, -3.1, 0, -0.4, -0.15);
  barrel(s, -3.0, 0.9, 0.9);
  flowerPot(s, -2.5, 2.3, 0xff8a3d);
  lantern(s, 3.0, 2.6, lights);

  // I due venditori dietro al bancone.
  const people = createSellers();
  people[0].position.set(0.7, 0.18, 0.1);
  people[1].position.set(-0.9, 0.18, 0.15);
  people[1].rotation.y = 0.15;
  for (const p of people) s.add(p);
  return { group: s, people };
}

/** Cartello direzionale al centro dell'hub. */
function signpost() {
  const g = new THREE.Group();
  const wood = std(0x7a4a28);
  add(g, new THREE.CylinderGeometry(0.08, 0.1, 2.6, 8), wood, 0, 1.3, 0);
  const dirs = [
    ['Nord ↑ cancello', 0], ['Est → cancello', -Math.PI / 2], ['Sud ↓ cancello', Math.PI], ['Ovest ← cancello', Math.PI / 2],
  ];
  dirs.forEach(([text, ry], i) => {
    const tex = makeSignTexture([{ text, size: 54 }], { width: 512, height: 128, bg: '#e8d2a6', border: '#6b4423' });
    const board = add(g, new THREE.BoxGeometry(1.2, 0.28, 0.05), new THREE.MeshStandardMaterial({ map: tex }), 0, 2.3 - i * 0.32, 0, [0, ry + Math.PI / 2, 0]);
    board.translateX(0.5);
  });
  return g;
}

export class Buildings {
  constructor(scene) {
    this.lights = [];
    this.kiosk = buildKiosk(this.lights);
    this.kiosk.position.copy(KIOSK_POS);
    const market = buildMarket(this.lights);
    this.market = market.group;
    this.market.position.copy(SELL_POS);
    this.people = market.people;
    this.post = signpost();
    this.post.position.set(7.2, 0, 7.2);
    scene.add(this.kiosk, this.market, this.post);
    // Collisori circolari (x, z, raggio).
    this.colliders = [
      { x: KIOSK_POS.x, z: KIOSK_POS.z + 0.2, r: 2.3 },
      { x: SELL_POS.x, z: SELL_POS.z + 0.1, r: 2.4 },
      { x: 7.2, z: 7.2, r: 0.3 },
    ];
  }

  /** I venditori salutano dopo una vendita. */
  celebrate() {
    for (const p of this.people) p.userData.wave = 1.6;
  }

  setQuality(preset) {
    for (const l of this.lights) {
      l.visible = preset.pointLights;
      l.castShadow = false;
    }
  }

  update(dt, time, playerPos) {
    const target = playerPos ? new THREE.Vector3(playerPos.x, 1.6, playerPos.z) : null;
    for (const p of this.people) animatePerson(p, dt, time, target);
  }
}
