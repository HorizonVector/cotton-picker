/**
 * MenuBackground – sfondo animato della schermata iniziale, disegnato in 2D.
 *
 * Un tramonto calmo: cielo caldo, un grande sole rosso che scende piano piano
 * dietro le montagne, colline coperte di file di cotone e, in primo piano,
 * piante di cotone che oscillano lentamente nel vento. Lucciole e pollini
 * fluttuano nell'aria. Il ciclo dura ~80 s e ricomincia con una dissolvenza.
 *
 * I livelli fissi (cielo, montagne, colline) sono pre-disegnati su canvas
 * fuori schermo a ogni ridimensionamento; a ogni fotogramma si ridisegnano
 * solo il sole, i riflessi, le piante in primo piano e le particelle.
 */

const CYCLE = 80;      // secondi per un tramonto completo
const FADE = 5;        // secondi di dissolvenza tra un ciclo e il successivo

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** Profilo di cresta: somma di sinusoidi + rumore, valori 0..1. */
function ridge(rng, n, rough) {
  const pts = [];
  const ph = [rng() * 6, rng() * 6, rng() * 6, rng() * 6];
  let walk = 0;
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    walk += (rng() - 0.5) * rough;
    walk *= 0.92;
    pts.push(
      0.5 + Math.sin(x * 3.1 + ph[0]) * 0.28 + Math.sin(x * 7.3 + ph[1]) * 0.13 +
      Math.sin(x * 17 + ph[2]) * 0.05 + Math.sin(x * 41 + ph[3]) * 0.018 + walk,
    );
  }
  return pts;
}

