/**
 * HUD – informazioni in gioco: soldi, zaino, area/progresso/chiavi, utensile,
 * mirino con anello di raccolta, prompt di interazione e contatore FPS.
 */
import { h, fmtMoney } from './dom.js';
import { AREAS } from '../config/balance.js';
import { areaIndexAt } from '../logic/FieldState.js';

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

export class HUD {
  constructor(root) {
    this.money = h('div', { class: 'hud-box hud-money' });
    this.bagLabel = h('div', { class: 'label' });
    this.bagFill = h('div');
    this.bag = h('div', { class: 'hud-box hud-bag' }, this.bagLabel, h('div', { class: 'bar' }, this.bagFill));
    this.areaTitle = h('strong');
    this.areaText = h('div');
    this.areaFill = h('div');
    this.keys = h('div', { class: 'keys' });
    this.area = h('div', { class: 'hud-box hud-area' }, this.areaTitle, this.areaText, h('div', { class: 'bar' }, this.areaFill), this.keys);
    this.tool = h('div', { class: 'hud-box hud-tool' });
    this.help = h('div', { class: 'hud-box hud-help' },
      h('div', {}, h('b', {}, 'WASD'), 'muovi  ', h('b', {}, 'Shift'), 'corri'),
      h('div', {}, h('b', {}, 'E/Click'), 'raccogli · interagisci'),
      h('div', {}, h('b', {}, 'TAB'), 'abilità  ', h('b', {}, 'ESC'), 'pausa'));
    this.fps = h('div', { class: 'hud-fps' });
    this.prompt = h('div', { class: 'prompt hidden' });
    this.resume = h('div', { class: 'click-to-resume hidden' }, '🖱 Clicca per riprendere il controllo');

    const svgNS = 'http://www.w3.org/2000/svg';
    this.ring = document.createElementNS(svgNS, 'svg');
    this.ring.setAttribute('class', 'harvest-ring');
    this.ring.setAttribute('viewBox', '0 0 64 64');
    const bg = document.createElementNS(svgNS, 'circle');
    const fg = document.createElementNS(svgNS, 'circle');
    for (const c of [bg, fg]) {
      c.setAttribute('cx', 32); c.setAttribute('cy', 32); c.setAttribute('r', RING_R);
    }
    bg.setAttribute('class', 'bg');
    fg.setAttribute('class', 'fg');
    fg.setAttribute('stroke-dasharray', RING_C);
    this.ringFg = fg;
    this.ring.append(bg, fg);

    this.el = h('div', { class: 'hud hidden' },
      this.money, this.bag, this.area, this.tool, this.help, this.fps,
      h('div', { class: 'crosshair' }), this.ring, this.prompt, this.resume);
    root.prepend(this.el);
    this._last = {};
  }

  show(v) {
    this.el.classList.toggle('hidden', !v);
  }

  bumpMoney() {
    this.money.classList.remove('bump');
    void this.money.offsetWidth;
    this.money.classList.add('bump');
  }

  /** Aggiorna il DOM solo quando i valori cambiano (evita lavoro inutile ogni frame). */
  _set(key, value, fn) {
    if (this._last[key] === value) return;
    this._last[key] = value;
    fn(value);
  }

  update({ session, playerPos, interaction, fps, showFps, lockLost }) {
    const s = session;
    this._set('money', s.money, () => {
      this.money.replaceChildren(fmtMoney(s.money), h('small', {}, `Guadagnato in totale: ${fmtMoney(s.totalEarned)}`));
    });

    const cap = s.stats.capacity;
    const total = s.backpack.total;
    this._set('bag', `${total}/${cap}/${s.stats.sellBonus}`, () => {
      this.bagLabel.replaceChildren(h('span', {}, `🎒 Zaino ${total} / ${cap}`), h('span', {}, `valore ${fmtMoney(s.backpack.value(s.stats.sellBonus))}`));
      this.bagFill.style.width = `${Math.min(100, (total / cap) * 100)}%`;
      this.bag.classList.toggle('full', total >= cap);
    });

    // Area in cui si trova il giocatore (nell'hub mostra la più avanzata).
    let ai = areaIndexAt(playerPos.x, playerPos.z);
    if (ai < 0) ai = AREAS.findIndex((a) => a.id === s.highestArea.id);
    const def = AREAS[ai];
    const ratio = s.field.completionRatio(ai);
    const done = s.completed.has(def.id);
    const keyList = [...s.keys].map((k) => `🔑 Area ${k}`).join('  ');
    this._set('area', `${ai}/${Math.round(ratio * 1000)}/${done}/${keyList}/${s.victory}`, () => {
      this.areaTitle.textContent = `Area ${def.id} · ${def.name}`;
      this.areaText.textContent = done
        ? '✅ Completata'
        : `Completamento ${Math.floor(ratio * 100)}% / ${Math.round(def.completion * 100)}% per la chiave`;
      this.areaFill.style.width = `${Math.min(100, (ratio / def.completion) * 100)}%`;
      this.keys.textContent = s.victory ? '🏆 Campo completato!' : keyList;
    });

    this._set('tool', `${s.toolbox.equipped}/${s.stats.harvestTime}/${s.stats.yieldPerCycle}/${s.stats.radius}`, () => {
      const st = s.stats;
      this.tool.replaceChildren(
        h('strong', {}, `🛠 ${st.tool.name}`),
        h('div', {}, `${st.harvestTime.toFixed(2)} s/ciclo · ${st.yieldPerCycle} pz/ciclo · raggio ${st.radius.toFixed(1)} m${st.multi > 1 ? ` · ×${st.multi} piante` : ''}`));
    });

    this.fps.classList.toggle('hidden', !showFps);
    if (showFps) this._set('fps', fps, () => (this.fps.textContent = `${fps} FPS`));

    const p = interaction.prompt;
    this._set('prompt', p ? p.text : '', (t) => {
      this.prompt.textContent = t;
      this.prompt.classList.toggle('hidden', !t);
      this.prompt.classList.toggle('warn', !!p && (p.kind === 'full' || p.kind === 'gateLocked'));
    });

    const prog = interaction.targets.length ? interaction.progress : 0;
    this.ring.style.opacity = prog > 0 ? 1 : 0;
    this.ringFg.setAttribute('stroke-dashoffset', String(RING_C * (1 - prog)));

    this.resume.classList.toggle('hidden', !lockLost);
  }
}
