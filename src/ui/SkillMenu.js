/**
 * SkillMenu – menu di gioco (TAB), v0.7: un "quaderno" di pergamena con tre schede
 * in alto (Q / E per passare dall'una all'altra):
 *  - Giocatore: una riga per ogni potenziamento del personaggio, con un cerchio
 *    per livello (pieni quelli comprati, evidenziato il prossimo);
 *  - Strumenti: una riga per utensile con i suoi livelli di potenziamento;
 *  - Mappa: mappa orizzontale a sinistra, elenco delle aree con il progresso e
 *    i bonus globali a destra.
 * A destra delle prime due schede c'è il pannello di dettaglio dell'elemento
 * scelto (icona, titolo, descrizione, valore attuale → prossimo, costo) con il
 * piè di pagina "Acquista / Indietro". Invio compra, ↑ ↓ cambiano riga.
 */
import { h, fmtMoney } from './dom.js';
import { UPGRADES, TOOLS, TOOL_MAX_LEVEL, AREAS } from '../config/balance.js';
import { MapView, ZONE_CSS } from './MapScreen.js';

const TABS = [
  { id: 'player', label: 'Giocatore', icon: '🧑‍🌾' },
  { id: 'tools', label: 'Strumenti', icon: '🛠' },
  { id: 'map', label: 'Mappa', icon: '🗺' },
];
const TOOL_ICONS = { hands: '✋', gloves: '🧤', shears: '✂️', picker: '🦾', harvester: '🌀' };
const it = (v, d = 2) => v.toFixed(d).replace('.', ',');

export class SkillMenu {
  constructor({ session, player, onBuy, onUpgradeTool, onEquip, onClose, tab = 'player' }) {
    this.session = session;
    this.player = player;
    this.onBuy = onBuy;
    this.onUpgradeTool = onUpgradeTool;
    this.onEquip = onEquip;
    this.onClose = onClose;
    this.tab = tab;
    this.sel = { player: 'capacity', tools: s0(session), map: -1 };

    this.wallet = h('div', { class: 'book-wallet' });
    this.tabEls = TABS.map((t) => h('button', { class: 'book-tab', onclick: () => this.showTab(t.id) }, h('span', { class: 'ico' }, t.icon), t.label));
    this.body = h('div', { class: 'book-body' });
    this.foot = h('div', { class: 'book-foot' });
    this.el = h('div', { class: 'screen game-menu' },
      h('div', { class: 'book' },
        h('div', { class: 'book-top' },
          h('button', { class: 'key-hint', title: 'Scheda precedente (Q)', onclick: () => this.cycle(-1) }, h('kbd', {}, 'Q')),
          h('div', { class: 'book-tabs' }, this.tabEls),
          h('button', { class: 'key-hint', title: 'Scheda successiva (E)', onclick: () => this.cycle(1) }, h('kbd', {}, 'E')),
          this.wallet,
          h('button', { class: 'close-x', title: 'Chiudi (TAB)', onclick: onClose }, '×'),
        ),
        this.body,
        this.foot,
      ),
    );
    this._onKey = (e) => this._key(e);
    window.addEventListener('keydown', this._onKey);
    this.render();
  }

  destroy() {
    window.removeEventListener('keydown', this._onKey);
  }

  _key(e) {
    if (e.repeat && e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
    if (e.code === 'KeyQ') { e.preventDefault(); this.cycle(-1); }
    else if (e.code === 'KeyE') { e.preventDefault(); this.cycle(1); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); this._moveSel(e.code === 'ArrowDown' ? 1 : -1); }
    else if (e.code === 'Enter' && this.tab !== 'map') { e.preventDefault(); this._buySelected(); }
  }

  cycle(d) {
    const i = TABS.findIndex((t) => t.id === this.tab);
    this.showTab(TABS[(i + d + TABS.length) % TABS.length].id);
  }

  showTab(id) {
    if (id === this.tab) return;
    this.tab = id;
    this.render();
    this.body.classList.remove('swap');
    void this.body.offsetWidth;
    this.body.classList.add('swap');
  }

  _moveSel(d) {
    if (this.tab === 'player') {
      const ids = Object.keys(UPGRADES);
      this.sel.player = ids[(ids.indexOf(this.sel.player) + d + ids.length) % ids.length];
    } else if (this.tab === 'tools') {
      const ids = TOOLS.map((t) => t.id);
      this.sel.tools = ids[(ids.indexOf(this.sel.tools) + d + ids.length) % ids.length];
    } else {
      this.sel.map = (this.sel.map + d + AREAS.length + 1) % AREAS.length;
    }
    this.render();
  }

  _buySelected(btn) {
    const res = this.tab === 'player' ? this.onBuy(this.sel.player) : this.onUpgradeTool(this.sel.tools);
    if (res?.ok) this.render(true);
    else {
      const card = this.body.querySelector('.detail');
      card?.classList.remove('shake');
      void card?.offsetWidth;
      card?.classList.add('shake');
    }
  }

