/**
 * MapView – mappa del territorio in orizzontale (scheda "Mappa" del menu TAB, v0.7).
 *
 * Stile "carta antica" nei colori del gioco: pergamena calda, aree color pastello
 * con grana della carta, colline a tratteggio, alberelli a inchiostro lungo le
 * siepi, montagne ai bordi, rosa dei venti e scala. Disegnata dalla stessa
 * griglia delle zone usata dal gioco:
 *  - confini tratteggiati tra le aree, bordo esterno pieno;
 *  - le aree ancora chiuse sono velate, con lucchetto e quota di cotone;
 *  - piazza con la grande quercia, cancelli e freccia del giocatore;
 *  - l'area selezionata nell'elenco a destra viene evidenziata.
 * Il fondo (zone, colline, confini, alberi) si calcola una volta sola e resta in cache.
 */
import { AREAS, HUB_HALF } from '../config/balance.js';
import { territory, boundaryLines, fieldHeight, gates, decor, HUB, OUTSIDE, TERRITORY_HALF } from '../logic/Territory.js';
import { makeNoise } from '../logic/noise.js';

export const MAP_W = 1200;
export const MAP_H = 800;
// Finestra sul mondo: tutta l'altezza del territorio, ai lati campagna e montagne.
const Z0 = -224, Z1 = 270;
const SCALE = MAP_H / (Z1 - Z0);             // pixel per metro
const XC = -6;
const X0 = XC - MAP_W / SCALE / 2;

/** Colori delle aree: pastelli caldi da pergamena (oro, pesca, rosa, lilla, salvia). */
export const ZONE_COLORS = [[240, 206, 132], [238, 176, 126], [226, 146, 138], [188, 156, 204], [150, 186, 136]];
export const ZONE_CSS = ZONE_COLORS.map(([r, g, b]) => `rgb(${r},${g},${b})`);
const OUTSIDE_COLOR = [218, 206, 160];
const HUB_COLOR = [226, 196, 160];
const INK = '#5a3326';

const px = (x) => (x - X0) * SCALE;
const py = (z) => (z - Z0) * SCALE;

let baseCache = null;
const maskCache = [];

function cellId(t, x, z) {
  const i = Math.floor((x + t.half) / t.cell), j = Math.floor((z + t.half) / t.cell);
  if (i < 0 || j < 0 || i >= t.n || j >= t.n) return OUTSIDE;
  return t.ids[j * t.n + i];
}

function inkTree(g, x, y, r, rng) {
  g.fillStyle = 'rgba(90,51,38,0.35)';
  g.beginPath(); g.ellipse(x + r * 0.3, y + r * 0.9, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(90,51,38,0.9)';
  g.lineWidth = Math.max(1, r * 0.16);
  g.beginPath(); g.moveTo(x, y + r * 0.9); g.lineTo(x, y + r * 0.2); g.stroke();
  g.fillStyle = `rgb(${96 + rng() * 30},${136 + rng() * 26},${74 + rng() * 20})`;
  g.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    g.moveTo(x + Math.cos(a) * r * 0.45 + r * 0.55, y - r * 0.15 + Math.sin(a) * r * 0.4);
    g.arc(x + Math.cos(a) * r * 0.45, y - r * 0.15 + Math.sin(a) * r * 0.4, r * 0.55, 0, Math.PI * 2);
  }
  g.fill();
  g.stroke();
}

