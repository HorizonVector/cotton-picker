/**
 * Test della logica di gioco (nessun browser richiesto): `npm test`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, upgradeCost, UPGRADES } from '../src/config/balance.js';
import { EventBus } from '../src/core/EventBus.js';
import { StateMachine, GameState } from '../src/core/StateMachine.js';
import { Backpack } from '../src/logic/Backpack.js';
import { FieldState, generatePlantPositions, areaIndexAt } from '../src/logic/FieldState.js';
import { GameSession } from '../src/logic/GameSession.js';
import { SaveSystem, MemoryStorage } from '../src/logic/SaveSystem.js';
import { sanitizeSettings, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/logic/Settings.js';

const newSession = (seed = 42) => {
  const bus = new EventBus();
  const events = [];
  for (const t of ['harvest', 'backpackFull', 'sold', 'keyEarned', 'areaUnlocked', 'fieldCompleted', 'upgradeBought'])
    bus.on(t, (p) => events.push([t, p]));
  return { s: GameSession.newGame(bus, seed), events, bus };
};

test('il campo è deterministico dal seme e ogni area ha il numero di piante previsto', () => {
  AREAS.forEach((def, i) => {
    const a = generatePlantPositions(i, 123);
    const b = generatePlantPositions(i, 123);
    assert.deepEqual(Array.from(a), Array.from(b));
    assert.equal(a.length / 2, def.plants, `area ${def.id}`);
    for (let k = 0; k < a.length; k += 2) assert.equal(areaIndexAt(a[k], a[k + 1]), i);
  });
});

test('le aree sono progressivamente più grandi', () => {
  for (let i = 1; i < AREAS.length; i++) {
    assert.ok(AREAS[i].half > AREAS[i - 1].half);
    assert.ok(AREAS[i].plants > AREAS[i - 1].plants);
  }
});

test('lo zaino non supera mai la capienza', () => {
  const bp = new Backpack();
  assert.equal(bp.add(1, 15, 20), 15);
  assert.equal(bp.add(2, 15, 20), 5);
  assert.equal(bp.total, 20);
  assert.ok(bp.isFull(20));
  assert.equal(bp.add(1, 3, 20), 0);
  assert.equal(bp.value(0), 15 * 2 + 5 * 4);
});

test('raccolta: stock, cooldown di ricrescita e ricrescita', () => {
  const f = new FieldState(1);
  const stock = AREAS[0].stock;
  assert.equal(f.harvest(0, 0, 1), 1);
  assert.equal(f.areas[0].stock[0], stock - 1);
  assert.equal(f.harvest(0, 0, 99), stock - 1);
  assert.equal(f.areas[0].regrow[0], AREAS[0].regrowTime);
  assert.equal(f.harvest(0, 0, 1), 0, 'pianta vuota');
  const regrown = f.update(AREAS[0].regrowTime + 0.01);
  assert.deepEqual(regrown, [[0, 0]]);
  assert.equal(f.areas[0].stock[0], stock);
});

test('zaino pieno durante la raccolta: prende solo ciò che entra, il resto resta sulla pianta', () => {
  const { s, events } = newSession();
  s.backpack.add(1, s.stats.capacity - 1, s.stats.capacity); // manca 1 posto
  s.upgrades.levels.yield = 2; s._refreshStats();            // 3 per ciclo
  const r = s.harvestCycle([[0, 0]]);
  assert.equal(r.added, 1);
  assert.ok(r.full);
  assert.equal(s.field.areas[0].stock[0], AREAS[0].stock - 1);
  assert.ok(events.some(([t]) => t === 'backpackFull'));
  const r2 = s.harvestCycle([[0, 1]]);
  assert.ok(r2.blocked);
  assert.equal(s.field.areas[0].stock[1], AREAS[0].stock, 'pianta intatta se lo zaino è pieno');
});

test('vendita, upgrade con costi crescenti e saldo insufficiente', () => {
  const { s } = newSession();
  s.harvestCycle([[0, 0]]);
  const sold = s.sell();
  assert.equal(sold.units, 1);
  assert.equal(s.money, AREAS[0].price);
  assert.equal(s.backpack.total, 0);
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

test('utensili: acquisto, equipaggiamento e impatto sulle statistiche', () => {
  const { s } = newSession();
  const t0 = s.stats.harvestTime;
  assert.equal(s.buyTool('shears').reason, 'money');
  s.money = 1000;
  assert.ok(s.buyTool('shears').ok);
  assert.equal(s.toolbox.equipped, 'shears');
  assert.ok(s.stats.harvestTime < t0);
  assert.equal(s.stats.yieldPerCycle, 2);
  assert.equal(s.buyTool('shears').reason, 'owned');
  assert.ok(s.equipTool('hands').ok);
  assert.equal(s.stats.harvestTime, t0);
  assert.equal(s.equipTool('harvester').reason, 'notOwned');
});

test('completare un area assegna la chiave; la chiave sblocca il cancello', () => {
  const { s, events } = newSession();
  s.upgrades.levels.capacity = 15; s._refreshStats();
  assert.equal(s.useKey(2).reason, 'noKey');
  const need = Math.ceil(AREAS[0].plants * AREAS[0].completion);
  for (let i = 0; i < need; i++) {
    s.harvestCycle([[0, i]]);
    if (s.backpack.total > 100) s.sell();
  }
  assert.ok(s.keys.has(2));
  assert.ok(events.some(([t, p]) => t === 'keyEarned' && p.areaId === 2));
  assert.equal(s.useKey(3).reason, 'previousLocked');
  assert.ok(s.useKey(2).ok);
  assert.ok(s.unlocked.has(2));
  assert.equal(s.boundsHalf, AREAS[1].half);
  assert.ok(!s.keys.has(2), 'la chiave viene consumata');
});

test('non si raccoglie in aree bloccate', () => {
  const { s } = newSession();
  assert.equal(s.harvestCycle([[1, 0]]).added, 0);
});

test('salvataggio/caricamento: round-trip completo e slot occupato', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(storage, 3);
  const { s, bus } = newSession(7);
  s.money = 500; s.buyTool('gloves'); s.buyUpgrade('radius');
  s.harvestCycle([[0, 3]]); s.harvestCycle([[0, 3]]);
  s.player = { x: 4, y: 0, z: -12, yaw: 1.2, pitch: -0.3 };
  s.update(2);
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
  assert.deepEqual(s2.player, s.player);

  const list = saves.list();
  assert.equal(list.length, 3);
  assert.ok(!list[0].empty && list[1].empty);
});

test('slot corrotto e versione futura vengono gestiti', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(storage, 3);
  storage.setItem(saves.key(2), '{non json');
  assert.equal(saves.load(2).error, 'corrupted');
  assert.ok(saves.list()[1].corrupted);
  storage.setItem(saves.key(3), JSON.stringify({ version: 999, data: {} }));
  assert.equal(saves.load(3).error, 'version');
  assert.equal(saves.load(1).error, 'empty');
});

test('impostazioni: sanitizzazione e persistenza', () => {
  const st = new MemoryStorage();
  assert.deepEqual(loadSettings(st), { ...DEFAULT_SETTINGS });
  const bad = sanitizeSettings({ quality: 'ultra', fpsCap: 77, sensitivity: 99, vsync: 'si' });
  assert.equal(bad.quality, 'medium');
  assert.equal(bad.fpsCap, 60);
  assert.equal(bad.sensitivity, 3);
  assert.equal(bad.vsync, true);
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
