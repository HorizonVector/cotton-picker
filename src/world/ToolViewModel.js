/**
 * ToolViewModel – l'utensile visibile in prima persona (in basso a destra).
 * Ogni utensile ha un modello semplice e un'animazione di raccolta la cui
 * velocità dipende dal tempo di raccolta effettivo (upgrade + utensile).
 */
import * as THREE from 'three';
import { TOOL_BY_ID } from '../config/balance.js';

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
}

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Costruisce il modello 3D dell'utensile. */
function buildTool(id) {
  const g = new THREE.Group();
  const skin = mat(0xe0ac69);
  switch (id) {
    case 'hands':
    case 'gloves': {
      // Mano stilizzata: palmo arrotondato, dita a capsula, pollice e manica.
      const m = id === 'gloves' ? mat(TOOL_BY_ID.gloves.color, { roughness: 0.9 }) : skin;
      const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.06, 6, 12), m);
      palm.rotation.x = Math.PI / 2;
      palm.scale.set(1.15, 1, 0.55);
      g.add(palm);
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.055 - Math.abs(f - 1.5) * 0.008, 4, 8), m);
        finger.rotation.x = Math.PI / 2 - 0.35;
        finger.position.set(-0.033 + f * 0.022, -0.012, -0.095);
        g.add(finger);
      }
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.045, 4, 8), m);
      thumb.rotation.set(Math.PI / 2, 0, -0.9);
      thumb.position.set(-0.058, 0, -0.03);
      g.add(thumb);
      if (id === 'gloves') {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.06, 14), mat(0x8a5a2b));
        cuff.rotation.x = Math.PI / 2;
        cuff.position.z = 0.075;
        g.add(cuff);
      }
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.26, 14), mat(0x3a6ea5, { roughness: 0.9 }));
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, -0.005, 0.2);
      g.add(sleeve);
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
  }
}
