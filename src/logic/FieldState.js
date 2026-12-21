/**
 * FieldState – generazione e stato delle piante di cotone (logica pura, niente 3D).
 *
 * Ogni pianta ha `stock` batuffoli (0..area.stock). Il cotone NON ricresce:
 * quando una pianta arriva a 0 è "esaurita" e sparisce dal campo.
 *
 * Disposizione: come in un vero campo, le piante stanno in FILE fitte
 * (ROW_SPACING tra le file, PLANT_SPACING sulla fila) che riempiono tutta
 * l'area, lasciando liberi solo i viottoli verso i cancelli. Le dimensioni
 * delle aree (balance.js) sono calcolate perché ci stiano `plants` piante;
 * le poche celle in eccesso vengono saltate in modo uniforme (niente radure).
 * Una griglia spaziale (GRID_CELL) rende veloce trovare le piante vicine
 * anche con oltre 100.000 piante.
 * Tutto è deterministico dal seme: il salvataggio memorizza solo seme + stock.
 */
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from './random.js';

export const ROW_SPACING = 1.2;    // distanza tra le file (asse z): ci si cammina in mezzo
export const PLANT_SPACING = 0.7;  // distanza tra piante sulla stessa fila (asse x)
export const PATH_HALF = 2.5;      // metà larghezza dei viottoli lungo gli assi
const EDGE_MARGIN = 1.8;           // distanza minima da recinzioni e bordo hub
export const GRID_CELL = 4;        // lato (m) delle celle della griglia spaziale

/** Rumore "value noise" 2D liscio, deterministico dal seme. */
export function makeNoise(seed) {
  const hash = (ix, iz) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = smooth(x - ix), fz = smooth(z - iz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  // Due ottave: appezzamenti grandi (~14 m) con bordi irregolari.
  return (x, z) => value(x / 14, z / 14) * 0.75 + value(x / 5, z / 5) * 0.25;
}

/** Restituisce un Float32Array [x0, z0, x1, z1, ...] con le posizioni delle piante dell'area. */
export function generatePlantPositions(areaIndex, seed) {
  const area = AREAS[areaIndex];
  const inner = areaIndex === 0 ? HUB_HALF : AREAS[areaIndex - 1].half;
  const cells = (spacing) => {
    const rng = mulberry32((seed ^ Math.imul(areaIndex + 1, 0x9e3779b1)) >>> 0);
    const cand = [];
    for (let z = -area.half + EDGE_MARGIN; z <= area.half - EDGE_MARGIN; z += ROW_SPACING) {
      // Ogni fila ha un piccolo sfasamento, come una semina reale.
      const rowShift = rng() * spacing;
      for (let x = -area.half + EDGE_MARGIN + rowShift; x <= area.half - EDGE_MARGIN; x += spacing) {
        const jx = x + (rng() - 0.5) * 0.16;
        const jz = z + (rng() - 0.5) * 0.1;
        const m = Math.max(Math.abs(jx), Math.abs(jz));
        if (m < inner + EDGE_MARGIN || m > area.half - EDGE_MARGIN) continue;
        if (Math.abs(jx) < PATH_HALF || Math.abs(jz) < PATH_HALF) continue; // viottoli verso i cancelli
        cand.push({ x: jx, z: jz, k: rng() });
      }
    }
    return cand;
  };
  // La distanza tra le piante lungo la fila si adatta all'area, così le celle
  // sono quasi esattamente quante le piante: il campo è pieno e uniforme,
  // senza radure né "buchi" verdi.
  let spacing = PLANT_SPACING;
  let cand = cells(spacing);
  for (let it = 0; it < 6 && cand.length > area.plants * 1.003; it++) {
    spacing *= (cand.length / area.plants) * 0.999;
    cand = cells(spacing);
  }
  while (cand.length < area.plants && spacing > 0.3) {
    spacing *= 0.998;
    cand = cells(spacing);
  }
  // Le pochissime celle in più (meno dello 0,3%) vengono saltate a caso, sparse.
  const want = Math.min(area.plants, cand.length);
  const chosen = cand.length > want ? [...cand].sort((a, b) => a.k - b.k).slice(0, want) : cand;
  // Ordine per fila (z, poi x): comodo per il debug e stabile.
  chosen.sort((a, b) => a.z - b.z || a.x - b.x);
  const out = new Float32Array(chosen.length * 2);
  chosen.forEach((c, i) => {
    out[i * 2] = c.x;
    out[i * 2 + 1] = c.z;
  });
  return out;
}

/** Indice dell'area (0-based) che contiene il punto (x, z), oppure -1 se nell'hub. */
export function areaIndexAt(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z));
  if (m < HUB_HALF) return -1;
  for (let i = 0; i < AREAS.length; i++) if (m < AREAS[i].half) return i;
  return AREAS.length - 1;
}

