// Bakes physically based atmospheric scattering and volumetric clouds into a panorama, then builds the PMREM environment from it.
import * as THREE from 'three';
import { FullScreen } from './fullscreen.js';
import { rng } from './config.js';

export const SKY_W = 6144, SKY_H = 1024;

const ATMO = /* glsl */`
const float PI_ = 3.14159265;
const float RG = 6360.0, RT = 6440.0;
const vec3 BR = vec3(5.802e-3, 13.558e-3, 33.1e-3);
const vec3 BO = vec3(0.650e-3, 1.881e-3, 0.085e-3);
uniform float uHaze; uniform vec3 uSun; uniform float uE; uniform vec3 uTone; // uTone: colour of the light source (white for the sun, blue-grey for the moon as a camera set for torchlight sees it)
float rsi(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return -1.; h=sqrt(h); return (-b-h>0.)?-b-h:-b+h; }
void dens(float h, out float r, out float m, out float o){ r=exp(-h/8.0); m=exp(-h/1.15)*uHaze; o=max(0.,1.-abs(h-25.)/15.); }
const float BMS = 3.996e-3, BMA = 0.9e-3;
vec3 optical(vec3 p, vec3 d){ // optical depth towards the sun
  float t = rsi(p,d,RT); const int N=10; vec3 od=vec3(0.); float prev=0.;
  for(int i=0;i<N;i++){ float f=float(i+1)/float(N); float s=t*f*f; float ds=s-prev; vec3 q=p+d*(prev+ds*.5); prev=s;
    float r,m,o; dens(max(0.,length(q)-RG),r,m,o); od += (BR*r + (BMS+BMA)*m + BO*o)*ds; }
  return od; }
vec3 sunT(vec3 p){ if(rsi(p,uSun,RG)>0. && dot(p,uSun)<0.) return vec3(0.); return exp(-optical(p,uSun)); }
float phR(float c){ return 3./(16.*PI_)*(1.+c*c); }
float phM(float c){ const float g=.78; float g2=g*g; return 3./(8.*PI_)*((1.-g2)*(1.+c*c))/((2.+g2)*pow(max(1e-4,1.+g2-2.*g*c),1.5)); }
vec3 atmosphere(vec3 dir, out vec3 T){
  vec3 o=vec3(0.,RG+.02,0.); T=vec3(1.); float t=rsi(o,dir,RT); float tg = dir.y<0. ? rsi(o,dir,RG) : -1.; if(tg>0.) t=min(t,tg);
  const int N=40; float c=dot(dir,uSun); vec3 L=vec3(0.); float prev=0.;
  for(int i=0;i<N;i++){ float f=float(i+1)/float(N); float s=t*f*f; float ds=s-prev; vec3 p=o+dir*(prev+ds*.5); prev=s;
    float h=max(0.,length(p)-RG); float r,m,oz; dens(h,r,m,oz);
    vec3 sR=BR*r; float sM=BMS*m; vec3 ext=sR+vec3((BMS+BMA)*m)+BO*oz;
    vec3 Ts=sunT(p); vec3 sc=(sR*phR(c)+sM*phM(c))*Ts;
    // multiple-scattering approximation: an isotropic term that varies with sun elevation
    vec3 TsZ = exp(-(BR*8.0*exp(-h/8.)+(BMS+BMA)*1.15*uHaze*exp(-h/1.15))*(1.0/max(.08,uSun.y+.05))*.55);
    sc += (sR+sM)*TsZ*(.055+.06*(1.-exp(-h*.2)));
    vec3 st=exp(-ext*ds); L+=T*sc*(1.-st)/max(ext,vec3(1e-7)); T*=st; }
  return L*uE; }
`;

const NOISE = /* glsl */`
precision highp sampler3D; uniform sampler3D uN3;
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return textureLod(uN3,(i+f+.5)/64.,0.).r; }
const mat3 M3=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*vn(p); p=M3*p*2.03+7.1; a*=.5; } return s; }
`;

const FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uCloud; uniform float uSeed;
${ATMO}${NOISE}
vec3 dirOf(vec2 uv){ float az=(uv.x*2.-1.)*PI_; float el=uv.y*uv.y*PI_*.5; return vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az)); }
const float C0=1.25, C1=2.5; // cloud layer (km)
float cloudD(vec3 p, float hh, int oct){
  float base=fbm(vec3(p.x,p.y*.8,p.z)*.80+uSeed,4);
  float big=fbm(vec3(p.x,0.,p.z)*.11+uSeed*3.1,3);
  float cov=mix(.66,.46,uCloud)+(.5-big)*.60;
  float prof=smoothstep(0.,.12,hh)*(1.-smoothstep(.25,1.,hh));
  float d=base-cov-(1.-prof)*.22; if(d<=-.08) return 0.;
  d-= (fbm(p*4.6+uSeed,oct)-.5)*.24*(1.25-hh*.4);
  return clamp(d*7.,0.,1.)*prof; }
void main(){
  vec3 d=dirOf(vUv); vec3 T; vec3 L=atmosphere(d,T);
  float c=dot(d,uSun);
  if(d.y>.012){
    vec3 sunCol=uE*sunT(vec3(0.,RG+C0,0.)); vec3 Tz; vec3 amb=atmosphere(normalize(vec3(.2,1.,.1)),Tz)*2.4;
    // high cirrus
    float tc=min(9./max(d.y,.02),160.); vec2 q=d.xz*tc; mat2 R=mat2(.86,-.5,.5,.86); q=R*q;
    float ci=fbm(vec3(q.x*.05,q.y*.21,uSeed),6); float cm=fbm(vec3(q*.028,uSeed+4.),4);
    float cir=smoothstep(.50,.86,ci)*smoothstep(.42,.72,cm)*.36;
    float ph=phM(c)*.55+.075; vec3 cirL=sunCol*ph*1.15+amb*.16;
    float aer=exp(-tc*.010); L=mix(L,cirL*aer+L*(1.-aer),cir*smoothstep(.02,.18,d.y));
    // low cumulus
    vec3 o=vec3(0.,RG+.02,0.); float t0=rsi(o,d,RG+C0), t1=rsi(o,d,RG+C1);
    if(t0<70.){ t1=min(t1,t0+14.); const int N=64; float ds=(t1-t0)/float(N); float j=h31(vec3(gl_FragCoord.xy,3.)); float tr=1.; vec3 S=vec3(0.);
      for(int i=0;i<N;i++){ float t=t0+ds*(float(i)+j); vec3 p=o+d*t; float hh=clamp((length(p)-RG-C0)/(C1-C0),0.,1.);
        float den=cloudD(p,hh,4); if(den<.005) continue;
        float od=0.; float ls=.05; vec3 lp=p; for(int k=0;k<5;k++){ lp+=uSun*ls; float h2=(length(lp)-RG-C0)/(C1-C0); if(h2<0.||h2>1.) break; od+=cloudD(lp,h2,2)*ls; ls*=1.7; }
        float ex=den*15.; float pw=mix(phM(c)*.8+.05,.08,.35);
        float beer=exp(-od*22.)+.42*exp(-od*5.)+.18*exp(-od*1.4);
        vec3 s=sunCol*beer*pw*2.1+amb*(.12+.20*hh);
        float a=1.-exp(-ex*ds); S+=tr*s*a; tr*=1.-a; if(tr<.01) break; }
      float af=exp(-t0*.030*(.6+.4*uHaze/2.6)); L=mix(L, S+L*tr, af*smoothstep(.012,.05,d.y)); }
  }
  gl_FragColor=vec4(min(L,vec3(600.))*uTone,1.);
}`;

export const SKY_LOOKUP = /* glsl */`
vec2 skyUV(vec3 d){ return vec2(atan(d.z,d.x)*.15915494+.5, sqrt(max(asin(clamp(d.y,-1.,1.)),0.)*.63661977)); }
`;

const ENV_FRAG = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uSky; uniform vec3 uGround;
${SKY_LOOKUP}
void main(){ float az=(vUv.x-.5)*6.2831853, el=(vUv.y-.5)*3.14159265; vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
  vec3 s=textureLod(uSky,skyUV(vec3(d.x,max(d.y,.004),d.z)),2.).rgb;
  vec3 col=mix(uGround,s,smoothstep(-.03,.01,d.y)); gl_FragColor=vec4(min(col,vec3(120.)),1.); }`;

