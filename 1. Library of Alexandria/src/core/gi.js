// Global illumination: voxelise the scene and trace rays on the GPU to bake SH-L1 probe volumes (multi-bounce).
import * as THREE from 'three';
import { FullScreen } from './fullscreen.js';
import { SKY_LOOKUP } from './sky.js';
import { DIM } from '../config.js';

const VOX = 0.4;
const GRID = { min: new THREE.Vector3(-44, -0.4, -30), size: new THREE.Vector3(100, 18.8, 60) };

// probe volumes: 0 = exterior, courtyard and colonnades, 1 = inside the reading hall (kept apart to stop light leaking through walls)
export const VOLUMES = [
  { min: [-43, 0.35, -29], max: [18.9, 17.0, 29], n: [44, 13, 42] },
  { min: [DIM.hallX0 + 1.35, DIM.hallY + .25, -DIM.hallZ + 1.35], max: [DIM.hallX1 - 1.35, DIM.ceilY - .3, DIM.hallZ - 1.35], n: [34, 14, 22] },
];

const TRACE = /* glsl */`
precision highp float; precision highp sampler3D; varying vec2 vUv;
layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
uniform sampler3D uVox; uniform sampler3D uGi; uniform sampler2D uSky; uniform highp sampler2D uSunDepth; uniform mat4 uSunMat;
uniform vec3 uGMin, uGN, uSun, uSunCol; uniform float uVoxS, uBounce, uSeedF; uniform vec3 uVMin, uVMax, uVN; uniform vec2 uAtlas;
uniform vec4 uLamp[8]; uniform vec3 uLampCol;
${SKY_LOOKUP}
uniform vec3 uV0Min,uV0Max,uV0N,uV1Min,uV1Max,uV1N; uniform vec3 uGiDim;
uint st; float rnd(){ st=st*747796405u+2891336453u; uint w=((st>>((st>>28u)+4u))^st)*277803737u; return float((w>>22u)^w)/4294967295.; }
bool solid(ivec3 c){ return texelFetch(uVox,c,0).a>.5; }
bool inG(ivec3 c){ return all(greaterThanEqual(c,ivec3(0)))&&all(lessThan(c,ivec3(uGN))); }
// DDA
bool trace(vec3 o, vec3 d, float maxT, out vec3 hp, out vec3 hn, out vec3 alb){
  vec3 g=(o-uGMin)/uVoxS; ivec3 c=ivec3(floor(g)); vec3 inv=1./(abs(d)+1e-6); ivec3 s=ivec3(sign(d)); vec3 tM=(vec3(s)*(floor(g)-g)+(vec3(s)*.5)+.5)*inv; int ax=0; float t=0.;
  for(int i=0;i<330;i++){
    if(tM.x<tM.y){ if(tM.x<tM.z){ c.x+=s.x; t=tM.x; tM.x+=inv.x; ax=0; } else { c.z+=s.z; t=tM.z; tM.z+=inv.z; ax=2; } }
    else { if(tM.y<tM.z){ c.y+=s.y; t=tM.y; tM.y+=inv.y; ax=1; } else { c.z+=s.z; t=tM.z; tM.z+=inv.z; ax=2; } }
    if(!inG(c)) return false; if(t*uVoxS>maxT) return false;
    vec4 v=texelFetch(uVox,c,0); if(v.a>.5){ hp=o+d*t*uVoxS; hn=-vec3(s)*vec3(ax==0?1.:0.,ax==1?1.:0.,ax==2?1.:0.); alb=v.rgb*v.rgb; return true; } }
  return false; }
vec4 giT(vec3 uvw,float k,vec3 N,float zoff){ vec3 q=clamp(uvw*(N-1.)+.5,vec3(.5),N-.5); return texture(uGi,vec3(q.xy,q.z+zoff+k*N.z)/uGiDim); }
vec3 giE(vec3 p, vec3 n){ vec3 mn=uV0Min,mx=uV0Max,N=uV0N; float z=0.; p+=n*.45;
  if(all(greaterThan(p,uV1Min-1.2))&&all(lessThan(p,uV1Max+1.2))){ mn=uV1Min; mx=uV1Max; N=uV1N; z=uV0N.z*4.; }
  vec3 u=(p-mn)/(mx-mn); vec4 r=giT(u,0.,N,z),g=giT(u,1.,N,z),b=giT(u,2.,N,z); vec4 b4=vec4(1.,n*1.);
  return max(vec3(0.),vec3(dot(r,b4),dot(g,b4),dot(b,b4))); }
float sunVis(vec3 p){ vec4 c=uSunMat*vec4(p,1.); if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))) return 1.; return texture(uSunDepth,c.xy).r<c.z-.0006?0.:1.; }
vec3 lampE(vec3 p, vec3 n){ vec3 s=vec3(0.); for(int i=0;i<8;i++){ if(uLamp[i].w<=0.) continue; vec3 d=uLamp[i].xyz-p; float r2=dot(d,d); vec3 l=d/sqrt(r2); s+=uLampCol*uLamp[i].w*max(0.,dot(n,l))/(r2+.05); } return s; }
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); int nx=int(uVN.x), nz=int(uVN.z), ny=int(uVN.y);
  ivec3 pi=ivec3(px.x%nx, px.y, px.x/nx); vec3 P=uVMin+vec3(pi)/(uVN-1.)*(uVMax-uVMin);
  st=uint(px.x*1973+px.y*9277)+uint(uSeedF*26699.)|1u; rnd(); rnd();
  ivec3 vc=ivec3(floor((P-uGMin)/uVoxS)); float bad=(inG(vc)&&solid(vc))?1.:0.;
  vec4 R=vec4(0.),G=vec4(0.),B=vec4(0.),V=vec4(0.); const int N=96; float off=rnd(), rot=rnd();
  if(bad<.5) for(int i=0;i<N;i++){
    float z=1.-2.*(float(i)+off)/float(N); float ph=(float(i)*.61803399+rot)*6.2831853; float s=sqrt(max(0.,1.-z*z)); vec3 d=vec3(s*cos(ph),z,s*sin(ph));
    vec3 hp,hn,al,L; float sv=0.;
    if(trace(P,d,200.,hp,hn,al)){ vec3 q=hp+hn*.06; vec3 E=uSunCol*max(0.,dot(hn,uSun))*sunVis(q+uSun*.12)+lampE(q,hn)+uBounce*giE(hp,hn)*3.14159265; L=al*E/3.14159265; }
    else if(d.y<-.01){ vec3 E=uSunCol*uSun.y+vec3(3.,3.5,4.4); L=vec3(.36,.30,.22)*E/3.14159265; }
    else { L=textureLod(uSky,skyUV(d),5.).rgb; sv=1.; }
    vec4 b=vec4(1.,d*2.); R+=L.r*b; G+=L.g*b; B+=L.b*b; V+=sv*vec4(1.,d*3.); }
  // coefficients: E/pi = c0 + dot(c1,n) (cosine lobe applied)
  gl_FragColor=vec4(R/float(N)); o1=G/float(N); o2=B/float(N); o3=V/float(N); if(bad>.5) o3.x=-1.;
}`;

