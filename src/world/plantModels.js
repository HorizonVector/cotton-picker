/**
 * plantModels – geometrie procedurali della pianta di cotone "da raccolta":
 * come nei campi veri a fine stagione, la pianta è defogliata: restano il fusto
 * legnoso rosso-bruno, i rametti e le capsule aperte (brattee scure a stella)
 * con i batuffoli bianchi che escono a lobi.
 *
 * Tutte le geometrie usano i colori per vertice: un solo materiale per tutto.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../logic/random.js';

function colorize(geo, hex, jitter = 0, rng = Math.random) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 1 + (rng() - 0.5) * jitter;
    arr[i * 3] = c.r * k; arr[i * 3 + 1] = c.g * k; arr[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Normalizza gli attributi (solo position/normal/color) per poter unire le geometrie. */
function clean(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
  return g;
}

/** Cilindro orientato da `a` a `b`. */
function segment(a, b, r0, r1, radial, color) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, false);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(a.x, a.y, a.z);
  return clean(colorize(g, color, 0.1));
}

/**
 * Scheletro della pianta (fusto + rami). Restituisce { geometry, slots }:
 * `slots` sono le punte dei rami dove stanno le capsule (coordinate locali).
 */
export function buildPlantSkeleton(seed = 1, slotsWanted = 7) {
  const rng = mulberry32(seed);
  const parts = [];
  const H = 1.05;
  const stemColor = 0x6e4127;
  // Fusto leggermente sinuoso in 3 segmenti.
  const p0 = new THREE.Vector3(0, 0, 0);
  const p1 = new THREE.Vector3((rng() - 0.5) * 0.05, H * 0.45, (rng() - 0.5) * 0.05);
  const p2 = new THREE.Vector3((rng() - 0.5) * 0.06, H * 0.8, (rng() - 0.5) * 0.06);
  const p3 = new THREE.Vector3((rng() - 0.5) * 0.05, H, (rng() - 0.5) * 0.05);
  parts.push(segment(p0, p1, 0.022, 0.016, 5, 0x5a3420), segment(p1, p2, 0.016, 0.011, 4, stemColor), segment(p2, p3, 0.011, 0.006, 4, stemColor));

  const slots = [p3.clone().add(new THREE.Vector3(0, 0.04, 0))];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < slotsWanted - 1; k++) {
    const t = 0.32 + (k / (slotsWanted - 1)) * 0.55;
    const base = new THREE.Vector3().lerpVectors(p0, p3, t);
    base.y = H * t;
    const ang = k * golden + rng() * 0.4;
    const len = 0.2 - t * 0.08 + rng() * 0.05;
    const tilt = 0.55 + rng() * 0.3; // radianti dalla verticale
    const tip = base.clone().add(new THREE.Vector3(Math.cos(ang) * Math.sin(tilt) * len, Math.cos(tilt) * len, Math.sin(ang) * Math.sin(tilt) * len));
    parts.push(segment(base, tip, 0.008, 0.004, 4, stemColor));
    // Rametto secondario secco (senza capsula) per un aspetto più naturale.
    if (rng() < 0.5) {
      const mid = base.clone().lerp(tip, 0.5);
      const twig = mid.clone().add(new THREE.Vector3((rng() - 0.5) * 0.12, 0.06 + rng() * 0.05, (rng() - 0.5) * 0.12));
      parts.push(segment(mid, twig, 0.005, 0.003, 3, 0x7a4b2c));
    }
    slots.push(tip.add(new THREE.Vector3(0, 0.03, 0)));
  }
  // Capsule (brattee scure a stella) su ogni punta: restano sulla pianta anche
  // dopo aver tolto il cotone, come nei campi veri.
  for (const slot of slots) {
    for (let k = 0; k < 5; k++) {
      const sep = new THREE.ConeGeometry(0.018, 0.062, 3, 1, true);
      sep.translate(0, 0.031, 0);
      sep.rotateZ(1.75 + rng() * 0.3);
      sep.rotateY((k / 5) * Math.PI * 2 + rng() * 0.3);
      sep.translate(slot.x, slot.y - 0.03, slot.z);
      parts.push(clean(colorize(sep, 0x4a2f1c, 0.25, rng)));
    }
  }
  // Qualche foglia secca accartocciata (marrone, non verde).
  for (let k = 0; k < 3; k++) {
    const leaf = new THREE.CircleGeometry(0.045 + rng() * 0.02, 5);
    leaf.scale(1, 0.6, 1);
    leaf.rotateX(-Math.PI / 2 + (rng() - 0.5));
    leaf.rotateY(rng() * Math.PI * 2);
    leaf.translate((rng() - 0.5) * 0.12, H * (0.25 + rng() * 0.4), (rng() - 0.5) * 0.12);
    parts.push(clean(colorize(leaf, 0x7d5a32, 0.25, rng)));
  }
  const geometry = mergeGeometries(parts);
  geometry.computeBoundingSphere();
  return { geometry, slots };
}

/**
 * Batuffolo di cotone (le brattee fanno parte dello scheletro). `detail`: 'high' (lobi soffici + brattee) o 'low' (un solo lobo).
 * Origine al centro del batuffolo.
 */
export function buildBoll(detail = 'high', seed = 7) {
  const rng = mulberry32(seed);
  if (detail === 'low') {
    const g = new THREE.IcosahedronGeometry(0.09, 0);
    g.scale(1, 0.85, 1);
    return clean(colorize(g, 0xf3f0e8, 0.06, rng));
  }
  const parts = [];
  // Lobi di cotone (4 attorno + 1 sopra) con superficie irregolare "soffice".
  const lobes = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rng() * 0.3;
    lobes.push([Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04, 0.05]);
  }
  lobes.push([0, 0.035, 0, 0.048]);
  for (const [x, y, z, r] of lobes) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = 1 + (Math.sin(v.x * 90 + seed) * Math.cos(v.z * 80) * 0.5 + (rng() - 0.5) * 0.5) * 0.18;
      v.multiplyScalar(n);
      pos.setXYZ(i, v.x, v.y * 0.9, v.z);
    }
    g.computeVertexNormals();
    g.translate(x, y, z);
    parts.push(clean(colorize(g, 0xf3f0e8, 0.1, rng)));
  }
  const geometry = mergeGeometries(parts);
  geometry.computeVertexNormals();
  return geometry;
}
