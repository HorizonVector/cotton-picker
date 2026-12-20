/**
 * balance.js – Tutti i numeri di bilanciamento del gioco in un unico posto.
 *
 * Modificare questi valori NON richiede di toccare la logica: upgrade, utensili
 * e aree leggono da qui. I moduli di logica sono "puri" (niente Three.js),
 * così il bilanciamento è testabile con `npm test`.
 */

/** Versione del formato di salvataggio. Incrementare se cambia la struttura. */
export const SAVE_VERSION = 1;

/** Statistiche di base del personaggio (livello 0, a mani nude). */
export const BASE_STATS = {
  capacity: 20,          // pezzi di cotone trasportabili
  harvestTime: 1.2,      // secondi per un ciclo di raccolta
  yieldPerCycle: 1,      // pezzi ottenuti per ciclo
  radius: 2.5,           // metri: distanza massima di interazione
  sellBonus: 0,          // +% sul prezzo di vendita
  moveSpeed: 4.5,        // m/s camminando
};

/**
 * Upgrade del Menu Abilità (TAB).
 * value(level) → valore effettivo della statistica a quel livello.
 * cost(level)  → costo per passare da `level` a `level + 1` (crescita esponenziale).
 */
export const UPGRADES = {
  capacity: {
    name: 'Capienza zaino',
    icon: '🎒',
    desc: 'Più pezzi di cotone nello zaino prima di dover vendere.',
    maxLevel: 15,
    baseCost: 25,
    growth: 1.55,
    value: (l) => BASE_STATS.capacity + l * 10,
    format: (v) => `${v} pezzi`,
  },
  harvestSpeed: {
    name: 'Velocità di raccolta',
    icon: '⚡',
    desc: 'Riduce il tempo necessario per completare un ciclo di raccolta.',
    maxLevel: 12,
    baseCost: 40,
    growth: 1.6,
    value: (l) => BASE_STATS.harvestTime * Math.pow(0.88, l),
    format: (v) => `${v.toFixed(2)} s/ciclo`,
  },
  yield: {
    name: 'Quantità per raccolta',
    icon: '☁️',
    desc: 'Pezzi di cotone ottenuti a ogni ciclo di raccolta.',
    maxLevel: 8,
    baseCost: 120,
    growth: 2.1,
    value: (l) => BASE_STATS.yieldPerCycle + l,
    format: (v) => `${v} per ciclo`,
  },
  radius: {
    name: "Raggio d'interazione",
    icon: '📏',
    desc: 'Raccogli da più lontano senza doverti avvicinare a ogni pianta.',
    maxLevel: 10,
    baseCost: 60,
    growth: 1.7,
    value: (l) => BASE_STATS.radius + l * 0.5,
    format: (v) => `${v.toFixed(1)} m`,
  },
  sellBonus: {
    name: 'Bonus valore vendita',
    icon: '💰',
    desc: 'Ogni pezzo venduto vale di più al punto vendita.',
    maxLevel: 15,
    baseCost: 80,
    growth: 1.65,
    value: (l) => BASE_STATS.sellBonus + l * 0.1,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  moveSpeed: {
    name: 'Passo svelto',
    icon: '👟',
    desc: 'Cammini più veloce nel campo (le aree lontane sono grandi!).',
    maxLevel: 8,
    baseCost: 50,
    growth: 1.8,
    value: (l) => BASE_STATS.moveSpeed * (1 + l * 0.08),
    format: (v) => `${v.toFixed(1)} m/s`,
  },
};

/** Costo per passare dal livello `level` al successivo. */
export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  return Math.round(u.baseCost * Math.pow(u.growth, level));
}

/**
 * Utensili del chiosco centrale. Se ne equipaggia uno alla volta.
 * speedMult: divide il tempo di raccolta; yieldBonus: pezzi extra per ciclo;
 * radiusBonus: metri extra; multi: quante piante vicine raccoglie in un ciclo;
 * swing: velocità dell'animazione dell'utensile in prima persona.
 */
export const TOOLS = [
  { id: 'hands', name: 'Mani nude', price: 0, speedMult: 1, yieldBonus: 0, radiusBonus: 0, multi: 1,
    desc: "Si parte da qui. Lente e delicate.", color: 0xe0ac69 },
  { id: 'gloves', name: 'Guanti da lavoro', price: 60, speedMult: 1.3, yieldBonus: 0, radiusBonus: 0, multi: 1,
    desc: 'Presa sicura: raccolta più rapida del 30%.', color: 0xc8a165 },
  { id: 'shears', name: 'Cesoie', price: 350, speedMult: 1.5, yieldBonus: 1, radiusBonus: 0.5, multi: 1,
    desc: 'Taglio netto: +50% velocità, +1 pezzo per ciclo.', color: 0xb0b8c0 },
  { id: 'picker', name: 'Raccoglitore rapido', price: 1800, speedMult: 2.2, yieldBonus: 2, radiusBonus: 1, multi: 2,
    desc: 'Pinza a molla: ×2,2 velocità, +2 pezzi, raccoglie 2 piante insieme.', color: 0xe0462f },
  { id: 'harvester', name: 'Aspiracotone a zaino', price: 9000, speedMult: 2.8, yieldBonus: 3, radiusBonus: 1.5, multi: 4,
    desc: 'Il sogno di ogni raccoglitore: ×2,8 velocità, +3 pezzi, 4 piante per ciclo.', color: 0x2f7de0 },
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/**
 * Aree del campo: anelli quadrati concentrici attorno all'hub centrale.
 * L'area i occupa la fascia tra `half` dell'area precedente (o HUB_HALF) e il proprio `half`.
 *
 * CRITERIO DI COMPLETAMENTO (esplicito): un'area è completata quando almeno
 * `completion` (es. 70%) delle sue piante è stato raccolto almeno una volta.
 * Completare l'area N assegna la chiave dell'area N+1, che si usa al cancello.
 */
export const HUB_HALF = 9;
export const AREAS = [
  { id: 1, name: 'Campo del Nonno', half: 30, plants: 70, regrowTime: 15, stock: 3, price: 2, completion: 0.7,
    soil: 0x7a5a3a, grass: 0x6f9a3c },
  { id: 2, name: 'Valle Bianca', half: 55, plants: 150, regrowTime: 20, stock: 4, price: 4, completion: 0.7,
    soil: 0x80603c, grass: 0x7aa043 },
  { id: 3, name: 'Piana del Sole', half: 85, plants: 260, regrowTime: 25, stock: 5, price: 7, completion: 0.7,
    soil: 0x8a663e, grass: 0x88a548 },
  { id: 4, name: 'Distesa Infinita', half: 120, plants: 400, regrowTime: 30, stock: 6, price: 12, completion: 0.75,
    soil: 0x93703f, grass: 0x95a84d },
];

export const START_MONEY = 0;
export const SAVE_SLOTS = 3;
