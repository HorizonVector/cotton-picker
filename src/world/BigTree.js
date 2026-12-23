/**
 * BigTree – la grande quercia al centro della piazza (v0.5).
 *
 * - Tronco con radici che affiorano, rami principali che si dividono più volte
 *   (tubi affusolati e curvi con texture di corteccia).
 * - Chioma fatta di "ciuffi" morbidi (sfere deformate con colore dal verde
 *   scuro interno al verde caldo della luce del tramonto) e migliaia di
 *   foglioline (carte con texture di foglie, alpha test) che rendono il bordo
 *   frastagliato e dettagliato. Le foglie ondeggiano col vento nello shader.
 * - Anello di pietra con panchina circolare attorno al tronco.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../logic/random.js';

export const TREE_TRUNK_R = 1.25;     // raggio del tronco alla base (collisore)
export const TREE_RING_R = 3.3;       // raggio esterno dell'anello con panchina

// ---------------------------------------------------------------------------
// Texture
// ---------------------------------------------------------------------------
export function barkTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  const rng = mulberry32(404);
  g.fillStyle = '#5b4030'; g.fillRect(0, 0, 512, 1024);
  // Creste verticali irregolari della corteccia di quercia.
  for (let i = 0; i < 260; i++) {
    const x = rng() * 512, w = 4 + rng() * 14;
    let y = rng() * 1024;
    const len = 80 + rng() * 300;
    g.strokeStyle = rng() > 0.5 ? 'rgba(120,92,70,0.55)' : 'rgba(40,26,18,0.6)';
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    let xx = x;
    for (let k = 0; k < 6; k++) { xx += (rng() - 0.5) * 10; y += len / 6; g.lineTo(xx, y); }
    g.stroke();
  }
  // Fessure orizzontali e muschio.
  for (let i = 0; i < 400; i++) {
    g.fillStyle = 'rgba(25,15,10,0.45)';
    g.fillRect(rng() * 512, rng() * 1024, 6 + rng() * 18, 2 + rng() * 2);
  }
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(${90 + rng() * 40 | 0},${110 + rng() * 30 | 0},50,0.35)`;
    g.beginPath(); g.arc(rng() * 512, rng() * 1024, 3 + rng() * 10, 0, 6.283); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Rametto con 5-7 foglie lobate di quercia (bianco su trasparente: il colore lo dà l'istanza). */
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rng = mulberry32(505);
  const leaf = (x, y, len, ang, shade) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    const l = shade;
    g.fillStyle = `rgb(${l},${l},${l})`;
    g.beginPath(); g.moveTo(0, 0);
    // contorno a lobi (quercia)
    const lobes = 4;
    for (let k = 0; k <= lobes; k++) {
      const t = k / lobes, w = len * 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05));
      g.quadraticCurveTo(-w * 1.25, -len * (t - 0.06), -w * 0.75, -len * t);
    }
    g.lineTo(0, -len * 1.02);
    for (let k = lobes; k >= 0; k--) {
      const t = k / lobes, w = len * 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05));
      g.quadraticCurveTo(w * 1.25, -len * (t + 0.06), w * 0.75, -len * t);
    }
    g.fill();
    g.strokeStyle = `rgba(0,0,0,0.25)`; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.95); g.stroke();
    g.restore();
  };
  g.strokeStyle = '#6a5040'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(128, 250); g.quadraticCurveTo(120, 160, 132, 70); g.stroke();
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const y = 230 - t * 160;
    const side = i % 2 ? 1 : -1;
    leaf(128 + side * 6, y, 70 + rng() * 25, side * (0.7 + rng() * 0.4) - (i === n - 1 ? side * 0.8 : 0), 170 + rng() * 85 | 0);
  }
  leaf(130, 75, 85, 0.05, 235);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------------------
