/**
 * Game – orchestratore. Collega tra loro:
 *   logica (GameSession, SaveSystem, Settings) ⇄ mondo 3D (World, FieldView, Fences...)
 *   ⇄ UI (menu, HUD) tramite StateMachine ed EventBus.
 *
 * Stati: MainMenu → Playing ⇄ Paused / SkillTree / Shop / Map → MainMenu.
 *  - MainMenu:  camera panoramica sul campo, nessuna partita attiva.
 *  - Playing:   controllo del giocatore, Pointer Lock attivo.
 *  - Paused:    simulazione FERMA (anche la ricrescita), menu di pausa.
 *  - SkillTree: menu abilità; il mondo continua (animazioni) ma giocatore e camera sono bloccati.
 *  - Shop:      chiosco attrezzi; come SkillTree.
 *  - Map:       mappa del territorio (M); come SkillTree.
 */
import * as THREE from 'three';
import { EventBus } from './core/EventBus.js';
import { StateMachine, GameState } from './core/StateMachine.js';
import { GameSession, SPAWN } from './logic/GameSession.js';
import { zoneIdAt, canStand, fieldHeight, OUTSIDE, HUB } from './logic/Territory.js';
import { SaveSystem, defaultStorage } from './logic/SaveSystem.js';
import { loadSettings, saveSettings } from './logic/Settings.js';
import { AREAS } from './config/balance.js';
import { Renderer, QUALITY_PRESETS } from './engine/Renderer.js';
import { GameLoop } from './engine/GameLoop.js';
import { Input } from './engine/Input.js';
import { Audio } from './engine/Audio.js';
import { World } from './world/World.js';
import { FieldView } from './world/FieldView.js';
import { Fences } from './world/Fences.js';
import { Particles } from './world/Particles.js';
import { PlayerController } from './world/PlayerController.js';
import { ToolViewModel } from './world/ToolViewModel.js';
import { Interaction } from './world/Interaction.js';
import { MapScreen } from './ui/MapScreen.js';
import { UIManager } from './ui/UIManager.js';
import { HUD } from './ui/HUD.js';
import { createMainMenu, createPauseMenu } from './ui/Menus.js';
import { MenuBackground } from './ui/MenuBackground.js';
import { SUNSET_TIME } from './logic/DayTime.js';
import { createSettingsScreen } from './ui/SettingsPanel.js';
import { createSlotsScreen } from './ui/SaveSlotsPanel.js';
import { SkillMenu } from './ui/SkillMenu.js';
import { ShopMenu } from './ui/ShopMenu.js';
import { fmtMoney } from './ui/dom.js';

const PREVIEW_SEED = 20261220;

export class Game {
  constructor(canvas, uiRoot) {
    this.bus = new EventBus();
    this.storage = defaultStorage();
    this.settings = loadSettings(this.storage);
    this.saves = new SaveSystem(this.storage);

    // --- Motore ---
    this.renderer = new Renderer(canvas);
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 2500);
    this.renderer.onResize = (aspect) => {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    };
    this.input = new Input(canvas);
    this.audio = new Audio();

    // --- Mondo ---
    this.world = new World();
    this.world.scene.add(this.camera); // necessario per vedere l'utensile figlio della camera
    this.fences = new Fences(this.world.scene);
    this.particles = new Particles(this.world.scene);
    this.player = new PlayerController(this.camera, this.input);
    this.player.groundAt = fieldHeight;
    this.viewModel = new ToolViewModel(this.camera);

    // --- UI ---
    this.ui = new UIManager(uiRoot, this.audio);
    this.menuBg = new MenuBackground();
    this.hud = new HUD(uiRoot);

    // --- Sessione (null finché non si avvia/carica una partita) ---
    this.session = null;
    this.fieldView = null;
    this.interaction = null;
    this.isPreview = false;
    this.time = 0;
    this.menuAngle = 0;
    this.menuTime = 0.3;
    this.camShake = 0;
    this.pausedAt = 0;

    this.sm = new StateMachine(this.bus);
    this._registerStates();
    this._bindInput();
    this._bindEvents();

