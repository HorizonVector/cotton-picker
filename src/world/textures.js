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

export function makeStripesTexture(a = '#d9412b', b = '#f6efe2', stripes = 8) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  const w = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? b : a;
    g.fillRect(i * w, 0, w, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Leggera texture di rumore per il terreno (righe di aratura). */
export function makeSoilTexture(hex) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const base = new THREE.Color(hex);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, y, 128, 5);
  }
  for (let i = 0; i < 900; i++) {
    const s = Math.random() * 0.25;
    g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${s})` : `rgba(255,255,255,${s * 0.5})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
