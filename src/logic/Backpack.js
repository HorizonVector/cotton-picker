/**
 * Backpack – lo zaino. Ogni pezzo di cotone vale COTTON_PRICE (1 $),
 * quindi basta contare i pezzi. La capienza arriva dalle statistiche (upgrade).
 */
import { COTTON_PRICE } from '../config/balance.js';

export class Backpack {
  constructor(count = 0) {
    // Compatibile anche con il vecchio formato { 1: n, 2: n, ... }.
    if (count && typeof count === 'object') count = Object.values(count).reduce((s, v) => s + (v | 0), 0);
    this.count = Math.max(0, count | 0);
  }

  get total() {
    return this.count;
  }

  free(capacity) {
    return Math.max(0, capacity - this.count);
  }

  isFull(capacity) {
    return this.count >= capacity;
  }

  /** Aggiunge fino a `amount` pezzi senza superare la capienza. Restituisce quanti ne ha aggiunti. */
  add(amount, capacity) {
    const added = Math.max(0, Math.min(amount, this.free(capacity)));
    this.count += added;
    return added;
  }

  /** Valore del contenuto con un dato bonus vendita (0.05 = +5%). */
  value(sellBonus = 0) {
    return Math.round(this.count * COTTON_PRICE * (1 + sellBonus) * 100) / 100;
  }

  /** Svuota lo zaino e restituisce { units, value }. */
  empty(sellBonus = 0) {
    const units = this.count;
    const value = this.value(sellBonus);
    this.count = 0;
    return { units, value };
  }

  serialize() {
    return this.count;
  }
}
