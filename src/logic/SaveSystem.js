/**
 * SaveSystem – salvataggio/caricamento su slot in formato JSON.
 *
 * Lo storage è iniettato (default: localStorage del browser) così i test
 * possono usare un oggetto in memoria. Ogni slot contiene:
 *   { version, meta: { savedAt, areaId, areaName, money, playTime }, data: <GameSession.serialize()> }
 */
import { AREAS, SAVE_SLOTS, SAVE_VERSION } from '../config/balance.js';

const PREFIX = 'cottonpicker.save.';

/** Storage in memoria con la stessa interfaccia di localStorage (per test e fallback). */
export class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

/** Restituisce localStorage se disponibile e scrivibile, altrimenti uno storage in memoria. */
export function defaultStorage() {
  try {
    const ls = globalThis.localStorage;
    ls.setItem('__cp_test', '1');
    ls.removeItem('__cp_test');
    return ls;
  } catch {
    console.warn('[SaveSystem] localStorage non disponibile: salvataggi solo in memoria.');
    return new MemoryStorage();
  }
}

export class SaveSystem {
  constructor(storage = defaultStorage(), slots = SAVE_SLOTS) {
    this.storage = storage;
    this.slots = slots;
  }

  key(slot) {
    return PREFIX + slot;
  }

  _read(slot) {
    const raw = this.storage.getItem(this.key(slot));
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.data) throw new Error('formato');
      return parsed;
    } catch {
      return { corrupted: true };
    }
  }

  /** Elenco degli slot con anteprima: [{ slot, empty, corrupted, meta }] */
  list() {
    const out = [];
    for (let s = 1; s <= this.slots; s++) {
      const save = this._read(s);
      out.push({
        slot: s,
        empty: save === null,
        corrupted: !!save?.corrupted,
        outdated: !!save && !save.corrupted && save.version !== SAVE_VERSION,
        meta: save && !save.corrupted ? save.meta : null,
      });
    }
    return out;
  }

  isOccupied(slot) {
    return this.storage.getItem(this.key(slot)) !== null;
  }

  /**
   * Salva la sessione nello slot. Se lo slot è occupato e `overwrite` è false
   * restituisce { ok:false, reason:'occupied' } così la UI può chiedere conferma.
   */
  save(slot, session, { overwrite = false } = {}) {
    if (slot < 1 || slot > this.slots) return { ok: false, reason: 'slot' };
    if (this.isOccupied(slot) && !overwrite) return { ok: false, reason: 'occupied' };
    const area = session.highestArea;
    const payload = {
      version: SAVE_VERSION,
      meta: {
        savedAt: new Date().toISOString(),
        areaId: area.id,
        areaName: area.name,
        money: session.money,
        progress: Math.round(session.globalProgress * 1000) / 10,
        playTime: Math.round(session.playTime),
      },
      data: session.serialize(),
    };
    try {
      this.storage.setItem(this.key(slot), JSON.stringify(payload));
    } catch (err) {
      // Es. QuotaExceededError
      return { ok: false, reason: 'storage', error: err };
    }
    session.dirty = false;
    return { ok: true, meta: payload.meta };
  }

  /** Restituisce i dati di gioco dello slot oppure { error }. */
  load(slot) {
    const save = this._read(slot);
    if (save === null) return { error: 'empty' };
    if (save.corrupted) return { error: 'corrupted' };
    if (save.version > SAVE_VERSION) return { error: 'version' };
    if (save.version < SAVE_VERSION) return { error: 'oldVersion' };
    return { data: save.data, meta: save.meta };
  }

  delete(slot) {
    this.storage.removeItem(this.key(slot));
  }
}

export function areaName(id) {
  return AREAS.find((a) => a.id === id)?.name ?? '?';
}
