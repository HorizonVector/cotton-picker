/**
 * SettingsPanel – impostazioni condivise tra menu principale e menu di pausa,
 * divise in schede: Gioco, Schermo, Grafica, Audio, Comandi.
 * Ogni modifica è applicata SUBITO (onChange) e salvata: non serve "Applica".
 * Controlli: cursori, interruttori a due stati e selettori ◀ valore ▶.
 */
import { h } from './dom.js';
import { QUALITY_LEVELS, QUALITY_LABELS, RESOLUTIONS, FPS_CAPS, DEFAULT_SETTINGS } from '../logic/Settings.js';
import { QUALITY_PRESETS } from '../engine/Renderer.js';

const TABS = [['game', 'Gioco'], ['screen', 'Schermo'], ['graphics', 'Grafica'], ['audio', 'Audio'], ['controls', 'Comandi']];

const QUALITY_DETAILS = (p) => [
  ['Ombre', p.shadows ? `${p.shadowMap} px` : 'Disattivate'],
  ['Ombre delle piante', p.plantShadows ? 'Attive' : 'Disattivate'],
  ['Dettaglio piante', p.plantDetail === 'low' ? 'Semplice' : 'Alto'],
  ['Distanza piante', `${p.plantFar} m`],
  ['Erba', `${Math.round(p.grassBlades / 1000)} mila fili`],
  ['Alberi e nuvole', `${Math.round(p.trees * 100)}%`],
  ['Densità di pixel', p.scale >= 2 ? 'Fino a 2×' : p.scale < 1 ? '75%' : '100%'],
  ['Lampioni di notte', p.pointLights ? 'Luce vera' : 'Solo bagliore'],
  ['Bagliore (bloom)', p.post === 'full' ? 'Attivo' : 'Disattivato'],
  ['Correzione colore', p.post === 'none' ? 'Disattivata' : 'Attiva'],
];

const CONTROLS = [
  ['Muoviti', ['W', 'A', 'S', 'D']],
  ['Corri', ['Shift']],
  ['Guarda', ['Mouse']],
  ['Raccogli (tieni premuto)', ['E', 'Click']],
  ['Interagisci (vendi, chiosco, cancelli)', ['E']],
  ['Menu Giocatore / Strumenti / Mappa', ['TAB']],
  ['Cambia scheda del menu', ['Q', 'E']],
  ['Pausa', ['ESC']],
];

