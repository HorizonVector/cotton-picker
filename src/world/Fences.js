/**
 * Fences – staccionate e cancelli tra le aree.
 *
 * Il confine dell'area N separa l'area N dalla N+1; su ogni lato c'è un cancello
 * a due ante dove arriva il viottolo. Il cartello sopra il cancello mostra il
 * COTONE RACCOLTO rispetto alla quota necessaria (es. "312 / 441"): quando la
 * quota è raggiunta il cartello diventa verde e con E il cancello si apre
 * (le ante ruotano, poi la staccionata si abbassa nel terreno).
 * Il confine dell'ultima area è il bordo del campo e non si apre mai.
 */
import * as THREE from 'three';
import { AREAS } from '../config/balance.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeSignTexture, makePlanksTexture } from './textures.js';
import { mulberry32 } from '../logic/random.js';

const GATE_HALF = 2.6;

function drawGateSign(canvas, area, progress, ready) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.fillStyle = ready ? '#e6f5d6' : '#f6ead0';
  g.fillRect(0, 0, W, H);
  g.lineWidth = 14;
  g.strokeStyle = ready ? '#2f7d32' : '#6b4423';
  g.strokeRect(7, 7, W - 14, H - 14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#3a2410';
  g.font = 'bold 44px "Trebuchet MS", system-ui, sans-serif';
  g.fillText(`AREA ${area.id} · ${area.name.toUpperCase()}`, W / 2, 52);
  g.font = '30px "Trebuchet MS", system-ui, sans-serif';
  g.fillText('Cotone raccolto', W / 2, 104);
  // Barra di progresso.
  const bx = 40, by = 130, bw = W - 80, bh = 44;
  g.fillStyle = '#d9c9a8';
  g.fillRect(bx, by, bw, bh);
  g.fillStyle = ready ? '#3fa34d' : '#f0f0f0';
  g.fillRect(bx, by, bw * progress.ratio, bh);
  g.lineWidth = 4;
  g.strokeStyle = '#6b4423';
  g.strokeRect(bx, by, bw, bh);
  g.fillStyle = '#2b1d10';
  g.font = 'bold 32px "Trebuchet MS", system-ui, sans-serif';
  g.fillText(`${progress.collected.toLocaleString('it-IT')} / ${progress.required.toLocaleString('it-IT')}`, W / 2, by + bh / 2 + 2);
  g.font = 'bold 30px "Trebuchet MS", system-ui, sans-serif';
  g.fillStyle = ready ? '#1f6a2a' : '#8a3a12';
  g.fillText(ready ? 'Pronto! Premi E per aprire' : 'Raccogli ancora per aprire', W / 2, 218);
}

export class Fences {
  constructor(scene) {
    this.scene = scene;
    this.boundaries = [];
    const wood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#8a5a33', 3), roughness: 0.9 });
    const gateMat = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#b0532f', 6), roughness: 0.8 });
    // Pali squadrati con cappello a piramide (forme meno tondeggianti).
    const darkWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#5e3a20', 3, [1, 1], 7), roughness: 0.85 });
    const braceWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#9a6a40', 3, [2, 1], 8), roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.6, roughness: 0.5 });
    const postGeo = new RoundedBoxGeometry(0.18, 1.4, 0.18, 1, 0.025);
    postGeo.translate(0, 0.7, 0);
    const capGeo = new THREE.ConeGeometry(0.16, 0.18, 4);
    capGeo.rotateY(Math.PI / 4);
    const bandGeo = new THREE.BoxGeometry(0.2, 0.04, 0.2);
    const railGeo = new THREE.BoxGeometry(1, 0.11, 0.045); // migliaia di campate: geometria leggera
    const nailGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6).rotateX(Math.PI / 2);

