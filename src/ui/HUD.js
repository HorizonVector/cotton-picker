/**
 * HUD – informazioni in gioco: soldi, zaino, area/progresso/chiavi, utensile,
 * mirino con anello di raccolta, prompt di interazione e contatore FPS.
 */
import { h, fmtMoney } from './dom.js';
import { AREAS } from '../config/balance.js';
import { areaIndexAt } from '../logic/FieldState.js';
import { clockString, phaseName } from '../logic/DayTime.js';

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;

export class HUD {
  constructor(root) {
    this.money = h('div', { class: 'hud-box hud-money' });
    this.bagLabel = h('div', { class: 'label' });
    this.bagFill = h('div');
    this.bag = h('div', { class: 'hud-box hud-bag' }, this.bagLabel, h('div', { class: 'bar' }, this.bagFill));
    this.bagTool = h('div', { class: 'tool-line' });
    this.bag.append(this.bagTool);
    this.areaTitle = h('strong');
    this.areaText = h('div');
    this.areaFill = h('div');
    this.keys = h('div', { class: 'keys' });
    this.area = h('div', { class: 'hud-box hud-area' }, this.areaTitle, this.areaText, h('div', { class: 'bar' }, this.areaFill), this.keys);
    this.globalPct = h('div', { class: 'pct' });
    this.globalText = h('div', { class: 'sub' });
    this.globalFill = h('div');
    this.tool = h('div', { class: 'hud-box hud-tool' },
      h('div', { class: 'label' }, '☁️ Cotone raccolto in tutti i campi'),
      this.globalPct, h('div', { class: 'bar' }, this.globalFill), this.globalText);
    this.help = h('div', { class: 'hud-box hud-help' },
      h('div', {}, h('b', {}, 'WASD'), 'muovi  ', h('b', {}, 'Shift'), 'corri'),
      h('div', {}, h('b', {}, 'E/Click'), 'raccogli · interagisci'),
      h('div', {}, h('b', {}, 'TAB'), 'abilità  ', h('b', {}, 'ESC'), 'pausa'));
    this.fps = h('div', { class: 'hud-fps' });
    this.clock = h('div', { class: 'hud-clock' });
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
      this.money, this.clock, this.bag, this.area, this.tool, this.help, this.fps,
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

    // Area in cui si trova il giocatore (nell'hub mostra la più avanzata) e prossimo cancello.
    let ai = areaIndexAt(playerPos.x, playerPos.z);
    if (ai < 0) ai = AREAS.findIndex((a) => a.id === s.highestArea.id);
    const def = AREAS[ai];
    const next = AREAS.find((a) => !s.unlocked.has(a.id));
    const gp = next ? s.gateProgress(next.id) : null;
    this._set('area', `${ai}/${s.unlocked.size}/${gp ? gp.collected : 'x'}/${s.victory}`, () => {
      this.areaTitle.textContent = `Area ${def.id} · ${def.name}`;
      if (next) {
        const ready = s.canOpen(next.id);
        this.areaText.textContent = ready
          ? `🚪 Cancello dell'Area ${next.id} pronto: vai ad aprirlo!`
          : `Prossimo cancello (Area ${next.id}): ${gp.collected.toLocaleString('it-IT')} / ${gp.required.toLocaleString('it-IT')} cotone`;
        this.areaFill.style.width = `${gp.ratio * 100}%`;
      } else {
        this.areaText.textContent = 'Tutte le aree sono aperte';
        this.areaFill.style.width = '100%';
      }
      this.keys.textContent = s.victory ? '🏆 Campo completato!' : '';
    });

    // In basso a sinistra: percentuale di cotone raccolto su tutto il campo.
    const pct = s.globalProgress * 100;
    this._set('global', s.collected, () => {
      this.globalPct.textContent = `${pct.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
      this.globalFill.style.width = `${pct}%`;
      this.globalText.textContent = `${s.collected.toLocaleString('it-IT')} / ${s.field.total.toLocaleString('it-IT')} batuffoli`;
    });

    this._set('tool', `${s.toolbox.equipped}/${s.stats.toolLevel}/${s.stats.harvestTime}`, () => {
      const st = s.stats;
      this.bagTool.textContent = `🛠 ${st.tool.name}${st.toolLevel ? ` · liv. ${st.toolLevel}` : ''} · ${st.harvestTime.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s/batuffolo`;
    });

    const clock = clockString(s.dayTime);
    this._set('clock', clock, () => {
      const ph = phaseName(s.dayTime);
      const icon = { Notte: '🌙', Alba: '🌅', Mattina: '☀️', Pomeriggio: '🌤', Tramonto: '🌇' }[ph];
      this.clock.replaceChildren(h('span', { class: 'ico' }, icon), h('b', {}, clock), h('small', {}, ph));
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
