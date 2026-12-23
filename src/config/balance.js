/**
 * balance.js – Tutti i numeri di bilanciamento del gioco in un unico posto.
 *
 * Modificare questi valori NON richiede di toccare la logica: upgrade, utensili
 * e aree leggono da qui. I moduli di logica sono "puri" (niente Three.js),
 * così il bilanciamento è testabile con `npm test`.
 */

/** Versione del formato di salvataggio. v3: campo pieno (5 batuffoli a pianta), 0,25 $ a batuffolo. */
export const SAVE_VERSION = 3;

/** Numero con la virgola decimale italiana. */
const it = (v, d = 2) => v.toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Ogni batuffolo di cotone vale 0,25 $ al punto vendita (prima del bonus vendita). */
export const COTTON_PRICE = 0.25;

/** Statistiche di base del personaggio (livello 0, a mani nude). */
export const BASE_STATS = {
  capacity: 20,          // batuffoli trasportabili
  harvestTime: 2.5,      // secondi per raccogliere un batuffolo a mani nude
  yieldPerCycle: 1,      // batuffoli ottenuti per ciclo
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
    desc: 'Più batuffoli nello zaino prima di dover vendere.',
    maxLevel: 15,
    baseCost: 4,
    growth: 1.42,
    value: (l) => BASE_STATS.capacity + l * 10,
    format: (v) => `${v} batuffoli`,
  },
  harvestSpeed: {
    name: 'Mani svelte',
    icon: '⚡',
    desc: 'Riduce un po\' il tempo di ogni ciclo di raccolta (vale con qualsiasi utensile).',
    maxLevel: 5,
    baseCost: 8,
    growth: 1.9,
    value: (l) => BASE_STATS.harvestTime * (1 - 0.04 * l),
    format: (v) => `${it(v)} s/batuffolo`,
  },
  yield: {
    name: 'Quantità per raccolta',
    icon: '☁️',
    desc: 'Batuffoli in più a ogni ciclo di raccolta.',
    maxLevel: 2,
    baseCost: 400,
    growth: 6,
    value: (l) => BASE_STATS.yieldPerCycle + l,
    format: (v) => `${v} per ciclo`,
  },
  radius: {
    name: "Raggio d'interazione",
    icon: '📏',
    desc: 'Raccogli da un po\' più lontano.',
    maxLevel: 4,
    baseCost: 15,
    growth: 2.2,
    value: (l) => BASE_STATS.radius + l * 0.25,
    format: (v) => `${it(v)} m`,
  },
  sellBonus: {
    name: 'Bonus valore vendita',
    icon: '💰',
    desc: 'Ogni batuffolo venduto vale un po\' di più.',
    maxLevel: 5,
    baseCost: 30,
    growth: 2.2,
    value: (l) => BASE_STATS.sellBonus + l * 0.05,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  moveSpeed: {
    name: 'Passo svelto',
    icon: '👟',
    desc: 'Cammini più veloce tra i campi.',
    maxLevel: 5,
    baseCost: 10,
    growth: 1.9,
    value: (l) => BASE_STATS.moveSpeed * (1 + l * 0.05),
    format: (v) => `${it(v, 1)} m/s`,
  },
};

/** Costo per passare dal livello `level` al successivo. */
export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  return roundPrice(u.baseCost * Math.pow(u.growth, level));
}

/** Prezzi "puliti": interi sopra i 10 $, multipli di 0,25 $ sotto. */
export function roundPrice(v) {
  return v >= 10 ? Math.round(v) : Math.max(0.25, Math.round(v * 4) / 4);
}

/**
 * Utensili del chiosco centrale. Se ne equipaggia uno alla volta.
 * speed:     moltiplicatore di velocità appena comprato (divide il tempo di ciclo);
 * maxSpeed:  velocità al massimo potenziamento (Menu Abilità → Attrezzi).
 *            È sempre MINORE della velocità base dell'utensile successivo:
 *            potenziare non rende mai inutile il prossimo acquisto.
 * yieldBonus: batuffoli extra per ciclo · radiusBonus: metri extra
 * multi:     piante raccolte insieme in un ciclo
 * upgradeCost: costo del primo potenziamento (poi cresce di ×1,6 a livello).
 */
