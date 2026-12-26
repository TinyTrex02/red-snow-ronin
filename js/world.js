'use strict';
// Rendering, shaders and every model in the game. All geometry is generated here.
const T = THREE;
const LANE = 2.4;
const U = { bend: { value: new T.Vector2() } };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// ---------- street bending, shared by every material ----------
T.ShaderChunk.common += `
uniform vec2 uBend;
vec4 bendW(vec4 w){float d=max(0.,-w.z-6.);w.x+=uBend.x*d*d;return w;}
`;
T.ShaderChunk.project_vertex = `
vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;
#endif
mvPosition=viewMatrix*bendW(modelMatrix*mvPosition);
gl_Position=projectionMatrix*mvPosition;`;
const bendy = (m, frag) => {
  m.onBeforeCompile = s => {
    s.uniforms.uBend = U.bend;
    if (frag) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', frag);
  };
  m.customProgramCacheKey = () => frag || 'bend';
  return m;
};

// ---------- textures ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
}
const haloTex = canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#fff'); r.addColorStop(.12, 'rgba(255,255,255,.55)');
  r.addColorStop(.4, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const SIGNS = ['酒', '湯', '麺', '宿', '薬', '龍', '祭', '雪'];
const signTex = canvasTex(1024, 256, (g) => {
  SIGNS.forEach((s, i) => {
    const red = i % 2;
    g.fillStyle = red ? '#e8432a' : '#ffe2b8'; g.fillRect(i * 128, 0, 128, 256);
    g.fillStyle = red ? '#ffe9cf' : '#2a0f0b'; g.font = '700 104px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, i * 128 + 64, 88);
    g.beginPath(); g.arc(i * 128 + 64, 198, 27, 0, 7); g.fill(); g.fillStyle = red ? '#e8432a' : '#ffe2b8'; g.beginPath(); g.arc(i * 128 + 64, 198, 13, 0, 7); g.fill();
  });
});

// ---------- materials ----------
const MLit = bendy(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
const GLOWFOG = `
float gd=1./gl_FragCoord.w;
float gf=1.-exp(-fogDensity*fogDensity*gd*gd);
gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,gf*.5+.5*smoothstep(120.,200.,gd));`;
const MGlow = bendy(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), GLOWFOG);
const MSign = bendy(new T.MeshBasicMaterial({ map: signTex, side: T.DoubleSide }), GLOWFOG);
const MHalo = bendy(new T.MeshBasicMaterial({ map: haloTex, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
  `gl_FragColor.rgb*=1.-smoothstep(110.,200.,1./gl_FragCoord.w);`);

// ---------- merged geometry builder ----------
const _c = new T.Color(), _p = new T.Vector3(), _n = new T.Vector3();
const mat4 = (x, y, z, o = {}) => new T.Matrix4().compose(new T.Vector3(x, y, z),
  new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')),
  new T.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
class Builder {
  constructor() { this.b = { lit: [], glow: [], halo: [], sign: [] }; }
  add(geo, col, x, y, z, o = {}) {
    this.b[o.k || (o.glow ? 'glow' : 'lit')].push({ geo, col, m: mat4(x, y, z, o) }); return this;
  }
  box(w, h, d, x, y, z, c, o) { return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, o); }
  cyl(rt, rb, h, x, y, z, c, o = {}) { return this.add(new T.CylinderGeometry(rt, rb, h, o.seg || 10), c, x, y, z, o); }
  sph(r, x, y, z, c, o = {}) { return this.add(new T.SphereGeometry(r, o.seg || 12, o.seg2 || 8), c, x, y, z, o); }
  // rod between two points
  rod(a, b, r0, r1, c, seg = 5) {
    const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), L = D.length();
    const g = new T.CylinderGeometry(r1, r0, L, seg, 1, true);
    g.translate(0, L / 2, 0);
    g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize())));
    return this.add(g, c, ...a);
  }
  halo(x, y, z, s, c) { return this.add(new T.PlaneGeometry(s, s), c, x, y, z, { k: 'halo' }); }
  pool(x, z, s, c, y = .04) { return this.add(new T.PlaneGeometry(s, s), c, x, y, z, { k: 'halo', rx: -Math.PI / 2 }); }
  sign(i, w, h, x, y, z, ry = 0) {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k) * .98 + .01) / 8);
    return this.add(g, 0xffffff, x, y, z, { k: 'sign', ry });
  }
  lantern(x, y, z, r, c = 0xff5a34) {
    this.sph(r, x, y, z, c, { glow: 1, sy: 1.25, seg: 10 });
    this.cyl(r * .55, r * .55, r * .22, x, y + r * 1.22, z, 0x120a09).cyl(r * .55, r * .55, r * .22, x, y - r * 1.22, z, 0x120a09);
    this.box(r * 2.02, r * .06, r * 2.02, x, y + r * .4, z, 0x7a1c10, { glow: 1, sx: .92, sz: .92 });
    this.box(r * 2.02, r * .06, r * 2.02, x, y - r * .4, z, 0x7a1c10, { glow: 1, sx: .92, sz: .92 });
    return this.halo(x, y, z + r + .02, r * 7, c === 0xff5a34 ? 0x8c2010 : 0x8a5a2c);
  }
  // sweeping temple roof with upturned corners
  jroof(top, bot, h, x, y, z, col, snow = .5, o = {}) {
    const P = [], C = [], I = [], S = 10, R = 6, sz = o.sz || 1;
    const a = new T.Color(col), b = new T.Color(SNOW);
    for (let s = 0; s < 4; s++) for (let r = 0; r <= R; r++) for (let i = 0; i <= S; i++) {
      const t = r / R, u = i / S * 2 - 1, H = lerp(top, bot, t);
      const yy = h * Math.pow(1 - t, 1.7) + h * .28 * Math.pow(t, 4) * Math.pow(Math.abs(u), 3);
      const v = [u * H, yy, H], ang = s * Math.PI / 2, cs = Math.cos(ang), sn = Math.sin(ang);
      P.push(v[0] * cs + v[2] * sn, yy, (-v[0] * sn + v[2] * cs) * sz);
      const k = !snow ? 0 : r === R ? .15 : .92 - (r === R - 1 ? .3 : 0) - (i % 2) * .12;
      _c.copy(a).lerp(b, k * .92); C.push(_c.r, _c.g, _c.b);
      if (r < R && i < S) { const q = s * (R + 1) * (S + 1) + r * (S + 1) + i; I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    this.add(g, null, x, y, z);
    if (snow) this.box(top * 2.1, .5, top * 2.1 * sz, x, y + h, z, 0x2a100c).box(top * 2.2, .16, top * 2.2 * sz, x, y + h + .3, z, SNOW);
    return this.box(bot * 1.9, .14, bot * 1.9 * sz, x, y - .02, z, 0x160c0b);
  }
  // pitched roof running along z
  gable(w, h, d, x, y, z, col, snow = true) {
    const a = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2) + .1;
    for (const s of [-1, 1]) {
      this.box(L, .16, d, x + s * w / 4, y + h / 2, z, col, { rz: -s * a });
      if (snow) this.box(L * .96, .2, d * .97, x + s * w / 4 * .98, y + h / 2 + .15, z, SNOW, { rz: -s * a });
    }
    return this.box(.36, .3, d + .1, x, y + h + .12, z, snow ? SNOW : col);
  }
  make() {
    const out = {};
    for (const k in this.b) if (this.b[k].length) {
      const P = [], N = [], C = [], V = [], I = [];
      for (const { geo, col, m } of this.b[k]) {
        const base = P.length / 3, pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, gc = geo.attributes.color;
        const nm = new T.Matrix3().getNormalMatrix(m);
        if (col !== null) _c.set(col);
        for (let i = 0; i < pos.count; i++) {
          _p.fromBufferAttribute(pos, i).applyMatrix4(m); P.push(_p.x, _p.y, _p.z);
          _n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N.push(_n.x, _n.y, _n.z);
          if (gc) C.push(gc.getX(i), gc.getY(i), gc.getZ(i)); else C.push(_c.r, _c.g, _c.b);
          uv ? V.push(uv.getX(i), uv.getY(i)) : V.push(0, 0);
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(base + geo.index.getX(i));
        else for (let i = 0; i < pos.count; i++) I.push(base + i);
        geo.dispose();
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2));
      g.setIndex(I); out[k] = g;
    }
    return out;
  }
}
const MATS = { lit: MLit, glow: MGlow, halo: MHalo, sign: MSign };
function inst(geos) {
  const g = new T.Group();
  for (const k in geos) {
    const m = new T.Mesh(geos[k], MATS[k]); m.frustumCulled = false; if (k === 'halo') m.renderOrder = 5; g.add(m);
  }
  return g;
}

