// Background sound, computed sample by sample: wind noise, falling water, bird calls and the murmur of a crowd. Runs in a worker; no recordings are used.
export const RATE = 24000;
const { sin, cos, exp, abs, min, max, floor, PI } = Math, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const level = (ch, rms) => { let s = 0, n = 0; for (const c of ch) { for (let i = 0; i < c.length; i++) s += c[i] * c[i]; n += c.length; } const k = rms / Math.sqrt(s / n + 1e-12); for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= k; return ch; };

// ---- wind: pink noise, faded across the seam so it loops ----
function noise(seed, sec) {
  const n = sec * RATE, f = RATE / 2, R = rng(seed), a = new Float32Array(n + f); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < a.length; i++) { const w = R() * 2 - 1; b0 = .99765 * b0 + w * .0990460; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; a[i] = b0 + b1 + b2 + w * .1848; }
  const o = a.slice(0, n); for (let i = 0; i < f; i++) { const k = i / f; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); } return o;
}

// ---- murmur ----
// Speech-like syllables drawn at random from the sounds of Egyptian: three vowels a, i, u plus a worn-down central vowel, throat and back-of-the-mouth fricatives,
// plain and emphatic stops. There is no word list and nothing is said: each voice only strings sounds together, and many voices overlap
const V = { a: [700, 1180, 2550], i: [320, 2080, 2850], u: [340, 820, 2350], e: [490, 1430, 2480] };
//        voicing, noise level, noise centre Hz, duration s, formant pull
const C = { p: [0, .30, 900, .075], b: [.35, .12, 700, .065], t: [0, .42, 3600, .07], d: [.35, .18, 3200, .06], k: [0, .40, 1900, .08], g: [.35, .16, 1700, .065], q: [0, .40, 1200, .085], f: [0, .22, 4200, .09], s: [0, .50, 5200, .10], S: [0, .52, 2900, .10], x: [0, .42, 1500, .10], X: [0, .34, 2300, .09], H: [.05, .32, 1000, .10], h: [.10, .20, 1300, .06], A: [.75, .05, 900, .08, [820, 1080, 2500]], m: [.45, 0, 0, .075, [260, 1050, 2200]], n: [.45, 0, 0, .065, [270, 1500, 2450]], r: [.40, .06, 1600, .045, [430, 1350, 1950]], l: [.60, 0, 0, .06, [360, 1200, 2600]], w: [.65, 0, 0, .07, [330, 700, 2250]], y: [.65, 0, 0, .065, [300, 2150, 2900]], '-': [.5, 0, 0, .02] };
const ONSET = 'pbtdkgqfsSxXHhAAmmnnnrrrlwwyt-', CODA = 'nmrtsSxHfbkq', VOW = 'aaaaiiiuuueeee';

