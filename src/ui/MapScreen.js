/**
 * MapScreen – mappa del territorio (tasto M).
 *
 * Disegnata su canvas dalla stessa griglia delle zone usata dal gioco:
 *  - ogni area ha il suo colore caldo (come il tramonto del menu) e il suo nome;
 *  - confini tratteggiati tra le aree, bordo esterno pieno;
 *  - le aree ancora chiuse sono velate con un lucchetto e la quota di cotone;
 *  - piazza con la grande quercia, cancelli e una freccia per il giocatore.
 * Il fondo (zone, colline, confini) si calcola una volta sola e resta in cache.
 */
import { h } from './dom.js';
import { AREAS } from '../config/balance.js';
import { territory, boundaryLines, fieldHeight, GATES, HUB, OUTSIDE } from '../logic/Territory.js';
import { HUB_HALF } from '../config/balance.js';

const SIZE = 960;          // pixel del canvas (1 px = 0,5 m)
const VIEW_HALF = 232;     // metri mostrati attorno alla piazza
const ZONE_COLORS = [[247, 214, 128], [246, 173, 120], [235, 138, 132], [184, 150, 214]];
const OUTSIDE_COLOR = [122, 170, 92];

let baseCache = null;

const toPx = (v) => ((v + VIEW_HALF) / (VIEW_HALF * 2)) * SIZE;

