/**
 * DayCycle – ciclo giorno/notte: alba, mattina, pomeriggio, tramonto e notte.
 *
 * L'ora del giorno è `t` in [0,1): 0 = mezzanotte, 0.25 = alba (6:00),
 * 0.5 = mezzogiorno, 0.75 = tramonto (18:00). Il sole sorge a est, passa alto
 * a sud e tramonta a ovest; di notte la luce principale diventa la luna.
 * Da qui dipendono: colori del cielo, sole/luna/stelle nel cielo, colore e
 * intensità di luci e nebbia, tinta delle nuvole e accensione dei lampioni.
 *
 * Una giornata intera dura DAY_LENGTH secondi reali; la notte scorre più veloce
 * (NIGHT_SPEED) per non restare troppo al buio.
 */
import * as THREE from 'three';
import { START_TIME } from '../logic/DayTime.js';

export { clockString, phaseName } from '../logic/DayTime.js';


const C = (hex) => new THREE.Color(hex);
const ARC_ROT = Math.atan2(-0.86, -0.5) - Math.atan2(0.25, -1);
// Tavolozze per altezza del sole (seno dell'elevazione): notte → alba/tramonto → giorno.
const NIGHT = {
  zenith: C(0x0a1430), horizon: C(0x1f2d52), light: C(0x8fa8ff), lightI: 0.55,
  hemiSky: C(0x40558f), hemiGround: C(0x1b2616), hemiI: 0.5, cloud: C(0x3a4660), exposure: 1.0,
};
// Tramonto caldo e accogliente (il gioco resta a quest'ora dalla v0.5).
const GOLDEN = {
  zenith: C(0x5a5aa8), horizon: C(0xff9358), light: C(0xffa060), lightI: 2.3,
  hemiSky: C(0xffbf98), hemiGround: C(0x6f5f36), hemiI: 0.95, cloud: C(0xffa884), exposure: 1.0,
};
const DAY = {
  zenith: C(0x1c6fe0), horizon: C(0xa9dcff), light: C(0xfff3dc), lightI: 3.1,
  hemiSky: C(0xc8e6ff), hemiGround: C(0x6a9a3e), hemiI: 1.15, cloud: C(0xffffff), exposure: 1.0,
};

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class DayCycle {
  constructor() {
    this.t = START_TIME;
    this.sunDir = new THREE.Vector3();
    this.moonDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.zenith = new THREE.Color();
    this.horizon = new THREE.Color();
    this.light = new THREE.Color();
    this.hemiSky = new THREE.Color();
    this.hemiGround = new THREE.Color();
    this.cloud = new THREE.Color();
    this.lightI = 3;
    this.hemiI = 1;
    this.daylight = 1; // 0 notte … 1 pieno giorno
    this.night = 0;    // 0 giorno … 1 notte fonda (stelle, lampioni)
    this.sunGlow = 0;  // quanto è "dorata" la luce (alba/tramonto)
    this.set(this.t);
  }

  set(t) {
    this.t = ((t % 1) + 1) % 1;
    // Il sole percorre un arco: azimut da est (t=0.25) a ovest (t=0.75), alto a sud.
    const ang = (this.t - 0.25) * Math.PI * 2; // 0 all'alba, π al tramonto
    const elev = Math.sin(ang);                // -1..1
    const maxElev = 1.15;                      // ~66° a mezzogiorno
    const e = elev * maxElev;
    this.sunDir.set(Math.cos(ang), Math.sin(e) , -Math.sin(ang) * 0.55 + 0.25).normalize();
    // Ricalcola con l'elevazione vera (y = sin e) mantenendo la direzione orizzontale.
    const horiz = new THREE.Vector2(this.sunDir.x, this.sunDir.z).normalize();
    // Arco ruotato: il sole tramonta a nord-ovest, davanti/a sinistra di chi parte dalla piazza.
    horiz.rotateAround(new THREE.Vector2(), ARC_ROT);
    this.sunDir.set(horiz.x * Math.cos(e), Math.sin(e), horiz.y * Math.cos(e));
    this.moonDir.set(-this.sunDir.x, Math.max(0.25, -this.sunDir.y), -this.sunDir.z).normalize();

    const h = this.sunDir.y;
    this.daylight = smooth(-0.12, 0.3, h);
    this.night = 1 - smooth(-0.2, 0.02, h);
    // Luce dorata attorno all'orizzonte (alba e tramonto).
    this.sunGlow = smooth(-0.15, 0.02, h) * (1 - smooth(0.25, 0.6, h));

    const mix = (key) => {
      const out = this[key];
      if (h >= 0.05) out.copy(GOLDEN[key]).lerp(DAY[key], smooth(0.3, 0.7, h));
      else out.copy(NIGHT[key]).lerp(GOLDEN[key], smooth(-0.18, 0.05, h));
      return out;
    };
    for (const key of ['zenith', 'horizon', 'light', 'hemiSky', 'hemiGround', 'cloud']) mix(key);
    const num = (key) => (h >= 0.05
      ? THREE.MathUtils.lerp(GOLDEN[key], DAY[key], smooth(0.3, 0.7, h))
      : THREE.MathUtils.lerp(NIGHT[key], GOLDEN[key], smooth(-0.18, 0.05, h)));
    // Breve calo d'intensità quando la luce passa dal sole alla luna (niente scatti d'ombra).
    this.lightI = num('lightI') * (0.25 + 0.75 * smooth(0, 0.07, Math.abs(h + 0.06)));
    this.hemiI = num('hemiI');
    // Di giorno la luce viene dal sole, di notte dalla luna.
    this.lightDir.copy(h > -0.06 ? this.sunDir : this.moonDir);
    if (h > -0.06 && h < 0.08) this.lightDir.y = Math.max(this.lightDir.y, 0.08); // ombre non infinite all'orizzonte
    this.lightDir.normalize();
    return this;
  }
}
