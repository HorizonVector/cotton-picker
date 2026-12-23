/**
 * FieldView – rappresentazione 3D delle piante di cotone.
 *
 * Prestazioni: il campo ha ~127.000 piante e ~635.000 batuffoli, quindi:
 *  - il campo è diviso in "chunk" di 16×16 m;
 *  - ogni chunk ha SEMPRE una mesh "lontana" economica (una istanza per pianta,
 *    fusto + 5 batuffoli in ~50 triangoli);
 *  - i chunk vicini alla camera costruiscono al volo (max pochi per frame) le
 *    mesh dettagliate: scheletri per variante + un batuffolo per istanza, con
 *    due livelli (alto / medio) scambiati in base alla distanza; quando ci si
 *    allontana vengono liberate;
 *  - oltre la distanza massima le piante non si disegnano (le copre la nebbia).
 * Le matrici di piante e batuffoli si calcolano in modo deterministico da
 * seme + indice: niente oggetti per batuffolo in memoria.
 *
 * Feedback visivo:
 *  - durante la raccolta la pianta oscilla (più forte man mano che la barra si riempie);
 *  - a ogni batuffolo raccolto la pianta riceve una "scossa" e il batuffolo salta via;
 *  - quando la pianta è vuota sparisce (si torce, si abbassa e svanisce nel terreno);
 *  - anello luminoso a terra sotto la pianta mirata.
 */
import * as THREE from 'three';
import { mulberry32 } from '../logic/random.js';
import { buildPlantSkeleton, buildBoll, buildFarPlant, BOLLS_PER_PLANT } from './plantModels.js';

