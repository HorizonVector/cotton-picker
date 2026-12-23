/**
 * Territory – forma del territorio coltivato e rilievo del terreno (logica pura).
 *
 * v0.6: le aree non sono più anelli quadrati. Il territorio è un'unica macchia
 * dal contorno irregolare, divisa in ZONE confinanti (come una mappa a
 * regioni): ogni zona tocca la piazza centrale su un lato e ha UN SOLO
 * cancello, sul lato della piazza.
 *
 *   Area 1 (sud)   – piccola "tasca" davanti all'ingresso sud della piazza
 *   Area 2 (est)   – lobo medio a est
 *   Area 3 (nord)  – grande zona a nord
 *   Area 4 (ovest) – la più grande: da nord-ovest gira attorno a ovest e sud,
 *                    fin dietro all'Area 1
 *
 * I confini sono linee curve: l'angolo polare viene "deformato" da un rumore
 * liscio, e il bordo esterno ha un raggio diverso per zona con gobbe e rientranze.
 * Le dimensioni sono tarate perché ogni zona contenga le sue piante con una
 * densità simile (vedi FieldState).
 *
 * Rilievo: la piazza è piana; appena fuori il terreno comincia a salire in
 * colline morbide che salgono e scendono (qualche metro, mai troppo ripide).
 *
 * Per le richieste veloci (movimento, HUD, mappa) c'è una griglia precalcolata
 * a celle di 0,5 m con la zona di ogni cella e la distanza dal confine più vicino.
 */
import { HUB_HALF } from '../config/balance.js';
import { makeNoise } from './noise.js';

export const HUB = -1;
export const OUTSIDE = -2;
/** Mezzo lato del quadrato che contiene tutto il territorio (e il terreno di gioco). */
export const TERRITORY_HALF = 240;
export const GATE_HALF = 2.6;

/** Un cancello per area, al centro del lato della piazza rivolto verso l'area. */
export const GATES = [
  { area: 0, x: 0, z: HUB_HALF, ry: Math.PI, nx: 0, nz: 1 },
  { area: 1, x: HUB_HALF, z: 0, ry: -Math.PI / 2, nx: 1, nz: 0 },
  { area: 2, x: 0, z: -HUB_HALF, ry: 0, nx: 0, nz: -1 },
  { area: 3, x: -HUB_HALF, z: 0, ry: Math.PI / 2, nx: -1, nz: 0 },
];

/** Parametri della forma (angoli in radianti: 0 = est, +π/2 = sud, −π/2 = nord). */
export const SHAPE = {
  b23: -0.75,       // confine Area 2 / Area 3 (nord-est)
  b34: -2.42,       // confine Area 3 / Area 4 (nord-ovest)
  b24: 0.98,         // confine Area 2 / Area 4 dietro la tasca (sud-est)
  pocketZ: 39,      // centro della macchia dell'Area 1 (a sud della piazza)
  pocketR: 25.3,      // raggio medio della macchia
  R: [0, 127, 211, 207], // raggio medio del bordo esterno per zona
};

const nWarp = makeNoise(301);
const nRad = makeNoise(302);
const nPocket = makeNoise(303);
const nHill = makeNoise(304);
const nHill2 = makeNoise(305);
const nHill3 = makeNoise(306);

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const TAU = Math.PI * 2;
/** Differenza angolare a − b in (−π, π]. */
const angDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
};

/** Angolo deformato dal rumore: rende curvi e irregolari i confini tra le zone. */
function warpedAngle(x, z, r) {
  const t = Math.atan2(z, x);
  return t + (nWarp(x * 0.22 + 40, z * 0.22) - 0.5) * 0.62 * smooth(20, 60, r);
}

function sectorOf(tw) {
  const S = SHAPE;
  if (angDiff(tw, S.b23) >= 0 && angDiff(tw, S.b24) < 0) return 1;
  if (angDiff(tw, S.b34) >= 0 && angDiff(tw, S.b23) < 0) return 2;
  return 3;
}

