/**
 * GameLoop – ciclo principale con limite FPS e modalità V-Sync.
 *
 * V-Sync ON:  il frame è guidato da requestAnimationFrame (sincronizzato col monitor);
 *             il limite FPS salta i frame in eccesso.
 * V-Sync OFF: il frame è guidato da setTimeout (non legato al refresh), così
 *             il gioco può aggiornare oltre la frequenza del monitor rispettando il limite.
 *             "Illimitato" arriva al massimo che il browser concede (~250 Hz, i timer
 *             hanno un minimo di ~4 ms): restituire sempre il controllo all'event loop
 *             evita di saturare memoria e GPU. Nel browser il compositor presenta
 *             comunque a ogni refresh: è un "V-Sync off" logico (input e simulazione
 *             più reattivi, meno latenza).
 *
 * Cambiare modalità a runtime NON blocca nulla: si incrementa una "generazione"
 * e il vecchio ciclo si ferma da solo alla prossima iterazione.
 */
export class GameLoop {
  constructor(tick) {
    this.tick = tick; // (dt in secondi, now ms) => void
    this.vsync = true;
    this.fpsCap = 60;
    this.generation = 0;
    this.last = 0;
    this.fps = 0;
    this._frames = 0;
    this._fpsTime = 0;
  }

  configure({ vsync, fpsCap }) {
    const changed = vsync !== this.vsync;
    this.vsync = vsync;
    this.fpsCap = fpsCap;
    if (changed && this.running) this.start();
  }

  start() {
    this.running = true;
    const gen = ++this.generation;
    this.last = performance.now();
    this._schedule(gen);
  }

  stop() {
    this.running = false;
    this.generation++;
  }

  _schedule(gen) {
    if (this.vsync) {
      requestAnimationFrame((t) => this._frame(gen, t));
    } else {
      const minDelta = this.fpsCap ? 1000 / this.fpsCap : 0;
      const wait = Math.max(0, minDelta - (performance.now() - this.last) - 1);
      setTimeout(() => this._frame(gen, performance.now()), wait);
    }
  }

  _frame(gen, now) {
    if (gen !== this.generation) return; // ciclo vecchio: termina
    const minDelta = this.fpsCap ? 1000 / this.fpsCap : 0;
    const elapsed = now - this.last;
    // Tolleranza di 1 ms per evitare di saltare frame a 60 Hz con cap 60.
    if (elapsed + 1 >= minDelta) {
      const dt = Math.min(elapsed / 1000, 0.1); // clamp: evita salti dopo una pausa/tab nascosta
      this.last = now;
      this._frames++;
      if (now - this._fpsTime >= 500) {
        this.fps = Math.round((this._frames * 1000) / (now - this._fpsTime));
        this._frames = 0;
        this._fpsTime = now;
      }
      this.tick(dt, now);
    }
    this._schedule(gen);
  }
}
