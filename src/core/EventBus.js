/**
 * EventBus – publish/subscribe minimale.
 * La logica di gioco emette eventi (es. 'harvest', 'sold', 'keyEarned');
 * UI, audio e mondo 3D si iscrivono senza dipendere direttamente dalla logica.
 */
export class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  /** Iscrive `fn` all'evento `type`. Restituisce una funzione per disiscriversi. */
  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.off(type, fn);
  }

  off(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }

  emit(type, payload) {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }

  clear() {
    this.listeners.clear();
  }
}
