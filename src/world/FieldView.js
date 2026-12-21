/**
 * FieldView – rappresentazione 3D delle piante di cotone.
 *
 * Prestazioni: il campo (~2.600 piante, ~13.500 batuffoli) è diviso in "chunk"
 * di 16×16 m; ogni chunk ha due InstancedMesh (scheletri e batuffoli), così il
 * frustum culling scarta ciò che è fuori dall'inquadratura e il LOD usa batuffoli
 * semplificati per i chunk lontani.
 *
 * Feedback visivo:
 *  - un batuffolo raccolto si rimpicciolisce e vola verso il giocatore (particelle);
 *  - quando la pianta è vuota sparisce con un'animazione (si torce, si abbassa
 *    e svanisce nel terreno con uno sbuffo di fibre);
 *  - anello luminoso a terra sotto la pianta mirata.
 */
import * as THREE from 'three';
import { mulberry32 } from '../logic/random.js';
import { buildPlantSkeleton, buildBoll } from './plantModels.js';

const CHUNK = 16;
const SKELETON_VARIANTS = 3;
const VANISH_TIME = 0.9;
const POP_TIME = 0.2;

export class FieldView {
  constructor(scene, field) {
    this.scene = scene;
    this.field = field;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Geometrie condivise.
    this.skeletons = [];
    for (let v = 0; v < SKELETON_VARIANTS; v++) this.skeletons.push(buildPlantSkeleton(101 + v * 17, 7));
    this.bollHigh = buildBoll('high');
    this.bollLow = buildBoll('low');
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    this.bollMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, emissive: 0x0d0d0c });

    // ---- Dati per pianta + assegnazione ai chunk ----
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    this.plantData = [];
    const chunkMap = new Map();
    field.areas.forEach((area, a) => {
      const rng = mulberry32((field.seed + a * 7919) >>> 0);
      const list = [];
      for (let i = 0; i < area.count; i++) {
        const x = area.positions[i * 2], z = area.positions[i * 2 + 1];
        const variant = Math.floor(rng() * SKELETON_VARIANTS);
        const rot = rng() * Math.PI * 2;
        const scale = 0.85 + rng() * 0.3;
        // Leggera inclinazione: le piante vere non sono perfettamente dritte.
        q.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.12, rot, (rng() - 0.5) * 0.12));
        const matrix = new THREE.Matrix4().compose(p.set(x, 0, z), q.clone(), s.setScalar(scale));
        const slots = this.skeletons[variant].slots;
        const bolls = [];
        let cx = 0, cy = 0, cz = 0;
        for (let k = 0; k < area.def.stock; k++) {
          const local = slots[k % slots.length];
          const world = local.clone().applyMatrix4(matrix);
          cx += world.x; cy += world.y; cz += world.z;
          const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.6, rng() * 6.28, (rng() - 0.5) * 0.6));
          bolls.push(new THREE.Matrix4().compose(world, bq, new THREE.Vector3().setScalar(scale * (1.05 + rng() * 0.25))));
        }
        const n = area.def.stock;
        const d = { a, i, x, z, scale, variant, matrix, bolls, center: new THREE.Vector3(cx / n, cy / n, cz / n), q: q.clone() };
        const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
        if (!chunkMap.has(key)) chunkMap.set(key, []);
        chunkMap.get(key).push(d);
        list.push(d);
      }
      this.plantData.push(list);
    });

    // ---- Creazione dei chunk ----
    this.chunks = [];
    for (const [key, plants] of chunkMap) {
      const [kx, kz] = key.split(',').map(Number);
      const chunk = { center: new THREE.Vector3((kx + 0.5) * CHUNK, 0.5, (kz + 0.5) * CHUNK), skel: [], bolls: null, lowDetail: null };
      // Uno scheletro per variante presente nel chunk.
      for (let v = 0; v < SKELETON_VARIANTS; v++) {
        const ofVariant = plants.filter((d) => d.variant === v);
        if (!ofVariant.length) continue;
        const mesh = new THREE.InstancedMesh(this.skeletons[v].geometry, this.material, ofVariant.length);
        ofVariant.forEach((d, idx) => {
          mesh.setMatrixAt(idx, d.matrix);
          d.skelMesh = mesh;
          d.skelIndex = idx;
        });
        mesh.receiveShadow = true;
        chunk.skel.push(mesh);
        this.group.add(mesh);
      }
      const nBolls = plants.reduce((sum, d) => sum + d.bolls.length, 0);
      const bm = new THREE.InstancedMesh(this.bollHigh, this.bollMaterial, nBolls);
      let b = 0;
      for (const d of plants) {
        d.chunk = chunk;
        d.bollStart = b;
        for (const bmx of d.bolls) bm.setMatrixAt(b++, bmx);
      }
      chunk.bolls = bm;
      this.group.add(bm);
      this.chunks.push(chunk);
    }

    // Stato iniziale (piante esaurite nascoste, batuffoli mancanti nascosti).
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    field.areas.forEach((area, a) => {
      for (let i = 0; i < area.count; i++) this._applyStock(this.plantData[a][i], area.stock[i]);
    });
    for (const c of this.chunks) {
      for (const mesh of [...c.skel, c.bolls]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }

    // ---- Indicatori di mira ----
    const ringGeo = new THREE.RingGeometry(0.42, 0.55, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.9, depthWrite: false });
    this.mainRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.mainRing.visible = false;
    this.mainRing.renderOrder = 2;
    this.extraRings = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff8d0, transparent: true, opacity: 0.45, depthWrite: false }));
      r.scale.setScalar(0.75);
      r.visible = false;
      this.extraRings.push(r);
    }
    this.scene.add(this.mainRing, ...this.extraRings);

    this.popping = [];   // { d, k, t }
    this.vanishing = []; // { d, t }
    this.lodDistance = 30;
    this.alwaysLow = false;
    this.onVanishStart = null; // callback(d) per particelle
  }

  /** Nasconde i batuffoli già raccolti e la pianta se esaurita. */
  _applyStock(d, stock) {
    if (stock === 0) d.skelMesh.setMatrixAt(d.skelIndex, this._zero);
    for (let k = 0; k < d.bolls.length; k++) {
      d.chunk.bolls.setMatrixAt(d.bollStart + k, k < stock ? d.bolls[k] : this._zero);
    }
  }

  plantCenter(a, i, target = new THREE.Vector3()) {
    return target.copy(this.plantData[a][i].center);
  }

  /** Chiamato dopo una raccolta: anima i batuffoli tolti e, se vuota, la scomparsa. */
  onHarvest(a, i, previousStock, newStock) {
    const d = this.plantData[a][i];
    for (let k = newStock; k < previousStock; k++) this.popping.push({ d, k, t: 0 });
    if (newStock === 0) {
      this.vanishing.push({ d, t: 0 });
      this.onVanishStart?.(d);
    }
  }

  setQuality(preset) {
    this.alwaysLow = preset.plantDetail === 'low';
    this.lodDistance = preset.plantLod;
    for (const c of this.chunks) {
      c.bolls.castShadow = preset.plantShadows;
      for (const s of c.skel) s.castShadow = preset.plantShadows;
    }
  }

  update(dt, time, camera) {
    // Batuffoli che "saltano via".
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    const touched = new Set();
    this.popping = this.popping.filter((pp) => {
      pp.t += dt;
      const k = Math.min(1, pp.t / POP_TIME);
      pp.d.bolls[pp.k].decompose(pos, quat, scl);
      if (k >= 1) {
        pp.d.chunk.bolls.setMatrixAt(pp.d.bollStart + pp.k, this._zero);
      } else {
        pos.y += k * 0.25;
        scl.multiplyScalar(1 + k * 0.4 - k * k * 1.4);
        m.compose(pos, quat, scl);
        pp.d.chunk.bolls.setMatrixAt(pp.d.bollStart + pp.k, m);
      }
      touched.add(pp.d.chunk.bolls);
      return k < 1;
    });

    // Piante che spariscono: si torcono, si abbassano e si rimpiccioliscono.
    this.vanishing = this.vanishing.filter((v) => {
      v.t += dt;
      const k = Math.min(1, v.t / VANISH_TIME);
      const d = v.d;
      if (k >= 1) {
        d.skelMesh.setMatrixAt(d.skelIndex, this._zero);
      } else {
        const e = k * k;
        const twist = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e * 2.5);
        const wobble = Math.sin(k * 30) * 0.06 * (1 - k);
        m.compose(
          pos.set(d.x, -e * 0.5, d.z),
          twist.multiply(d.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(wobble, 0, wobble))),
          scl.set(d.scale * (1 + k * 0.15) * (1 - e), d.scale * (1 - e), d.scale * (1 + k * 0.15) * (1 - e)),
        );
        d.skelMesh.setMatrixAt(d.skelIndex, m);
      }
      touched.add(d.skelMesh);
      return k < 1;
    });
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;

    // LOD dei batuffoli per chunk.
    if (camera) {
      const cp = camera.position;
      for (const c of this.chunks) {
        const far = this.alwaysLow || Math.hypot(c.center.x - cp.x, c.center.z - cp.z) > this.lodDistance;
        const geo = far ? this.bollLow : this.bollHigh;
        if (c.bolls.geometry !== geo) c.bolls.geometry = geo;
      }
    }
    if (this.mainRing.visible) this.ringMat.opacity = 0.55 + Math.sin(time * 7) * 0.3;
  }

  setTargets(targets, progress) {
    this.mainRing.visible = false;
    this.extraRings.forEach((r) => (r.visible = false));
    if (!targets || !targets.length) return;
    const [a, i] = targets[0];
    const d = this.plantData[a][i];
    this.mainRing.position.set(d.x, 0.04, d.z);
    this.mainRing.scale.setScalar(1 - progress * 0.3);
    this.mainRing.visible = true;
    for (let t = 1; t < targets.length && t - 1 < this.extraRings.length; t++) {
      const ed = this.plantData[targets[t][0]][targets[t][1]];
      const r = this.extraRings[t - 1];
      r.position.set(ed.x, 0.04, ed.z);
      r.visible = true;
    }
  }

  dispose() {
    this.scene.remove(this.group, this.mainRing, ...this.extraRings);
    for (const c of this.chunks) for (const mesh of [...c.skel, c.bolls]) mesh.dispose();
    for (const s of this.skeletons) s.geometry.dispose();
    this.bollHigh.dispose();
    this.bollLow.dispose();
    this.material.dispose();
    this.bollMaterial.dispose();
  }
}
