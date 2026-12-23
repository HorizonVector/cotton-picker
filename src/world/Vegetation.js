/**
 * Vegetation – alberi, cespugli, fiori e sassi (v0.7).
 *
 * Alberi "veri": tronco curvo con corteccia che si divide in rami, e i rami in
 * rametti; le foglie sono ciuffi (carte con texture di tante foglioline) attaccati
 * alla fine dei rametti e lungo i rami. Niente sfere: tra un ciuffo e l'altro si
 * vedono i rami. Normali "a sfera" sulle foglie per una luce morbida e voluminosa,
 * e le chiome ondeggiano piano col vento (vertex shader).
 * Tutto è istanziato: poche chiamate di disegno anche con centinaia di alberi.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../logic/random.js';
import { barkTexture, branchTube, branchPoints } from './BigTree.js';

export const windUniform = { value: 0 };

// ---------------------------------------------------------------------------
// Texture
// ---------------------------------------------------------------------------
let leafTexCache = null;
/** Texture 2×2 di ciuffi di foglie (chiari: la tinta arriva dal colore dell'istanza). */
export function leafClusterTexture() {
  if (leafTexCache) return leafTexCache;
  const S = 512, H = S / 2;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rng = mulberry32(4242);
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * H, oy = Math.floor(cell / 2) * H;
    g.save();
    g.beginPath();
    g.rect(ox, oy, H, H);
    g.clip();
    // Rametto al centro, poi tante foglie a ventaglio.
    g.strokeStyle = 'rgba(90,70,50,0.9)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(ox + H * 0.5, oy + H * 0.95); g.quadraticCurveTo(ox + H * 0.45, oy + H * 0.6, ox + H * 0.52, oy + H * 0.3); g.stroke();
    const leaves = 130 + Math.floor(rng() * 30);
    for (let i = 0; i < leaves; i++) {
      const a = rng() * Math.PI * 2, d = Math.pow(rng(), 0.6) * H * 0.43;
      const x = ox + H / 2 + Math.cos(a) * d, y = oy + H / 2 + Math.sin(a) * d * 0.95;
      const len = 15 + rng() * 15, wid = len * (0.42 + rng() * 0.12);
      const rot = a + (rng() - 0.5) * 1.4;
      // Più chiare in alto (luce), più scure in basso.
      const l = Math.min(255, 165 + Math.floor(rng() * 70) + Math.floor((0.5 - (y - oy) / H) * 40));
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.fillStyle = `rgb(${l},${l},${Math.floor(l * 0.9)})`;
      g.beginPath();
      g.moveTo(-len * 0.5, 0);
      g.quadraticCurveTo(0, -wid, len * 0.5, 0);
      g.quadraticCurveTo(0, wid, -len * 0.5, 0);
      g.fill();
      g.strokeStyle = 'rgba(50,55,40,0.4)';
      g.lineWidth = 1.2;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,235,0.4)';
      g.beginPath(); g.moveTo(-len * 0.45, 0); g.lineTo(len * 0.4, 0); g.stroke();
      g.restore();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  leafTexCache = tex;
  return tex;
}

let barkCache = null;
const bark = () => barkCache || (barkCache = barkTexture());

