/**
 * FieldView – rappresentazione 3D delle piante di cotone con InstancedMesh
 * (poche draw call anche con ~900 piante e ~4500 batuffoli).
 *
 * Feedback visivo dello stato di ogni pianta:
 *  - batuffoli bianchi = cotone pronto (uno per pezzo rimasto);
 *  - pianta svuotata  = cespuglio più scuro + boccioli verdi che crescono durante il cooldown;
 *  - anello giallo a terra = pianta mirata (anelli più piccoli per le piante extra dell'utensile).
 */
import * as THREE from 'three';
import { mulberry32 } from '../logic/random.js';

const BOLL_READY = new THREE.Color(0xffffff);
const BOLL_BUD = new THREE.Color(0x8fbf5a);
const BUSH_FULL = new THREE.Color(0x3f7a2a);
const BUSH_EMPTY = new THREE.Color(0x5b6b2c);

export class FieldView {
  constructor(scene, field) {
    this.scene = scene;
    this.field = field;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Indici globali: offset per area.
    this.plantOffset = [];
    this.bollOffset = [];
    let plants = 0, bolls = 0;
    field.areas.forEach((a) => {
      this.plantOffset.push(plants);
      this.bollOffset.push(bolls);
      plants += a.count;
      bolls += a.count * a.def.stock;
    });
    this.totalPlants = plants;

    const stemGeo = new THREE.CylinderGeometry(0.05, 0.08, 0.9, 5);
    stemGeo.translate(0, 0.45, 0);
    const bushGeo = new THREE.IcosahedronGeometry(0.55, 0);
    bushGeo.scale(1, 0.85, 1);
    bushGeo.translate(0, 0.85, 0);
    const bollGeo = new THREE.IcosahedronGeometry(0.15, 1);

    this.stems = new THREE.InstancedMesh(stemGeo, new THREE.MeshStandardMaterial({ color: 0x5a4022 }), plants);
    this.bushes = new THREE.InstancedMesh(bushGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }), plants);
    this.bolls = new THREE.InstancedMesh(bollGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x222222 }), bolls);
    this.bushes.castShadow = true;
    this.bushes.receiveShadow = true;
    this.bolls.castShadow = true;
    this.group.add(this.stems, this.bushes, this.bolls);

    // Dati statici per pianta: posizione, rotazione, scala, offset dei batuffoli.
    this.plantData = field.areas.map((area, a) => {
      const rng = mulberry32((field.seed + a * 7919) >>> 0);
      const out = [];
      for (let i = 0; i < area.count; i++) {
        const x = area.positions[i * 2], z = area.positions[i * 2 + 1];
        const rot = rng() * Math.PI * 2;
        const scale = 0.85 + rng() * 0.35;
        const slots = [];
        for (let k = 0; k < area.def.stock; k++) {
          const ang = rot + (k / area.def.stock) * Math.PI * 2;
          const r = (0.38 + rng() * 0.12) * scale;
          slots.push(new THREE.Vector3(x + Math.cos(ang) * r, (0.75 + (k % 3) * 0.17 + rng() * 0.08) * scale, z + Math.sin(ang) * r));
        }
        out.push({ x, z, rot, scale, slots });
      }
      return out;
    });

    /** Piante in ricrescita da animare (chiave a*100000+i), riempito da updatePlant(). */
    this.regrowing = new Set();

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    field.areas.forEach((area, a) => {
      for (let i = 0; i < area.count; i++) {
        const d = this.plantData[a][i];
        q.setFromAxisAngle(up, d.rot);
        m.compose(p.set(d.x, 0, d.z), q, s.setScalar(d.scale));
        const gi = this.plantOffset[a] + i;
        this.stems.setMatrixAt(gi, m);
        this.bushes.setMatrixAt(gi, m);
        this.updatePlant(a, i, false);
      }
    });
    this._flush();

    // Indicatori di mira.
    const ringGeo = new THREE.RingGeometry(0.75, 0.95, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false });
    this.mainRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.mainRing.visible = false;
    this.extraRings = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: 0.5, depthWrite: false }));
      r.scale.setScalar(0.7);
      r.visible = false;
      this.extraRings.push(r);
    }
    this.scene.add(this.mainRing, ...this.extraRings);

    this._regrowTimer = 0;
  }

  /** Posizione della pianta (centro dei batuffoli) per mira e particelle. */
  plantCenter(a, i, target = new THREE.Vector3()) {
    const d = this.plantData[a][i];
    return target.set(d.x, 0.95 * d.scale, d.z);
  }

  /** Aggiorna batuffoli e colore del cespuglio di una pianta. */
  updatePlant(a, i, flush = true) {
    const area = this.field.areas[a];
    const d = this.plantData[a][i];
    const stock = area.stock[i];
    const gi = this.plantOffset[a] + i;
    this.bushes.setColorAt(gi, stock > 0 ? BUSH_FULL : BUSH_EMPTY);
    const progress = this.field.regrowProgress(a, i);
    const m = new THREE.Matrix4();
    const scl = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (let k = 0; k < area.def.stock; k++) {
      const bi = this.bollOffset[a] + i * area.def.stock + k;
      let sc, col;
      if (stock > 0) {
        sc = k < stock ? d.scale : 0;
        col = BOLL_READY;
      } else {
        // Cooldown: i boccioli verdi crescono e schiariscono verso il bianco.
        sc = d.scale * (0.25 + 0.55 * progress);
        col = BOLL_BUD.clone().lerp(BOLL_READY, progress * progress);
      }
      m.compose(d.slots[k], q, scl.setScalar(sc));
      this.bolls.setMatrixAt(bi, m);
      this.bolls.setColorAt(bi, col);
    }
    if (stock === 0) this.regrowing.add(a * 100000 + i);
    else this.regrowing.delete(a * 100000 + i);
    if (flush) this._flush();
  }

  _flush() {
    this.bolls.instanceMatrix.needsUpdate = true;
    if (this.bolls.instanceColor) this.bolls.instanceColor.needsUpdate = true;
    if (this.bushes.instanceColor) this.bushes.instanceColor.needsUpdate = true;
  }

  /** Aggiorna (a bassa frequenza) l'animazione delle piante in ricrescita. */
  update(dt, time) {
    this._regrowTimer += dt;
    if (this._regrowTimer > 0.25 && this.regrowing.size) {
      this._regrowTimer = 0;
      for (const key of [...this.regrowing]) this.updatePlant(Math.floor(key / 100000), key % 100000, false);
      this._flush();
    }
    if (this.mainRing.visible) {
      this.ringMat.opacity = 0.6 + Math.sin(time * 8) * 0.3;
    }
  }

  setTargets(targets, progress) {
    this.mainRing.visible = false;
    this.extraRings.forEach((r) => (r.visible = false));
    if (!targets || !targets.length) return;
    const [a, i] = targets[0];
    const d = this.plantData[a][i];
    this.mainRing.position.set(d.x, 0.03, d.z);
    this.mainRing.scale.setScalar(1 - progress * 0.35);
    this.mainRing.visible = true;
    for (let t = 1; t < targets.length && t - 1 < this.extraRings.length; t++) {
      const [ea, ei] = targets[t];
      const ed = this.plantData[ea][ei];
      const r = this.extraRings[t - 1];
      r.position.set(ed.x, 0.03, ed.z);
      r.visible = true;
    }
  }

  setShadows(enabled) {
    this.bushes.castShadow = enabled;
    this.bolls.castShadow = enabled;
  }

  dispose() {
    this.scene.remove(this.group, this.mainRing, ...this.extraRings);
    for (const mesh of [this.stems, this.bushes, this.bolls]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}
