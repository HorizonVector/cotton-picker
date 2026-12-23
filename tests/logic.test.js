/**
 * Test della logica di gioco (nessun browser richiesto): `npm test`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, TOOLS, TOOL_MAX_LEVEL, TOTAL_COTTON, upgradeCost, UPGRADES, toolSpeed, COTTON_PRICE } from '../src/config/balance.js';
import { EventBus } from '../src/core/EventBus.js';
import { StateMachine, GameState } from '../src/core/StateMachine.js';
import { Backpack } from '../src/logic/Backpack.js';
import { FieldState, generatePlantPositions, areaIndexAt } from '../src/logic/FieldState.js';
import { GameSession } from '../src/logic/GameSession.js';
import { zoneAt, zoneIdAt, canStand, fieldHeight, territory, boundaryLines, gates, gateBetween, HUB, OUTSIDE } from '../src/logic/Territory.js';
import { SaveSystem, MemoryStorage } from '../src/logic/SaveSystem.js';
import { sanitizeSettings, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/logic/Settings.js';

const newSession = (seed = 42) => {
  const bus = new EventBus();
  const events = [];
  for (const t of ['harvest', 'backpackFull', 'sold', 'gateReady', 'areaUnlocked', 'fieldCompleted', 'upgradeBought', 'toolUpgraded'])
    bus.on(t, (p) => events.push([t, p]));
  return { s: GameSession.newGame(bus, seed), events, bus };
};

/** Raccoglie tutto il cotone dell'area `a` vendendo quando serve. */
function harvestArea(s, a, limit = Infinity) {
  const area = s.field.areas[a];
  for (let i = 0; i < area.count && s.collected < limit; i++) {
    while (area.stock[i] > 0 && s.collected < limit) {
      if (s.backpack.isFull(s.stats.capacity)) s.sell();
      s.harvestCycle([[a, i]]);
    }
  }
}

test('il campo è deterministico, fitto e con il numero di piante previsto', () => {
  AREAS.forEach((def, i) => {
    const a = generatePlantPositions(i, 123);
    const b = generatePlantPositions(i, 123);
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.equal(a.length / 2, def.plants, `area ${def.id}`);
    for (let k = 0; k < a.length; k += 2) assert.equal(areaIndexAt(a[k], a[k + 1]), i);
  });
  // Piante vicine: la maggior parte ha un vicino entro 1 m (campo fitto, senza radure).
  const p = generatePlantPositions(0, 5);
  let close = 0;
  for (let i = 0; i < p.length; i += 2) {
    for (let j = 0; j < p.length; j += 2) {
      if (i !== j && Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]) < 1) { close++; break; }
    }
  }
  assert.ok(close / (p.length / 2) > 0.9);
});

test('aree piene: 1.800 / 13.500 / 36.000 / 63.000 / 75.600 piante, 5 batuffoli ciascuna', () => {
  for (let i = 1; i < AREAS.length; i++) {
    assert.ok(AREAS[i].plants > AREAS[i - 1].plants);
  }
  assert.deepEqual(AREAS.map((a) => a.plants), [1800, 13500, 36000, 63000, 75600]);
  assert.ok(AREAS.every((a) => a.stock === 5));
  assert.equal(TOTAL_COTTON, 189900 * 5);
});

test('ricerca delle piante vicine con la griglia = ricerca esaustiva', () => {
  const f = new FieldState(9);
  for (const [x, z, r] of [[25, 25, 2.5], [-40, 5, 4], [0, -100, 3.2], [-120, 90, 6], [60, 30, 3]]) {
    const fast = [];
    f.forEachNear(x, z, r, (a, i) => fast.push(`${a}:${i}`));
    const slow = [];
    f.areas.forEach((area, a) => {
      for (let i = 0; i < area.count; i++)
        if (Math.hypot(area.positions[i * 2] - x, area.positions[i * 2 + 1] - z) <= r) slow.push(`${a}:${i}`);
    });
    assert.deepEqual(fast.sort(), slow.sort());
    assert.ok(slow.length > 0, `piante vicino a ${x},${z}`);
  }
});