/** Raggio del bordo esterno nella direzione (deformata) tw. */
function outerRadius(tw) {
  const S = SHAPE;
  let base = S.R[sectorOf(tw)];
  const blend = 0.32;
  for (const [b, lo, hi] of [[S.b23, 2, 1], [S.b34, 3, 2], [S.b24, 1, 3]]) {
    const d = angDiff(tw, b);
    if (Math.abs(d) < blend) base = S.R[lo] + (S.R[hi] - S.R[lo]) * smooth(-blend, blend, d);
  }
  const bumps = nRad(Math.cos(tw) * 46 + 100, Math.sin(tw) * 46) - 0.5;
  return base * (1 + bumps * 0.2);
}

/** Zona del punto (x, z): HUB (−1), 0..3 (indice dell'area) oppure OUTSIDE (−2). Calcolo esatto. */
export function zoneAt(x, z) {
  if (Math.abs(x) <= HUB_HALF && Math.abs(z) <= HUB_HALF) return HUB;
  const r = Math.hypot(x, z);
  const tw = warpedAngle(x, z, r);
  // Area 1: una macchia tondeggiante appoggiata al lato sud della piazza.
  if (z > HUB_HALF) {
    const dx = x, dz = z - SHAPE.pocketZ;
    const a = Math.atan2(dz, dx);
    // Verso la piazza il bordo resta pieno, così l'area la tocca su un tratto largo.
    const amp = 0.42 * smooth(0.5, 1.4, Math.abs(angDiff(a, -Math.PI / 2)));
    const rb = SHAPE.pocketR * (1 + (nPocket(Math.cos(a) * 18 + 30, Math.sin(a) * 18) - 0.5) * amp);
    if (Math.hypot(dx, dz) < rb) return 0;
  }
  if (r > outerRadius(tw)) return OUTSIDE;
  return sectorOf(tw);
}

/**
 * Altezza del terreno dentro (e appena attorno) al territorio.
 * Piazza piana a quota 0; fuori colline morbide di qualche metro che salgono e scendono.
 */
export function fieldHeight(x, z) {
  const dHub = Math.max(Math.abs(x), Math.abs(z)) - HUB_HALF;
  if (dHub <= 1.5) return 0;
  const w = smooth(1.5, 24, dHub);
  const big = (nHill(x * 0.17, z * 0.17) - 0.5) * 15;      // dorsali e conche (~80 m)
  const mid = (nHill2(x * 0.42 + 9, z * 0.42) - 0.5) * 5;   // ondulazioni (~30 m)
  const small = (nHill3(x * 1.1, z * 1.1 + 5) - 0.5) * 0.7; // gobbette
  const rise = 2.6 * smooth(4, 55, dHub);                   // la prima area comincia a salire
  return w * (big + mid + small + rise);
}

// --------------------------------------------------------------------------
// Griglia precalcolata
// --------------------------------------------------------------------------
let cached = null;

/**
 * Griglia del territorio (calcolata una volta sola):
 *  ids[k]  zona della cella; dist[k] distanza (m) dalla cella di zona diversa più vicina.
 */
export function territory() {
  if (cached) return cached;
  const cell = 0.5;
  const half = TERRITORY_HALF;
  const n = Math.round((half * 2) / cell);
  const ids = new Int8Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = -half + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) ids[j * n + i] = zoneAt(-half + (i + 0.5) * cell, z);
  }
  removeIslands(ids, n);
  // Distanza dal confine: trasformata "chamfer" a due passate.
  const INF = 1e9;
  const dist = new Float32Array(n * n);
  const d1 = cell, d2 = cell * Math.SQRT2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, id = ids[k];
      const edge = (i > 0 && ids[k - 1] !== id) || (i < n - 1 && ids[k + 1] !== id) ||
        (j > 0 && ids[k - n] !== id) || (j < n - 1 && ids[k + n] !== id);
      dist[k] = edge ? cell * 0.5 : INF;
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      let d = dist[k];
      if (i > 0) d = Math.min(d, dist[k - 1] + d1);
      if (j > 0) {
        d = Math.min(d, dist[k - n] + d1);
        if (i > 0) d = Math.min(d, dist[k - n - 1] + d2);
        if (i < n - 1) d = Math.min(d, dist[k - n + 1] + d2);
      }
      dist[k] = d;
    }
  }
  for (let j = n - 1; j >= 0; j--) {
    for (let i = n - 1; i >= 0; i--) {
      const k = j * n + i;
      let d = dist[k];
      if (i < n - 1) d = Math.min(d, dist[k + 1] + d1);
      if (j < n - 1) {
        d = Math.min(d, dist[k + n] + d1);
        if (i < n - 1) d = Math.min(d, dist[k + n + 1] + d2);
        if (i > 0) d = Math.min(d, dist[k + n - 1] + d2);
      }
      dist[k] = d;
    }
  }
  // Baricentro di ogni zona (per i nomi sulla mappa) e area in m².
  const sum = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, n: 0, deep: 0, dx: 0, dz: 0 }));
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, id = ids[k];
      if (id < 0) continue;
      const s = sum[id], x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell;
      s.x += x; s.z += z; s.n++;
      // Il punto più "interno" serve per mettere l'etichetta dentro la zona.
      if (dist[k] > s.deep) { s.deep = dist[k]; s.dx = x; s.dz = z; }
    }
  }
  const zones = sum.map((s) => ({ cx: s.x / s.n, cz: s.z / s.n, area: s.n * cell * cell, labelX: s.dx, labelZ: s.dz }));
  cached = { cell, half, n, ids, dist, zones };
  return cached;
}