// ---------- palette ----------
const SNOW = 0xd3d5df, INK = 0x140d0d, WOOD = 0x231513, WARM = 0xffc887, RED = 0xd8371f, EMBER = 0xff5a34, CREAM = 0xf3e6d4;

// ---------- prefabs ----------
const DEF = {}, GEO = {}, POOL = {};
function get(name) {
  if (!GEO[name]) { const b = new Builder(); DEF[name](b); GEO[name] = b.make(); POOL[name] = []; }
  const o = POOL[name].pop() || inst(GEO[name]);
  o.userData.n = name; o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
  scene.add(o); return o;
}
function put(o) { scene.remove(o); POOL[o.userData.n].push(o); }

// Street-side buildings: the front faces -x and sits at x=0, the body extends to +x.
function machiya(b, v) {
  const L = 9, H = 3.1;
  b.box(7, H * 2 - .4, L - .4, 4.2, H - .2, 0, [0x1d1211, 0x24140f, 0x191113][v]);
  for (let i = 0; i < 9; i++) b.box(.12, 2.5, .12, .62, 1.35, -3.9 + i * .98, 0x0d0808);
  b.box(.1, 1.9, 3.4, .68, 1.35, v === 1 ? 2 : -1.6, WARM, { glow: 1 });
  for (let i = 0; i < 5; i++) b.box(.14, 1.9, .07, .64, 1.35, (v === 1 ? .6 : -3) + i * .7, 0x1a0c08);
  b.box(.14, .07, 3.4, .64, 1.6, v === 1 ? 2 : -1.6, 0x1a0c08);
  if (v !== 2) b.box(.1, .9, 1.7, .68, 4.3, v ? -2 : 2, v ? 0xff8a4e : WARM, { glow: 1 }).box(.14, .9, .06, .64, 4.3, v ? -2 : 2, 0x1a0c08);
  // lower eave over the pavement
  b.box(2, .14, L, .1, 3.05, 0, 0x120b0a, { rz: .32 }).box(1.9, .2, L - .2, .12, 3.2, 0, SNOW, { rz: .32 });
  for (let i = 0; i < 6; i++) b.sph(rnd(.2, .4), -.75, 2.82, -4 + i * 1.6, SNOW, { sz: 2.2, seg: 7, seg2: 5 });
  b.gable(9, 2.3, L + .3, 4.2, 5.7, 0, 0x120b0a);
  b.lantern(-.5, 2.25, 3.2, .26, v === 2 ? EMBER : 0xffd9a0);
  if (v === 1) { b.box(.1, .7, 2.6, -.1, 2.3, -2, RED); for (let i = 0; i < 3; i++) b.box(.12, .5, .5, -.12, 2.3, -2.85 + i * .85, CREAM); }
  if (v === 2) b.sign(1, .8, 1.6, -.35, 4.6, -3, 0).box(.9, 1.7, .1, -.35, 4.6, -3.08, INK);
  b.pool(-1.5, 3, 6, 0x4a2410);
}
[0, 1, 2].forEach(v => DEF['machiya' + v] = b => machiya(b, v));

