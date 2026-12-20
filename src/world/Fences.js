/**
 * Fences – recinzioni e cancelli tra le aree.
 *
 * Il confine dell'area N (quadrato di lato 2·half) separa l'area N dalla N+1.
 * Su ogni lato c'è un cancello al centro (dove arriva il viottolo).
 * Quando l'area N+1 viene sbloccata con la chiave, la recinzione sprofonda
 * nel terreno con un'animazione e smette di bloccare il passaggio.
 * Il confine dell'ultima area è il bordo del mondo e non si apre mai.
 */
import * as THREE from 'three';
import { AREAS } from '../config/balance.js';
import { makeSignTexture } from './textures.js';

const GATE_HALF = 2.4; // metà apertura cancello

export class Fences {
  constructor(scene) {
    this.scene = scene;
    this.boundaries = []; // { areaId (dell'area che si sblocca), half, group, opening, open }
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.9 });
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x9c2f22, roughness: 0.7 });

    AREAS.forEach((area, i) => {
      const next = AREAS[i + 1];
      const half = area.half;
      const group = new THREE.Group();
      const posts = [];
      const add = (geo, mat, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = true;
        group.add(m);
        return m;
      };
      // Pali (instanced) lungo il perimetro, esclusi i varchi dei cancelli.
      for (let t = -half; t <= half; t += 3) {
        if (Math.abs(t) < GATE_HALF) continue;
        posts.push([t, -half], [t, half], [-half, t], [half, t]);
      }
      const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 1.5, 0.18), wood, posts.length);
      const mtx = new THREE.Matrix4();
      posts.forEach(([x, z], k) => postMesh.setMatrixAt(k, mtx.makeTranslation(x, 0.75, z)));
      postMesh.castShadow = true;
      group.add(postMesh);

      // Traverse: 2 segmenti per lato (a sinistra e a destra del cancello) × 2 altezze.
      const segLen = half - GATE_HALF;
      const railGeo = new THREE.BoxGeometry(segLen, 0.12, 0.08);
      for (const y of [0.55, 1.15]) {
        for (const sgn of [-1, 1]) {
          const c = sgn * (GATE_HALF + segLen / 2);
          add(railGeo, wood, c, y, -half);
          add(railGeo, wood, c, y, half);
          add(railGeo, wood, -half, y, c, Math.PI / 2);
          add(railGeo, wood, half, y, c, Math.PI / 2);
        }
      }

      // Cancelli + cartelli.
      const gates = [
        { x: 0, z: -half, ry: 0 }, { x: 0, z: half, ry: Math.PI },
        { x: -half, z: 0, ry: Math.PI / 2 }, { x: half, z: 0, ry: -Math.PI / 2 },
      ];
      let signMat = null;
      if (next) {
        signMat = new THREE.MeshStandardMaterial({ map: this._signTexture(next, false), side: THREE.DoubleSide });
      } else {
        signMat = new THREE.MeshStandardMaterial({
          map: makeSignTexture([{ text: 'CONFINE DEL CAMPO', size: 52 }, { text: 'Oltre non si coltiva', size: 32, weight: 'normal' }]),
          side: THREE.DoubleSide,
        });
      }
      const gateGeo = new THREE.BoxGeometry(GATE_HALF * 2, 1.3, 0.12);
      const signGeo = new THREE.PlaneGeometry(2.6, 1.3);
      for (const g of gates) {
        const pivot = new THREE.Group();
        pivot.position.set(g.x, 0, g.z);
        pivot.rotation.y = g.ry;
        const door = new THREE.Mesh(gateGeo, gateMat);
        door.position.y = 0.85;
        door.castShadow = true;
        pivot.add(door);
        for (const sx of [-GATE_HALF - 0.15, GATE_HALF + 0.15]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.6, 0.3), wood);
          p.position.set(sx, 1.3, 0);
          p.castShadow = true;
          pivot.add(p);
        }
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(0, 2.25, 0.2);
        pivot.add(sign);
        group.add(pivot);
      }

      scene.add(group);
      this.boundaries.push({
        areaId: next ? next.id : null,
        half,
        group,
        gates: gates.map((g) => new THREE.Vector3(g.x, 0, g.z)),
        signMat,
        opening: false,
        open: false,
        t: 0,
      });
    });
  }

  _signTexture(area, hasKey) {
    return makeSignTexture([
      { text: `AREA ${area.id} · ${area.name.toUpperCase()}`, size: 40 },
      { text: hasKey ? '🔑 Chiave pronta: [E] per aprire' : '🔒 Serve la chiave', size: 32, weight: 'normal', color: hasKey ? '#1f5d1f' : '#8a1f12' },
    ]);
  }

  /** Allinea la grafica allo stato della sessione (all'avvio o dopo un caricamento). */
  sync(session) {
    for (const b of this.boundaries) {
      if (!b.areaId) continue;
      const open = session.unlocked.has(b.areaId);
      b.open = open;
      b.opening = false;
      b.group.visible = !open;
      b.group.position.y = 0;
      this.setKeyAvailable(b.areaId, session.keys.has(b.areaId));
    }
  }

  setKeyAvailable(areaId, hasKey) {
    const b = this.boundaries.find((x) => x.areaId === areaId);
    if (!b || b.hasKey === hasKey) return;
    b.hasKey = hasKey;
    b.signMat.map?.dispose();
    b.signMat.map = this._signTexture(AREAS.find((a) => a.id === areaId), hasKey);
    b.signMat.needsUpdate = true;
  }

  /** Avvia l'animazione di apertura. */
  open(areaId) {
    const b = this.boundaries.find((x) => x.areaId === areaId);
    if (!b || b.open) return;
    b.open = true;
    b.opening = true;
    b.t = 0;
  }

  update(dt) {
    for (const b of this.boundaries) {
      if (!b.opening) continue;
      b.t += dt;
      b.group.position.y = -Math.min(1, b.t / 2.0) * 3.2 + Math.sin(b.t * 40) * 0.02 * (1 - Math.min(1, b.t / 2));
      if (b.t >= 2.0) {
        b.opening = false;
        b.group.visible = false;
      }
    }
  }

  /**
   * Cancello chiuso più vicino entro `maxDist` dalla posizione, se esiste:
   * { areaId, distance }. Serve per mostrare il prompt "[E] apri cancello".
   */
  nearestClosedGate(pos, maxDist) {
    let best = null;
    for (const b of this.boundaries) {
      if (b.open) continue;
      for (const g of b.gates) {
        const d = Math.hypot(g.x - pos.x, g.z - pos.z);
        if (d <= maxDist && (!best || d < best.distance)) best = { areaId: b.areaId, distance: d };
      }
    }
    return best;
  }
}
