/**
 * Progression – upgrade del personaggio, utensili e calcolo delle statistiche effettive.
 * Le statistiche finali combinano: base + upgrade (Menu Abilità) + utensile equipaggiato.
 */
import { UPGRADES, TOOLS, TOOL_BY_ID, upgradeCost } from '../config/balance.js';

export class Upgrades {
  constructor(levels = {}) {
    this.levels = {};
    for (const id of Object.keys(UPGRADES)) {
      const l = levels[id] | 0;
      this.levels[id] = Math.max(0, Math.min(UPGRADES[id].maxLevel, l));
    }
  }

  level(id) {
    return this.levels[id];
  }

  isMax(id) {
    return this.levels[id] >= UPGRADES[id].maxLevel;
  }

  /** Costo del prossimo livello, oppure null se al massimo. */
  nextCost(id) {
    return this.isMax(id) ? null : upgradeCost(id, this.levels[id]);
  }

  value(id) {
    return UPGRADES[id].value(this.levels[id]);
  }

  nextValue(id) {
    return this.isMax(id) ? null : UPGRADES[id].value(this.levels[id] + 1);
  }

  serialize() {
    return { ...this.levels };
  }
}

export class Toolbox {
  constructor(owned = ['hands'], equipped = 'hands') {
    this.owned = new Set(['hands', ...owned.filter((id) => TOOL_BY_ID[id])]);
    this.equipped = this.owned.has(equipped) ? equipped : 'hands';
  }

  get tool() {
    return TOOL_BY_ID[this.equipped];
  }

  owns(id) {
    return this.owned.has(id);
  }

  serialize() {
    // Ordine stabile come in TOOLS.
    return { owned: TOOLS.filter((t) => this.owned.has(t.id)).map((t) => t.id), equipped: this.equipped };
  }
}

/** Statistiche effettive usate dal gameplay. */
export function computeStats(upgrades, toolbox) {
  const tool = toolbox.tool;
  return {
    capacity: upgrades.value('capacity'),
    harvestTime: upgrades.value('harvestSpeed') / tool.speedMult,
    yieldPerCycle: upgrades.value('yield') + tool.yieldBonus,
    radius: upgrades.value('radius') + tool.radiusBonus,
    sellBonus: upgrades.value('sellBonus'),
    moveSpeed: upgrades.value('moveSpeed'),
    multi: tool.multi,
    tool,
  };
}
