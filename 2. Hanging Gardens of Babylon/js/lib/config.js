// All dimensions are in metres (1 unit = 1 m). Axes: +X east (away from the river), -Z north, +Y up.
// Babylonian cubit = 0.5 m, so the "fifty cubits" of Diodorus is 25 m: five storeys of 5 m.
export const TIERS = 5;
export const DIM = {
  tiers: TIERS, tierH: 5, tierD: 10, x0: -30, hw0: 58, side: 6, back: 36,
  frontT: 2.2,            // thickness of the arcade wall
  galW: 3.05,             // gallery between two walls: 10 feet in Diodorus
  galSpring: 2.95, galRise: 1.15, // gallery vault, flattened like the surviving Babylonian ones: crown at 4.1 m, 0.9 m of roof above
  bay: 5.2, archA: 1.25, archSpring: 1.7,
  riverY: -3.4, quayX: -58, farX: -243, // the river is a stadium wide (Strabo): 185 m
  gateX0: -34.6, gateX1: -27.8, gateBay: 3, gateZ: 6.6, gateH: 12, gateA: 2.1, gateSpring: 4.7, // towers project 1.4 m in front of the central bay
  hallA: 1.6, hallSpring: 2.3,
  roomX0: -17.8, roomX1: -5, roomZ: 6.6, roomH: 8.6, // water-lifting room, two storeys high
  stepR: 5 / 30, stepT: .32, stairW: 2.8,
  eyeH: 1.67,
};
export const front = (k) => DIM.x0 + k * DIM.tierD;      // x of the face of storey k
export const half = (k) => DIM.hw0 - k * DIM.side;       // half width of storey k
export const floorY = (k) => k * DIM.tierH;              // y of the floor of storey k (its roof is floorY(k+1))
// outside stairs: storey they climb from, x of the outer edge, |z| of the foot and of the head
export const STAIRS = [0, 1, 2, 3, 4].map((k) => { const x1 = front(k), run = 30 * DIM.stepT; const foot = [8.6, 23, 13, 26, 13][k], dir = [1, -1, 1, -1, 1][k]; return { k, x0: x1 - DIM.stairW, x1, foot, head: foot + dir * run, dir }; });
// arches that open the front of each storey, as multiples of the bay
export const ARCHES = [[4, 5, 6, 7, 8, 9, 10], [0, 1, 2, 5, 6, 7, 8, 9], [0, 1, 2, 5, 6, 7, 8], [0, 1, 2, 6, 7], [0, 1, 2, 5, 6]].map((l) => [...new Set(l.flatMap((n) => [n, -n]))].sort((a, b) => a - b).map((n) => n * DIM.bay));

// Sun: az = degrees from west towards south, el = elevation in degrees. night: the light is the moon
export const TIMES = {
  afternoon: { label: 'Late afternoon', az: 36, el: 27, haze: 4.3, ev: 0.0, lamps: .16, cloud: -1.25, air: 1 },
  noon:      { label: 'Noon', az: 74, el: 60, haze: 2.4, ev: -0.25, lamps: .20, cloud: -.9, air: .8 },
  dusk:      { label: 'Dusk', az: 12, el: 5.5, haze: 4.2, ev: 1.35, lamps: .8, cloud: -.6, air: 1.25 },
  night:     { label: 'Torchlight', az: 58, el: 34, haze: 3, ev: 5.4, lamps: 1.15, cloud: -1.3, air: 1, night: true },
};

export const QUALITY = {
  high:   { shadow: 3072, pixelRatio: 1.0, aoSlices: 3, ssr: 1, vol: 24, lod: 1 },
  medium: { shadow: 2048, pixelRatio: 0.8, aoSlices: 2, ssr: 1, vol: 16, lod: .7 },
  low:    { shadow: 1536, pixelRatio: 0.6, aoSlices: 2, ssr: 0, vol: 10, lod: .45 },
};

export function sunDirection(t, out) {
  const a = t.az * Math.PI / 180, e = t.el * Math.PI / 180;
  return out.set(-Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).normalize();
}

// Two probe volumes for indirect light: the terraces and galleries, and the entrance passage with the water-lifting room
export const VOLUMES = [
  { min: [-44.275, .9, -59.8], max: [37.725, 30.9, 59.8], n: [42, 19, 47] },
  { min: [-26.6, .45, -6.1], max: [-5.5, 8.25, 6.1], n: [25, 10, 15] },
];
export const VOXELS = { size: .4, min: [-46, -.8, -60.4], extent: [84, 32, 120.8] };
export const IN1 = 'bool inV1(vec3 p){ return p.x>-27.6&&p.x<-4.4&&abs(p.z)<7.2&&p.y>-.6&&p.y<(p.x<-18.9?4.55:9.2); }';

// where a point is, 0 to 1: dark rooms, vaulted galleries. Used for exposure and sound
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function where(p) {
  const z = Math.abs(p.z), D = DIM; let gallery = 0;
  const room = ss(-20.5, -16.5, p.x) * (1 - ss(-5.4, -4.6, p.x)) * (z < D.roomZ ? 1 : 0) * (p.y < 9 ? 1 : 0);
  const hall = ss(-33.5, -28.5, p.x) * (1 - ss(-17, -15, p.x)) * (z < 2.3 ? 1 : 0) * (p.y < (p.x < -27 ? 7 : 4.6) ? 1 : 0);
  for (let k = 0; k < TIERS; k++) { const x = p.x - front(k), y = p.y - floorY(k); if (y > -.2 && y < 4.4 && z < half(k)) gallery = Math.max(gallery, ss(.6, 2.6, x) * (1 - ss(5.2, 5.6, x))); }
  if (room || hall) gallery = 0;
  return { room: Math.max(room, hall * .9), gallery, height: Math.max(0, p.y) };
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