    AREAS.forEach((area, i) => {
      const next = AREAS[i + 1];
      const half = area.half;
      const group = new THREE.Group();
      // Pali (instanced): leggere differenze di altezza e rotazione, come una
      // staccionata vera; cappello a piramide e un anello di ferro.
      const rng = mulberry32(900 + i);
      const ts = [];
      for (let t = -half; t <= half + 0.01; t += 2.2) if (Math.abs(t) >= GATE_HALF + 0.5) ts.push(t);
      const posts = [];
      for (const t of ts) posts.push([t, -half], [t, half], [-half, t], [half, t]);
      const postMesh = new THREE.InstancedMesh(postGeo, wood, posts.length);
      const capMesh = new THREE.InstancedMesh(capGeo, darkWood, posts.length);
      const bandMesh = new THREE.InstancedMesh(bandGeo, iron, posts.length);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
      posts.forEach(([x, z], k) => {
        const hk = 0.94 + rng() * 0.1;
        q.setFromAxisAngle(up, (rng() - 0.5) * 0.25);
        postMesh.setMatrixAt(k, mtx.compose(new THREE.Vector3(x, 0, z), q, sc.set(1, hk, 1)));
        capMesh.setMatrixAt(k, mtx.compose(new THREE.Vector3(x, 1.4 * hk + 0.08, z), q, sc.set(1, 1, 1)));
        bandMesh.setMatrixAt(k, mtx.compose(new THREE.Vector3(x, 1.2 * hk, z), q, sc.set(1, 1, 1)));
      });
      postMesh.castShadow = capMesh.castShadow = true;
      group.add(postMesh, capMesh, bandMesh);

      // Campate tra un palo e l'altro: tre traverse a tavola (un po' storte) e
      // una croce di Sant'Andrea; chiodi sulle traverse.
      const spans = [];
      for (let k = 0; k < ts.length - 1; k++) {
        const t0 = ts[k], t1 = ts[k + 1];
        if (t0 < 0 && t1 > 0) continue; // varco del cancello
        const c = (t0 + t1) / 2, len = t1 - t0;
        spans.push([c, -half, 0, len], [c, half, 0, len], [-half, c, Math.PI / 2, len], [half, c, Math.PI / 2, len]);
      }
      const railMesh = new THREE.InstancedMesh(railGeo, wood, spans.length * 3);
      const braceMesh = new THREE.InstancedMesh(railGeo, braceWood, spans.length * 2);
      const nailMesh = new THREE.InstancedMesh(nailGeo, iron, spans.length * 6);
      let r = 0, bi = 0, ni = 0;
      const e = new THREE.Euler();
      for (const [x, z, ry, len] of spans) {
        const along = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
        const out = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(0.11 * (z === half || x === half ? 1 : -1));
        for (const y of [0.38, 0.78, 1.15]) {
          e.set(0, ry, (rng() - 0.5) * 0.035);
          q.setFromEuler(e);
          railMesh.setMatrixAt(r++, mtx.compose(new THREE.Vector3(x + out.x, y + (rng() - 0.5) * 0.03, z + out.z), q, sc.set(len + 0.12, 1, 1)));
          for (const sgn of [-1, 1]) {
            const p = new THREE.Vector3(x, y, z).addScaledVector(along, sgn * len / 2).addScaledVector(out, 1.45);
            nailMesh.setMatrixAt(ni++, mtx.compose(p, q.identity(), sc.set(1, 1, 1)));
          }
        }
        const diag = Math.hypot(len, 0.77), ang = Math.atan2(0.77, len);
        for (const sgn of [-1, 1]) {
          e.set(0, ry, sgn * ang, 'YXZ');
          q.setFromEuler(e);
          braceMesh.setMatrixAt(bi++, mtx.compose(new THREE.Vector3(x - out.x * 0.6, 0.77, z - out.z * 0.6), q, sc.set(diag, 0.8, 0.8)));
        }
      }
      railMesh.castShadow = braceMesh.castShadow = true;
      group.add(railMesh, braceMesh, nailMesh);

      // Cancelli a due ante + arco con cartello.
      const gatesDef = [
        { x: 0, z: -half, ry: 0 }, { x: 0, z: half, ry: Math.PI },
        { x: -half, z: 0, ry: Math.PI / 2 }, { x: half, z: 0, ry: -Math.PI / 2 },
      ];
      let canvas = null, signTex = null;
      if (next) {
        canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 256;
        signTex = new THREE.CanvasTexture(canvas);
        signTex.colorSpace = THREE.SRGBColorSpace;
        signTex.anisotropy = 4;
      } else {
        signTex = makeSignTexture([{ text: 'CONFINE DEL CAMPO', size: 52 }, { text: 'Oltre non si coltiva', size: 32, weight: 'normal' }]);
      }
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0x222222, emissiveMap: signTex });
      const doors = [];
      const plankGeo = new RoundedBoxGeometry(GATE_HALF / 6 - 0.025, 1.3, 0.07, 1, 0.015);
    const doorRailGeo = new RoundedBoxGeometry(GATE_HALF - 0.05, 0.13, 0.05, 1, 0.015);
    const hingeGeo = new THREE.BoxGeometry(GATE_HALF * 0.3, 0.07, 0.02);
    const gatePostGeo = new RoundedBoxGeometry(0.32, 3.4, 0.32, 2, 0.04);
    const gateCapGeo = new THREE.ConeGeometry(0.28, 0.32, 4).rotateY(Math.PI / 4);
      for (const g of gatesDef) {
        const pivot = new THREE.Group();
        pivot.position.set(g.x, 0, g.z);
        pivot.rotation.y = g.ry;
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(gatePostGeo, wood);
          post.position.set(sx * (GATE_HALF + 0.15), 1.7, 0);
          post.castShadow = true;
          pivot.add(post);
          const pcap = new THREE.Mesh(gateCapGeo, darkWood);
          pcap.position.set(sx * (GATE_HALF + 0.15), 3.62, 0);
          pivot.add(pcap);
          // Anta: cerniera sul palo laterale.
          const hinge = new THREE.Group();
          hinge.position.set(sx * GATE_HALF, 0, 0);
          // Anta a doghe verticali con traverse e cerniere di ferro.
          const door = new THREE.Group();
          door.position.set(-sx * GATE_HALF / 2, 0.8, 0);
          const nPl = 6, plW = GATE_HALF / nPl;
          for (let k = 0; k < nPl; k++) {
            const pl = new THREE.Mesh(plankGeo, gateMat);
            pl.position.set(-GATE_HALF / 2 + plW * (k + 0.5), (k % 2) * 0.03, 0);
            pl.castShadow = true;
            door.add(pl);
          }
          for (const y of [-0.45, 0.45]) {
            const rail = new THREE.Mesh(doorRailGeo, wood);
            rail.position.set(0, y, 0.06);
            door.add(rail);
            const hg = new THREE.Mesh(hingeGeo, iron);
            hg.position.set(sx * GATE_HALF * 0.38, y, 0.09);
            door.add(hg);
          }
          hinge.add(door);
          const brace = new THREE.Mesh(new THREE.BoxGeometry(GATE_HALF * 1.05, 0.08, 0.1), wood);
          brace.position.set(-sx * GATE_HALF / 2, 0.8, 0.02);
          brace.rotation.z = sx * 0.42;
          hinge.add(brace);
          hinge.userData.side = sx;
          pivot.add(hinge);
          doors.push(hinge);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(GATE_HALF * 2 + 0.7, 0.18, 0.18), wood);
        beam.position.y = 3.3;
        beam.castShadow = true;
        pivot.add(beam);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.36), signMat);
        sign.position.set(0, 2.55, 0.12);
        const back = sign.clone();
        back.rotation.y = Math.PI;
        back.position.z = -0.12;
        pivot.add(sign, back);
        group.add(pivot);
      }

      scene.add(group);
      this.boundaries.push({
        areaId: next ? next.id : null,
        area: next,
        half,
        group,
        doors,
        canvas,
        signTex,
        gates: gatesDef.map((g) => new THREE.Vector3(g.x, 0, g.z)),
        open: false,
        opening: false,
        t: 0,
        lastKey: '',
      });
    });
  }

  /** Aggiorna i cartelli con il cotone raccolto (solo quando cambia). */
  refreshSigns(session) {
    for (const b of this.boundaries) {
      if (!b.areaId || b.open) continue;
      const progress = session.gateProgress(b.areaId);
      const ready = session.canOpen(b.areaId);
      const key = `${progress.collected}/${ready}`;
      if (key === b.lastKey) continue;
      b.lastKey = key;
      drawGateSign(b.canvas, b.area, progress, ready);
      b.signTex.needsUpdate = true;
    }
  }

  /** Allinea la grafica allo stato della sessione (all'avvio o dopo un caricamento). */
  sync(session) {
    for (const b of this.boundaries) {
      if (!b.areaId) continue;
      b.open = session.unlocked.has(b.areaId);
      b.opening = false;
      b.group.visible = !b.open;
      b.group.position.y = 0;
      b.doors.forEach((d) => (d.rotation.y = 0));
      b.lastKey = '';
    }
    this.refreshSigns(session);
  }

  /** Avvia l'animazione di apertura: le ante ruotano, poi la staccionata scende. */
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
      const swing = Math.min(1, b.t / 1.2);
      const ease = 1 - Math.pow(1 - swing, 3);
      for (const d of b.doors) d.rotation.y = d.userData.side * ease * 1.75;
      const sink = Math.max(0, (b.t - 1.6) / 1.6);
      b.group.position.y = -Math.min(1, sink) * 4;
      if (sink >= 1) {
        b.opening = false;
        b.group.visible = false;
      }
    }
  }

  /** Cancello chiuso più vicino entro `maxDist`: { areaId, distance } oppure null. */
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
