'use strict';
// Renderer: surfaces, light, sky, wet road, snowfall and the film look.
const T = THREE, LANE = 2.4;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const V = (...a) => ({ value: a.length ? a[0] : 0 });
const U = { bend: V(new T.Vector2()), sunD: V(new T.Vector3(-.3, .36, -1).normalize()), sunC: V(new T.Color()), haze: V(new T.Color()), snow: V(.5), t: V(0), tC: V(ASSETS.tC), tN: V(ASSETS.tN) };

// ---------- shared shader code: the street bend and the haze ----------
T.ShaderChunk.common += `
uniform vec2 uBend;
vec4 bendW(vec4 w){float d=max(0.,-w.z-6.);w.x+=uBend.x*d*d;return w;}
`;
T.ShaderChunk.project_vertex = `
vec4 wBent=vec4(transformed,1.);
#ifdef USE_INSTANCING
wBent=instanceMatrix*wBent;
#endif
wBent=bendW(modelMatrix*wBent);
vec4 mvPosition=viewMatrix*wBent;
gl_Position=projectionMatrix*mvPosition;`;
T.ShaderChunk.worldpos_vertex = 'vec4 worldPosition=wBent;';
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFW;\n#endif';
T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFW=wBent.xyz;\n#endif';
const HAZE = `
uniform vec3 uSunD,uSunC,uHaze;
vec3 hazeC(vec3 d){float s=max(dot(d,uSunD),0.);return uHaze+uSunC*(pow(s,7.)*.085+pow(s,48.)*.2);}
float hazeF(float L,vec3 d,float y,float dens){float o=dens*L;o=o*o+o*.22;float yy=max(0.,y+d.y*L*.5);return 1.-exp(-o*(.45+.85*exp(-yy*.075)));}`;
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor;uniform float fogDensity;varying vec3 vFW;${HAZE}
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{vec3 fd=vFW-cameraPosition;float fL=length(fd);fd/=fL;gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeC(fd),hazeF(fL,fd,cameraPosition.y,fogDensity)*FOGK);}
#endif`;
const hook = (m, fn, key, fogk = '1.') => {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uBend: U.bend, uSunD: U.sunD, uSunC: U.sunC, uHaze: U.haze, uSnow: U.snow, uT: U.t, tC: U.tC, tN: U.tN });
    s.fragmentShader = `#define FOGK ${fogk}\n` + s.fragmentShader; if (fn) fn(s);
  };
  m.customProgramCacheKey = () => key + fogk; return m;
};

// ---------- surfaces ----------
const LAY = { plain: 0, wood: 1, cedar: 2, stone: 3, tile: 4, concrete: 5, plaster: 6, metal: 7, bark: 8, snow: 9, straw: 10, leather: 11, cloth: 12, asphalt: 13, scales: 14, paint: 15 };
const TBN = `
vec3 bump(vec3 N,vec3 P,vec2 uv,vec2 m,float fd){vec3 a=dFdx(P),b=dFdy(P);vec2 s=dFdx(uv),t=dFdy(uv);vec3 bp=cross(b,N),ap=cross(N,a);
vec3 X=bp*s.x+ap*t.x,Y=bp*s.y+ap*t.y;float d=max(dot(X,X),dot(Y,Y));float k=d<=0.?0.:fd*inversesqrt(d);return normalize(X*m.x*k+Y*m.y*k+N*sqrt(max(.05,1.-dot(m,m))));}`;
const surf = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM;varying vec4 vM;varying vec2 vT;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM;vT=uv;vP=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;uniform sampler2DArray tC,tN;uniform float uSnow;varying vec4 vM;varying vec2 vT;varying vec3 vP;${TBN}`)
    .replace('#include <map_fragment>', `float ly=floor(vM.x+.5);vec2 tu=vec2(vT.x,-vT.y);vec3 tn=texture(tN,vec3(tu,ly)).xyz;
