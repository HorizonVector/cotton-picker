/**
 * Fences – staccionate e cancelli delle zone (v0.6).
 *
 * Le staccionate seguono i confini curvi tra le zone del territorio (vedi
 * logic/Territory.js): tra la piazza e ogni area, tra un'area e l'altra e
 * lungo il bordo esterno. Salgono e scendono con le colline.
 * Ogni area ha UN SOLO cancello, sul lato della piazza. Il cartello mostra il
 * COTONE RACCOLTO rispetto alla quota necessaria (es. "312 / 441"): quando la
 * quota è raggiunta il cartello diventa verde e con E le ante si aprono.
 * Le staccionate restano: si entra e si esce dalle aree solo dal cancello.
 */
import * as THREE from 'three';
import { AREAS } from '../config/balance.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeSignTexture, makePlanksTexture } from './textures.js';
import { mulberry32 } from '../logic/random.js';
import { boundaryLines, fieldHeight, gates, gateBetween, GATE_HALF } from '../logic/Territory.js';

const POST_STEP = 2.3;
const GAP = GATE_HALF + 0.15;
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
    this.group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#8a5a33', 3), roughness: 0.9 });
    const gateMat = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#b0532f', 6), roughness: 0.8 });
    const darkWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#5e3a20', 3, [1, 1], 7), roughness: 0.85 });
    const braceWood = new THREE.MeshStandardMaterial({ map: makePlanksTexture('#9a6a40', 3, [2, 1], 8), roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.6, roughness: 0.5 });
    this.mats = { wood, gateMat, darkWood, braceWood, iron };

    // ---- Tracciato: polilinee dei confini, spezzate nei varchi dei cancelli ----
    const segments = [];
    for (const line of boundaryLines()) {
      const gate = gateBetween(line.a, line.b);
      if (!gate) { segments.push(line.pts); continue; }
      // Il tratto si interrompe nel varco e riprende dall'altro palo del cancello.
      const gatePost = (sgn) => [gate.x + gate.tx * sgn * GAP, gate.z + gate.tz * sgn * GAP];
      let cur = [];
      let inGap = false;
      for (const p of line.pts) {
        const along = (p[0] - gate.x) * gate.tx + (p[1] - gate.z) * gate.tz;
        const across = (p[0] - gate.x) * gate.nx + (p[1] - gate.z) * gate.nz;
        const gap = Math.abs(across) < 1.2 && Math.abs(along) < GAP;
        if (gap && !inGap) {
          if (cur.length) cur.push(gatePost(Math.sign(along) || 1));
          if (cur.length > 1) segments.push(cur);
          cur = [];
        } else if (!gap && inGap) {
          cur = [gatePost(Math.sign(along) || 1)];
        }
        inGap = gap;
        if (!gap) cur.push(p);
      }
      if (cur.length > 1) segments.push(cur);
    }

    // ---- Pali e campate lungo ogni tratto ----
    const rng = mulberry32(900);
    const posts = new Map();
    const spans = [];
    const addPost = (x, z) => {
      const key = `${Math.round(x * 4)},${Math.round(z * 4)}`;
      if (!posts.has(key)) posts.set(key, [x, fieldHeight(x, z), z]);
      return posts.get(key);
    };
    for (const seg of segments) {
      const pts = resample(seg, POST_STEP);
      let prev = null;
      for (const [x, z] of pts) {
        const p = addPost(x, z);
        if (prev && prev !== p) spans.push([prev, p]);
        prev = p;
      }
    }

    // Pali (instanced): leggere differenze di altezza e rotazione, come una
    // staccionata vera; cappello a piramide e un anello di ferro.
    const postGeo = new RoundedBoxGeometry(0.3, 1.4, 0.3, 1, 0.06);
    postGeo.translate(0, 0.7, 0);
    const capGeo = new THREE.ConeGeometry(0.25, 0.22, 4);
    capGeo.rotateY(Math.PI / 4);
    const bandGeo = new THREE.BoxGeometry(0.32, 0.06, 0.32);
    // Traversa tonda e spessa ma leggera: prisma a 8 lati schiacciato (20 triangoli + tappi).
    const railGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1).rotateZ(Math.PI / 2).scale(1, 0.17, 0.085);
    const nailGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.02, 6).rotateX(Math.PI / 2);
    const postList = [...posts.values()];
    const postMesh = new THREE.InstancedMesh(postGeo, wood, postList.length);
    const capMesh = new THREE.InstancedMesh(capGeo, darkWood, postList.length);
    const bandMesh = new THREE.InstancedMesh(bandGeo, iron, postList.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const v = new THREE.Vector3();
    postList.forEach(([x, y, z], k) => {
      const hk = 0.94 + rng() * 0.1;
      q.setFromAxisAngle(up, rng() * Math.PI);
      postMesh.setMatrixAt(k, mtx.compose(v.set(x, y - 0.15, z), q, sc.set(1, hk + 0.1, 1)));
      capMesh.setMatrixAt(k, mtx.compose(v.set(x, y + 1.4 * hk + 0.08, z), q, sc.set(1, 1, 1)));
      bandMesh.setMatrixAt(k, mtx.compose(v.set(x, y + 1.2 * hk, z), q, sc.set(1, 1, 1)));
    });
    postMesh.castShadow = capMesh.castShadow = true;
    this.group.add(postMesh, capMesh, bandMesh);

    // Campate: tre traverse a tavola (un po' storte) che seguono il pendio,
    // una croce di Sant'Andrea e i chiodi.
    const railMesh = new THREE.InstancedMesh(railGeo, wood, spans.length * 3);
    const braceMesh = new THREE.InstancedMesh(railGeo, braceWood, spans.length * 2);
    const nailMesh = new THREE.InstancedMesh(nailGeo, iron, spans.length * 6);
    let r = 0, bi = 0, ni = 0;
    const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
    const dir = new THREE.Vector3(), mid = new THREE.Vector3(), out = new THREE.Vector3(), p = new THREE.Vector3();
    for (const [a, b] of spans) {
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = dir.length();
      if (len < 0.3) continue;
      dir.divideScalar(len);
      const base = new THREE.Quaternion().setFromUnitVectors(X, dir);
      out.set(-dir.z, 0, dir.x).normalize().multiplyScalar(0.19);
      mid.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      for (const y of [0.38, 0.78, 1.15]) {
        q.copy(base).multiply(q2.setFromAxisAngle(Z, (rng() - 0.5) * 0.035));
        railMesh.setMatrixAt(r++, mtx.compose(p.copy(mid).add(out).setY(mid.y + y + (rng() - 0.5) * 0.03), q, sc.set(len + 0.12, 1, 1)));
        for (const sgn of [-1, 1]) {
          p.copy(mid).addScaledVector(dir, (sgn * len) / 2).addScaledVector(out, 1.25);
          p.y += y;
          nailMesh.setMatrixAt(ni++, mtx.compose(p, base, sc.set(1, 1, 1)));
        }
      }
      const diag = Math.hypot(len, 0.77), ang = Math.atan2(0.77, len);
      for (const sgn of [-1, 1]) {
        q.copy(base).multiply(q2.setFromAxisAngle(Z, sgn * ang));
        braceMesh.setMatrixAt(bi++, mtx.compose(p.copy(mid).addScaledVector(out, -0.45).setY(mid.y + 0.77), q, sc.set(diag, 0.8, 0.8)));
      }
    }
    railMesh.count = r; braceMesh.count = bi; nailMesh.count = ni;
    railMesh.castShadow = braceMesh.castShadow = true;
    this.group.add(railMesh, braceMesh, nailMesh);
    scene.add(this.group);

    // ---- Un cancello per area, sul lato della piazza ----
    this.gates = gates().map((g) => this._buildGate(g));
  }

  _buildGate(g) {
    const { wood, gateMat, darkWood, iron } = this.mats;
    const area = AREAS[g.area];
    const first = g.area === 0;
    let canvas = null, signTex;
    if (!first) {
      canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 256;
      signTex = new THREE.CanvasTexture(canvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      signTex.anisotropy = 4;
    } else {
      signTex = makeSignTexture([{ text: `AREA 1 · ${area.name.toUpperCase()}`, size: 46 }, { text: 'Benvenuto! Si comincia da qui', size: 30, weight: 'normal' }]);
    }
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0x222222, emissiveMap: signTex });
    const plankGeo = new RoundedBoxGeometry(GATE_HALF / 6 - 0.025, 1.3, 0.1, 2, 0.025);
    const doorRailGeo = new RoundedBoxGeometry(GATE_HALF - 0.05, 0.18, 0.08, 2, 0.025);
    const hingeGeo = new THREE.BoxGeometry(GATE_HALF * 0.3, 0.07, 0.02);
    const gatePostGeo = new RoundedBoxGeometry(0.42, 3.4, 0.42, 2, 0.07);
    const gateCapGeo = new THREE.ConeGeometry(0.28, 0.32, 4).rotateY(Math.PI / 4);
    const doors = [];
    const pivot = new THREE.Group();
    pivot.position.set(g.x, fieldHeight(g.x, g.z), g.z);
    pivot.rotation.y = g.ry;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(gatePostGeo, wood);
      post.position.set(sx * (GATE_HALF + 0.15), 1.7, 0);
      post.castShadow = true;
      pivot.add(post);
      const pcap = new THREE.Mesh(gateCapGeo, darkWood);
      pcap.position.set(sx * (GATE_HALF + 0.15), 3.62, 0);
      pivot.add(pcap);
      // Anta a doghe verticali con traverse e cerniere di ferro, incernierata sul palo.
      const hinge = new THREE.Group();
      hinge.position.set(sx * GATE_HALF, 0, 0);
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
      const brace = new THREE.Mesh(new RoundedBoxGeometry(GATE_HALF * 1.05, 0.13, 0.12, 2, 0.03), wood);
      brace.position.set(-sx * GATE_HALF / 2, 0.8, 0.02);
      brace.rotation.z = sx * 0.42;
      hinge.add(brace);
      hinge.userData.side = sx;
      pivot.add(hinge);
      doors.push(hinge);
    }
    const beam = new THREE.Mesh(new RoundedBoxGeometry(GATE_HALF * 2 + 0.8, 0.28, 0.28, 2, 0.05), wood);
    beam.position.y = 3.3;
    beam.castShadow = true;
    pivot.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.36), signMat);
    sign.position.set(0, 2.55, 0.12);
    const back = sign.clone();
    back.rotation.y = Math.PI;
    back.position.z = -0.12;
    pivot.add(sign, back);
    this.scene.add(pivot);
    return {
      areaIndex: g.area, areaId: area.id, area, x: g.x, z: g.z, pivot, doors, canvas, signTex,
      open: first, opening: false, t: 0, lastKey: '',
    };
  }

  /** Aggiorna i cartelli con il cotone raccolto (solo quando cambia). */
  refreshSigns(session) {
    for (const g of this.gates) {
      if (!g.canvas || g.open) continue;
      const progress = session.gateProgress(g.areaId);
      const ready = session.canOpen(g.areaId);
      const key = `${progress.collected}/${ready}`;
      if (key === g.lastKey) continue;
      g.lastKey = key;
      drawGateSign(g.canvas, g.area, progress, ready);
      g.signTex.needsUpdate = true;
    }
  }

  /** Allinea la grafica allo stato della sessione (all'avvio o dopo un caricamento). */
  sync(session) {
    for (const g of this.gates) {
      g.open = session.unlocked.has(g.areaId);
      g.opening = false;
      g.doors.forEach((d) => (d.rotation.y = g.open ? d.userData.side * OPEN_ANGLE : 0));
      g.lastKey = '';
      if (g.open && g.canvas) drawOpenSign(g.canvas, g.area);
      if (g.canvas) g.signTex.needsUpdate = true;
    }
    this.refreshSigns(session);
  }

  /** Avvia l'animazione di apertura: le ante ruotano verso l'area. */
  open(areaId) {
    const g = this.gates.find((x) => x.areaId === areaId);
    if (!g || g.open) return;
    g.open = true;
    g.opening = true;
    g.t = 0;
    if (g.canvas) {
      drawOpenSign(g.canvas, g.area);
      g.signTex.needsUpdate = true;
    }
  }

  update(dt) {
    for (const g of this.gates) {
      if (!g.opening) continue;
      g.t += dt;
      const swing = Math.min(1, g.t / 1.2);
      const ease = 1 - Math.pow(1 - swing, 3);
      for (const d of g.doors) d.rotation.y = d.userData.side * ease * OPEN_ANGLE;
      if (swing >= 1) g.opening = false;
    }
  }

  /** Cancello chiuso più vicino entro `maxDist`: { areaId, distance } oppure null. */
  nearestClosedGate(pos, maxDist) {
    let best = null;
    for (const g of this.gates) {
      if (g.open) continue;
      const d = Math.hypot(g.x - pos.x, g.z - pos.z);
      if (d <= maxDist && (!best || d < best.distance)) best = { areaId: g.areaId, distance: d };
    }
    return best;
  }
}

const OPEN_ANGLE = 1.75;

/** Cartello di un cancello già aperto: solo il nome dell'area. */
function drawOpenSign(canvas, area) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.fillStyle = '#f6ead0';
  g.fillRect(0, 0, W, H);
  g.lineWidth = 14;
  g.strokeStyle = '#6b4423';
  g.strokeRect(7, 7, W - 14, H - 14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#3a2410';
  g.font = 'bold 48px "Trebuchet MS", system-ui, sans-serif';
  g.fillText(`AREA ${area.id}`, W / 2, 90);
  g.font = 'bold 40px "Trebuchet MS", system-ui, sans-serif';
  g.fillText(area.name.toUpperCase(), W / 2, 160);
}

/** Ricampiona una polilinea con punti a passo ~`step` (estremi inclusi). */
function resample(pts, step) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const n = Math.max(1, Math.round(L / step));
  const out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const d = (L * k) / n;
    while (j < pts.length - 2 && cum[j + 1] < d) j++;
    const t = cum[j + 1] > cum[j] ? (d - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]);
  }
  return out;
}
