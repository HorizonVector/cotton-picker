/**
 * SkillMenu – Menu Abilità (TAB), in due sezioni:
 *  - Personaggio: upgrade contenuti (zaino, mani svelte, quantità, raggio, vendita, passo);
 *  - Attrezzi: potenziamento degli utensili comprati al chiosco (velocità, di poco:
 *    un utensile al massimo resta sempre più lento di quello successivo).
 * Ogni card mostra livello (pallini), valore attuale → successivo, costo e saldo.
 * Feedback: lampo dorato + suono all'acquisto, scossa se mancano i soldi.
 */
import { h, fmtMoney } from './dom.js';
import { UPGRADES, TOOLS, TOOL_MAX_LEVEL } from '../config/balance.js';

export class SkillMenu {
  constructor({ session, onBuy, onUpgradeTool, onClose }) {
    this.session = session;
    this.onBuy = onBuy;
    this.onUpgradeTool = onUpgradeTool;
    this.wallet = h('div', { class: 'wallet' });
    this.cards = h('div', { class: 'cards' });
    this.toolCards = h('div', { class: 'cards hidden' });
    // Due schede, come le linguette del riferimento: Personaggio / Attrezzi.
    this.tabChar = h('button', { class: 'btn active', onclick: () => this.showTab('char') }, '🧑‍🌾 Personaggio');
    this.tabTools = h('button', { class: 'btn', onclick: () => this.showTab('tools') }, '🛠 Attrezzi');
    this.el = h('div', { class: 'screen' },
      h('div', { class: 'panel' },
        h('button', { class: 'close-x', title: 'Chiudi (TAB)', onclick: onClose }, '×'),
        h('h2', {}, 'Abilità'),
        this.wallet,
        h('div', { class: 'tabs' }, this.tabChar, this.tabTools),
        this.cards,
        this.toolCards,
        h('div', { class: 'footer-hint' }, 'TAB o ESC per tornare a raccogliere · I costi crescono a ogni livello · Nuovi attrezzi al chiosco'),
      ),
    );
    this.render();
  }

  showTab(which) {
    const tools = which === 'tools';
    this.cards.classList.toggle('hidden', tools);
    this.toolCards.classList.toggle('hidden', !tools);
    this.tabChar.classList.toggle('active', !tools);
    this.tabTools.classList.toggle('active', tools);
  }

  _shake(card) {
    card.classList.remove('shake');
    void card.offsetWidth; // riavvia l'animazione
    card.classList.add('shake');
  }

  _card({ id, icon, title, level, max, desc, current, next, cost, onClick, flash, locked, lockedText }) {
    const s = this.session;
    const isMax = cost === null;
    const afford = !isMax && s.money >= cost;
    const card = h('div', { class: `card ${flash ? 'flash' : ''} ${locked ? 'locked' : ''}`, 'data-id': id },
      h('div', { class: 'head' }, h('div', { class: 'icon' }, icon), h('div', {}, h('h3', {}, title), h('small', {}, locked ? 'Non posseduto' : `Livello ${level} / ${max}`))),
      h('div', { class: 'pips' }, Array.from({ length: max }, (_, k) => h('i', { class: k < level ? 'on' : '' }))),
      h('div', { class: 'desc' }, desc),
      h('div', { class: 'stat' }, 'Attuale: ', h('b', {}, current), isMax || locked ? null : [' → ', h('b', {}, next)]),
      h('button', {
        class: `btn small buy ${afford && !locked ? 'primary' : ''}`,
        disabled: isMax || locked,
        onclick: () => {
          const res = onClick();
          if (res.ok) this.render(id);
          else this._shake(card);
        },
      }, locked ? lockedText : isMax ? 'MASSIMO' : `Migliora · ${fmtMoney(cost)}`),
    );
    return card;
  }

  render(flashId = null) {
    const s = this.session;
    this.wallet.textContent = `💰 ${fmtMoney(s.money)}`;
    this.cards.replaceChildren(...Object.entries(UPGRADES).map(([id, u]) => this._card({
      id, icon: u.icon, title: u.name, level: s.upgrades.level(id), max: u.maxLevel, desc: u.desc,
      current: u.format(s.upgrades.value(id)), next: s.upgrades.isMax(id) ? '' : u.format(s.upgrades.nextValue(id)),
      cost: s.upgrades.nextCost(id), onClick: () => this.onBuy(id), flash: flashId === id,
    })));

    const tb = s.toolbox;
    this.toolCards.replaceChildren(...TOOLS.map((t) => {
      const owned = tb.owns(t.id);
      const lvl = tb.level(t.id);
      const fmt = (v) => `velocità ×${v.toFixed(2).replace('.', ',')}`;
      return this._card({
        id: `tool:${t.id}`,
        icon: { hands: '✋', gloves: '🧤', shears: '✂️', picker: '🦾', harvester: '🌀' }[t.id] || '🔧',
        title: t.name + (tb.equipped === t.id ? ' (in uso)' : ''),
        level: lvl, max: TOOL_MAX_LEVEL,
        desc: `Potenzia l'utensile fino a ×${t.maxSpeed.toFixed(2).replace('.', ',')} (resta più lento dell'utensile successivo).`,
        current: fmt(tb.speed(t.id)), next: tb.isMax(t.id) ? '' : fmt(tb.speed(t.id, lvl + 1)),
        cost: tb.nextCost(t.id), onClick: () => this.onUpgradeTool(t.id), flash: flashId === `tool:${t.id}`,
        locked: !owned, lockedText: t.price ? `Al chiosco · ${fmtMoney(t.price)}` : '',
      });
    }));
  }
}