/** Materiale delle foglie: alpha test, doppia faccia, ondeggia col vento. */
export function leafMaterial(fogFix) {
  const m = new THREE.MeshStandardMaterial({
    map: leafClusterTexture(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.78,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float sway = sin(uWind * 1.3 + ip.x * 0.11 + ip.z * 0.07 + position.y * 0.4) * 0.5 + sin(uWind * 2.3 + position.x * 1.7) * 0.18;
        transformed.xz += vec2(sway, sway * 0.6) * 0.045 * max(0.0, position.y - 1.0);`);
    fogFix?.(sh);
  };
  m.customProgramCacheKey = () => (fogFix ? 'leaves-wind-fog' : 'leaves-wind');
  return m;
}

// ---------------------------------------------------------------------------
// Modelli
// ---------------------------------------------------------------------------
/**
 * Carte di foglie attorno ai punti `tips` ({ p, r, n }): restituisce gli array per la geometria.
 * `center` è il centro della chioma (per le normali a sfera).
 */
function leafCards(tips, center, rng, out, opts = {}) {
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const sizeMin = opts.sizeMin ?? 0.75, sizeVar = opts.sizeVar ?? 0.6;
  const yTop = opts.yTop ?? 7, yBot = opts.yBot ?? 2;
  for (const tip of tips) {
    for (let k = 0; k < tip.n; k++) {
      n.set(rng() * 2 - 1, rng() * 1.5 - 0.4, rng() * 2 - 1).normalize();
      c.copy(tip.p).addScaledVector(n, tip.r * Math.sqrt(rng()));
      const size = sizeMin + rng() * sizeVar;
      // Il ciuffo guarda verso l'esterno della chioma, ruotato a caso nel suo piano.
      const out3 = c.clone().sub(center).normalize().lerp(n, 0.5).normalize();
      t1.crossVectors(out3, Math.abs(out3.y) > 0.95 ? t2.set(1, 0, 0) : up).normalize();
      t2.crossVectors(out3, t1).normalize();
      const spin = rng() * Math.PI * 2, cs = Math.cos(spin), sn = Math.sin(spin);
      const ax = t1.clone().multiplyScalar(cs).addScaledVector(t2, sn).multiplyScalar(size);
      const ay = t1.clone().multiplyScalar(-sn).addScaledVector(t2, cs).multiplyScalar(size);
      // Ombra: più scuro in basso e dentro la chioma, più chiaro in cima.
      const hgt = Math.min(1, Math.max(0, (c.y - yBot) / (yTop - yBot)));
      const depth = Math.min(1, c.distanceTo(center) / (opts.crownR ?? 3));
      const sh = (0.55 + hgt * 0.45) * (0.65 + depth * 0.35) * (0.9 + rng() * 0.2);
      const base = out.pos.length / 3;
      const cell = Math.floor(rng() * 4), u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = c.x + ax.x * su + ay.x * sv, py = c.y + ax.y * su + ay.y * sv, pz = c.z + ax.z * su + ay.z * sv;
        out.pos.push(px, py, pz);
        const nx = px - center.x, ny = py - center.y + 0.6, nz = pz - center.z;
        const nl = Math.hypot(nx, ny, nz) || 1;
        out.nor.push(nx / nl, ny / nl, nz / nl);
        out.uv.push(u0 + (su + 1) * 0.25, v0 + (sv + 1) * 0.25);
        out.col.push(sh, sh, sh);
      }
      out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
}

function cardsGeometry(out) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  g.setIndex(out.idx);
  return g;
}

/**
 * Albero con rami: `kind` 'oak' (largo), 'round' (tondo), 'tall' (slanciato).
 * Restituisce { wood, leaves, height }.
 */
export function buildTree(seed, kind = 'oak') {
  const rng = mulberry32(seed);
  const P = {
    oak: { trunkH: 2.6, trunkR: 0.34, limbs: 4, limbLen: 2.7, limbTilt: 0.85, subs: 3, subLen: 1.5, tipR: 1.25, tipN: 17 },
    round: { trunkH: 2.2, trunkR: 0.28, limbs: 3, limbLen: 2.0, limbTilt: 0.6, subs: 3, subLen: 1.3, tipR: 1.15, tipN: 16 },
    tall: { trunkH: 3.6, trunkR: 0.27, limbs: 4, limbLen: 2.2, limbTilt: 0.45, subs: 2, subLen: 1.4, tipR: 1.05, tipN: 16 },
  }[kind];
  const wood = [];
  const tips = [];
  // Tronco leggermente curvo con radici svasate.
  const top = new THREE.Vector3((rng() - 0.5) * 0.4, P.trunkH, (rng() - 0.5) * 0.4);
  const trunkPts = [new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.05, P.trunkH * 0.35, -0.04), top.clone().multiplyScalar(0.75), top];
  const trunk = branchTube(trunkPts, 6, 8, P.trunkR * 1.35, P.trunkR * 0.75, rng, 0.5);
  wood.push(trunk);
  for (let k = 0; k < 4; k++) { // radici
    const a = (k / 4) * Math.PI * 2 + rng() * 0.6;
    const d = new THREE.Vector3(Math.cos(a), -0.35, Math.sin(a));
    wood.push(branchTube(branchPoints(new THREE.Vector3(0, 0.35, 0), d, 0.9, rng, 0), 3, 5, P.trunkR * 0.55, 0.04, rng, 0.5));
  }
  for (let i = 0; i < P.limbs; i++) {
    const a = (i / P.limbs) * Math.PI * 2 + rng() * 0.7;
    const tilt = P.limbTilt * (0.8 + rng() * 0.4);
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const len = P.limbLen * (0.85 + rng() * 0.3);
    const start = top.clone().addScaledVector(new THREE.Vector3(0, -0.4, 0), rng());
    const pts = branchPoints(start, dir, len, rng, 0.08);
    wood.push(branchTube(pts, 5, 6, P.trunkR * 0.62, P.trunkR * 0.3, rng, 0.5));
    const end = pts[pts.length - 1];
    // Ciuffi anche a metà ramo.
    tips.push({ p: pts[2].clone().add(new THREE.Vector3(0, 0.4, 0)), r: P.tipR * 0.7, n: Math.round(P.tipN * 0.45) });
    for (let j = 0; j < P.subs; j++) {
      const b = a + (j - (P.subs - 1) / 2) * 0.9 + (rng() - 0.5) * 0.4;
      const st = 0.5 + rng() * 0.4;
      const sd = new THREE.Vector3(Math.cos(b) * 0.8, 0.7 + rng() * 0.4, Math.sin(b) * 0.8).normalize();
      const s0 = pts[2].clone().lerp(end, st);
      const sl = P.subLen * (0.8 + rng() * 0.4);
      const sp = branchPoints(s0, sd, sl, rng, 0.12);
      wood.push(branchTube(sp, 3, 5, P.trunkR * 0.3, P.trunkR * 0.1, rng, 0.5));
      tips.push({ p: sp[sp.length - 1], r: P.tipR, n: P.tipN });
    }
    tips.push({ p: end, r: P.tipR * 0.9, n: Math.round(P.tipN * 0.7) });
  }
  const center = tips.reduce((c, t) => c.add(t.p), new THREE.Vector3()).divideScalar(tips.length);
  const crownR = tips.reduce((m, t) => Math.max(m, t.p.distanceTo(center)), 0) + P.tipR;
  const out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const yTop = Math.max(...tips.map((t) => t.p.y)) + P.tipR, yBot = P.trunkH * 0.8;
  leafCards(tips, center, rng, out, { yTop, yBot, crownR });
  return { wood: mergeGeometries(wood), leaves: cardsGeometry(out), height: yTop, radius: crownR };
}

/** Cespuglio: qualche stelo e una macchia fitta di ciuffi di foglie. */
export function buildBush(seed) {
  const rng = mulberry32(seed);
  const wood = [];
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6);
    const pts = branchPoints(new THREE.Vector3(0, -0.1, 0), d, 0.7 + rng() * 0.4, rng, 0.05);
    wood.push(branchTube(pts, 3, 4, 0.05, 0.02, rng, 0.5));
    tips.push({ p: pts[pts.length - 1], r: 0.55, n: 11 });
  }
  tips.push({ p: new THREE.Vector3(0, 0.55, 0), r: 0.7, n: 14 });
  const center = new THREE.Vector3(0, 0.45, 0);
  const out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  leafCards(tips, center, rng, out, { yTop: 1.3, yBot: 0, crownR: 1.0, sizeMin: 0.42, sizeVar: 0.3 });
  return { wood: mergeGeometries(wood), leaves: cardsGeometry(out), height: 1.3, radius: 1 };
}

// ---------------------------------------------------------------------------
// Insiemi istanziati
// ---------------------------------------------------------------------------
/** Colore della chioma: verdi vivaci, e ogni tanto un albero autunnale. */
export function foliageTint(c, rng, autumn = 0.15) {
  const r = rng();
  if (r < autumn * 0.45) return c.setHSL(0.07 + rng() * 0.03, 0.85, 0.56 + rng() * 0.1); // arancio
  if (r < autumn * 0.75) return c.setHSL(0.015 + rng() * 0.02, 0.8, 0.52 + rng() * 0.08); // rosso
  if (r < autumn) return c.setHSL(0.12 + rng() * 0.03, 0.85, 0.58); // giallo
  return c.setHSL(0.23 + rng() * 0.08, 0.6 + rng() * 0.2, 0.5 + rng() * 0.14); // verdi
}

/**
 * Crea le mesh istanziate per una lista di piante.
 * models: [{ wood, leaves }]; items: [{ x, y, z, rot, s, sy?, tint: Color, model }]
 */
export function instanceVegetation(models, items, { woodColor = 0xd6b08c, shadows = false, fogFix } = {}) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: bark(), color: woodColor, roughness: 0.92 });
  if (fogFix) { woodMat.onBeforeCompile = fogFix; woodMat.customProgramCacheKey = () => 'wood-fog'; }
  const leafMat = leafMaterial(fogFix);
  const meshes = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  models.forEach((model, mi) => {
    const list = items.filter((it) => it.model === mi);
    if (!list.length) return;
    const wm = new THREE.InstancedMesh(model.wood, woodMat, list.length);
    const lm = new THREE.InstancedMesh(model.leaves, leafMat, list.length);
    list.forEach((it, k) => {
      m.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.rot), sc.set(it.s, it.s * (it.sy ?? 1), it.s));
      wm.setMatrixAt(k, m);
      lm.setMatrixAt(k, m);
      lm.setColorAt(k, it.tint);
    });
    wm.castShadow = lm.castShadow = shadows;
    wm.receiveShadow = lm.receiveShadow = true;
    wm.computeBoundingSphere();
    lm.computeBoundingSphere();
    group.add(wm, lm);
    meshes.push(wm, lm);
  });
  return { group, meshes };
}

/** Fiori di campo: due carte incrociate con margherite, papaveri e fiordalisi. */
export function createFlowers(points, seed = 3) {
  const rng = mulberry32(seed);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  const kinds = [['#ffffff', '#ffd23a'], ['#ff4a3a', '#2a1a10'], ['#7aa0ff', '#2a2a7a'], ['#ffd84a', '#c07a10']];
  kinds.forEach(([petal, heart], k) => {
    const ox = k * 128;
    for (let f = 0; f < 7; f++) {
      const x = ox + 14 + rng() * 100, y = 30 + rng() * 60;
      g.strokeStyle = '#4f9a32'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 10, 128); g.stroke();
      g.fillStyle = petal;
      for (let pI = 0; pI < 6; pI++) {
        const a = (pI / 6) * Math.PI * 2;
        g.beginPath(); g.ellipse(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 6, 3.5, a, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = heart;
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geos = [];
  for (let k = 0; k < 4; k++) {
    const parts = [0, Math.PI / 2].map((r) => {
      const pl = new THREE.PlaneGeometry(0.9, 0.45);
      pl.translate(0, 0.22, 0);
      pl.rotateY(r);
      const uv = pl.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4);
      return pl;
    });
    geos.push(mergeGeometries(parts));
  }
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  const group = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  geos.forEach((geo, k) => {
    const list = points.filter((_, i) => i % 4 === k);
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((pt, i) => {
      const s = 0.8 + rng() * 0.6;
      im.setMatrixAt(i, m.compose(p.set(pt[0], pt[1], pt[2]), q.setFromAxisAngle(up, rng() * Math.PI), sc.set(s, s, s)));
    });
    im.count = list.length;
    im.computeBoundingSphere();
    group.add(im);
  });
  return group;
}

/** Sassi tondeggianti con un po' di muschio in cima. */
export function createStones(points, seed = 8) {
  const rng = mulberry32(seed);
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  const col = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const k = 1 + Math.sin(v.x * 3.1 + v.z * 2.3) * 0.12 + Math.sin(v.y * 4.7 + v.x * 1.3) * 0.08;
    v.multiplyScalar(k);
    v.y = v.y * 0.62;
    pos.setXYZ(i, v.x, v.y, v.z);
    const moss = Math.max(0, v.y - 0.25) * 2.2;
    const c = new THREE.Color(0xa8a29a).lerp(new THREE.Color(0x6fae45), Math.min(1, moss));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), Math.max(1, points.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  points.forEach((pt, i) => {
    const s = pt[3] ?? 0.5 + rng() * 0.6;
    im.setMatrixAt(i, m.compose(p.set(pt[0], pt[1] + s * 0.15, pt[2]), q.setFromEuler(e.set(rng() * 0.3, rng() * 6.28, rng() * 0.3)), sc.set(s * (0.9 + rng() * 0.4), s, s * (0.8 + rng() * 0.4))));
  });
  im.count = points.length;
  im.castShadow = true;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  return im;
}
