// Mixes the background sound for where the listener is: wind outdoors and at height, water falling from terrace to terrace, birds in the trees, murmuring people on the forecourt and in the galleries
import { RATE } from './synth.js';

// people: position, loop, level, playback rate. The last one is in the water-lifting room
const TALK = [[-44, 1.6, -4, 0, .85, 1], [-52, 1.6, 20, 0, .7, .95], [-48, 1.6, -40, 0, .5, 1.05], [-16, 6.6, 20, 1, .5, .98], [22, 26.6, 0, 0, .4, 1.03], [-11, 2, 0, 1, .8, 1]];
// running water: position, level, playback rate. Cascades at the foot of each fall, the shafts and trough indoors, the river along the quay
const WATER = [...[0, 1, 2, 3, 4].flatMap((k) => [-28.6, 28.6].map((z) => [-31 + 10 * k, 5 * k + .6, z, 1, .92 + .04 * k])), [-13.6, 5, 1, .9, 1.12], [-60, -3, 12, .30, .74], [-60, -3, -40, .30, .7], [-60, -3, 60, .30, .77]];
// birds: sound, variants, level, how often, and where they call from
const at = (x, y, z, r) => () => [x + (Math.random() - .5) * r, y + Math.random() * 4, z + (Math.random() - .5) * r];
const BIRDS = [['sparrow', 5, .55, 5, [at(-17, 12, 14, 24), at(-17, 12, -16, 24), at(-7, 17, 10, 24), at(-26, 7, 30, 20), at(22, 28, 14, 24)]], ['dove', 3, .42, 2.4, [at(-52, 9, 14, 20), at(-52, 9, -26, 24), at(24, 30, -14, 24), at(6, 22, 20, 20)]], ['gull', 3, .5, .5, [at(-120, 14, 40, 90), at(-150, 16, -60, 90)]], ['hoopoe', 1, .5, .7, [at(-45, 8, -34, 16), at(-45, 8, 38, 16)]]];
const MIX = { wind: .27, air: .15, talk: .22, far: .06, birds: .32, water: .30 }, REF = 9;

