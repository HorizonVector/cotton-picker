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
export const TERRITORY_HALF = 285;
export const GATE_HALF = 2.6;

/**
 * Parametri della forma (angoli in radianti: 0 = est, +π/2 = sud, −π/2 = nord).
 * Settori attorno alla piazza, in ordine di angolo: ogni settore è un'area
 * (indice 0-based) con il raggio medio del suo bordo esterno.
 */
export const SHAPE = {
  pocketZ: 37,      // centro della macchia dell'Area 1 (a sud della piazza)
  pocketR: 26,    // raggio medio della macchia
  sectors: [
    // Grande settore est-sud: dentro l'Area 2 (attorno all'Area 1), fuori l'Area 5.
    { area: 4, from: -0.6, to: 2.3, R: 243, inner: { area: 1, R: 110 } },
    { area: 3, from: 2.3, to: 4.18, R: 260 },   // Area 4: ovest
    { area: 2, from: -2.1, to: -0.6, R: 213 },  // Area 3: nord
  ],
};

/**
 * Cancelli (v0.7): due si aprono sulla piazza (Area 1 a sud, Area 3 a nord);
 * alle altre aree si arriva passando dall'area precedente:
 * piazza → 1 → 2 · piazza → 3 → 4 → 5.
 */
const GATE_SPECS = [
  { area: 0, from: HUB, at: [0, HUB_HALF] },
  { area: 1, from: 0, along: 0.5 },
  { area: 2, from: HUB, at: [0, -HUB_HALF] },
  { area: 3, from: 2, along: 0.4 },
  { area: 4, from: 3, along: 0.4 },
];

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

function sectorIndex(tw) {
  const S = SHAPE.sectors;
  for (let i = 0; i < S.length; i++) if (angDiff(tw, S[i].from) >= 0 && angDiff(tw, S[i].to) < 0) return i;
  return 0;
}

/** Raggio del bordo esterno nella direzione (deformata) tw, sfumato tra un settore e l'altro. */
function outerRadius(tw) {
  const S = SHAPE.sectors;
  const i = sectorIndex(tw);
  let base = S[i].R;
  const blend = 0.32;
  const dFrom = angDiff(tw, S[i].from), dTo = angDiff(tw, S[i].to);
  const prev = S[(i + S.length - 1) % S.length], next = S[(i + 1) % S.length];
  if (dFrom < blend) base = prev.R + (S[i].R - prev.R) * smooth(-blend, blend, dFrom);
  else if (dTo > -blend) base = S[i].R + (next.R - S[i].R) * smooth(-blend, blend, dTo);
  const bumps = nRad(Math.cos(tw) * 46 + 100, Math.sin(tw) * 46) - 0.5;
  return base * (1 + bumps * 0.2);
}

/** Zona del punto (x, z): HUB (−1), 0..4 (indice dell'area) oppure OUTSIDE (−2). Calcolo esatto. */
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
  const sec = SHAPE.sectors[sectorIndex(tw)];
  if (sec.inner) {
    const ri = sec.inner.R * (1 + (nPocket(x * 0.12 + 200, z * 0.12) - 0.5) * 0.35);
    if (r < ri) return sec.inner.area;
  }
  return sec.area;
}

/**
 * Altezza del terreno dentro (e appena attorno) al territorio.
 * Piazza piana a quota 0; fuori colline morbide di qualche metro che salgono e scendono.
 */
export function fieldHeight(x, z) {
  let h = baseHeight(x, z);
  // Attorno ai cancelli tra due aree il terreno si spiana: le ante girano libere.
  for (const g of gates()) {
    if (g.from === HUB) continue;
    const d = Math.hypot(x - g.x, z - g.z);
    if (d < 13) h = g.y + (h - g.y) * smooth(3.5, 13, d);
  }
  return h;
}