export function voice(out, seed, n, gain = 1) {
  const R = rng(seed), G = () => R() + R() + R() - 1.5, woman = R() < .3, size = woman ? 1.15 + R() * .05 : .96 + R() * .09, base = woman ? 175 + R() * 45 : 92 + R() * 42, rate = .86 + R() * .32, breath = .05 + R() * .08, pan = R(), far = exp(-TAU * (1900 + R() * 2000) / RATE); let t = floor(R() * n), end = t + n, w = 0;
  const F = [500, 1450, 2500], T = F.slice(), y1 = [0, 0, 0], y2 = [0, 0, 0], A = [0, 0, 0], B = [0, 0, 0], BW = [80, 105, 150]; let av = 0, an = 0, nf = 2000, tv = 0, tn = 0, tf = 2000, f0 = base, tp = base, ph = 0, n1 = 0, n2 = 0, na = 0, nb = 0, l1 = 0, l2 = 0, g1 = 0, dc = 0; const buf = new Float32Array(n), gl = Math.sqrt(1 - pan), gr = Math.sqrt(pan);
  const run = (sec) => { const len = floor(sec * RATE); for (let i = 0; i < len && t < end; i++, t++) {
    if (!(w++ & 63)) { for (let q = 0; q < 3; q++) { F[q] += (T[q] * size - F[q]) * .17; const r = exp(-PI * BW[q] * size / RATE); A[q] = 2 * r * cos(TAU * F[q] / RATE); B[q] = -r * r; } nf += (tf - nf) * .4; const r = exp(-PI * (500 + nf * .22) / RATE); na = 2 * r * cos(TAU * nf / RATE); nb = -r * r; f0 += (tp - f0) * .022 + G() * base * .0042; }
    av += (tv - av) * .0035; an += (tn - an) * .006; ph += f0 / RATE; if (ph >= 1) ph -= 1;
    const u = ph < .42 ? .5 - .5 * cos(PI * ph / .42) : ph < .60 ? cos(PI * .5 * (ph - .42) / .18) : 0, dg = u - g1; g1 = u; const wn = R() * 2 - 1; let x = (dg * 6.5 + wn * breath * (.3 + u)) * av, s = 0; // glottal pulse and breath through three resonances
    for (let q = 0; q < 3; q++) { const y = x * (1 - B[q] - A[q] * .985) * .5 + A[q] * y1[q] + B[q] * y2[q]; y2[q] = y1[q]; y1[q] = y; s += y * (q === 1 ? .95 : q === 2 ? .55 : 1); }
    const z = wn * .055 + na * n1 + nb * n2; n2 = n1; n1 = z; s += z * an * .55; l1 += (s - l1) * (1 - far); l2 += (l1 - l2) * (1 - far); dc += (l2 - dc) * .012; buf[t % n] += l2 - dc; } };
  const to = (v, nz, c, f) => { tv = v; tn = nz; if (c) tf = c; if (f) for (let q = 0; q < 3; q++) T[q] = f[q]; };
  while (t < end) { // phrases of several syllables with a falling pitch line, then a pause
    const m = 4 + floor(R() * 9), lift = .9 + R() * .3; for (let j = 0; j < m && t < end; j++) {
      const c = C[ONSET[floor(R() * ONSET.length)]], v = V[VOW[floor(R() * VOW.length)]], stress = R() < .34, near = v.map((f, q) => f + (V.e[q] - f) * (stress ? .08 : .34 * R())); tp = base * lift * (1.17 - .32 * j / m + (stress ? .19 : 0) + G() * .08);
      const stop = !c[4] && c[0] < .4 && c[3] < .09 && c[1] > 0; if (stop) { to(c[0] * .4, 0, c[2], near); run(c[3] * .6 / rate); to(c[0], c[1], c[2]); run(c[3] * .4 / rate); } else { to(c[0], c[1], c[2], c[4] || near); run(c[3] / rate); }
      to(stress ? 1 : .72, .015, 0, near); run((stress ? .13 + R() * .07 : .065 + R() * .06) / rate); if (R() < .30) { const k = C[CODA[floor(R() * CODA.length)]]; to(k[0], k[1] * .7, k[2], k[4]); run(k[3] * .9 / rate); }
    } to(0, 0); run(.18 + R() * R() * 1.5);
  }
  level([buf], .1 * gain); for (let i = 0; i < n; i++) { out[0][i] += buf[i] * gl; out[1][i] += buf[i] * gr; } return buf;
}
// stone walls and paving: feedback delays run twice round the loop, so the tail wraps over the seam
function room(ch, wet, time) {
  const n = ch[0].length; return ch.map((x, c) => { const D = [1187, 1423, 1637, 1931, 2213, 2459].map((d) => d + c * 37), L = D.map((d) => new Float32Array(d)), g = D.map((d) => 10 ** (-3 * d / RATE / time)), lp = D.map(() => 0), P = [new Float32Array(347 + c * 11), new Float32Array(113 + c * 7)], o = new Float32Array(n);
    for (let i = 0; i < 2 * n; i++) { const k = i % n; let s = 0; for (let q = 0; q < 6; q++) { const b = L[q], p = i % D[q], v = b[p]; lp[q] += (v - lp[q]) * .42; b[p] = x[k] + lp[q] * g[q]; s += v; } s /= 6; for (const b of P) { const p = i % b.length, v = b[p]; b[p] = s + v * .6; s = v - b[p] * .6; } if (i >= n) o[k] = x[k] * (1 - wet) + s * wet * 1.6; } return o; });
}
export const CROWD = [{ seed: 11, voices: 17, sec: 23, wet: .24, time: .6 }, { seed: 57, voices: 15, sec: 19, wet: .55, time: 1.5 }]; // outdoors; under a roof
function murmur({ seed, voices, sec, wet, time }) { const n = sec * RATE, o = [new Float32Array(n), new Float32Array(n)], R = rng(seed); for (let i = 0; i < voices; i++) voice(o, seed * 100 + i * 7 + 1, n, .85 + R() * .3); return level(room(o, wet, time), .1); }

