/**
 * Menus – menu principale e menu di pausa (ESC).
 */
import { h } from './dom.js';

export function createMainMenu({ onNew, onLoad, onSettings, onQuit, hasSaves }) {
  return h('div', { class: 'screen main-menu' },
    h('div', {},
      h('div', { class: 'logo' },
        h('h1', {}, h('span', { class: 'cloud' }, '☁️ '), 'Cotton Picker'),
        h('p', {}, 'Raccogli. Vendi. Migliora. Conquista il campo.'),
      ),
      h('div', { class: 'panel menu-board' }, h('div', { class: 'menu-buttons' },
        h('button', { class: 'btn primary', onclick: onNew }, 'Nuova partita'),
        h('button', { class: 'btn', onclick: onLoad, disabled: !hasSaves }, 'Carica'),
        h('button', { class: 'btn', onclick: onSettings }, 'Impostazioni'),
        onQuit ? h('button', { class: 'btn danger', onclick: onQuit }, 'Esci dal gioco') : null,
      )),
      h('p', { class: 'hint', style: { color: '#f3e7cf' } }, `WASD muovi · Mouse guarda · E raccogli/interagisci · TAB abilità · ESC pausa${onQuit ? ' · F11 schermo intero' : ''}`),
    ),
    h('div', { class: 'version' }, 'prototipo v0.3 · Three.js'),
  );
}

export function createPauseMenu({ onResume, onSave, onSettings, onMainMenu, dirty }) {
  return h('div', { class: 'screen' },
    h('div', { class: 'panel', style: { minWidth: '380px' } },
      h('h2', { style: { textAlign: 'center' } }, 'Pausa'),
      h('div', { class: 'menu-buttons' },
        h('button', { class: 'btn primary', onclick: onResume }, 'Riprendi'),
        h('button', { class: 'btn', onclick: onSave }, dirty ? 'Salva  •  modifiche non salvate' : 'Salva'),
        h('button', { class: 'btn', onclick: onSettings }, 'Impostazioni'),
        h('button', { class: 'btn danger', onclick: onMainMenu }, 'Torna al menu principale'),
      ),
      h('p', { class: 'hint' }, 'ESC per riprendere'),
    ),
  );
}