DEF.gas = b => {
  const c = 0xb4b9c6;
  b.box(8, 3.6, 13, 8, 1.8, 0, 0x8e93a1);
  b.box(.1, 2, 5, 3.95, 1.5, 1.5, 0xffe0b4, { glow: 1 }); for (let i = 0; i < 4; i++) b.box(.14, 2, .1, 3.9, 1.5, -.6 + i * 1.4, 0x23191a);
  b.box(.12, 2.3, 1.2, 3.92, 1.2, -4, 0x211a1c);
  b.box(8.4, .3, 13.4, 8, 3.75, 0, SNOW);
  // striped canopy reaching towards the road
  b.box(8.6, .9, 15, 2.6, 4.5, 0, c);
  for (const [y, k] of [[4.85, RED], [4.5, RED], [4.15, EMBER]]) b.box(8.7, .15, 15.1, 2.6, y, 0, k, { glow: 1 });
  b.box(8.4, .3, 14.6, 2.6, 5.05, 0, SNOW);
  for (const z of [-4.5, 4.5]) {
    b.cyl(.2, .2, 4.2, 1, 2.1, z, c); b.cyl(.2, .2, 4.2, .4, 2.1, z, c);
    b.box(.7, 1.5, .5, 1.6, .75, z + 1, RED).box(.72, .35, .3, 1.6, 1.2, z + 1, 0xfff1d6, { glow: 1 });
    b.box(2.6, .15, 3.2, 1.2, .08, z + .4, 0x6d6f7a);
  }
  for (const z of [-5, 0, 5]) for (const x of [.4, 4]) b.box(.9, .06, .9, x, 4.02, z, 0xfff0d8, { glow: 1 }).halo(x, 3.9, z, 3, 0x6b4a34).pool(x, z, 7, 0x54382a);
  b.cyl(.13, .17, 10, -1.6, 5, 6, c).sph(.42, -1.6, 10.2, 6, 0xfff2dc, { glow: 1 }).halo(-1.6, 10.2, 6.5, 6, 0xa86f48);
};
function block(b, w, h, d, col, dens, bal) {
  b.box(w, h, d, w / 2, h / 2, 0, col);
  const cols = Math.floor(d / 1.9), rows = Math.floor(h / 2.7);
  for (let r = 0; r < rows; r++) {
    if (bal) b.box(.9, .7, d - .6, -.3, 1.6 + r * 2.7, 0, col).box(.95, .07, d - .5, -.32, 2 + r * 2.7, 0, 0x34100b);
    for (let c = 0; c < cols; c++) if (Math.random() < dens)
      b.box(.08, .95, .75, -.05, 2.75 + r * 2.7, -d / 2 + 1.2 + c * 1.9, pick([0xfff0d6, 0xffdca8, WARM]), { glow: 1 });
    for (let c = 0; c < Math.floor(w / 2.2); c++) if (Math.random() < dens * .8)
      b.box(.75, .95, .08, 1.3 + c * 2.2, 2.75 + r * 2.7, d / 2 + .03, pick([0xfff0d6, 0xffdca8]), { glow: 1 });
  }
  b.box(w, .3, d, w / 2, h + .1, 0, SNOW);
}
DEF.danchi0 = b => { block(b, 13, 33, 15, 0x4e1a13, .16, true); b.cyl(1.4, 1.4, 2, 5, 34.2, 0, 0x2a0f0c).cyl(.05, .05, 6, 9, 36, 3, INK).box(.06, .06, 2.4, 9, 38, 3, INK); shopfront(b, 15); };
DEF.danchi1 = b => { block(b, 11, 22, 13, 0x33120f, .24, false); b.box(.06, 5, .06, 4, 24, 0, INK); shopfront(b, 13); };
DEF.tower = b => {
  b.box(16, 40, 18, 8.5, 25, 0, 0x8c2a1a);
  for (let i = 0; i < 18; i++) b.box(.4, 40, .35, .35, 25, -8.5 + i, 0x5f1a11);
  for (let i = 0; i < 16; i++) b.box(.35, 40, .4, 1 + i, 25, 9.1, 0x5f1a11);
  for (let i = 0; i < 46; i++) b.box(.1, .6, .4, .3, rnd(6, 44), -8 + (rnd(17) | 0), 0xffe4c0, { glow: 1 });
  for (let i = 0; i < 30; i++) b.box(.4, .6, .1, 1.5 + (rnd(15) | 0), rnd(6, 44), 9.05, 0xffe4c0, { glow: 1 });
  for (const z of [-7, 0, 7]) b.cyl(.8, .8, 5, 1.6, 2.5, z, 0xa93420);
  b.box(.1, 3.4, 16, 3.4, 1.9, 0, 0xffa066, { glow: 1 }); for (let i = 0; i < 9; i++) b.box(.2, 3.4, .12, 3.3, 1.9, -8 + i * 2, 0x31100b);
  for (let i = 0; i < 6; i++) b.halo(1, 4.9, -7.5 + i * 3, 1.6, 0xffc48c); b.pool(-1.5, 0, 16, 0x5a2412);
};
function shopfront(b, d) {
  b.box(.1, 1.9, d * .5, -.1, 1.3, 0, pick([0xffe2b6, 0xffb573]), { glow: 1 });
  for (let i = 0; i < 6; i++) b.box(.16, 2, .1, -.12, 1.3, -d * .25 + i * d * .1, 0x1b0d0b);
  b.box(1.4, .12, d * .6, -.5, 2.7, 0, 0x7c2014).box(1.4, .14, d * .58, -.5, 2.82, 0, SNOW);
  b.sign(rnd(8) | 0, 1, 2, -.75, 5, d / 2 - 1).box(1.1, 2.1, .1, -.75, 5, d / 2 - 1.07, INK);
  b.sign(rnd(8) | 0, .8, 1.6, -.65, 4.2, 0).box(.9, 1.7, .1, -.65, 4.2, -.07, INK);
  b.halo(-.75, 5, d / 2 - .9, 5, 0x5e2614).pool(-1.8, 0, 9, 0x643018);
}
DEF.temple = b => {
  const R = 0x8e2616;
  b.box(9, .7, 14, 6, .35, 0, 0x5c5357).box(8, 3.8, 12, 6, 2.5, 0, 0x5b170f);
  for (let i = 0; i < 6; i++) b.cyl(.22, .22, 3.8, 1.7, 2.4, -5.5 + i * 2.2, R);
  b.jroof(2.2, 6.4, 3.4, 6, 4.4, 0, 0x3a1410, .42, { sz: 1.35 });
  b.box(.1, 2.2, 5, 1.95, 2, 0, 0xff9a5a, { glow: 1 }); for (let i = 0; i < 7; i++) b.box(.16, 2.2, .1, 1.88, 2, -2.4 + i * .8, 0x260c08);
  for (let i = 0; i < 6; i++) b.lantern(-.5, 3.3, -6 + i * 2.4, .52);
  b.box(.1, .1, 15, -.5, 4.05, 0, INK).pool(-1.5, 0, 14, 0x6a2010);
};
DEF.stall = b => {
  b.box(2.4, .9, 3.6, 1.6, .45, 0, 0x3a1510).box(2.2, .08, 3.4, 1.6, .95, 0, 0x8a5a3a).box(.1, .9, 3.2, 2.7, 1.6, 0, 0xffd29a, { glow: 1 });
  for (const z of [-1.7, 1.7]) b.box(.1, 2.6, .1, .5, 1.3, z, INK).box(.1, 2.6, .1, 2.7, 1.3, z, INK);
  for (let i = 0; i < 6; i++) b.box(2.9, .1, .62, 1.5, 2.75, -1.55 + i * .62, i % 2 ? CREAM : RED, { rz: .16 });
  b.box(2.6, .14, 3.4, 1.6, 2.88, 0, SNOW, { rz: .16 }).lantern(.1, 2.1, -1.4, .28).lantern(.1, 2.1, 1.4, .28).pool(-.6, 0, 7, 0x6a2c14);
};
[0, 1, 2].forEach(v => DEF['tree' + v] = b => {
  const grow = (p, dir, len, r, d) => {
    const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    b.rod(p, q, r, r * .7, 0x100909, d > 3 ? 7 : 4);
    if (d > 1 && Math.abs(dir[1]) < .85) b.rod([p[0], p[1] + r * .8, p[2]], [q[0], q[1] + r * .6, q[2]], r * .55, r * .35, SNOW, 3);
    if (!d) return;
    const n = d > 3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const v = new T.Vector3(dir[0] + rnd(-.75, .75) - (d > 2 ? .12 : 0), dir[1] + rnd(-.25, .45), dir[2] + rnd(-.75, .75)).normalize();
      grow(q, [v.x, v.y, v.z], len * rnd(.66, .86), r * .64, d - 1);
    }
  };
  grow([0, 0, 0], [-.05, 1, 0], 3.3, .36, 5);
  b.sph(1, 0, 0, 0, SNOW, { sy: .4, seg: 9 });
});
const wire = (b, x0, x1, y, L) => {
  for (let i = 0; i < 6; i++) {
    const f = t => [lerp(x0, x1, t), y - Math.sin(t * Math.PI) * 1.1, -t * L];
    b.rod(f(i / 6), f((i + 1) / 6), .022, .022, 0x0d0707, 3);
  }
};
DEF.pole = b => {
  b.cyl(.13, .2, 10.5, 0, 5.25, 0, 0x120a0a);
  for (const y of [9.6, 8.7]) { b.box(2.4, .13, .13, 0, y, 0, 0x120a0a); for (const x of [-1, -.5, .5, 1]) { b.cyl(.05, .07, .2, x, y + .16, 0, 0x3d3134); wire(b, x, x, y + .24, 30); } }
  b.cyl(.28, .28, .9, .35, 7.8, 0, 0x1a1112).sph(.5, 0, .1, 0, SNOW, { sy: .6, seg: 8 });
};
DEF.lamp = b => {
  b.cyl(.07, .11, 7, 0, 3.5, 0, 0x151012).rod([0, 7, 0], [-.7, 7.5, 0], .07, .06, 0x151012).rod([-.7, 7.5, 0], [-2, 7.45, 0], .06, .06, 0x151012);
  b.box(.9, .14, .34, -2.2, 7.42, 0, 0x151012).box(.7, .06, .26, -2.2, 7.33, 0, 0xfff4e0, { glow: 1 });
  b.halo(-2.2, 7.3, .3, 5, 0xb58a66).pool(-2.4, 0, 9, 0x4d382c).sph(.35, 0, .05, 0, SNOW, { sy: .6, seg: 8 });
};
DEF.oldlamp = b => {
  b.cyl(.06, .1, 4.2, 0, 2.1, 0, 0x120d0e).cyl(.2, .12, .5, 0, 4.4, 0, 0xffe6bd, { glow: 1, seg: 6 }).cyl(.05, .26, .2, 0, 4.75, 0, SNOW, { seg: 6 });
  b.halo(0, 4.4, .3, 3.4, 0xa06a3c).pool(-.6, 0, 6, 0x4c2f1c);
};
DEF.bank = b => { for (let i = 0; i < 11; i++) b.sph(rnd(.55, .95), rnd(-.25, .35), -.08, -7 + i * 1.4, SNOW, { sy: rnd(.5, .85), sz: 1.4, seg: 8, seg2: 6, ry: rnd(3) }); };
DEF.torii = b => {
  const R = 0xc23420;
  for (const x of [-5.6, 5.6]) b.cyl(.36, .46, 8, x, 4, 0, R).cyl(.52, .56, .9, x, .45, 0, INK);
  b.box(12.2, .5, .5, 0, 6.5, 0, R).box(14.4, .55, .8, 0, 8.05, 0, R).box(15, .3, 1, 0, 8.45, 0, INK).box(15, .22, 1, 0, 8.7, 0, SNOW);
  b.box(1, 1.2, .3, 0, 7.25, 0, INK).sign(5, .8, 1, 0, 7.25, .17);
};
DEF.garland = b => {
  for (const x of [-6, 6]) b.cyl(.09, .1, 6.4, x, 3.2, 0, 0x140c0c);
  for (let i = 0; i < 8; i++) { const t = (i + .5) / 8, x = lerp(-6, 6, t); b.lantern(x, 6 - Math.sin(t * Math.PI) * .9, 0, .34, i % 2 ? 0xffd9a0 : EMBER); }
  for (let i = 0; i < 10; i++) { const f = t => [lerp(-6, 6, t), 6.4 - Math.sin(t * Math.PI) * .9, 0]; b.rod(f(i / 10), f((i + 1) / 10), .025, .025, INK, 3); }
};
function carShape(b, col, o = {}) {
  const ex = (pts, w, c, x = 0, k) => {
    const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p));
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, steps: 1 });
    g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); b.add(g, c, x, 0, 0, k);
  };
  // profile x runs from rear (-) to front (+); after rotation the rear faces the camera
  ex([[-2.2, .34], [-2.24, .8], [-2.1, .98], [-1, 1.02], [.9, .98], [2.05, .84], [2.2, .6], [2.15, .32]], 1.86, col);
  ex([[-1.75, .98], [-.75, 1.42], [.35, 1.42], [1.05, .96]], 1.5, 0x1c1416);
  b.box(1.42, .06, 1.15, 0, 1.44, .2, col).box(1.3, .12, 1, 0, 1.5, .2, SNOW);
  if (o.stripe) for (const x of [-.24, .24]) b.box(.22, .02, 1.2, x, 1.025, -1.5, CREAM, { rx: -.05 }).box(.22, .3, .02, x, .82, 2.25, CREAM);
  for (const x of [-.86, .86]) for (const z of [-1.4, 1.35]) b.cyl(.35, .35, .24, x, .35, z, 0x0c0909, { rz: Math.PI / 2, seg: 14 }).cyl(.17, .17, .26, x, .35, z, 0x8d8f99, { rz: Math.PI / 2 });
  b.box(1.9, .12, .1, 0, .46, 2.24, 0x9a9ca6).box(1.9, .12, .1, 0, .46, -2.24, 0x9a9ca6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.box(.14, .22, .06, s * (.45 + i * .17), .72, 2.23, 0xff4a2a, { glow: 1 });
    b.sph(.14, s * .66, .66, -2.18, 0xfff0cf, { glow: 1, sz: .4 });
    b.halo(s * .62, .72, 2.34, 1.5, 0x9c2411);
  }
  b.pool(0, 3.2, 3.6, 0x4a0f07);
}
DEF.car0 = b => carShape(b, 0xc9351f, { stripe: 1 });
DEF.car1 = b => carShape(b, 0xc4c3c6);
DEF.car2 = b => carShape(b, 0x2a1f22);
DEF.head = b => { for (const s of [-1, 1]) b.halo(s * .66, .66, 2.4, 3, 0xffd7a0); b.pool(0, 6, 9, 0x6a4c30); };
DEF.van = b => {
  b.box(1.9, 1.35, 4.1, 0, 1.1, 0, 0xb93420).box(1.84, .6, 3.6, 0, 2, 0, 0xcfc8c4).box(1.7, .16, 3.4, 0, 2.38, 0, SNOW);
  b.box(1.62, .55, .06, 0, 2, 1.83, 0x1b1416).box(1.7, .1, .1, 0, .5, 2.08, 0x8d8f99);
  for (const x of [-.86, .86]) for (const z of [-1.3, 1.3]) b.cyl(.36, .36, .24, x, .36, z, 0x0c0909, { rz: Math.PI / 2, seg: 12 });
  for (const s of [-1, 1]) b.box(.3, .3, .06, s * .7, .95, 2.07, 0xfff0cc, { glow: 1 });
};
DEF.tram = b => {
  const R = 0xb52c1a, D = 0x6d190f, L = 12;
  b.box(2.2, 1.5, L, 0, 1.15, 0, R).box(2.24, .1, L + .04, 0, 1.75, 0, CREAM).box(2.1, .5, L - .6, 0, .3, 0, 0x120b0b);
  b.box(2.1, 1, L - .1, 0, 2.3, 0, 0x2a100c).box(2.24, .22, L + .05, 0, 2.85, 0, D).box(2.05, .14, L - .1, 0, 3, 0, 0x54504f).box(1.8, .08, L - .5, 0, 3.08, 0, SNOW);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box(.06, .8, 1.05, s * 1.06, 2.32, -5.05 + i * 1.44, 0xff9d5c, { glow: 1 }).box(.12, 1, .2, s * 1.06, 2.32, -5.77 + i * 1.44, R);
  for (const e of [-1, 1]) {
    for (const x of [-.68, 0, .68]) b.box(.52, .78, .06, x, 2.34, e * (L / 2 - .02), 0xffb877, { glow: 1 });
    b.box(2.2, .16, .1, 0, 1.9, e * L / 2, R); for (const x of [-1.03, -.34, .34, 1.03]) b.box(.13, 1, .1, x, 2.33, e * L / 2, R);
    b.box(1.5, .5, .06, 0, 1.1, e * (L / 2 + .02), D).box(2.2, .2, .3, 0, .5, e * (L / 2 + .1), 0x2b1310);
    for (const x of [-.8, .8]) b.sph(.13, x, 1.15, e * (L / 2 + .05), 0xffe8c0, { glow: 1 });
    b.sph(.2, 0, 3.05, e * (L / 2), 0xfff3da, { glow: 1 });
  }
  b.halo(0, 3.05, L / 2 + .3, 4, 0xc88a54).pool(0, L / 2 + 2, 6, 0x5a2210);
};
DEF.ramp = b => {
  const g = new T.BufferGeometry(), w = 1.15, l = 3.2, h = 3.1, P = [], I = [], S = 8;
  for (let i = 0; i <= S; i++) { const t = i / S; for (const x of [-1, -.6, 0, .6, 1]) P.push(x * w * (1.1 + .1 * Math.sin(i * 2.1)), (x === -1 || x === 1 ? 0 : h * t + .04), l - t * l * 2); }
  for (let i = 0; i < S; i++) for (let j = 0; j < 4; j++) { const q = i * 5 + j; I.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); }
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  b.add(g, 0xe3e4ec, 0, 0, 0);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(.75, .05, .14, s * .3, .85 + i * .8, 1.6 - i * 1.65, EMBER, { glow: 1, ry: s * .6, rx: .45 });
};
DEF.low = b => {
  for (const x of [-.85, .85]) b.box(.12, .95, .5, x, .47, 0, 0x2a1a18, { rx: .1 });
  for (let i = 0; i < 7; i++) b.box(.31, .32, .1, -.93 + i * .31, .68, .1, i % 2 ? CREAM : RED);
  b.box(2.2, .1, .1, 0, .3, .08, 0x3a2622).box(2.25, .12, .24, 0, .9, .1, SNOW);
  for (const x of [-.85, .85]) b.sph(.12, x, 1.06, .1, 0xffb05a, { glow: 1 }).halo(x, 1.06, .25, 1.4, 0xa04a1c);
};
DEF.high = b => {
  for (const x of [-1.1, 1.1]) b.cyl(.09, .1, 3.2, x, 1.6, 0, 0x2a1512);
  b.box(2.5, .16, .16, 0, 3, 0, 0x2a1512).box(2.6, .14, .3, 0, 3.15, 0, SNOW).box(2.3, .1, .12, 0, 1.2, 0, 0x2a1512);
  for (let i = 0; i < 4; i++) b.box(.54, 1.6, .05, -.86 + i * .575, 2.1, 0, i % 2 ? 0xe04a2e : 0xb92f1b, { glow: 1 });
  b.sign(6, .8, 1.3, 0, 2.15, .06).halo(0, 2.1, .3, 4, 0x4a160b);
};
const bamboo = (b, y0, y1) => {
  for (let i = 0; i < 26; i++) {
    const x = -3.9 + i * .312; b.cyl(.13, .13, y1 - y0 + (y0 ? (i % 3) * .18 : 0), x, (y0 + y1) / 2 + (y0 ? (i % 3) * .09 : 0), (i % 2) * .08, i % 4 ? 0xb39a66 : 0x94804f, { seg: 7 });
    b.cyl(.145, .145, .05, x, y0 + .55, (i % 2) * .08, 0x6b5a38, { seg: 7 });
  }
  b.box(8.1, .1, .1, 0, y0 + .9, .2, 0x7a2417);
};
DEF.bamLo = b => bamboo(b, 0, 1.2);
DEF.bamHi = b => { bamboo(b, 1.2, 2.9); b.box(7.6, .06, .04, 0, 1.75, .26, 0xffe0c0, { glow: 1, rz: .06 }); };
DEF.rail = b => {
  b.cyl(.09, .09, 16, 0, .92, 0, 0xe0563a, { rx: Math.PI / 2 }).box(.05, .03, 16, 0, 1.01, 0, 0xffd3b0, { glow: 1 });
  for (let i = 0; i < 9; i++) b.cyl(.05, .05, .9, 0, .45, -7.8 + i * 1.95, 0x20161a);
};
DEF.daruma = b => {
  b.sph(1.15, 0, 0, 0, 0xcf3019, { seg: 18, seg2: 14 }).sph(.8, 0, .25, .52, CREAM, { seg: 14, sz: .85, sy: .8 });
  for (const s of [-1, 1]) b.sph(.24, s * .3, .35, 1.1, 0xffffff, { glow: 1, sz: .5 }).sph(.12, s * .3, .35, 1.24, INK, { sz: .5 }).box(.42, .12, .1, s * .32, .72, 1.02, INK, { rz: -s * .3, rx: -.4 });
  b.box(.5, .08, .1, 0, -.12, 1.2, INK).box(.12, 1.2, .1, 0, -.5, 1.06, 0xffc46b, { rx: .5 });
  b.cyl(.6, .6, .05, 0, 0, -1.13, CREAM, { rx: Math.PI / 2 });
};
DEF.obake = b => {
  b.cyl(.05, .75, 1.25, 0, 1.35, 0, 0xc93a22, { seg: 12 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.rod([Math.cos(a) * .05, 1.98, Math.sin(a) * .05], [Math.cos(a) * .77, .73, Math.sin(a) * .77], .02, .025, 0x2a0d08, 3); }
  b.cyl(.06, .06, .75, 0, .4, 0, 0xc9a27c).box(.16, .08, .4, 0, .04, .08, 0x3a2016);
  b.sph(.26, 0, 1.25, .45, 0xffffff, { glow: 1, sz: .6 }).sph(.12, 0, 1.25, .6, INK, { sz: .5 }).box(.2, .42, .05, 0, .72, .72, 0xff7a68, { rx: .3 }).cyl(.03, .03, .2, 0, 2.05, 0, INK);
};
DEF.bike = b => {
  for (const z of [-.75, .75]) b.add(new T.TorusGeometry(.36, .1, 7, 16), 0x0d0a0b, 0, .42, z, { ry: Math.PI / 2 }).cyl(.12, .12, .14, 0, .42, z, 0x9a9ca6, { rz: Math.PI / 2 });
  b.box(.36, .4, 1.1, 0, .72, 0, 0xc52f1c).box(.34, .14, .9, 0, .98, .3, 0x171012).box(.3, .7, .1, 0, 1.35, .82, 0x171012, { rx: .3 }).box(.8, .06, .06, 0, 1.18, -.55, 0x9a9ca6);
  for (const s of [-1, 1]) b.cyl(.06, .08, 1.3, s * .28, .5, .6, 0xa8aab4, { rx: Math.PI / 2 - .3 });
  b.cyl(.2, .28, .7, 0, 1.4, .2, 0x2a1a1c, { rx: -.35 }).sph(.2, 0, 1.92, -.02, 0xd9cfc4).box(.42, .09, .42, 0, 1.96, -.02, RED);
  b.rod([.3, 1.6, .1], [.36, 1.15, -.5], .07, .06, 0x2a1a1c).rod([-.3, 1.6, .1], [-.36, 1.15, -.5], .07, .06, 0x2a1a1c);
  b.box(.06, 1.7, .06, .3, 1.7, .85, 0x1a1011).box(.04, .8, .9, .3, 2.2, 1.3, 0xe03a20, { glow: 1 });
  b.box(.2, .1, .06, 0, .9, .82, 0xff3a1c, { glow: 1 }).halo(0, .9, .9, 1.8, 0xc02a10).sph(.14, 0, 1.02, -.8, 0xfff0cf, { glow: 1 }).pool(0, -4, 7, 0x8a6440);
};
DEF.arrows = b => { for (let i = 0; i < 9; i++) { const x = rnd(-.95, .95), z = rnd(-.9, .9), t = rnd(-.15, .15); b.cyl(.028, .028, 1.5, x, .7, z, 0xcbb28a, { rz: t, rx: -.35, seg: 5 }).box(.16, .34, .02, x - t * .7, 1.35, z - .25, i % 2 ? CREAM : 0xe8402a, { rz: t, rx: -.35 }).box(.02, .34, .16, x - t * .7, 1.35, z - .25, CREAM, { rz: t, rx: -.35 }); } };
DEF.spikes = b => { for (let i = 0; i < 9; i++) b.cyl(0, .34, rnd(1.1, 2.4), rnd(-.9, .9), .7, rnd(-.8, .8), i % 3 ? SNOW : 0xff8a66, { rx: rnd(-.3, .3), rz: rnd(-.4, .4), seg: 5 }); b.halo(0, .8, .9, 4, 0x9c2411); };
DEF.coin = b => { b.add(new T.TorusGeometry(.27, .085, 8, 18), 0xffc876, 0, 0, 0, { glow: 1 }).box(.14, .14, .08, 0, 0, 0, 0xffe9c4, { glow: 1, rz: .785 }).halo(0, 0, .1, 1.3, 0x7a4a1c); };
const orb = (b, c) => b.add(new T.TorusGeometry(.72, .035, 6, 28), 0xffe9c4, 0, 0, 0, { glow: 1 }).halo(0, 0, -.1, 3.6, c);
DEF.pkBoard = b => { orb(b, 0x9c3a18); board(b, 0, 0); };
DEF.pkPearl = b => { orb(b, 0xb0502c); b.sph(.38, 0, 0, 0, 0xffe3cf, { glow: 1, seg: 16 }); for (let i = 0; i < 6; i++) b.cyl(0, .1, .4, Math.cos(i) * .4, Math.sin(i) * .4, 0, 0xff5a34, { glow: 1, rz: i - 1.57 }); };
DEF.pkUmb = b => { orb(b, 0x9c3a18); b.cyl(.03, .55, .3, 0, .22, 0, 0xd8371f, { seg: 12 }).cyl(.025, .025, .8, 0, -.12, 0, 0xe8cfa8); };
DEF.pkCat = b => {
  orb(b, 0x8a6a48); b.sph(.27, 0, -.14, 0, 0xfff4e6, { sy: 1.1 }).sph(.24, 0, .24, 0, 0xfff4e6).box(.34, .06, .34, 0, .04, 0, RED).sph(.06, 0, -.02, .24, 0xffc046, { glow: 1 }).rod([.2, 0, .1], [.32, .42, .1], .08, .08, 0xfff4e6);
  for (const s of [-1, 1]) b.cyl(0, .09, .18, s * .14, .48, 0, 0xfff4e6, { seg: 4 }).sph(.035, s * .09, .27, .22, INK);
};
function board(b, y = .16, tilt = 0) {
  b.box(.42, .05, 1.1, 0, y, 0, 0xd8371f).box(.42, .05, .32, 0, y + .06, -.68, 0xd8371f, { rx: .4 }).box(.42, .05, .32, 0, y + .06, .68, 0xd8371f, { rx: -.4 }).box(.36, .02, 1.1, 0, y + .035, 0, 0x171012);
  for (const x of [-.18, .18]) for (const z of [-.42, .42]) b.cyl(.07, .07, .07, x, y - .09, z, 0xfff0d8, { rz: Math.PI / 2 });
}
DEF.board = b => { board(b); b.pool(0, 0, 2.4, 0x5a1c0c, .03); };
DEF.umbrella = b => { b.cyl(.04, 1.05, .42, 0, 2.55, 0, 0xc9341e, { seg: 16 }).cyl(.03, .03, 1.6, 0, 1.85, 0, 0xc7a67c); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.rod([0, 2.78, 0], [Math.cos(a) * 1.06, 2.35, Math.sin(a) * 1.06], .012, .016, 0x3a0f08, 3); } };
DEF.shuriken = b => { for (let i = 0; i < 4; i++) b.cyl(0, .11, .36, Math.cos(i * 1.5708) * .16, Math.sin(i * 1.5708) * .16, 0, 0xf4f1f0, { glow: 1, rz: i * 1.5708 - 1.5708, seg: 4, sz: .3 }); b.halo(0, 0, 0, 1.5, 0x8a5a48); };
DEF.kunai = b => { b.cyl(.1, 0, .7, 0, 0, .3, 0xfff0e8, { glow: 1, rx: -Math.PI / 2, seg: 4 }).cyl(.04, .04, .4, 0, 0, -.2, 0x2a0f0b, { rx: Math.PI / 2 }).halo(0, 0, .3, 2.2, 0xa8301a); };
DEF.dseg = b => {
  b.cyl(.5, .5, 1.05, 0, 0, 0, 0xc52d18, { rx: Math.PI / 2, seg: 12 }).cyl(.52, .52, .16, 0, 0, .3, 0xffb65c, { rx: Math.PI / 2, seg: 12, glow: 1 }).cyl(.36, .36, 1.06, 0, -.17, 0, 0xf0c48c, { rx: Math.PI / 2, seg: 10 });
  b.cyl(0, .16, .6, 0, .62, 0, 0xffd08a, { seg: 4, rx: .5 }).cyl(0, .12, .45, 0, .6, .45, 0xffd08a, { seg: 4, rx: .5 });
};
DEF.dhead = b => {
  const G = 0xffc061;
  b.box(1, .72, 1.1, 0, .1, -.4, 0xcf301a).box(.78, .42, .95, 0, .02, -1.3, 0xcf301a).box(.66, .14, .85, 0, -.36, -1.15, 0x8c1d10, { rx: .22 }).box(.5, .06, .7, 0, -.26, -1.2, 0xff8a5c, { glow: 1, rx: .2 });
  for (const s of [-1, 1]) {
    b.sph(.17, s * .42, .42, -.75, 0xfff6dc, { glow: 1 }).sph(.08, s * .46, .44, -.9, INK).halo(s * .42, .42, -.6, 1.6, 0xa8521e);
    b.rod([s * .3, .45, -.1], [s * .55, 1.15, .5], .09, .06, G).rod([s * .55, 1.15, .5], [s * .4, 1.6, .75], .06, .02, G).rod([s * .5, 1.05, .4], [s * .95, 1.35, .6], .05, .02, G);
    b.rod([s * .3, .05, -1.75], [s * 1, .35, -1.6], .035, .03, G).rod([s * 1, .35, -1.6], [s * 1.5, .1, -.8], .03, .01, G).sph(.09, s * .2, .26, -1.72, 0x8c1d10);
    for (let i = 0; i < 4; i++) b.cyl(0, .045, .16, s * .3, -.24, -1.65 + i * .2, 0xffffff, { rx: Math.PI, seg: 4 });
  }
  for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI; b.cyl(0, .17, .9, Math.cos(a) * .62, Math.sin(a) * .5 + .1, .35, i % 2 ? 0xffd08a : 0xff7a3c, { rx: 1.2, rz: a - 1.57, order: 'ZXY', seg: 4, glow: 1 }); }
};