export class Ambience {
  constructor(where) { this.where = where; this.buf = {}; this.on = true; this.wait = 1.5; this.t = 0; }
  // browsers allow sound only after a click, tap or key press
  start() {
    if (this.ctx) { this.sync(); return; } const C = window.AudioContext; if (!C) return; this.build(new C({ latencyHint: 'playback' })); this.sync();
    const w = new Worker(new URL('./audio-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: { id, ch } }) => { if (!id) { w.terminate(); return; } this.add(id, ch); }; w.onerror = () => {}; w.postMessage(0); document.addEventListener('visibilitychange', () => this.sync());
  }
  toggle() { this.on = !this.on; this.start(); return this.on; }
  sync() { const c = this.ctx; if (!c?.suspend) return; const play = this.on && !document.hidden; this.out.gain.setTargetAtTime(this.on ? 1 : 0, c.currentTime, this.on ? .8 : .06); clearTimeout(this.stop); if (play) c.resume(); else this.stop = setTimeout(() => c.suspend(), document.hidden ? 0 : 300); }
  build(ctx) {
    const c = this.ctx = ctx, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, filt = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    this.out = gain(0, c.destination); // everything outside is muffled through one filter when you are indoors, and the hall when you are outside
    this.open = filt('lowpass', 18000, .4, this.openG = gain(1, this.out)); this.hall = filt('lowpass', 900, .4, this.hallG = gain(0, this.out)); this.windG = gain(0, this.open); this.windF = filt('lowpass', 420, .5, this.windG); this.airG = gain(0, this.open); this.airF = filt('bandpass', 1700, .55, this.airG); this.voice = filt('highshelf', 1000, .7, this.open); this.voice.gain.value = 5; this.talk = gain(MIX.talk, this.voice); this.farG = gain(MIX.far, this.open); this.water = gain(MIX.water, this.open); this.birds = gain(MIX.birds, this.open);
  }
  loop(id, to, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.buf[id]; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * s.buffer.duration); }
  spot(p, to) { const n = this.ctx.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = REF; n.rolloffFactor = 1; [n.positionX.value, n.positionY.value, n.positionZ.value] = p; n.connect(to); return n; }
  add(id, ch) {
    const c = this.ctx, b = this.buf[id] = c.createBuffer(ch.length, ch[0].length, RATE); ch.forEach((x, i) => b.copyToChannel(x, i));
    if (id === 'wind') { this.loop(id, this.windF); this.loop(id, this.airF, .83); }
    if (id === 'water') WATER.forEach(([x, y, z, g, r], i) => { const v = c.createGain(), n = this.spot([x, y, z], i === 10 ? this.hall : this.water); n.refDistance = 3.2; v.gain.value = g * (i === 10 ? MIX.water : 1); v.connect(n); this.loop(id, v, r); });
    if (id.startsWith('crowd')) { const k = +id[5]; TALK.forEach(([x, y, z, l, g, r], i) => { if (l !== k) return; const v = c.createGain(); v.gain.value = g; v.connect(this.spot([x, y, z], i === TALK.length - 1 ? this.hall : this.talk)); this.loop(id, v, r); }); if (!k) this.loop(id, this.farG, .97); /* the town as a whole, heard faintly from everywhere */ }
  }
  chirp() { let q = Math.random() * BIRDS.reduce((s, b) => s + b[3], 0); const b = BIRDS.find((x) => (q -= x[3]) < 0) || BIRDS[0], buf = this.buf[b[0] + Math.floor(Math.random() * b[1])]; if (!buf) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), n = this.spot(b[4][Math.floor(Math.random() * b[4].length)](), this.birds); n.refDistance = REF * 2.2; g.gain.value = b[2] * (.5 + Math.random() * .5); s.buffer = buf; s.playbackRate.value = .93 + Math.random() * .14; s.connect(g).connect(n); s.onended = () => n.disconnect(); s.start(); }
  update(dt, cam, speed = 0) {
    const c = this.ctx; if (!c || !this.out || (c.state !== 'running' && !this.test)) return; this.t += dt; const p = cam.position, e = cam.matrixWorld.elements, L = c.listener, T = c.currentTime, to = (a, v, k = .25) => a.setTargetAtTime(v, T, k);
    if (L.positionX) { to(L.positionX, p.x, .05); to(L.positionY, p.y, .05); to(L.positionZ, p.z, .05); to(L.forwardX, -e[8], .05); to(L.forwardY, -e[9], .05); to(L.forwardZ, -e[10], .05); to(L.upX, e[4], .05); to(L.upY, e[5], .05); to(L.upZ, e[6], .05); } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
    if (!(this.wait > 0)) { this.chirp(); this.wait = .5 + Math.random() * 3.4; } this.wait -= dt; if ((this.n = (this.n || 0) + dt) < .1 && this.t > dt) return; this.n = 0;
    // gusts follow the same rhythm as the swaying leaves
    const { room: hall, gallery: stoa } = this.where(p), side = 0, t = this.t, gust = Math.max(.15, .55 + .35 * Math.sin(t * .37 + p.x * .05) + .2 * Math.sin(t * .83 + p.z * .09) + .12 * Math.sin(t * 2.3)), high = Math.min(1, Math.max(0, p.y - 3) / 60), rush = Math.min(1, speed / 9.2), cover = Math.max(hall, .25 * Math.max(stoa, side));
    to(this.windG.gain, MIX.wind * (.40 + .60 * gust) * (1 + .2 * high + .45 * rush)); to(this.windF.frequency, 260 + 260 * gust + 260 * rush + 120 * high); to(this.airG.gain, MIX.air * gust * gust * (1 + .4 * high + 1.1 * rush)); to(this.farG.gain, MIX.far * (1 - .3 * high));
    to(this.open.frequency, 18000 * (.05 ** cover)); to(this.openG.gain, 1 - .72 * cover); to(this.hall.frequency, 700 * (20 ** hall)); to(this.hallG.gain, MIX.talk * (.18 + .62 * hall));
  }
}