  // ------------------------------------------------------------------ render
  render(flash = false) {
    const s = this.session;
    this.wallet.replaceChildren(h('span', { class: 'coin' }, '$'), fmtMoney(s.money).slice(1));
    this.tabEls.forEach((el, i) => el.classList.toggle('active', TABS[i].id === this.tab));
    if (this.tab === 'map') this._renderMap();
    else this._renderTree(flash);
  }

  /** Righe di cerchi (un cerchio per livello) + pannello di dettaglio. */
  _renderTree(flash) {
    const s = this.session;
    const isPlayer = this.tab === 'player';
    const rows = isPlayer
      ? Object.entries(UPGRADES).map(([id, u]) => ({
        id, icon: u.icon, title: u.name, level: s.upgrades.level(id), max: u.maxLevel, cost: s.upgrades.nextCost(id), owned: true,
      }))
      : TOOLS.map((t) => ({
        id: t.id, icon: TOOL_ICONS[t.id] || '🔧', title: t.name, level: s.toolbox.level(t.id), max: TOOL_MAX_LEVEL,
        cost: s.toolbox.nextCost(t.id), owned: s.toolbox.owns(t.id), equipped: s.toolbox.equipped === t.id, price: t.price,
      }));
    const selId = isPlayer ? this.sel.player : this.sel.tools;
    const pick = (id) => { if (isPlayer) this.sel.player = id; else this.sel.tools = id; this.render(); };
    const list = h('div', { class: 'tree' },
      h('div', { class: 'tree-title' }, isPlayer ? 'Abilità del raccoglitore' : 'Utensili e potenziamenti'),
      rows.map((r) => {
        const nodes = Array.from({ length: r.max }, (_, k) => {
          const state = !r.owned ? 'locked' : k < r.level ? 'on' : k === r.level ? 'next' : 'off';
          return h('div', { class: `node ${state}`, title: `Livello ${k + 1}` },
            h('span', {}, state === 'on' ? '✓' : String(k + 1)));
        });
        const afford = r.owned && r.cost !== null && s.money >= r.cost;
        return h('div', {
          class: `tree-row ${r.id === selId ? 'sel' : ''} ${r.owned ? '' : 'locked'} ${afford ? 'can' : ''}`,
          onclick: () => pick(r.id),
        },
        h('div', { class: 'row-icon' }, r.icon),
        h('div', { class: 'row-name' },
          h('b', {}, r.title),
          h('small', {}, !r.owned ? `🔒 al chiosco · ${fmtMoney(r.price)}` : r.cost === null ? 'Livello massimo' : `Liv. ${r.level} / ${r.max}${r.equipped ? ' · in uso' : ''}`)),
        h('div', { class: `track ${r.max > 9 ? 'many' : ''}`, style: { '--fill': `${r.max > 1 ? (Math.max(0, r.level - 0.5) / (r.max - 1)) * 100 : r.level * 100}%` } }, nodes),
        );
      }),
    );
    this.body.replaceChildren(h('div', { class: 'page-split' }, list, this._detail(rows.find((r) => r.id === selId), isPlayer, flash)));
    this.foot.replaceChildren(
      h('span', {}, h('kbd', {}, '↑↓'), ' Scegli'),
      h('span', {}, h('kbd', {}, 'Invio'), ' Acquista'),
      h('span', {}, h('kbd', {}, 'Q'), h('kbd', {}, 'E'), ' Cambia scheda'),
      h('span', {}, h('kbd', {}, 'TAB'), ' Indietro'),
    );
  }

