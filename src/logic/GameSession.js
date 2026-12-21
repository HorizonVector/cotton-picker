/**
 * GameSession – il "modello" di una partita: economia, inventario, progressione,
 * cancelli e stato del campo. Nessuna dipendenza da Three.js o dal DOM:
 * il mondo 3D e la UI leggono da qui e reagiscono agli eventi emessi sul bus.
 *
 * Eventi emessi:
 *  harvest {plants, depleted, added, full}  – ciclo di raccolta completato
 *  backpackFull {}                          – tentativo di raccogliere a zaino pieno
 *  sold {units, value}
 *  moneyChanged {money}
 *  upgradeBought {id, level} / toolUpgraded {id, level}
 *  toolBought {id} / toolEquipped {id}
 *  gateReady {areaId}                       – raggiunto il cotone per aprire il cancello
 *  areaUnlocked {areaId}
 *  fieldCompleted {}                        – tutto il cotone del campo è stato raccolto
 */
import { AREAS, TOOL_BY_ID, START_MONEY, UPGRADES } from '../config/balance.js';
import { Backpack } from './Backpack.js';
import { Upgrades, Toolbox, computeStats } from './Progression.js';
import { FieldState } from './FieldState.js';
import { randomSeed } from './random.js';
import { advanceTime, START_TIME } from './DayTime.js';

export const SPAWN = Object.freeze({ x: 0, y: 0, z: 7, yaw: 0, pitch: -0.05 });