/** Le "isole" (pezzetti di una zona dentro un'altra) passano alla zona che le circonda. */
function removeIslands(ids, n) {
  const label = new Int32Array(n * n).fill(-1);
  const queue = new Int32Array(n * n);
  const comps = [];
  for (let s = 0; s < n * n; s++) {
    if (label[s] !== -1) continue;
    const id = ids[s], c = comps.length;
    let head = 0, tail = 0;
    queue[tail++] = s;
    label[s] = c;
    const border = new Map();
    while (head < tail) {
      const k = queue[head++];
      const i = k % n, j = (k - i) / n;
      for (const q of [i > 0 ? k - 1 : -1, i < n - 1 ? k + 1 : -1, j > 0 ? k - n : -1, j < n - 1 ? k + n : -1]) {
        if (q < 0) continue;
        if (ids[q] === id) {
          if (label[q] === -1) { label[q] = c; queue[tail++] = q; }
        } else border.set(ids[q], (border.get(ids[q]) || 0) + 1);
      }
    }
    comps.push({ id, size: tail, border, start: s });
  }
  // La componente più grande di ogni zona resta; le altre (piccole) vengono riassegnate.
  const biggest = new Map();
  comps.forEach((c, k) => { if (!biggest.has(c.id) || comps[biggest.get(c.id)].size < c.size) biggest.set(c.id, k); });
  const remap = comps.map((c, k) => {
    if (biggest.get(c.id) === k || c.id === OUTSIDE && c.size > 4000) return c.id;
    let best = c.id, bn = -1;
    for (const [id, cnt] of c.border) if (cnt > bn) { bn = cnt; best = id; }
    return best;
  });
  for (let k = 0; k < n * n; k++) ids[k] = remap[label[k]];
}

/** Zona dalla griglia (veloce). */
export function zoneIdAt(x, z) {
  const t = territory();
  const i = Math.floor((x + t.half) / t.cell), j = Math.floor((z + t.half) / t.cell);
  if (i < 0 || j < 0 || i >= t.n || j >= t.n) return OUTSIDE;
  return t.ids[j * t.n + i];
}

/** Distanza (m) dal confine più vicino, dalla griglia. */
export function edgeDistAt(x, z) {
  const t = territory();
  const i = Math.floor((x + t.half) / t.cell), j = Math.floor((z + t.half) / t.cell);
  if (i < 0 || j < 0 || i >= t.n || j >= t.n) return 0;
  return t.dist[j * t.n + i];
}

/** Il punto è nel varco del cancello dell'area `area`? (margine laterale `pad`) */
export function inGateGap(area, x, z, pad = 0.35) {
  const g = GATES[area];
  const across = (x - g.x) * g.nx + (z - g.z) * g.nz;       // perpendicolare al lato della piazza
  const along = Math.abs((x - g.x) * g.nz - (z - g.z) * g.nx); // lungo il lato
  return along < GATE_HALF - pad && Math.abs(across) < 1.6;
}

/**
 * Il giocatore (raggio `radius`) può stare in (x, z) partendo dalla zona `from`?
 * Si resta nella propria zona; si passa tra piazza e area solo dal varco del
 * cancello, e solo se l'area è sbloccata (`isUnlocked(areaIndex)`).
 */