diffuseColor.rgb*=texture(tC,vec3(tu,ly)).rgb*(ly>15.5?1.:3.125);
float mott=texture(tC,vec3(vP.xy*.11+vP.z*vec2(.09,.05),0.)).g*3.125;
diffuseColor.rgb*=mix(1.,mott,.45);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tn.z*vM.z,.06,1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y;')
    .replace('#include <normal_fragment_maps>', `vec3 gN=normal;normal=bump(normal,-vViewPosition,vT,(tn.xy*2.-1.)*vec2(1.,1.),faceDirection);
{ // snow settles on whatever faces up, and wet grime climbs the foot of every wall
vec3 wn=(vec4(mix(gN,normal,.45),0.)*viewMatrix).xyz;float nz=texture(tC,vec3(vFW.x*.31,vP.z*.31+vP.x*.1,0.)).g*3.125-1.;
float sn=smoothstep(.62,.86,wn.y+nz*.5+(uSnow-.5)*.35)*vM.w;
float gr=vM.w*(1.-smoothstep(.0,1.3,vFW.y+nz*1.2));diffuseColor.rgb*=1.-.42*gr;roughnessFactor*=1.-.3*gr;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.8,.86)*(.9+.2*nz),sn);roughnessFactor=mix(roughnessFactor,.82,sn);metalnessFactor*=1.-sn;normal=normalize(mix(normal,gN,sn*.8));}`);
};
const depthM = hook(new T.MeshDepthMaterial({ side: T.DoubleSide }), null, 'depth');
const MLit = hook(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }), surf, 'surf');
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = T.SRGBColorSpace; return t; }
const haloTex = canvasTex(128, 128, (g, w) => {
  const im = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - 63.5, y - 63.5) / 64, v = 255 * Math.pow(Math.max(0, 1 - r), 1.7) / (1 + r * 3), i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0);
}); haloTex.colorSpace = T.NoColorSpace;
const SIGNS = ['酒', '湯', '麺', '宿', '薬', '龍', '祭', '雪'];
const signTex = canvasTex(1024, 256, g => SIGNS.forEach((s, i) => {
  const red = i % 2, X = i * 128, gr = g.createRadialGradient(X + 64, 128, 10, X + 64, 128, 150); gr.addColorStop(0, red ? '#e2452c' : '#ffe6c2'); gr.addColorStop(1, red ? '#7d1a0e' : '#b98a5c');
  g.fillStyle = gr; g.fillRect(X, 0, 128, 256); g.fillStyle = red ? '#ffe9cf' : '#1d0a07'; g.font = '700 104px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, X + 64, 88);
  g.beginPath(); g.arc(X + 64, 198, 27, 0, 7); g.fill(); g.fillStyle = red ? '#b5301c' : '#e8c89c'; g.beginPath(); g.arc(X + 64, 198, 13, 0, 7); g.fill();
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(30,10,5,${Math.random() * .2})`; g.fillRect(X + Math.random() * 126, Math.random() * 256, 1 + Math.random() * 2, Math.random() * 26); }
}));
// Lit paper, glass and lamps: uneven like a real lantern, and bright enough to bloom.
const glow = k => s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=uv;vP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray tC;varying vec2 vT;varying vec3 vP;').replace('#include <opaque_fragment>', `float gq=texture(tC,vec3(vP.zy*.23+vP.x*.17,0.)).g*3.125;outgoingLight*=${k}*mix(.55,1.25,clamp(gq*gq*.75,0.,1.));\n#include <opaque_fragment>`); };
const MGlow = hook(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), glow('3.4'), 'glow', '.8');
const MSign = hook(new T.MeshBasicMaterial({ map: signTex, side: T.DoubleSide }), glow('1.9'), 'sign', '.8');
const fade = k => s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `{float L=distance(vFW,cameraPosition);gl_FragColor.rgb*=${k}*exp(-L*L*.00012);}`); };
const MHalo = hook(new T.MeshBasicMaterial({ map: haloTex, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), fade('.55'), 'halo');
// Light on the ground multiplies what is already there, so snow and asphalt keep their texture.
const MPool = hook(new T.MeshBasicMaterial({ map: haloTex, vertexColors: true, transparent: true, blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor, depthWrite: false }), fade('26.'), 'pool');
const MATS = { lit: MLit, glow: MGlow, halo: MHalo, sign: MSign, pool: MPool };

// ---------- renderer, light ----------
const canvas = document.getElementById('c');
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.info.autoReset = false;
const scene = new T.Scene(); scene.fog = new T.FogExp2(0xffffff, .0098);
const cam = new T.PerspectiveCamera(60, 1, .25, 620), rcam = new T.PerspectiveCamera(60, 1, .25, 400);
cam.layers.enable(1);
const key = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0x9fb0d8, 0x40241e, .5); scene.add(key, key.target, hemi);
const fill = new T.DirectionalLight(0xb4c4ff, 1.05); fill.position.set(.7, .75, 1); scene.add(fill); key.castShadow = true; key.shadow.bias = -.0006; key.shadow.normalBias = .035; key.shadow.radius = 2.2;
{ const c = key.shadow.camera; c.left = -24; c.right = 24; c.top = 26; c.bottom = -22; c.near = 5; c.far = 170; }
const LAMPS = [0, 1, 2, 3].map(() => { const l = new T.PointLight(0xffb070, 0, 15, 1.8); scene.add(l); return l; });
const rt = new T.WebGLRenderTarget(512, 512, { type: T.HalfFloatType });

