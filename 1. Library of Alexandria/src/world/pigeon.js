// A rock dove: lofted body, feathered wings and tail, wingbeat and folded pose. Front is -z; 33 cm long, 66 cm across the wings
import * as THREE from 'three';
import { surface } from '../core/materials.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const PALE = [.30, .33, .37], GREY = [.155, .175, .205], DARK = [.030, .033, .040], RED = [.33, .060, .045], CERE = [.52, .49, .45], EYE = [.42, .085, .015];
const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

class Shell { // collects coloured triangles; uv.y runs along each feather
  constructor() { this.P = []; this.C = []; this.U = []; this.I = []; }
  sheet(nu, nv, f) { const o = this.P.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, c, w = 0] = f(i / nu, j / nv); this.P.push(...p); this.C.push(...c); this.U.push(i / nu + w, j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1; this.I.push(a, c, b, b, c, c + 1); } return this; }
  tube(a, b, r0, r1, col, n = 7) { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), x = new THREE.Vector3(d.y, -d.x, .3 * d.z + 1e-3).cross(d).normalize(), y = d.clone().cross(x).normalize(); return this.sheet(n, 2, (u, v) => { const q = u * TAU, r = mix(r0, r1, v); return [[0, 1, 2].map((i) => A.getComponent(i) + d.getComponent(i) * v + (x.getComponent(i) * Math.cos(q) + y.getComponent(i) * Math.sin(q)) * r), col]; }); }
  ball(c, r, col) { return this.sheet(10, 7, (u, v) => { const a = u * TAU, b = v * Math.PI; return [[c[0] + r[0] * Math.sin(b) * Math.cos(a), c[1] + r[1] * Math.cos(b), c[2] + r[2] * Math.sin(b) * Math.sin(a)], col]; }); }
  // flat feather from a base point along an angle (0 = straight back, + = outwards), slightly cambered
  feather(x, y, z, ang, len, wid, colour, seed = 0) { const s = Math.sin(ang), c = Math.cos(ang); return this.sheet(4, 9, (u, v) => { const t = u * 2 - 1, w = wid * .5 * (.55 + .45 * Math.sin(Math.min(1, v * 1.25) * Math.PI * .5)) * Math.sqrt(Math.max(0, 1 - ((v - .80) / .20) ** 2 * (v > .80 ? 1 : 0))), q = t * w, l = v * len; return [[x + s * l + c * q, y - .012 * v * v * len / .12 - .0012 * t * t + .0006 * seed, z + c * l - s * q], colour(v, t), seed * 3]; }); }
  geometry(mirror) { const g = new THREE.BufferGeometry(), P = new Float32Array(this.P), I = this.I.slice(); if (mirror) { for (let i = 0; i < P.length; i += 3) P[i] = -P[i]; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
}

// body rings: z, centre height, half width, half height
const RINGS = [[-.1445, .0245, .0010, .0010], [-.1405, .0250, .0070, .0072], [-.131, .0275, .0140, .0145], [-.119, .0295, .0175, .0180], [-.106, .0265, .0175, .0185], [-.092, .0170, .0205, .0225], [-.076, .0060, .0290, .0310], [-.055, -.0050, .0400, .0415], [-.030, -.0105, .0455, .0475], [.000, -.0100, .0445, .0450], [.030, -.0060, .0385, .0370], [.058, -.0010, .0285, .0255], [.082, .0025, .0180, .0145], [.100, .0040, .0080, .0060], [.106, .0040, .0010, .0010]];
const ring = (v) => { const x = v * (RINGS.length - 1), i = Math.min(RINGS.length - 2, Math.floor(x)), t = x - i, g = (k) => RINGS[clamp(k, 0, RINGS.length - 1)]; return [0, 1, 2, 3].map((q) => { const [a, b, c, d] = [g(i - 1)[q], g(i)[q], g(i + 1)[q], g(i + 2)[q]]; return Math.max(q > 1 ? .0008 : -9, .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)); }); };

