// Material palette: every surface shares the procedural Canvas PBR maps + the world-space weathering shader
import * as THREE from 'three';
import { surface } from '../core/materials.js';
import { DIM as D } from '../config.js';

export const ALB = { lime: [.60, .52, .40], limeD: [.48, .41, .31], marble: [.72, .69, .63], plaster: [.66, .59, .47], cedar: [.27, .175, .10], tile: [.40, .22, .13], granite: [.36, .26, .21], sand: [.45, .36, .25], bronze: [.2, .14, .07], floor: [.55, .50, .42], green: [.09, .12, .04] };

const FLOOR_EXTRA = /* glsl */`
{ // reading hall floor: grey-green bands and yellow lozenges between white marble slabs (opus sectile)
  if(Ngeo.y>.9){ vec2 p=vWP.xz-vec2(20.2,0.); float az=abs(p.y); vec3 k=vec3(1.); float bd=smoothstep(.0,.01,.16-abs(az-5.35)); bd=max(bd,smoothstep(.0,.01,.05-abs(az-4.95))); vec2 c=fract(p/2.4+vec2(0.,.5))-.5; float dm=abs(c.x)+abs(c.y); float inn=step(az,4.9);
    float px=length(fwidth(p))*.3+.0015; float d1=inn*smoothstep(-px,px,.235-dm), ring=inn*smoothstep(-px,px,.020-abs(dm-.262)), gr=inn*(1.-smoothstep(.0012,.0012+px,min(abs(dm-.238),abs(dm-.284))))*.6;
    /* the inlays are separately cut stones, so the joints and veins of the ground slabs do not cross them */
    { /* slabs split along the lines joining the lozenge points; colour and tilt vary a little per slab */
      vec2 q0=p/2.4+vec2(0.,.5), wb=(nz(p*1.7).rg-.5)*.0016; vec2 e1=min(abs(c+wb),.5-abs(c+wb))*2.4; vec2 qd=floor(q0*2.); vec2 bq=vec2(p.x/1.35+step(0.,p.y)*.37,az); float out_=step(4.9,az); if(out_>.5){ float rw=floor((az-5.55)/.92); float sx=p.x/1.35+mod(rw,2.)*.5+step(0.,p.y)*.31; qd=vec2(floor(sx)+40.,rw+sign(p.y)*9.); e1=vec2(min(fract(sx),1.-fract(sx))*1.35,min(fract((az-5.55)/.92),1.-fract((az-5.55)/.92))*.92)+wb*2.4; }
      float je=min(e1.x,e1.y), jf=length(fwidth(p))*.5; vec3 hs=h23(qd+19.); float jw=.0011+.0016*hs.z; float j=(1.-smoothstep(jw,jw+jf,je))*min(1.,2.6*jw/max(jf,1e-4)); float chip=(1.-smoothstep(.0,.006+.022*smoothstep(.62,.85,nz(p*2.3).g),je))*smoothstep(.62,.80,nz(p*2.3).g);
      diffuseColor.rgb*=(.90+.17*hs.x)*mix(vec3(1.),vec3(1.02,.985,.93),hs.y); diffuseColor.rgb*=1.-.26*chip; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.068,.05),j*.85); gAo=mix(gAo,.5,j); roughnessFactor+=.05*(hs.z-.5)+.4*j; normal=normalize(normal+(viewMatrix*vec4((hs.x-.5)*.013,0.,(hs.y-.5)*.013,0.)).xyz); }
    float on=max(max(bd,d1),ring); vec2 id=floor(p/2.4+vec2(0.,.5)); vec2 q=p*.45+h23(id+7.).xy*5.+ring*3.7; vec3 t=mix(texture2D(uAlb,q).rgb,texture2D(uAlb,q*.41+.3).rgb,.4); t=mix(t,vec3(dot(t,vec3(.333))),.35)*uTint; float hv=.82+.36*h23(id+3.).x; vec3 dk=mix(vec3(.37,.215,.185),vec3(.70,.585,.41),step(.5,h23(id+13.).y)); t=mix(t,vec3(.80),.45*d1); vec3 c3=mix(vec3(.30,.36,.30),dk*hv*(.86+.28*smoothstep(.2,.8,nz(p*.83+id*.37).b)),d1); c3=mix(c3,vec3(.24,.29,.25),ring); c3=mix(c3,vec3(.30,.36,.30),bd*(1.-d1)*(1.-ring));
    diffuseColor.rgb=mix(diffuseColor.rgb,t*c3*(.90+.2*nz(p*3.9).g),on); diffuseColor.rgb*=1.-.5*gr; normal=normalize(mix(normal,normalize((viewMatrix*vec4(Ngeo,0.)).xyz),on*.75)); roughnessFactor=mix(roughnessFactor,.34+.18*nz(p*.7).r,on); gAo=mix(gAo,1.,on);
    /* trodden paths are worn smooth, and dust stays in the corners by the walls */
    float wk=exp(-pow(p.y/2.1,2.))*smoothstep(.25,.6,nz(p*.31).r); roughnessFactor-=.07*wk; float dst=smoothstep(8.2,9.9,az)*(.4+.6*nz(p*.9).g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.40,.33,.24),dst*.45); roughnessFactor=mix(roughnessFactor,.9,dst*.7); } }`;