// ---------- distant landmarks (one per district) ----------
const LAND = [
  b => { for (let i = 0; i < 5; i++) { const x = -90 + i * 42; b.rod([x - 4, 0, 0], [x, 34, 0], .5, .3, 0x3d1109, 4).rod([x + 4, 0, 0], [x, 34, 0], .5, .3, 0x3d1109, 4).box(16, .5, .5, x, 26, 0, 0x3d1109).box(11, .5, .5, x, 31, 0, 0x3d1109); for (let k = 0; k < 4; k++) b.box(.7, 1, .5, x, 5 + k * 6, 0, 0x3d1109, { sx: 10 - k * 2 }); } },
  b => { b.cyl(9, 95, 62, 25, 26, -10, 0x742517, { seg: 24 }).cyl(9, 27, 13, 25, 50.5, -9, 0xb98476, { seg: 24 }); },
  b => { for (const [x, h, w] of [[-52, 74, 15], [-33, 90, 13], [48, 60, 18], [72, 82, 14], [16, 44, 20]]) { b.box(w, h, 10, x, h / 2, 0, 0xa03320); for (let r = 0; r < h / 3 - 2; r++) for (let c = 0; c < w / 1.7 - 1; c++) if (Math.random() < .42) b.box(.7, .8, .2, x - w / 2 + 1.3 + c * 1.7, 5 + r * 3, 5.2, 0xf0a070); } },
  b => { let y = 0; for (let i = 0; i < 5; i++) { const w = 21 - i * 2.6; b.box(w * 1.15, 9, w, 0, y + 4, 0, 0x8c2718); b.jroof(w * .45, w, 6, 0, y + 9, 0, 0xa93522, 0); y += 12.5; } b.cyl(.4, .9, 26, 0, y + 10, 0, 0x8c2718); for (let i = 0; i < 9; i++) b.cyl(2.2 - i * .12, 2.2 - i * .12, .7, 0, y + 3 + i * 1.7, 0, 0x8c2718); }
];

