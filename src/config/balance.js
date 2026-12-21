/**
 * balance.js – Tutti i numeri di bilanciamento del gioco in un unico posto.
 *
 * Modificare questi valori NON richiede di toccare la logica: upgrade, utensili
 * e aree leggono da qui. I moduli di logica sono "puri" (niente Three.js),
 * così il bilanciamento è testabile con `npm test`.
 */

/** Versione del formato di salvataggio. v2: niente ricrescita, cancelli a cotone raccolto. */
export const SAVE_VERSION = 2;

/** Ogni pezzo di cotone vale 1 $ al punto vendita (prima del bonus vendita). */
export const COTTON_PRICE = 1;

/** Statistiche di base del personaggio (livello 0, a mani nude). */
export const BASE_STATS = {
  capacity: 20,          // pezzi di cotone trasportabili
  harvestTime: 1.0,      // secondi per un ciclo di raccolta a mani nude
  yieldPerCycle: 1,      // pezzi ottenuti per ciclo
  radius: 2.5,           // metri: distanza massima di interazione
  sellBonus: 0,          // +% sul prezzo di vendita
  moveSpeed: 4.5,        // m/s camminando
};

/**
 * Upgrade del PERSONAGGIO (Menu Abilità → Personaggio).
 * Volutamente contenuti: il grosso della velocità arriva dagli utensili del chiosco,
 * così un personaggio potenziato non supera mai l'utensile successivo.
 * value(level) → valore della statistica · cost(level) → costo per salire di livello.
 */