test('lo zaino non supera mai la capienza e ogni batuffolo vale 0,25 $', () => {
  const bp = new Backpack();
  assert.equal(bp.add(15, 20), 15);
  assert.equal(bp.add(15, 20), 5);
  assert.ok(bp.isFull(20));
  assert.equal(bp.add(3, 20), 0);
  assert.equal(COTTON_PRICE, 0.25);
  assert.equal(bp.value(0), 5);
  assert.equal(bp.value(0.1), 5.5);
});

test('il cotone non ricresce: una pianta svuotata resta esaurita', () => {
  const f = new FieldState(1);
  const stock = AREAS[0].stock;
  assert.deepEqual(f.harvest(0, 0, 1), { taken: 1, depleted: false });
  assert.deepEqual(f.harvest(0, 0, 99), { taken: stock - 1, depleted: true });
  assert.ok(f.isDepleted(0, 0));
  assert.equal(f.harvest(0, 0, 1).taken, 0);
  assert.equal(f.collected, stock);
});

test('zaino pieno durante la raccolta: prende solo ciò che entra, il resto resta sulla pianta', () => {
  const { s, events } = newSession();
  s.backpack.add(s.stats.capacity - 1, s.stats.capacity);
  s.upgrades.levels.yield = 2; s._refreshStats(); // 3 per ciclo
  const r = s.harvestCycle([[0, 0]]);
  assert.equal(r.added, 1);
  assert.ok(r.full);
  assert.equal(s.field.areas[0].stock[0], AREAS[0].stock - 1);
  assert.ok(events.some(([t]) => t === 'backpackFull'));
  const r2 = s.harvestCycle([[0, 1]]);
  assert.ok(r2.blocked);
  assert.equal(s.field.areas[0].stock[1], AREAS[0].stock);
});

test('vendita, upgrade con costi crescenti e saldo insufficiente', () => {
  const { s } = newSession();
  s.harvestCycle([[0, 0]]);
  assert.equal(s.stats.harvestTime, 2.5);
  assert.equal(s.sell().value, 0.25);
  assert.equal(s.money, 0.25);
  assert.equal(s.buyUpgrade('capacity').reason, 'money');
  s.money = 10_000;
  const c0 = upgradeCost('capacity', 0), c1 = upgradeCost('capacity', 1);
  assert.ok(c1 > c0);
  assert.ok(s.buyUpgrade('capacity').ok);
  assert.equal(s.money, 10_000 - c0);
  assert.equal(s.stats.capacity, UPGRADES.capacity.value(1));
  s.upgrades.levels.capacity = UPGRADES.capacity.maxLevel;
  assert.equal(s.buyUpgrade('capacity').reason, 'max');
});

test('utensili: un utensile potenziato al massimo non supera mai il successivo', () => {
  for (let i = 1; i < TOOLS.length; i++) {
    assert.ok(toolSpeed(TOOLS[i - 1], TOOL_MAX_LEVEL) < toolSpeed(TOOLS[i], 0), TOOLS[i].id);
    assert.ok(TOOLS[i].speed > 1, 'ogni utensile è meglio delle mani');
  }
});

test('utensili: acquisto, equipaggiamento, potenziamento', () => {
  const { s } = newSession();
  const t0 = s.stats.harvestTime;
  assert.equal(s.buyTool('shears').reason, 'money');
  assert.equal(s.upgradeTool('shears').reason, 'notOwned');
  s.money = 5000;
  assert.ok(s.buyTool('shears').ok);
  assert.equal(s.toolbox.equipped, 'shears');
  const t1 = s.stats.harvestTime;
  assert.ok(t1 < t0);
  assert.ok(s.upgradeTool('shears').ok);
  assert.ok(s.stats.harvestTime < t1);
  for (let i = 1; i < TOOL_MAX_LEVEL; i++) s.upgradeTool('shears');
  assert.equal(s.upgradeTool('shears').reason, 'max');
  assert.ok(s.equipTool('hands').ok);
  assert.equal(s.stats.harvestTime, t0);
  assert.equal(s.equipTool('harvester').reason, 'notOwned');
});

