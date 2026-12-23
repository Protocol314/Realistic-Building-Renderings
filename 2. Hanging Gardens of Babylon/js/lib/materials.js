// Extends MeshStandardMaterial / MeshPhysicalMaterial with:
// - cascaded sun shadows, probe GI, indoor specular occlusion
// - procedural weathering in world space (block joints, rain streaks, dust, grime, cracks)
// - direct / indirect / normal / indirect specular written to separate MRT targets, so post-processing can composite AO and SSR correctly
import * as THREE from 'three';
import { SHADOW_GLSL } from './shadows.js';
import { GI_GLSL } from './gi.js';

export const LAMPS = 10; // torches that light surfaces directly, the nearest ones to the camera
export const SHARED = {
  uDark: { value: 0 }, // 1 once the torches outdoors are lit
  uTime: { value: 0 }, uFrame: { value: 0 }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) }, uSunE: { value: new THREE.Color() },
  uNoise: { value: null }, uWind: { value: 1 },
  uLampPos: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, uPpl: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1e4, 0, 0)) }, uLampCol: { value: new THREE.Color() },
};
export function share(...sets) { for (const s of sets) Object.assign(SHARED, s); }

const VPARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying float vInst; varying vec2 vUvM;
uniform float uTime, uWind;
#ifdef WIND
attribute float aSway;
vec3 windOff(vec3 wp, float s){ float g=.6+.4*sin(uTime*.37+wp.x*.05)+.3*sin(uTime*.83+wp.z*.09); return uWind*g*s*vec3(sin(uTime*1.3+wp.x*.6+wp.y*.4)*.6+.5, sin(uTime*2.1+wp.x*1.3+wp.z)*.22, sin(uTime*1.7+wp.z*.7+wp.y*.5)*.45); }
#endif
`;
const VMAIN = /* glsl */`
vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal; vInst=0.;
#ifdef USE_INSTANCING
  wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_; vInst=fract(dot(instanceMatrix[3].xyz,vec3(.731,1.37,.913))*3.17);
#endif
wp_=modelMatrix*wp_; vWN=normalize(mat3(modelMatrix)*wn_); vUvM=uv;
#ifdef WIND
  wp_.xyz+=windOff(wp_.xyz,aSway);