// ---------- districts ----------
const ZONES = [
  { jp: '国道', name: 'Midnight highway', top: 0x3d140e, hor: 0xa23520, sun: .0, snow: .12, rails: 0, build: ['gas', 'tree0', 'machiya2', 'tree1'], gap: [17, 9, 11, 9], lamp: 'lamp' },
  { jp: '旧市街', name: 'Tram street', top: 0x561d13, hor: 0xa83a22, sun: 1, snow: .42, rails: 1, build: ['machiya0', 'machiya1', 'machiya2'], gap: [9.4, 9.4, 9.4], lamp: 'oldlamp' },
  { jp: '団地', name: 'Concrete city', top: 0x9c301c, hor: 0xcb4629, sun: 0, snow: .5, rails: 0, build: ['danchi0', 'danchi1', 'tower', 'machiya1'], gap: [16.5, 14.5, 20, 9.6], lamp: 'lamp' },
  { jp: '雪寺', name: 'Temple of snow', top: 0x8d8d98, hor: 0x807a83, sun: 0, snow: .62, rails: 0, build: ['temple', 'stall', 'stall', 'tree2'], gap: [16.5, 5, 5, 8], lamp: 'oldlamp' }
];

// ---------- renderer and scene ----------
const canvas = document.getElementById('c');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const scene = new T.Scene();
scene.fog = new T.FogExp2(0x8a2c1b, .0118);
const cam = new T.PerspectiveCamera(60, 1, .1, 520), rcam = new T.PerspectiveCamera(60, 1, .1, 520);
cam.layers.enable(1);
const hemi = new T.HemisphereLight(0xc6cbdc, 0x4a1a12, .92), back = new T.DirectionalLight(0xff6a48, .55), front = new T.DirectionalLight(0xd9d3e0, .32);
back.position.set(-.4, .7, -1); front.position.set(.5, .8, 1); scene.add(hemi, back, front);
const rt = new T.WebGLRenderTarget(512, 512);