export function canStand(x, z, from, isUnlocked, radius = 0.45) {
  const pts = [[x, z], [x + radius, z], [x - radius, z], [x, z + radius], [x, z - radius]];
  for (const [px, pz] of pts) {
    const id = zoneIdAt(px, pz);
    if (id === from) continue;
    if (id === OUTSIDE) return false;
    const area = from === HUB ? id : id === HUB ? from : -1;
    if (area >= 0 && isUnlocked(area) && inGateGap(area, px, pz)) continue;
    return false;
  }
  return true;
}

/**
 * Confini tra le zone come polilinee in metri: [{ a, b, pts: [[x, z], ...] }]
 * con a < b (es. HUB|area, area|area, OUTSIDE|area). Le scalette della griglia
 * sono ammorbidite, tranne sui lati dritti della piazza.
 */
export function boundaryLines() {
  const t = territory();
  const { n, ids, cell, half } = t;
  const N1 = n + 1;
  const groups = new Map(); // "a|b" → Map(corner → [corner...])
  const addEdge = (a, b, c0, c1) => {
    if (a < 0 && b < 0) return;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const key = `${lo}|${hi}`;
    let adj = groups.get(key);
    if (!adj) groups.set(key, (adj = new Map()));
    if (!adj.has(c0)) adj.set(c0, []);
    if (!adj.has(c1)) adj.set(c1, []);
    adj.get(c0).push(c1);
    adj.get(c1).push(c0);
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const id = ids[j * n + i];
      if (i < n - 1 && ids[j * n + i + 1] !== id) addEdge(id, ids[j * n + i + 1], j * N1 + i + 1, (j + 1) * N1 + i + 1);
      if (j < n - 1 && ids[(j + 1) * n + i] !== id) addEdge(id, ids[(j + 1) * n + i], (j + 1) * N1 + i, (j + 1) * N1 + i + 1);
    }
  }
  const lines = [];
  for (const [key, adj] of groups) {
    const [a, b] = key.split('|').map(Number);
    const usedEdge = new Set();
    const ek = (p, q) => (p < q ? `${p},${q}` : `${q},${p}`);
    const walk = (start) => {
      const chain = [start];
      let prev = -1, cur = start;
      for (;;) {
        const next = adj.get(cur).find((c) => c !== prev && !usedEdge.has(ek(cur, c)));
        if (next === undefined) break;
        usedEdge.add(ek(cur, next));
        chain.push(next);
        prev = cur;
        cur = next;
        if (adj.get(cur).length !== 2) break; // incrocio o estremo
      }
      return chain;
    };
    // Prima le catene aperte (dagli estremi/incroci), poi gli anelli.
    for (const [c, nb] of adj) {
      if (nb.length === 2) continue;
      for (let k = 0; k < nb.length; k++) {
        if (usedEdge.has(ek(c, nb[k]))) continue;
        const chain = walk(c);
        if (chain.length > 1) lines.push({ a, b, chain });
      }
    }
    for (const [c, nb] of adj) {
      if (nb.every((q) => usedEdge.has(ek(c, q)))) continue;
      const chain = walk(c);
      if (chain.length > 1) lines.push({ a, b, chain });
    }
  }
  return lines.map(({ a, b, chain }) => {
    let pts = chain.map((c) => [-half + (c % N1) * cell, -half + Math.floor(c / N1) * cell]);
    if (a !== HUB) pts = smoothLine(pts, 4, 3);
    return { a, b, pts };
  });
}

function smoothLine(pts, radius, iterations) {
  let cur = pts;
  const closed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  for (let it = 0; it < iterations; it++) {
    const out = cur.map((p) => p.slice());
    const L = cur.length;
    for (let k = 0; k < L; k++) {
      if (!closed && (k === 0 || k === L - 1)) continue;
      let sx = 0, sz = 0, w = 0;
      for (let d = -radius; d <= radius; d++) {
        let q = k + d;
        if (closed) q = (q + L - 1) % (L - 1);
        else q = Math.max(0, Math.min(L - 1, q));
        sx += cur[q][0]; sz += cur[q][1]; w++;
      }
      out[k] = [sx / w, sz / w];
    }
    if (closed) out[L - 1] = out[0].slice();
    cur = out;
  }
  return cur;
}