#endif
vWP=wp_.xyz;
vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;
`;

const FPARS = /* glsl */`
layout(location=1) out highp vec4 gInd; layout(location=2) out highp vec4 gNrm; layout(location=3) out highp vec4 gSpc;
varying vec3 vWP; varying vec3 vWN; varying float vInst; varying vec2 vUvM;
uniform vec3 uSunDirW; uniform sampler2D uNoise; uniform vec4 uLampPos[${LAMPS}]; uniform vec3 uPpl[8]; uniform vec3 uLampCol; uniform float uTime;
uniform sampler2D uAlb, uNrm; uniform vec4 uMat; /* x: 1/tile size, y: normal strength, z: roughness offset, w: colour contrast */
uniform vec4 uBlock; /* block length, height, joint width, per-block colour variation */
uniform vec4 uAge;   /* rain streaks, floor grime, dust, cracks */
uniform vec4 uLevel; /* base floor y, eaves y, hand grime, polish wear */
uniform vec4 uJoint; /* colour of the mortar in the joints, how much of it shows */
uniform sampler2D uAlb2,uNrm2; uniform vec4 uPatch; uniform vec3 uTint2; /* second coat (mud plaster): threshold, tile, thickness in m, gain towards the top */
uniform vec3 uTint, uStain; uniform float uTransl; uniform vec3 uTranslCol;
${SHADOW_GLSL}${GI_GLSL}
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h23(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float gSh=1.; /* shadow of the small steps between stones */
vec3 nz(vec2 p){ return texture2D(uNoise,p).rgb; }
vec3 nx(vec2 p){ vec3 a=texture2D(uNoise,mat2(.809,.588,-.588,.809)*p*.371+.17).rgb, b=texture2D(uNoise,mat2(.454,.891,-.891,.454)*p*.237+.61).rgb; return clamp((a+b-1.)*1.25+.5,0.,1.); }
struct Surf{ vec3 alb; vec3 n; float rgh; float ao; };
`;

// stone / plaster surface projected in world space
const SURF_WORLD = /* glsl */`
vec3 gBh=vec3(.5);
void planeS(vec2 p, vec3 T, vec3 B, vec3 Ng, float w, float isFloor, inout vec3 A, inout vec3 Nn, inout float R, inout float O){
  vec2 dx=dFdx(p), dy=dFdy(p); float fp=max(length(dx),length(dy)); vec2 uv=p; float joint=0.; vec2 jn=vec2(0.); vec3 bh=vec3(.5); vec2 tilt=vec2(0.), mir=vec2(1.);
  #ifdef BLOCKS
    vec2 bl=uBlock.xy; vec3 wob=nz(p*.9)-.5; vec2 q=p+wob.xy*(bl.x>50.?.0005:.012); if(bl.x>50.) q.y+=h11(floor(vInst*97.)+3.)*bl.y; /* drum heights are staggered from column to column */ float row=floor(q.y/bl.y); float rh=h11(row*1.7+floor(vInst*97.)+isFloor*13.);
    float bx=bl.x*(.82+.36*rh); float ox=(mod(row,2.)*.5+rh*.22)*bx; float col=floor((q.x+ox)/bx); vec2 f=vec2(q.x+ox-col*bx,q.y-row*bl.y);
    bh=h23(vec2(col+floor(vInst*61.)*7.,row*1.31)+isFloor*31.); vec2 e=min(f,vec2(bx,bl.y)-f); float d=min(e.x,e.y);
    vec3 nc=nz(p*3.1); float chip=smoothstep(.74,.92,nc.r)*.0055+smoothstep(.45,.8,nc.b)*.0018; float jw=uBlock.z*(.80+.45*nc.g)+chip*min(1.,uBlock.z*uBlock.z*62000.)*(bl.x>50.?.10:1.);
    vec2 f2=vec2(length(vec2(dx.x,dy.x)),length(vec2(dx.y,dy.y))); vec2 v2=clamp(jw/max(f2*.6,vec2(1e-4)),0.,1.); vec2 j2=(1.-smoothstep(vec2(jw)-f2*.6,vec2(jw)+f2*.6+.0015,e))*min(vec2(1.),v2*1.15); joint=max(j2.x,j2.y)*(.72+.28*nc.g); float vis=e.x<e.y?v2.x:v2.y;
    float edge=1.-smoothstep(jw,jw+.014,d); vec2 sgn=e.x<e.y?vec2(f.x<bx*.5?-1.:1.,0.):vec2(0.,f.y<bl.y*.5?-1.:1.); jn=sgn*edge*.42*vis;
    tilt=(bh.xy-.5)*mix(.026,.024,isFloor);
    /* each stone projects by a few millimetres more or less, so raking sun throws thin shadows onto its neighbour */
    if(bl.x<50.){ float sN=dot(uSunDirW,Ng); if(sN>.03){ vec2 sP=vec2(dot(uSunDirW,T),dot(uSunDirW,B)); float hh=mix(.011,.007,isFloor), sx=sP.x>0.?1.:-1., sy=sP.y>0.?1.:-1., ex=sP.x>0.?bx-f.x:f.x, ey=sP.y>0.?bl.y-f.y:f.y; vec3 nX=h23(vec2(col+sx+floor(vInst*61.)*7.,row*1.31)+isFloor*31.);
      float r2=row+sy, rh2=h11(r2*1.7+floor(vInst*97.)+isFloor*13.), bx2=bl.x*(.82+.36*rh2), ox2=(mod(r2,2.)*.5+rh2*.22)*bx2, c2=floor((q.x+ox2)/bx2); vec3 nY=h23(vec2(c2+floor(vInst*61.)*7.,r2*1.31)+isFloor*31.);
      vec2 sw=min(max(vec2(nX.y,nY.y)-bh.y,0.)*hh*abs(sP)/sN*(.9+.2*nc.r),vec2(.07)); float fw=max(fp,.0008); vec2 s2_=(1.-smoothstep(sw-fw*.5,sw+fw*.5,vec2(ex,ey)))*min(vec2(1.),sw/fw); gSh*=1.-w*.92*max(s2_.x,s2_.y); } } uv=p+bh.xy*17.3; if(bh.z>.5){ uv.x=-uv.x; dx.x=-dx.x; dy.x=-dy.x; mir.x=-1.; } if(bh.x>.5){ uv.y=-uv.y; dx.y=-dx.y; dy.y=-dy.y; mir.y=-1.; }
    /* tooling marks: direction and depth differ per stone */ if(bl.x<50.&&bl.y>.2&&isFloor<.5){ float ta=(bh.x-.5)*2.4, tk=smoothstep(.0075,.0015,fp)*(.25+.75*bh.z); vec2 tq=vec2(p.x*cos(ta)+p.y*sin(ta),p.y*cos(ta)-p.x*sin(ta)); float t1=nz(vec2(tq.x*9.,tq.y*1.3)+bh.xy*7.).r-.5, t2=nz(vec2(tq.x*8.6+.13,tq.y*1.3)+bh.xy*7.).b-.5; tilt+=vec2(cos(ta),sin(ta))*(t1+t2)*.30*tk; }
  #else
    uv=p+vInst*13.7;
  #endif
  vec2 s=uv*uMat.x, sx=dx*uMat.x, sy=dy*uMat.x;
  vec3 a=textureGrad(uAlb,s,sx,sy).rgb; vec3 n=textureGrad(uNrm,s,sx,sy).rgb;
  // a second frequency breaks up tile repetition
  vec2 s2=mat2(.8,-.6,.6,.8)*s*.37+.31; vec3 a2=textureGrad(uAlb,s2,sx*.37,sy*.37).rgb; vec3 m=nz(p*.11+vInst); float k=smoothstep(.35,.65,m.g);
  a=mix(a,a2,k*.65);
  /* remove the large blotches that would repeat with every tile and keep only the fine grain; the position-based weathering below supplies the large stains */
  { vec3 lf=mix(textureLod(uAlb,s,5.5).rgb,textureLod(uAlb,s2,5.5).rgb,k*.65), av=textureLod(uAlb,s,10.).rgb; a*=mix(vec3(1.),av/max(lf,vec3(.02)),.80); } vec2 nn=(n.xy*2.-1.)*uMat.y*mir;
  a*=1.+(bh.z-.5)*uBlock.w*1.15+(bh.x-.5)*uBlock.w*vec3(.20,0.,-.26);
  { vec3 dj=a*vec3(.40,.35,.29); float mj=smoothstep(.30,.62,nz(p*.83+.37).r*.6+nz(p*5.1).g*.4); a=mix(a,mix(dj,uJoint.rgb*(.72+.5*nz(p*2.7).b),uJoint.a*mj),joint*.92); }
  if(w>.5) gBh=bh; A+=w*a; R+=w*(n.z+(bh.y-.5)*.10+joint*.3); O+=w*(1.-joint*.58);
  Nn+=w*(T*(nn.x+jn.x+tilt.x)+B*(nn.y+jn.y+tilt.y)); }
Surf surfaceWorld(vec3 P, vec3 Ng){
  Surf s; vec3 A=vec3(0.),Nn=vec3(0.); float R=0.,O=0.; float soot=0.; if(abs(Ng.y)<.5) for(int i=0;i<${LAMPS};i++){ vec3 d=P-uLampPos[i].xyz; if(uLampPos[i].w>0.&&d.y>-.3&&d.y<2.6&&dot(d.xz,d.xz)<.5) soot=max(soot,smoothstep(.10+.16*(d.y+.3),.02,length(d.xz)-.24)*smoothstep(2.6,.2,d.y)*smoothstep(-.3,.15,d.y)); } vec3 w=pow(abs(Ng),vec3(7.)); w/=w.x+w.y+w.z; w=max(vec3(0.),w-.06); w/=w.x+w.y+w.z;
  #ifdef UVP
  { vec3 dp1=dFdx(P), dp2=dFdy(P); vec2 d1=dFdx(vUvM), d2=dFdy(vUvM); vec3 p2=cross(dp2,Ng), p1=cross(Ng,dp1); vec3 T=normalize(p2*d1.x+p1*d2.x+vec3(1e-9)), B=normalize(p2*d1.y+p1*d2.y+vec3(0.,1e-9,0.)); 
    #ifdef JAMB
    if(abs(Ng.y)<.10){ vec3 Tj=normalize(vec3(abs(Ng.z),0.,abs(Ng.x))+1e-6); planeS(vec2(P.x+P.z,P.y),Tj,vec3(0.,1.,0.),Ng,1.,0.,A,Nn,R,O); } else
    #endif
    planeS(vUvM,T,B,Ng,1.,0.,A,Nn,R,O); }
  #else
  float cx=P.x+P.z; if(w.x>0.) planeS(vec2(cx,P.y),vec3(0,0,1),vec3(0,1,0),Ng,w.x,0.,A,Nn,R,O);
  if(w.y>0.) planeS(P.xz,vec3(1,0,0),vec3(0,0,1),Ng,w.y,1.,A,Nn,R,O);
  if(w.z>0.) planeS(vec2(cx,P.y),vec3(1,0,0),vec3(0,1,0),Ng,w.z,0.,A,Nn,R,O);
  #endif
  // --- weathering ---
  #ifdef TIERS
  float LY=P.y-5.*floor((P.y+.001)/5.), LE=5.; /* each storey weathers on its own: wet under the garden above, worn at the floor */
  #else
  float LY=P.y, LE=uLevel.y;
  #endif
  float up=clamp(Ng.y,0.,1.), side=1.-smoothstep(.35,.75,abs(Ng.y)); vec2 hp=abs(Ng.x)>abs(Ng.z)?P.zy:P.xy; vec2 pp=mix(hp,P.xz,step(.7,abs(Ng.y)));
  float coat=0.; vec2 pb=pp;
  #ifdef PATCH
  { // what is left of the mud plaster over the brickwork: a ragged coat with a real edge that throws a thin shadow
    float fl_=step(.7,abs(Ng.y)); vec3 Tp=fl_<.5&&abs(Ng.x)>abs(Ng.z)?vec3(0.,0.,1.):vec3(1.,0.,0.), Bp=fl_>.5?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 q=mix(vec2(P.x+P.z,P.y),P.xz,fl_); float lift=(smoothstep(.1,2.2,LY)-.55)*uPatch.w;
    #ifdef TIERS
    if(abs(Ng.x)>.6&&mod(P.x+31.,10.)<4.2){ float az=abs(mod(P.z+2.6,5.2)-2.6), ay=LY-1.7, ra=(ay>0.?length(vec2(az,ay)):az)-1.25; float mg=mix(.10,.72,smoothstep(-.7,.05,ay)); lift-=.5*(1.-smoothstep(mg,mg+.12,ra+.40*(nx(q*1.7).g-.5)+.22*(nz(q*.61).b-.5))); } /* the mason's ring of bricks round each arch is left bare */
    #endif
    #define PH(v) (nz((v)*.053+.21).r*.48+nz((v)*vec2(.19,.23)+.5).g*.42+nz((v)*.83).b*.085+nz((v)*3.1).g*.015)
    float h=PH(q)+lift; const float e=.010; vec2 g=vec2(PH(q+vec2(e,0.))+lift-h,PH(q+vec2(0.,e))+lift-h)/e; float wd=.010, k=smoothstep(uPatch.x,uPatch.x+wd,h), dk=k*(1.-k)*4.; vec2 s=q/uPatch.y, sx=dFdx(q)/uPatch.y, sy=dFdy(q)/uPatch.y;
    vec3 pa=mix(textureGrad(uAlb2,s,sx,sy).rgb,textureGrad(uAlb2,s.yx*1.31+.3,sx.yx*1.31,sy.yx*1.31).rgb,.45)*uTint2, pn=textureGrad(uNrm2,s,sx,sy).rgb; vec2 pm=(pn.xy*2.-1.)*.75; pa*=1.+.34*dk*(.4+1.2*nz(q*9.).g); coat=k; /* the broken edge shows fresher, paler mud */
    float sN=dot(uSunDirW,Ng); if(sN<=.04) gSh=mix(gSh,1.,k); else { vec2 o=vec2(dot(uSunDirW,Tp),dot(uSunDirW,Bp))/sN*uPatch.z; float l=length(o); o*=min(1.,.10/max(l,1e-4)); float h2=PH(q+o)+lift; gSh=mix(gSh,1.,k); gSh*=1.-.72*smoothstep(uPatch.x,uPatch.x+wd,h2)*(1.-k); }
    A=mix(mix(A,pa*.82,.40*smoothstep(uPatch.x-.040,uPatch.x-.005,h)),pa,k); /* smears of mud left on the brick next to the edge */ vec3 Np=Tp*pm.x+Bp*pm.y; Nn=mix(Nn,Np,k)-(Tp*g.x+Bp*g.y)*dk*uPatch.z*26.; R=mix(R,.93,k); O=mix(O*(1.-.30*smoothstep(uPatch.x-.014,uPatch.x,h)),1.,k); }
  #endif
  #ifdef BLOCKS
  pb+=gBh.xy*vec2(9.7,6.1)*(1.-step(.5,coat)); /* stains do not run on past a single stone, but they do run across plaster */
  #endif
  vec3 m1=nz(pp*.043+.13), m2=nz(pb*.21+.57), m3=nz(pb*1.3+.21), mg=nz(pp*.21+.57);
  A*=mix(vec3(1.),mix(vec3(.80,.77,.72),vec3(1.12,1.09,1.04),smoothstep(.25,.75,m1.r*.35+m2.g*.65)),uMat.w);
  A=mix(A,A*uStain,smoothstep(.58,.88,m2.r*.70+m1.b*.40)*.45*uMat.w);
  if(uAge.x>0.&&side>0.){ // rain streaks running down from the eaves
    float st=nz(vec2(hp.x*.83,hp.y*.035)).r*.6+nz(vec2(hp.x*2.7,hp.y*.05+.3)).g*.4; st=mix(st,st*.62+nz(vec2(hp.x*9.3,hp.y*.09+.7)).b*.38,.8); float fall=smoothstep(0.,1.,1.-(LE-LY)/(min(5.5,LE)*(.4+m1.g))); fall*=step(LY,LE+.5);
    float pt=smoothstep(.40,.66,nz(vec2(hp.x*.12+.7,hp.y*.03)).b*.7+mg.r*.3); float k=smoothstep(.48,.74,st)*(.12+.88*fall)*pt*uAge.x*side; A*=mix(vec3(1.),vec3(.50,.455,.40),k*.8); R+=k*.05; }
  if(uAge.y>0.){ float g=(1.-smoothstep(.0,.55+.5*m2.b,LY-uLevel.x))*side; g=clamp(g*(.7+.8*smoothstep(.3,.7,mg.g)),0.,1.); g*=.55+.6*m3.g; A*=mix(vec3(1.),vec3(.60,.52,.42),clamp(g*uAge.y,0.,1.)); }
  #ifdef SEEP
  if(side>0.){ // water from the garden beds above: dark wet runs with algae, and salt where they dry out
    float fl=floor((P.y+.001)/5.)*.37, c=nz(vec2(hp.x*.041+.3,P.y*.0045+fl)).g*.62+nz(vec2(hp.x*.27,P.y*.016+fl)).r*.38, fine=nz(vec2(hp.x*2.1,P.y*.13+fl)).g, ln=(LE-LY)/LE; float run=smoothstep(.55,.70,c+(fine-.5)*.10); float k=run*smoothstep(1.25,.05,ln+(.7*fine-.35))*side*SEEP;
    A*=mix(vec3(1.),vec3(.40,.375,.32),k*.85); A=mix(A,vec3(.060,.070,.030)*(.6+.8*m3.g),k*smoothstep(.42,.72,fine*.55+m2.g*.45)*.55); R=mix(R,.36,k*.55*smoothstep(.40,.65,m3.r)); Nn*=1.-.25*k;
    { float wf=abs(abs(P.z)-28.6); float wk=smoothstep(1.5+.7*m2.g,.15,wf+.9*(fine-.5))*smoothstep(4.6,.2,LY+1.6*m2.r)*side; A*=mix(vec3(1.),vec3(.44,.41,.36),wk*.85); R=mix(R,.40,wk*.6); A=mix(A,vec3(.055,.068,.026),wk*smoothstep(.48,.75,m3.g*.6+fine*.4)*.6); }
    float salt=smoothstep(.47,.55,c)*(1.-run)*smoothstep(.45,.70,m3.b*.5+fine*.5)*smoothstep(1.1,.4,ln); A=mix(A,vec3(.60,.56,.48),salt*.30*side*SEEP); }
  #endif
  if(uAge.z>0.){ float du=smoothstep(.55,.95,up)*smoothstep(.34,.66,m2.b*.6+m3.r*.4+m1.g*.25-.05)*uAge.z; A=mix(A,vec3(.50,.405,.285),du*.62); R=mix(R,.95,du*.8); Nn*=1.-du*.55; }
  if(uAge.w>0.){ // fine cracks: angular segments along Voronoi edges; only some edges split, and they thin out towards the ends
    float cm=smoothstep(.50,.64,m1.r); if(cm>0.){ vec2 cp=pb*vec2(.74,.52)+(m3.xy-.5)*.10+(nz(pb*.8+.7).xy-.5)*.42+(nz(pb*4.7).xy-.5)*.035, ci=floor(cp), cf=cp-ci; float d1=9.,d2=9.; vec2 r1=vec2(0.),r2=vec2(1.),i1=vec2(0.),i2=vec2(0.);
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)), id=ci+g, r=g+h23(id+5.).xy-cf; float d=dot(r,r); if(d<d1){ d2=d1; r2=r1; i2=i1; d1=d; r1=r; i1=id; } else if(d<d2){ d2=d; r2=r; i2=id; } }
      float ed=dot(.5*(r1+r2),normalize(r2-r1))*1.6, er=h21(i1+i2+.37), fp=length(fwidth(pp))*.5; float tp=smoothstep(.36,.62,m3.g*.5+m2.g*.5); float lw=(.0009+.0032*er*er)*tp; float k=(1.-smoothstep(lw*.5,lw+fp,ed))*min(1.,2.*lw/max(fp,1e-4))*step(.50,er)*cm*uAge.w*(1.-coat); A*=1.-k*.75; O*=1.-k*.4; } }
  if(uLevel.z>0.){ // grime and polish at hand height (0.8-1.7 m)
    float h=LY-uLevel.x; float k=smoothstep(.55,1.05,h)*(1.-smoothstep(1.45,1.95,h))*(.35+.9*m2.g)*uLevel.z*side; A*=mix(vec3(1.),vec3(.74,.65,.54),k*.75); R-=k*.26; Nn*=1.-k*.4; }
  if(uLevel.w>0.){ float k=smoothstep(.38,.62,m1.g*.7+m2.r*.3)*uLevel.w*smoothstep(.8,.95,up); R-=k*.20; A*=1.-k*.07; }
  A*=1.-.80*soot*(.75+.4*m3.g); s.alb=max(A*uTint,vec3(.004)); s.rgh=clamp(R+uMat.z,.08,1.); s.ao=O; s.n=normalize(Ng+Nn); return s; }