// ---------- sky ----------
const NOISE = `
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=0.,k=.5;for(int i=0;i<5;i++){a+=k*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;k*=.5;}return a;}`;
const skyU = { top: V(new T.Color()), disc: V(0), moon: V(0), uSunD: U.sunD, uSunC: U.sunC, uHaze: U.haze, uT: U.t, ground: V(0) };
const sky = new T.Mesh(new T.SphereGeometry(480, 48, 32), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top;uniform float disc,moon,uT,ground;${HAZE}${NOISE}
  void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 hz=hazeC(n);vec3 c=mix(top,hz,exp(-h*4.2));
  float s=max(dot(n,uSunD),0.);
  if(h>.015){vec2 q=n.xz/(h+.16)*1.15+vec2(uT*.006,0.);vec2 w=vec2(fbm(q*.8),fbm(q*.8+9.));float f=fbm(q+w*1.5);float f2=fbm(q+w*1.5+uSunD.xz*-.16);
   float m=smoothstep(.42,.74,f)*smoothstep(.015,.16,h);float lit=clamp((f-f2)*3.2+.42,0.,1.);
   vec3 cl=mix(top*.55+uHaze*.12,uHaze*1.25+uSunC*(.1+.35*pow(s,5.)),lit);cl+=uSunC*pow(s,14.)*.5*(1.-m*.7);c=mix(c,cl,m*.86);
   c+=vec3(.75,.8,1.)*step(.9988,hh(floor(n.xz/(h+.3)*520.)))*(1.-m)*smoothstep(.2,.6,h)*.4;}
  vec3 r=normalize(cross(vec3(0,1,0),uSunD)),u=cross(uSunD,r);vec2 p=vec2(dot(n,r),dot(n,u));float L=length(p),R=mix(.034,.15,max(disc,moon));
  float k=smoothstep(R,R*.965,L)*step(0.,dot(n,uSunD));float mare=.78+.35*fbm(p/R*2.3+4.);c=mix(c,uSunC*mix(2.4,.95,max(disc,moon))*mare,k*.94);c+=uSunC*.09*exp(-L*7.)+uSunC*.12*exp(-max(0.,L-R)*26.);
  if(ground>.5&&n.y<0.)c=mix(hz*.5,vec3(.16,.13,.15)*(.3+uHaze),smoothstep(0.,-.25,n.y));
  gl_FragColor=vec4(c,1.);}` }));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

// ---------- road: tyre-worn snow over wet asphalt, lit and shadowed like everything else ----------
const roadU = { refl: V(rt.texture), rm: V(new T.Matrix4()), dist: V(0), rails: V(0), snow: V(.2) };
const roadGeo = new T.PlaneGeometry(130, 300, 90, 150); roadGeo.rotateX(-Math.PI / 2);
const road = new T.Mesh(roadGeo, hook(new T.MeshStandardMaterial(), s => {
  Object.assign(s.uniforms, roadU);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 rm;varying vec3 vR;varying vec4 rr;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvR=(modelMatrix*vec4(transformed,1.)).xyz;rr=rm*wBent;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;uniform sampler2DArray tC,tN;uniform sampler2D refl;uniform float dist,rails,snow;varying vec3 vR;varying vec4 rr;float wetK;vec2 rip;
float N0(vec2 p){return texture(tC,vec3(p,0.)).g*3.125-1.;}
float laneX(float x){return x-2.4*clamp(floor(x/2.4+.5),-1.,1.);}
float SH(vec2 p){float ax=abs(p.x);float wl=N0(vec2(p.y*.013,floor(p.x/1.2)*.37));float tr=smoothstep(.55,.1,abs(abs(laneX(p.x+wl*.32))-.6+N0(vec2(3.,p.y*.02))*.2))*step(ax,3.9)*(.62+.38*smoothstep(-.3,.2,N0(vec2(floor(p.x/1.2)*.21+.1,p.y*.021))));
 float n=N0(p*vec2(.13,.045))*1.5+N0(p*.37+.3)*.65+N0(p*1.3)*.22;float edge=smoothstep(2.9,4.6,ax+n*.5);return n*.55+snow*1.5-.62-tr*(.62-edge*.4)+edge*1.15;}`)
    .replace('#include <map_fragment>', `vec2 p=vec2(vR.x,vR.z-dist);float h0=SH(p),dp=length(vViewPosition);
float sn=smoothstep(-.06,.16,h0),e=.05+dp*.004;vec2 gh=vec2(SH(p+vec2(e,0.))-h0,SH(p+vec2(0.,e))-h0)/e;
vec3 a1=texture(tC,vec3(p*.42,13.)).rgb*3.125,s1=texture(tC,vec3(p*.33,9.)).rgb*3.125;vec3 an=texture(tN,vec3(p*.42,13.)).xyz,snn=texture(tN,vec3(p*.33,9.)).xyz,s2=texture(tN,vec3(p*1.7,0.)).xyz;
float ax=abs(p.x);vec3 asp=vec3(.036,.034,.038)*a1;float ln=smoothstep(.06,.045,abs(ax-1.2))*step(.42,fract(p.y*.125));asp=mix(asp,vec3(.42,.4,.37)*a1.g,ln*smoothstep(-.35,.15,N0(p*.9)+.12)*.8);
float slush=smoothstep(.0,.55,h0);vec3 sc=mix(vec3(.3,.28,.3),vec3(.8,.82,.88),slush)*mix(1.,s1.g,.6);
wetK=(1.-sn)*(.45+.55*smoothstep(-.25,.25,N0(p*vec2(.09,.05)+.4)));
float adx=abs(laneX(p.x)),rl=smoothstep(.055,.035,abs(adx-.72))*step(ax,3.9)*rails,gv=smoothstep(.15,.07,abs(adx-.72))*step(ax,3.9)*rails;
diffuseColor.rgb=mix(mix(asp*mix(1.,.55,wetK),sc,sn),vec3(.04),gv);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.47,.45),rl);wetK=mix(wetK,.6,rl);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(mix(.75,.95,an.z),.13,wetK),mix(.5,.86,slush),sn);roughnessFactor=mix(roughnessFactor,.25,rl);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=rl*.9;')
    .replace('#include <normal_fragment_maps>', `vec2 mm=mix((an.xy-.5)*mix(1.6,.35,wetK),(snn.xy-.5)*1.7+(s2.xy-.5)*.7,sn)*smoothstep(75.,12.,dp);float hb=smoothstep(60.,18.,dp)*.34*smoothstep(-.12,.1,h0);
rip=mm;vec3 wn=normalize(vec3(mm.x-gh.x*hb,1.,-mm.y-gh.y*hb));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`)
    .replace('#include <opaque_fragment>', `{vec2 uv=rr.xy/rr.w*.5+.5;vec3 vd=normalize(vViewPosition);float fr=.03+.97*pow(1.-max(0.,dot(vd,normal)),4.);uv+=rip*vec2(.05,.03);float bl=(1.-wetK)*.012+.0016;vec3 rf=vec3(0.);
float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5);for(int i=0;i<6;i++){float k=float(i)+a;rf+=min(texture2D(refl,uv+vec2(sin(k*2.4)*bl,(k-2.5)*bl*1.6)).rgb,vec3(6.));}
outgoingLight+=rf/6.*fr*wetK*1.15;
float gl=pow(max(0.,N0(p*9.)*1.6),6.)*sn*smoothstep(16.,3.,dp);outgoingLight+=gl*directLight.color*.5;}
#include <opaque_fragment>`);
}, 'road')); road.position.z = -140; road.frustumCulled = false; road.receiveShadow = true; scene.add(road);

