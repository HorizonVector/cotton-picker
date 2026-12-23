/** Rumore 2D deterministico condiviso da campo, terreno e territorio. */
/** Rumore "value noise" 2D liscio, deterministico dal seme. */
export function makeNoise(seed) {
  const hash = (ix, iz) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = smooth(x - ix), fz = smooth(z - iz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  // Due ottave: appezzamenti grandi (~14 m) con bordi irregolari.
  return (x, z) => value(x / 14, z / 14) * 0.75 + value(x / 5, z / 5) * 0.25;
}
