/**
 * ToolViewModel – l'utensile visibile in prima persona (in basso a destra).
 * Ogni utensile ha un modello semplice e un'animazione di raccolta la cui
 * velocità dipende dal tempo di raccolta effettivo (upgrade + utensile).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TOOL_BY_ID } from '../config/balance.js';

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
}

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * Mano in prima persona: palmo smussato, quattro dita a tre falangi (con unghie),
 * pollice opponibile, polso e manica con polsino. Le dita si chiudono durante la
 * raccolta (g.userData.fingers: giunti da ruotare).
 */
function buildHand(g, gloved) {
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8b48c, roughness: 0.55, metalness: 0, emissive: 0x3a1408, emissiveIntensity: 0.12 });
  const glove = new THREE.MeshStandardMaterial({ color: TOOL_BY_ID.gloves.color, roughness: 0.92 });
  const m = gloved ? glove : skin;
  const nail = new THREE.MeshStandardMaterial({ color: 0xf6d7c6, roughness: 0.3 });
  const hand = new THREE.Group();
  // Palmo: leggermente bombato, più largo verso le nocche.
  const palmGeo = new RoundedBoxGeometry(0.085, 0.03, 0.09, 4, 0.014);
  const pp = palmGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const z = pp.getZ(i);
    pp.setX(i, pp.getX(i) * (1 + (-z / 0.09) * 0.18));
    pp.setY(i, pp.getY(i) + Math.cos(pp.getX(i) * 18) * 0.003);
  }
  palmGeo.computeVertexNormals();
  const palm = new THREE.Mesh(palmGeo, m);
  hand.add(palm);
  // Dita: lunghezze naturali (indice, medio, anulare, mignolo).
  const fingers = [];
  const lens = [0.026, 0.029, 0.027, 0.021];
  const radii = [0.0088, 0.0092, 0.0086, 0.0075];
  for (let f = 0; f < 4; f++) {
    const x = -0.031 + f * 0.0205;
    let parent = new THREE.Group();
    parent.position.set(x, 0.002, -0.045);
    parent.rotation.y = (f - 1.5) * -0.05;
    hand.add(parent);
    const joints = [];
    for (let k = 0; k < 3; k++) {
      const len = lens[f] * [1, 0.78, 0.66][k];
      const r = radii[f] * [1, 0.93, 0.86][k];
      const joint = k === 0 ? parent : new THREE.Group();
      if (k > 0) { joint.position.z = -[lens[f], lens[f] * 0.78][k - 1]; parent.add(joint); }
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
      seg.rotation.x = Math.PI / 2;
      seg.position.z = -len / 2;
      joint.add(seg);
      if (k === 2 && !gloved) {
        const n = new THREE.Mesh(new RoundedBoxGeometry(r * 1.5, r * 0.5, len * 0.75, 2, r * 0.22), nail);
        n.position.set(0, r * 0.78, -len * 0.62);
        joint.add(n);
      }
      joints.push(joint);
      parent = joint;
    }
    fingers.push(joints);
  }
  // Pollice: parte dal lato del palmo, ruotato verso l'interno.
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-0.043, -0.006, -0.005);
  thumbBase.rotation.set(0.2, 0.75, 0.5);
  hand.add(thumbBase);
  const tb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.026, 6, 14), m);
  tb.rotation.x = Math.PI / 2; tb.position.z = -0.013;
  thumbBase.add(tb);
  const thumbTip = new THREE.Group();
  thumbTip.position.z = -0.03;
  thumbBase.add(thumbTip);
  const tt = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.02, 6, 14), m);
  tt.rotation.x = Math.PI / 2; tt.position.z = -0.011;
  thumbTip.add(tt);
  if (!gloved) {
    const tn = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.005, 0.014, 2, 0.002), nail);
    tn.position.set(0, 0.009, -0.016);
    thumbTip.add(tn);
  }
  // Polso, polsino (guanto) e manica.
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.07, 20), m);
  wrist.rotation.x = Math.PI / 2;
  wrist.scale.set(1.25, 0.75, 1);
  wrist.position.set(0, -0.002, 0.07);
  hand.add(wrist);
  if (gloved) {
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.042, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 }));
    cuff.rotation.x = Math.PI / 2; cuff.scale.set(1.2, 0.8, 1);
    cuff.position.z = 0.1;
    hand.add(cuff);
  }
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3a6ea5, roughness: 0.85 });
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.3, 24), sleeveMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.004, 0.27);
  hand.add(sleeve);
  const cuffRing = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 10, 32), new THREE.MeshStandardMaterial({ color: 0x2c5683, roughness: 0.8 }));
  cuffRing.position.set(0, -0.004, 0.125);
  hand.add(cuffRing);
  // Posa: palmo verso il basso, leggermente ruotato verso il centro dello schermo.
  hand.rotation.set(0.25, 0.45, 0.45);
  hand.scale.setScalar(1.4);
  hand.position.set(-0.01, 0.06, 0.0);
  g.add(hand);
  g.userData.fingers = fingers;
  g.userData.thumb = [thumbBase, thumbTip];
}