function mountain(g, x, y, w, h) {
  g.fillStyle = 'rgb(196,176,140)';
  g.strokeStyle = INK;
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x - w / 2, y); g.lineTo(x - w * 0.1, y - h); g.lineTo(x + w * 0.05, y - h * 0.82); g.lineTo(x + w * 0.16, y - h * 0.9); g.lineTo(x + w / 2, y);
  g.closePath(); g.fill(); g.stroke();
  // Versante in ombra a tratteggio.
  g.lineWidth = 1.2;
  g.beginPath();
  for (let k = 1; k < 6; k++) {
    const t = k / 6;
    g.moveTo(x - w * 0.1 + t * w * 0.05, y - h + t * h * 0.95);
    g.lineTo(x - w * 0.1 + t * w * 0.55, y - h * (1 - t) * 0.55);
  }
  g.stroke();
  g.fillStyle = '#fff7ea';
  g.beginPath(); g.moveTo(x - w * 0.1, y - h); g.lineTo(x - w * 0.2, y - h * 0.72); g.lineTo(x - w * 0.08, y - h * 0.8); g.lineTo(x + w * 0.02, y - h * 0.72); g.closePath(); g.fill();
}

function compass(g, x, y, r) {
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(255,247,232,0.85)';
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, r * 0.78, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
    const L = k % 2 ? r * 0.55 : r;
    g.fillStyle = k === 0 ? '#e2502a' : k % 2 ? '#c9a27a' : INK;
    g.beginPath();
    g.moveTo(Math.cos(a) * L, Math.sin(a) * L);
    g.lineTo(Math.cos(a + 0.5) * r * 0.16, Math.sin(a + 0.5) * r * 0.16);
    g.lineTo(Math.cos(a - 0.5) * r * 0.16, Math.sin(a - 0.5) * r * 0.16);
    g.closePath(); g.fill();
  }
  g.font = `${r * 0.42}px 'Lilita One', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = INK;
  g.fillText('N', 0, -r - r * 0.28);
  g.restore();
}

function buildBase() {
  const t = territory();
  const c = document.createElement('canvas');
  c.width = MAP_W; c.height = MAP_H;
  const g = c.getContext('2d');
  const img = g.createImageData(MAP_W, MAP_H);
  const d = img.data;
  const grain = makeNoise(31);
  for (let y = 0; y < MAP_H; y++) {
    const z = Z0 + (y + 0.5) / SCALE;
    for (let x = 0; x < MAP_W; x++) {
      const wx = X0 + (x + 0.5) / SCALE;
      const id = cellId(t, wx, z);
      const col = id >= 0 ? ZONE_COLORS[id] : id === HUB ? HUB_COLOR : OUTSIDE_COLOR;
      let k = 1;
      if (Math.abs(wx) < TERRITORY_HALF && Math.abs(z) < TERRITORY_HALF) {
        // Rilievo: luce da nord-ovest sulle colline, più un leggero tratteggio nelle valli.
        const hgt = fieldHeight(wx, z);
        const slope = (fieldHeight(wx + 1.5, z + 1.5) - hgt) * -0.9;
        k += slope * 0.1 + hgt * 0.006;
        if (slope < -0.25 && (x + y) % 7 === 0) k *= 0.86;
      }
      // Grana della carta e macchie d'inchiostro sbiadite.
      k *= 0.95 + grain(x * 0.05, y * 0.05) * 0.06 + grain(x * 0.6, y * 0.6) * 0.04;
      if (id >= 0 && ((x * 7 + y * 13) % 29 === 0)) k *= 1.1;   // puntini di cotone
      // Vignettatura seppia verso i bordi.
      const ex = Math.min(x, MAP_W - x) / 90, ey = Math.min(y, MAP_H - y) / 90;
      const v = Math.min(1, Math.min(ex, ey));
      const o = (y * MAP_W + x) * 4;
      d[o] = Math.min(255, col[0] * k * (0.84 + 0.16 * v));
      d[o + 1] = Math.min(255, col[1] * k * (0.8 + 0.2 * v));
      d[o + 2] = Math.min(255, col[2] * k * (0.74 + 0.26 * v));
      d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Montagne fuori dal territorio (ai lati e in alto), con un generatore fisso.
  let s = 17;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const mounts = [];
  for (let k = 0; k < 70; k++) {
    const wx = X0 + rng() * (MAP_W / SCALE), wz = Z0 + rng() * (Z1 - Z0);
    if (Math.abs(wx) < TERRITORY_HALF + 6 && Math.abs(wz) < TERRITORY_HALF + 6) continue;
    mounts.push([px(wx), py(wz), 40 + rng() * 40]);
  }
  mounts.sort((a, b) => a[1] - b[1]).forEach(([x, y, w]) => mountain(g, x, y, w, w * 0.7));

  // Alberelli a inchiostro: quelli veri lungo le siepi, più boschetti fuori.
  const trees = decor().filter((it) => it.type === 'tree');
  const outside = [];
  for (let k = 0; k < 900 && outside.length < 260; k++) {
    const wx = X0 + rng() * (MAP_W / SCALE), wz = Z0 + rng() * (Z1 - Z0);
    if (Math.abs(wx) > TERRITORY_HALF - 4 || Math.abs(wz) > TERRITORY_HALF - 4) continue;
    if (cellId(t, wx, wz) !== OUTSIDE || grain(wx * 0.03, wz * 0.03) < 0.45) continue;
    outside.push({ x: wx, z: wz, s: 0.8 + rng() * 0.5 });
  }
  [...trees, ...outside].sort((a, b) => a.z - b.z).forEach((it) => inkTree(g, px(it.x), py(it.z), 7 * (it.s || 1), rng));

  // Confini: tratteggiati tra le aree, pieni verso l'esterno e la piazza.
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = (pts) => {
    g.beginPath();
    pts.forEach(([x, z], k) => (k ? g.lineTo(px(x), py(z)) : g.moveTo(px(x), py(z))));
  };
  for (const line of boundaryLines()) {
    const internal = line.a >= 0 && line.b >= 0;
    path(line.pts);
    if (internal) {
      g.setLineDash([12, 9]);
      g.strokeStyle = 'rgba(90,51,38,0.85)';
      g.lineWidth = 3;
      g.stroke();
      g.setLineDash([]);
    } else {
      g.strokeStyle = 'rgba(255,247,232,0.7)';
      g.lineWidth = 9;
      g.stroke();
      g.strokeStyle = INK;
      g.lineWidth = line.a === OUTSIDE || line.b === OUTSIDE ? 4.5 : 3;
      g.stroke();
    }
  }

  // Piazza: pavimento, quercia e cancelli.
  const p0x = px(-HUB_HALF), p0y = py(-HUB_HALF), ps = HUB_HALF * 2 * SCALE;
  g.fillStyle = '#ecd2b0';
  g.fillRect(p0x, p0y, ps, ps);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.strokeRect(p0x, p0y, ps, ps);
  inkTree(g, px(0), py(0), 13, rng);
  for (const gt of gates()) {
    g.save();
    g.translate(px(gt.x), py(gt.z));
    g.rotate(-gt.ry);
    g.fillStyle = '#c8603a';
    g.fillRect(-10, -4, 20, 8);
    g.strokeStyle = '#3a2410';
    g.lineWidth = 2;
    g.strokeRect(-10, -4, 20, 8);
    g.restore();
  }

  // Cornice, rosa dei venti e scala.
  compass(g, MAP_W - 78, 86, 46);
  const bar = 50 * SCALE;
  g.fillStyle = 'rgba(255,247,232,0.8)';
  g.fillRect(MAP_W - 196, MAP_H - 58, bar * 2 + 36, 38);
  g.fillStyle = INK;
  g.fillRect(MAP_W - 178, MAP_H - 34, bar, 7);
  g.strokeStyle = INK; g.lineWidth = 2;
  g.strokeRect(MAP_W - 178, MAP_H - 34, bar * 2, 7);
  g.font = "bold 13px 'Nunito', sans-serif";
  g.textAlign = 'left';
  g.fillText('0', MAP_W - 182, MAP_H - 42);
  g.fillText('100 m', MAP_W - 182 + bar * 2 - 18, MAP_H - 42);
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(122,74,48,0.55)';
  g.strokeRect(5, 5, MAP_W - 10, MAP_H - 10);
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.strokeRect(14, 14, MAP_W - 28, MAP_H - 28);
  baseCache = c;
  return c;
}

/** Maschera (in cache) dell'area i: velo per le aree chiuse e contorno di selezione. */
function zoneMask(i) {
  if (maskCache[i]) return maskCache[i];
  const t = territory();
  const c = document.createElement('canvas');
  c.width = MAP_W; c.height = MAP_H;
  const g = c.getContext('2d');
  const img = g.createImageData(MAP_W, MAP_H);
  for (let y = 0; y < MAP_H; y++) {
    const z = Z0 + (y + 0.5) / SCALE;
    for (let x = 0; x < MAP_W; x++) {
      if (cellId(t, X0 + (x + 0.5) / SCALE, z) !== i) continue;
      const o = (y * MAP_W + x) * 4;
      const stripe = ((x + y) % 16) < 3;
      img.data[o] = stripe ? 130 : 92; img.data[o + 1] = stripe ? 92 : 62; img.data[o + 2] = stripe ? 70 : 48; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  maskCache[i] = c;
  return c;
}

function drawLock(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineWidth = s * 0.16;
  g.strokeStyle = '#3b1f14';
  g.beginPath();
  g.arc(0, -s * 0.18, s * 0.3, Math.PI, 0);
  g.stroke();
  g.fillStyle = '#ff8a3d';
  g.lineWidth = s * 0.08;
  g.beginPath();
  g.roundRect(-s * 0.45, -s * 0.2, s * 0.9, s * 0.72, s * 0.12);
  g.fill();
  g.stroke();
  g.fillStyle = '#3b1f14';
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

export class MapView {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = MAP_W;
    canvas.height = MAP_H;
  }

  draw(session, player, selected = -1) {
    const g = this.canvas.getContext('2d');
    g.drawImage(baseCache || buildBase(), 0, 0);
    const t = territory();
    AREAS.forEach((def, i) => {
      if (session.isAreaUnlocked(i)) return;
      g.save();
      g.globalAlpha = 0.3;
      g.drawImage(zoneMask(i), 0, 0);
      g.restore();
    });
    if (selected >= 0) {
      // Contorno luminoso dell'area scelta nell'elenco.
      g.save();
      g.globalAlpha = 0.25;
      g.filter = 'blur(6px)';
      g.globalCompositeOperation = 'screen';
      g.drawImage(zoneMask(selected), 0, 0);
      g.restore();
      g.save();
      g.globalAlpha = 0.22;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(zoneMask(selected), 0, 0);
      g.restore();
    }
    AREAS.forEach((def, i) => {
      const z = t.zones[i];
      const x = px(z.labelX), y = py(z.labelZ);
      const unlocked = session.isAreaUnlocked(i);
      const big = i >= 2 ? 34 : i === 1 ? 26 : 19;
      const dark = '#3b1f14';
      label(g, `Area ${def.id}`, x, y - big * (unlocked ? 0.6 : 1.5), big * 0.62, unlocked ? '#7a3b2e' : '#ffd9b8', unlocked ? undefined : dark);
      label(g, def.name, x, y + (unlocked ? big * 0.25 : -big * 0.75), big, unlocked ? '#3b2330' : '#fff4e6', unlocked ? undefined : dark);
      if (!unlocked) drawLock(g, x, y + big * 0.45, big * 1.05);
      else label(g, `raccolto ${Math.round(session.field.completionRatio(i) * 100)}%`, x, y + big * 0.95, big * 0.5, '#5a3326');
    });
    label(g, 'Piazza', px(0), py(-HUB_HALF) - 13, 18, '#5a3326');
    if (player) {
      g.save();
      g.translate(px(player.position.x), py(player.position.z));
      g.rotate(-player.yaw);
      g.beginPath();
      g.moveTo(0, -18); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.closePath();
      g.fillStyle = '#ff6f3a';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#fff8ec';
      g.stroke();
      g.restore();
    }
  }
}
