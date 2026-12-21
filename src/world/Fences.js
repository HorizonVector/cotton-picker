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
import { makeSignTexture, makePlanksTexture } from './textures.js';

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
    const postGeo = new THREE.BoxGeometry(0.17, 1.4, 0.17);
    postGeo.translate(0, 0.7, 0);
    const capGeo = new THREE.ConeGeometry(0.15, 0.16, 4);
    capGeo.rotateY(Math.PI / 4);

    AREAS.forEach((area, i) => {
      const next = AREAS[i + 1];
      const half = area.half;
      const group = new THREE.Group();
      // Pali (instanced) e cappellotti.
      const posts = [];
      for (let t = -half; t <= half + 0.01; t += 2.5) {
        if (Math.abs(t) < GATE_HALF + 0.5) continue;
        posts.push([t, -half], [t, half], [-half, t], [half, t]);
      }
      const postMesh = new THREE.InstancedMesh(postGeo, wood, posts.length);
      const capMesh = new THREE.InstancedMesh(capGeo, wood, posts.length);
      const mtx = new THREE.Matrix4();
      posts.forEach(([x, z], k) => {
        postMesh.setMatrixAt(k, mtx.makeTranslation(x, 0, z));
        capMesh.setMatrixAt(k, mtx.makeTranslation(x, 1.48, z));
      });
      postMesh.castShadow = capMesh.castShadow = true;
      group.add(postMesh, capMesh);

      // Traverse.
      const segLen = half - GATE_HALF - 0.3;
      const railGeo = new THREE.BoxGeometry(segLen, 0.1, 0.05);
      const addRail = (x, y, z, ry) => {
        const m = new THREE.Mesh(railGeo, wood);
        m.position.set(x, y, z);
        m.rotation.y = ry;
        m.castShadow = true;
        group.add(m);
      };
      for (const y of [0.5, 1.05]) {
        for (const sgn of [-1, 1]) {
          const c = sgn * (GATE_HALF + 0.3 + segLen / 2);
          addRail(c, y, -half, 0);
          addRail(c, y, half, 0);
          addRail(-half, y, c, Math.PI / 2);
          addRail(half, y, c, Math.PI / 2);
        }
      }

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
      const doorGeo = new THREE.BoxGeometry(GATE_HALF, 1.25, 0.08);
      for (const g of gatesDef) {
        const pivot = new THREE.Group();
        pivot.position.set(g.x, 0, g.z);
        pivot.rotation.y = g.ry;
        for (const sx of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 0.3), wood);
          post.position.set(sx * (GATE_HALF + 0.15), 1.7, 0);
          post.castShadow = true;
          pivot.add(post);
          // Anta: cerniera sul palo laterale.
          const hinge = new THREE.Group();
          hinge.position.set(sx * GATE_HALF, 0, 0);
          const door = new THREE.Mesh(doorGeo, gateMat);
          door.position.set(-sx * GATE_HALF / 2, 0.8, 0);
          door.castShadow = true;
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