export class MenuBackground {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'menu-anim';
    this.ctx = this.canvas.getContext('2d');
    this.running = false;
    this.t0 = performance.now();
    this.fixedTime = null; // per le catture: tempo impostato a mano
    this._onResize = () => this._resize();
    this._build();
  }

  /** Dati casuali stabili (stesso seme a ogni avvio). */
  _build() {
    const rng = mulberry32(20261222);
    const peak = (pts, c, w, hgt) => pts.map((v, i) => v + hgt * Math.exp(-(((i / (pts.length - 1)) - c) ** 2) / (2 * w * w)));
    this.far = peak(peak(ridge(rng, 260, 0.03), 0.78, 0.07, 0.55), 0.3, 0.09, 0.35);
    this.mid = peak(ridge(rng, 260, 0.05), 0.62, 0.08, 0.3);
    this.clouds = Array.from({ length: 16 }, (_, i) => ({
      x: rng(), y: 0.05 + (i / 16) * 0.34 + rng() * 0.03, w: 0.22 + rng() * 0.3, h: 0.008 + rng() * 0.014, s: 0.002 + rng() * 0.002, seed: rng() * 1000,
    }));
    // Piante in primo piano (sinistra e destra, come una cornice) e qualcuna più indietro.
    this.plants = [];
    const add = (x, h, lean, scale) => this.plants.push({ x, h, lean, scale, seed: Math.floor(rng() * 1e9), phase: rng() * 6.28 });
    // v0.7: inquadratura più larga ("dezoomata"): piante più piccole e spostate ai lati.
    add(0.03, 0.44, 0.1, 1.2); add(0.12, 0.36, -0.06, 1.0); add(-0.03, 0.34, 0.2, 1.05);
    add(0.97, 0.45, -0.1, 1.2); add(0.88, 0.36, 0.06, 1.0); add(1.03, 0.33, -0.2, 1.05);
    add(0.22, 0.22, 0.04, 0.7); add(0.79, 0.23, -0.04, 0.7); add(0.31, 0.16, -0.03, 0.55); add(0.69, 0.17, 0.05, 0.55);
    this.plants.sort((a, b) => a.scale - b.scale); // prima i più lontani
    for (const p of this.plants) p.shape = this._plantShape(p);
    this.motes = Array.from({ length: 70 }, () => ({ x: rng(), y: 0.25 + rng() * 0.75, r: 0.6 + rng() * 1.8, s: 0.2 + rng() * 0.8, ph: rng() * 6.28 }));
  }

  /** Struttura di una pianta: rami (unità = altezza), foglie lobate e capsule. */
  _plantShape(p) {
    const rng = mulberry32(p.seed);
    const branches = [];
    const bolls = [];
    const leaves = [];
    // Fusto principale leggermente curvo.
    const top = { x: p.lean * 0.5, y: -1 };
    const stemPt = (t) => ({ x: top.x * t * t + Math.sin(t * 3) * 0.02, y: -t });
    for (let i = 0; i < 8; i++) {
      const a = stemPt(i / 8), b = stemPt((i + 1) / 8);
      branches.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, w: 0.05 * (1 - i / 10), depth: 0 });
    }
    const nb = 9 + Math.floor(rng() * 3);
    for (let i = 0; i < nb; i++) {
      const t = 0.18 + (i / nb) * 0.78;
      const side = i % 2 ? 1 : -1;
      const o = stemPt(t);
      const len = (0.34 + rng() * 0.16) * (1.2 - t * 0.75);
      const ang = -Math.PI / 2 + side * (0.75 + rng() * 0.45) * (1.05 - t * 0.35);
      // ramo arcuato in 3 segmenti
      let px = o.x, py = o.y;
      for (let k = 1; k <= 3; k++) {
        const kk = k / 3;
        const nx = o.x + Math.cos(ang) * len * kk, ny = o.y + Math.sin(ang) * len * kk + kk * kk * len * 0.18;
        branches.push({ x0: px, y0: py, x1: nx, y1: ny, w: 0.022 * (1.2 - kk * 0.5), depth: 1 });
        if (k === 2 && rng() > 0.35) leaves.push({ x: nx, y: ny, s: 0.11 + rng() * 0.05, a: ang + side * 0.5 });
        px = nx; py = ny;
      }
      const roll = rng();
      bolls.push({ x: px, y: py - 0.02, r: 0.07 + rng() * 0.025, rot: rng() * 6.28, kind: roll > 0.14 ? 'open' : roll > 0.06 ? 'green' : 'dry' });
      if (rng() > 0.5) leaves.push({ x: lerp(o.x, px, 0.3), y: lerp(o.y, py, 0.3) + 0.03, s: 0.13 + rng() * 0.05, a: ang - side * 0.6 });
    }
    const tp = stemPt(1);
    bolls.push({ x: tp.x, y: tp.y - 0.04, r: 0.075, rot: rng() * 6.28, kind: 'open' });
    // foglie grandi in basso
    for (let i = 0; i < 4; i++) leaves.push({ x: (rng() - 0.5) * 0.2, y: -0.1 - rng() * 0.2, s: 0.16 + rng() * 0.06, a: -Math.PI / 2 + (rng() - 0.5) * 2.4 });
    leaves.sort(() => rng() - 0.5);
    return { branches, bolls, leaves };
  }

  start(root = document.body) {
    if (!this.canvas.isConnected) root.prepend(this.canvas);
    if (this.running) return;
    this.running = true;
    window.addEventListener('resize', this._onResize);
    this._resize();
    const loop = () => {
      if (!this.running) return;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this._onResize);
    this.canvas.remove();
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(320, Math.round(window.innerWidth * dpr));
    const h = Math.max(200, Math.round(window.innerHeight * dpr));
    if (w === this.W && h === this.H) return;
    this.W = this.canvas.width = w;
    this.H = this.canvas.height = h;
    this.horizon = h * 0.56;
    this.layers = null; // ridisegnati alla prossima draw
  }

  _off() {
    const c = document.createElement('canvas');
    c.width = this.W; c.height = this.H;
    return c;
  }

  /** Livelli fissi, pre-disegnati: montagne lontane, medie e colline col cotone. */
  _buildLayers() {
    const { W, H } = this;
    const hz = this.horizon;
    const mk = (pts, base, amp, top, bottom, rim) => {
      const c = this._off(); const g = c.getContext('2d');
      g.beginPath(); g.moveTo(0, H);
      pts.forEach((v, i) => g.lineTo((i / (pts.length - 1)) * W, base - v * amp));
      g.lineTo(W, H); g.closePath();
      const gr = g.createLinearGradient(0, base - amp, 0, base + amp * 0.2);
      gr.addColorStop(0, top); gr.addColorStop(1, bottom);
      g.fillStyle = gr; g.fill();
      if (rim) { // luce del tramonto sul profilo
        g.save(); g.clip();
        g.lineWidth = Math.max(2, H * 0.004);
        g.strokeStyle = rim;
        g.beginPath();
        pts.forEach((v, i) => g[i ? 'lineTo' : 'moveTo']((i / (pts.length - 1)) * W, base - v * amp + 1));
        g.stroke(); g.restore();
      }
      return c;
    };
    const far = mk(this.far, hz - H * 0.03, H * 0.15, '#8a5f8e', '#d0908a', 'rgba(255,190,150,0.7)');
    const mid = mk(this.mid, hz + H * 0.03, H * 0.1, '#6a4262', '#9a6466', 'rgba(255,150,110,0.7)');

    // Colline: tre fasce ondulate con file di cotone che seguono il pendio.
    const hills = this._off(); const g = hills.getContext('2d');
    const rng = mulberry32(77);
    const bands = [
      { y: hz + H * 0.05, amp: H * 0.035, f: 2.1, ph: 0.4, top: '#9c8a4a', bot: '#7c7a3c', rows: 9, dot: 1.1 },
      { y: hz + H * 0.11, amp: H * 0.045, f: 1.5, ph: 2.2, top: '#8f8a40', bot: '#6c7434', rows: 11, dot: 1.7 },
    ];
    const hillY = (b, x) => b.y - Math.sin((x / W) * Math.PI * b.f + b.ph) * b.amp - Math.sin((x / W) * 9 + b.ph) * b.amp * 0.15;
    for (const b of bands) {
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) g.lineTo(x, hillY(b, x));
      g.lineTo(W, H); g.closePath();
      const gr = g.createLinearGradient(0, b.y - b.amp, 0, H);
      gr.addColorStop(0, b.top); gr.addColorStop(0.5, b.bot); gr.addColorStop(1, '#3f4a20');
      g.fillStyle = gr; g.fill();
      // luce calda radente sul crinale
      g.save(); g.clip();
      const rimG = g.createLinearGradient(0, b.y - b.amp * 1.2, 0, b.y + b.amp * 0.8);
      rimG.addColorStop(0, 'rgba(255,170,90,0.45)'); rimG.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = rimG; g.fillRect(0, b.y - b.amp * 2, W, b.amp * 3);
      // file di cotone: puntini bianchi lungo curve parallele al crinale
      for (let r = 0; r < b.rows; r++) {
        const off = (r + 0.6) * (H * 0.011) * (1 + r * 0.12) * (b.dot / 1.6);
        const step = b.dot * 2.6 + r * 0.5;
        for (let x = (r % 2) * step * 0.5; x <= W; x += step) {
          const y = hillY(b, x) + off + (rng() - 0.5) * b.dot * 1.6;
          if (rng() < 0.12) continue;
          const rr = b.dot * (0.75 + r * 0.06) * (0.7 + rng() * 0.6);
          g.fillStyle = 'rgba(70,60,20,0.35)';
          g.beginPath(); g.arc(x + rr * 0.3, y + rr * 0.45, rr, 0, 6.283); g.fill();
          g.fillStyle = rng() > 0.5 ? '#fff1de' : '#ffe2c2';
          g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill();
        }
      }
      g.restore();
    }
    // Campo in prospettiva: file di piante che convergono verso l'orizzonte,
    // con un viottolo di terra al centro (disegnato da lontano a vicino).
    const vx = W * 0.5, vy = hz + H * 0.02;
    const fieldTop = hz + H * 0.15;
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) g.lineTo(x, fieldTop - Math.sin((x / W) * Math.PI) * H * 0.03);
    g.lineTo(W, H); g.closePath();
    const fg = g.createLinearGradient(0, fieldTop - H * 0.03, 0, H);
    fg.addColorStop(0, '#7f7a36'); fg.addColorStop(0.4, '#5f6428'); fg.addColorStop(1, '#3c3f18');
    g.fillStyle = fg; g.fill();
    g.save(); g.clip();
    // viottolo
    g.fillStyle = '#a87a4a';
    g.beginPath(); g.moveTo(vx - W * 0.005, vy); g.lineTo(vx + W * 0.005, vy); g.lineTo(vx + W * 0.16, H); g.lineTo(vx - W * 0.16, H); g.fill();
    const pg = g.createLinearGradient(0, fieldTop, 0, H);
    pg.addColorStop(0, 'rgba(255,170,110,0.35)'); pg.addColorStop(1, 'rgba(60,30,10,0.35)');
    g.fillStyle = pg; g.fill();
    const depths = [];
    for (let d = 14; d >= 1.5; d /= 1.11) depths.push(d); // v0.7: niente file troppo vicine
    for (const d of depths) {
      const y = vy + (H * 0.42) / d;
      if (y < fieldTop - H * 0.02) continue;
      const sc = H / d;
      for (let row = -16; row <= 16; row++) {
        if (row === 0) continue;
        const rx = row * 0.09 + Math.sign(row) * 0.08;      // posizione laterale (in "metri" di schermo)
        const x = vx + (rx * W) / d * 0.9 + (rng() - 0.5) * sc * 0.02;
        if (x < -sc * 0.1 || x > W + sc * 0.1) continue;
        const r = sc * 0.032 * (0.8 + rng() * 0.4);
        // cespuglio
        g.fillStyle = 'rgba(30,30,10,0.35)';
        g.beginPath(); g.ellipse(x, y + r * 0.2, r * 1.3, r * 0.5, 0, 0, 6.283); g.fill();
        for (let k = 0; k < 4; k++) {
          g.fillStyle = k === 3 ? '#7c8a3a' : ['#3f5a24', '#4a6628', '#56702c'][k];
          g.beginPath(); g.arc(x + (rng() - 0.5) * r * 1.2, y - r * (0.5 + rng() * 0.6), r * (0.55 + rng() * 0.3), 0, 6.283); g.fill();
        }
        // batuffoli
        const nb = 3 + Math.floor(rng() * 4);
        for (let k = 0; k < nb; k++) {
          const bx = x + (rng() - 0.5) * r * 1.8, by = y - r * (0.4 + rng() * 1.2), br = r * (0.22 + rng() * 0.12);
          g.fillStyle = '#c9b7a8'; g.beginPath(); g.arc(bx, by + br * 0.2, br, 0, 6.283); g.fill();
          g.fillStyle = rng() > 0.4 ? '#fff4e6' : '#ffe0c0'; g.beginPath(); g.arc(bx - br * 0.1, by - br * 0.1, br * 0.85, 0, 6.283); g.fill();
        }
      }
    }
    g.restore();
    // fienile lontano sulla collina di destra
    const bx = W * 0.74, by = hillY(bands[0], W * 0.74) + H * 0.004, s = H * 0.03;
    g.fillStyle = '#7a2f22';
    g.beginPath(); g.moveTo(bx - s, by); g.lineTo(bx - s, by - s * 0.9); g.lineTo(bx, by - s * 1.6); g.lineTo(bx + s, by - s * 0.9); g.lineTo(bx + s, by); g.fill();
    g.fillStyle = '#4a1d16'; g.fillRect(bx - s * 0.3, by - s * 0.6, s * 0.6, s * 0.6);
    g.fillStyle = 'rgba(255,190,120,0.5)'; g.fillRect(bx - s, by - s * 0.9, s * 0.12, s * 0.9);
    // alberelli sparsi sui crinali
    for (let i = 0; i < 14; i++) {
      const b = bands[i % 2];
      const x = rng() * W; const y = hillY(b, x) + 2; const r = (b.dot + 2) * (2.5 + rng() * 2.5);
      g.fillStyle = '#4b4a22'; g.fillRect(x - r * 0.08, y - r * 0.4, r * 0.16, r * 0.5);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = k < 3 ? '#5f6a2c' : '#a08a40';
        g.beginPath(); g.arc(x + (rng() - 0.5) * r * 0.8, y - r * 0.8 - rng() * r * 0.4, r * (0.45 + rng() * 0.2), 0, 6.283); g.fill();
      }
    }
    this.layers = { far, mid, hills };
  }

  /** Nuvole a strisce del tramonto: sotto illuminate di arancio, sopra rosa/viola. */
  _cloud(g, c, t, light, sunX, sunY) {
    const { W, H } = this;
    const x = ((c.x + t * c.s) % 1.4 - 0.2) * W;
    const y = c.y * H, w = c.w * W, h = c.h * H;
    const rng = mulberry32(c.seed);
    const near = clamp01(1 - Math.hypot(x - sunX, (y - sunY) * 2) / (W * 0.6)); // vicino al sole = più luminosa
    const n = 9;
    for (let pass = 0; pass < 2; pass++) {
      const col = pass === 0
        ? `rgba(${lerp(120, 170, light) | 0},${lerp(70, 90, light) | 0},${lerp(110, 120, light) | 0},0.5)`
        : `rgba(255,${lerp(130, 200, near * light) | 0},${lerp(110, 120, near) | 0},${0.35 + near * 0.45})`;
      g.fillStyle = col;
      const r2 = mulberry32(c.seed);
      for (let i = 0; i < n; i++) {
        const bx = x + (i / (n - 1) - 0.5) * w, rr = h * (0.6 + r2() * 0.9) * (1 - Math.abs(i / (n - 1) - 0.5));
        g.beginPath();
        g.ellipse(bx, y + (pass ? h * 0.25 : -h * 0.1), w / n * 1.3, rr * 1.6, 0, 0, 6.283);
        g.fill();
      }
    }
    void rng;
  }

  /** Disegna una scena completa al tempo t (secondi). */
  _scene(g, t) {
    const { W, H } = this;
    const hz = this.horizon;
    const p = (t % CYCLE) / CYCLE;              // 0 → 1: avanzamento del tramonto
    const sunR = H * 0.066;
    const sunX = W * (0.74 - 0.03 * p);
    const sunY = lerp(hz - H * 0.34, hz + H * 0.02, smooth(p));
    const light = 0.35 + 0.65 * clamp01(1 - (sunY - (hz - H * 0.34)) / (H * 0.36)); // 1 = sole alto, 0 = tramontato

    // Cielo: dal viola in alto all'arancio/giallo all'orizzonte; si scurisce col tramonto.
    const sky = g.createLinearGradient(0, 0, 0, hz + H * 0.05);
    sky.addColorStop(0, `rgb(${lerp(62, 92, light) | 0},${lerp(42, 62, light) | 0},${lerp(92, 110, light) | 0})`);
    sky.addColorStop(0.45, `rgb(${lerp(190, 232, light) | 0},${lerp(88, 120, light) | 0},${lerp(96, 96, light) | 0})`);
    sky.addColorStop(0.8, `rgb(255,${lerp(130, 170, light) | 0},${lerp(80, 90, light) | 0})`);
    sky.addColorStop(1, `rgb(255,${lerp(170, 214, light) | 0},${lerp(110, 140, light) | 0})`);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // stelline che compaiono quando il sole è sceso
    if (light < 0.55) {
      const rng = mulberry32(9);
      g.fillStyle = `rgba(255,240,220,${(0.55 - light) * 2})`;
      for (let i = 0; i < 60; i++) { const sx = rng() * W, sy = rng() * hz * 0.45; g.fillRect(sx, sy, 1.5, 1.5); }
    }
    // Bagliore attorno al sole.
    const glow = g.createRadialGradient(sunX, sunY, sunR * 0.5, sunX, sunY, H * 0.75);
    glow.addColorStop(0, 'rgba(255,150,80,0.75)');
    glow.addColorStop(0.25, 'rgba(255,110,60,0.35)');
    glow.addColorStop(1, 'rgba(255,90,60,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    for (const c of this.clouds) this._cloud(g, c, t, light, sunX, sunY);
    // Sole rosso, leggermente schiacciato vicino all'orizzonte.
    const squash = 1 - clamp01((sunY - (hz - H * 0.12)) / (H * 0.2)) * 0.08;
    const sg = g.createRadialGradient(sunX, sunY - sunR * 0.3, sunR * 0.1, sunX, sunY, sunR);
    sg.addColorStop(0, '#ffd27a'); sg.addColorStop(0.45, '#ff7a3a'); sg.addColorStop(1, '#e8322a');
    g.fillStyle = sg;
    g.beginPath(); g.ellipse(sunX, sunY, sunR, sunR * squash, 0, 0, 6.283); g.fill();
    // Montagne e colline (il sole sparisce dietro).
    g.drawImage(this.layers.far, 0, 0);
    // velo di foschia calda tra le montagne
    const haze = g.createLinearGradient(0, hz - H * 0.12, 0, hz + H * 0.06);
    haze.addColorStop(0, 'rgba(255,150,110,0)'); haze.addColorStop(1, `rgba(255,${lerp(130, 170, light) | 0},120,0.45)`);
    g.fillStyle = haze; g.fillRect(0, hz - H * 0.12, W, H * 0.18);
    g.drawImage(this.layers.mid, 0, 0);
    g.drawImage(this.layers.hills, 0, 0);
    // luce che cala: le colline si scuriscono e si tingono di viola
    g.fillStyle = `rgba(60,25,60,${(1 - light) * 0.38})`;
    g.fillRect(0, hz - H * 0.25, W, H);

    // Piante in primo piano che oscillano.
    for (const pl of this.plants) this._plant(g, pl, t, light);

    // Pollini/lucciole che fluttuano.
    for (const m of this.motes) {
      const x = ((m.x + Math.sin(t * 0.07 * m.s + m.ph) * 0.03 + t * 0.003 * m.s) % 1) * W;
      const y = (m.y + Math.sin(t * 0.3 * m.s + m.ph) * 0.02) * H;
      const a = 0.35 + 0.35 * Math.sin(t * 1.3 * m.s + m.ph);
      g.fillStyle = `rgba(255,${lerp(200, 230, light) | 0},140,${a})`;
      g.beginPath(); g.arc(x, y, m.r * (H / 700), 0, 6.283); g.fill();
    }
    // Vignetta calda.
    const v = g.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.5, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,12,10,0.5)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  }

  _plant(g, pl, t, light) {
    const { W, H } = this;
    const s = H * pl.h;
    const baseX = pl.x * W, baseY = H * 1.02;
    // oscillazione lenta e calma (due frequenze per un movimento naturale)
    const sway = (Math.sin(t * 0.55 + pl.phase) * 0.6 + Math.sin(t * 0.23 + pl.phase * 1.7) * 0.4) * 0.035 / pl.scale;
    const pt = (x, y) => {
      // più in alto = più spostamento (il fusto si piega dalla base)
      const k = -y;
      const a = sway * k * k;
      return [baseX + (x + Math.sin(a) * 0.9 * k) * s, baseY + y * s + (1 - Math.cos(a)) * s * 0.2];
    };
    const sh = pl.shape;
    const shade = 0.6 + 0.4 * light;
    // rami
    g.lineCap = 'round';
    for (const b of sh.branches) {
      const [x0, y0] = pt(b.x0, b.y0), [x1, y1] = pt(b.x1, b.y1);
      const [cx, cy] = pt(lerp(b.x0, b.x1, 0.5) + (b.x1 - b.x0) * 0.1, lerp(b.y0, b.y1, 0.5) - 0.04);
      g.strokeStyle = `rgb(${92 * shade | 0},${54 * shade | 0},${34 * shade | 0})`;
      g.lineWidth = Math.max(1, b.w * s * (b.depth ? 1 : 1.2));
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
      // filo di luce sul lato del sole
      g.strokeStyle = `rgba(255,150,90,${0.35 * light})`;
      g.lineWidth = Math.max(0.5, b.w * s * 0.35);
      g.beginPath(); g.moveTo(x0 + 1, y0); g.quadraticCurveTo(cx + 1, cy, x1 + 1, y1); g.stroke();
    }
    // foglie palmate a 3-5 lobi, come quelle del cotone
    for (const l of sh.leaves) {
      const [x, y] = pt(l.x, l.y);
      const r = l.s * s;
      g.save(); g.translate(x, y); g.rotate(l.a + Math.PI / 2 + sway * 2.5 + Math.sin(t * 0.9 + l.x * 40) * 0.05);
      const lobe = (ang, len, wid) => {
        g.save(); g.rotate(ang);
        g.beginPath(); g.moveTo(0, 0);
        g.bezierCurveTo(-wid, -len * 0.3, -wid * 0.8, -len * 0.85, 0, -len);
        g.bezierCurveTo(wid * 0.8, -len * 0.85, wid, -len * 0.3, 0, 0);
        g.fill(); g.restore();
      };
      const base = `rgb(${62 * shade | 0},${100 * shade | 0},${38 * shade | 0})`;
      g.fillStyle = base;
      lobe(0, r * 1.25, r * 0.5); lobe(-0.75, r, r * 0.42); lobe(0.75, r, r * 0.42); lobe(-1.4, r * 0.65, r * 0.3); lobe(1.4, r * 0.65, r * 0.3);
      g.fillStyle = `rgba(255,170,90,${0.28 * light})`;
      lobe(0.75, r, r * 0.42); lobe(1.4, r * 0.65, r * 0.3);
      g.strokeStyle = 'rgba(25,45,15,0.55)'; g.lineWidth = Math.max(0.6, r * 0.04);
      g.beginPath();
      for (const a of [0, -0.75, 0.75]) { g.moveTo(0, 0); g.lineTo(Math.sin(a) * r * 0.9, -Math.cos(a) * r * 0.9); }
      g.stroke();
      g.restore();
    }
    // batuffoli
    for (const b of sh.bolls) {
      const [x, y] = pt(b.x, b.y);
      const r = b.r * s;
      g.save(); g.translate(x, y); g.rotate(b.rot * 0.2 + sway * 1.5);
      // brattee scure dietro
      g.fillStyle = `rgb(${88 * shade | 0},${52 * shade | 0},${30 * shade | 0})`;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.283 + b.rot;
        g.beginPath(); g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.55, r * 0.22, a, 0, 6.283); g.fill();
      }
      if (b.kind === 'open') {
        const lobes = [[-0.38, -0.05], [0.38, -0.05], [0, -0.42], [-0.22, 0.34], [0.24, 0.34]];
        // ombra
        g.fillStyle = `rgb(${200 * shade | 0},${170 * shade | 0},${160 * shade | 0})`;
        for (const [dx, dy] of lobes) { g.beginPath(); g.arc(dx * r, dy * r + r * 0.06, r * 0.5, 0, 6.283); g.fill(); }
        // corpo morbido
        for (const [dx, dy] of lobes) {
          const lg = g.createRadialGradient(dx * r + r * 0.15, dy * r - r * 0.15, r * 0.05, dx * r, dy * r, r * 0.5);
          lg.addColorStop(0, '#fffaf2');
          lg.addColorStop(0.6, `rgb(${246 * shade | 0},${232 * shade | 0},${222 * shade | 0})`);
          lg.addColorStop(1, `rgb(${210 * shade | 0},${188 * shade | 0},${180 * shade | 0})`);
          g.fillStyle = lg;
          g.beginPath(); g.arc(dx * r, dy * r, r * 0.44, 0, 6.283); g.fill();
        }
        // riflesso caldo del tramonto
        g.fillStyle = `rgba(255,170,110,${0.35 * light})`;
        for (const [dx, dy] of lobes) { g.beginPath(); g.arc(dx * r + r * 0.12, dy * r - r * 0.16, r * 0.2, 0, 6.283); g.fill(); }
      } else if (b.kind === 'dry') {
        g.fillStyle = `rgb(${120 * shade | 0},${78 * shade | 0},${45 * shade | 0})`;
        g.beginPath(); g.ellipse(0, 0, r * 0.35, r * 0.42, 0, 0, 6.283); g.fill();
      } else {
        g.fillStyle = `rgb(${110 * shade | 0},${130 * shade | 0},${55 * shade | 0})`;
        g.beginPath(); g.ellipse(0, 0, r * 0.4, r * 0.5, 0, 0, 6.283); g.fill();
      }
      g.restore();
    }
  }

  draw() {
    if (!this.W) this._resize();
    if (!this.layers) this._buildLayers();
    const t = this.fixedTime ?? (performance.now() - this.t0) / 1000;
    const g = this.ctx;
    this._scene(g, t);
    // dissolvenza verso l'inizio del ciclo successivo
    const into = t % CYCLE;
    if (into > CYCLE - FADE) {
      if (!this.buf) this.buf = this._off();
      if (this.buf.width !== this.W || this.buf.height !== this.H) { this.buf.width = this.W; this.buf.height = this.H; }
      this._scene(this.buf.getContext('2d'), t + (CYCLE - into));
      g.globalAlpha = smooth((into - (CYCLE - FADE)) / FADE);
      g.drawImage(this.buf, 0, 0);
      g.globalAlpha = 1;
    }
  }
}
