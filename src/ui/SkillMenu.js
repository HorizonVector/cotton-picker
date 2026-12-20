/**
 * SkillMenu – Menu Abilità (TAB). Mostra per ogni upgrade: livello attuale
 * (pallini), valore attuale → successivo, costo e saldo disponibile.
 * Feedback all'acquisto: lampo dorato sulla card + suono; scossa se mancano i soldi.
 */
import { h, fmtMoney } from './dom.js';
import { UPGRADES } from '../config/balance.js';

export class SkillMenu {
  constructor({ session, onBuy, onClose }) {
    this.session = session;
    this.onBuy = onBuy;
    this.onClose = onClose;
    this.wallet = h('div', { class: 'wallet' });
    this.cards = h('div', { class: 'cards' });
    this.el = h('div', { class: 'screen' },
      h('div', { class: 'panel' },
        h('button', { class: 'close-x', title: 'Chiudi (TAB)', onclick: onClose }, '×'),
        h('h2', {}, '⭐ Abilità'),
        this.wallet,
        this.cards,
        h('div', { class: 'footer-hint' }, 'TAB o ESC per tornare a raccogliere · I costi crescono a ogni livello'),
      ),
    );
    this.render();
  }

  render(flashId = null) {
    const s = this.session;
    this.wallet.textContent = `💰 Saldo: ${fmtMoney(s.money)}`;
    this.cards.replaceChildren(...Object.entries(UPGRADES).map(([id, u]) => {
      const lvl = s.upgrades.level(id);
      const cost = s.upgrades.nextCost(id);
      const max = cost === null;
      const afford = !max && s.money >= cost;
      const card = h('div', { class: `card ${flashId === id ? 'flash' : ''}`, 'data-id': id },
        h('div', { class: 'head' }, h('div', { class: 'icon' }, u.icon), h('div', {}, h('h3', {}, u.name), h('small', {}, `Livello ${lvl} / ${u.maxLevel}`))),
        h('div', { class: 'pips' }, Array.from({ length: u.maxLevel }, (_, k) => h('i', { class: k < lvl ? 'on' : '' }))),
        h('div', { class: 'desc' }, u.desc),
        h('div', { class: 'stat' }, 'Attuale: ', h('b', {}, u.format(s.upgrades.value(id))),
          max ? null : [' → ', h('b', {}, u.format(s.upgrades.nextValue(id)))]),
        h('button', {
          class: `btn small buy ${afford ? 'primary' : ''}`,
          disabled: max,
          onclick: () => {
            const res = this.onBuy(id);
            if (res.ok) this.render(id);
            else {
              card.classList.remove('shake');
              void card.offsetWidth; // riavvia l'animazione
              card.classList.add('shake');
            }
          },
        }, max ? 'MASSIMO' : `Migliora · ${fmtMoney(cost)}`),
      );
      return card;
    }));
  }
}
