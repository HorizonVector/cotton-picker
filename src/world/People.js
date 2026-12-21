/**
 * People – personaggi stilizzati (venditori al punto vendita).
 * Corpo a capsule e sfere, cappello, animazione d'attesa (respiro, sguardo
 * verso il giocatore) e un saluto quando vendi.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makePlaidTexture } from './textures.js';

/** Parallelepipedo smussato: forme squadrate ma levigate. */
const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

function part(geo, material, x, y, z, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/**
 * opts: { skin, shirt, shirtMap, pants, hat: 'straw'|'cap', hatColor, apron, beard, hair }
 */
export function createPerson(opts) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = mat(opts.skin);
  const shirt = opts.shirtMap ? new THREE.MeshStandardMaterial({ map: opts.shirtMap, roughness: 0.85 }) : mat(opts.shirt);
  const pants = mat(opts.pants);
  const shoe = mat(0x3b2a1e);

  // Gambe e scarpe.
  for (const sx of [-0.11, 0.11]) {
    part(rb(0.15, 0.78, 0.16, 0.05), pants, sx, 0.45, 0, body);
    part(rb(0.15, 0.09, 0.26, 0.035), shoe, sx, 0.045, 0.04, body);
  }
  // Busto.
  part(rb(0.46, 0.62, 0.3, 0.1), shirt, 0, 1.1, 0, body);
  if (opts.overalls) {
    part(rb(0.47, 0.3, 0.31, 0.09), pants, 0, 0.92, 0.003, body);
    part(rb(0.22, 0.2, 0.05, 0.015), pants, 0, 1.13, 0.15, body);
    for (const sx of [-0.09, 0.09]) part(rb(0.045, 0.32, 0.03, 0.01), pants, sx, 1.28, 0.15, body);
  }
  if (opts.apron) {
    const ap = part(new THREE.BoxGeometry(0.36, 0.62, 0.03), mat(opts.apron), 0, 0.98, 0.15, body);
    ap.rotation.x = -0.04;
    part(new THREE.BoxGeometry(0.14, 0.1, 0.02), mat(0xf4ead2), 0.06, 0.92, 0.17, body); // taschino
  }
  // Braccia (pivot alla spalla per poter salutare).
  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.3, 1.36, 0);
    const arm = part(rb(0.12, 0.56, 0.13, 0.05), shirt, 0, -0.3, 0, pivot);
    arm.rotation.z = sx * 0.08;
    part(rb(0.11, 0.12, 0.11, 0.045), skin, sx * 0.02, -0.62, 0, pivot);
    pivot.rotation.z = sx * 0.12;
    body.add(pivot);
    arms.push(pivot);
  }
  // Testa.
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  part(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin, 0, -0.1, 0, head); // collo
  part(new THREE.SphereGeometry(0.16, 20, 16), skin, 0, 0.06, 0, head);
  part(new THREE.SphereGeometry(0.035, 10, 8), mat(new THREE.Color(opts.skin).multiplyScalar(0.92)), 0, 0.04, 0.16, head); // naso
  for (const sx of [-0.055, 0.055]) {
    part(new THREE.SphereGeometry(0.022, 10, 8), mat(0x1d1712, { roughness: 0.3 }), sx, 0.09, 0.14, head);
    part(new THREE.SphereGeometry(0.03, 8, 6), skin, sx * 2.6, 0.06, 0, head); // orecchie
  }
  // Sorriso.
  const smile = part(new THREE.TorusGeometry(0.045, 0.008, 6, 16, Math.PI), mat(0x7a3524), 0, 0.0, 0.145, head);
  smile.rotation.z = Math.PI;
  if (opts.beard) part(new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), mat(opts.beard), 0, 0.03, 0.03, head);
  if (opts.hair) part(new THREE.SphereGeometry(0.165, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), mat(opts.hair), 0, 0.08, -0.01, head);
  if (opts.hat === 'straw') {
    const straw = mat(opts.hatColor ?? 0xe6c46a, { roughness: 0.95 });
    part(new THREE.CylinderGeometry(0.36, 0.38, 0.025, 24), straw, 0, 0.17, 0, head);
    part(new THREE.CylinderGeometry(0.15, 0.17, 0.16, 18), straw, 0, 0.26, 0, head);
    part(new THREE.CylinderGeometry(0.171, 0.171, 0.04, 18), mat(0x8a2a1d), 0, 0.2, 0, head);
  } else if (opts.hat === 'cap') {
    const capM = mat(opts.hatColor ?? 0x2f6db5);
    part(new THREE.SphereGeometry(0.168, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), capM, 0, 0.1, 0, head);
    const visor = part(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16, 1, false, -Math.PI / 2, Math.PI), capM, 0, 0.14, 0.1, head);
    visor.rotation.y = Math.PI / 2;
  }
  body.add(head);

  root.userData = { body, head, arms, wave: 0, phase: Math.random() * 10 };
  return root;
}

/** Venditore e contadino del punto vendita. */
export function createSellers() {
  const farmer = createPerson({
    skin: 0xe9b48a, shirtMap: makePlaidTexture(), pants: 0x3c5f9e, overalls: true,
    hat: 'straw', beard: 0x8a6a4a,
  });
  const merchant = createPerson({
    skin: 0xc68a5e, shirt: 0xf2efe6, pants: 0x4a3b30, apron: 0x2f7d4f,
    hat: 'cap', hatColor: 0x2f7d4f, hair: 0x2b1d14,
  });
  return [merchant, farmer];
}

/** Animazione d'attesa: respiro, piccolo dondolio, testa verso il giocatore, saluto. */
export function animatePerson(person, dt, time, lookAt) {
  const u = person.userData;
  const t = time + u.phase;
  u.body.position.y = Math.sin(t * 2.2) * 0.008;
  u.body.rotation.y = Math.sin(t * 0.5) * 0.08;
  if (lookAt) {
    const local = person.worldToLocal(lookAt.clone());
    const yaw = Math.atan2(local.x, local.z);
    u.head.rotation.y += (THREE.MathUtils.clamp(yaw, -0.9, 0.9) - u.head.rotation.y) * Math.min(1, dt * 4);
  }
  const [left, right] = u.arms;
  if (u.wave > 0) {
    u.wave -= dt;
    right.rotation.z = 2.6 + Math.sin(t * 14) * 0.35;
    left.rotation.z = -0.12 - Math.sin(t * 7) * 0.05;
  } else {
    right.rotation.z += (0.12 + Math.sin(t * 1.3) * 0.03 - right.rotation.z) * Math.min(1, dt * 6);
    left.rotation.z = -0.12 - Math.sin(t * 1.3) * 0.03;
  }
}
