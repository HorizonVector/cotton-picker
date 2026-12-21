/**
 * SaveSlotsPanel – selezione degli slot per Carica (menu principale) e Salva (pausa).
 * Anteprima: area raggiunta, soldi, tempo di gioco, data/ora del salvataggio.
 */
import { h, fmtMoney, fmtTime, fmtDate } from './dom.js';

export function createSlotsScreen({ mode, slots, onPick, onDelete, onBack }) {
  const isSave = mode === 'save';
  const rows = slots.map((s) => {
    let info;
    if (s.corrupted) info = h('div', { class: 'info' }, h('strong', {}, '⚠️ Salvataggio danneggiato'), h('span', {}, 'Puoi sovrascriverlo o eliminarlo.'));
    else if (s.outdated) info = h('div', { class: 'info' }, h('strong', {}, '⚠️ Versione precedente del gioco'), h('span', {}, 'Non compatibile: puoi sovrascriverlo o eliminarlo.'));
    else if (s.empty) info = h('div', { class: 'info' }, h('strong', {}, 'Slot vuoto'), h('span', {}, isSave ? 'Pronto per un nuovo salvataggio' : '—'));
    else info = h('div', { class: 'info' },
      h('strong', {}, `Area ${s.meta.areaId} · ${s.meta.areaName}`),
      h('span', {}, `${fmtMoney(s.meta.money)} · ${s.meta.progress ?? 0}% del campo · ${fmtTime(s.meta.playTime)} di gioco · ${fmtDate(s.meta.savedAt)}`));

    const canPick = isSave || (!s.empty && !s.corrupted && !s.outdated);
    const actions = h('div', { class: 'actions' },
      h('button', { class: `btn small ${isSave ? 'primary' : 'primary'}`, disabled: !canPick, onclick: () => onPick(s) },
        isSave ? (s.empty ? 'Salva' : 'Sovrascrivi') : 'Carica'),
      !s.empty ? h('button', { class: 'btn small danger', title: 'Elimina', onclick: () => onDelete(s) }, '🗑') : null,
    );
    return h('div', { class: `slot ${s.empty ? 'empty' : ''}` }, h('div', { class: 'num' }, s.slot), info, actions);
  });

  return h('div', { class: 'screen' },
    h('div', { class: 'panel' },
      h('button', { class: 'close-x', title: 'Indietro', onclick: onBack }, '×'),
      h('h2', {}, isSave ? 'Salva partita' : 'Carica partita'),
      h('div', { class: 'slots' }, rows),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: onBack }, 'Indietro')),
    ),
  );
}