function body() {
  const s = new Shell(); s.sheet(26, 54, (u, v) => { const [z, y, rx, ry] = ring(v), a = u * TAU, up = Math.cos(a); let c = lerp3(GREY, PALE, .35 + .25 * up); const nk = ss(-.048, -.072, z); c = lerp3(c, [.070, .085, .105], nk); c = lerp3(c, GREY, ss(-.108, -.120, z) * .55); if (z > .035) c = lerp3(c, up > 0 ? [.50, .52, .54] : GREY, ss(.035, .06, z) * .8); return [[Math.sin(a) * rx, y + up * ry, z], c, nk > .02 ? 8 : 0]; });
  s.sheet(8, 4, (u, v) => { const a = u * TAU, r = mix(.0046, .0008, v ** 1.3); return [[Math.cos(a) * r, .0222 - v * v * .0045 + Math.sin(a) * r * .8, -.1385 - v * .0190], v < .22 ? CERE : DARK]; }); for (const q of [-1, 1]) { s.ball([q * .0024, .0262, -.1440], [.0026, .0021, .0040], CERE); s.ball([q * .0152, .0315, -.1235], [.0030, .0044, .0044], EYE); s.ball([q * .0172, .0315, -.1238], [.0016, .0022, .0022], [.004, .004, .004]); }
  return s;
}
const tail = (spread) => { const s = new Shell(); for (let i = 0; i < 12; i++) { const t = (i - 5.5) / 5.5; s.feather(t * .010, .0035 - Math.abs(t) * .002, .070, t * spread, .122 - Math.abs(t) * .006, .023, (v) => v > .78 && v < .95 ? DARK : lerp3(GREY, PALE, .25), 12 - Math.abs(i - 5.5)); } return s; };
const legs = () => { const s = new Shell(); for (const q of [-1, 1]) { s.tube([q * .017, -.040, .012], [q * .018, -.062, .020], .0090, .0045, GREY); s.tube([q * .018, -.060, .019], [q * .019, -.096, .004], .0030, .0026, RED); for (const [a, l] of [[-.5, .026], [0, .031], [.5, .026], [Math.PI, .016]]) s.tube([q * .019, -.096, .004], [q * .019 + Math.sin(a) * l, -.0985, .004 - Math.cos(a) * l], .0026, .0012, RED); } return s; };

// inner wing (arm): coverts and secondaries, seen from the shoulder. x = outwards
const ARM = .125, WRIST = .040; // the hand turns about the leading edge, so no gap opens when it sweeps back
function inner() { const s = new Shell(); s.sheet(16, 12, (u, v) => { const x = u * (ARM + .014), lead = -.020 - .022 * Math.sin(u * 2.4), z = mix(lead, .038 + .004 * u, v), th = .0055 * Math.sin(Math.min(1, v * 3.2) * Math.PI * .5) * (1 - v) * (1.2 - .5 * u); return [[x, th - .006 * v * v, z], v > .64 && v < .84 ? DARK : lerp3(PALE, [.40, .43, .47], .4)]; }); for (let i = 0; i < 10; i++) s.feather(.006 + i * .0128, -.004, .022, .03 + i * .012, .058 + .002 * Math.sin(i), .022, (v) => v > .42 && v < .74 ? DARK : lerp3(PALE, GREY, .2 + .5 * v), i % 3); return s; }
// outer wing (hand): primaries fanning from straight back to straight out
function outer() { const s = new Shell(); s.sheet(12, 8, (u, v) => { const x = -.012 + u * .104, z = WRIST + mix(-.041 + .052 * u * u + .012 * (1 - u) ** 4, .030 + .012 * u - .016 * (1 - u) ** 3, v); return [[x, .0045 * Math.sin(Math.min(1, v * 3) * Math.PI * .5) * (1 - v) - .004 * v * v - .008 * (1 - u) ** 4, z], lerp3(PALE, GREY, .25 + .5 * u)]; }); for (let i = 0; i < 10; i++) { const t = i / 9; s.feather(.004 + t * .080, -.003 - .0008 * i, WRIST + .014 - .018 * t, .20 + 1.12 * t ** 1.15, .088 + .050 * Math.sin(.4 + t * 2.1), .0235 - .006 * t, (v, q) => lerp3(lerp3(PALE, GREY, .6), DARK, ss(.35, .85, v) * .9 + .1 * (q > 0 ? 1 : 0)), 10 - i); } return s; }
// folded wing lying along the back
function folded() { const s = new Shell(); s.sheet(18, 24, (u, v) => { const z = mix(-.058, .118, v), [, y, rx, ry] = ring(clamp((v * .74 + .30), .3, .86)), w = Math.pow(Math.sin(Math.min(1, v * 1.02 + .02) * Math.PI), .42), a = mix(.32, .32 + 1.62 * w * (1 - .35 * v), u), k = 1.10 + .10 * Math.sin(u * Math.PI); const back = ss(.60, 1, v); const x = Math.sin(a) * rx * k * (1 - .55 * back), h = y + Math.cos(a) * ry * k + .004 * back; let c = lerp3(PALE, [.40, .43, .47], .4 * (1 - v)); const bar = v + .16 * u; if ((bar > .53 && bar < .60) || (bar > .70 && bar < .775)) c = DARK; if (v > .80) c = lerp3(c, DARK, ss(.80, .88, v)); return [[x, h, z], c]; }); return s; }

const FEATHER = /* glsl */`{ vec2 q=vUvM; float a=fract(q.x)-.5; vec3 m=nz(vec2(q.x*1.7+q.y*.9,q.y*2.3)), f=nz(vec2(q.y*21.+abs(a)*9.,q.x*3.)); diffuseColor.rgb=vColor.rgb*(.80+.28*m.g+.16*f.r); diffuseColor.rgb*=1.-.35*(1.-smoothstep(.0,.05,abs(a)));
  if(!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.52,.53),.62); roughnessFactor=.62+.2*f.g; normal=normalize(normal+(f-.5)*.16); }`;