// ---- birds: tone(t) returns [frequency, loudness, noise] over 0..1 of each note ----
function call(notes, harm, seed = 1) {
  const total = notes.reduce((m, q) => max(m, q.at + q.d), 0) + .05, a = new Float32Array(floor(total * RATE)), R = rng(seed); for (const q of notes) { let ph = 0; const i0 = floor(q.at * RATE), m = floor(q.d * RATE); for (let i = 0; i < m; i++) { const t = i / m, [f, g, z = 0] = q.tone(t); ph += f / RATE * TAU; let s = 0; for (let h = 0; h < harm.length; h++) if (f * (h + 1) < RATE * .46) s += harm[h] * sin(ph * (h + 1)); a[i0 + i] += (s * (1 - z) + (R() * 2 - 1) * z) * g * min(1, i / 90) * min(1, (m - i) / 160); } }
  let p = 0; for (const v of a) p = max(p, abs(v)); for (let i = 0; i < a.length; i++) a[i] *= .5 / p; return [a];
}
const hump = (t, p = .35) => t < p ? sin(t / p * PI / 2) : cos((t - p) / (1 - p) * PI / 2);
function sparrow(seed) { const R = rng(seed), N = []; let at = 0; for (let i = 0, n = 3 + floor(R() * 6); i < n; i++) { const f = 3100 + R() * 1500, up = R() < .5, d = .05 + R() * .06, k = .5 + R() * .5; N.push({ at, d, tone: (t) => [f * (up ? .82 + .5 * sin(t * PI * .8) : 1.30 - .42 * t) + 130 * sin(t * d * TAU * 95), hump(t, .25) * k] }); at += d + .07 + R() * .22; } return call(N, [1, .22, .06], seed); }
function dove(seed) { const R = rng(seed), f = 400 + R() * 70, N = []; let at = 0; for (const [d, k, g] of [[.20, .96, .6], [.16, 1.10, .8], [.42, 1.14, 1], [.34, .98, .8], [.30, .92, .55]]) { N.push({ at, d, tone: (t) => [f * k * (1 + .05 * sin(t * PI)), hump(t, .3) * g * (.78 + .22 * sin(t * d * TAU * 24)), .015] }); at += d + .07 + R() * .04; } return call(N, [1, .16, .05], seed); }
function gull(seed) { const R = rng(seed), f = 820 + R() * 160, N = []; let at = 0; for (let i = 0, n = 3 + floor(R() * 4); i < n; i++) { const d = .30 + R() * .12, k = 1 + .10 * sin(i * 1.3) + R() * .05; N.push({ at, d, tone: (t) => [f * k * (t < .22 ? .80 + .75 * sin(t / .22 * PI / 2) : 1.55 - .62 * ((t - .22) / .78) ** .8), hump(t, .18) * (.6 + .4 * sin((i + 1) / (n + 1) * PI)), .05] }); at += d + .10 + R() * .06; } return call(N, [.5, .9, 1, .62, .36, .2, .1], seed); }
function hoopoe() { return call([0, .24, .48].map((at) => ({ at, d: .13, tone: (t) => [505 - 26 * t, hump(t, .3)] })), [1, .08], 3); }

// ---- falling water: a hiss of spray under thousands of short drops, each a sine whose pitch rises as its bubble closes ----
function water(seed, sec) {
  const n = sec * RATE, R = rng(seed), h = noise(seed + 9, sec), o = new Float32Array(n); let l = 0; for (let i = 0; i < n; i++) { l += (h[i] - l) * .35; o[i] = (h[i] - l) * .55; } let hs = 0; for (const v of o) hs += v * v; hs = Math.sqrt(hs / n);
  for (let q = 0, m = sec * 520; q < m; q++) { const f = 420 + 2600 * R() ** 2.2, d = .006 + .022 * R() * (900 / f + .3), g = hs * (1.2 + 6 * R() ** 3), k = floor(R() * n), len = floor(d * 5 * RATE), up = .08 + R() * .25; let ph = R() * TAU; for (let i = 0; i < len; i++) { const t = i / RATE; ph += TAU * f * (1 + up * t / d) / RATE; o[(k + i) % n] += sin(ph) * exp(-t / d) * g * min(1, i / 18); } }
  return o;
}

export function* make() {
  yield ['water', level([water(21, 9)], .1)]; yield ['wind', [noise(3, 11), noise(4, 11)].map((c) => level([c], .1)[0])];
  for (let i = 0; i < 5; i++) yield ['sparrow' + i, sparrow(100 + i * 13)]; for (let i = 0; i < 3; i++) { yield ['dove' + i, dove(200 + i * 7)]; yield ['gull' + i, gull(300 + i * 9)]; } yield ['hoopoe0', hoopoe()];
  yield ['crowd0', murmur(CROWD[0])]; yield ['crowd1', murmur(CROWD[1])];
}
