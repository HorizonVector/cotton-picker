/**
 * FieldState – generazione e stato delle piante di cotone (logica pura, niente 3D).
 *
 * Ogni pianta ha `stock` batuffoli (0..area.stock). Il cotone NON ricresce:
 * quando una pianta arriva a 0 è "esaurita" e sparisce dal campo.
 *
 * Disposizione (v0.6): le piante riempiono tutta la zona dell'area (vedi
 * Territory) su una trama a nido d'ape "scossa" a caso: sparse e naturali,
 * ma senza radure. Il passo della trama si adatta perché le piante siano
 * esattamente `plants`; le poche in eccesso vengono saltate a caso.
 * Una griglia spaziale (GRID_CELL) rende veloce trovare le piante vicine
 * anche con oltre 100.000 piante.
 * Tutto è deterministico dal seme: il salvataggio memorizza solo seme + stock.
 */
import { AREAS } from '../config/balance.js';
import { territory, zoneIdAt, fieldHeight, gates, TERRITORY_HALF } from './Territory.js';
import { mulberry32 } from './random.js';
import { makeNoise } from './noise.js';

export { makeNoise };

const EDGE_MARGIN = 1.6;           // distanza minima dalle staccionate
const GATE_CLEAR = 4;              // spazio libero davanti al cancello
const JITTER = 0.62;               // quanto ogni pianta si sposta dalla trama regolare
export const GRID_CELL = 4;        // lato (m) delle celle della griglia spaziale

/** Restituisce un Float32Array [x0, z0, x1, z1, ...] con le posizioni delle piante dell'area. */
export function generatePlantPositions(areaIndex, seed) {
  const area = AREAS[areaIndex];
  const t = territory();
  // Spazio libero attorno ai cancelli dell'area (quello d'ingresso e quelli verso le aree successive).
  const myGates = gates().filter((g) => g.area === areaIndex || g.from === areaIndex);
  // Rotazione della "trama" diversa per area: niente file allineate agli assi.
  const rot = 0.35 + areaIndex * 0.9;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const R = t.half * 1.42;
  const ok = (x, z) => {
    const i = Math.floor((x + t.half) / t.cell), j = Math.floor((z + t.half) / t.cell);
    if (i < 0 || j < 0 || i >= t.n || j >= t.n) return false;
    const k = j * t.n + i;
    return t.ids[k] === areaIndex && !t.lane[k] && t.dist[k] >= EDGE_MARGIN && myGates.every((g) => Math.hypot(x - g.x, z - g.z) > GATE_CLEAR);
  };
  const cells = (s) => {
    const rng = mulberry32((seed ^ Math.imul(areaIndex + 1, 0x9e3779b1)) >>> 0);
    const cand = [];
    const rowH = s * 0.866; // trama a nido d'ape, poi "scossa": distribuzione naturale ma senza buchi
    for (let v = -R, row = 0; v <= R; v += rowH, row++) {
      const off = (row % 2) * s * 0.5;
      for (let u = -R + off; u <= R; u += s) {
        const ju = u + (rng() - 0.5) * s * JITTER, jv = v + (rng() - 0.5) * rowH * JITTER;
        const x = ju * cr - jv * sr, z = ju * sr + jv * cr;
        const k = rng();
        if (ok(x, z)) cand.push({ x, z, k });
      }
    }
    return cand;
  };
  // Il passo della trama si adatta all'area, così le piante sono esattamente
  // `area.plants` e riempiono tutta la zona in modo uniforme.
  const zoneArea = t.zones[areaIndex].plantArea;
  let s = Math.sqrt((zoneArea * 0.95) / area.plants / 0.866);
  let cand = cells(s);
  for (let it = 0; it < 8 && (cand.length < area.plants || cand.length > area.plants * 1.004); it++) {
    s *= Math.sqrt(cand.length / area.plants) * (cand.length < area.plants ? 0.997 : 0.9995);
    cand = cells(s);
  }
  while (cand.length < area.plants) {
    s *= 0.997;
    cand = cells(s);
  }
  // Le pochissime piante in più vengono saltate a caso, sparse.
  const chosen = cand.length > area.plants ? [...cand].sort((p, q) => p.k - q.k).slice(0, area.plants) : cand;
  chosen.sort((p, q) => p.z - q.z || p.x - q.x);
  const out = new Float32Array(chosen.length * 2);
  chosen.forEach((c, i) => {
    out[i * 2] = c.x;
    out[i * 2 + 1] = c.z;
  });
  return out;
}

/** Indice dell'area (0-based) che contiene il punto (x, z); −1 nella piazza, −2 fuori dal territorio. */
export function areaIndexAt(x, z) {
  return zoneIdAt(x, z);
}

export class FieldState {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.areas = AREAS.map((def, i) => {
      const positions = generatePlantPositions(i, this.seed);
      const n = positions.length / 2;
      const heights = new Float32Array(n);
      for (let k = 0; k < n; k++) heights[k] = fieldHeight(positions[k * 2], positions[k * 2 + 1]);
      return { def, positions, heights, count: n, stock: new Uint8Array(n).fill(def.stock), collected: 0, grid: buildGrid(positions, TERRITORY_HALF) };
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
