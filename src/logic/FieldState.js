/**
 * FieldState – generazione e stato delle piante di cotone (logica pura, niente 3D).
 *
 * Ogni pianta ha:
 *  - stock:     pezzi di cotone ancora presenti (0..area.stock)
 *  - regrow:    secondi rimanenti alla ricrescita (>0 solo quando stock = 0)
 *  - harvested: 1 se è stata raccolta almeno una volta (serve al completamento area)
 *
 * Le posizioni vengono generate dal seme: righe di coltivazione con piccolo
 * jitter, escludendo l'hub centrale e i 4 viottoli che portano ai cancelli.
 */
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from './random.js';

const ROW_SPACING = 3.0;   // distanza tra le file (asse z)
const PLANT_SPACING = 2.4; // distanza tra piante sulla stessa fila (asse x)
const PATH_HALF = 2.6;     // metà larghezza dei viottoli lungo gli assi
const EDGE_MARGIN = 2.0;   // distanza minima da recinzioni e bordo hub

/** Restituisce un Float32Array [x0, z0, x1, z1, ...] con le posizioni delle piante dell'area. */
export function generatePlantPositions(areaIndex, seed) {
  const area = AREAS[areaIndex];
  const inner = areaIndex === 0 ? HUB_HALF : AREAS[areaIndex - 1].half;
  const rng = mulberry32((seed ^ Math.imul(areaIndex + 1, 0x9e3779b1)) >>> 0);
  const candidates = [];
  for (let z = -area.half + EDGE_MARGIN; z <= area.half - EDGE_MARGIN; z += ROW_SPACING) {
    for (let x = -area.half + EDGE_MARGIN; x <= area.half - EDGE_MARGIN; x += PLANT_SPACING) {
      const jx = x + (rng() - 0.5) * 0.8;
      const jz = z + (rng() - 0.5) * 0.5;
      const m = Math.max(Math.abs(jx), Math.abs(jz));
      if (m < inner + EDGE_MARGIN || m > area.half - EDGE_MARGIN) continue;
      if (Math.abs(jx) < PATH_HALF || Math.abs(jz) < PATH_HALF) continue; // viottoli
      candidates.push(jx, jz);
    }
  }
  // Mescola (Fisher–Yates sulle coppie) e prende le prime `area.plants`.
  const count = candidates.length / 2;
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const ax = candidates[i * 2], az = candidates[i * 2 + 1];
    candidates[i * 2] = candidates[j * 2];
    candidates[i * 2 + 1] = candidates[j * 2 + 1];
    candidates[j * 2] = ax;
    candidates[j * 2 + 1] = az;
  }
  const n = Math.min(area.plants, count);
  return new Float32Array(candidates.slice(0, n * 2));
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
      return {
        def,
        positions,
        count: n,
        stock: new Uint8Array(n).fill(def.stock),
        regrow: new Float32Array(n),
        harvested: new Uint8Array(n),
        harvestedCount: 0,
      };
    });
  }

  /**
   * Avanza la ricrescita. Restituisce le piante appena ricresciute
   * come array di [areaIndex, plantIndex] (per aggiornare la grafica).
   */
  update(dt) {
    const regrown = [];
    for (let a = 0; a < this.areas.length; a++) {
      const area = this.areas[a];
      for (let i = 0; i < area.count; i++) {
        if (area.regrow[i] <= 0) continue;
        area.regrow[i] -= dt;
        if (area.regrow[i] <= 0) {
          area.regrow[i] = 0;
          area.stock[i] = area.def.stock;
          regrown.push([a, i]);
        }
      }
    }
    return regrown;
  }

  /** 0..1: quanto è ricresciuta una pianta vuota (1 = pronta). */
  regrowProgress(a, i) {
    const area = this.areas[a];
    if (area.stock[i] > 0) return 1;
    return 1 - area.regrow[i] / area.def.regrowTime;
  }

  /**
   * Toglie fino a `amount` pezzi dalla pianta. Restituisce quanti ne ha tolti.
   * Se la pianta si svuota parte il cooldown di ricrescita.
   */
  harvest(a, i, amount) {
    const area = this.areas[a];
    const take = Math.max(0, Math.min(amount, area.stock[i]));
    if (take === 0) return 0;
    area.stock[i] -= take;
    if (!area.harvested[i]) {
      area.harvested[i] = 1;
      area.harvestedCount++;
    }
    if (area.stock[i] === 0) area.regrow[i] = area.def.regrowTime;
    return take;
  }

  /** Percentuale (0..1) di piante dell'area raccolte almeno una volta. */
  completionRatio(a) {
    const area = this.areas[a];
    return area.count ? area.harvestedCount / area.count : 0;
  }

  serialize() {
    return {
      seed: this.seed,
      areas: this.areas.map((area) => ({
        stock: Array.from(area.stock),
        regrow: Array.from(area.regrow, (v) => Math.round(v * 10) / 10),
        harvested: Array.from(area.harvested),
      })),
    };
  }

  /**
   * Ricostruisce lo stato dal salvataggio. Se i dati di un'area non combaciano
   * (es. bilanciamento cambiato tra versioni) quell'area riparte "fresca".
   */
  static deserialize(data) {
    const field = new FieldState(data?.seed ?? 1);
    (data?.areas || []).forEach((saved, a) => {
      const area = field.areas[a];
      if (!area || !saved || saved.stock?.length !== area.count) return;
      for (let i = 0; i < area.count; i++) {
        area.stock[i] = Math.max(0, Math.min(area.def.stock, saved.stock[i] | 0));
        area.regrow[i] = Math.max(0, Math.min(area.def.regrowTime, Number(saved.regrow?.[i]) || 0));
        area.harvested[i] = saved.harvested?.[i] ? 1 : 0;
        // Coerenza: una pianta vuota deve avere un timer di ricrescita.
        if (area.stock[i] === 0 && area.regrow[i] <= 0) area.regrow[i] = 0.1;
      }
      area.harvestedCount = area.harvested.reduce((s, v) => s + v, 0);
    });
    return field;
  }
}