// Geometria dei rami
// ---------------------------------------------------------------------------
/** Tubo affusolato lungo una curva, con UV per la corteccia e "nodosità". */
export function branchTube(points, segs, radial, r0, r1, rng, vScale = 0.35) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segs, false);
  const len = curve.getLength();
  const pos = [], nor = [], uv = [], idx = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const bumps = Array.from({ length: radial }, () => 0.9 + rng() * 0.2);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    const r = r0 + (r1 - r0) * Math.pow(t, 0.75);
    for (let j = 0; j <= radial; j++) {
      const jj = j % radial;
      const a = (jj / radial) * Math.PI * 2;
      n.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)).normalize();
      const rr = r * (bumps[jj] + Math.sin(t * 9 + jj) * 0.04);
      pos.push(p.x + n.x * rr, p.y + n.y * rr, p.z + n.z * rr);
      nor.push(n.x, n.y, n.z);
      uv.push((j / radial) * Math.max(1, Math.round(r0 * 6)), (t * len) * vScale);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + 1, d = a + radial + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/** Punti di un ramo da `start` in direzione `dir`, leggermente arcuato e nodoso. */
export function branchPoints(start, dir, length, rng, droop = 0.15) {
  const pts = [start.clone()];
  const d = dir.clone().normalize();
  const side = new THREE.Vector3(rng() - 0.5, 0, rng() - 0.5).multiplyScalar(0.5);
  for (let k = 1; k <= 4; k++) {
    const t = k / 4;
    const p = start.clone().addScaledVector(d, length * t);
    p.addScaledVector(side, Math.sin(t * Math.PI) * length * 0.12);
    p.y -= droop * length * t * t;
    pts.push(p);
  }
  return pts;
}