const NOISE = `
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}
float fbm(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.3+ns(p*4.1+3.)*.2;}`;
const skyU = { top: { value: new T.Color() }, hor: { value: new T.Color() }, sun: { value: 0 }, moon: { value: 0 } };
const sky = new T.Mesh(new T.SphereGeometry(480, 32, 20), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor;uniform float sun,moon;${NOISE}
  void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 c=mix(hor,top,smoothstep(.02,.5,h));
  vec2 s=vec2(n.x/-n.z+.27,n.y/-n.z-.22);float r=length(s);
  if(n.z<0.){float disc=smoothstep(.088,.084,r)*smoothstep(-.09,.05,s.y);c=mix(c,vec3(.93,.27,.13),disc*.72*sun);c+=vec3(.3,.07,.03)*exp(-r*7.)*sun;
  float R=mix(.0,.3,moon);float m=smoothstep(R,R-.006,length(s-vec2(.27,.12)))*step(.01,moon);c=mix(c,vec3(1.,.2,.1)*(.85+.2*fbm(s*9.)),m);}
  c+=(hh(gl_FragCoord.xy)-.5)*.022;gl_FragColor=vec4(c,1.);}`
}));
sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

const roadU = { uBend: U.bend, refl: { value: rt.texture }, rm: { value: new T.Matrix4() }, dist: { value: 0 }, rails: { value: 0 }, snow: { value: .2 }, fogC: { value: scene.fog.color }, fogD: { value: scene.fog.density }, sc: { value: new T.Color(0xc4c7d4) }, near: { value: .4 } };
const road = new T.Mesh(new T.PlaneGeometry(260, 300, 40, 130), new T.ShaderMaterial({
  uniforms: roadU,
  vertexShader: `uniform vec2 uBend;uniform mat4 rm;varying vec3 w;varying vec4 r;varying float dp;
  void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;float d=max(0.,-p.z-6.);p.x+=uBend.x*d*d;r=rm*p;vec4 m=viewMatrix*p;dp=-m.z;gl_Position=projectionMatrix*m;}`,
  fragmentShader: `uniform sampler2D refl;uniform float dist,rails,snow,fogD;uniform vec3 fogC,sc;varying vec3 w;varying vec4 r;varying float dp;${NOISE}
  void main(){vec2 p=vec2(w.x,w.z-dist);float ax=abs(w.x);
  float dx=w.x-2.4*clamp(floor(w.x/2.4+.5),-1.,1.);
  float tr=smoothstep(.46,.2,abs(abs(dx)-.58));
  float n=fbm(p*vec2(1.1,.32)),n2=fbm(p*vec2(2.6,1.9)+20.);
  float edge=smoothstep(3.3,4.7,ax);
  float s=smoothstep(.5,.6,n*.7+n2*.3+snow*.55-.16-tr*(.34-edge*.2)+edge*.55);
  float detail=smoothstep(60.,10.,dp);
  vec3 asp=vec3(.052,.042,.046)*(.7+.7*ns(p*vec2(9.,2.5)));
  asp+=vec3(.5,.42,.4)*smoothstep(.055,.03,abs(ax-1.2))*step(.45,fract(p.y*.16))*(1.-snow)*.45*step(ns(p*3.),.75);
  vec3 sn=sc*(.68+.3*fbm(p*1.6)+.1*(ns(p*14.)-.5)*detail);
  sn*=1.-.28*smoothstep(.35,.6,ns(p*vec2(3.,1.2)+9.))*(1.-edge*.6);
  sn=mix(sn,sn*(fogC*1.5+.25),.42);
  vec2 uv=r.xy/r.w*.5+.5;float wob=(ns(p*vec2(5.,1.1))-.5);uv.x+=wob*.022;
  vec3 rf=vec3(0.);for(int i=0;i<7;i++){float k=float(i);rf+=texture2D(refl,uv+vec2((hh(gl_FragCoord.xy+k)-.5)*.006,(k-1.5)*.011*(.5+ns(p*2.)))).rgb;}rf/=7.;
  float wet=.5+.5*smoothstep(.3,.62,ns(p*vec2(.8,.22)+40.));
  float fr=.42+.45*smoothstep(4.,45.,dp);
  vec3 c=mix(asp+rf*wet*fr*1.25,sn,s*.93);
  float rl=smoothstep(.06,.03,abs(abs(dx)-.72))*step(ax,3.9)*rails;c=mix(c,rf*.8+vec3(.2,.15,.15),rl);
  c*=1.-.35*rails*smoothstep(.14,.06,abs(abs(dx)-.72))*step(ax,3.9)*(1.-rl);
  float f=1.-exp(-fogD*fogD*dp*dp);gl_FragColor=vec4(mix(c,fogC,f),1.);}`
}));
road.rotation.x = -Math.PI / 2; road.position.z = -130; road.frustumCulled = false; scene.add(road);

// snowfall: soft flakes plus streaks that stretch with speed
const snowU = { t: { value: 0 }, dz: { value: 0 }, st: { value: 0 }, px: { value: 1 }, cx: { value: 0 }, cy: { value: 0 } };
const SNV = `vec3 fl(vec3 b){vec3 p=b;p.y=mod(b.y-t*(1.4+b.x*.03)-cy,17.)+cy-3.;p.x=mod(b.x+sin(t*.6+b.z)*.7-t*.8+30.-cx,60.)-30.+cx;p.z=mod(b.z+dz,66.)-58.;return p;}`;
const flakes = (() => {
  const N = 1500, P = new Float32Array(N * 3); for (let i = 0; i < N; i++) P.set([rnd(60), rnd(17), rnd(66)], i * 3);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3));
  const a = new T.Points(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: snowU,
    vertexShader: `uniform float t,dz,px,cx,cy;${SNV}void main(){vec4 m=viewMatrix*vec4(fl(position),1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.6+fract(position.x)*1.3)*px*26./-m.z,1.,9.*px);}`,
    fragmentShader: `void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.93,.92,.95,smoothstep(.5,.15,d)*.62);}`
  }));
  const M = 420, Q = new Float32Array(M * 6), E = new Float32Array(M * 2);
  for (let i = 0; i < M; i++) { const v = [rnd(60), rnd(17), rnd(66)]; Q.set([...v, ...v], i * 6); E[i * 2 + 1] = 1; }
  const h = new T.BufferGeometry(); h.setAttribute('position', new T.BufferAttribute(Q, 3)); h.setAttribute('e', new T.BufferAttribute(E, 1));
  const b = new T.LineSegments(h, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: snowU,
    vertexShader: `uniform float t,dz,st,cx,cy;attribute float e;varying float a;${SNV}void main(){vec3 p=fl(position);p.z-=e*st;a=(1.-e)*min(1.,st*.5);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float a;void main(){gl_FragColor=vec4(1.,.9,.86,a*.5);}`
  }));
  for (const o of [a, b]) { o.frustumCulled = false; o.layers.set(1); o.renderOrder = 8; scene.add(o); }
  return a;
})();

// ---------- particles ----------
const FX = (() => {
  const N = 420, P = new Float32Array(N * 3), C = new Float32Array(N * 4), S = new Float32Array(N), L = [];
  for (let i = 0; i < N; i++) L.push({ l: 0 });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('c4', new T.BufferAttribute(C, 4)); g.setAttribute('s', new T.BufferAttribute(S, 1));
  const m = new T.Points(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { px: snowU.px },
    vertexShader: 'attribute vec4 c4;attribute float s;uniform float px;varying vec4 v;void main(){v=c4;vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=s*px*480./max(1.,-m.z);}',
    fragmentShader: 'varying vec4 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v.rgb,v.a*smoothstep(.5,.2,d));}'
  })); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 9; scene.add(m);
  let k = 0;
  return {
    emit(n, x, y, z, col, o = {}) {
      _c.set(col); const sp = o.sp || 4;
      for (let i = 0; i < n; i++) { const q = L[k = (k + 1) % N]; Object.assign(q, { x: x + rnd(-1, 1) * (o.w || .2), y: y + rnd(-1, 1) * (o.h || .2), z: z + rnd(-.2, .2), vx: rnd(-sp, sp), vy: rnd(-sp * .3, sp) + (o.up || 0), vz: rnd(-sp, sp) * .6 + (o.vz || 0), l: 1, d: 1 / rnd(.3, o.life || .8), g: o.g === undefined ? 9 : o.g, s: rnd(.4, 1) * (o.s || .12), r: _c.r, gg: _c.g, b: _c.b }); }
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

// ---------- people ----------
const part = fn => { const b = new Builder(); fn(b); return inst(b.make()); };
function makeFighter(o = {}) {
  const robe = o.robe ?? 0x2b2024, trim = o.trim ?? RED, pants = o.pants ?? 0x1c1518, skin = 0xc99474;
  const root = new T.Group(), body = new T.Group(); root.add(body); body.position.y = .88;
  body.add(part(b => {
    b.cyl(.27, .33, .72, 0, .36, 0, robe, { sz: .72, seg: 12 }).cyl(.335, .34, .13, 0, .06, 0, trim, { sz: .76, seg: 12 }).cyl(.34, .4, .3, 0, -.14, 0, robe, { sz: .78, seg: 12 });
    b.box(.2, .12, .1, 0, .06, .27, trim).box(.7, .12, .3, 0, .68, 0, robe).cyl(.09, .1, .14, 0, .78, 0, skin).sph(.17, 0, .93, 0, o.mask ? 0x17100f : skin);
    if (o.mask) b.box(.27, .07, .1, 0, .95, -.13, skin);
    if (o.oni) { b.sph(.2, 0, .93, -.03, 0xd23218).box(.24, .06, .08, 0, .84, -.2, CREAM, { glow: 1 }); for (const s of [-1, 1]) b.cyl(0, .05, .3, s * .12, 1.16, -.05, 0xffe0b0, { rz: -s * .3 }).sph(.045, s * .08, .97, -.2, 0xffe27a, { glow: 1 }).sph(.2, s * .36, .66, 0, robe).sph(.12, s * .42, .74, 0, trim); for (let i = 0; i < 9; i++) b.cyl(0, .09, .34, Math.cos(i / 8 * 3.14) * .17, .98 + Math.sin(i / 8 * 3.14) * .12, .1, 0xe8e0dc, { rx: .9, rz: i / 8 * 3.14 - 1.57, order: 'ZXY' }); }
    else if (o.hat === 'kasa') b.cyl(.02, .5, .24, 0, 1.08, 0, o.straw ?? 0xb98c5c, { seg: 18 }).cyl(.5, .5, .02, 0, .965, 0, 0x5c3f28, { seg: 18 }).cyl(.03, .3, .1, 0, 1.19, 0, o.straw ? o.straw : 0xd9d2cf, { seg: 14 });
    else if (o.hat === 'band') b.cyl(.178, .178, .07, 0, 1, 0, trim).box(.05, .05, .34, .05, 1, .3, trim, { ry: .2 }).sph(.1, 0, 1.13, .05, 0x120c0c);
    else if (o.hat === 'jingasa') b.cyl(.06, .34, .2, 0, 1.08, 0, 0x37191a, { seg: 12 }).cyl(.35, .35, .03, 0, .98, 0, trim, { seg: 12 });
    // sheathed blade across the back
    if (!o.oni) b.box(.055, 1.15, .08, .04, .42, .3, 0x5e1710, { rz: .85 }).box(.15, .04, .13, -.4, .81, .3, 0xe0b26a, { rz: .85 }).box(.05, .3, .07, -.54, .93, .3, CREAM, { rz: .85 });
  }));
  const limb = (parent, x, y, fn) => { const g = new T.Group(); g.position.set(x, y, 0); g.add(part(fn)); parent.add(g); return g; };
  const leg = s => { const u = limb(body, s * .15, -.12, b => b.cyl(.15, .18, .44, 0, -.2, 0, pants, { seg: 9 })); const l = limb(u, 0, -.4, b => b.cyl(.16, .1, .3, 0, -.1, 0, pants, { seg: 9 }).cyl(.065, .055, .2, 0, -.27, 0, o.white ? CREAM : 0x3a2a2c).box(.13, .08, .28, 0, -.36, -.05, 0x8f6a48)); return [u, l]; };
  const arm = s => limb(body, s * .33, .64, b => b.cyl(.1, .17, .44, 0, -.2, 0, robe, { seg: 9 }).cyl(.05, .05, .2, 0, -.48, 0, skin).sph(.065, 0, -.6, 0, skin));
  const L = leg(-1), R = leg(1), aL = arm(-1), aR = arm(1);
  const coat = limb(body, 0, 0, b => b.cyl(.3, .44, .62, 0, -.28, .1, robe, { sz: .5, seg: 9 })); coat.position.z = .08;
  const sword = part(b => o.oni ? b.cyl(.13, .07, 1.3, 0, -.6, -.65, 0x2a1a18, { rx: Math.PI / 2 }).cyl(.15, .15, .1, 0, -.6, -1.1, 0xffb060, { rx: Math.PI / 2, glow: 1 }).cyl(.14, .14, .1, 0, -.6, -.8, 0xffb060, { rx: Math.PI / 2, glow: 1 })
    : b.box(.03, .07, 1.05, 0, -.6, -.68, 0xf6f3f6, { glow: 1 }).box(.14, .14, .03, 0, -.6, -.14, 0xe0b26a).box(.045, .06, .3, 0, -.6, .02, INK));
  aR.add(sword); sword.visible = !!o.armed || !!o.oni;

  return { root, body, L, R, aL, aR, coat, sword, ph: rnd(6), slashT: 0, flip: 0, armed: !!o.armed || !!o.oni };
}
// mode: run, air, slide, stand, ride, fall
function animate(f, dt, mode, rate = 1) {
  f.ph += dt * 13.5 * rate; const s = Math.sin(f.ph), c = Math.cos(f.ph), B = f.body, k = 16;
  let bx = 0, by = .88, l = [0, 0, 0, 0], a = [0, 0], az = .14, cx = .5, bry = 0;
  if (mode === 'run') { bx = -.34; by = .84 + Math.abs(c) * .09; l = [s * 1.05, -.25 - Math.max(0, c) * 1.35, -s * 1.05, -.25 - Math.max(0, -c) * 1.35]; a = f.armed ? [s * -.8, .9 + s * .15] : [-1.15 + s * .12, -1.15 - s * .12]; cx = -.75 + s * .1; }
  else if (mode === 'air') { bx = -.2; l = [1.15, -1.5, .3, -1.1]; a = [-.6, -.6]; az = .8; cx = -.9; }
  else if (mode === 'slide') { bx = .95; by = .36; l = [.75, -.15, .3, -.9]; a = [-.9, .5]; az = .5; cx = -.3; }
  else if (mode === 'ride') { bx = -.14; by = .82 + s * .01; bry = -1.05; l = [.42, -.5, -.42, -.35]; a = [.5, -.5]; az = .75; cx = -.3; }
  else if (mode === 'stand') { bx = -.02; by = .9 + Math.sin(f.ph * .12) * .008; l = [.04, 0, -.05, 0]; a = [.05, .12]; cx = -.05 + Math.sin(f.ph * .1) * .05; az = .1; }
  else if (mode === 'fall') { bx = 1.4; by = .3; l = [.5, -.5, .1, -.2]; a = [2.6, 2.2]; az = .7; }
  if (f.flip > 0) { f.flip = Math.max(0, f.flip - dt * 1.55); }
  B.rotation.x = f.flip > 0 ? bx - f.flip * Math.PI * 2 * (f.flip < 1 ? 1 : 0) : damp(B.rotation.x % 6.283, bx, k, dt);
  B.rotation.y = damp(B.rotation.y, bry, k, dt); B.position.y = damp(B.position.y, by, k, dt);
  const j = [[f.L[0], l[0]], [f.L[1], l[1]], [f.R[0], l[2]], [f.R[1], l[3]], [f.aL, a[0]], [f.aR, a[1]], [f.coat, cx]];
  for (const [o, v] of j) o.rotation.x = damp(o.rotation.x, v, 26, dt);
  f.aL.rotation.z = damp(f.aL.rotation.z, -az, k, dt); f.aR.rotation.z = damp(f.aR.rotation.z, az, k, dt);
  if (f.slashT > 0) {
    f.slashT -= dt; const t = 1 - f.slashT / .28; f.sword.visible = true;
    f.aR.rotation.x = 1.5; f.aR.rotation.z = lerp(1.9, -1.5, clamp(t * 1.4, 0, 1)); B.rotation.y = lerp(-.8, .7, clamp(t * 1.4, 0, 1));
  } else f.sword.visible = f.armed;
}
class Scarf {
  constructor(col, n = 12) {
    this.n = n; this.p = Array.from({ length: n }, () => new T.Vector3());
    this.g = new T.BufferGeometry(); this.a = new Float32Array(n * 6); this.g.setAttribute('position', new T.BufferAttribute(this.a, 3));
    const I = []; for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.g.setIndex(I);
    this.m = new T.Mesh(this.g, bendy(new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }))); this.m.frustumCulled = false; scene.add(this.m);
  }
  tick(x, y, z, t, v) {
    const p = this.p, step = .17; p[0].set(x, y, z);
    for (let i = 1; i < this.n; i++) {
      const q = p[i], w = i / this.n;
      q.x = lerp(q.x, p[i - 1].x + Math.sin(t * 9 - i * .75) * .05 * w * 2, .55);
      q.y = lerp(q.y, p[i - 1].y + Math.sin(t * 11 - i * .8) * .055 - (v < 2 ? .16 : .02), .6);
      q.z = p[i - 1].z + (v < 2 ? .03 : step);
    }
    for (let i = 0; i < this.n; i++) { const h = .09 + i * .006, q = p[i]; this.a.set([q.x - h * .45, q.y + h, q.z, q.x + h * .45, q.y - h, q.z], i * 6); }
    this.g.attributes.position.needsUpdate = true;
  }
}
class Dragon {
  constructor(n) { this.n = n; this.g = new T.Group(); this.h = part(DEF.dhead); this.s = []; this.g.add(this.h); for (let i = 0; i < n; i++) { const o = get('dseg'); this.s.push(o); this.g.add(o); } scene.add(this.g); this.g.visible = false; }
  // f(i) returns the point of joint i; the head is joint 0
  pose(f) {
    const a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 1, 0), m = new T.Matrix4(), aim = (o, from, to) => o.quaternion.setFromRotationMatrix(m.lookAt(to, from, up));
    f(-1, a); f(0, b); this.h.position.copy(b); aim(this.h, a, b);
    this.s.forEach((o, i) => { f(i, a); f(i + 1, b); o.position.copy(a).lerp(b, .5); aim(o, a, b); const k = i > this.n - 7 ? (this.n - i) / 7 : 1; o.scale.set(k, k, a.distanceTo(b) / 1.05 + .12); });
  }
}
