/**
 * DayTime – scorrere dell'ora del giorno (logica pura, usata da GameSession e dal cielo).
 * L'ora è t in [0,1): 0 = mezzanotte, 0.25 = alba (6:00), 0.5 = mezzogiorno, 0.75 = tramonto.
 */
export const DAY_LENGTH = 20 * 60;   // secondi reali per 24 ore di gioco (di giorno)
export const NIGHT_SPEED = 2.5;      // la notte passa 2,5 volte più in fretta
export const START_TIME = 0.29;      // (ciclo completo) nuova partita: ~7:00 del mattino
/**
 * Dalla v0.5 il gioco resta SEMPRE al tramonto (richiesta di Robi: ambiente caldo
 * e accogliente). Il sole è basso, rosso, appena sopra le montagne.
 */
export const SUNSET_TIME = 0.714;
/** v0.7: il gioco è di giorno, a metà mattina (sole alto, ombre corte, cielo azzurro). */
export const GAME_TIME = 0.4;

/** Avanza l'ora del giorno di `dt` secondi reali (la notte scorre più veloce). */
export function advanceTime(t, dt) {
  const night = t < 0.22 || t > 0.8;
  return (t + (dt / DAY_LENGTH) * (night ? NIGHT_SPEED : 1)) % 1;
}

/** "07:30" */
export function clockString(t) {
  const minutes = Math.floor(t * 24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function phaseName(t) {
  const h = t * 24;
  if (h < 5 || h >= 20.5) return 'Notte';
  if (h < 7.5) return 'Alba';
  if (h < 12) return 'Mattina';
  if (h < 17.5) return 'Pomeriggio';
  return 'Tramonto';
}
