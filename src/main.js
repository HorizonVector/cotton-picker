/**
 * Punto d'ingresso: verifica WebGL e avvia il gioco.
 */
import { Game } from './Game.js';

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-root');

if (!hasWebGL()) {
  uiRoot.textContent = 'Il tuo browser non supporta WebGL: Cotton Picker non può partire.';
} else {
  const game = new Game(canvas, uiRoot);
  game.start();
  // Utile per il debug dalla console del browser: window.game
  window.game = game;
}