`;

// surfaces with their own UVs in metres: timber, cloth, papyrus, bronze and so on
const SURF_UV = /* glsl */`
Surf surfaceUV(vec3 P, vec3 Ng, vec3 Nv){
  Surf s; vec2 uv=vUvM*uMat.x+vec2(vInst*7.31,vInst*3.77); vec3 a=texture2D(uAlb,uv).rgb, n=texture2D(uNrm,uv).rgb;
  vec3 dp1=dFdx(P), dp2=dFdy(P); vec2 d1=dFdx(vUvM), d2=dFdy(vUvM); vec3 p2=cross(dp2,Ng), p1=cross(Ng,dp1); vec3 T=p2*d1.x+p1*d2.x, B=p2*d1.y+p1*d2.y; float inv=1./sqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  vec2 nn=(n.xy*2.-1.)*uMat.y; vec3 N=normalize(Ng+(T*nn.x+B*nn.y)*inv);
  vec2 pp=P.xz*.7+P.y*.61; vec3 m1=nz(pp*.17), m2=nz(pp*.9+.4);
  a*=mix(vec3(1.),mix(vec3(.74,.72,.69),vec3(1.14,1.12,1.08),smoothstep(.25,.75,m1.r*.5+m2.g*.5)),uMat.w); a*=1.+(vInst-.5)*uBlock.w;
  float du=smoothstep(.6,.95,Ng.y)*smoothstep(.35,.7,m2.b*.6+m1.g*.4)*uAge.z; a=mix(a,vec3(.50,.42,.31),du*.5);
  float h=P.y-uLevel.x; float k=smoothstep(.6,1.,h)*(1.-smoothstep(1.4,1.9,h))*(.3+.9*m1.g)*uLevel.z; a*=1.-k*.25;
  s.alb=max(a*uTint,vec3(.003)); s.rgh=clamp(n.z+uMat.z+du*.3-k*.18,.06,1.); s.ao=1.; s.n=N; return s; }