export class FieldState {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.areas = AREAS.map((def, i) => {
      const positions = generatePlantPositions(i, this.seed);
      const n = positions.length / 2;
      return { def, positions, count: n, stock: new Uint8Array(n).fill(def.stock), collected: 0, grid: buildGrid(positions, def.half) };
    });
  }

  /**
   * Chiama fn(a, i, x, z) per ogni pianta NON esaurita entro `r` metri da (x, z)
   * nelle aree per cui `areaFilter(a)` è vero. Usa la griglia: costo ~costante.
   */
  forEachNear(x, z, r, fn, areaFilter = null) {
    const r2 = r * r;
    for (let a = 0; a < this.areas.length; a++) {
      if (areaFilter && !areaFilter(a)) continue;
      const area = this.areas[a];
      const g = area.grid;
      const c0 = Math.max(0, Math.floor((x - r + g.half) / GRID_CELL));
      const c1 = Math.min(g.n - 1, Math.floor((x + r + g.half) / GRID_CELL));
      const r0 = Math.max(0, Math.floor((z - r + g.half) / GRID_CELL));
      const r1 = Math.min(g.n - 1, Math.floor((z + r + g.half) / GRID_CELL));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const cell = row * g.n + col;
          for (let k = g.start[cell]; k < g.start[cell + 1]; k++) {
            const i = g.items[k];
            if (area.stock[i] === 0) continue;
            const px = area.positions[i * 2], pz = area.positions[i * 2 + 1];
            const dx = px - x, dz = pz - z;
            if (dx * dx + dz * dz <= r2) fn(a, i, px, pz);
          }
        }
      }
    }
  }

  /** Cotone raccolto in totale (tutte le aree). */
  get collected() {
    return this.areas.reduce((s, a) => s + a.collected, 0);
  }

  /** Cotone presente all'inizio in tutto il campo. */
  get total() {
    return this.areas.reduce((s, a) => s + a.count * a.def.stock, 0);
  }

  isDepleted(a, i) {
    return this.areas[a].stock[i] === 0;
  }

  /** Toglie fino a `amount` pezzi dalla pianta. Restituisce { taken, depleted }. */
  harvest(a, i, amount) {
    const area = this.areas[a];
    const take = Math.max(0, Math.min(amount, area.stock[i]));
    if (take === 0) return { taken: 0, depleted: area.stock[i] === 0 };
    area.stock[i] -= take;
    area.collected += take;
    return { taken: take, depleted: area.stock[i] === 0 };
  }

  /** 0..1: quota di cotone raccolta nell'area. */
  completionRatio(a) {
    const area = this.areas[a];
    return area.count ? area.collected / (area.count * area.def.stock) : 0;
  }

  /** Lo stock è salvato come stringa di cifre (una per pianta): compatto anche con 127.000 piante. */
  serialize() {
    return { seed: this.seed, areas: this.areas.map((area) => ({ stock: String.fromCharCode(...chunked(area.stock)) })) };
  }

  /**
   * Ricostruisce lo stato dal salvataggio. Se i dati di un'area non combaciano
   * (es. bilanciamento cambiato) quell'area riparte intatta.
   */
  static deserialize(data) {
    const field = new FieldState(data?.seed ?? 1);
    (data?.areas || []).forEach((saved, a) => {
      const area = field.areas[a];
      if (!area || !saved || saved.stock?.length !== area.count) return;
      const str = typeof saved.stock === 'string';
      let collected = 0;
      for (let i = 0; i < area.count; i++) {
        const v = str ? saved.stock.charCodeAt(i) - 48 : saved.stock[i] | 0;
        area.stock[i] = Math.max(0, Math.min(area.def.stock, v));
        collected += area.def.stock - area.stock[i];
      }
      area.collected = collected;
    });
    return field;
  }
}

/** Codici carattere '0'..'9' per lo stock (evita di passare 70.000 argomenti in una volta). */
function chunked(stock) {
  const out = new Array(stock.length);
  for (let i = 0; i < stock.length; i++) out[i] = 48 + stock[i];
  return out;
}

/** Griglia spaziale a celle di GRID_CELL m: start[cella]..start[cella+1] indicizza items. */
function buildGrid(positions, half) {
  const n = Math.ceil((half * 2) / GRID_CELL) + 1;
  const count = positions.length / 2;
  const cellOf = new Int32Array(count);
  const start = new Int32Array(n * n + 1);
  for (let i = 0; i < count; i++) {
    const col = Math.min(n - 1, Math.max(0, Math.floor((positions[i * 2] + half) / GRID_CELL)));
    const row = Math.min(n - 1, Math.max(0, Math.floor((positions[i * 2 + 1] + half) / GRID_CELL)));
    cellOf[i] = row * n + col;
    start[cellOf[i] + 1]++;
  }
  for (let c = 0; c < n * n; c++) start[c + 1] += start[c];
  const fill = start.slice(0, n * n);
  const items = new Int32Array(count);
  for (let i = 0; i < count; i++) items[fill[cellOf[i]]++] = i;
  return { n, half, start, items };
}
