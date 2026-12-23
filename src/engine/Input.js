/**
 * Input – tastiera, mouse e Pointer Lock.
 *
 * - `isDown(code)` per i tasti tenuti premuti (movimento, raccolta).
 * - `onKey(code, fn)` per le azioni a pressione singola (TAB, ESC, E...).
 * - `consumeMouse()` restituisce il movimento del mouse accumulato dall'ultimo frame.
 * - Il Pointer Lock blocca il cursore per la visuale in prima persona.
 *
 * Il browser rilascia il Pointer Lock da solo quando si preme ESC: per questo
 * `onLockLost` permette al gioco di aprire il menu di pausa anche in quel caso.
 */
export class Input {
  constructor(target) {
    this.target = target;
    this.keys = new Set();
    this.mouseButtons = new Set();
    this.dx = 0;
    this.dy = 0;
    this.keyHandlers = new Map();
    this.onLockLost = null;
    this.onLockError = null;
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type === 'text';
      if (typing) return;
      // I gestori controllano e.defaultPrevented: un dialog aperto può "consumare" il tasto.
      if (!e.repeat) this.keyHandlers.get(e.code)?.forEach((fn) => fn(e));
      // Evita che TAB sposti il focus e che lo spazio scorra la pagina / prema pulsanti.
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    // Se la finestra perde il focus i keyup non arrivano: azzeriamo tutto.
    window.addEventListener('blur', () => this.reset());

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX || 0;
      this.dy += e.movementY || 0;
    });
    target.addEventListener('mousedown', (e) => this.mouseButtons.add(e.button));
    window.addEventListener('mouseup', (e) => this.mouseButtons.delete(e.button));

    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) {
        this.reset();
        this.onLockLost?.();
      }
    });
    document.addEventListener('pointerlockerror', () => this.onLockError?.());
  }

  get locked() {
    return document.pointerLockElement === this.target;
  }

  /** Richiede il Pointer Lock. Il browser può rifiutare (es. subito dopo ESC): gestito con onLockError. */
  lock() {
    if (this.locked) return;
    this.lastLockRequest = performance.now();
    try {
      const p = this.target.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => this.onLockError?.());
    } catch {
      this.onLockError?.();
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  onKey(code, fn) {
    if (!this.keyHandlers.has(code)) this.keyHandlers.set(code, new Set());
    this.keyHandlers.get(code).add(fn);
  }

  isDown(code) {
    return this.keys.has(code);
  }

  isMouseDown(button = 0) {
    return this.mouseButtons.has(button);
  }

  consumeMouse() {
    const d = { x: this.dx, y: this.dy };
    this.dx = 0;
    this.dy = 0;
    return d;
  }

  reset() {
    this.keys.clear();
    this.mouseButtons.clear();
    this.dx = 0;
    this.dy = 0;
  }
}