export class GlobalIllumination {
  constructor(renderer) {
    this.renderer = renderer; this.fs = new FullScreen(renderer);
    this.dim = [Math.max(...VOLUMES.map(v => v.n[0])), Math.max(...VOLUMES.map(v => v.n[1])), VOLUMES.reduce((a, v) => a + v.n[2] * 4, 0)];
    const [w, h, d] = this.dim; this.data = new Uint16Array(w * h * d * 4);
    this.tex = new THREE.Data3DTexture(this.data, w, h, d);
    Object.assign(this.tex, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1 }); this.tex.needsUpdate = true;
    const V = (a) => new THREE.Vector3(...a);
    this.uniforms = {
      uGi: { value: this.tex }, uGiDim: { value: V(this.dim) },
      uV0Min: { value: V(VOLUMES[0].min) }, uV0Max: { value: V(VOLUMES[0].max) }, uV0N: { value: V(VOLUMES[0].n) },
      uV1Min: { value: V(VOLUMES[1].min) }, uV1Max: { value: V(VOLUMES[1].max) }, uV1N: { value: V(VOLUMES[1].n) },
    };
    const depth = new THREE.DepthTexture(3072, 3072, THREE.FloatType);
    this.sunRT = new THREE.WebGLRenderTarget(3072, 3072, { depthTexture: depth });
    this.sunCam = new THREE.OrthographicCamera(-70, 70, 70, -70, 0, 400);
  }

  voxelize(solids) {
    const n = GRID.size.clone().divideScalar(VOX).round(), [nx, ny, nz] = n.toArray(); this.gn = n;
    const d = new Uint8Array(nx * ny * nz * 4), g = GRID.min;
    const put = (i, j, k, c) => { const o = (i + nx * (j + ny * k)) * 4; d[o] = Math.sqrt(c[0]) * 255; d[o + 1] = Math.sqrt(c[1]) * 255; d[o + 2] = Math.sqrt(c[2]) * 255; d[o + 3] = 255; };
    for (const s of solids) {
      if (s.noGi) continue;
      const lo = (v, a) => Math.max(0, Math.floor((v - a) / VOX)), hi = (v, a, m) => Math.min(m - 1, Math.floor((v - a) / VOX - 1e-4));
      const i0 = lo(s.x0, g.x), i1 = hi(s.x1, g.x, nx), j0 = lo(s.y0, g.y), j1 = hi(s.y1, g.y, ny), k0 = lo(s.z0, g.z), k1 = hi(s.z1, g.z, nz);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (s.r) { const x = g.x + (i + .5) * VOX - s.cx, z = g.z + (k + .5) * VOX - s.cz; if (x * x + z * z > (s.r + .08) ** 2) continue; }
        else { // thin members fill a single voxel layer, tested at the voxel centre
          const th = (a, b) => b - a < VOX * 1.2;
          if (!th(s.x0, s.x1)) { const x = g.x + (i + .5) * VOX; if (x < s.x0 - .02 || x > s.x1 + .02) continue; }
          if (!th(s.y0, s.y1)) { const y = g.y + (j + .5) * VOX; if (y < s.y0 - .02 || y > s.y1 + .02) continue; }
          if (!th(s.z0, s.z1)) { const z = g.z + (k + .5) * VOX; if (z < s.z0 - .02 || z > s.z1 + .02) continue; }
        }
        put(i, j, k, s.albedo || [.55, .48, .38]);
      }
    }
    const t = this.voxTex = new THREE.Data3DTexture(d, nx, ny, nz);
    Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, unpackAlignment: 1 }); t.needsUpdate = true;
  }

  renderSun(scene, sun, meshes) {
    const c = this.sunCam; c.position.set(5, 6, 0).addScaledVector(sun, 200); c.lookAt(5, 6, 0); c.updateMatrixWorld(); c.updateProjectionMatrix();
    for (const m of meshes) { m.userData._mat = m.material; m.material = m.userData.depthMat; m.visible = !m.userData.noShadow; }
    this.renderer.setRenderTarget(this.sunRT); this.renderer.clear(); this.renderer.render(scene, c);
    for (const m of meshes) { m.material = m.userData._mat; m.visible = m.userData.show !== false; }
    return new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }

  prepare() {
    if (this.mat) return;
      this.mat = this.fs.material(TRACE, {
        ...this.uniforms, uVox: { value: this.voxTex }, uSky: { value: null }, uSunDepth: { value: this.sunRT.depthTexture }, uSunMat: { value: new THREE.Matrix4() },
        uGMin: { value: GRID.min }, uGN: { value: this.gn }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uVoxS: { value: VOX }, uBounce: { value: 0 }, uSeedF: { value: 0 },
        uVMin: { value: new THREE.Vector3() }, uVMax: { value: new THREE.Vector3() }, uVN: { value: new THREE.Vector3() }, uAtlas: { value: new THREE.Vector2() },
        uLamp: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uLampCol: { value: new THREE.Color() },
      }, {});
      this.accMat = this.fs.material(`precision highp float; varying vec2 vUv; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; uniform sampler2D a0,a1,a2,a3;
        void main(){ ivec2 p=ivec2(gl_FragCoord.xy); gl_FragColor=texelFetch(a0,p,0); o1=texelFetch(a1,p,0); o2=texelFetch(a2,p,0); o3=texelFetch(a3,p,0); }`,
      { a0: { value: null }, a1: { value: null }, a2: { value: null }, a3: { value: null } },
      { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });
  }

  async bake({ scene, meshes, sky, sun, lamps, lampColor, onStep }) {
    const sunMat = this.renderSun(scene, sun, meshes);
    this.prepare();
    const u = this.mat.uniforms; u.uSunMat.value.copy(sunMat); u.uSky.value = sky.target.texture; u.uSun.value.copy(sun); u.uSunCol.value.copy(sky.sunColor);
    u.uLampCol.value.copy(lampColor); for (let i = 0; i < 8; i++) { const l = lamps[i]; l ? u.uLamp.value[i].set(l.x, l.y, l.z, l.i) : u.uLamp.value[i].set(0, 0, 0, 0); }
    const passes = [3, 4, 5, 16]; let done = 0; const total = passes.reduce((a, b) => a + b) * 2; const results = [];
    for (let b = 0; b < passes.length; b++) {
      for (let v = 0; v < VOLUMES.length; v++) {
        const vol = VOLUMES[v], w = vol.n[0] * vol.n[2], h = vol.n[1];
        const mk = () => new THREE.WebGLRenderTarget(w, h, { count: 4, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        const one = mk(), sum = mk(); u.uVMin.value.set(...vol.min); u.uVMax.value.set(...vol.max); u.uVN.value.set(...vol.n); u.uBounce.value = b ? 1 : 0;
        this.renderer.setRenderTarget(sum); this.renderer.setClearColor(0, 0); this.renderer.clear();
        for (let k = 0; k < passes[b]; k++) {
          u.uSeedF.value = b * 31 + k + v * 7 + 1; this.fs.render(this.mat, one);
          for (let i = 0; i < 4; i++) this.accMat.uniforms['a' + i].value = one.textures[i];
          this.fs.render(this.accMat, sum); done++; if (onStep && k % 2 === 1) await onStep(done / total);
        }
        const px = []; for (let i = 0; i < 4; i++) { const a = new Float32Array(w * h * 4); this.renderer.readRenderTargetPixels(sum, 0, 0, w, h, a, undefined, i); for (let j = 0; j < a.length; j++) a[j] /= passes[b]; px.push(a); }
        results[v] = this.dilate(px, vol); one.dispose(); sum.dispose();
      }
      this.upload(results);
    }
  }

  // fill probes buried in walls from their neighbours to avoid dark blotches
  dilate(px, vol) {
    const [nx, ny, nz] = vol.n, w = nx * nz; const at = (i, j, k) => ((k * nx + i) + j * w) * 4;
    let bad = new Uint8Array(nx * ny * nz); const id = (i, j, k) => i + nx * (j + ny * k); let left = 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (px[3][at(i, j, k)] < -.5) { bad[id(i, j, k)] = 1; left++; }
    for (let it = 0; it < 6 && left; it++) {
      const nb = bad.slice();
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (!bad[id(i, j, k)]) continue; const acc = new Float64Array(16); let c = 0;
        for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const a = i + di, b = j + dj, e = k + dk; if (a < 0 || b < 0 || e < 0 || a >= nx || b >= ny || e >= nz || bad[id(a, b, e)]) continue;
          const wt = 1 / (Math.abs(di) + Math.abs(dj) + Math.abs(dk)); c += wt; const o = at(a, b, e); for (let q = 0; q < 16; q++) acc[q] += px[q >> 2][o + (q & 3)] * wt;
        }
        if (c > 0) { const o = at(i, j, k); for (let q = 0; q < 16; q++) px[q >> 2][o + (q & 3)] = acc[q] / c; nb[id(i, j, k)] = 0; left--; }
      }
      bad = nb;
    }
    return px;
  }

  upload(results) {
    const [W, H] = this.dim, H16 = THREE.DataUtils.toHalfFloat; let z0 = 0;
    results.forEach((px, v) => {
      const [nx, ny, nz] = VOLUMES[v].n, w = nx * nz;
      for (let q = 0; q < 4; q++) for (let k = 0; k < nz; k++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const s = ((k * nx + Math.min(i, nx - 1)) + Math.min(j, ny - 1) * w) * 4, o = (i + W * (j + H * (z0 + q * nz + k))) * 4;
        for (let c = 0; c < 4; c++) this.data[o + c] = H16(Math.max(-6e4, Math.min(6e4, px[q][s + c])));
      }
      z0 += nz * 4;
    });
    this.tex.needsUpdate = true;
  }
}