    this.loop = new GameLoop((dt) => this._tick(dt));
    this.applySettings(this.settings);
    // Chi apre la pagina interagisce subito con il menu: sblocchiamo l'audio al primo gesto.
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: true });
    window.addEventListener('keydown', () => this.audio.unlock(), { once: true });
    // Avviso del browser se si chiude la scheda con modifiche non salvate.
    window.addEventListener('beforeunload', (e) => {
      if (this.session && !this.isPreview && this.session.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  start() {
    this.sm.go(GameState.MainMenu);
    this.loop.start();
  }

  // ======================================================================
  // Impostazioni
  // ======================================================================
  applySettings(s) {
    this.settings = s;
    this.renderer.apply(s, this.world, this.camera);
    this.fieldView?.setQuality(QUALITY_PRESETS[s.quality]);
    this.loop.configure({ vsync: s.vsync, fpsCap: s.fpsCap });
    this.player.sensitivity = s.sensitivity;
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.renderer.toneMappingExposure = 1 + s.brightness;
    this.player.invertY = s.invertY;
    this.audio.setVolume(s.volume);
    saveSettings(this.storage, s);
  }

  _openSettings(back) {
    this.ui.show(createSettingsScreen({
      settings: this.settings,
      onChange: (s) => this.applySettings(s),
      onBack: back,
    }));
    this.subScreen = back;
  }

  // ======================================================================
  // Sessioni di gioco
  // ======================================================================
  _setSession(session, preview = false) {
    this.fieldView?.dispose();
    this.session = session;
    this.isPreview = preview;
    const preset = QUALITY_PRESETS[this.settings.quality];
    this.fieldView = new FieldView(this.world.scene, session.field);
    this.fieldView.setQuality(preset);
    this.fieldView.onVanishStart = (d) => this.particles.puff(new THREE.Vector3(d.x, (d.y || 0) + 0.5, d.z), 12);
    this.world.setField(session.field, preset.groundTexture);
    this.fences.sync(session);
    this.interaction = new Interaction({ camera: this.camera, session, fieldView: this.fieldView, fences: this.fences });
    if (!preview) {
      // Salvataggi vecchi: se la posizione è fuori dal territorio o in un'area
      // chiusa (le aree hanno cambiato forma) si riparte dalla piazza.
      const z = zoneIdAt(session.player.x, session.player.z);
      if (z === OUTSIDE || (z !== HUB && !session.isAreaUnlocked(z))) session.player = { ...SPAWN };
      this.player.setState(session.player);
      this.viewModel.equip(session.toolbox.equipped);
    }
  }

  _showPreview() {
    // Campo dimostrativo dietro al menu principale (nessun evento collegato).
    this._setSession(GameSession.newGame(null, PREVIEW_SEED), true);
  }

  newGame() {
    this._setSession(GameSession.newGame(this.bus));
    this.sm.go(GameState.Playing);
    this.ui.toast('Benvenuto nel Campo del Nonno! Raccogli il cotone e vendilo al centro.', { duration: 4500 });
  }

  loadSlot(slot) {
    const res = this.saves.load(slot);
    if (res.error) {
      const msg = {
        empty: 'Lo slot è vuoto.', corrupted: 'Salvataggio danneggiato.',
        version: 'Salvataggio di una versione più recente del gioco.',
        oldVersion: 'Salvataggio di una versione precedente del gioco (campo diverso): non è compatibile, inizia una nuova partita.',
      };
      this.ui.toast(msg[res.error] || 'Impossibile caricare.', { type: 'error' });
      return;
    }
    try {
      const session = new GameSession(this.bus, res.data);
      session.dirty = false;
      this._setSession(session);
      this.lastSlot = slot;
      this.sm.go(GameState.Playing);
      this.ui.toast(`Partita caricata (slot ${slot})`);
    } catch (err) {
      console.error(err);
      this.ui.toast('Errore nel caricamento del salvataggio.', { type: 'error' });
      this._showPreview();
    }
  }

  async saveSlot(slot) {
    const s = this.session;
    s.player = this.player.getState();
    let res = this.saves.save(slot, s);
    if (res.reason === 'occupied') {
      const ok = await this.ui.confirm(`Lo slot ${slot} contiene già un salvataggio. Vuoi sovrascriverlo?`, { ok: 'Sovrascrivi', danger: true });
      if (!ok) return false;
      res = this.saves.save(slot, s, { overwrite: true });
    }
    if (res.ok) {
      this.lastSlot = slot;
      this.ui.toast(`💾 Partita salvata nello slot ${slot}`);
      return true;
    }
    this.ui.toast(res.reason === 'storage' ? 'Spazio di archiviazione esaurito: impossibile salvare.' : 'Salvataggio non riuscito.', { type: 'error' });
    return false;
  }

  async backToMainMenu() {
    if (this.session?.dirty) {
      const ok = await this.ui.confirm('Hai modifiche non salvate. Tornare al menu principale senza salvare?', { ok: 'Esci senza salvare', danger: true });
      if (!ok) return;
    }
    this.sm.go(GameState.MainMenu);
  }

  // ======================================================================
  // Stati
  // ======================================================================
  _registerStates() {
    const S = GameState;
    this.sm.register(S.MainMenu, {
      enter: () => {
        this.input.unlock();
        this.input.reset();
        this.hud.show(false);
        this.viewModel.root.visible = false;
        this.particles.pool.forEach((p) => { p.life = 0; p.mesh.visible = false; });
        this._showPreview(); // ricarica pulita: la sessione precedente viene scartata
        document.body.classList.add('in-menu');
        this.menuBg.start();
        this._showMainMenu();
      },
      exit: () => {
        document.body.classList.remove('in-menu');
        this.menuBg.stop();
      },
      update: (dt) => {
        this.menuAngle += dt * 0.04;
        const r = 34;
        this.camera.position.set(Math.cos(this.menuAngle) * r, 9, Math.sin(this.menuAngle) * r);
        this.camera.lookAt(0, 2, 0);
        this.world.followPlayer(this.camera.position);
      },
    });

    this.sm.register(S.Playing, {
      enter: () => {
        this.ui.hide();
        this.subScreen = null;
        this.hud.show(true);
        this.viewModel.root.visible = true;
        this.input.reset();
        this.input.lock();
      },
      update: (dt) => this._updatePlaying(dt),
    });

    this.sm.register(S.Paused, {
      enter: () => {
        this.input.unlock();
        this.pausedAt = performance.now();
        this._showPauseMenu();
      },
    });

    this.sm.register(S.SkillTree, {
      enter: () => {
        this.input.unlock();
        this.skillMenu = new SkillMenu({
          session: this.session,
          onBuy: (id) => this.session.buyUpgrade(id),
          onUpgradeTool: (id) => this.session.upgradeTool(id),
          onClose: () => this.sm.go(GameState.Playing),
        });
        this.ui.show(this.skillMenu.el);
      },
      update: (dt) => this._updateWorldOnly(dt),
      exit: () => { this.skillMenu = null; },
    });

    this.sm.register(S.Map, {
      enter: () => {
        this.input.unlock();
        this.mapScreen = new MapScreen({ session: this.session, player: this.player, onClose: () => this.sm.go(GameState.Playing) });
        this.ui.show(this.mapScreen.el);
      },
      update: (dt) => this._updateWorldOnly(dt),
      exit: () => { this.mapScreen = null; },
    });

    this.sm.register(S.Shop, {
      enter: () => {
        this.input.unlock();
        this.shopMenu = new ShopMenu({
          session: this.session,
          onBuy: (id) => this.session.buyTool(id),
          onEquip: (id) => this.session.equipTool(id),
          onClose: () => this.sm.go(GameState.Playing),
        });
        this.ui.show(this.shopMenu.el);
      },
      update: (dt) => this._updateWorldOnly(dt),
      exit: () => { this.shopMenu = null; },
    });
  }

  _showMainMenu() {
    this.subScreen = null;
    const slots = this.saves.list();
    this.ui.show(createMainMenu({
      hasSaves: slots.some((s) => !s.empty),
      onNew: () => this.newGame(),
      onLoad: () => this._showSlots('load', () => this._showMainMenu()),
      onSettings: () => this._openSettings(() => this._showMainMenu()),
      // Solo nel programma per PC (Electron): chiude la finestra.
      onQuit: window.desktop ? () => window.desktop.quit() : null,
    }));
  }

  _showPauseMenu() {
    this.subScreen = null;
    this.ui.show(createPauseMenu({
      dirty: this.session.dirty,
      onResume: () => this.sm.go(GameState.Playing),
      onSave: () => this._showSlots('save', () => this._showPauseMenu()),
      onSettings: () => this._openSettings(() => this._showPauseMenu()),
      onMainMenu: () => this.backToMainMenu(),
    }));
  }

  _showSlots(mode, back) {
    const render = () => {
      this.ui.show(createSlotsScreen({
        mode,
        slots: this.saves.list(),
        onBack: back,
        onPick: async (s) => {
          if (mode === 'load') this.loadSlot(s.slot);
          else if (await this.saveSlot(s.slot)) back();
        },
        onDelete: async (s) => {
          if (await this.ui.confirm(`Eliminare definitivamente il salvataggio nello slot ${s.slot}?`, { ok: 'Elimina', danger: true })) {
            this.saves.delete(s.slot);
            render();
          }
        },
      }));
      this.subScreen = back;
    };
    render();
  }

  // ======================================================================
  // Input
  // ======================================================================
  _bindInput() {
    const S = GameState;
    this.input.onKey('Escape', (e) => {
      if (e.defaultPrevented || this.ui.modalOpen) return;
      switch (this.sm.current) {
        case S.Playing: this.sm.go(S.Paused); break;
        case S.Paused:
          if (this.subScreen) this.subScreen();
          // Ignora l'ESC che ha appena causato la pausa (alcuni browser lo inviano dopo l'uscita dal Pointer Lock).
          else if (performance.now() - this.pausedAt > 250) this.sm.go(S.Playing);
          break;
        case S.SkillTree:
        case S.Map:
        case S.Shop: this.sm.go(S.Playing); break;
        case S.MainMenu: if (this.subScreen) this.subScreen(); break;
      }
    });

    this.input.onKey('Tab', (e) => {
      if (e.defaultPrevented || this.ui.modalOpen) return;
      if (this.sm.is(S.Playing)) this.sm.go(S.SkillTree);
      else if (this.sm.is(S.SkillTree)) this.sm.go(S.Playing);
    });

    this.input.onKey('KeyM', (e) => {
      if (e.defaultPrevented || this.ui.modalOpen) return;
      if (this.sm.is(S.Playing)) this.sm.go(S.Map);
      else if (this.sm.is(S.Map)) this.sm.go(S.Playing);
    });

    this.input.onKey('KeyE', () => {
      if (!this.sm.is(S.Playing) || !this.interaction) return;
      const p = this.interaction.prompt;
      if (!p) return;
      if (p.kind === 'sell') {
        if (this.session.backpack.total === 0) {
          this.ui.toast('Lo zaino è vuoto: raccogli prima un po\' di cotone!');
          this.audio.error();
        } else this.session.sell();
      } else if (p.kind === 'kiosk') {
        this.sm.go(S.Shop);
      } else if (p.kind === 'gate') {
        this.session.openGate(p.areaId);
      } else if (p.kind === 'gateLocked') {
        this.audio.error();
      }
    });

    // Il browser ha rilasciato il Pointer Lock (ESC, cambio finestra...): pausa.
    this.input.onLockLost = () => {
      if (this.sm.is(S.Playing)) this.sm.go(S.Paused);
    };
    // Click sul canvas durante il gioco senza Pointer Lock: riprova a bloccarlo.
    // Nessun messaggio a schermo: qualunque click o tasto ripristina il controllo.
    const relock = () => {
      if (!this.sm.is(S.Playing) || this.input.locked || this.ui.screen) return;
      // Una richiesta appena fatta (es. chiudendo un menu) è ancora in corso.
      if (performance.now() - (this.input.lastLockRequest ?? -1e9) < 1500) return;
      this.input.lock();
    };
    this.input.target.addEventListener('mousedown', relock);
    window.addEventListener('keydown', (e) => { if (e.code !== 'Escape') relock(); });
  }

  // ======================================================================
  // Eventi di gioco → grafica, audio, UI
  // ======================================================================
  _bindEvents() {
    const b = this.bus;
    const c = new THREE.Vector3();
    let lastFullWarn = 0;
    b.on('harvest', ({ plants, depleted, added }) => {
      for (const [a, i, taken] of plants) {
        const now = this.session.field.areas[a].stock[i];
        this.fieldView.onHarvest(a, i, now + taken, now);
        this.particles.burst(this.fieldView.plantCenter(a, i, c), 2 + taken, this.camera);
      }
      if (depleted.length) this.audio.vanish();
      this.audio.pick();
      this.camShake = 1; // piccola scossa della visuale a ogni batuffolo
      this.ui.popup(`+${added} ☁️`);
      this.fences.refreshSigns(this.session);
    });
    b.on('backpackFull', () => {
      const now = performance.now();
      if (now - lastFullWarn < 2500) return;
      lastFullWarn = now;
      this.audio.error();
      this.ui.toast('🎒 Zaino pieno! Torna al punto vendita al centro della mappa.', { type: 'error' });
    });
    b.on('sold', ({ units, value }) => {
      this.audio.coin();
      this.hud.bumpMoney();
      this.world.buildings.celebrate();
      this.ui.popup(`+${fmtMoney(value)}`, 'money');
      this.ui.toast(`Venduti ${units} batuffoli per ${fmtMoney(value)}`);
    });
    b.on('upgradeBought', () => this.audio.buy());
    b.on('toolUpgraded', () => this.audio.buy());
    b.on('toolBought', ({ id }) => this.audio.buy());
    b.on('toolEquipped', ({ id }) => this.viewModel.equip(id));
    b.on('gateReady', ({ areaId }) => {
      this.audio.fanfare();
      this.fences.refreshSigns(this.session);
      this.ui.toast(`🚪 Hai raccolto abbastanza cotone! Il cancello dell'Area ${areaId} si può aprire: raggiungilo e premi E.`, { type: 'big', duration: 5500 });
    });
    b.on('areaUnlocked', ({ areaId }) => {
      this.audio.gate();
      this.fences.open(areaId);
      const a = AREAS.find((x) => x.id === areaId);
      this.ui.toast(`🚪 Area ${areaId} · ${a.name} aperta! ${a.plants.toLocaleString('it-IT')} piante di cotone ti aspettano.`, { type: 'big', duration: 5000 });
    });
    b.on('fieldCompleted', () => {
      this.audio.fanfare();
      this.ui.toast('🏆 Hai completato tutto il campo di cotone! Continua pure a raccogliere e migliorarti.', { type: 'big', duration: 7000 });
    });
  }

  // ======================================================================
  // Loop
  // ======================================================================
  _updateWorldOnly(dt) {
    this.session.update(dt);
    this.interaction.harvesting = false;
  }

  /** Movimento permesso da (x0, z0) a (x1, z1)? Staccionate e cancelli delle zone. */
  _canStand = (x0, z0, x1, z1) => {
    const from = zoneIdAt(x0, z0);
    if (from === OUTSIDE) return true; // non dovrebbe succedere: lascia rientrare
    return canStand(x1, z1, from, (a) => this.session.isAreaUnlocked(a));
  };

  _updatePlaying(dt) {
    const s = this.session;
    const locked = this.input.locked;
    if (locked) this.player.look();
    this.player.update(dt, { moveSpeed: s.stats.moveSpeed, canStand: this._canStand, colliders: this.world.colliders });
    s.player = this.player.getState();
    s.update(dt);
    const holding = this.input.isDown('KeyE') || (locked && this.input.isMouseDown(0));
    this.interaction.update(dt, this.player.position, holding);
    if (this.interaction.shouldRustle()) this.audio.rustle();
  }

  _tick(dt) {
    this.time += dt;
    this.sm.update(dt);
    const inGame = !this.sm.is(GameState.MainMenu) && this.session && !this.isPreview;
    if (inGame) {
      this.world.followPlayer(this.player.position);
      this.viewModel.update(dt, {
        harvesting: this.sm.is(GameState.Playing) && this.interaction.harvesting,
        harvestTime: this.session.stats.harvestTime,
        moving: this.sm.is(GameState.Playing) && this.player.moving,
        speed: this.player.speedNow,
      });
      this.hud.update({
        session: this.session,
        playerPos: this.player.position,
        interaction: this.interaction,
        fps: this.loop.fps,
        showFps: this.settings.showFps,
      });
    }
    // Ciclo giorno/notte: in partita segue l'ora salvata; nel menu scorre lentamente.
    // Tramonto fisso: l'ora viene applicata una volta sola (vedi costruttore).
    if (this.world.cycle.t !== SUNSET_TIME) this.world.setTime(SUNSET_TIME);
    if (this.camShake > 0.01 && this.sm.is(GameState.Playing) && this.settings.cameraShake) {
      const k = this.camShake * this.camShake;
      this.camera.rotation.x += Math.sin(this.time * 55) * 0.007 * k;
      this.camera.rotation.z += Math.cos(this.time * 47) * 0.006 * k;
      this.camShake *= Math.exp(-dt * 9);
    }
    // Nel menu principale lo sfondo è un dipinto a tutto schermo: niente 3D da disegnare.
    if (this.sm.is(GameState.MainMenu)) return;
    this.world.update(dt, this.time, this.camera, inGame ? this.player.position : null);
    this.fieldView?.update(dt, this.time, this.camera);
    this.fences.update(dt);
    this.particles.update(dt);
    this.renderer.render(this.world.scene, this.camera);
  }
}