// ---------- snowfall ----------
const snowU = { t: U.t, dz: V(0), st: V(0), px: V(1), cx: V(0), cy: V(0), lc: V(new T.Color()) };
const SNV = `vec3 fl(vec3 b){vec3 p=b;p.y=mod(b.y-t*(1.4+b.x*.03)-cy,17.)+cy-3.;p.x=mod(b.x+sin(t*.6+b.z)*.7-t*.8+30.-cx,60.)-30.+cx;p.z=mod(b.z+dz,66.)-58.;return p;}`;
const flakes = (() => {
  const N = 2600, P = new Float32Array(N * 3); for (let i = 0; i < N; i++) P.set([rnd(60), rnd(17), rnd(66)], i * 3);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3));
  const a = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: snowU,
    vertexShader: `uniform float t,dz,px,cx,cy;varying float o;${SNV}void main(){vec4 m=viewMatrix*vec4(fl(position),1.);gl_Position=projectionMatrix*m;float s=(.35+fract(position.x*7.)*.75)*px*22./-m.z;gl_PointSize=clamp(s,1.3,30.*px);o=min(1.,s/1.6)*mix(1.,.16,smoothstep(7.*px,26.*px,s))*smoothstep(.4,1.6,-m.z);}`,
    fragmentShader: `uniform vec3 lc;varying float o;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(lc,smoothstep(.5,.12,d)*.75*o);}` }));
  const M = 520, Q = new Float32Array(M * 6), E = new Float32Array(M * 2);
  for (let i = 0; i < M; i++) { const v = [rnd(60), rnd(17), rnd(66)]; Q.set([...v, ...v], i * 6); E[i * 2 + 1] = 1; }
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.BufferAttribute(Q, 3)); h.setAttribute('e', new T.BufferAttribute(E, 1));
  const b = new T.LineSegments(h, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: snowU,
    vertexShader: `uniform float t,dz,st,cx,cy;attribute float e;varying float a;${SNV}void main(){vec3 p=fl(position);p.z-=e*st;a=(1.-e)*min(1.,st*.5);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform vec3 lc;varying float a;void main(){gl_FragColor=vec4(lc,a*.4);}` }));
  for (const o of [a, b]) { o.frustumCulled = false; o.layers.set(1); o.renderOrder = 8; scene.add(o); } return a;
})();