const CHUNK = 16;
const VARIANTS = 4;
const VANISH_TIME = 0.9;
const POP_TIME = 0.22;
const BUILDS_PER_FRAME = 3;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/** Hash intero → [0,1): variazioni per batuffolo senza memorizzarle. */
function hash3(a, i, k) {
  let h = Math.imul(a + 1, 0x27d4eb2d) ^ Math.imul(i + 7, 0x165667b1) ^ Math.imul(k + 3, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class FieldView {
  constructor(scene, field) {
    this.scene = scene;
    this.field = field;
    this.group = new THREE.Group();
    scene.add(this.group);

    // ---- Geometrie condivise ----
    this.variants = [];
    for (let v = 0; v < VARIANTS; v++) {
      const seed = 101 + v * 37;
      const high = buildPlantSkeleton(seed, 'high');
      const mid = buildPlantSkeleton(seed, 'mid');
      // Matrice locale di ogni batuffolo: allineato alla capsula.
      const bollLocal = high.slots.map((slot, k) => {
        const q = new THREE.Quaternion().setFromUnitVectors(_up, high.dirs[k]);
        return { slot, q };
      });
      this.variants.push({ high, mid, bollLocal, center: high.center });
    }
    this.bollHigh = buildBoll('high');
    this.bollMid = buildBoll('mid');
    this.farGeo = buildFarPlant(this.variants[0].high);
    this.skelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
    this.bollMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, emissive: 0x161410 });
    // Cotone "peloso": bordo luminoso controluce (fibre che diffondono la luce),
    // come la lanugine del cotone vero al tramonto.
    this.bollMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
        float fuzz = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
        outgoingLight += vec3(1.0, 0.86, 0.72) * fuzz * 0.42;
        #include <opaque_fragment>`);
    };
    this.farMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x111110 });

    // ---- Parametri per pianta (typed array: ~127.000 piante) ----
    this.plants = field.areas.map((area, a) => {
      const n = area.count;
      const rng = mulberry32((field.seed + a * 7919) >>> 0);
      const P = {
        variant: new Uint8Array(n), rot: new Float32Array(n), scale: new Float32Array(n),
        tx: new Float32Array(n), tz: new Float32Array(n),
        chunk: new Int32Array(n), local: new Int32Array(n),
      };
      for (let i = 0; i < n; i++) {
        P.variant[i] = Math.floor(rng() * VARIANTS);
        P.rot[i] = rng() * Math.PI * 2;
        P.scale[i] = 0.85 + rng() * 0.3;
        // Leggera inclinazione: le piante vere non sono perfettamente dritte.
        P.tx[i] = (rng() - 0.5) * 0.12;
        P.tz[i] = (rng() - 0.5) * 0.12;
      }
      return P;
    });

    // ---- Chunk ----
    const chunkMap = new Map();
    field.areas.forEach((area, a) => {
      for (let i = 0; i < area.count; i++) {
        const x = area.positions[i * 2], z = area.positions[i * 2 + 1];
        const kx = Math.floor(x / CHUNK), kz = Math.floor(z / CHUNK);
        const key = kx * 10000 + kz;
        let c = chunkMap.get(key);
        if (!c) {
          c = { kx, kz, minX: kx * CHUNK, minZ: kz * CHUNK, a: [], i: [], far: null, near: null, lod: 'none', dist: 0 };
          chunkMap.set(key, c);
        }
        c.a.push(a);
        c.i.push(i);
      }
    });
    this.chunks = [...chunkMap.values()];
    this.chunks.forEach((c, ci) => {
      const n = c.a.length;
      const far = new THREE.InstancedMesh(this.farGeo, this.farMat, n);
      for (let j = 0; j < n; j++) {
        const a = c.a[j], i = c.i[j];
        this.plants[a].chunk[i] = ci;
        this.plants[a].local[i] = j;
        far.setMatrixAt(j, field.areas[a].stock[i] ? this.plantMatrix(a, i, _m) : this._zero());
      }
      far.instanceMatrix.needsUpdate = true;
      far.computeBoundingSphere();
      far.visible = false;
      c.far = far;
      this.group.add(far);
    });

    // ---- Indicatori di mira ----
    const ringGeo = new THREE.RingGeometry(0.4, 0.5, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.9, depthWrite: false });
    this.mainRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.mainRing.visible = false;
    this.mainRing.renderOrder = 2;
    this.extraRings = [];
    for (let k = 0; k < 6; k++) {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff8d0, transparent: true, opacity: 0.45, depthWrite: false }));
      r.scale.setScalar(0.75);
      r.visible = false;
      this.extraRings.push(r);
    }
    this.scene.add(this.mainRing, ...this.extraRings);

    this.popping = [];        // { a, i, k, t }
    this.vanishing = [];      // { a, i, t }
    this.active = new Map();  // piante che oscillano: key → { a, i, sway, target, shake, shakeT, phase }
    this.highDist = 18;
    this.midDist = 50;
    this.farDist = 150;
    this.plantShadows = false;
    this.onVanishStart = null; // callback({x, z}) per le particelle
  }

  _zero() {
    return _m2.makeScale(0, 0, 0);
  }

  /** Matrice mondo della pianta (a, i). */
  plantMatrix(a, i, out = new THREE.Matrix4()) {
    const P = this.plants[a];
    const pos = this.field.areas[a].positions;
    _e.set(P.tx[i], P.rot[i], P.tz[i]);
    _q.setFromEuler(_e);
    return out.compose(_p.set(pos[i * 2], this.field.areas[a].heights[i], pos[i * 2 + 1]), _q, _s.setScalar(P.scale[i]));
  }

  /** Matrice mondo del batuffolo k della pianta, data la matrice della pianta. */
  bollMatrix(a, i, k, plantM, out) {
    const bl = this.variants[this.plants[a].variant[i]].bollLocal[k];
    const spin = hash3(a, i, k) * Math.PI * 2;
    _q2.setFromAxisAngle(_up, spin).premultiply(bl.q);
    const sc = 1.0 + hash3(a, i, k + 11) * 0.25;
    out.compose(bl.slot, _q2, _s.setScalar(sc));
    return out.premultiply(plantM);
  }

  plantCenter(a, i, target = new THREE.Vector3()) {
    return target.copy(this.variants[this.plants[a].variant[i]].center).applyMatrix4(this.plantMatrix(a, i, _m));
  }

  // ------------------------------------------------------------------
  // Costruzione / distruzione delle mesh dettagliate di un chunk
  // ------------------------------------------------------------------
  _buildNear(c, lod) {
    const n = c.a.length;
    const byVariant = Array.from({ length: VARIANTS }, () => []);
    for (let j = 0; j < n; j++) byVariant[this.plants[c.a[j]].variant[c.i[j]]].push(j);
    const near = { skel: [], skelOf: new Int32Array(n), skelMeshOf: new Array(n), bolls: null, bollBase: null };
    const pm = new THREE.Matrix4();
    for (let v = 0; v < VARIANTS; v++) {
      const list = byVariant[v];
      if (!list.length) continue;
      const geo = lod === 'high' ? this.variants[v].high.geometry : this.variants[v].mid.geometry;
      const mesh = new THREE.InstancedMesh(geo, this.skelMat, list.length);
      mesh.userData.variant = v;
      list.forEach((j, idx) => {
        const a = c.a[j], i = c.i[j];
        mesh.setMatrixAt(idx, this.field.areas[a].stock[i] ? this.plantMatrix(a, i, pm) : this._zero());
        near.skelOf[j] = idx;
        near.skelMeshOf[j] = mesh;
      });
      mesh.castShadow = this.plantShadows && lod === 'high';
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      near.skel.push(mesh);
      this.group.add(mesh);
    }
    const bolls = new THREE.InstancedMesh(lod === 'high' ? this.bollHigh : this.bollMid, this.bollMat, n * BOLLS_PER_PLANT);
    const base = new Float32Array(n * BOLLS_PER_PLANT * 16);
    const bm = new THREE.Matrix4();
    for (let j = 0; j < n; j++) {
      const a = c.a[j], i = c.i[j];
      this.plantMatrix(a, i, pm);
      const stock = this.field.areas[a].stock[i];
      for (let k = 0; k < BOLLS_PER_PLANT; k++) {
        this.bollMatrix(a, i, k, pm, bm);
        bm.toArray(base, (j * BOLLS_PER_PLANT + k) * 16);
        bolls.setMatrixAt(j * BOLLS_PER_PLANT + k, k < stock ? bm : this._zero());
      }
    }
    bolls.castShadow = this.plantShadows && lod === 'high';
    bolls.computeBoundingSphere();
    near.bolls = bolls;
    near.bollBase = base;
    this.group.add(bolls);
    c.near = near;
    c.nearLod = lod;
  }

  _disposeNear(c) {
    if (!c.near) return;
    for (const m of [...c.near.skel, c.near.bolls]) {
      this.group.remove(m);
      m.dispose();
    }
    c.near = null;
    c.nearLod = null;
  }

  _setNearLod(c, lod) {
    if (c.nearLod === lod) return;
    for (const m of c.near.skel) m.geometry = lod === 'high' ? this.variants[m.userData.variant].high.geometry : this.variants[m.userData.variant].mid.geometry;
    c.near.bolls.geometry = lod === 'high' ? this.bollHigh : this.bollMid;
    // Ombre delle piante solo per quelle vicine (dettaglio alto): costo contenuto.
    for (const m of [...c.near.skel, c.near.bolls]) m.castShadow = this.plantShadows && lod === 'high';
    c.nearLod = lod;
  }

  // ------------------------------------------------------------------
  // Eventi di gioco
  // ------------------------------------------------------------------
  /** Chiamato dopo una raccolta: scossa, batuffoli che saltano via e, se vuota, la scomparsa. */
  onHarvest(a, i, previousStock, newStock) {
    for (let k = newStock; k < previousStock; k++) this.popping.push({ a, i, k, t: 0 });
    const act = this._activate(a, i);
    act.shake = 1;
    act.shakeT = 0;
    if (newStock === 0) {
      this.vanishing.push({ a, i, t: 0 });
      const c = this.chunks[this.plants[a].chunk[i]];
      c.far.setMatrixAt(this.plants[a].local[i], this._zero());
      c.far.instanceMatrix.needsUpdate = true;
      const pos = this.field.areas[a].positions;
      this.onVanishStart?.({ x: pos[i * 2], y: this.field.areas[a].heights[i], z: pos[i * 2 + 1] });
    }
  }

  _activate(a, i) {
    const key = a * 1e7 + i;
    let act = this.active.get(key);
    if (!act) {
      act = { a, i, sway: 0, target: 0, shake: 0, shakeT: 0, phase: hash3(a, i, 99) * 6.28 };
      this.active.set(key, act);
    }
    return act;
  }

  setQuality(preset) {
    this.highDist = preset.plantDetail === 'low' ? -1 : preset.plantLod;
    this.midDist = preset.plantMid;
    this.farDist = preset.plantFar;
    this.plantShadows = !!preset.plantShadows;
    for (const c of this.chunks) {
      if (!c.near) continue;
      for (const m of [...c.near.skel, c.near.bolls]) m.castShadow = this.plantShadows && c.nearLod === 'high';
    }
  }

  // ------------------------------------------------------------------
  // Aggiornamento per frame
  // ------------------------------------------------------------------
  update(dt, time, camera) {
    if (camera) this._updateLod(camera.position);
    const touched = new Set();
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();

    // Batuffoli che "saltano via".
    this.popping = this.popping.filter((pp) => {
      pp.t += dt;
      const k = Math.min(1, pp.t / POP_TIME);
      const c = this.chunks[this.plants[pp.a].chunk[pp.i]];
      if (!c.near) return false;
      const idx = this.plants[pp.a].local[pp.i] * BOLLS_PER_PLANT + pp.k;
      if (k >= 1) {
        c.near.bolls.setMatrixAt(idx, this._zero());
      } else {
        m.fromArray(c.near.bollBase, idx * 16).decompose(pos, quat, scl);
        pos.y += k * 0.3;
        scl.multiplyScalar(1 + k * 0.5 - k * k * 1.5);
        m.compose(pos, quat, scl);
        c.near.bolls.setMatrixAt(idx, m);
      }
      touched.add(c.near.bolls);
      return k < 1;
    });

    // Oscillazione durante la raccolta + scossa a ogni batuffolo.
    const vanishingKeys = new Set(this.vanishing.map((v) => v.a * 1e7 + v.i));
    for (const [key, act] of this.active) {
      act.sway += (act.target - act.sway) * Math.min(1, dt * 6);
      act.shakeT += dt;
      act.shake *= Math.exp(-dt * 5.5);
      act.target = 0; // va riconfermato da setTargets() a ogni frame
      const c = this.chunks[this.plants[act.a].chunk[act.i]];
      const done = act.sway < 0.004 && act.shake < 0.01;
      if (!c.near) { if (done) this.active.delete(key); continue; }
      if (vanishingKeys.has(key)) { this.active.delete(key); continue; }
      const swayA = act.sway * 0.07, shakeA = act.shake * 0.16;
      const ax = Math.sin(time * 8.5 + act.phase) * swayA + Math.sin(act.shakeT * 38) * shakeA;
      const az = Math.cos(time * 7.1 + act.phase) * swayA * 0.8 + Math.cos(act.shakeT * 31) * shakeA * 0.7;
      this._applyPose(c, act.a, act.i, done ? 0 : ax, done ? 0 : az, touched);
      if (done) this.active.delete(key);
    }

    // Piante che spariscono: si torcono, si abbassano e si rimpiccioliscono.
    this.vanishing = this.vanishing.filter((v) => {
      v.t += dt;
      const k = Math.min(1, v.t / VANISH_TIME);
      const c = this.chunks[this.plants[v.a].chunk[v.i]];
      if (!c.near) return false;
      const j = this.plants[v.a].local[v.i];
      const mesh = c.near.skelMeshOf[j];
      if (k >= 1) {
        mesh.setMatrixAt(c.near.skelOf[j], this._zero());
      } else {
        const P = this.plants[v.a];
        const e = k * k;
        const p = this.field.areas[v.a].positions;
        const wobble = Math.sin(k * 30) * 0.08 * (1 - k);
        quat.setFromEuler(_e.set(P.tx[v.i] + wobble, P.rot[v.i] + e * 2.5, P.tz[v.i] + wobble));
        const sc = P.scale[v.i];
        m.compose(pos.set(p[v.i * 2], this.field.areas[v.a].heights[v.i] - e * 0.5, p[v.i * 2 + 1]), quat, scl.set(sc * (1 + k * 0.15) * (1 - e), sc * (1 - e), sc * (1 + k * 0.15) * (1 - e)));
        mesh.setMatrixAt(c.near.skelOf[j], m);
      }
      touched.add(mesh);
      return k < 1;
    });
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
    if (this.mainRing.visible) this.ringMat.opacity = 0.55 + Math.sin(time * 7) * 0.3;
  }

  /** Ruota pianta e batuffoli rimasti attorno alla base (ax, az in radianti). */
  _applyPose(c, a, i, ax, az, touched) {
    const j = this.plants[a].local[i];
    const p = this.field.areas[a].positions;
    const x = p[i * 2], z = p[i * 2 + 1], y = this.field.areas[a].heights[i];
    const rot = new THREE.Matrix4().makeRotationFromEuler(_e.set(ax, 0, az));
    const pivot = new THREE.Matrix4().makeTranslation(x, y, z).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
    const pm = this.plantMatrix(a, i, new THREE.Matrix4()).premultiply(pivot);
    const mesh = c.near.skelMeshOf[j];
    mesh.setMatrixAt(c.near.skelOf[j], pm);
    touched.add(mesh);
    const stock = this.field.areas[a].stock[i];
    const bm = new THREE.Matrix4();
    for (let k = 0; k < stock; k++) {
      const idx = j * BOLLS_PER_PLANT + k;
      bm.fromArray(c.near.bollBase, idx * 16).premultiply(pivot);
      c.near.bolls.setMatrixAt(idx, bm);
    }
    touched.add(c.near.bolls);
  }

  /** Sceglie il livello di dettaglio di ogni chunk in base alla distanza dalla camera. */
  _updateLod(cp) {
    let builds = 0;
    // I chunk più vicini vengono costruiti per primi.
    for (const c of this.chunks) {
      const dx = Math.max(c.minX - cp.x, 0, cp.x - (c.minX + CHUNK));
      const dz = Math.max(c.minZ - cp.z, 0, cp.z - (c.minZ + CHUNK));
      c.dist = Math.hypot(dx, dz);
    }
    const order = this._order || (this._order = this.chunks.slice());
    order.sort((p, q) => p.dist - q.dist);
    for (const c of order) {
      const d = c.dist;
      let want = d < this.highDist ? 'high' : d < this.midDist ? 'mid' : d < this.farDist ? 'far' : 'none';
      if ((want === 'high' || want === 'mid') && !c.near) {
        if (builds < BUILDS_PER_FRAME) {
          this._buildNear(c, want);
          builds++;
        } else want = 'far'; // in coda: intanto la versione lontana
      }
      if (c.near && (want === 'high' || want === 'mid')) this._setNearLod(c, want);
      // Libera le mesh dettagliate con un po' di isteresi.
      if (c.near && (want === 'far' || want === 'none') && d > this.midDist + 8) this._disposeNear(c);
      const nearShown = !!c.near && (want === 'high' || want === 'mid' || d <= this.midDist + 8);
      if (c.near) for (const m of [...c.near.skel, c.near.bolls]) m.visible = nearShown;
      c.far.visible = !nearShown && want !== 'none';
    }
  }

  /** Bersagli correnti: anelli a terra e oscillazione se si sta raccogliendo. */
  setTargets(targets, progress, harvesting = false) {
    this.mainRing.visible = false;
    this.extraRings.forEach((r) => (r.visible = false));
    if (!targets || !targets.length) return;
    const ring = (r, [a, i]) => {
      const p = this.field.areas[a].positions;
      r.position.set(p[i * 2], this.field.areas[a].heights[i] + 0.04, p[i * 2 + 1]);
      r.visible = true;
    };
    ring(this.mainRing, targets[0]);
    this.mainRing.scale.setScalar(1 - progress * 0.3);
    for (let t = 1; t < targets.length && t - 1 < this.extraRings.length; t++) ring(this.extraRings[t - 1], targets[t]);
    if (harvesting) for (const [a, i] of targets) this._activate(a, i).target = 0.35 + progress * 0.65;
  }

  dispose() {
    this.scene.remove(this.group, this.mainRing, ...this.extraRings);
    for (const c of this.chunks) {
      this._disposeNear(c);
      c.far.dispose();
    }
    for (const v of this.variants) { v.high.geometry.dispose(); v.mid.geometry.dispose(); }
    this.bollHigh.dispose();
    this.bollMid.dispose();
    this.farGeo.dispose();
    this.skelMat.dispose();
    this.bollMat.dispose();
    this.farMat.dispose();
  }
}
