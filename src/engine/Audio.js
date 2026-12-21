/**
 * Audio – effetti sonori sintetizzati con Web Audio API (nessun file audio richiesto).
 * L'AudioContext si crea al primo gesto dell'utente (regola dei browser).
 */
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.6;
  }

  /** Da chiamare in un gestore di click/tasto. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  _tone({ freq = 440, to = null, type = 'sine', dur = 0.15, gain = 0.3, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.12, gain = 0.2, freq = 2000, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
  }

  /** Fruscio durante la raccolta (chiamato a intervalli). */
  rustle() { this._noise({ dur: 0.08, gain: 0.08, freq: 3000 + Math.random() * 1500 }); }
  /** "Pop" a raccolta completata. */
  pick() { this._tone({ freq: 520, to: 880, type: 'triangle', dur: 0.12, gain: 0.25 }); this._noise({ dur: 0.06, gain: 0.1, freq: 4000 }); }
  /** Pianta che sparisce: soffio discendente. */
  vanish() { this._noise({ dur: 0.35, gain: 0.12, freq: 900 }); this._tone({ freq: 420, to: 140, type: 'sine', dur: 0.35, gain: 0.12 }); }
  coin() { [0, 0.07, 0.14].forEach((d, i) => this._tone({ freq: 880 + i * 220, type: 'square', dur: 0.12, gain: 0.08, delay: d })); }
  buy() { this._tone({ freq: 660, to: 1320, type: 'triangle', dur: 0.25, gain: 0.2 }); }
  error() { this._tone({ freq: 160, type: 'sawtooth', dur: 0.2, gain: 0.12 }); }
  click() { this._tone({ freq: 1200, type: 'sine', dur: 0.04, gain: 0.08 }); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this._tone({ freq: f, type: 'triangle', dur: 0.3, gain: 0.18, delay: i * 0.12 })); }
  gate() { this._tone({ freq: 90, to: 50, type: 'sawtooth', dur: 0.8, gain: 0.15 }); this.fanfare(); }
}
