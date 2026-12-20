/**
 * Backpack – lo zaino. Conta i pezzi di cotone per area di provenienza,
 * perché il cotone delle aree più lontane vale di più.
 * La capienza non è memorizzata qui: arriva dalle statistiche (upgrade).
 */
import { AREAS } from '../config/balance.js';

export class Backpack {
  constructor(counts = {}) {
    this.counts = {};
    for (const a of AREAS) this.counts[a.id] = Math.max(0, counts[a.id] | 0);
  }

  get total() {
    let t = 0;
    for (const id in this.counts) t += this.counts[id];
    return t;
  }

  free(capacity) {
    return Math.max(0, capacity - this.total);
  }

  isFull(capacity) {
    return this.total >= capacity;
  }

  /** Aggiunge fino a `amount` pezzi senza superare la capienza. Restituisce quanti ne ha aggiunti. */
  add(areaId, amount, capacity) {
    const added = Math.max(0, Math.min(amount, this.free(capacity)));
    this.counts[areaId] = (this.counts[areaId] || 0) + added;
    return added;
  }

  /** Valore totale del contenuto con un dato bonus vendita (0.1 = +10%). */
  value(sellBonus = 0) {
    let v = 0;
    for (const a of AREAS) v += (this.counts[a.id] || 0) * a.price;
    return Math.round(v * (1 + sellBonus));
  }

  /** Svuota lo zaino e restituisce { units, value }. */
  empty(sellBonus = 0) {
    const units = this.total;
    const value = this.value(sellBonus);
    for (const id in this.counts) this.counts[id] = 0;
    return { units, value };
  }

  serialize() {
    return { ...this.counts };
  }
}