export function createSettingsScreen({ settings, onChange, onBack, title = 'Impostazioni' }) {
  let s = { ...settings };
  const refreshers = [];
  const update = (patch) => {
    s = { ...s, ...patch };
    onChange(s);
    refreshers.forEach((f) => f());
  };

  const row = (label, control, cls = '') => h('div', { class: `set-row ${cls}` }, h('span', { class: 'set-label' }, label), h('div', { class: 'set-control' }, control));

  /** Interruttore a due stati (Disattivato / Attivo). */
  const toggle = (key, off = 'Disattivato', on = 'Attivo') => {
    const bOff = h('button', { onclick: () => update({ [key]: false }) }, off);
    const bOn = h('button', { onclick: () => update({ [key]: true }) }, on);
    const sync = () => { bOff.classList.toggle('active', !s[key]); bOn.classList.toggle('active', !!s[key]); };
    sync(); refreshers.push(sync);
    return h('div', { class: 'seg' }, bOff, bOn);
  };

  /** Selettore ◀ valore ▶ che scorre una lista. */
  const cycle = (key, values, fmt) => {
    const label = h('span', { class: 'cycle-value' });
    const move = (d) => {
      const i = Math.max(0, values.indexOf(s[key]));
      update({ [key]: values[(i + d + values.length) % values.length] });
    };
    const sync = () => { label.textContent = fmt(s[key]); };
    sync(); refreshers.push(sync);
    return h('div', { class: 'cycle' },
      h('button', { class: 'arrow', onclick: () => move(-1), 'aria-label': 'Precedente' }, '◀'),
      label,
      h('button', { class: 'arrow', onclick: () => move(1), 'aria-label': 'Successivo' }, '▶'));
  };

  /** Cursore con valore a destra; la parte piena è colorata. */
  const slider = (key, min, max, step, fmt) => {
    const out = h('output', {});
    const input = h('input', {
      type: 'range', min, max, step,
      oninput: (e) => update({ [key]: Number(e.target.value) }),
    });
    const sync = () => {
      input.value = s[key];
      out.textContent = fmt(s[key]);
      input.style.setProperty('--fill', `${((s[key] - min) / (max - min)) * 100}%`);
    };
    sync(); refreshers.push(sync);
    return h('div', { class: 'range-row' }, input, out);
  };

  // ---- Contenuto delle schede ----
  const pages = {
    game: [
      row('Sensibilità del mouse', slider('sensitivity', 0.1, 3, 0.05, (v) => Math.round(v * 100))),
      row('Campo visivo', slider('fov', 60, 100, 1, (v) => `${v}°`)),
      row('Inverti asse Y', toggle('invertY')),
      row('Oscillazione visuale', toggle('cameraShake', 'Disattiva', 'Attiva')),
      row('Contatore FPS', toggle('showFps', 'Nascosto', 'Visibile')),
    ],
    screen: [
      window.desktop ? row('Modalità schermo', h('div', { class: 'cycle' },
        h('button', { class: 'arrow', onclick: () => window.desktop.toggleFullscreen() }, '◀'),
        h('span', { class: 'cycle-value' }, 'Finestra / Schermo intero'),
        h('button', { class: 'arrow', onclick: () => window.desktop.toggleFullscreen() }, '▶'))) : null,
      row('Risoluzione', cycle('resolution', RESOLUTIONS, (r) => (r === 'native' ? 'Nativa (finestra)' : r.replace('x', ' × ')))),
      row('Frequenza fotogrammi massima', cycle('fpsCap', FPS_CAPS, (f) => (f === 0 ? 'Illimitata' : `${f} FPS`))),
      row('Sincronizzazione verticale', toggle('vsync')),
      row('Dimensione interfaccia', slider('uiScale', 0.75, 1.4, 0.05, (v) => `${Math.round(v * 100)}%`)),
      row('Luminosità', slider('brightness', -0.5, 0.5, 0.05, (v) => (v > 0 ? '+' : '') + v.toFixed(2).replace('.', ','))),
    ],
    graphics: (() => {
      const details = h('div', { class: 'set-details' });
      const sync = () => details.replaceChildren(...QUALITY_DETAILS(QUALITY_PRESETS[s.quality]).map(([k, v]) => row(k, h('div', { class: 'readonly' }, v), 'dim')));
      sync(); refreshers.push(sync);
      return [row('Preimpostazione', cycle('quality', QUALITY_LEVELS, (q) => QUALITY_LABELS[q])), details];
    })(),
    audio: [
      row('Volume generale', slider('volume', 0, 1, 0.05, (v) => Math.round(v * 100))),
    ],
    controls: [
      ...CONTROLS.map(([label, keys]) => row(label, h('div', { class: 'keys' }, keys.map((k) => h('kbd', {}, k))))),
      window.desktop ? row('Schermo intero', h('div', { class: 'keys' }, h('kbd', {}, 'F11'))) : null,
    ],
  };

  const body = h('div', { class: 'set-body' });
  const tabButtons = {};
  const showTab = (id) => {
    for (const [k, b] of Object.entries(tabButtons)) b.classList.toggle('active', k === id);
    body.replaceChildren(...pages[id].filter(Boolean));
    body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
  };
  for (const [id, label] of TABS) tabButtons[id] = h('button', { class: 'tab', onclick: () => showTab(id) }, label);
  showTab('game');

  return h('div', { class: 'screen settings-screen' },
    h('div', { class: 'settings-wrap' },
      h('div', { class: 'tab-bar' }, Object.values(tabButtons)),
      h('div', { class: 'panel settings-panel', 'aria-label': title }, body),
      h('div', { class: 'hint-bar' },
        h('span', {}, h('kbd', {}, 'ESC'), ' Indietro'),
        h('span', { class: 'sep' }),
        h('span', {}, 'Le modifiche si applicano subito'),
        h('button', { class: 'link-btn', onclick: () => update({ ...DEFAULT_SETTINGS }) }, h('kbd', {}, '↺'), ' Ripristina predefiniti'),
        h('button', { class: 'btn small primary', onclick: onBack }, 'Fatto'),
      ),
    ),
  );
}