  _detail(r, isPlayer, flash) {
    const s = this.session;
    let desc, cur, next, extra = null;
    if (isPlayer) {
      const u = UPGRADES[r.id];
      desc = u.desc;
      cur = u.format(s.upgrades.value(r.id));
      next = s.upgrades.isMax(r.id) ? null : u.format(s.upgrades.nextValue(r.id));
    } else {
      const t = TOOLS.find((x) => x.id === r.id);
      const tb = s.toolbox;
      const fmt = (v) => `×${it(v)}`;
      desc = `${t.desc} Potenziabile fino a ×${it(t.maxSpeed)} di velocità: resta sempre più lento dell'utensile successivo.`;
      cur = fmt(tb.speed(t.id));
      next = tb.isMax(t.id) ? null : fmt(tb.speed(t.id, r.level + 1));
      if (r.owned && !r.equipped) extra = h('button', { class: 'btn small', onclick: () => { this.onEquip?.(t.id); this.render(); } }, 'Usa questo utensile');
    }
    const maxed = r.cost === null;
    const afford = r.owned && !maxed && s.money >= r.cost;
    return h('div', { class: `detail ${flash ? 'flash' : ''}` },
      h('div', { class: 'detail-head' },
        h('div', { class: 'detail-icon' }, r.icon),
        h('div', {},
          h('h3', {}, r.title),
          h('div', { class: 'lvl' }, r.owned ? `Livello ${r.level} / ${r.max}` : 'Non posseduto'))),
      h('p', { class: 'detail-desc' }, desc),
      h('div', { class: 'detail-stat' },
        h('div', {}, h('small', {}, 'Attuale'), h('b', {}, cur)),
        next ? h('div', { class: 'arrow' }, '➜') : null,
        next ? h('div', { class: 'nextv' }, h('small', {}, 'Prossimo'), h('b', {}, next)) : null),
      h('div', { class: 'detail-cost' },
        !r.owned ? `Compralo al chiosco della piazza (${fmtMoney(r.price)})`
          : maxed ? 'Hai raggiunto il livello massimo'
            : h('span', {}, 'Costo ', h('b', { class: afford ? '' : 'no' }, fmtMoney(r.cost)))),
      extra,
      h('div', { class: 'detail-buttons' },
        h('button', { class: 'btn', onclick: this.onClose }, 'Indietro'),
        h('button', {
          class: `btn ${afford ? 'primary' : ''}`,
          disabled: !r.owned || maxed,
          onclick: () => this._buySelected(),
        }, maxed ? 'Massimo' : 'Acquista')),
    );
  }

  /** Mappa orizzontale + elenco aree e bonus globali. */
  _renderMap() {
    const s = this.session;
    if (!this.mapCanvas) {
      this.mapCanvas = h('canvas', { class: 'map-canvas' });
      this.mapView = new MapView(this.mapCanvas);
    }
    this.mapView.draw(s, this.player, this.sel.map);
    const areas = AREAS.map((def, i) => {
      const open = s.isAreaUnlocked(i);
      const ratio = open ? s.field.completionRatio(i) : s.gateProgress(def.id).ratio;
      const gp = s.gateProgress(def.id);
      return h('div', {
        class: `area-row ${open ? '' : 'locked'} ${this.sel.map === i ? 'sel' : ''}`,
        onclick: () => { this.sel.map = this.sel.map === i ? -1 : i; this.render(); },
      },
      h('div', { class: 'area-num', style: { background: ZONE_CSS[i] } }, open ? String(def.id) : '🔒'),
      h('div', { class: 'area-info' },
        h('div', { class: 'area-line' }, h('b', {}, def.name), h('span', {}, open ? `${Math.round(ratio * 100)}%` : `${Math.round(ratio * 100)}%`)),
        h('div', { class: 'bar' }, h('div', { style: { width: `${ratio * 100}%` } })),
        h('small', {}, open
          ? `${def.plants.toLocaleString('it-IT')} piante · raccolto ${Math.round(ratio * 100)}%`
          : `Cancello: ${gp.collected.toLocaleString('it-IT')} / ${gp.required.toLocaleString('it-IT')} cotone`)),
      );
    });
    const unlocked = AREAS.filter((_, i) => s.isAreaUnlocked(i)).length;
    const tool = TOOLS.find((t) => t.id === s.toolbox.equipped);
    const bonus = [
      ['☁️', 'Cotone raccolto', `${it(s.globalProgress * 100, 1)}%`],
      ['🔓', 'Aree aperte', `${unlocked} / ${AREAS.length}`],
      ['💰', 'Guadagnato in totale', fmtMoney(s.totalEarned)],
      ['🎒', 'Zaino', `${s.stats.capacity} batuffoli`],
      ['🛠', 'Utensile', tool ? tool.name : '—'],
      ['💸', 'Bonus vendita', `+${Math.round(s.stats.sellBonus * 100)}%`],
    ];
    this.body.replaceChildren(h('div', { class: 'page-map' },
      h('div', { class: 'map-frame' }, this.mapCanvas),
      h('div', { class: 'map-side' },
        h('div', { class: 'tree-title' }, 'Aree del territorio'),
        h('div', { class: 'area-list' }, areas),
        h('div', { class: 'tree-title' }, 'Bonus globali'),
        h('div', { class: 'bonus-grid' }, bonus.map(([ico, k, v]) => h('div', { class: 'bonus' }, h('span', { class: 'ico' }, ico), h('small', {}, k), h('b', {}, v)))),
      ),
    ));
    this.foot.replaceChildren(
      h('span', {}, h('kbd', {}, '↑↓'), ' Evidenzia area'),
      h('span', {}, '🔒 Le aree chiuse si aprono raccogliendo cotone'),
      h('span', {}, h('kbd', {}, 'Q'), h('kbd', {}, 'E'), ' Cambia scheda'),
      h('span', {}, h('kbd', {}, 'TAB'), ' Indietro'),
    );
  }
}

/** Utensile selezionato all'apertura: quello in uso. */
function s0(session) {
  return session.toolbox.equipped || 'hands';
}
