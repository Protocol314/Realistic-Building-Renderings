// Dust motes in the air. They glow only in sunlight, so they trace the shafts of light from the windows
import * as THREE from 'three';
import { rng } from '../config.js';
import { SHARED } from '../core/materials.js';
import { SHADOW_GLSL } from '../core/shadows.js';

export function addMotes(scene, info, n = 5200) {
  const R = rng(818), P = new Float32Array(n * 3), S = new Float32Array(n); for (let i = 0; i < n; i++) { P[i * 3] = info.ix0 + R() * (info.ix1 - info.ix0); P[i * 3 + 1] = 2.1 + R() * 9; P[i * 3 + 2] = (R() * 2 - 1) * info.iz; S[i] = R(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(S, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(36, 6, 0), 24);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...SHARED }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `precision highp sampler2D; attribute float aSeed; uniform float uTime; uniform vec3 uSunDirW,uSunE; varying vec3 vC; ${SHADOW_GLSL}
      void main(){ vec3 p=position; float s=aSeed*6.283; p+=vec3(sin(uTime*.11+s*3.)+sin(uTime*.23+s*7.)*.4, sin(uTime*.09+s*5.)*.7, cos(uTime*.10+s*2.))*.42; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z; float r=.0009+.0013*aSeed*aSeed; float px=r*projectionMatrix[1][1]*1080./max(d,.2); gl_PointSize=clamp(px,1.,5.); float k=min(1.,px*px); float c=dot(normalize(p-cameraPosition),uSunDirW); float ph=.05+.55*pow(max(0.,.5+.5*c),5.);
        vC=d<.35?vec3(0.):uSunE*shadowHard(p)*ph*k*.45*(.5+.8*fract(aSeed*17.)); }`,
    fragmentShader: `precision highp float; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; o0=vec4(vC*smoothstep(1.,.2,r),0.); o1=o2=o3=vec4(0.); }` });
  const p = new THREE.Points(g, m); p.renderOrder = 10; p.layers.set(1); scene.add(p); // layer 1: not drawn in the shadow and GI passes
}
