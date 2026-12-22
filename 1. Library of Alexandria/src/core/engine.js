// Engine: ties together the renderer, sky, shadows, GI and pipeline
import * as THREE from 'three';
import { Sky } from './sky.js';
import { SunShadows } from './shadows.js';
import { GlobalIllumination } from './gi.js';
import { Pipeline } from './pipeline.js';
import { SHARED, share } from './materials.js';
import { TIMES, sunDirection } from '../config.js';

export class Engine {
  constructor(canvas, quality) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!r.getContext().getExtension('EXT_color_buffer_float')) throw new Error('This browser or GPU does not support EXT_color_buffer_float.');
    r.getContext().getExtension('OES_texture_float_linear'); r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.shadowMap.enabled = false; r.setPixelRatio(1);
    this.q = quality; this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 6000); this.camera.layers.enable(1); this.scene.add(this.camera);
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1); this.scene.add(this.sunLight, this.sunLight.target); this.sun = new THREE.Vector3(0, 1, 0);
    this.sky = new Sky(r); this.shadows = new SunShadows(r, this.scene, quality.shadow); this.gi = new GlobalIllumination(r); share(this.shadows.uniforms, this.gi.uniforms);
    this.pipe = new Pipeline(r, { scene: this.scene, camera: this.camera, shadows: this.shadows, gi: this.gi, sky: this.sky, quality }); this.lamps = []; this.keyL = -1.75; this.timeKey = 'afternoon';
  }
  setWorld(meshes, solids, lamps = []) { this.meshes = this.pipe.meshes = meshes; this.lamps = lamps; this.gi.voxelize(solids); }
  // compile every shader asynchronously in one go (KHR_parallel_shader_compile) to shorten the first load
  async warm() {
    const r = this.renderer; this.gi.prepare(); this.scene.environment = this.sky.dummyEnv(); if (!this.pipe.w) this.resize(64, 36);
    const fs = new THREE.Scene(), geo = new THREE.PlaneGeometry(2, 2); for (const m of [this.sky.mat, this.sky.probeMat, this.sky.envMat, this.gi.mat, this.gi.accMat, ...this.pipe.materials()]) { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; fs.add(q); }
    const jobs = [r.compileAsync(fs, this.pipe.fs.cam)]; r.setRenderTarget(this.pipe.g); jobs.push(r.compileAsync(this.scene, this.camera));
    for (const m of this.meshes) { m.userData._mat = m.material; m.material = m.userData.depthMat; } r.setRenderTarget(this.shadows.rt); jobs.push(r.compileAsync(this.scene, this.camera)); for (const m of this.meshes) m.material = m.userData._mat; await Promise.all(jobs);
  }
  async setTime(key, onStep = async () => {}) {
    const t = TIMES[key]; this.timeKey = key; this.time = t; sunDirection(t, this.sun); this.sunLight.position.copy(this.sun).multiplyScalar(100);
    await this.sky.bake(t, this.sun, (k) => onStep('Sky and atmosphere', k)); this.scene.environment = this.sky.env.texture; this.scene.environmentIntensity = 1;
    const c = this.sky.sunColor; this.sunLight.color.copy(c); this.sunLight.intensity = 1; SHARED.uSunE.value.copy(c); SHARED.uSunDirW.value.copy(this.sun);
    const lc = SHARED.uLampCol.value.setRGB(1.0, .50, .17, THREE.LinearSRGBColorSpace).multiplyScalar(.95 * t.lamps + .001); for (let i = 0; i < 8; i++) { const l = this.lamps[i]; l ? SHARED.uLampPos.value[i].set(l.x, l.y, l.z, l.i) : SHARED.uLampPos.value[i].set(0, 0, 0, 0); l && l.tab ? SHARED.uLampTab.value[i].fromArray(l.tab) : SHARED.uLampTab.value[i].set(0, 0, 0, 0); }
    this.pipe.haze = t.haze / 2.6 / 6200; await this.gi.bake({ scene: this.scene, meshes: this.meshes, sky: this.sky, sun: this.sun, lamps: this.lamps, lampColor: lc, onStep: (k) => onStep('Bouncing light', k) }); this.shadows.dirty = true; this.pipe.reset = true;
  }
  // Auto exposure: starts from a base exposure for the location and, like a camera operator, opens or closes only within a limited range of the metered value
  adjust(base, metered) { return base + Math.min(1.7, Math.max(-.7, .62 * (this.keyL - (metered + base)))); }
  resize(w, h) { this.renderer.setSize(w, h, false); this.pipe.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  // how far a point is inside the reading hall, the front colonnade and the side colonnades (0 to 1)
  where(p) {
    const s = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, z = Math.abs(p.z), low = 1 - s(8.2, 9.2, p.y);
    return { hall: s(17.5, 23.5, p.x) * (1 - s(52, 54, p.x)) * (z < 11.7 ? 1 : 0) * (1 - s(z < 6.5 ? 15 : 11.2, z < 6.5 ? 16.5 : 12.4, p.y)), stoa: s(-31, -27.5, p.x) * (1 - s(-24, -20, p.x)) * (z < 21 ? 1 : 0) * low, side: s(14.5, 16.5, z) * s(-29, -27, p.x) * (1 - s(17, 19, p.x)) * (z < 28 ? 1 : 0) * low };
  }
  // adjust exposure by location, as a real camera's iris would
  exposureAt(p) { const { hall, stoa, side } = this.where(p); return this.time.ev - .75 + 3.55 * hall + .75 * Math.max(stoa, side); }
}
