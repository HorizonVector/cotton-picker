/**
 * Menus – menu principale e menu di pausa (ESC).
 */
import { h } from './dom.js';

/** Batuffolo di cotone stilizzato (SVG) per il logo. */
function boll(x, y, r, rot = 0) {
  const lobes = [[-0.42, 0.12], [0.42, 0.12], [0, -0.38], [-0.2, 0.42], [0.22, 0.44]];
  const g = lobes.map(([dx, dy]) => `<circle cx="${dx * r}" cy="${dy * r}" r="${r * 0.52}"/>`).join('');
  const shade = lobes.map(([dx, dy]) => `<circle cx="${dx * r - r * 0.08}" cy="${dy * r - r * 0.1}" r="${r * 0.36}"/>`).join('');
  const bract = [-50, 0, 50].map((a) => `<path transform="rotate(${a + 180})" d="M0 ${r * 0.25} q ${r * 0.4} ${r * 0.55} 0 ${r * 1.05} q -${r * 0.4} -${r * 0.5} 0 -${r * 1.05}z"/>`).join('');
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <g fill="#7a4a25" stroke="#4a2a14" stroke-width="3">${bract}</g>
    <g fill="#e9dcc4" stroke="#5a3418" stroke-width="7">${g}</g>
    <g fill="#e9dcc4">${g}</g>
    <g fill="#fffaf0">${shade}</g>
  </g>`;
}

/** Logo "Cotton Picker": lettere spesse color crema/oro con bordo marrone, batuffoli e foglie. */
function logoSvg() {
  const wrap = h('div', { class: 'game-logo', role: 'img', 'aria-label': 'Cotton Picker' });
  wrap.innerHTML = `
<svg viewBox="0 0 900 380" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="lgFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff8e6"/><stop offset="0.45" stop-color="#ffe7a8"/>
      <stop offset="0.55" stop-color="#f7c95f"/><stop offset="1" stop-color="#e59a2f"/>
    </linearGradient>
    <linearGradient id="lgFill2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d9f0a0"/><stop offset="0.5" stop-color="#9fcf55"/><stop offset="1" stop-color="#5f9a2e"/>
    </linearGradient>
    <linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a5683a"/><stop offset="1" stop-color="#6e3f1e"/>
    </linearGradient>
  </defs>
  <g class="logo-leaves" fill="#6fa83a" stroke="#2f4f17" stroke-width="5">
    <path d="M110 112 q -70 -40 -86 -4 q 40 36 86 4z"/>
    <path d="M790 112 q 70 -40 86 -4 q -40 36 -86 4z"/>
  </g>
  <g font-family="Lilita One, sans-serif" text-anchor="middle" paint-order="stroke" stroke-linejoin="round">
    <text x="450" y="190" font-size="176" fill="#3d2210" stroke="#3d2210" stroke-width="34" transform="translate(0 12)">Cotton</text>
    <text x="450" y="190" font-size="176" fill="url(#lgFill)" stroke="#5a3418" stroke-width="24">Cotton</text>
    <text x="450" y="190" font-size="176" fill="none" stroke="#fffaf0" stroke-width="3" opacity="0.55" transform="translate(0 -4)">Cotton</text>
  </g>
  <g transform="translate(450 268)">
    <path d="M-300 -42 h600 l-26 42 l26 42 h-600 l26 -42z" fill="#3d2210" transform="translate(0 8)"/>
    <path d="M-300 -42 h600 l-26 42 l26 42 h-600 l26 -42z" fill="url(#ribbon)" stroke="#3d2210" stroke-width="6"/>
    <path d="M-280 -32 h560" stroke="#c98a52" stroke-width="3" stroke-dasharray="10 8" opacity="0.7"/>
    <path d="M-280 32 h560" stroke="#c98a52" stroke-width="3" stroke-dasharray="10 8" opacity="0.7"/>
    <g font-family="Lilita One, sans-serif" text-anchor="middle" paint-order="stroke" stroke-linejoin="round">
      <text x="0" y="30" font-size="92" fill="url(#lgFill2)" stroke="#23380f" stroke-width="14" letter-spacing="6">PICKER</text>
    </g>
  </g>
  ${boll(92, 120, 46, -18)}
  ${boll(812, 118, 46, 16)}
  ${boll(170, 300, 30, -8)}
  ${boll(735, 300, 30, 10)}
</svg>`;
  return wrap;
}

export function createMainMenu({ onNew, onLoad, onSettings, onQuit, hasSaves }) {
  return h('div', { class: 'screen main-menu' },
    h('div', { class: 'menu-center' },
      logoSvg(),
      h('p', { class: 'tagline' }, 'Raccogli. Vendi. Migliora. Conquista il campo.'),
      h('div', { class: 'menu-buttons main-buttons' },
        h('button', { class: 'btn pill primary', onclick: onNew }, 'Nuova partita'),
        h('button', { class: 'btn pill', onclick: onLoad, disabled: !hasSaves }, 'Carica'),
        h('button', { class: 'btn pill', onclick: onSettings }, 'Impostazioni'),
        onQuit ? h('button', { class: 'btn pill', onclick: onQuit }, 'Esci dal gioco') : null,
      ),
    ),
    h('div', { class: 'version' }, 'v0.7'),
  );
}

export function createPauseMenu({ onResume, onSave, onSettings, onMainMenu, dirty, stats = [] }) {
  const big = (cls, icon, label, sub, onclick) =>
    h('button', { class: `btn ${cls}`, onclick }, h('span', { class: 'bi' }, icon), label, sub ? h('small', {}, sub) : null);
  return h('div', { class: 'screen' },
    h('div', { class: 'panel pause-panel' },
      h('h2', { style: { textAlign: 'center' } }, 'Pausa'),
      stats.length ? h('div', { class: 'pause-stats' }, stats.map(([k, v]) => h('span', {}, `${k} `, h('b', {}, v)))) : null,
      h('div', { class: 'menu-buttons' },
        big('primary', '▶', 'Riprendi', 'torna a raccogliere', onResume),
        big('', '💾', 'Salva', dirty ? 'modifiche non salvate' : 'tutto salvato', onSave),
        big('', '⚙️', 'Impostazioni', 'gioco, schermo, audio', onSettings),
        big('danger', '🏠', 'Menu principale', 'esci dalla partita', onMainMenu),
      ),
      h('p', { class: 'hint' }, 'ESC per riprendere'),
    ),
  );
}