export const GI_GLSL = /* glsl */`
uniform highp sampler3D uGi; uniform vec3 uGiDim,uV0Min,uV0Max,uV0N,uV1Min,uV1Max,uV1N;
struct GiS{ vec4 r,g,b,v; float w; };
vec4 giTap(vec3 u,float k,vec3 N,float z){ vec3 q=clamp(u*(N-1.)+.5,vec3(.5),N-.5); return texture(uGi,vec3(q.xy,q.z+z+k*N.z)/uGiDim); }
GiS giSample(vec3 p, vec3 n){ GiS s; vec3 mn=uV0Min,mx=uV0Max,N=uV0N; float z=0.; bool in1=all(greaterThan(p+n*.2,uV1Min-1.4))&&all(lessThan(p+n*.2,uV1Max+1.4));
  if(in1){ mn=uV1Min; mx=uV1Max; N=uV1N; z=uV0N.z*4.; p+=n*.35; } else p+=n*.75;
  vec3 u=(p-mn)/(mx-mn); s.r=giTap(u,0.,N,z); s.g=giTap(u,1.,N,z); s.b=giTap(u,2.,N,z); s.v=giTap(u,3.,N,z);
  vec3 e=max(max(mn-p,p-mx),vec3(0.)); s.w=in1?1.:1.-smoothstep(0.,6.,max(e.x,max(e.y*.7,e.z))); return s; }
// non-linear L1 reconstruction (Geomerics): keeps directional contrast
float l1Eval(vec4 c, vec3 n){ float L0=max(c.x,1e-5); vec3 v=c.yzw*.5; float l=length(v); if(l<1e-5) return L0; float q=.5*(1.+dot(v/l,n)); float r=min(l/L0,.98); float p=1.+2.*r; float a=(1.-r)/(1.+r); return L0*(a+(1.-a)*(p+1.)*pow(q,p)); }
vec3 giDiffuse(GiS s, vec3 n){ return vec3(l1Eval(s.r,n),l1Eval(s.g,n),l1Eval(s.b,n)); }
vec3 giRadiance(GiS s, vec3 d){ return max(vec3(0.),vec3(s.r.x+dot(s.r.yzw,d)*1.2,s.g.x+dot(s.g.yzw,d)*1.2,s.b.x+dot(s.b.yzw,d)*1.2)); }
float giSkyVis(GiS s, vec3 d){ return clamp(s.v.x+dot(s.v.yzw,d)*1.1,0.,1.); }
`;