/** Costruisce il modello 3D dell'utensile. */
function buildTool(id) {
  const g = new THREE.Group();
  const skin = mat(0xe0ac69);
  switch (id) {
    case 'hands':
    case 'gloves': {
      buildHand(g, id === 'gloves');
      break;
    }
    case 'shears': {
      const steel = mat(0xc8d0d8, { metalness: 0.8, roughness: 0.25 });
      const b1 = box(0.02, 0.01, 0.22, steel, -0.012, 0, -0.12); b1.rotation.y = 0.08;
      const b2 = box(0.02, 0.01, 0.22, steel, 0.012, 0.012, -0.12); b2.rotation.y = -0.08;
      g.add(b1, b2);
      g.add(box(0.03, 0.03, 0.12, mat(0xd23a2a), -0.025, 0, 0.05), box(0.03, 0.03, 0.12, mat(0xd23a2a), 0.025, 0.012, 0.05));
      g.userData.blades = [b1, b2];
      break;
    }
    case 'picker': {
      g.add(box(0.025, 0.025, 0.55, mat(0x777777, { metalness: 0.6 }), 0, 0, -0.15));
      g.add(box(0.05, 0.08, 0.12, mat(0x222222), 0, -0.03, 0.12));
      const clawM = mat(TOOL_BY_ID.picker.color);
      const c1 = box(0.015, 0.06, 0.08, clawM, -0.025, 0, -0.45);
      const c2 = box(0.015, 0.06, 0.08, clawM, 0.025, 0, -0.45);
      g.add(c1, c2);
      g.userData.blades = [c1, c2];
      break;
    }
    case 'harvester': {
      const blue = mat(TOOL_BY_ID.harvester.color, { metalness: 0.3 });
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 12), blue);
      tube.rotation.x = Math.PI / 2;
      tube.position.z = -0.15;
      const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.08, 16, 1, true), mat(0x222222, { side: THREE.DoubleSide }));
      mouth.rotation.x = Math.PI / 2;
      mouth.position.z = -0.48;
      g.add(tube, mouth, box(0.06, 0.1, 0.1, mat(0x333333), 0, -0.06, 0.1));
      g.userData.nozzle = mouth;
      break;
    }
  }
  g.traverse((o) => { if (o.isMesh) o.renderOrder = 10; });
  return g;
}

export class ToolViewModel {
  constructor(camera) {
    this.root = new THREE.Group();
    this.root.position.set(0.3, -0.3, -0.5);
    this.root.scale.setScalar(0.85);
    camera.add(this.root);
    this.models = {};
    this.current = null;
    this.equipT = 1;
    this.swingPhase = 0;
    this.bobPhase = 0;
  }

  equip(id) {
    if (this.current === id) return;
    if (this.current) this.models[this.current].visible = false;
    if (!this.models[id]) {
      this.models[id] = buildTool(id);
      this.root.add(this.models[id]);
    }
    this.models[id].visible = true;
    this.current = id;
    this.equipT = 0; // animazione: l'utensile sale dal basso
  }

  /**
   * harvesting: se si sta raccogliendo; harvestTime: secondi per ciclo;
   * moving: se il giocatore cammina (oscillazione della camminata).
   */
  update(dt, { harvesting, harvestTime, moving, speed }) {
    const model = this.models[this.current];
    if (!model) return;
    this.equipT = Math.min(1, this.equipT + dt * 3);
    const equipOffset = (1 - this.equipT) * (1 - this.equipT) * -0.35;

    if (moving) this.bobPhase += dt * speed * 2.2;
    const bobX = Math.sin(this.bobPhase) * 0.012;
    const bobY = Math.abs(Math.cos(this.bobPhase)) * 0.012;

    let swing = 0;
    if (harvesting) {
      // Due "colpi" per ciclo: l'animazione accelera con la velocità di raccolta.
      this.swingPhase += (dt / harvestTime) * Math.PI * 4;
      swing = Math.sin(this.swingPhase);
    } else {
      this.swingPhase = 0;
    }
    model.position.set(bobX, bobY + equipOffset + (harvesting ? -0.02 : 0), harvesting ? -0.08 - Math.abs(swing) * 0.08 : 0);
    model.rotation.set(-0.15 + swing * 0.35, -0.1 + swing * 0.15, swing * 0.1);
    const blades = model.userData.blades;
    if (blades) {
      const open = harvesting ? (Math.sin(this.swingPhase * 2) + 1) * 0.15 : 0.05;
      blades[0].rotation.y = open;
      blades[1].rotation.y = -open;
    }
    if (model.userData.nozzle) model.userData.nozzle.rotation.z += dt * (harvesting ? 25 : 1);
    // Dita: leggermente piegate a riposo, si chiudono a pinza mentre raccogli.
    const fingers = model.userData.fingers;
    if (fingers) {
      const grab = harvesting ? (Math.sin(this.swingPhase) * 0.5 + 0.5) : 0;
      this.grab = (this.grab ?? 0) + (grab - (this.grab ?? 0)) * Math.min(1, dt * 14);
      fingers.forEach((joints, f) => {
        const rest = 0.32 + f * 0.06;
        joints[0].rotation.x = -(rest + this.grab * 0.7);
        joints[1].rotation.x = -(rest * 1.4 + this.grab * 0.9);
        joints[2].rotation.x = -(rest + this.grab * 0.6);
      });
      const [tb, tt] = model.userData.thumb;
      tb.rotation.y = 0.75 - this.grab * 0.35;
      tt.rotation.x = -0.25 - this.grab * 0.5;
    }
  }
}
