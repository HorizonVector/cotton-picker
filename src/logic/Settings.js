/**
 * Settings – impostazioni utente persistenti (indipendenti dagli slot di salvataggio).
 * Sanitizzazione rigorosa: valori sconosciuti o corrotti tornano ai default.
 */
const KEY = 'cottonpicker.settings';

export const QUALITY_LEVELS = ['low', 'medium', 'high'];
export const QUALITY_LABELS = { low: 'Basso', medium: 'Medio', high: 'Alto' };
export const RESOLUTIONS = ['native', '2560x1440', '1920x1080', '1600x900', '1366x768', '1280x720', '960x540'];
export const FPS_CAPS = [30, 60, 90, 120, 144, 0]; // 0 = illimitato

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'medium',
  resolution: 'native',
  fpsCap: 60,
  vsync: true,
  showFps: true,
  sensitivity: 1.0, // moltiplicatore 0.1 – 3.0
  invertY: false,
  volume: 0.6,      // 0 – 1
  fov: 75,          // campo visivo verticale, gradi 60 – 100
  cameraShake: true, // scossa della visuale a ogni batuffolo
  brightness: 0,    // -0.5 – +0.5 (esposizione)
  uiScale: 1,       // dimensione dell'interfaccia 0.75 – 1.4 (v0.7)
});

export function sanitizeSettings(s = {}) {
  const d = DEFAULT_SETTINGS;
  const num = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : def);
  return {
    quality: QUALITY_LEVELS.includes(s.quality) ? s.quality : d.quality,
    resolution: RESOLUTIONS.includes(s.resolution) ? s.resolution : d.resolution,
    fpsCap: FPS_CAPS.includes(Number(s.fpsCap)) ? Number(s.fpsCap) : d.fpsCap,
    vsync: typeof s.vsync === 'boolean' ? s.vsync : d.vsync,
    showFps: typeof s.showFps === 'boolean' ? s.showFps : d.showFps,
    sensitivity: num(s.sensitivity, 0.1, 3, d.sensitivity),
    invertY: typeof s.invertY === 'boolean' ? s.invertY : d.invertY,
    volume: num(s.volume, 0, 1, d.volume),
    fov: Math.round(num(s.fov, 60, 100, d.fov)),
    cameraShake: typeof s.cameraShake === 'boolean' ? s.cameraShake : d.cameraShake,
    brightness: num(s.brightness, -0.5, 0.5, d.brightness),
    uiScale: Math.round(num(s.uiScale, 0.75, 1.4, d.uiScale) * 100) / 100,
  };
}

export function loadSettings(storage) {
  try {
    return sanitizeSettings(JSON.parse(storage.getItem(KEY) || '{}'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage, settings) {
  try {
    storage.setItem(KEY, JSON.stringify(sanitizeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

/** "1920x1080" → { width, height } oppure null per "native". */
export function parseResolution(res) {
  if (res === 'native') return null;
  const [w, h] = res.split('x').map(Number);
  return { width: w, height: h };
}