function baseHeight(x, z) {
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
// Corridoi d'erba che dividono il cotone in sezioni
// --------------------------------------------------------------------------
const LANE_CELL = 64;    // dimensione media delle sezioni di cotone
export const LANE_HALF = 2.6; // mezza larghezza dei corridoi d'erba (con alberi e cespugli)

function laneSeed(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const a = ((h >>> 0) % 1000) / 1000, b = (((h >>> 10) >>> 0) % 1000) / 1000;
  return [(ix + 0.15 + a * 0.7) * LANE_CELL, (iz + 0.15 + b * 0.7) * LANE_CELL];
}

/**
 * Distanza (m) dal corridoio più vicino: i corridoi sono i bordi di una
 * tassellatura irregolare (Voronoi), quindi le sezioni hanno forme diverse.
 */
export function laneDistance(x, z) {
  const ix = Math.floor(x / LANE_CELL), iz = Math.floor(z / LANE_CELL);
  let d1 = Infinity, d2 = Infinity, p1 = null, p2 = null, k1 = 0, k2 = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const p = laneSeed(ix + dx, iz + dz);
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
      const key = (ix + dx) * 7919 + (iz + dz) * 104729;
      if (d < d1) { d2 = d1; p2 = p1; k2 = k1; d1 = d; p1 = p; k1 = key; } else if (d < d2) { d2 = d; p2 = p; k2 = key; }
    }
  }
  // Non tutti i bordi diventano corridoi: le sezioni restano irregolari,
  // alcune si toccano, altre sono separate da filari.
  let e = Math.imul(Math.min(k1, k2) | 0, 0x27d4eb2d) ^ Math.imul(Math.max(k1, k2) | 0, 0x165667b1);
  e = Math.imul(e ^ (e >>> 15), 0x85ebca6b);
  if (((e >>> 0) % 100) >= 62) return Infinity;
  const sep = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  // Bordo ondulato: non una riga dritta.
  const wob = (nWarp(x * 0.5 + 9, z * 0.5 - 3) - 0.5) * 3.2;
  return (d2 - d1) / (2 * sep) + wob;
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
  // Corridoi d'erba dentro le aree (non vicino alla piazza).
  const lane = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = -half + (j + 0.5) * cell;
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (ids[k] < 0) continue;
      const x = -half + (i + 0.5) * cell;
      if (Math.max(Math.abs(x), Math.abs(z)) < HUB_HALF + 10) continue;
      if (laneDistance(x, z) < LANE_HALF) lane[k] = 1;
    }
  }
  // Baricentro di ogni zona (per i nomi sulla mappa) e area in m².
  const sum = [0, 1, 2, 3, 4].map(() => ({ x: 0, z: 0, n: 0, free: 0, deep: 0, dx: 0, dz: 0 }));
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i, id = ids[k];
      if (id < 0) continue;
      const s = sum[id], x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell;
      s.x += x; s.z += z; s.n++;
      if (!lane[k] && dist[k] >= 1.6) s.free++;
      // Il punto più "interno" serve per mettere l'etichetta dentro la zona.
      if (dist[k] > s.deep) { s.deep = dist[k]; s.dx = x; s.dz = z; }
    }
  }
  const zones = sum.map((s) => ({ cx: s.x / s.n, cz: s.z / s.n, area: s.n * cell * cell, plantArea: s.free * cell * cell, labelX: s.dx, labelZ: s.dz }));
  cached = { cell, half, n, ids, dist, lane, zones };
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

let gatesCache = null;

/**
 * Cancelli: [{ area, from, x, z, tx, tz, nx, nz, ry }] con (tx, tz) la direzione
 * della staccionata e (nx, nz) la normale che entra nell'area `area`.
 * Quelli tra due aree stanno lungo il loro confine, a una frazione `along` dal
 * lato della piazza.
 */
export function gates() {
  if (gatesCache) return gatesCache;
  const lines = boundaryLines();
  gatesCache = GATE_SPECS.map((g) => {
    let x, z, tx, tz;
    if (g.at) {
      [x, z] = g.at;
      tx = 1; tz = 0;
    } else {
      const lo = Math.min(g.from, g.area), hi = Math.max(g.from, g.area);
      const cand = lines.filter((l) => l.a === lo && l.b === hi);
      const line = cand.reduce((best, l) => (polyLength(l.pts) > polyLength(best.pts) ? l : best));
      let pts = line.pts;
      if (Math.hypot(...pts[0]) > Math.hypot(...pts[pts.length - 1])) pts = [...pts].reverse();
      const L = polyLength(pts);
      const p = pointAt(pts, L * g.along), p0 = pointAt(pts, L * g.along - 3), p1 = pointAt(pts, L * g.along + 3);
      [x, z] = p;
      const tl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      tx = (p1[0] - p0[0]) / tl; tz = (p1[1] - p0[1]) / tl;
    }
    let nx = -tz, nz = tx;
    if (zoneAt(x + nx * 3, z + nz * 3) !== g.area) { nx = -nx; nz = -nz; }
    return { area: g.area, from: g.from, x, z, y: baseHeight(x, z), tx, tz, nx, nz, ry: Math.atan2(-tz, tx) };
  });
  return gatesCache;
}

function polyLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

function pointAt(pts, d) {
  d = Math.max(0, d);
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= l || i === pts.length - 1) {
      const t = l > 0 ? Math.min(1, d / l) : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    }
    d -= l;
  }
  return pts[pts.length - 1];
}

/** Il punto è nel varco del cancello `g`? (margine laterale `pad`) */
export function inGateGap(g, x, z, pad = 0.35) {
  const along = Math.abs((x - g.x) * g.tx + (z - g.z) * g.tz);
  const across = (x - g.x) * g.nx + (z - g.z) * g.nz;
  return along < GATE_HALF - pad && Math.abs(across) < 1.6;
}

/** Cancello tra le zone a e b (in qualunque ordine), oppure null. */
export function gateBetween(a, b) {
  return gates().find((g) => (g.from === a && g.area === b) || (g.from === b && g.area === a)) || null;
}

/**
 * Il giocatore (raggio `radius`) può stare in (x, z) partendo dalla zona `from`?
 * Si resta nella propria zona; si passa in un'altra zona solo dal varco del
 * cancello che le collega, e solo se l'area oltre il cancello è sbloccata.
 */
export function canStand(x, z, from, isUnlocked, radius = 0.45) {
  const pts = [[x, z], [x + radius, z], [x - radius, z], [x, z + radius], [x, z - radius]];
  for (const [px, pz] of pts) {
    const id = zoneIdAt(px, pz);
    if (id === from) continue;
    if (id === OUTSIDE) return false;
    const g = gateBetween(from, id);
    if (g && isUnlocked(g.area) && inGateGap(g, px, pz)) continue;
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

let decorCache = null;

/**
 * Oggetti che dividono e abbelliscono i campi (deterministici):
 * alberi, cespugli, fiori e sassi lungo i corridoi d'erba tra le sezioni di
 * cotone, e fiori lungo le staccionate. [{ type, x, z, s, model, rnd }]
 */
export function decor() {
  if (decorCache) return decorCache;
  const t = territory();
  const G = gates();
  let seed = 9091;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let r = seed;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const items = [];
  const trees = [];
  const nearTree = (x, z, d) => trees.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < d * d);
  const step = 6; // celle (3 m)
  for (let j = 0; j < t.n; j += step) {
    for (let i = 0; i < t.n; i += step) {
      const ji = j + Math.floor(rng() * step), ii = i + Math.floor(rng() * step);
      if (ji >= t.n || ii >= t.n) continue;
      const k = ji * t.n + ii;
      const id = t.ids[k];
      if (id < 0) continue;
      const x = -t.half + (ii + 0.5) * t.cell, z = -t.half + (ji + 0.5) * t.cell;
      if (G.some((g) => Math.hypot(g.x - x, g.z - z) < 7)) continue;
      const r = rng();
      if (t.lane[k] && t.dist[k] > 2.5) {
        if (r < 0.3 && !nearTree(x, z, 9)) {
          trees.push([x, z]);
          items.push({ type: 'tree', x, z, s: 0.75 + rng() * 0.45, model: Math.floor(rng() * 3), rnd: rng() });
        } else if (r < 0.72 && !nearTree(x, z, 2.6)) {
          items.push({ type: 'bush', x, z, s: 0.7 + rng() * 0.7, model: Math.floor(rng() * 2), rnd: rng() });
        } else if (r < 0.92) {
          for (let f = 0; f < 5; f++) items.push({ type: 'flower', x: x + (rng() - 0.5) * 3, z: z + (rng() - 0.5) * 2.5, s: 1, model: 0, rnd: rng() });
        } else {
          items.push({ type: 'stone', x, z, s: 0.35 + rng() * 0.6, model: 0, rnd: rng() });
        }
      } else if (t.dist[k] < 1.4 && r < 0.35) {
        items.push({ type: 'flower', x, z, s: 1, model: 0, rnd: rng() });
      }
    }
  }
  decorCache = items;
  return items;
}
