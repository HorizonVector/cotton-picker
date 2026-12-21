/**
 * SettingsPanel – impostazioni condivise tra menu principale e menu di pausa.
 * Ogni modifica è applicata SUBITO (onChange) e salvata: non serve "Applica".
 */
import { h } from './dom.js';
import { QUALITY_LEVELS, QUALITY_LABELS, RESOLUTIONS, FPS_CAPS } from '../logic/Settings.js';

const QUALITY_NOTES = {
  low: 'Niente ombre, risoluzione interna 75%, piante semplificate e visibili fino a ~75 m, poca erba e alberi.',
  medium: 'Ombre 2048px, piante dettagliate vicino a te (fino a ~115 m), lampioni accesi di notte, correzione colore.',
  high: 'Ombre 4096px anche delle piante, densità di pixel fino a 2×, piante fino a ~145 m, erba fitta, bagliore del sole.',
};

export function createSettingsScreen({ settings, onChange, onBack, title = 'Impostazioni' }) {
  let s = { ...settings };
  const update = (patch) => {
    s = { ...s, ...patch };
    onChange(s);
  };

  // Qualità: pulsanti segmentati.
  const qualityNote = h('div', { class: 'note' }, QUALITY_NOTES[s.quality]);
  const qualityButtons = QUALITY_LEVELS.map((q) =>
    h('button', {
      class: q === s.quality ? 'active' : '',
      onclick: (e) => {
        qualityButtons.forEach((b) => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        qualityNote.textContent = QUALITY_NOTES[q];
        update({ quality: q });
      },
    }, QUALITY_LABELS[q]),
  );

  const resolution = h('select', { onchange: (e) => update({ resolution: e.target.value }) },
    RESOLUTIONS.map((r) => h('option', { value: r, selected: r === s.resolution }, r === 'native' ? 'Nativa (finestra)' : r.replace('x', ' × '))),
  );

  const fps = h('select', { onchange: (e) => update({ fpsCap: Number(e.target.value) }) },
    FPS_CAPS.map((f) => h('option', { value: String(f), selected: f === s.fpsCap }, f === 0 ? 'Illimitato' : `${f} FPS`)),
  );

  const toggle = (key, label) =>
    h('label', { class: 'toggle' },
      h('input', { type: 'checkbox', checked: s[key], onchange: (e) => update({ [key]: e.target.checked }) }),
      label);

  const range = (key, min, max, step, fmt) => {
    const out = h('output', {}, fmt(s[key]));
    const input = h('input', {
      type: 'range', min, max, step, value: s[key],
      oninput: (e) => {
        const v = Number(e.target.value);
        out.textContent = fmt(v);
        update({ [key]: v });
      },
    });
    return h('div', { class: 'range-row' }, input, out);
  };

  return h('div', { class: 'screen' },
    h('div', { class: 'panel' },
      h('button', { class: 'close-x', title: 'Indietro', onclick: onBack }, '×'),
      h('h2', {}, title),
      h('div', { class: 'settings-grid' },
        h('label', {}, 'Qualità grafica'), h('div', { class: 'seg' }, qualityButtons),
        qualityNote,
        h('label', {}, 'Risoluzione'), resolution,
        h('div', { class: 'note' }, 'Risoluzioni fisse: il frame viene scalato a tutto schermo.'),
        h('label', {}, 'Limite FPS'), fps,
        h('label', {}, 'V-Sync'), toggle('vsync', 'Sincronizza con il monitor'),
        h('div', { class: 'note' }, 'Disattivato: il gioco aggiorna senza attendere il refresh (rispettando il limite FPS).'),
        h('label', {}, 'Contatore FPS'), toggle('showFps', 'Mostra in gioco'),
        h('label', {}, 'Sensibilità mouse'), range('sensitivity', 0.1, 3, 0.05, (v) => v.toFixed(2)),
        h('label', {}, 'Inverti asse Y'), toggle('invertY', 'Mouse invertito'),
        h('label', {}, 'Volume'), range('volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
        // Solo nel programma per PC: finestra / schermo intero (anche con F11).
        window.desktop ? [h('label', {}, 'Schermo intero'), h('button', {
          class: 'btn small', style: { justifySelf: 'start' },
          onclick: () => window.desktop.toggleFullscreen(),
        }, 'Attiva / disattiva (F11)')] : null,
      ),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: onBack }, 'Fatto')),
    ),
  );
}