const BODY = /* glsl */`{ vec2 q=vUvM; float nk=step(7.5,q.x); vec2 s=vec2(fract(q.x)*34.,q.y*58.); s.x+=.5*mod(floor(s.y),2.); vec2 c=fract(s)-vec2(.5,.25); float sc=smoothstep(.55,.15,length(c*vec2(1.,.8))); vec3 m=nz(vec2(q.x*2.,q.y*3.)); diffuseColor.rgb=vColor.rgb*(.80+.22*sc+.22*m.g); roughnessFactor=.66;
  if(nk>.5){ /* the neck shifts between green and purple with the angle of view */ float v=dot(normalize(vWN),normalize(cameraPosition-vWP)); vec3 ir=mix(vec3(.05,.20,.11),vec3(.19,.05,.18),smoothstep(.35,.85,v+.35*(m.r-.5))); float k=smoothstep(.02,.10,.115-vColor.r); diffuseColor.rgb=mix(diffuseColor.rgb,ir*(.55+.6*sc),k*.85); roughnessFactor=.38; } normal=normalize(normal+(m-.5)*.12); }`;

export class Pigeon {
  constructor(b) {
    const o = { mode: 'none', vcol: true, wrap: .12 }, plum = surface(null, { ...o, extra: FEATHER, key: 'pigeonF', side: THREE.DoubleSide }), skin = surface(null, { ...o, extra: BODY, key: 'pigeonB' }), G = this.root = new THREE.Group(); this.parts = []; G.rotation.order = 'YXZ';
    const put = (g, m, to) => { const q = new THREE.Mesh(g, m); b.register(q, { shadowMax: 1 }); b.scene.remove(q); to.add(q); this.parts.push(q); return q; }; b.scene.add(G); put(body().geometry(), skin, G); this.fan = put(tail(.42).geometry(), plum, G); this.shut = put(tail(.09).geometry(), plum, G); this.legs = put(legs().geometry(), skin, G);
    const I = inner(), O = outer(), F = folded(); this.wings = [1, -1].map((s) => { const m = s < 0, arm = new THREE.Group(), hand = new THREE.Group(); arm.position.set(s * .026, .018, -.034); hand.position.set(s * ARM, 0, -WRIST); arm.rotation.order = hand.rotation.order = 'YZX'; G.add(arm); arm.add(hand); return { s, arm, hand, a: put(I.geometry(m), plum, arm), h: put(O.geometry(m), plum, hand), f: put(F.geometry(m), plum, G) }; });
    this.ph = 0; this.amp = 1; this.tilt = 0; this.show(false);
  }
  show(on, seen = false) { this.on = on; this.seen = seen; if (!on) this.root.position.y = -60; this.set(false); }
  set(perched) { const vis = (m, k) => { m.userData.show = this.on && k; m.userData.shadowOnly = !this.seen; m.visible = this.on && this.seen && k; }; this.parts.forEach((m) => vis(m, true)); vis(this.fan, !perched); vis(this.shut, perched); vis(this.legs, perched); for (const w of this.wings) { vis(w.a, !perched); vis(w.h, !perched); vis(w.f, perched); } this.sat = perched; }
  pose(p, yaw, bank, v, sp, perched, dt, t) {
    if (perched !== this.sat) this.set(perched); const G = this.root, k = (r) => 1 - Math.exp(-dt * r);
    if (perched) { G.position.set(p.x, p.y - .115 + .0985 + .010, p.z); G.rotation.set(.20 + .03 * Math.sin(t * .7), yaw + .10 * Math.sin(t * .43) * ss(.2, .8, Math.sin(t * .31)), 0); this.legs.rotation.x = -.20; this.amp = 1; return; }
    // flap hard when slow or climbing, glide when sinking at speed, and rest briefly now and then in level flight
    const slow = 1 - ss(2.5, 6.5, sp), climb = ss(.4, 2, v.y), sink = ss(-.6, -2, v.y) * ss(3, 6, sp), rest = ss(.55, .75, Math.sin(t * 1.15) * .6 + Math.sin(t * .47 + 1) * .4), want = clamp(Math.max(slow, climb, 1 - Math.max(sink, rest)), 0, 1) * mix(.78, 1, Math.max(slow, climb)); this.amp += (want - this.amp) * k(5); this.ph += dt * TAU * mix(5.6, 7.8, Math.max(slow, climb)) * mix(.35, 1, this.amp);
    const a = this.amp, S = Math.sin(this.ph), L = Math.sin(this.ph - 1.0), U = Math.max(0, Math.cos(this.ph)); this.tilt += (mix(.06, .62, slow) + clamp(v.y * .05, -.28, .25) - this.tilt) * k(5); G.position.set(p.x, p.y - S * a * .010, p.z); G.rotation.set(this.tilt, yaw, bank);
    for (const { s, arm, hand } of this.wings) { arm.rotation.set(-.16 * S * a - .06, s * (.10 - .20 * U * a), s * (.86 * S * a * mix(.72, 1, slow) + mix(.26, .10, a))); hand.rotation.set(-.30 * L * a, s * (-.10 - .55 * U * a - .22 * (1 - a)), s * (.62 * L * a - .10 - .30 * U * a)); } this.fan.scale.x = mix(.62, 1.25, Math.max(slow, .2)); this.fan.rotation.x = -.10 * slow;
  }
}
