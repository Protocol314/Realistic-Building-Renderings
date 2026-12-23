// Light and air: sun or moon, sky, bounced light, torches, haze, drifting dust, exposure
import * as THREE from 'three';
import { DIM as D, TIERS, TIMES, front, half, rng, sunDirection, where } from './lib/config.js';
import { LAMPS, SHARED } from './lib/materials.js';
import { SHADOW_GLSL } from './lib/shadows.js';

export class Atmosphere {
  constructor(eng, lamps) { this.eng = eng; this.lamps = lamps; this.keyL = -1.75; this.near = []; this.key = 'afternoon'; }
  // compute sky, bounced light and torches for one of the presets in lib/config.js
  async set(key, onStep = async () => {}) {
    const e = this.eng, t = TIMES[key]; this.key = key; this.time = t; sunDirection(t, e.sun); e.sunLight.position.copy(e.sun).multiplyScalar(100);
    await e.sky.bake(t, e.sun, (k) => onStep('Sky and atmosphere', k)); e.scene.environment = e.sky.env.texture; e.scene.environmentIntensity = 1;
    const c = e.sky.sunColor; e.sunLight.color.copy(c); e.sunLight.intensity = 1; SHARED.uSunE.value.copy(c); SHARED.uSunDirW.value.copy(e.sun);
    SHARED.uDark.value = t.lamps > .5 ? 1 : 0; for (const l of this.lamps) l.i = l.full * (t.lamps > .5 ? 1 : l.day); this.lampCol = SHARED.uLampCol.value.setRGB(1.0, .46, .145, THREE.LinearSRGBColorSpace).multiplyScalar(t.lamps); this.pick(e.camera.position, true);
    e.pipe.haze = t.haze / 2.6 / 5200; e.pipe.stars = t.night ? .02 : 0; e.pipe.dust = t.air;
    await e.gi.bake({ scene: e.scene, meshes: e.meshes, batches: e.batches, sky: e.sky, sun: e.sun, lamps: this.lamps, lampColor: this.lampCol, onStep: (k) => onStep('Bouncing light', k) }); e.shadows.dirty = true; e.pipe.reset = true;
  }
  // the shaders take a few torches directly: those that matter most from here
  pick(p, force) { if (!force && this.at && this.at.distanceToSquared(p) < .25) return; (this.at = this.at || new THREE.Vector3()).copy(p); const l = this.lamps.map((q) => [q, ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 * 1.6 + (q.z - p.z) ** 2) / q.i]).sort((a, b) => a[1] - b[1]); for (let i = 0; i < LAMPS; i++) { const v = SHARED.uLampPos.value[i], q = l[i]?.[0]; if (!q || !this.time?.lamps) { v.set(0, 0, 0, 0); continue; } const lim = l[LAMPS]?.[1] ?? 1e9, k = Math.min(1, (lim - l[i][1]) / (lim * .25 + 1)); v.set(q.x, q.y, q.z, q.i * k); v.f = q; } }
  update(t, p) { this.pick(p); const n = this.time?.lamps ? 1 : 0; for (const v of SHARED.uLampPos.value) if (v.w && v.f) { const s = v.f.x * 3.1 + v.f.z; const f = 1 + n * (.07 * Math.sin(t * 11.3 + s) + .05 * Math.sin(t * 17.9 + s * 2) + .04 * Math.sin(t * 6.1 + s * 5)); v.w = Math.abs(v.w) * f / (v.g || 1); v.g = f; } }
  // exposure by location, as a camera operator would set the iris, then a limited correction towards the metered value
  exposureAt(p) { const { room, gallery } = where(p), t = this.time; this.inside = room; return t.ev - .75 + (t.night ? 0 : 2.5 * room + .9 * gallery * (1 - room)); }
  adjust(base, metered) { return base + Math.min(1.7, Math.max(-.8, .62 * (this.keyL - 2.1 * (this.inside || 0) - (this.time.night ? 1.1 : 0) - (metered + base)))); }
}

// dust in the galleries and the water-lifting room, pollen and chaff over the terraces
export function addMotes(scene, n = 14000) {
  const R = rng(818), P = new Float32Array(n * 3), S = new Float32Array(n); for (let i = 0; i < n; i++) { const q = i / n; let p; if (q < .30) p = [D.roomX0 + R() * (D.roomX1 - D.roomX0), R() * D.roomH, (R() * 2 - 1) * D.roomZ]; else if (q < .55) { const k = Math.floor(R() * TIERS); p = [front(k) + .5 + R() * 4.6, 5 * k + R() * 3.9, (R() * 2 - 1) * (half(k) - 2)]; } else { const k = 1 + Math.floor(R() * TIERS); p = [front(k - 1) + R() * 12, 5 * k + .3 + R() * 5, (R() * 2 - 1) * half(k - 1)]; } P.set(p, i * 3); S[i] = R(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(S, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-8, 14, 0), 70);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...SHARED }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `precision highp sampler2D; attribute float aSeed; uniform float uTime; uniform vec3 uSunDirW,uSunE; varying vec3 vC; ${SHADOW_GLSL}
      void main(){ vec3 p=position; float s=aSeed*6.283; p+=vec3(sin(uTime*.11+s*3.)+sin(uTime*.23+s*7.)*.4, sin(uTime*.09+s*5.)*.7, cos(uTime*.10+s*2.))*.42; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z;  float r=.0009+.0013*aSeed*aSeed; float px=r*projectionMatrix[1][1]*1080./max(d,.2); gl_PointSize=clamp(px,1.,5.); float k=min(1.,px*px); float c=dot(normalize(p-cameraPosition),uSunDirW); float ph=.05+.55*pow(max(0.,.5+.5*c),5.);
        vC=d<.35?vec3(0.):uSunE*shadowHard(p)*ph*k*.45*(.5+.8*fract(aSeed*17.)); }`,
    fragmentShader: `precision highp float; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; o0=vec4(vC*smoothstep(1.,.2,r),0.); o1=o2=o3=vec4(0.); }` });
  const p = new THREE.Points(g, m); p.renderOrder = 10; p.layers.set(1); scene.add(p); // layer 1: not drawn in the shadow and GI passes
}