const PROBE_FRAG = /* glsl */`precision highp float; varying vec2 vUv; ${ATMO}
void main(){ vec3 o=vec3(0.,RG+.02,0.); gl_FragColor=vec4(sunT(o)*uE*uTone,1.); }`;

function noise3() { // 64^3 random lattice for the clouds (hardware does the interpolation)
  const n = 64, d = new Uint8Array(n * n * n), r = rng(4242); for (let i = 0; i < d.length; i++) d[i] = r() * 255;
  const t = new THREE.Data3DTexture(d, n, n, n); Object.assign(t, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1 }); t.needsUpdate = true; return t;
}

export class Sky {
  constructor(renderer) {
    this.renderer = renderer;
    this.fs = new FullScreen(renderer);
    this.target = new THREE.WebGLRenderTarget(SKY_W, SKY_H, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
    });
    this.envEq = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.one = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false });
    this.uniforms = { uHaze: { value: 2.5 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uE: { value: 20 }, uCloud: { value: .4 }, uSeed: { value: 5.3 }, uTone: { value: new THREE.Vector3(1, 1, 1) }, uN3: { value: noise3() } };
    this.mat = this.fs.material(FRAG, this.uniforms);
    this.probeMat = this.fs.material(PROBE_FRAG, this.uniforms);
    this.envMat = this.fs.material(ENV_FRAG, { uSky: { value: this.target.texture }, uGround: { value: new THREE.Color() } });
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sunColor = new THREE.Color();
    this.env = null;
  }

  // empty environment map that fixes the PMREM shader variant at compile time
  dummyEnv() { if (!this.env) { this.fs.render(this.envMat, this.envEq); this.envEq.texture.mapping = THREE.EquirectangularReflectionMapping; this.env = this.pmrem.fromEquirectangular(this.envEq.texture); } return this.env.texture; }

  async bake(time, sunDir, onTile) {
    const u = this.uniforms, r = this.renderer;
    this.level = time.night ? .0011 : 1; u.uE.value = 20 * this.level; time.night ? u.uTone.value.set(.62, .82, 1.32) : u.uTone.value.set(1, 1, 1); u.uHaze.value = time.haze; u.uCloud.value = time.cloud; u.uSun.value.copy(sunDir);
    // bake in tiles so one long draw call does not stall the GPU
    const tiles = 12; this.target.scissorTest = true; this.target.texture.generateMipmaps = false;
    for (let i = 0; i < tiles; i++) {
      this.target.scissor.set(Math.floor(i * SKY_W / tiles), 0, Math.ceil(SKY_W / tiles), SKY_H);
      if (i === tiles - 1) this.target.texture.generateMipmaps = true;
      this.fs.render(this.mat, this.target);
      if (onTile) await onTile(i / tiles);
    }
    this.target.scissorTest = false;
    this.fs.render(this.probeMat, this.one);
    const px = new Float32Array(4); r.readRenderTargetPixels(this.one, 0, 0, 1, 1, px);
    this.sunColor.setRGB(px[0], px[1], px[2], THREE.LinearSRGBColorSpace);
    // ground bounce colour: mean albedo of silt and mudbrick x (direct sun + sky light)
    const e = Math.max(0.05, sunDir.y), k = this.level;
    this.envMat.uniforms.uGround.value.setRGB((px[0] * e + 3.2 * k) * .33 / Math.PI, (px[1] * e + 3.6 * k) * .27 / Math.PI, (px[2] * e + 4.2 * k) * .19 / Math.PI, THREE.LinearSRGBColorSpace);
    this.fs.render(this.envMat, this.envEq);
    this.envEq.texture.mapping = THREE.EquirectangularReflectionMapping;
    if (this.env) this.env.dispose();
    this.env = this.pmrem.fromEquirectangular(this.envEq.texture);
    return this;
  }
}