export const TOOL_MAX_LEVEL = 5;
export const TOOLS = [
  { id: 'hands', name: 'Mani nude', price: 0, speed: 1.0, maxSpeed: 1.12, yieldBonus: 0, radiusBonus: 0, multi: 1, capacityBonus: 0,
    upgradeCost: 3, desc: 'Si parte da qui. Lente e delicate.', color: 0xe0ac69 },
  { id: 'gloves', name: 'Guanti da lavoro', price: 25, speed: 1.15, maxSpeed: 1.32, yieldBonus: 0, radiusBonus: 0, multi: 1, capacityBonus: 0,
    upgradeCost: 8, desc: 'Presa sicura sui batuffoli.', color: 0xc8a165 },
  { id: 'shears', name: 'Cesoie', price: 150, speed: 1.35, maxSpeed: 1.6, yieldBonus: 1, radiusBonus: 0.25, multi: 1, capacityBonus: 20,
    upgradeCost: 40, desc: 'Taglio netto: +1 batuffolo per ciclo. Con sacca da 20.', color: 0xb0b8c0 },
  { id: 'picker', name: 'Raccoglitore rapido', price: 1200, speed: 1.65, maxSpeed: 1.95, yieldBonus: 1, radiusBonus: 0.5, multi: 3, capacityBonus: 80,
    upgradeCost: 250, desc: 'Pinza a molla: lavora 3 piante insieme. Sacca da 80.', color: 0xe0462f },
  { id: 'harvester', name: 'Aspiracotone a zaino', price: 9000, speed: 2.0, maxSpeed: 2.5, yieldBonus: 2, radiusBonus: 1.0, multi: 6, capacityBonus: 250,
    upgradeCost: 1500, desc: 'Il sogno di ogni raccoglitore: 6 piante per ciclo, serbatoio da 250.', color: 0x2f7de0 },
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

/** Velocità dell'utensile al livello di potenziamento `level` (interpolazione lineare). */
export function toolSpeed(tool, level) {
  return tool.speed + ((tool.maxSpeed - tool.speed) * level) / TOOL_MAX_LEVEL;
}

export function toolUpgradeCost(tool, level) {
  return roundPrice(tool.upgradeCost * Math.pow(1.6, level));
}

/**
 * Aree del campo (v0.6): zone confinanti di un unico territorio dal contorno
 * irregolare, attorno alla piazza centrale (forma in logic/Territory.js).
 * Ogni area ha un solo cancello, sul lato della piazza.
 * plants: numero di piante, sparse in modo naturale su tutta la zona;
 * stock:  batuffoli per pianta (il cotone NON ricresce: pianta vuota = pianta sparita).
 *
 * CRITERIO DI SBLOCCO (esplicito): il cotone raccolto si accumula. Il cancello
 * dell'area N+1 si apre quando il cotone raccolto in totale raggiunge `unlockAt`,
 * cioè il 70% di tutto il cotone presente nelle aree 1..N. Il progresso si legge
 * sul cartello del cancello.
 */
export const HUB_HALF = 19; // v0.5: piazza molto più grande, con la grande quercia al centro
export const AREA_DEFS = [
  { id: 1, name: 'Campo del Nonno', plants: 1800, stock: 5 },
  { id: 2, name: 'Valle Bianca', plants: 13500, stock: 5 },
  { id: 3, name: 'Piana del Sole', plants: 36000, stock: 5 },
  { id: 4, name: 'Distesa Infinita', plants: 63000, stock: 5 },
  { id: 5, name: 'Colle dei Venti', plants: 75600, stock: 5 }, // v0.7: +20% rispetto all'Area 4
];
export const UNLOCK_RATIO = 0.7;

export const AREAS = AREA_DEFS.map((a, i) => {
  const before = AREA_DEFS.slice(0, i).reduce((s, x) => s + x.plants * x.stock, 0);
  return { ...a, cotton: a.plants * a.stock, unlockAt: i === 0 ? 0 : Math.floor(before * UNLOCK_RATIO) };
});

export const TOTAL_COTTON = AREAS.reduce((s, a) => s + a.cotton, 0);
export const START_MONEY = 0;
export const SAVE_SLOTS = 3;
