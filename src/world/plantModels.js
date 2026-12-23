/**
 * plantModels – geometrie procedurali della pianta di cotone "da raccolta".
 *
 * Come nei campi veri a fine stagione la pianta è defogliata: restano il fusto
 * legnoso rosso-bruno (curvo e affusolato), i rami che salgono a spirale e, in
 * punta a ogni ramo, la capsula aperta (brattee scure a stella) con il
 * batuffolo bianco diviso in 4 "spicchi" morbidi.
 *
 * Tre livelli di dettaglio (LOD):
 *  - 'high': tubi lisci affusolati, brattee a petalo curvo, batuffoli a spicchi lisci;
 *  - 'mid':  stesse proporzioni con pochi poligoni (per le piante a media distanza);
 *  - far:    una sola geometria per pianta (fusto + 5 batuffoli) per i campi lontani.
 *
 * Tutte le geometrie usano i colori per vertice: un solo materiale per tipo.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../logic/random.js';

export const BOLLS_PER_PLANT = 5;

const STEM_BASE = new THREE.Color(0x5a3521);
const STEM_TIP = new THREE.Color(0xa06a42);
const BRACT_IN = new THREE.Color(0x2e1a0f);
const BRACT_OUT = new THREE.Color(0x7a5134);
const COTTON_TOP = new THREE.Color(0xfdfcf8);
const COTTON_BOTTOM = new THREE.Color(0xcfc6b6);

/** Tiene solo position/normal/color (indicizzate) per poter unire le geometrie. */
function clean(geo) {
  for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(name)) geo.deleteAttribute(name);
  if (!geo.index) {
    const n = geo.attributes.position.count;
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(idx);
  }
  return geo;
}

/**
 * Tubo affusolato e liscio lungo una curva (normali morbide, niente spigoli).
 * Il colore sfuma da `c0` (base) a `c1` (punta).
 */
function taperedTube(points, segments, radial, r0, r1, c0, c1, capTip = true) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segments, false);
  const pos = [], nor = [], col = [], idx = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, p);
    const r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    c.copy(c0).lerp(c1, t);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      n.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)).normalize();
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial);
      const d = (i + 1) * radial + j, e = (i + 1) * radial + ((j + 1) % radial);
      idx.push(a, d, b, b, d, e);
    }
  }
  if (capTip) {
    // Punta chiusa (un vertice): niente buchi visibili guardando dall'alto.
    curve.getPointAt(1, p);
    const tip = pos.length / 3;
    const tan = curve.getTangentAt(1);
    pos.push(p.x + tan.x * r1, p.y + tan.y * r1, p.z + tan.z * r1);
    nor.push(tan.x, tan.y, tan.z);
    col.push(c1.r, c1.g, c1.b);
    const last = segments * radial;
    for (let j = 0; j < radial; j++) idx.push(last + j, tip, last + ((j + 1) % radial));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return { geo, curve };
}

/**
 * Brattea a petalo: una lingua appuntita e incurvata verso l'esterno/basso,
 * scura all'interno e più chiara sul bordo. Costruita lungo +X, base nell'origine.
 */