export const UPGRADES = {
  capacity: {
    name: 'Capienza zaino',
    icon: '🎒',
    desc: 'Più pezzi di cotone nello zaino prima di dover vendere.',
    maxLevel: 10,
    baseCost: 15,
    growth: 1.45,
    value: (l) => BASE_STATS.capacity + l * 5,
    format: (v) => `${v} pezzi`,
  },
  harvestSpeed: {
    name: 'Mani svelte',
    icon: '⚡',
    desc: 'Riduce un po\' il tempo di ogni ciclo di raccolta (vale con qualsiasi utensile).',
    maxLevel: 5,
    baseCost: 30,
    growth: 1.7,
    value: (l) => BASE_STATS.harvestTime * (1 - 0.04 * l),
    format: (v) => `${v.toFixed(2)} s/ciclo base`,
  },
  yield: {
    name: 'Quantità per raccolta',
    icon: '☁️',
    desc: 'Pezzi di cotone in più a ogni ciclo di raccolta.',
    maxLevel: 2,
    baseCost: 250,
    growth: 3,
    value: (l) => BASE_STATS.yieldPerCycle + l,
    format: (v) => `${v} per ciclo`,
  },
  radius: {
    name: "Raggio d'interazione",
    icon: '📏',
    desc: 'Raccogli da un po\' più lontano.',
    maxLevel: 4,
    baseCost: 40,
    growth: 1.8,
    value: (l) => BASE_STATS.radius + l * 0.25,
    format: (v) => `${v.toFixed(2)} m`,
  },
  sellBonus: {
    name: 'Bonus valore vendita',
    icon: '💰',
    desc: 'Ogni pezzo venduto vale un po\' di più.',
    maxLevel: 5,
    baseCost: 60,
    growth: 1.8,
    value: (l) => BASE_STATS.sellBonus + l * 0.05,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  moveSpeed: {
    name: 'Passo svelto',
    icon: '👟',
    desc: 'Cammini più veloce tra i campi.',
    maxLevel: 5,
    baseCost: 35,
    growth: 1.7,
    value: (l) => BASE_STATS.moveSpeed * (1 + l * 0.05),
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
 * speed:     moltiplicatore di velocità appena comprato (divide il tempo di ciclo);
 * maxSpeed:  velocità al massimo potenziamento (Menu Abilità → Attrezzi).
 *            È sempre MINORE della velocità base dell'utensile successivo:
 *            potenziare non rende mai inutile il prossimo acquisto.
 * yieldBonus: pezzi extra per ciclo · radiusBonus: metri extra
 * multi:     piante raccolte insieme in un ciclo
 * upgradeCost: costo del primo potenziamento (poi cresce di ×1,6 a livello).
 */
export const TOOL_MAX_LEVEL = 5;
export const TOOLS = [
  { id: 'hands', name: 'Mani nude', price: 0, speed: 1.0, maxSpeed: 1.12, yieldBonus: 0, radiusBonus: 0, multi: 1,
    upgradeCost: 10, desc: 'Si parte da qui. Lente e delicate.', color: 0xe0ac69 },
  { id: 'gloves', name: 'Guanti da lavoro', price: 45, speed: 1.15, maxSpeed: 1.32, yieldBonus: 0, radiusBonus: 0, multi: 1,
    upgradeCost: 25, desc: 'Presa sicura sui batuffoli.', color: 0xc8a165 },
  { id: 'shears', name: 'Cesoie', price: 220, speed: 1.35, maxSpeed: 1.6, yieldBonus: 1, radiusBonus: 0.25, multi: 1,
    upgradeCost: 80, desc: 'Taglio netto: +1 pezzo per ciclo.', color: 0xb0b8c0 },
  { id: 'picker', name: 'Raccoglitore rapido', price: 900, speed: 1.65, maxSpeed: 1.95, yieldBonus: 1, radiusBonus: 0.5, multi: 2,
    upgradeCost: 250, desc: 'Pinza a molla: raccoglie 2 piante insieme.', color: 0xe0462f },
  { id: 'harvester', name: 'Aspiracotone a zaino', price: 3500, speed: 2.0, maxSpeed: 2.5, yieldBonus: 2, radiusBonus: 0.75, multi: 3,
    upgradeCost: 700, desc: 'Il sogno di ogni raccoglitore: 3 piante per ciclo.', color: 0x2f7de0 },
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** Velocità dell'utensile al livello di potenziamento `level` (interpolazione lineare). */
export function toolSpeed(tool, level) {
  return tool.speed + ((tool.maxSpeed - tool.speed) * level) / TOOL_MAX_LEVEL;
}

export function toolUpgradeCost(tool, level) {
  return Math.round(tool.upgradeCost * Math.pow(1.6, level));
}

/**
 * Aree del campo: anelli quadrati concentrici attorno all'hub centrale.
 * L'area i occupa la fascia tra `half` dell'area precedente (o HUB_HALF) e il proprio `half`.
 * plants: numero di piante (circa il triplo della prima versione);
 * stock:  batuffoli per pianta (il cotone NON ricresce: pianta vuota = pianta sparita).
 *
 * CRITERIO DI SBLOCCO (esplicito): il cotone raccolto si accumula. Il cancello
 * dell'area N+1 si apre quando il cotone raccolto in totale raggiunge `unlockAt`,
 * cioè il 70% di tutto il cotone presente nelle aree 1..N. Il progresso si legge
 * sul cartello del cancello.
 */
export const HUB_HALF = 10;
export const AREA_DEFS = [
  { id: 1, name: 'Campo del Nonno', half: 26, plants: 210, stock: 3 },
  { id: 2, name: 'Valle Bianca', half: 44, plants: 450, stock: 4 },
  { id: 3, name: 'Piana del Sole', half: 64, plants: 780, stock: 5 },
  { id: 4, name: 'Distesa Infinita', half: 88, plants: 1200, stock: 6 },
];
export const UNLOCK_RATIO = 0.7;

export const AREAS = AREA_DEFS.map((a, i) => {
  const before = AREA_DEFS.slice(0, i).reduce((s, x) => s + x.plants * x.stock, 0);
  return { ...a, cotton: a.plants * a.stock, unlockAt: i === 0 ? 0 : Math.floor(before * UNLOCK_RATIO) };
});

export const TOTAL_COTTON = AREAS.reduce((s, a) => s + a.cotton, 0);
export const START_MONEY = 0;
export const SAVE_SLOTS = 3;
