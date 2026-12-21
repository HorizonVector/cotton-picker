/**
 * UIManager – gestisce le schermate DOM sopra il canvas: una sola schermata
 * "modale" alla volta (menu, impostazioni, abilità...), più HUD, toast,
 * popup e dialog di conferma.
 */
import { h } from './dom.js';

export class UIManager {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.screen = null;
    this.toastBox = h('div', { class: 'toasts' });
    this.popupLayer = h('div', { class: 'hud' });
    root.append(this.popupLayer, this.toastBox);
    // Suono di click per tutti i pulsanti.
    root.addEventListener('click', (e) => {
      if (e.target.closest('button')) audio?.click();
    });
  }

  /**
   * Mostra una schermata (sostituendo la precedente) con un'animazione fluida:
   * lo sfondo sfuma e il pannello sale dal basso fino al centro.
   * `instant` salta l'animazione (es. passaggio tra due menu affiancati).
   */
  show(el, { instant = false } = {}) {
    const prev = this.screen;
    if (prev && prev !== el) this._leave(prev, true);
    this.screen = el;
    clearTimeout(el._leaveTimer);
    el.classList.remove('ui-leave');
    if (!el.isConnected || prev !== el) {
      this.root.append(el);
      if (!instant) {
        el.classList.remove('ui-enter');
        void el.offsetWidth; // riavvia l'animazione anche su elementi riusati
        el.classList.add('ui-enter');
      }
    }
    return el;
  }

  hide() {
    if (this.screen) this._leave(this.screen, false);
    this.screen = null;
  }

  /** Uscita animata: il pannello scende e sfuma, poi l'elemento viene rimosso. */
  _leave(el, quick) {
    el.classList.remove('ui-enter');
    el.classList.add('ui-leave');
    if (quick) el.classList.add('quick');
    clearTimeout(el._leaveTimer);
    el._leaveTimer = setTimeout(() => {
      el.classList.remove('ui-leave', 'quick');
      if (this.screen !== el) el.remove();
    }, quick ? 160 : 260);
  }

  toast(text, { type = '', duration = 2600 } = {}) {
    const el = h('div', { class: `toast ${type}` }, text);
    this.toastBox.append(el);
    while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    }, duration);
  }

  /** Testo che sale e svanisce al centro (es. "+3 ☁️" o "+$40"). */
  popup(text, cls = '') {
    const el = h('div', { class: `popup ${cls}` }, text);
    // Al massimo pochi popup insieme (raccolte rapidissime con gli utensili migliori).
    while (this.popupLayer.children.length >= 6) this.popupLayer.firstChild.remove();
    this.popupLayer.append(el);
    setTimeout(() => el.remove(), 950);
  }

  /** Dialog di conferma. Restituisce una Promise<boolean>. */
  confirm(message, { ok = 'Conferma', cancel = 'Annulla', danger = false } = {}) {
    return new Promise((resolve) => {
      const close = (v) => {
        backdrop.classList.add('ui-leave');
        setTimeout(() => backdrop.remove(), 200);
        window.removeEventListener('keydown', onKey, true);
        resolve(v);
      };
      const onKey = (e) => {
        if (e.code === 'Escape') { e.preventDefault(); close(false); }
        if (e.code === 'Enter') { e.preventDefault(); close(true); }
      };
      const backdrop = h('div', { class: 'modal-backdrop' },
        h('div', { class: 'panel modal' },
          h('p', {}, message),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn', onclick: () => close(false) }, cancel),
            h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => close(true) }, ok),
          ),
        ),
      );
      window.addEventListener('keydown', onKey, true);
      backdrop.classList.add('ui-enter');
      this.root.append(backdrop);
    });
  }

  get modalOpen() {
    return !!this.root.querySelector('.modal-backdrop:not(.ui-leave)');
  }
}
