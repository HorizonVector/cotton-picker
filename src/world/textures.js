/**
 * Texture procedurali generate su canvas (cartelli, tendone a righe).
 * Nessun asset esterno: il prototipo gira senza file grafici.
 */
import * as THREE from 'three';
import { mulberry32 } from '../logic/random.js';

/** Cartello con testo su più righe. lines: [{ text, size, color, weight }] */
export function makeSignTexture(lines, { width = 512, height = 256, bg = '#f4e9d0', border = '#5b3a1e' } = {}) {
  // Disegnato a risoluzione doppia: testo nitido anche da vicino.
  const c = document.createElement('canvas');
  c.width = width * 2;
  c.height = height * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  g.lineWidth = 14;
  g.strokeStyle = border;
  g.strokeRect(7, 7, width - 14, height - 14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = lines.reduce((s, l) => s + l.size * 1.25, 0);
  let y = height / 2 - total / 2;
  for (const l of lines) {
    y += (l.size * 1.25) / 2;
    g.font = `${l.weight || 'bold'} ${l.size}px "Trebuchet MS", system-ui, sans-serif`;
    g.fillStyle = l.color || '#3a2410';
    g.fillText(l.text, width / 2, y);
    y += (l.size * 1.25) / 2;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const cache = new Map();

/**
 * Texture su canvas. Le immagini uguali (stessa `key`) sono generate una volta sola
 * e condivise: ogni chiamata riceve un clone con il proprio `repeat`.
 */
function canvasTex(w, h, draw, { repeat = null, srgb = true, key = null } = {}) {
  if (key && cache.has(key)) {
    const t = cache.get(key).clone();
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
    t.needsUpdate = true;
    return t;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 8;
  if (key) cache.set(key, tex);
  return tex;
}

/** Assi di legno verticali ad alta risoluzione: venature, nodi, fughe e chiodi. */
export function makePlanksTexture(base = '#b27a45', planks = 6, repeat = [1, 1], seed = 1) {
  const rng = mulberry32(seed * 977 + planks);
  return canvasTex(1024, 1024, (g, w, h) => {
    const pw = w / planks;
    const col = new THREE.Color(base);
    for (let i = 0; i < planks; i++) {
      const k = 0.82 + rng() * 0.3;
      const x0 = i * pw;
      const grad = g.createLinearGradient(x0, 0, x0 + pw, 0);
      const c0 = `rgb(${col.r * 255 * k | 0},${col.g * 255 * k | 0},${col.b * 255 * k | 0})`;
      const c1 = `rgb(${col.r * 255 * k * 0.9 | 0},${col.g * 255 * k * 0.9 | 0},${col.b * 255 * k * 0.88 | 0})`;
      grad.addColorStop(0, c1); grad.addColorStop(0.5, c0); grad.addColorStop(1, c1);
      g.fillStyle = grad;
      g.fillRect(x0, 0, pw, h);
      // Venature fitte e ondulate.
      for (let v = 0; v < 26; v++) {
        g.strokeStyle = `rgba(${rng() < 0.5 ? '60,30,10' : '255,230,190'},${0.05 + rng() * 0.12})`;
        g.lineWidth = 0.8 + rng() * 2.2;
        g.beginPath();
        const x = x0 + 4 + rng() * (pw - 8);
        const amp = 3 + rng() * 8;
        g.moveTo(x, 0);
        for (let y = 0; y <= h; y += 32) g.lineTo(x + Math.sin(y * 0.012 + v) * amp, y);
        g.stroke();
      }
      // Nodi del legno con anelli.
      if (rng() < 0.6) {
        const nx = x0 + pw * (0.3 + rng() * 0.4), ny = rng() * h;
        for (let r = 4; r > 0; r--) {
          g.fillStyle = `rgba(70,35,15,${0.12 + (4 - r) * 0.08})`;
          g.beginPath();
          g.ellipse(nx, ny, r * 2.6, r * 6.5, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      // Fuga scura + bordo chiaro (bisello) tra le assi.
      g.fillStyle = 'rgba(30,14,4,0.75)';
      g.fillRect(x0, 0, 4, h);
      g.fillStyle = 'rgba(255,235,200,0.18)';
      g.fillRect(x0 + 4, 0, 2, h);
      // Chiodi in alto e in basso.
      for (const y of [h * 0.06, h * 0.94]) {
        g.fillStyle = 'rgba(40,40,45,0.9)';
        g.beginPath(); g.arc(x0 + pw / 2, y, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(200,200,210,0.6)';
        g.beginPath(); g.arc(x0 + pw / 2 - 1.2, y - 1.2, 1.6, 0, Math.PI * 2); g.fill();
      }
    }
  }, { repeat, key: `planks:${base}:${planks}:${seed}` });
}

/** Tegole in cotto a lastre squadrate (tetto del chiosco). */
export function makeRoofTilesTexture(repeat = [3, 2], seed = 3) {
  const rng = mulberry32(seed);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5e1d12';
    g.fillRect(0, 0, w, h);
    const rows = 10, cols = 8, tw = w / cols, th = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const x = c * tw + (r % 2 ? tw / 2 : 0) + 2;
        const y = r * th + 2;
        const k = 0.85 + rng() * 0.3;
        const grad = g.createLinearGradient(0, y, 0, y + th);
        grad.addColorStop(0, `rgb(${225 * k | 0},${95 * k | 0},${60 * k | 0})`);
        grad.addColorStop(0.85, `rgb(${170 * k | 0},${60 * k | 0},${38 * k | 0})`);
        grad.addColorStop(1, `rgb(${110 * k | 0},${35 * k | 0},${22 * k | 0})`);
        g.fillStyle = grad;
        g.fillRect(x, y, tw - 4, th - 4);
        // Graffi e macchie.
        for (let n = 0; n < 6; n++) {
          g.fillStyle = `rgba(${rng() < 0.5 ? '60,20,10' : '255,200,160'},${0.08 + rng() * 0.1})`;
          g.fillRect(x + rng() * (tw - 10), y + rng() * (th - 10), 2 + rng() * 10, 1 + rng() * 3);
        }
        g.fillStyle = 'rgba(255,220,190,0.25)';
        g.fillRect(x, y, tw - 4, 3);
      }
    }
  }, { repeat, key: `tiles:${seed}` });
}

/** Lastricato di pietra della piazza: lastre squadrate di varie misure con fughe. */
export function makePavingTexture(repeat = [5, 5], seed = 5) {
  const rng = mulberry32(seed);
  return canvasTex(2048, 2048, (g, w, h) => {
    g.fillStyle = '#6f6556';
    g.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng() * 120;
      while (x < w) {
        const sw = 170 + rng() * 170;
        const k = 0.86 + rng() * 0.22;
        const tint = rng();
        const base = tint < 0.33 ? [205, 192, 168] : tint < 0.66 ? [190, 180, 165] : [214, 200, 178];
        const x0 = x + 5, y0 = r * rh + 5, ww = sw - 10, hh = rh - 10;
        const grad = g.createLinearGradient(x0, y0, x0 + ww, y0 + hh);
        grad.addColorStop(0, `rgb(${base[0] * k * 1.05 | 0},${base[1] * k * 1.05 | 0},${base[2] * k * 1.05 | 0})`);
        grad.addColorStop(1, `rgb(${base[0] * k * 0.9 | 0},${base[1] * k * 0.9 | 0},${base[2] * k * 0.9 | 0})`);
        g.fillStyle = grad;
        g.fillRect(x0, y0, ww, hh);
        // Puntinatura della pietra.
        for (let n = 0; n < 220; n++) {
          g.fillStyle = `rgba(${rng() < 0.5 ? '90,80,65' : '250,245,230'},${0.1 + rng() * 0.18})`;
          g.fillRect(x0 + rng() * ww, y0 + rng() * hh, 1.5 + rng() * 3, 1.5 + rng() * 3);
        }
        // Crepe sottili.
        if (rng() < 0.35) {
          g.strokeStyle = 'rgba(70,60,50,0.45)';
          g.lineWidth = 1.5;
          g.beginPath();
          let cx = x0 + rng() * ww, cy = y0;
          g.moveTo(cx, cy);
          for (let s = 0; s < 6; s++) { cx += (rng() - 0.5) * 40; cy += hh / 6; g.lineTo(cx, cy); }
          g.stroke();
        }
        // Bisello: luce in alto a sinistra, ombra in basso a destra.
        g.fillStyle = 'rgba(255,250,235,0.28)';
        g.fillRect(x0, y0, ww, 4); g.fillRect(x0, y0, 4, hh);
        g.fillStyle = 'rgba(40,30,20,0.3)';
        g.fillRect(x0, y0 + hh - 4, ww, 4); g.fillRect(x0 + ww - 4, y0, 4, hh);
        x += sw;
      }
    }
    // Erbetta e muschio nelle fughe.
    for (let n = 0; n < 1400; n++) {
      g.fillStyle = `rgba(${80 + rng() * 40 | 0},${120 + rng() * 50 | 0},${50 + rng() * 20 | 0},${0.35 + rng() * 0.3})`;
      const r = Math.floor(rng() * rows);
      g.fillRect(rng() * w, r * rh - 3 + rng() * 6, 3 + rng() * 8, 2 + rng() * 3);
    }
  }, { repeat, key: `paving:${seed}` });
}

/** Tela di juta per le balle di cotone e i sacchi. */
export function makeBurlapTexture() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9ab7a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 6) {
      g.fillStyle = 'rgba(120,90,50,0.3)';
      g.fillRect(i, 0, 2, h);
      g.fillRect(0, i, w, 2);
      g.fillStyle = 'rgba(255,240,210,0.15)';
      g.fillRect(i + 3, 0, 1, h);
    }
  }, { repeat: [2, 2], key: 'burlap' });
}

/** Tendone a righe con bordo smerlato (usa alphaTest). */
export function makeAwningTexture(a = '#e2483a', b = '#fff6e6', stripes = 10) {
  return canvasTex(1024, 512, (g, w, h) => {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(i * sw, 0, sw, h * 0.8);
      // Smerlo: semicerchio sotto ogni striscia.
      g.beginPath();
      g.arc(i * sw + sw / 2, h * 0.8, sw / 2, 0, Math.PI);
      g.fill();
    }
    // Leggera ombra delle pieghe.
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

/** Tessuto a quadri (camicia del contadino). */
export function makePlaidTexture(c1 = '#c8372d', c2 = '#7a1d17') {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = c1;
    g.fillRect(0, 0, w, h);
    g.fillStyle = c2;
    g.globalAlpha = 0.6;
    g.fillRect(0, 12, w, 10);
    g.fillRect(12, 0, 10, h);
    g.fillRect(0, 44, w, 4);
    g.fillRect(44, 0, 4, h);
  }, { repeat: [2, 2] });
}