// ---------- particles ----------
const _c = new T.Color(), _p = new T.Vector3(), _n = new T.Vector3();
const FX = (() => {
  const N = 520, P = new Float32Array(N * 3), C = new Float32Array(N * 4), S = new Float32Array(N), L = Array.from({ length: N }, () => ({ l: 0 }));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('c4', new T.BufferAttribute(C, 4)); g.setAttribute('s', new T.BufferAttribute(S, 1));
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: snowU.px, lc: snowU.lc },
    vertexShader: 'attribute vec4 c4;attribute float s;uniform float px;varying vec4 v;void main(){v=c4;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=s*px*480./max(1.,-m.z);}',
    fragmentShader: 'varying vec4 v;uniform vec3 lc;void main(){float d=length(gl_PointCoord-.5);float hot=step(v.b*2.,v.r);gl_FragColor=vec4(v.rgb*mix(lc*1.2,vec3(4.),hot),v.a*mix(smoothstep(.5,.0,d)*.6,smoothstep(.5,.2,d),hot));}' })); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 9; scene.add(m);
  let k = 0;
  return {
    emit(n, x, y, z, col, o = {}) {
      _c.set(col); const sp = o.sp || 4, sn = col === 0xd3d5df;
      for (let i = 0; i < n; i++) { const q = L[k = (k + 1) % N]; Object.assign(q, { x: x + rnd(-1, 1) * (o.w || .2), y: y + rnd(-1, 1) * (o.h || .2), z: z + rnd(-.2, .2), vx: rnd(-sp, sp), vy: rnd(-sp * .3, sp) + (o.up || 0), vz: rnd(-sp, sp) * .6 + (o.vz || 0), l: 1, d: 1 / rnd(.3, o.life || .8), g: o.g === undefined ? 9 : o.g, s: rnd(.4, 1) * (o.s || .12) * (sn ? 1.9 : 1), r: _c.r, gg: _c.g, b: _c.b }); }
    },
    tick(dt, scroll) {
      for (let i = 0; i < N; i++) {
        const q = L[i]; if (q.l <= 0) { C[i * 4 + 3] = 0; continue; }
        q.l -= dt * q.d; q.vy -= q.g * dt; q.x += q.vx * dt; q.y = Math.max(.03, q.y + q.vy * dt); q.z += q.vz * dt + scroll * .7;
        P.set([q.x, q.y, q.z], i * 3); C.set([q.r, q.gg, q.b, clamp(q.l * 1.6, 0, 1)], i * 4); S[i] = q.s;
      }
      g.attributes.position.needsUpdate = g.attributes.c4.needsUpdate = g.attributes.s.needsUpdate = true;
    }
  };
})();

