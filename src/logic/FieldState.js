/**
 * FieldState – generazione e stato delle piante di cotone (logica pura, niente 3D).
 *
 * Ogni pianta ha `stock` batuffoli (0..area.stock). Il cotone NON ricresce:
 * quando una pianta arriva a 0 è "esaurita" e sparisce dal campo.
 *
 * Disposizione: come in un vero campo, le piante stanno in FILE fitte
 * (ROW_SPACING tra le file, PLANT_SPACING sulla fila). Le file non coprono
 * tutta l'area: un rumore a bassa frequenza decide dove stanno gli
 * appezzamenti coltivati, lasciando prato e passaggi tra un appezzamento e l'altro.
 * Tutto è deterministico dal seme: il salvataggio memorizza solo seme + stock.
 */
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from './random.js';

export const ROW_SPACING = 1.3;    // distanza tra le file (asse z): ci si cammina in mezzo
export const PLANT_SPACING = 0.75; // distanza tra piante sulla stessa fila (asse x)
const PATH_HALF = 3.0;             // metà larghezza dei viottoli lungo gli assi
const EDGE_MARGIN = 2.2;           // distanza minima da recinzioni e bordo hub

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
  const rng = mulberry32((seed ^ Math.imul(areaIndex + 1, 0x9e3779b1)) >>> 0);
  const noise = makeNoise((seed + areaIndex * 7919) | 0);
  const cand = [];
  for (let z = -area.half + EDGE_MARGIN; z <= area.half - EDGE_MARGIN; z += ROW_SPACING) {
    // Ogni fila ha un piccolo sfasamento, come una semina reale.
    const rowShift = rng() * PLANT_SPACING;
    for (let x = -area.half + EDGE_MARGIN + rowShift; x <= area.half - EDGE_MARGIN; x += PLANT_SPACING) {
      const jx = x + (rng() - 0.5) * 0.18;
      const jz = z + (rng() - 0.5) * 0.12;
      const m = Math.max(Math.abs(jx), Math.abs(jz));
      if (m < inner + EDGE_MARGIN || m > area.half - EDGE_MARGIN) continue;
      if (Math.abs(jx) < PATH_HALF || Math.abs(jz) < PATH_HALF) continue; // viottoli verso i cancelli
      cand.push({ x: jx, z: jz, p: noise(jx, jz) + rng() * 0.02 });
    }
  }
  // Le celle con rumore più alto diventano coltivate: appezzamenti compatti.
  cand.sort((a, b) => b.p - a.p);
  const chosen = cand.slice(0, Math.min(area.plants, cand.length));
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
      return { def, positions, count: n, stock: new Uint8Array(n).fill(def.stock), collected: 0 };
    });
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

  serialize() {
    return { seed: this.seed, areas: this.areas.map((area) => ({ stock: Array.from(area.stock) })) };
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
      let collected = 0;
      for (let i = 0; i < area.count; i++) {
        area.stock[i] = Math.max(0, Math.min(area.def.stock, saved.stock[i] | 0));
        collected += area.def.stock - area.stock[i];
      }
      area.collected = collected;
    });
    return field;
  }
}