// steps: grime in the inner corner of the treads, a dark band at the foot of the risers, a worn path up the middle
const STEP_EXTRA = /* glsl */`{ bool hs=vWP.x>0.; vec2 st=hs?vec2(.34,.1667):vec2(STEP_T,STEP_R); float u=fract((vWP.x-(hs?12.14:STEP_X))/st.x+40.), v=fract((vWP.y-(hs?2.05:STEP_Y))/st.y+40.); vec3 a=nz(vWP.zx*vec2(.9,.4)+.3), b=nz(vWP.zy*vec2(3.7,5.)+floor((vWP.y-(hs?2.05:STEP_Y))/st.y+40.02)*vec2(.371,.137)); float wk=exp(-pow(vWP.z/3.4,2.))*(.6+.6*a.r);
  float up=step(.7,Ngeo.y); float g=up*smoothstep(.72,1.,u)*(.45+.8*a.g)+(1.-up)*((1.-smoothstep(.0,.05+.10*b.g,v))*(.35+.5*a.b)+.55*smoothstep(.60,.80,nz(vWP.zy*vec2(1.7,.35)+7.*floor((vWP.x-(hs?12.14:STEP_X))/st.x+.5)).g)*smoothstep(.2,1.,v+.4*b.r)); diffuseColor.rgb*=mix(vec3(1.),vec3(.44,.38,.31),clamp(g,0.,1.)*(1.-.35*wk)); diffuseColor.rgb*=1.+.10*wk*up; roughnessFactor-=.12*wk*up; float sp=smoothstep(.66,.78,nz(vWP.zx*2.3).g); diffuseColor.rgb*=1.-.22*sp*(1.-wk); }`
  .replaceAll('STEP_T', D.stepTread.toFixed(4)).replaceAll('STEP_R', D.stepRise.toFixed(4)).replaceAll('STEP_X', (D.porchX - 1.3).toFixed(4)).replaceAll('STEP_Y', D.podiumY.toFixed(4));
