// All dimensions are in metres (1 unit = 1 m). Axes: +X east, -Z north (sea), +Y up.
export const DIM = {
  plazaY: 0,
  seaY: -2.4,
  quayZ: -70,

  podiumY: 1.2,          // platform of 7 steps x 0.171 m
  stepRise: 1.2 / 7,
  stepTread: 0.36,

  // west front (propylon): Corinthian hexastyle
  facadeX: -30,          // outer face of the front wall
  wallT: 1.0,
  halfW: 22,             // half width to the outer face of the outer walls
  wallTop: 10.2,
  porchX: -36,
  porchZ: [-8.3, -5.1, -1.9, 1.9, 5.1, 8.3],
  porchColH: 9.5, porchColD: 0.95,
  doorW: 3.4, doorH: 6.8,

  // courtyard (peripatos): Ionic colonnade
  courtX0: -23, courtX1: 13, courtZ: 15,
  courtY: 1.05,
  stoaDepth: 6,
  stoaColH: 6.4, stoaColD: 0.74,

  // great reading hall (megas oikos)
  hallX0: 19, hallX1: 53.4, hallWall: 1.2, hallZ: 11.7,
  hallY: 2.05,
  hallPorchZ: [-9.1, -5.5, -1.9, 1.9, 5.5, 9.1],
  hallPorchColH: 9.6, hallPorchColD: 0.96,
  hallDoorW: 3.6, hallDoorH: 7.0,
  naveZ: 6.2,
  bay: 3.2, bays: 9, bay0: 23.4,
  loColH: 4.9, loColD: 0.58,
  galleryY: 7.6,          // upper gallery floor
  upColH: 3.3, upColD: 0.42,
  clereY0: 12.75, clereY1: 14.75,
  ceilY: 15.6,
  eyeH: 1.67,
};

// Sun: az = degrees from west towards south, el = elevation in degrees
export const TIMES = {
  afternoon: { label: 'Late afternoon', az: 32, el: 28, haze: 2.6, ev: 0.0, lamps: 0.22, cloud: -1.1 },
  noon:      { label: 'Noon', az: 78, el: 58, haze: 1.6, ev: -0.25, lamps: 0.0, cloud: -0.7 },
  golden:    { label: 'Sunset', az: 14, el: 9,  haze: 3.4, ev: 0.75, lamps: 1.0, cloud: -0.5 },
};

export const QUALITY = {
  high:   { shadow: 3072, pixelRatio: 1.0, aoSlices: 3, ssr: 1, vol: 24, foliage: 1.0 },
  medium: { shadow: 2048, pixelRatio: 0.8, aoSlices: 2, ssr: 1, vol: 16, foliage: 0.7 },
  low:    { shadow: 1536, pixelRatio: 0.6, aoSlices: 2, ssr: 0, vol: 10, foliage: 0.5 },
};

export function sunDirection(t, out) {
  const a = t.az * Math.PI / 180, e = t.el * Math.PI / 180;
  return out.set(-Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).normalize();
}

// deterministic random numbers, so every placement is the same on each run
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