`;

const SURF_CALL = /* glsl */`
#include <normal_fragment_maps>
vec3 Ngeo=normalize(vWN)*(gl_FrontFacing?1.:-1.); float gAo=1.; float gSpecK=1.;
#ifdef SURF_W
{ Surf sf=surfaceWorld(vWP,Ngeo); diffuseColor.rgb=sf.alb; roughnessFactor=sf.rgh; gAo=sf.ao; normal=normalize((viewMatrix*vec4(sf.n,0.)).xyz);
  #ifdef USE_COLOR
  diffuseColor.rgb*=vColor.rgb;
  #endif
}
#endif
#ifdef SURF_U
{ Surf sf=surfaceUV(vWP,Ngeo,normal); diffuseColor.rgb=sf.alb; roughnessFactor=sf.rgh; gAo=sf.ao; normal=normalize((viewMatrix*vec4(sf.n,0.)).xyz);
  #ifdef USE_COLOR
  diffuseColor.rgb*=vColor.rgb;
  #endif
}
#endif
SURF_EXTRA
`;

export const LIGHT_EXTRA = /* glsl */`
#include <lights_fragment_maps>
vec3 Nw=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 Vw=normalize(cameraPosition-vWP); vec3 Rw=reflect(-Vw,Nw);
GiS gs=giSample(vWP+GIOFF,Ngeo);
{ vec3 gd=giDiffuse(gs,Nw)*3.14159265; irradiance=mix(irradiance,gd,gs.w);
  // specular: PMREM only where the direction sees sky, probe radiance everywhere else
  vec3 pr=giRadiance(gs,Rw); float sv=giSkyVis(gs,Rw); sv=smoothstep(.12,.75,sv); radiance=mix(radiance,mix(pr,radiance,sv),gs.w); }