// edges of the fillets between flutes: chipped spots and wear at hand height
const FLUTE = { vpars: 'varying vec2 vOP;', fpars: 'varying vec2 vOP;', vmain: 'vOP=position.xz;', key: 'flute', extra: `{ float a=atan(vOP.y,vOP.x)*3.8197186, id=floor(a+.5), e=abs(a-id), hh=vWP.y; vec3 n1=nz(vec2(id*.373+vInst*11.,hh*.83)), n2=nz(vec2(id*.911+vInst*5.,hh*5.3)), n3=nz(vec2(a*1.7,hh*13.)); float low=1.-smoothstep(1.5,6.5,hh-1.2); float m=smoothstep(.575-.05*low,.625-.05*low,n1.g*.62+n2.r*.38)*(1.-smoothstep(.06,.15,e-.07*(n3.g-.3))); vec3 rd=normalize(vec3(Ngeo.x,0.,Ngeo.z)+vec3(n3.r-.5,(n3.b-.5)*1.4,n3.g-.5)*.9); normal=normalize(mix(normal,(viewMatrix*vec4(rd,0.)).xyz,m*.5)); float rim=m*(1.-m)*4.; diffuseColor.rgb*=mix(vec3(1.),vec3(1.03,1.0,.94)*(.86+.3*n3.r),m)*(1.-.13*rim); roughnessFactor+=.12*m; gAo*=1.-.15*rim; }` };
// desk boards: knots, ink marks, lamp-oil stains, knife cuts
const DESK = /* glsl */`if(Ngeo.y>.9){ /* ink stains, oil set like candle wax, knife cuts, places polished by resting arms */ vec2 w=vWP.xz; vec3 a=nz(w*1.7+.3), b=nz(w*6.1), c=nz(w*21.), s1=nz(vec2(w.x*3.+w.y*71.,w.y*2.3)), s2=nz(vec2(w.x*63.-w.y*17.,w.x*1.7+.4)); float ink=.45*smoothstep(.72,.83,b.r*.75+a.g*.25)+.7*smoothstep(.83,.86,c.g)*smoothstep(.5,.6,a.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.010,.009),clamp(ink,0.,1.)*.85); float oil=smoothstep(.55,.75,a.b); diffuseColor.rgb*=1.-.26*oil; roughnessFactor-=.03*oil; /* gloss varies along the grain */ roughnessFactor+=.10*(nz(vec2(w.x*1.1,w.y*34.)).g-.5); float sc=(1.-smoothstep(0.,.016,abs(s1.r-.5)))*smoothstep(.5,.6,b.b)+(1.-smoothstep(0.,.013,abs(s2.g-.52)))*smoothstep(.52,.62,a.r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.18,.115),clamp(sc,0.,1.)*.34); roughnessFactor+=.05*sc+.03*smoothstep(.5,.7,c.b); }
{ vec2 q=vUvM; vec3 lo=textureLod(uAlb,q*uMat.x,4.5).rgb*uTint; diffuseColor.rgb=mix(diffuseColor.rgb,lo*.80,.40); vec2 kc=vec2(q.x/.58,q.y/.20+.5), c=floor(kc); vec3 h=h23(c+3.); vec2 d=(fract(kc)-.5-(h.xy-.5)*.55)*vec2(.58,.20); float r=length(d*vec2(.5,1.))+.002*(nz(q*4.).g-.5); if(h.z>.50){ diffuseColor.rgb*=1.-.68*smoothstep(.013,.004,r); diffuseColor.rgb*=1.-.26*smoothstep(.045,.010,r)*(.5+.5*sin(r*820.)); }
  if(Ngeo.y>.8){ vec2 p=vWP.xz; vec2 g=floor(p/.34); vec3 k=h23(g+11.); vec2 e=(fract(p/.34)-.5-(k.xy-.5)*.5)*.34; vec3 m=nz(p*3.1), n2=nz(p*11.); float rg=abs(length(e)-.031-.004*(m.r-.5)); diffuseColor.rgb*=1.-.34*smoothstep(.0045,.0008,rg)*step(.60,k.z)*smoothstep(.30,.55,m.g); vec2 g2=floor(p/.052); vec3 k2=h23(g2+29.); float dr=length((fract(p/.052)-.5-(k2.xy-.5)*.6)*.052); float ink=(1.-smoothstep(.0011+.0042*k2.z*k2.z*step(.93,k2.y),.0018+.0050*k2.z*k2.z*step(.93,k2.y),dr))*step(.80,k2.y); diffuseColor.rgb*=1.-.80*ink; float oil=smoothstep(.62,.80,nz(p*1.35+.2).r); diffuseColor.rgb*=1.-.22*oil; roughnessFactor-=.10*oil; roughnessFactor+=.16*(n2.g-.4)+.10*smoothstep(.5,.8,m.b); float sc=smoothstep(.012,.0,abs(nz(vec2(p.x*.9+p.y*.5,p.y*.13)).g-.5))*smoothstep(.55,.75,m.r); diffuseColor.rgb*=1.+.18*sc; } }`;
// window panes: thinly sawn mica or alabaster; the brightness of the sky and sun outside comes through differently in each pane
const PANE = /* glsl */`{ vec2 q=vWP.xy; vec3 a=nz(q*.23+vWP.z), b=nz(q*vec2(.71,.47)+vWP.z*3.); float lw=1.-smoothstep(7.6,8.,vWP.y); vec3 w1=nz(q*vec2(1.3,.8)+vWP.z*5.), w2=nz(q*vec2(3.1,1.4)+w1.xy*.5); float ve=1.-smoothstep(.0,.075,abs(w2.g-.5+.25*(w1.b-.5))); float T=mix(.60*(.80+.36*smoothstep(.2,.8,a.g))*(.90+.18*b.r),.36*(.74+.50*smoothstep(.2,.8,w1.r*.6+b.g*.4))*(1.-.26*ve),lw); vec3 No=-normal; vec3 E=getIBLIrradiance(No)+directionalLights[0].color*max(dot(No,directionalLights[0].direction),0.)*.8; totalEmissiveRadiance=E/3.14159*T*mix(vec3(1.,.86,.62),mix(vec3(1.,.66,.34),vec3(1.,.84,.60),w1.g),lw); diffuseColor.rgb=vec3(.42,.36,.27)*(.7+.5*a.r); roughnessFactor=.32+.2*b.g; }`;