// ---------------------------------------------------------------------------
// Albero
// ---------------------------------------------------------------------------
export function buildBigTree() {
  const rng = mulberry32(1987);
  const group = new THREE.Group();
  const barkMap = barkTexture();
  const barkMat = new THREE.MeshStandardMaterial({ map: barkMap, color: 0xd8c2b0, roughness: 0.95 });
  const woodGeos = [];
  const tips = [];       // [posizione, raggio] dove nascono i ciuffi di foglie

  // Tronco: leggermente sinuoso, si allarga alla base.
  const trunkPts = [];
  for (let k = 0; k <= 6; k++) {
    const t = k / 6;
    trunkPts.push(new THREE.Vector3(Math.sin(t * 2.2) * 0.25, t * 5.4, Math.cos(t * 1.7) * 0.18 - 0.18));
  }
  woodGeos.push(branchTube(trunkPts, 24, 28, 1.25, 0.8, rng, 0.25));
  // Radici che affiorano dal terreno.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.3;
    const dir = new THREE.Vector3(Math.cos(a), -0.35, Math.sin(a));
    const start = new THREE.Vector3(Math.cos(a) * 0.6, 1.1 + rng() * 0.4, Math.sin(a) * 0.6);
    const pts = branchPoints(start, dir, 2.2 + rng() * 1.0, rng, 0.25);
    pts.forEach((p) => { p.y = Math.max(p.y, 0.05); });
    woodGeos.push(branchTube(pts, 10, 12, 0.5, 0.08, rng));
  }

  // Rami ricorsivi.
  const top = trunkPts[trunkPts.length - 1];
  const grow = (start, dir, length, radius, depth) => {
    const pts = branchPoints(start, dir, length, rng, depth === 0 ? 0.05 : 0.12 + depth * 0.04);
    const end = pts[pts.length - 1];
    woodGeos.push(branchTube(pts, depth < 2 ? 12 : 6, depth < 1 ? 16 : depth < 2 ? 10 : 6, radius, radius * 0.55, rng));
    if (depth >= 3 || radius < 0.06) {
      tips.push([end.clone(), 1.6 + rng() * 0.8]);
      return;
    }
    const kids = depth === 0 ? 3 : 2 + (rng() > 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const yaw = Math.atan2(dir.z, dir.x) + (k - (kids - 1) / 2) * (0.9 + rng() * 0.3);
      const pitch = 0.15 + rng() * 0.45 + depth * 0.05;
      const nd = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch) + 0.15, Math.sin(yaw) * Math.cos(pitch));
      // nasce lungo l'ultimo tratto del ramo padre
      const at = pts[2 + Math.floor(rng() * 2)].clone().lerp(end, rng() * 0.6);
      grow(at, nd, length * (0.62 + rng() * 0.12), radius * 0.6, depth + 1);
    }
    if (depth >= 1) tips.push([end.clone(), 1.3 + rng() * 0.6]);
  };
  const limbs = 5;
  for (let i = 0; i < limbs; i++) {
    const yaw = (i / limbs) * Math.PI * 2 + rng() * 0.4;
    const pitch = 0.55 + rng() * 0.3;
    const dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const start = top.clone().add(new THREE.Vector3(0, -0.8 - rng() * 1.2, 0));
    grow(start, dir, 5.2 + rng() * 1.2, 0.62, 0);
  }
  // un ramo centrale verso l'alto
  grow(top.clone(), new THREE.Vector3(0.1, 1, 0.05), 4.5, 0.55, 1);

  const wood = new THREE.Mesh(mergeGeometries(woodGeos), barkMat);
  wood.castShadow = true; wood.receiveShadow = true;
  group.add(wood);

  // --- Chioma: ciuffi morbidi ---
  const clumpGeos = [];
  const dark = new THREE.Color(0x2c4a1c), mid = new THREE.Color(0x4f7a2a), lit = new THREE.Color(0x9fb848), c = new THREE.Color();
  const clumpPositions = [];
  for (const [p, r] of tips) {
    const n = 2;
    for (let k = 0; k < n; k++) {
      const cp = p.clone().add(new THREE.Vector3((rng() - 0.5) * r, (rng() - 0.2) * r * 0.8, (rng() - 0.5) * r));
      const rr = r * (0.75 + rng() * 0.45);
      clumpPositions.push([cp, rr]);
      const ico = new THREE.IcosahedronGeometry(rr, 3);
      ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
      const geo = mergeVertices(ico);
      const pa = geo.attributes.position;
      const col = [];
      for (let i = 0; i < pa.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(pa, i);
        const nrm = v.clone().normalize();
        const bump = 1 + Math.sin(nrm.x * 7 + cp.x) * 0.1 + Math.sin(nrm.y * 9 + cp.z) * 0.08 + Math.sin(nrm.z * 11) * 0.06;
        v.multiplyScalar(bump);
        v.y *= 0.8;
        pa.setXYZ(i, v.x + cp.x, v.y + cp.y, v.z + cp.z);
        // sotto scuro, sopra e verso il sole (ovest/nord) caldo e luminoso
        const up = nrm.y * 0.5 + 0.5;
        const sunSide = Math.max(0, -nrm.x * 0.45 - nrm.z * 0.8) * 0.5;
        c.copy(dark).lerp(mid, Math.min(1, up * 1.3)).lerp(lit, Math.max(0, up - 0.55) * 1.2 + sunSide);
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      clumpGeos.push(geo);
    }
  }
  const crownMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const crown = new THREE.Mesh(mergeGeometries(clumpGeos), crownMat);
  crown.castShadow = true; crown.receiveShadow = true;
  group.add(crown);

  // --- Foglioline (carte) sulla superficie dei ciuffi ---
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
  const uniforms = { uTime: { value: 0 } };
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 lw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.3 + lw.x * 0.7 + lw.z * 0.5) * 0.5 + sin(uTime * 2.3 + lw.y) * 0.3;
        transformed.x += sway * 0.06 * (position.y + 0.5);
        transformed.z += sway * 0.04 * (position.y + 0.5);`);
  };
  const LEAVES = 9000;
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 1.35), leafMat, LEAVES);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), lp = new THREE.Vector3();
  const lc = new THREE.Color();
  for (let i = 0; i < LEAVES; i++) {
    const [cp, rr] = clumpPositions[Math.floor(rng() * clumpPositions.length)];
    // punto sulla superficie (un po' dentro/fuori) del ciuffo
    const u = rng() * 2 - 1, th = rng() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th), u * 0.8, Math.sqrt(1 - u * u) * Math.sin(th));
    lp.copy(cp).addScaledVector(dir, rr * (0.88 + rng() * 0.25));
    e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
    q.setFromEuler(e);
    const k = 0.75 + rng() * 0.6;
    m.compose(lp, q, s.set(k, k, k));
    leaves.setMatrixAt(i, m);
    const up = dir.y * 0.5 + 0.5;
    const sunSide = Math.max(0, -dir.x * 0.45 - dir.z * 0.8);
    lc.setHSL(0.21 + rng() * 0.06, 0.55 + rng() * 0.2, 0.2 + up * 0.18 + sunSide * 0.1 + rng() * 0.05);
    leaves.setColorAt(i, lc);
  }
  leaves.castShadow = true;
  group.add(leaves);

  // --- Anello di pietra e panchina circolare ---
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb8a690, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd6c6ae, roughness: 0.85 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 1 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.6, 0.5, 64, 1, true), stoneMat);
  ring.position.y = 0.25; ring.castShadow = ring.receiveShadow = true;
  group.add(ring);
  const cap = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.13, 10, 72), capMat);
  cap.rotation.x = Math.PI / 2; cap.position.y = 0.5; cap.castShadow = true;
  group.add(cap);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(2.55, 64).rotateX(-Math.PI / 2), soilMat);
  soil.position.y = 0.42; soil.receiveShadow = true;
  group.add(soil);
  // pietre squadrate del muretto (instanced) per dare dettaglio
  const blockGeo = new THREE.BoxGeometry(0.62, 0.22, 0.2);
  const NB = 2 * 26;
  const blocks = new THREE.InstancedMesh(blockGeo, stoneMat, NB);
  const bc = new THREE.Color();
  for (let i = 0; i < NB; i++) {
    const row = Math.floor(i / 26), a = ((i % 26) + row * 0.5) / 26 * Math.PI * 2;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2);
    m.compose(new THREE.Vector3(Math.cos(a) * 2.66, 0.12 + row * 0.24, Math.sin(a) * 2.66), q, s.set(1, 1, 1));
    blocks.setMatrixAt(i, m);
    bc.setHSL(0.08, 0.18 + rng() * 0.1, 0.55 + rng() * 0.12);
    blocks.setColorAt(i, bc);
  }
  blocks.castShadow = blocks.receiveShadow = true;
  group.add(blocks);
  // fiorellini nella terra attorno al tronco
  const flowerGeo = new THREE.IcosahedronGeometry(0.07, 0);
  const NF = 90;
  const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), NF);
  const fc = [0xffffff, 0xffd23f, 0xff8ab8, 0xff7a3d];
  for (let i = 0; i < NF; i++) {
    const a = rng() * 6.28, r = 1.45 + rng() * 1.0;
    m.compose(new THREE.Vector3(Math.cos(a) * r, 0.5, Math.sin(a) * r), q.identity(), s.set(1, 0.7, 1));
    flowers.setMatrixAt(i, m);
    flowers.setColorAt(i, bc.setHex(fc[i % fc.length]));
  }
  group.add(flowers);
  // Panchina circolare in legno (8 settori) appoggiata all'anello.
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x9a6a3e, roughness: 0.8 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.6, metalness: 0.3 });
  const sectors = 10;
  for (let i = 0; i < sectors; i++) {
    const a0 = (i / sectors) * Math.PI * 2, a1 = ((i + 1) / sectors) * Math.PI * 2 - 0.04;
    for (let p = 0; p < 4; p++) {
      const r0 = 2.85 + p * 0.13;
      const plank = new THREE.Mesh(new THREE.RingGeometry(r0, r0 + 0.11, 10, 1, a0, a1 - a0).rotateX(-Math.PI / 2), benchMat);
      plank.position.y = 0.5;
      const edge = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.11, r0 + 0.11, 0.05, 10, 1, true, Math.PI / 2 - a1, a1 - a0), benchMat);
      edge.position.y = 0.475;
      group.add(plank, edge);
    }
    const am = (a0 + a1) / 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.5), legMat);
    leg.position.set(Math.cos(am) * 3.05, 0.24, Math.sin(am) * 3.05);
    leg.rotation.y = -am;
    leg.castShadow = true;
    group.add(leg);
  }

  group.userData.update = (time) => { uniforms.uTime.value = time; };
  return group;
}