function bractPetal(len, width, curl, along, across) {
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    const w = width * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) * (1 - t * 0.35);
    const x = t * len;
    const y = -curl * t * t * len + 0.25 * len * t * (1 - t); // sale un po' e poi ricade
    for (let j = 0; j <= across; j++) {
      const s = j / across - 0.5;
      // Leggera conca (la brattea è un guscio, non un foglio piatto).
      const cup = (s * s - 0.25) * w * 0.6;
      pos.push(x, y - cup, s * w * 2);
      c.copy(BRACT_IN).lerp(BRACT_OUT, Math.min(1, t * 0.9 + Math.abs(s) * 0.8));
      col.push(c.r, c.g, c.b);
    }
  }
  const row = across + 1;
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j, b = a + 1, d = a + row, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Capsula aperta: 5 brattee a stella attorno a `slot`, orientata secondo `dir`. */
function burr(slot, dir, rng, detail) {
  // `rng` qui è il generatore "decorativo": non influenza le posizioni dei batuffoli.
  const parts = [];
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const n = detail === 'high' ? 5 : 3;
  for (let k = 0; k < n; k++) {
    const g = detail === 'high'
      ? bractPetal(0.07 + rng() * 0.012, 0.022, 0.55 + rng() * 0.25, 3, 1)
      : bractPetal(0.07, 0.024, 0.6, 1, 1);
    g.rotateZ(-0.25 - rng() * 0.15); // leggermente aperta verso l'alto
    g.rotateY((k / n) * Math.PI * 2 + rng() * 0.25);
    g.translate(0, -0.012, 0);
    g.applyQuaternion(q);
    g.translate(slot.x, slot.y, slot.z);
    parts.push(clean(g));
  }
  // Piccolo ricettacolo sotto la capsula.
  const cup = new THREE.SphereGeometry(0.016, detail === 'high' ? 6 : 3, 2, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  paint(cup, BRACT_IN);
  cup.applyQuaternion(q);
  cup.translate(slot.x, slot.y - 0.004, slot.z);
  parts.push(clean(cup));
  return parts;
}

function paint(geo, color) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/**
 * Scheletro della pianta (fusto, rami, capsule). Restituisce { geometry, slots, dirs, center }:
 * `slots` sono i centri dei batuffoli (coordinate locali), `dirs` l'orientamento della capsula.
 * Stesso `seed` → stessa forma per tutti i livelli di dettaglio (niente "salti" al cambio LOD).
 */
export function buildPlantSkeleton(seed = 1, detail = 'high') {
  const rng = mulberry32(seed);              // struttura: identica per tutti i LOD
  const deco = mulberry32((seed * 7 + 1) >>> 0); // decorazioni: brattee, rametti
  const hi = detail === 'high';
  const parts = [];
  const H = 0.95 + rng() * 0.15;
  // Fusto principale: sinuoso, più spesso alla base.
  const lean = new THREE.Vector3((rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08);
  const stemPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lean.x * 0.3 + (rng() - 0.5) * 0.02, H * 0.33, lean.z * 0.3 + (rng() - 0.5) * 0.02),
    new THREE.Vector3(lean.x * 0.7 + (rng() - 0.5) * 0.03, H * 0.66, lean.z * 0.7 + (rng() - 0.5) * 0.03),
    new THREE.Vector3(lean.x, H, lean.z),
  ];
  const stem = taperedTube(stemPts, hi ? 8 : 3, hi ? 6 : 3, 0.034, 0.009, STEM_BASE, STEM_TIP);
  parts.push(stem.geo);

  // Rami fruttiferi a spirale (angolo aureo): 4 laterali + 1 in cima = 5 capsule.
  const slots = [];
  const dirs = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const startAng = rng() * Math.PI * 2;
  const lateral = BOLLS_PER_PLANT - 1;
  for (let k = 0; k < lateral; k++) {
    const t = 0.34 + (k / (lateral - 1)) * 0.42 + (rng() - 0.5) * 0.04;
    const base = stem.curve.getPointAt(t);
    const ang = startAng + k * golden * 1.0 + (rng() - 0.5) * 0.3;
    const out = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const len = 0.2 - t * 0.09 + rng() * 0.04;
    // Il ramo esce quasi orizzontale e poi si piega verso l'alto (forma ad arco).
    const p1 = base.clone().addScaledVector(out, len * 0.45).add(new THREE.Vector3(0, len * 0.12, 0));
    const tip = base.clone().addScaledVector(out, len).add(new THREE.Vector3(0, len * 0.55 + 0.02, 0));
    const pts = [base, p1, tip];
    const br = taperedTube(pts, hi ? 4 : 2, hi ? 4 : 3, 0.015 - t * 0.005, 0.006, STEM_BASE.clone().lerp(STEM_TIP, t), STEM_TIP, true);
    parts.push(br.geo);
    const dir = br.curve.getTangentAt(1).lerp(new THREE.Vector3(0, 1, 0), 0.55).normalize();
    // Rametto secco secondario (solo dettaglio alto).
    if (hi && deco() < 0.55) {
      const m = br.curve.getPointAt(0.5);
      const side = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0)).multiplyScalar(deco() < 0.5 ? 1 : -1);
      const tw = m.clone().addScaledVector(side, 0.05 + deco() * 0.03).add(new THREE.Vector3(0, 0.05 + deco() * 0.03, 0));
      parts.push(taperedTube([m, m.clone().lerp(tw, 0.5).add(new THREE.Vector3(0, 0.01, 0)), tw], 3, 3, 0.005, 0.0025, STEM_TIP, STEM_TIP).geo);
    }
    slots.push(tip.clone().addScaledVector(dir, 0.028));
    dirs.push(dir);
    parts.push(...burr(tip, dir, deco, detail));
  }
  // Capsula terminale in cima al fusto.
  const top = stem.curve.getPointAt(1);
  const topDir = stem.curve.getTangentAt(1).lerp(new THREE.Vector3(0, 1, 0), 0.6).normalize();
  slots.push(top.clone().addScaledVector(topDir, 0.03));
  dirs.push(topDir);
  parts.push(...burr(top, topDir, deco, detail));

  // Monconi dei rami bassi già secchi (dettaglio alto): danno realismo al fusto.
  if (hi) {
    for (let k = 0; k < 2; k++) {
      const t = 0.12 + k * 0.1 + deco() * 0.05;
      const b = stem.curve.getPointAt(t);
      const a = deco() * Math.PI * 2;
      const e = b.clone().add(new THREE.Vector3(Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06));
      parts.push(taperedTube([b, b.clone().lerp(e, 0.5), e], 2, 3, 0.008, 0.0035, STEM_BASE, STEM_TIP).geo);
    }
  }

  const geometry = mergeGeometries(parts.map(clean));
  geometry.computeBoundingSphere();
  const center = slots.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / slots.length);
  return { geometry, slots, dirs, center };
}