#ifdef TRANSL
{ float bk=saturate(dot(-Nw,uSunDirW)*.85+.15), fw=pow(saturate(dot(-Vw,uSunDirW)),5.); reflectedLight.directDiffuse+=uTranslCol*diffuseColor.rgb*gSunE*bk*(1.+1.6*fw)*uTransl/3.14159265; irradiance+=giDiffuse(gs,-Nw)*3.14159265*uTransl*.6*uTranslCol; }
#endif
/* at the feet: indirect light blocked by people standing nearby */ if(Ngeo.y>.6) for(int i=0;i<8;i++){ vec3 q=vWP-uPpl[i]; if(q.y<-.2||q.y>.012) continue; /* the ground, not the feet themselves */ float d2=dot(q.xz,q.xz); if(d2<1.) gAo*=1.-.48*exp(-d2/.16)-.34*exp(-d2/.030); }
for(int i=0;i<${LAMPS};i++){ if(uLampPos[i].w<=0.) continue; vec3 ld=uLampPos[i].xyz-vWP; float r2=dot(ld,ld); if(r2>340.) continue; vec3 l=ld/sqrt(r2);
  IncidentLight il; il.direction=normalize((viewMatrix*vec4(l,0.)).xyz); il.color=uLampCol*uLampPos[i].w*smoothstep(340.,120.,r2)/(r2+.03); il.visible=true; RE_Direct(il,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); }