test('il cotone raccolto si accumula e apre il cancello successivo', () => {
  const { s, events } = newSession();
  s.upgrades.levels.capacity = 10; s._refreshStats();
  const need = AREAS[1].unlockAt;
  assert.equal(s.openGate(2).reason, 'notEnough');
  harvestArea(s, 0, need - 1);
  assert.ok(!s.canOpen(2));
  assert.equal(s.gateProgress(2).collected, need - 1);
  harvestArea(s, 0, need);
  assert.ok(s.canOpen(2));
  assert.ok(events.some(([t, p]) => t === 'gateReady' && p.areaId === 2));
  assert.equal(s.openGate(3).reason, 'previousLocked');
  assert.ok(s.openGate(2).ok);
  assert.ok(s.isAreaUnlocked(1));
  assert.equal(s.openGate(2).reason, 'already');
});

test('non si raccoglie in aree bloccate', () => {
  const { s } = newSession();
  assert.equal(s.harvestCycle([[1, 0]]).added, 0);
});

test('percentuale globale e vittoria quando tutto il cotone è raccolto', () => {
  const { s, events } = newSession(3);
  assert.equal(s.field.total, TOTAL_COTTON);
  s.upgrades.levels.capacity = 15; s.upgrades.levels.yield = 2; s._refreshStats();
  for (let a = 0; a < AREAS.length; a++) {
    if (a > 0) assert.ok(s.openGate(AREAS[a].id).ok, `cancello ${a + 1}`);
    harvestArea(s, a);
  }
  assert.equal(s.globalProgress, 1);
  assert.ok(s.victory);
  assert.ok(events.some(([t]) => t === 'fieldCompleted'));
});

test('salvataggio/caricamento: round-trip completo e slot occupato', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(storage, 3);
  const { s, bus } = newSession(7);
  s.money = 500; s.buyTool('gloves'); s.upgradeTool('gloves'); s.buyUpgrade('radius');
  for (let k = 0; k < 5; k++) s.harvestCycle([[0, 3]]);
  s.player = { x: 4, y: 0, z: -12, yaw: 1.2, pitch: -0.3 };
  assert.ok(s.dirty);
  assert.ok(saves.save(1, s).ok);
  assert.ok(!s.dirty);
  assert.equal(saves.save(1, s).reason, 'occupied');
  assert.ok(saves.save(1, s, { overwrite: true }).ok);

  const { data, meta } = saves.load(1);
  assert.equal(meta.areaId, 1);
  const s2 = new GameSession(bus, JSON.parse(JSON.stringify(data)));
  assert.deepEqual(s2.serialize(), s.serialize());
  assert.equal(s2.toolbox.equipped, 'gloves');
  assert.equal(s2.toolbox.level('gloves'), 1);
  assert.ok(s2.field.isDepleted(0, 3));
  assert.equal(s2.collected, s.collected);
  assert.deepEqual(s2.player, s.player);
  const list = saves.list();
  assert.ok(!list[0].empty && list[1].empty);
});

test('slot corrotto, versione futura e versione vecchia vengono gestiti', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(storage, 3);
  storage.setItem(saves.key(2), '{non json');
  assert.equal(saves.load(2).error, 'corrupted');
  assert.ok(saves.list()[1].corrupted);
  storage.setItem(saves.key(3), JSON.stringify({ version: 999, data: {} }));
  assert.equal(saves.load(3).error, 'version');
  storage.setItem(saves.key(1), JSON.stringify({ version: 1, meta: {}, data: {} }));
  assert.equal(saves.load(1).error, 'oldVersion');
  assert.ok(saves.list()[0].outdated);
});

test('impostazioni: sanitizzazione e persistenza', () => {
  const st = new MemoryStorage();
  assert.deepEqual(loadSettings(st), { ...DEFAULT_SETTINGS });
  const bad = sanitizeSettings({ quality: 'ultra', fpsCap: 77, sensitivity: 99, vsync: 'si' });
  assert.equal(bad.quality, DEFAULT_SETTINGS.quality);
  assert.equal(bad.fpsCap, 60);
  assert.equal(bad.sensitivity, 3);
  assert.equal(bad.vsync, true);
  // Dimensione interfaccia (v0.7): limitata tra 75% e 140%.
  assert.equal(bad.uiScale, 1);
  assert.equal(sanitizeSettings({ uiScale: 9 }).uiScale, 1.4);
  assert.equal(sanitizeSettings({ uiScale: 0.1 }).uiScale, 0.75);
  saveSettings(st, { ...DEFAULT_SETTINGS, quality: 'high', sensitivity: 0.5 });
  assert.equal(loadSettings(st).quality, 'high');
  assert.equal(loadSettings(st).sensitivity, 0.5);
});

