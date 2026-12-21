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

  /** Mostra una schermata (sostituendo la precedente). */
  show(el) {
    this.hide();
    this.screen = el;
    this.root.append(el);
    return el;
  }

  hide() {
    this.screen?.remove();
    this.screen = null;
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
        backdrop.remove();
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
      this.root.append(backdrop);
    });
  }

  get modalOpen() {
    return !!this.root.querySelector('.modal-backdrop');
  }
}