`;

const OUT = /* glsl */`
{ vec3 sheenA=vec3(0.);
#ifdef USE_SHEEN
  sheenA=sheenSpecularDirect+sheenSpecularIndirect*.6;
#endif
#ifdef USE_CLEARCOAT
  sheenA+=(clearcoatSpecularDirect+clearcoatSpecularIndirect)*material.clearcoat*.9;
#endif
float refl=dot(material.specularColorBlended,vec3(.333))*material.dfg.x+material.dfg.y; refl=min(1.,refl*gSpecK);
gl_FragColor=vec4(reflectedLight.directDiffuse+reflectedLight.directSpecular+totalEmissiveRadiance+sheenA,1.);
gInd=vec4(reflectedLight.indirectDiffuse*mix(1.,gAo,.7),refl); gNrm=vec4(normal,material.roughness); 
gSpc=vec4(reflectedLight.indirectSpecular*gAo*gSpecK,dot(diffuseColor.rgb,vec3(.333))); }
`;

let sunPatched = null;
function lightsBegin() {
  if (sunPatched) return sunPatched;
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const a = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!c.includes(a)) throw new Error('Unexpected three.js shader chunk layout');
  c = c.replace(a, `${a}\n\t\t{
		#ifdef TRANSL
		float sh_=sunShadow(vWP,dot(Ngeo,uSunDirW)<0.?-Ngeo:Ngeo,uSunDirW,gl_FragCoord.xy); /* thin leaves and cloth also take the light that falls on their far side */
		#else
		float sh_=dot(Ngeo,uSunDirW)>-.35?sunShadow(vWP,Ngeo,uSunDirW,gl_FragCoord.xy):0.;
		#endif
		sh_*=gSh; gSunE=directLight.color*sh_; directLight.color=gSunE*smoothstep(-.02,.06,dot(Ngeo,uSunDirW)+WRAP); }`);
  return sunPatched = 'vec3 gSunE=vec3(0.);\n' + c;
}

const DEF = { mode: 'world', tile: 2, nrm: 1, rough: 0, contrast: 1, block: null, age: [0, 0, 0, 0], level: [0, 100, 0, 0], tint: [1, 1, 1], stain: [.86, .72, .55], joint: [.42, .34, .24, .75], patch: null, tint2: [1, 1, 1] };

export function surface(tex, o = {}) {
  const p = { ...DEF, ...o };
  const Cls = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new Cls({ color: 0xffffff, roughness: .8, metalness: p.metal || 0, side: p.side || THREE.FrontSide, vertexColors: !!p.vcol, envMapIntensity: 1, ...(o.physical || {}) });
  const v4 = (a) => new THREE.Vector4(...a);
  const local = {
    uAlb: { value: tex?.albedo || null }, uNrm: { value: tex?.normal || null },
    uMat: { value: v4([1 / p.tile, p.nrm, p.rough, p.contrast]) }, uBlock: { value: v4(p.block || [1, 1, 0, p.vary || 0]) }, uAge: { value: v4(p.age) }, uLevel: { value: v4(p.level) },
    uTint: { value: new THREE.Vector3(...p.tint) }, uStain: { value: new THREE.Vector3(...p.stain) }, uJoint: { value: v4(p.joint) }, uPatch: { value: v4(p.patch || [1, 1, 0, 0]) }, uAlb2: { value: p.coat?.albedo || null }, uNrm2: { value: p.coat?.normal || null }, uTint2: { value: new THREE.Vector3(...p.tint2) }, uTransl: { value: p.transl || 0 }, uTranslCol: { value: new THREE.Vector3(...(p.translCol || [1, 1, .5])) }, ...(o.uniforms || {}),
  };
  m.defines = { ...(m.defines || {}), WRAP: (p.wrap || 0).toFixed(3) };
  m.defines.GIOFF = `vec3(${(p.giOff || [0, 0, 0]).map((v) => v.toFixed(3)).join(',')})`;
  if (p.mode === 'world') m.defines.SURF_W = ''; if (p.mode === 'uv') m.defines.SURF_U = '';
  if (p.block) m.defines.BLOCKS = ''; if (p.patch) m.defines.PATCH = ''; if (p.tiers) m.defines.TIERS = ''; if (p.seep) m.defines.SEEP = p.seep.toFixed(2); if (p.uvp) m.defines.UVP = ''; if (p.jamb) m.defines.JAMB = ''; if (p.transl) m.defines.TRANSL = ''; if (p.wind) m.defines.WIND = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SHARED, local);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS + (o.vpars || ''))
      .replace('#include <project_vertex>', (o.vmain || '') + VMAIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + (p.mode === 'world' ? SURF_WORLD : p.mode === 'uv' ? SURF_UV : '') + (o.fpars || ''))
      .replace('#include <normal_fragment_maps>', SURF_CALL.replace('SURF_EXTRA', o.extra || ''))
      .replace('#include <lights_fragment_begin>', lightsBegin())
      .replace('#include <lights_fragment_maps>', LIGHT_EXTRA)
      .replace('#include <opaque_fragment>', OUT)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '').replace('#include <premultiplied_alpha_fragment>', '').replace('#include <dithering_fragment>', '');
  };
  const key = [!!p.patch, !!p.tiers, p.seep || 0, !!p.uvp, !!p.jamb, m.defines.GIOFF, p.mode, !!p.block, !!p.transl, !!p.wind, p.wrap || 0, o.key || '', o.vmain || '', o.extra || ''].join('|');
  m.customProgramCacheKey = () => key;
  m.userData.local = local; m.userData.wind = !!p.wind; m.userData.alpha = o.alpha || null;
  return m;
}

// depth material for shadows (shares wind sway and alpha cut-out)
const depthCache = new Map();
export function depthMaterial(src) {
  const wind = !!src.userData.wind, alpha = src.userData.alpha; const key = `${wind}|${alpha ? alpha.uuid : ''}`;
  if (depthCache.has(key)) return depthCache.get(key);
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, alphaMap: alpha || null, alphaTest: alpha ? .4 : 0 });
  if (wind) m.defines = { WIND: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: SHARED.uTime, uWind: SHARED.uWind });
    if (wind) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS.replace(/varying[^;]+;/g, ''))
      .replace('#include <project_vertex>', `vec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nwp_=modelMatrix*wp_; wp_.xyz+=windOff(wp_.xyz,aSway); vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;`);
  };
  m.customProgramCacheKey = () => 'depth' + wind; depthCache.set(key, m); return m;
}
