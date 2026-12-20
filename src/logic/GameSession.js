/**
 * GameSession – il "modello" di una partita: economia, inventario, progressione,
 * aree/chiavi e stato del campo. Nessuna dipendenza da Three.js o dal DOM:
 * il mondo 3D e la UI leggono da qui e reagiscono agli eventi emessi sul bus.
 *
 * Eventi emessi:
 *  harvest {areaIndex, plants, added, full}   – ciclo di raccolta completato
 *  backpackFull {}                             – tentativo di raccogliere a zaino pieno
 *  sold {units, value}                         – vendita al punto vendita
 *  moneyChanged {money}
 *  upgradeBought {id, level}
 *  toolBought {id} / toolEquipped {id}
 *  keyEarned {areaId}                          – area precedente completata
 *  areaUnlocked {areaId}
 *  fieldCompleted {}                           – ultima area completata
 *  plantsRegrown [[a,i],...]
 */
import { AREAS, TOOL_BY_ID, START_MONEY, UPGRADES } from '../config/balance.js';
import { Backpack } from './Backpack.js';
import { Upgrades, Toolbox, computeStats } from './Progression.js';
import { FieldState } from './FieldState.js';
import { randomSeed } from './random.js';

export const SPAWN = Object.freeze({ x: 0, y: 0, z: 6, yaw: 0, pitch: 0 });

export class GameSession {
  constructor(bus, data = {}) {
    this.bus = bus;
    this.money = Math.max(0, Number(data.money) || START_MONEY);
    this.totalEarned = Math.max(0, Number(data.totalEarned) || 0);
    this.playTime = Math.max(0, Number(data.playTime) || 0);
    this.upgrades = new Upgrades(data.upgrades);
    this.toolbox = new Toolbox(data.tools?.owned, data.tools?.equipped);
    this.backpack = new Backpack(data.backpack);
    this.field = data.field ? FieldState.deserialize(data.field) : new FieldState(data.seed ?? randomSeed());

    const validArea = (id) => AREAS.some((a) => a.id === id);
    this.unlocked = new Set([1, ...(data.unlocked || []).filter(validArea)]);
    this.keys = new Set((data.keys || []).filter(validArea));
    this.completed = new Set((data.completed || []).filter(validArea));
    this.victory = !!data.victory;

    const p = data.player || SPAWN;
    this.player = {
      x: Number(p.x) || 0, y: Number(p.y) || 0, z: Number.isFinite(p.z) ? p.z : SPAWN.z,
      yaw: Number(p.yaw) || 0, pitch: Number(p.pitch) || 0,
    };

    /** true se ci sono modifiche non salvate. */
    this.dirty = false;
    this._refreshStats();
  }

  static newGame(bus, seed = randomSeed()) {
    return new GameSession(bus, { seed });
  }

  _refreshStats() {
    this.stats = computeStats(this.upgrades, this.toolbox);
  }

  _emit(type, payload) {
    this.bus?.emit(type, payload);
  }

  _markDirty() {
    this.dirty = true;
  }

  /** Area più avanzata sbloccata (oggetto di configurazione). */
  get highestArea() {
    const id = Math.max(...this.unlocked);
    return AREAS.find((a) => a.id === id);
  }

  /** Mezzo lato del quadrato in cui il giocatore può muoversi. */
  get boundsHalf() {
    return this.highestArea.half;
  }

  isAreaUnlocked(areaIndex) {
    return this.unlocked.has(AREAS[areaIndex].id);
  }

  update(dt) {
    this.playTime += dt;
    const regrown = this.field.update(dt);
    if (regrown.length) this._emit('plantsRegrown', regrown);
  }

