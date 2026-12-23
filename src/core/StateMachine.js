/**
 * StateMachine – gestisce gli stati di alto livello del gioco.
 *
 * Ogni stato è un oggetto { enter(prev, data), exit(next), update(dt) } (tutti opzionali).
 * Le transizioni permesse sono dichiarate esplicitamente: una transizione non
 * prevista viene ignorata (e segnalata in console), evitando stati incoerenti
 * come "Shop aperto sopra il Menu principale".
 */
export const GameState = Object.freeze({
  MainMenu: 'MainMenu',
  Playing: 'Playing',
  Paused: 'Paused',
  SkillTree: 'SkillTree',
  Shop: 'Shop',
  Map: 'Map',
});

/** Transizioni consentite: da → [verso...] */
export const TRANSITIONS = {
  [GameState.MainMenu]: [GameState.Playing],
  [GameState.Playing]: [GameState.Paused, GameState.SkillTree, GameState.Shop, GameState.Map, GameState.MainMenu],
  [GameState.Paused]: [GameState.Playing, GameState.MainMenu],
  [GameState.SkillTree]: [GameState.Playing, GameState.Paused],
  [GameState.Shop]: [GameState.Playing, GameState.Paused],
  [GameState.Map]: [GameState.Playing, GameState.Paused],
};

export class StateMachine {
  constructor(bus) {
    this.bus = bus;
    this.states = new Map();
    this.current = null;
  }

  register(name, handlers) {
    this.states.set(name, handlers);
  }

  is(name) {
    return this.current === name;
  }

  canGo(next) {
    if (this.current === null) return true;
    return (TRANSITIONS[this.current] || []).includes(next);
  }

  /** Cambia stato. Restituisce true se la transizione è avvenuta. */
  go(next, data) {
    if (next === this.current) return false;
    if (!this.canGo(next)) {
      console.warn(`[StateMachine] transizione non permessa: ${this.current} → ${next}`);
      return false;
    }
    const prev = this.current;
    this.states.get(prev)?.exit?.(next);
    this.current = next;
    this.states.get(next)?.enter?.(prev, data);
    this.bus?.emit('stateChanged', { prev, next });
    return true;
  }

  update(dt) {
    this.states.get(this.current)?.update?.(dt);
  }
}