export class GameSession {
  constructor(bus, data = {}) {
    this.bus = bus;
    this.money = Math.max(0, Number(data.money) || START_MONEY);
    this.totalEarned = Math.max(0, Number(data.totalEarned) || 0);
    this.playTime = Math.max(0, Number(data.playTime) || 0);
    /** Ora del giorno 0..1 (0 = mezzanotte, 0,5 = mezzogiorno). */
    this.dayTime = Number.isFinite(data.dayTime) ? ((data.dayTime % 1) + 1) % 1 : START_TIME;
    this.upgrades = new Upgrades(data.upgrades);
    this.toolbox = new Toolbox(data.tools?.owned, data.tools?.equipped, data.tools?.levels);
    this.backpack = new Backpack(data.backpack);
    this.field = data.field ? FieldState.deserialize(data.field) : new FieldState(data.seed ?? randomSeed());

    const validArea = (id) => AREAS.some((a) => a.id === id);
    this.unlocked = new Set([1, ...(data.unlocked || []).filter(validArea)]);
    this.victory = !!data.victory;

    // I cancelli già pronti al caricamento non vengono riannunciati.
    this.announced = new Set(AREAS.filter((a) => this.canOpen(a.id)).map((a) => a.id));

    const p = data.player || SPAWN;
    this.player = {
      x: Number(p.x) || 0, y: 0, z: Number.isFinite(p.z) ? p.z : SPAWN.z,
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

  /** Cotone raccolto in totale (si accumula, anche se poi viene venduto). */
  get collected() {
    return this.field.collected;
  }

  /** 0..1: cotone raccolto su tutto il cotone di tutti i campi. */
  get globalProgress() {
    return this.field.collected / this.field.total;
  }

  isAreaUnlocked(areaIndex) {
    return this.unlocked.has(AREAS[areaIndex].id);
  }

  /** Il cancello dell'area `areaId` si può aprire? (area precedente aperta + cotone sufficiente) */
  canOpen(areaId) {
    const def = AREAS.find((a) => a.id === areaId);
    if (!def || this.unlocked.has(areaId) || !this.unlocked.has(areaId - 1)) return false;
    return this.collected >= def.unlockAt;
  }

  /** Progresso verso il cancello: { collected, required, ratio }. */
  gateProgress(areaId) {
    const def = AREAS.find((a) => a.id === areaId);
    const required = def?.unlockAt ?? 0;
    return { collected: Math.min(this.collected, required), required, ratio: required ? Math.min(1, this.collected / required) : 1 };
  }

  update(dt) {
    this.playTime += dt;
    this.dayTime = advanceTime(this.dayTime, dt);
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
    const depleted = [];
    for (const [a, i] of targets) {
      if (!this.isAreaUnlocked(a)) continue;
      const free = this.backpack.free(cap);
      if (free <= 0) break;
      const res = this.field.harvest(a, i, Math.min(this.stats.yieldPerCycle, free));
      if (res.taken > 0) {
        this.backpack.add(res.taken, cap);
        added += res.taken;
        touched.push([a, i, res.taken]);
        if (res.depleted) depleted.push([a, i]);
      }
    }
    const full = this.backpack.isFull(cap);
    if (added > 0) {
      this._markDirty();
      this._emit('harvest', { plants: touched, depleted, added, full });
      this._checkGates();
    }
    if (full) this._emit('backpackFull', {});
    return { added, full, blocked: false };
  }

  /** Annuncia i cancelli che hanno appena raggiunto la quota e la vittoria finale. */
  _checkGates() {
    for (const def of AREAS) {
      if (!this.announced.has(def.id) && this.canOpen(def.id)) {
        this.announced.add(def.id);
        this._emit('gateReady', { areaId: def.id });
      }
    }
    if (!this.victory && this.field.collected >= this.field.total) {
      this.victory = true;
      this._emit('fieldCompleted', {});
    }
  }

  /** Vende tutto il contenuto dello zaino. */
  sell() {
    if (this.backpack.total === 0) return { units: 0, value: 0 };
    const res = this.backpack.empty(this.stats.sellBonus);
    this.money = Math.round((this.money + res.value) * 100) / 100;
    this.totalEarned += res.value;
    this._markDirty();
    this._emit('sold', res);
    this._emit('moneyChanged', { money: this.money });
    return res;
  }

  _pay(cost) {
    if (this.money < cost) return false;
    this.money = Math.round((this.money - cost) * 100) / 100;
    this._emit('moneyChanged', { money: this.money });
    return true;
  }

  buyUpgrade(id) {
    if (!UPGRADES[id]) return { ok: false, reason: 'unknown' };
    const cost = this.upgrades.nextCost(id);
    if (cost === null) return { ok: false, reason: 'max' };
    if (!this._pay(cost)) return { ok: false, reason: 'money' };
    this.upgrades.levels[id]++;
    this._refreshStats();
    this._markDirty();
    this._emit('upgradeBought', { id, level: this.upgrades.level(id) });
    return { ok: true };
  }

  /** Potenzia un utensile posseduto (Menu Abilità → Attrezzi). */
  upgradeTool(id) {
    if (!TOOL_BY_ID[id]) return { ok: false, reason: 'unknown' };
    if (!this.toolbox.owns(id)) return { ok: false, reason: 'notOwned' };
    const cost = this.toolbox.nextCost(id);
    if (cost === null) return { ok: false, reason: 'max' };
    if (!this._pay(cost)) return { ok: false, reason: 'money' };
    this.toolbox.levels[id]++;
    this._refreshStats();
    this._markDirty();
    this._emit('toolUpgraded', { id, level: this.toolbox.level(id) });
    return { ok: true };
  }

  buyTool(id) {
    const tool = TOOL_BY_ID[id];
    if (!tool) return { ok: false, reason: 'unknown' };
    if (this.toolbox.owns(id)) return { ok: false, reason: 'owned' };
    if (!this._pay(tool.price)) return { ok: false, reason: 'money' };
    this.toolbox.owned.add(id);
    this._markDirty();
    this._emit('toolBought', { id });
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

  /** Apre il cancello dell'area `areaId` se il cotone raccolto è sufficiente. */
  openGate(areaId) {
    if (this.unlocked.has(areaId)) return { ok: false, reason: 'already' };
    if (!this.unlocked.has(areaId - 1)) return { ok: false, reason: 'previousLocked' };
    if (!this.canOpen(areaId)) return { ok: false, reason: 'notEnough' };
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
      dayTime: Math.round(this.dayTime * 10000) / 10000,
      upgrades: this.upgrades.serialize(),
      tools: this.toolbox.serialize(),
      backpack: this.backpack.serialize(),
      unlocked: [...this.unlocked].sort(),
      victory: this.victory,
      player: { ...this.player },
      field: this.field.serialize(),
    };
  }
}