  /**
   * Esegue un ciclo di raccolta sulle piante indicate ([[areaIndex, plantIndex], ...]).
   * Gestisce lo zaino pieno: raccoglie solo ciò che entra, il resto resta sulla pianta.
   * Restituisce { added, full, blocked }.
   */
  harvestCycle(targets) {
    const cap = this.stats.capacity;
    if (this.backpack.isFull(cap)) {
      this._emit('backpackFull', {});
      return { added: 0, full: true, blocked: true };
    }
    let added = 0;
    const touched = [];
    for (const [a, i] of targets) {
      if (!this.isAreaUnlocked(a)) continue;
      const free = this.backpack.free(cap);
      if (free <= 0) break;
      const want = Math.min(this.stats.yieldPerCycle, free);
      const taken = this.field.harvest(a, i, want);
      if (taken > 0) {
        this.backpack.add(AREAS[a].id, taken, cap);
        added += taken;
        touched.push([a, i]);
      }
    }
    const full = this.backpack.isFull(cap);
    if (added > 0) {
      this._markDirty();
      this._emit('harvest', { plants: touched, added, full });
      this._checkCompletion();
    }
    if (full) this._emit('backpackFull', {});
    return { added, full, blocked: false };
  }

  /** Controlla il criterio di completamento delle aree e assegna le chiavi. */
  _checkCompletion() {
    AREAS.forEach((def, a) => {
      if (this.completed.has(def.id) || !this.unlocked.has(def.id)) return;
      if (this.field.completionRatio(a) < def.completion) return;
      this.completed.add(def.id);
      const next = AREAS[a + 1];
      if (next) {
        this.keys.add(next.id);
        this._emit('keyEarned', { areaId: next.id, fromAreaId: def.id });
      } else if (!this.victory) {
        this.victory = true;
        this._emit('fieldCompleted', {});
      }
    });
  }

  /** Vende tutto il contenuto dello zaino. */
  sell() {
    if (this.backpack.total === 0) return { units: 0, value: 0 };
    const res = this.backpack.empty(this.stats.sellBonus);
    this.money += res.value;
    this.totalEarned += res.value;
    this._markDirty();
    this._emit('sold', res);
    this._emit('moneyChanged', { money: this.money });
    return res;
  }

  buyUpgrade(id) {
    if (!UPGRADES[id]) return { ok: false, reason: 'unknown' };
    const cost = this.upgrades.nextCost(id);
    if (cost === null) return { ok: false, reason: 'max' };
    if (this.money < cost) return { ok: false, reason: 'money' };
    this.money -= cost;
    this.upgrades.levels[id]++;
    this._refreshStats();
    this._markDirty();
    this._emit('upgradeBought', { id, level: this.upgrades.level(id) });
    this._emit('moneyChanged', { money: this.money });
    return { ok: true };
  }

  buyTool(id) {
    const tool = TOOL_BY_ID[id];
    if (!tool) return { ok: false, reason: 'unknown' };
    if (this.toolbox.owns(id)) return { ok: false, reason: 'owned' };
    if (this.money < tool.price) return { ok: false, reason: 'money' };
    this.money -= tool.price;
    this.toolbox.owned.add(id);
    this._markDirty();
    this._emit('toolBought', { id });
    this._emit('moneyChanged', { money: this.money });
    this.equipTool(id); // equipaggia subito il nuovo acquisto
    return { ok: true };
  }

  equipTool(id) {
    if (!this.toolbox.owns(id)) return { ok: false, reason: 'notOwned' };
    if (this.toolbox.equipped === id) return { ok: true };
    this.toolbox.equipped = id;
    this._refreshStats();
    this._markDirty();
    this._emit('toolEquipped', { id });
    return { ok: true };
  }

  /** Usa la chiave per aprire il cancello dell'area `areaId`. */
  useKey(areaId) {
    if (this.unlocked.has(areaId)) return { ok: false, reason: 'already' };
    if (!this.unlocked.has(areaId - 1)) return { ok: false, reason: 'previousLocked' };
    if (!this.keys.has(areaId)) return { ok: false, reason: 'noKey' };
    this.keys.delete(areaId);
    this.unlocked.add(areaId);
    this._markDirty();
    this._emit('areaUnlocked', { areaId });
    return { ok: true };
  }

  serialize() {
    return {
      money: this.money,
      totalEarned: this.totalEarned,
      playTime: Math.round(this.playTime),
      upgrades: this.upgrades.serialize(),
      tools: this.toolbox.serialize(),
      backpack: this.backpack.serialize(),
      unlocked: [...this.unlocked].sort(),
      keys: [...this.keys].sort(),
      completed: [...this.completed].sort(),
      victory: this.victory,
      player: { ...this.player },
      field: this.field.serialize(),
    };
  }
}
