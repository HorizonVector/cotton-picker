/**
 * Progression – upgrade del personaggio, utensili (con potenziamenti) e
 * calcolo delle statistiche effettive: base + upgrade + utensile equipaggiato.
 */
import { UPGRADES, TOOLS, TOOL_BY_ID, TOOL_MAX_LEVEL, upgradeCost, toolSpeed, toolUpgradeCost } from '../config/balance.js';

export class Upgrades {
  constructor(levels = {}) {
    this.levels = {};
    for (const id of Object.keys(UPGRADES)) {
      const l = levels?.[id] | 0;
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
  constructor(owned = ['hands'], equipped = 'hands', levels = {}) {
    this.owned = new Set(['hands', ...(owned || []).filter((id) => TOOL_BY_ID[id])]);
    this.equipped = this.owned.has(equipped) ? equipped : 'hands';
    this.levels = {};
    for (const t of TOOLS) this.levels[t.id] = Math.max(0, Math.min(TOOL_MAX_LEVEL, levels?.[t.id] | 0));
  }

  get tool() {
    return TOOL_BY_ID[this.equipped];
  }

  owns(id) {
    return this.owned.has(id);
  }

  level(id) {
    return this.levels[id];
  }

  isMax(id) {
    return this.levels[id] >= TOOL_MAX_LEVEL;
  }

  /** Costo del prossimo potenziamento dell'utensile (null se al massimo). */
  nextCost(id) {
    return this.isMax(id) ? null : toolUpgradeCost(TOOL_BY_ID[id], this.levels[id]);
  }

  speed(id, level = this.levels[id]) {
    return toolSpeed(TOOL_BY_ID[id], level);
  }

  serialize() {
    return {
      owned: TOOLS.filter((t) => this.owned.has(t.id)).map((t) => t.id),
      equipped: this.equipped,
      levels: { ...this.levels },
    };
  }
}

/** Statistiche effettive usate dal gameplay. */
export function computeStats(upgrades, toolbox) {
  const tool = toolbox.tool;
  return {
    capacity: upgrades.value('capacity') + (tool.capacityBonus || 0),
    harvestTime: upgrades.value('harvestSpeed') / toolbox.speed(tool.id),
    yieldPerCycle: upgrades.value('yield') + tool.yieldBonus,
    radius: upgrades.value('radius') + tool.radiusBonus,
    sellBonus: upgrades.value('sellBonus'),
    moveSpeed: upgrades.value('moveSpeed'),
    multi: tool.multi,
    toolLevel: toolbox.level(tool.id),
    tool,
  };
}