test('macchina a stati: solo transizioni permesse', () => {
  const sm = new StateMachine(null);
  sm.go(GameState.MainMenu);
  const warn = console.warn; console.warn = () => {};
  assert.equal(sm.go(GameState.Shop), false);
  console.warn = warn;
  assert.ok(sm.go(GameState.Playing));
  assert.ok(sm.go(GameState.SkillTree));
  assert.ok(sm.go(GameState.Playing));
  assert.ok(sm.go(GameState.Paused));
  assert.ok(sm.go(GameState.MainMenu));
});

test('territorio: piazza al centro, 5 zone confinanti, cancelli in catena', () => {
  assert.equal(zoneIdAt(0, 0), HUB);
  assert.equal(zoneIdAt(400, 0), OUTSIDE);
  const t = territory();
  // Zone proporzionate alle piante.
  t.zones.forEach((z, i) => {
    const perPlant = z.area / AREAS[i].plants;
    assert.ok(perPlant > 0.75 && perPlant < 1.1, `area ${i + 1}: ${perPlant}`);
  });
  // Due cancelli sulla piazza (Aree 1 e 3), gli altri tra un'area e la precedente.
  const G = gates();
  assert.equal(G.length, 5);
  assert.deepEqual(G.filter((g) => g.from === HUB).map((g) => g.area), [0, 2]);
  assert.deepEqual(G.filter((g) => g.from !== HUB).map((g) => [g.from, g.area]), [[0, 1], [2, 3], [3, 4]]);
  for (const g of G) {
    assert.equal(zoneIdAt(g.x - g.nx * 0.8, g.z - g.nz * 0.8), g.from, `cancello area ${g.area + 1}`);
    assert.equal(zoneIdAt(g.x + g.nx * 0.8, g.z + g.nz * 0.8), g.area, `cancello area ${g.area + 1}`);
  }
  const lines = boundaryLines();
  for (const g of G) assert.ok(lines.some((l) => l.a === Math.min(g.from, g.area) && l.b === Math.max(g.from, g.area)));
  let same = 0, n = 0;
  for (let x = -240; x <= 240; x += 7) for (let z = -240; z <= 240; z += 7) { n++; if (zoneAt(x, z) === zoneIdAt(x, z)) same++; }
  assert.ok(same / n > 0.99);
});

test('movimento: si passa da una zona all\'altra solo dal cancello aperto che le collega', () => {
  const open = new Set([0]);
  const isOpen = (a) => open.has(a);
  const g = gateBetween(0, 1); // Area 1 → Area 2
  const inside = (k) => [g.x + g.nx * k, g.z + g.nz * k];
  assert.ok(!canStand(...inside(0.4), 0, isOpen));
  open.add(1);
  assert.ok(canStand(...inside(0.4), 0, isOpen));
  // Lontano dal cancello la staccionata blocca.
  assert.ok(!canStand(g.x + g.nx * 0.3 + g.tx * 8, g.z + g.nz * 0.3 + g.tz * 8, 0, isOpen));
  // Dalla piazza non si entra direttamente nell'Area 2: nessun cancello tra le due.
  assert.equal(gateBetween(HUB, 1), null);
  // Area 1 aperta dall'inizio, dal varco sud della piazza.
  const g0 = gateBetween(HUB, 0);
  assert.ok(canStand(g0.x, g0.z + 0.4, HUB, isOpen));
});

test('colline: piazza piana, fuori il terreno sale e scende senza pendii ripidi', () => {
  assert.equal(fieldHeight(0, 0), 0);
  assert.equal(fieldHeight(18, -18), 0);
  let min = Infinity, max = -Infinity, steep = 0;
  for (let x = -210; x <= 210; x += 3) {
    for (let z = -210; z <= 210; z += 3) {
      const h = fieldHeight(x, z);
      min = Math.min(min, h); max = Math.max(max, h);
      const slope = Math.hypot(fieldHeight(x + 1, z) - h, fieldHeight(x, z + 1) - h);
      if (slope > 0.45) steep++;
    }
  }
  assert.ok(max > 3 && min < -1, `rilievo ${min}..${max}`);
  assert.ok(max < 12 && min > -8);
  assert.equal(steep, 0);
});
