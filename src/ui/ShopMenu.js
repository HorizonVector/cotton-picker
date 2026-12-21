/**
 * ShopMenu – Chiosco attrezzi al centro della mappa: compra ed equipaggia utensili.
 */
import { h, fmtMoney } from './dom.js';
import { TOOLS } from '../config/balance.js';

export class ShopMenu {
  constructor({ session, onBuy, onEquip, onClose }) {
    this.session = session;
    this.onBuy = onBuy;
    this.onEquip = onEquip;
    this.wallet = h('div', { class: 'wallet' });
    this.cards = h('div', { class: 'cards' });
    this.el = h('div', { class: 'screen' },
      h('div', { class: 'panel' },
        h('button', { class: 'close-x', title: 'Chiudi (ESC)', onclick: onClose }, '×'),
        h('h2', {}, 'Chiosco attrezzi'),
        h('p', { class: 'subtitle' }, "Un solo utensile alla volta: cambia velocità, resa, raggio e animazione. Potenziali dal Menu Abilità (TAB → Attrezzi)."),
        this.wallet,
        this.cards,
        h('div', { class: 'footer-hint' }, 'ESC per uscire dal chiosco'),
      ),
    );
    this.render();
  }

  render(flashId = null) {
    const s = this.session;
    this.wallet.textContent = `💰 ${fmtMoney(s.money)}`;
    this.cards.replaceChildren(...TOOLS.map((t) => {
      const owned = s.toolbox.owns(t.id);
      const equipped = s.toolbox.equipped === t.id;
      const afford = s.money >= t.price;
      const swatch = h('div', { class: 'tool-swatch', style: { background: `#${t.color.toString(16).padStart(6, '0')}` } });
      const stats = [
        `Velocità ×${t.speed.toLocaleString('it-IT')} (max ×${t.maxSpeed.toLocaleString('it-IT')})`,
        t.yieldBonus ? `+${t.yieldBonus} batuffoli/ciclo` : null,
        t.radiusBonus ? `+${t.radiusBonus.toLocaleString('it-IT')} m raggio` : null,
        t.multi > 1 ? `${t.multi} piante insieme` : null,
        t.capacityBonus ? `+${t.capacityBonus} capienza` : null,
      ].filter(Boolean).join(' · ');
      let button;
      if (equipped) button = h('button', { class: 'btn small buy', disabled: true }, 'Equipaggiato');
      else if (owned) button = h('button', { class: 'btn small buy', onclick: () => { this.onEquip(t.id); this.render(t.id); } }, 'Equipaggia');
      else button = h('button', {
        class: `btn small buy ${afford ? 'primary' : ''}`,
        onclick: (e) => {
          const res = this.onBuy(t.id);
          if (res.ok) this.render(t.id);
          else {
            const card = e.currentTarget.closest('.card');
            card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
          }
        },
      }, `Compra · ${fmtMoney(t.price)}`);
      return h('div', { class: `card ${equipped ? 'equipped' : ''} ${flashId === t.id ? 'flash' : ''}` },
        equipped ? h('div', { class: 'badge' }, 'IN USO') : null,
        h('div', { class: 'head' }, swatch, h('div', {}, h('h3', {}, t.name), h('small', {}, owned ? 'Posseduto' : t.price ? fmtMoney(t.price) : 'Gratis'))),
        h('div', { class: 'desc' }, t.desc),
        h('div', { class: 'stat' }, h('b', {}, stats)),
        button,
      );
    }));
  }
}