export function buildPalette(T) {
  const W = (t, o) => surface(T[t], o), U = (t, o) => surface(T[t], { mode: 'uv', ...o });
  const M = {
    // outer walls: ashlar 1.32 x 0.50 m
    wall: W('limestone', { tile: 1.7, nrm: 1.1, block: [1.32, .50, .0035, .20], age: [.8, .8, .5, .7], level: [1.2, 10.0, .35, 0] }),
    wallDry: W('limestone', { tile: 1.7, nrm: 1.1, block: [1.32, .50, .0035, .20], age: [.05, .7, .5, .5], level: [1.2, 40, .5, 0] }),
    hallDry: W('limestone', { tile: 1.7, nrm: 1.1, block: [1.4, .52, .0035, .18], age: [.05, .7, .5, .5], level: [2.05, 40, .5, 0] }),
    stepB: W('marble', { tile: 1.6, nrm: 1.2, age: [0, .0, .75, .35], level: [0, 100, 0, .9], tint: [.90, .865, .79], rough: .22, contrast: .5, extra: STEP_EXTRA, key: 'stepb' }),
    plinth: W('limestone', { tile: 1.6, nrm: 1.2, block: [1.65, .9, .004, .16], age: [.5, 1, .8, .8], level: [0, 2.4, .2, 0], tint: [.94, .92, .90] }),
    wallHall: W('limestone', { tile: 1.7, nrm: 1.1, block: [1.4, .52, .0035, .18], age: [.8, .8, .5, .6], level: [2.05, 11.6, .3, 0] }),
    trim: W('limestone', { tile: 1.5, nrm: .8, age: [.7, 0, .9, .4], level: [0, 12.6, 0, 0], tint: [1.03, 1.02, 1.0], contrast: .45 }),
    tymp: W('marble', { tile: 1.6, nrm: .9, block: [1.52, .66, .003, .12], age: [.45, 0, .2, .25], level: [0, 14.2, 0, 0], tint: [.97, .94, .88], rough: .12, contrast: .15 }),
    trimIn: W('marble', { tile: 1.6, nrm: .8, age: [0, 0, .35, .2], tint: [.97, .94, .88], rough: .12, contrast: .30 }),
    colL: W('limestone', { tile: 1.4, nrm: .8, block: [60, 1.52, .0042, .16], age: [.40, .8, .5, .25], level: [1.2, 8.0, .9, 0], tint: [1.05, 1.03, 1.0], contrast: .8 }),
    colM: W('marble', { tile: 1.8, nrm: .8, block: [60, 1.62, .0040, .13], age: [.55, .75, .5, .15], level: [1.2, 11, .9, 0], tint: [.965, .93, .865], rough: .16, contrast: .22 }),
    colMf: W('marble', { tile: 1.8, nrm: .8, block: [60, 1.62, .0040, .13], age: [.55, .75, .5, .15], level: [1.2, 11, .9, 0], tint: [.965, .93, .865], rough: .16, contrast: .22, ...FLUTE }),
    colI: W('marble', { tile: 1.6, nrm: .7, block: [60, 1.66, .0032, .10], contrast: .20, age: [0, .4, .3, .2], level: [2.05, 40, .8, 0], tint: [.96, .92, .84], rough: .10 }),
    colIf: W('marble', { tile: 1.6, nrm: .7, block: [60, 1.66, .0032, .10], contrast: .20, age: [0, .4, .3, .2], level: [2.05, 40, .8, 0], tint: [.96, .92, .84], rough: .10, ...FLUTE }),
    capital: W('marble', { tile: 1.1, nrm: .9, age: [.25, 0, .7, .1], level: [0, 12.2, 0, 0], tint: [.97, .935, .865], rough: .2, contrast: .4, side: THREE.DoubleSide }),
    step: W('marble', { tile: 1.8, nrm: 1, block: [1.75, 40, .003, .12], age: [0, 0, .8, .5], level: [0, 100, 0, .8], tint: [.94, .90, .82], rough: .2 }),
    pave: W('limestone', { tile: 1.9, nrm: 1.2, block: [1.25, .82, .007, .24], age: [0, 0, 1, .8], level: [0, 100, 0, .8], tint: [.90, .87, .82], rough: -.06 }),
    stoaFloor: W('limestone', { tile: 1.8, nrm: 1, block: [1.0, 1.0, .004, .20], age: [0, 0, .75, .6], level: [0, 100, 0, 1], tint: [.95, .92, .86], rough: -.14 }),
    hallFloor: W('marble', { tile: 2.2, nrm: .55, block: [60, 60, 0, .02], age: [0, 0, .32, .10], level: [0, 100, 0, .75], tint: [.92, .87, .79], rough: -.06, contrast: .45, extra: FLOOR_EXTRA, key: 'hallfloor' }),
    plaster: W('stucco', { tile: 2.1, nrm: .8, age: [.12, .35, .2, .16], level: [2.05, 7.4, .5, 0], tint: [1.0, .97, .90] }),
    plasterUp: W('stucco', { tile: 2.1, nrm: .8, age: [.35, .0, .2, .5], level: [7.6, 15.6, 0, 0], tint: [1.0, .965, .89] }),
    plasterOut: W('stucco', { tile: 2.3, nrm: 1, age: [.6, .9, .4, .8], level: [1.2, 8.2, .8, 0], tint: [.97, .92, .83] }),
    red: W('stucco', { tile: 1.6, nrm: .7, age: [.2, .5, .25, .7], level: [1.2, 40, .7, 0], tint: [.47, .16, .10] }),
    blue: W('stucco', { tile: 1.6, nrm: .7, age: [.2, 0, .2, .5], level: [0, 40, 0, 0], tint: [.20, .33, .42] }),
    ochre: W('stucco', { tile: 1.6, nrm: .7, age: [.2, 0, .2, .5], level: [0, 40, 0, 0], tint: [.80, .57, .27] }),
    niche: W('stucco', { tile: 1.6, nrm: .7, age: [.3, .5, .25, .5], level: [2, 40, .3, 0], tint: [.50, .27, .17], giOff: [-2.4, 0, 0], extra: '{ float dp=clamp((vWP.x-52.)/1.3,0.,1.), ez=2.6-abs(vWP.z), ey=min(vWP.y-3.15,10.6-vWP.y); gAo*=mix(1.,.50,dp)*mix(.45,1.,smoothstep(0.,.9,max(0.,ez)+step(abs(Ngeo.z),.5)*0.+step(.5,abs(Ngeo.z))*1.))*mix(.5,1.,smoothstep(0.,.8,ey)); diffuseColor.rgb*=.72+.28*smoothstep(0.,1.4,ey); }', key: 'niche' }),
    pane: surface(T.stucco, { mode: 'none', extra: PANE, key: 'pane', side: THREE.DoubleSide }),
    gallery: W('stucco', { tile: 2.1, nrm: .8, age: [.25, .0, .2, .5], level: [7.6, 15.6, 0, 0], tint: [.82, .755, .65] }),
    ceilG: U('cedar', { tile: 1.3, nrm: .8, tint: [1.02, .80, .56], vary: .3, rough: .04 }),
    dado: W('marble', { tile: 1.2, nrm: .5, block: [1.6, 3, .0016, .22], age: [0, .5, .3, .3], level: [2.05, 40, .8, 0], tint: [.80, .72, .60], rough: .0 }),
    granite: W('granite', { tile: .50, nrm: .35, age: [.3, .6, .6, .1], level: [0, 9, 1.0, 0], rough: -.13, contrast: .9 }),
    sand: W('sand', { tile: 2.4, nrm: 1.3, contrast: 1.1, tint: [1.0, 1.10, 1.28] }),
    tile: W('terracotta', { tile: .9, nrm: 1, contrast: 1.2, age: [0, 0, .5, 0], extra: '{ vec3 a=nz(vWP.xz*.23), c=nz(vWP.xz*1.9); float l=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l)*vec3(1.22,1.,.80),.42)*(.62+.5*vInst+.25*(c.g-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.145,.115),smoothstep(.50,.78,a.g*.6+c.r*.4)*.65); }', key: 'tile' }),
    bark: W('bark', { tile: .8, nrm: 1.4 }), barkv: W('barkv', { tile: .9, nrm: 1.7, tint: [.86, .84, .80], contrast: 1.2 }),
    cedar: U('cedar', { tile: 1.1, nrm: .9, tint: [.95, .90, .84], vary: .30, age: [0, 0, .55, 0], level: [2.05, 0, .4, 0], rough: -.06 }),
    cedarOld: U('cedar', { tile: 1.3, nrm: 1.1, tint: [.86, .84, .82], vary: .4, age: [0, 0, .4, 0], rough: .06 }),
    desk: U('cedar', { tile: .62, nrm: .26, tint: [1.0, .97, .93], vary: .2, age: [0, 0, .06, 0], rough: -.05, extra: DESK, key: 'desk' }),
    bronze: U('bronze', { tile: .8, nrm: .8, metal: .92, tint: [1, .97, .9], age: [0, 0, .3, 0] }),
    grille: U('bronze', { tile: .8, nrm: .8, metal: .92, tint: [1, .97, .9], age: [0, 0, .3, 0] }),
    door: U('bronze', { tile: 1.2, nrm: .9, metal: .85, tint: [.82, .80, .74], age: [0, 0, .3, 0], rough: .08 }),
  };
  return M;
}
