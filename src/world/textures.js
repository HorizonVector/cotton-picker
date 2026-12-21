/**
 * Texture procedurali generate su canvas (cartelli, tendone a righe).
 * Nessun asset esterno: il prototipo gira senza file grafici.
 */
import * as THREE from 'three';

/** Cartello con testo su più righe. lines: [{ text, size, color, weight }] */
export function makeSignTexture(lines, { width = 512, height = 256, bg = '#f4e9d0', border = '#5b3a1e' } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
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
  tex.anisotropy = 4;
  return tex;
}



function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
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
  tex.anisotropy = 4;
  return tex;
}

/** Assi di legno verticali con venature e fughe scure. */
export function makePlanksTexture(base = '#b27a45', planks = 6, repeat = [1, 1]) {
  return canvasTex(256, 256, (g, w, h) => {
    const pw = w / planks;
    const col = new THREE.Color(base);
    for (let i = 0; i < planks; i++) {
      const k = 0.85 + Math.random() * 0.3;
      g.fillStyle = `rgb(${col.r * 255 * k | 0},${col.g * 255 * k | 0},${col.b * 255 * k | 0})`;
      g.fillRect(i * pw, 0, pw, h);
      g.strokeStyle = 'rgba(60,30,10,0.18)';
      g.lineWidth = 1;
      for (let v = 0; v < 6; v++) {
        g.beginPath();
        const x = i * pw + Math.random() * pw;
        g.moveTo(x, 0);
        g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.6, x + 3, h);
        g.stroke();
      }
      if (Math.random() < 0.5) { // nodo del legno
        g.fillStyle = 'rgba(70,35,15,0.35)';
        g.beginPath();
        g.ellipse(i * pw + pw / 2, Math.random() * h, 3, 6, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(40,20,8,0.55)';
      g.fillRect(i * pw, 0, 2, h);
    }
  }, { repeat });
}

/** Tegole rosse a scaglie per il tetto del chiosco. */
export function makeRoofTilesTexture(repeat = [3, 2]) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8f2f1f';
    g.fillRect(0, 0, w, h);
    const rows = 6, cols = 6, tw = w / cols, th = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < cols + 1; c++) {
        const x = c * tw + (r % 2 ? tw / 2 : 0);
        const y = r * th;
        const grad = g.createLinearGradient(0, y, 0, y + th);
        grad.addColorStop(0, '#d9573a');
        grad.addColorStop(1, '#a63a24');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + tw, y);
        g.lineTo(x + tw, y + th * 0.6);
        g.quadraticCurveTo(x + tw / 2, y + th * 1.25, x, y + th * 0.6);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(80,20,10,0.6)';
        g.lineWidth = 2;
        g.stroke();
      }
    }
  }, { repeat });
}

/** Tela di juta per le balle di cotone. */
export function makeBurlapTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c9ab7a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) {
      g.fillStyle = 'rgba(120,90,50,0.25)';
      g.fillRect(i, 0, 1, h);
      g.fillRect(0, i, w, 1);
    }
  }, { repeat: [2, 2] });
}

/** Tendone a righe con bordo smerlato (usa alphaTest). */
export function makeAwningTexture(a = '#e2483a', b = '#fff6e6', stripes = 10) {
  return canvasTex(512, 256, (g, w, h) => {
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