function buildBase() {
  const t = territory();
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const img = g.createImageData(SIZE, SIZE);
  const d = img.data;
  const m = (VIEW_HALF * 2) / SIZE;
  for (let py = 0; py < SIZE; py++) {
    const z = -VIEW_HALF + (py + 0.5) * m;
    for (let px = 0; px < SIZE; px++) {
      const x = -VIEW_HALF + (px + 0.5) * m;
      const i = Math.floor((x + t.half) / t.cell), j = Math.floor((z + t.half) / t.cell);
      const id = t.ids[j * t.n + i];
      let col = id >= 0 ? ZONE_COLORS[id] : id === HUB ? [214, 176, 150] : OUTSIDE_COLOR;
      // Rilievo: luce da nord-ovest sulle colline.
      const hgt = fieldHeight(x, z);
      const slope = (fieldHeight(x + 1.5, z + 1.5) - hgt) * -0.9;
      let k = 1 + slope * 0.09 + hgt * 0.008;
      // Puntini di cotone nelle aree, alberelli fuori.
      if (id >= 0 && ((px * 7 + py * 13) % 23 === 0)) k *= 1.12;
      if (id === OUTSIDE && ((px * 31 + py * 17) % 97 === 0)) k *= 0.75;
      const o = (py * SIZE + px) * 4;
      d[o] = Math.min(255, col[0] * k); d[o + 1] = Math.min(255, col[1] * k); d[o + 2] = Math.min(255, col[2] * k); d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Confini: tratteggiati tra le aree, pieni verso l'esterno e la piazza.
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = (pts) => {
    g.beginPath();
    pts.forEach(([x, z], k) => (k ? g.lineTo(toPx(x), toPx(z)) : g.moveTo(toPx(x), toPx(z))));
  };
  for (const line of boundaryLines()) {
    const internal = line.a >= 0 && line.b >= 0;
    path(line.pts);
    if (internal) {
      g.setLineDash([14, 11]);
      g.strokeStyle = 'rgba(255,250,240,0.95)';
      g.lineWidth = 5;
      g.stroke();
      g.setLineDash([]);
    } else {
      g.strokeStyle = '#5a3326';
      g.lineWidth = line.a === OUTSIDE ? 7 : 4;
      g.stroke();
    }
  }

  // Piazza: pavimento, quercia e cancelli.
  const p0 = toPx(-HUB_HALF), ps = toPx(HUB_HALF) - p0;
  g.fillStyle = '#e8c9a8';
  g.fillRect(p0, p0, ps, ps);
  g.strokeStyle = '#5a3326';
  g.lineWidth = 4;
  g.strokeRect(p0, p0, ps, ps);
  const cx = toPx(0);
  g.fillStyle = '#6b4a2e';
  g.beginPath(); g.arc(cx, cx, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#3f8a35';
  for (const [ox, oz, r] of [[0, -6, 15], [-9, 2, 12], [9, 2, 12], [0, 6, 11]]) {
    g.beginPath(); g.arc(cx + ox, cx + oz, r, 0, Math.PI * 2); g.fill();
  }
  for (const gt of GATES) {
    g.save();
    g.translate(toPx(gt.x), toPx(gt.z));
    g.rotate(-gt.ry);
    g.fillStyle = '#b0532f';
    g.fillRect(-11, -4, 22, 8);
    g.strokeStyle = '#3a2410';
    g.lineWidth = 2;
    g.strokeRect(-11, -4, 22, 8);
    g.restore();
  }
  baseCache = c;
  return c;
}

function drawLock(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = s * 0.16;
  g.strokeStyle = '#4a2e3c';
  g.beginPath();
  g.arc(0, -s * 0.18, s * 0.3, Math.PI, 0);
  g.stroke();
  g.fillStyle = '#f7860f';
  g.strokeStyle = '#4a2e3c';
  g.lineWidth = s * 0.08;
  g.beginPath();
  g.roundRect(-s * 0.45, -s * 0.2, s * 0.9, s * 0.72, s * 0.12);
  g.fill();
  g.stroke();
  g.fillStyle = '#4a2e3c';
  g.beginPath(); g.arc(0, s * 0.08, s * 0.1, 0, Math.PI * 2); g.fill();
  g.fillRect(-s * 0.04, s * 0.08, s * 0.08, s * 0.22);
  g.restore();
}

function label(g, text, x, y, size, fill = '#3b2330', stroke = 'rgba(255,248,236,0.95)') {
  g.font = `${size}px 'Lilita One', 'Trebuchet MS', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = size * 0.28;
  g.strokeStyle = stroke;
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

export class MapScreen {
  constructor({ session, player, onClose }) {
    this.canvas = h('canvas', { class: 'map-canvas', width: SIZE, height: SIZE });
    this.el = h('div', { class: 'screen' },
      h('div', { class: 'panel map-panel' },
        h('button', { class: 'close-x', title: 'Chiudi (M)', onclick: onClose }, '×'),
        h('h2', {}, 'Mappa'),
        h('div', { class: 'map-wrap' }, this.canvas),
        h('div', { class: 'footer-hint' }, 'M o ESC per tornare a raccogliere · 🔒 aree da sbloccare raccogliendo cotone'),
      ),
    );
    this.draw(session, player);
  }

  draw(session, player) {
    const g = this.canvas.getContext('2d');
    g.drawImage(baseCache || buildBase(), 0, 0);
    const t = territory();
    AREAS.forEach((def, i) => {
      const z = t.zones[i];
      const x = toPx(z.labelX), y = toPx(z.labelZ);
      const unlocked = session.isAreaUnlocked(i);
      if (!unlocked) {
        // Velo sull'area chiusa.
        g.save();
        g.globalAlpha = 0.42;
        g.fillStyle = '#4a2e3c';
        const img = this._mask(i);
        g.drawImage(img, 0, 0);
        g.restore();
      }
      const big = i >= 2 ? 44 : i === 1 ? 32 : 22;
      const dark = '#3b1f2e';
      label(g, `Area ${def.id}`, x, y - big * (unlocked ? 0.6 : 1.5), big * 0.62, unlocked ? '#7a3b2e' : '#ffd9b8', unlocked ? undefined : dark);
      label(g, def.name, x, y + (unlocked ? big * 0.25 : -big * 0.75), big, unlocked ? '#3b2330' : '#fff4e6', unlocked ? undefined : dark);
      if (!unlocked) {
        drawLock(g, x, y + big * 0.45, big * 1.05);
        const gp = session.gateProgress(def.id);
        label(g, `${gp.collected.toLocaleString('it-IT')} / ${gp.required.toLocaleString('it-IT')} cotone`, x, y + big * 1.45, big * 0.5, '#fff4e6', dark);
      } else {
        const done = Math.round(session.field.completionRatio(i) * 100);
        label(g, `raccolto ${done}%`, x, y + big * 0.95, big * 0.48, '#5a3326');
      }
    });
    label(g, 'Piazza', toPx(0), toPx(-HUB_HALF) - 16, 22, '#5a3326');
    // Giocatore: freccia arancione che punta dove guarda.
    if (player) {
      g.save();
      g.translate(toPx(player.position.x), toPx(player.position.z));
      g.rotate(-player.yaw);
      g.beginPath();
      g.moveTo(0, -20); g.lineTo(13, 14); g.lineTo(0, 7); g.lineTo(-13, 14); g.closePath();
      g.fillStyle = '#f7860f';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#fff8ec';
      g.stroke();
      g.restore();
    }
  }

  /** Maschera (in cache) dell'area i, per velarla quando è chiusa. */
  _mask(i) {
    this.constructor._masks ||= [];
    if (this.constructor._masks[i]) return this.constructor._masks[i];
    const t = territory();
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d');
    const img = g.createImageData(SIZE, SIZE);
    const m = (VIEW_HALF * 2) / SIZE;
    for (let py = 0; py < SIZE; py++) {
      const z = -VIEW_HALF + (py + 0.5) * m;
      const j = Math.floor((z + t.half) / t.cell);
      for (let px = 0; px < SIZE; px++) {
        const x = -VIEW_HALF + (px + 0.5) * m;
        const ii = Math.floor((x + t.half) / t.cell);
        if (t.ids[j * t.n + ii] !== i) continue;
        const o = (py * SIZE + px) * 4;
        // Tratteggio diagonale leggero sopra il velo.
        const stripe = ((px + py) % 18) < 3;
        img.data[o] = stripe ? 120 : 74; img.data[o + 1] = stripe ? 80 : 46; img.data[o + 2] = stripe ? 100 : 60; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    this.constructor._masks[i] = c;
    return c;
  }
}
