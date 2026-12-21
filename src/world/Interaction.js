/**
 * Interaction – cosa sta guardando il giocatore e cosa succede premendo E.
 *
 * Priorità del prompt: punto vendita > chiosco > cancello > pianta mirata.
 * Raccolta: tenere premuto E (o il tasto sinistro del mouse) sulla pianta
 * mirata; la barra di progresso si riempie in `harvestTime` secondi, poi
 * GameSession.harvestCycle() trasferisce il cotone nello zaino.
 * Cambiare bersaglio o rilasciare il tasto azzera il progresso.
 */
import * as THREE from 'three';
import { KIOSK_POS, SELL_POS, INTERACT_DISTANCE } from './Buildings.js';

const tmpDir = new THREE.Vector3();
const tmpTo = new THREE.Vector3();
const tmpC = new THREE.Vector3();

export class Interaction {
  constructor({ camera, session, fieldView, fences }) {
    this.camera = camera;
    this.session = session;
    this.fieldView = fieldView;
    this.fences = fences;
    this.targets = [];
    this.progress = 0;
    this.harvesting = false;
    this.prompt = null; // { kind, text }
    this._targetKey = null;
    this._rustle = 0;
  }

  /** Trova la pianta mirata dentro il raggio d'interazione. */
  findTarget() {
    const s = this.session;
    const radius = s.stats.radius;
    const cam = this.camera.position;
    this.camera.getWorldDirection(tmpDir);
    let best = null;
    let bestScore = Infinity;
    s.field.areas.forEach((area, a) => {
      if (!s.isAreaUnlocked(a)) return;
      for (let i = 0; i < area.count; i++) {
        if (area.stock[i] === 0) continue;
        const px = area.positions[i * 2], pz = area.positions[i * 2 + 1];
        const dh = Math.hypot(px - cam.x, pz - cam.z);
        if (dh > radius) continue;
        this.fieldView.plantCenter(a, i, tmpC);
        tmpTo.copy(tmpC).sub(cam);
        const along = tmpTo.dot(tmpDir);
        if (along <= 0) continue; // dietro al giocatore
        const perp = Math.sqrt(Math.max(0, tmpTo.lengthSq() - along * along));
        // Tolleranza crescente con la distanza: mirare è facile anche da lontano.
        if (perp > 0.45 + along * 0.08) continue;
        const score = perp + along * 0.05;
        if (score < bestScore) {
          bestScore = score;
          best = [a, i];
        }
      }
    });
    if (!best) return [];
    // Utensili multi-pianta: aggiunge le piante pronte più vicine alla principale.
    const targets = [best];
    const multi = s.stats.multi;
    if (multi > 1) {
      const [ba, bi] = best;
      const bx = s.field.areas[ba].positions[bi * 2], bz = s.field.areas[ba].positions[bi * 2 + 1];
      const extra = [];
      s.field.areas.forEach((area, a) => {
        if (!s.isAreaUnlocked(a)) return;
        for (let i = 0; i < area.count; i++) {
          if (area.stock[i] === 0 || (a === ba && i === bi)) continue;
          const px = area.positions[i * 2], pz = area.positions[i * 2 + 1];
          if (Math.hypot(px - cam.x, pz - cam.z) > radius) continue;
          extra.push({ a, i, d: Math.hypot(px - bx, pz - bz) });
        }
      });
      extra.sort((x, y) => x.d - y.d);
      for (const e of extra.slice(0, multi - 1)) targets.push([e.a, e.i]);
    }
    return targets;
  }

  /**
   * Aggiorna mira, prompt e raccolta. `holding`: E o mouse sinistro premuti.
   * Restituisce l'esito di un ciclo completato (o null).
   */
  update(dt, playerPos, holding) {
    const s = this.session;
    this.prompt = null;
    let result = null;

    const dSell = Math.hypot(playerPos.x - SELL_POS.x, playerPos.z - SELL_POS.z);
    const dKiosk = Math.hypot(playerPos.x - KIOSK_POS.x, playerPos.z - KIOSK_POS.z);
    if (dSell < INTERACT_DISTANCE) {
      const n = s.backpack.total;
      this.prompt = n
        ? { kind: 'sell', text: `[E] Vendi ${n} pezzi per $${s.backpack.value(s.stats.sellBonus)}` }
        : { kind: 'sell', text: 'Punto vendita · lo zaino è vuoto' };
    } else if (dKiosk < INTERACT_DISTANCE) {
      this.prompt = { kind: 'kiosk', text: '[E] Apri il chiosco attrezzi' };
    } else {
      const gate = this.fences.nearestClosedGate(playerPos, 5);
      if (gate && gate.areaId) {
        const gp = s.gateProgress(gate.areaId);
        this.prompt = s.canOpen(gate.areaId)
          ? { kind: 'gate', areaId: gate.areaId, text: `[E] Apri il cancello dell'Area ${gate.areaId}` }
          : { kind: 'gateLocked', areaId: gate.areaId, text: `🔒 Area ${gate.areaId}: cotone raccolto ${gp.collected} / ${gp.required}` };
      }
    }

    // Raccolta (solo se non c'è un prompt "edificio" che ha la precedenza).
    const nearBuilding = this.prompt && (this.prompt.kind === 'sell' || this.prompt.kind === 'kiosk');
    this.targets = nearBuilding ? [] : this.findTarget();
    const key = this.targets.length ? this.targets[0].join(':') : null;
    if (key !== this._targetKey) {
      this._targetKey = key;
      this.progress = 0;
    }

    const full = s.backpack.isFull(s.stats.capacity);
    this.harvesting = false;
    if (this.targets.length) {
      if (!this.prompt) {
        this.prompt = full
          ? { kind: 'full', text: '🎒 Zaino pieno! Vai al punto vendita al centro' }
          : { kind: 'plant', text: '[E] / [Click] tieni premuto per raccogliere' };
      }
      if (holding && !full) {
        this.harvesting = true;
        this.progress += dt / s.stats.harvestTime;
        this._rustle -= dt;
        if (this.progress >= 1) {
          this.progress = 0;
          result = { ...s.harvestCycle(this.targets), targets: this.targets };
          this._targetKey = null; // ricalcola: la pianta potrebbe essersi svuotata
        }
      } else if (!holding) {
        this.progress = Math.max(0, this.progress - dt * 2); // decade se rilasci
      }
    } else {
      this.progress = 0;
    }
    this.fieldView.setTargets(this.targets, this.progress);
    return result;
  }

  /** true ogni ~0,22 s durante la raccolta: per il suono di fruscio. */
  shouldRustle() {
    if (this.harvesting && this._rustle <= 0) {
      this._rustle = 0.22;
      return true;
    }
    return false;
  }
}