// ---------- light taken from the sky, one bake per district ----------
const pmrem = new T.PMREMGenerator(renderer);
function bakeEnv(set) { set(); skyU.ground.value = 1; const s = new T.Scene(); scene.remove(sky); sky.position.set(0, 0, 0); s.add(sky); const r = pmrem.fromScene(s, .02, 1, 600).texture; s.remove(sky); scene.add(sky); skyU.ground.value = 0; return r; }

// ---------- film look ----------
const quad = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null); quad.frustumCulled = false;
const qs = new T.Scene(), qc = new T.OrthographicCamera(); qs.add(quad);
const PV = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: PV, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
const Q = { ao: true, bloom: 5, msaa: 4, shadow: 2048, ratio: 1.5, refl: .5 };
let hdr, aoRT, aoB, bl = [];
const aoM = pass({ d: V(null), ip: V(new T.Matrix4()), pr: V(new T.Vector2()), nf: V(new T.Vector2(.25, 620)), px: V(new T.Vector2()), sun: V(new T.Vector3()) }, `uniform sampler2D d;uniform vec2 pr,nf,px;uniform vec3 sun;
float Z(vec2 u){float z=texture2D(d,u).x*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}
vec3 P(vec2 u){u=(floor(u/px+.25)+.5)*px;float z=Z(u);return vec3((u*2.-1.)*pr*z,-z);}
void main(){vec3 p=P(v);float z=-p.z;float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float ao=0.;
if(z<70.){vec3 r=P(v+vec2(px.x,0.))-p,l=p-P(v-vec2(px.x,0.)),t=P(v+vec2(0.,px.y))-p,b=p-P(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
float R=.75;vec2 sr=min(vec2(R)/(pr*z)*.5,vec2(.16));for(int i=0;i<12;i++){float k=(float(i)+ig)/12.;float a=k*31.4+ig*6.283;vec3 q=P(v+vec2(cos(a),sin(a))*sr*k)-p;float D=dot(q,q);ao+=max(0.,dot(q,n)-.02-z*.0015)/(D+.02)*max(0.,1.-D/(R*R));}
ao=max(0.,1.-ao*.3)*1.;ao=mix(ao,1.,smoothstep(45.,70.,z));}else ao=1.;
float g=0.;if(sun.z>0.){vec2 s=(sun.xy-v)/20.;vec2 u=v+s*ig;for(int i=0;i<20;i++){g+=step(.9999,texture2D(d,clamp(u,.001,.999)).x)*(1.-float(i)/28.);u+=s;}g/=14.;}
gl_FragColor=vec4(ao,g,0.,1.);}`);
const blurM = pass({ t: V(null), px: V(new T.Vector2()) }, 'uniform sampler2D t;uniform vec2 px;void main(){vec4 c=vec4(0.);for(int x=0;x<4;x++)for(int y=0;y<4;y++)c+=texture2D(t,v+(vec2(x,y)-1.5)*px);gl_FragColor=c/16.;}');
const downM = pass({ t: V(null), px: V(new T.Vector2()), first: V(0) }, `uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(vec2 o){vec3 c=texture2D(t,v+o*px).rgb;if(first>.5){c=min(c,vec3(14.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);c/=1.+l*.12;}return c;}
void main(){gl_FragColor=vec4(s(vec2(0.))*.25+(s(vec2(1.,1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.))+s(vec2(-1.,-1.)))*.125+(s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625,1.);}`);
const upM = pass({ t: V(null), px: V(new T.Vector2()) }, 'uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)c+=texture2D(t,v+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(c/16.,1.);}'); upM.blending = T.AdditiveBlending; upM.transparent = true;
const outM = pass({ t: V(null), b: V(null), a: V(null), uT: U.t, sc: U.sunC, ray: V(.3), ex: V(1.22), spd: V(0), aoK: V(1), asp: V(1) }, `uniform sampler2D t,b,a;uniform vec3 sc;uniform float uT,ray,ex,spd,aoK,asp;
vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
void main(){vec2 c=v-.5;float r2=dot(c,c);vec3 h;vec2 k=c*r2*.007;h.r=texture2D(t,v+k).r;h.g=texture2D(t,v).g;h.b=texture2D(t,v-k).b;
if(spd>.01){vec3 m=h;float w=smoothstep(.09,.4,r2)*spd;for(int i=1;i<6;i++)m+=texture2D(t,v-c*float(i)*.012*w).rgb;h=m/6.;}
vec4 q=texture2D(a,v);h*=mix(1.,q.r,aoK);h+=texture2D(b,v).rgb*.085+sc*q.g*q.g*ray;
h*=ex*(1.-.62*r2*1.3);h=aces(h);float l=dot(h,vec3(.3,.59,.11));h=mix(vec3(l),h,.97);h=mix(h,h*vec3(.9,1.,1.13),1.-smoothstep(.02,.45,l));h=mix(h,h*h*(3.-2.*h),.22);
h=mix(h*12.92,1.055*pow(max(h,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,h));
float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;h+=g*.034*(1.-l*.7);gl_FragColor=vec4(h,1.);}`);
const blit = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(qs, qc); };
function targets(w, h) {
  hdr?.dispose(); hdr?.depthTexture?.dispose(); aoRT?.dispose(); aoB?.dispose(); bl.forEach(b => b.dispose());
  hdr = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: Q.msaa }); hdr.depthTexture = new T.DepthTexture(w, h, T.FloatType);
  const o = { depthBuffer: false, type: T.HalfFloatType }; aoRT = new T.WebGLRenderTarget(w >> 1, h >> 1, o); aoB = new T.WebGLRenderTarget(w >> 1, h >> 1, o);
  bl = Array.from({ length: Q.bloom }, (_, i) => new T.WebGLRenderTarget(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1), o)); rt.setSize(Math.max(2, w * Q.refl | 0), Math.max(2, h * Q.refl | 0));
}
function film(sunS) {
  const w = hdr.width, h = hdr.height, A = aoM.uniforms; A.d.value = hdr.depthTexture; A.px.value.set(1 / w, 1 / h); A.pr.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]); A.sun.value.copy(sunS);
  outM.uniforms.aoK.value = Q.ao ? 1 : 0; if (Q.ao) { blit(aoM, aoRT); blurM.uniforms.t.value = aoRT.texture; blurM.uniforms.px.value.set(2 / w, 2 / h); blit(blurM, aoB); }
  bl.forEach((b, i) => { const s = i ? bl[i - 1] : hdr; downM.uniforms.t.value = s.texture; downM.uniforms.px.value.set(1 / s.width, 1 / s.height); downM.uniforms.first.value = i ? 0 : 1; blit(downM, b); });
  const ac = renderer.autoClear; renderer.autoClear = false; for (let i = bl.length - 1; i > 0; i--) { upM.uniforms.t.value = bl[i].texture; upM.uniforms.px.value.set(1 / bl[i].width, 1 / bl[i].height); blit(upM, bl[i - 1]); } renderer.autoClear = ac;
  outM.uniforms.t.value = hdr.texture; outM.uniforms.b.value = bl[0].texture; outM.uniforms.a.value = aoB.texture; outM.uniforms.ray.value = Q.ao ? outM.uniforms.ray.value : 0; blit(outM, null);
}