/**
 * Batuffolo di cotone: 4 spicchi (lobi) lisci e soffici che escono dalla capsula
 * come nel cotone vero. Asse del batuffolo = +Y. Origine nel centro.
 * 'high': spicchi lisci con sfumatura dal bianco puro al grigio caldo nelle pieghe;
 * 'mid':  stesso volume con pochi poligoni.
 */
export function buildBoll(detail = 'high', seed = 7) {
  const rng = mulberry32(seed);
  const hi = detail === 'high';
  const parts = [];
  const locks = 4;
  if (!hi) return buildBollMid(rng);
  for (let k = 0; k < locks; k++) {
    const a = (k / locks) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const g = new THREE.SphereGeometry(1, 8, 6);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    const ph = rng() * 6.28;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Spicchio allungato verso l'esterno, gonfio in alto, stretto alla base.
      const up = v.y * 0.5 + 0.5;
      v.x *= 0.034 * (0.85 + up * 0.25);
      v.z *= 0.03;
      v.y *= 0.038;
      // Superficie soffice: ondulazione morbida a bassa frequenza (niente spigoli).
      // Superficie soffice e irregolare: bitorzoli di fibre (due frequenze).
      if (hi) v.multiplyScalar(1 + Math.sin(v.x * 140 + k + ph) * Math.cos(v.y * 120) * 0.07 + Math.sin(v.z * 260 + v.y * 210 + ph) * 0.035);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.rotateZ(-0.35); // si apre verso l'esterno
    g.translate(0.026, 0.004, 0);
    g.rotateY(a);
    g.computeVertexNormals();
    // Colore: bianco in alto, più grigio-caldo verso il centro e la base (finto AO).
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ao = Math.min(1, Math.max(0, (y + 0.03) / 0.07)) * 0.75 + Math.min(1, Math.hypot(x, z) / 0.05) * 0.25;
      c.copy(COTTON_BOTTOM).lerp(COTTON_TOP, Math.pow(ao, 0.7));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(clean(g));
  }
  const geometry = mergeGeometries(parts);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Batuffolo a media distanza: un solo volume liscio deformato in 4 lobi (~56 triangoli). */
function buildBollMid() {
  const g = new THREE.SphereGeometry(0.058, 8, 5);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ang = Math.atan2(v.z, v.x);
    const lobe = 1 + 0.16 * Math.cos(ang * 4);
    v.x *= lobe; v.z *= lobe; v.y *= 0.72;
    pos.setXYZ(i, v.x, v.y + 0.008, v.z);
    c.copy(COTTON_BOTTOM).lerp(COTTON_TOP, Math.min(1, Math.max(0, (v.y + 0.04) / 0.07)) ** 0.7);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return clean(g);
}

/**
 * Pianta lontana in un'unica geometria economica (~26 triangoli):
 * fusto a 3 facce + 5 batuffoli ottaedrici alle posizioni dello scheletro `skel`.
 */
export function buildFarPlant(skel) {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.014, 0.034, skel.center.y * 1.25, 3, 1, true);
  stem.translate(0, skel.center.y * 0.62, 0);
  parts.push(clean(paint(stem.toNonIndexed(), STEM_BASE.clone().lerp(STEM_TIP, 0.4))));
  for (const s of skel.slots) {
    const b = new THREE.TetrahedronGeometry(0.085, 0);
    b.rotateX(Math.PI); // punta in basso, faccia piatta in alto: da lontano sembra un batuffolo
    b.scale(1, 0.7, 1);
    b.translate(s.x, s.y, s.z);
    b.computeVertexNormals();
    parts.push(clean(paint(b, new THREE.Color(0xf2efe7))));
  }
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
