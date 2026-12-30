'use strict';
// Streets, vehicles and props. Hand-placed geometry wearing the scanned materials, plus the Blender models.
const mat4 = (x, y, z, o = {}) => new T.Matrix4().compose(new T.Vector3(x, y, z),
  new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ')), new T.Vector3(o.sx || 1, o.sy || 1, o.sz || 1));
const SNOW = 0xd3d5df, INK = 0x17100f, WOOD = 0x3a2a24, WARM = 0xffb566, RED = 0xc02a14, EMBER = 0xff4a22, CREAM = 0xe9dcc8;
const BONE = 0x4d4038, IRON = 0x2a2728;
// surface presets: layer, tiles per metre, roughness, metalness, how much snow settles
const SURF = { plain: [0, .5, 1, 0, 1], wood: [1, .42, 1, 0, 1], cedar: [2, .55, 1.1, 0, 1], stone: [3, .42, 1, 0, 1], tile: [4, .55, .9, 0, 1], concrete: [5, .3, 1.05, 0, 1], plaster: [6, .3, 1, 0, 1], metal: [7, .8, .75, .55, 1], bark: [8, .8, 1.1, 0, 1], snow: [9, .35, 1.2, 0, 0], straw: [10, 1, 1.1, 0, 1], leather: [11, 2, 1, 0, .3], cloth: [12, 2.4, 1.1, 0, .5], asphalt: [13, .4, 1, 0, 1], scales: [14, .9, .85, .15, .3], paint: [15, .5, 1, .1, 1], chrome: [0, .5, .3, .95, .3], glass: [0, .5, .12, .1, .5], iron: [0, 1.2, .6, .6, .8] };
const N1 = (x, z) => Math.sin(x * 2.1 + z * 1.3) * .5 + Math.sin(x * 4.7 - z * 3.1 + 1) * .3 + Math.sin(x * 9.1 + z * 7.7) * .2;
// a wind-rounded slab of settled snow
function drift(w, h, d) {
  const a = Math.min(14, Math.max(4, Math.ceil(w / .4))), b = Math.min(26, Math.max(4, Math.ceil(d / .4))), g = new T.PlaneGeometry(w, d, a, b); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, r = Math.min(.32, w * .3, d * .3), o = rnd(50), t = Math.max(h, .1) * 1.35;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)), k = Math.min(1, e / r), f = Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)); p.setY(i, -h / 2 + t * f * (1 + N1(x + o, z + o) * .32)); if (k <= 0) { p.setX(i, x * (1 + .03 * N1(z * 2 + o, 1))); p.setZ(i, z * (1 + .015 * N1(x * 2 + o, 2))); } }
  g.computeVertexNormals(); g.userData.top = 1; return g;
}
class Builder {
  constructor() { this.b = { lit: [], glow: [], halo: [], sign: [], pool: [] }; this.s = 'plain'; this.lamps = []; }
  t(name) { this.s = name; return this; }
  add(geo, col, x, y, z, o = {}) { this.b[o.k || (o.glow ? 'glow' : 'lit')].push({ geo, col, m: mat4(x, y, z, o), s: SURF[o.t || (col === SNOW ? 'snow' : this.s)], sw: o.sw, us: o.us }); return this; }
  box(w, h, d, x, y, z, c, o = {}) {
    if (c === SNOW && !o.glow) return this.add(drift(w, h, d), c, x, y, z, o);
    const bv = o.bv; if (!bv) return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, o);
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], q = [0, 0, 0], e = [0, 0, 0];
    for (let i = 0; i < p.count; i++) { let l = 0; for (let k = 0; k < 3; k++) { const v = p.getComponent(i, k); q[k] = Math.abs(Math.abs(v) - H[k]) < 1e-5 ? v : Math.sign(v) * (H[k] - bv); const c0 = clamp(q[k], -(H[k] - bv), H[k] - bv); e[k] = q[k] - c0; q[k] = c0; l += e[k] ** 2; } l = Math.sqrt(l) || 1; p.setXYZ(i, q[0] + e[0] / l * bv, q[1] + e[1] / l * bv, q[2] + e[2] / l * bv); n.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
    g.userData.box = 1; return this.add(g, c, x, y, z, o);
  }
  cyl(rt, rb, h, x, y, z, c, o = {}) { return this.add(new T.CylinderGeometry(rt, rb, h, o.seg || 12), c, x, y, z, o); }
  sph(r, x, y, z, c, o = {}) { return this.add(new T.SphereGeometry(r, o.seg || 14, o.seg2 || 9), c, x, y, z, o); }
  rod(a, b, r0, r1, c, seg = 6, o = {}) {
    const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), L = D.length(), g = new T.CylinderGeometry(r1, r0, L, seg, 1, true); g.translate(0, L / 2, 0);
    g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize()))); return this.add(g, c, ...a, o);
  }
  halo(x, y, z, s, c) { return this.add(new T.PlaneGeometry(s, s), c, x, y, z, { k: 'halo' }); }
  pool(x, z, s, c, y = .06) { return this.add(new T.PlaneGeometry(s * 1.25, s * 1.25), c, x, y, z, { k: 'pool', rx: -Math.PI / 2 }); }
  lamp(x, y, z, c = 0xffa860, p = 1) { this.lamps.push({ x, y, z, c, p }); return this; }
  sign(i, w, h, x, y, z, ry = 0) { const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setX(k, (i + uv.getX(k) * .98 + .01) / 8); return this.add(g, 0xffffff, x, y, z, { k: 'sign', ry }); }
  mesh(name, x, y, z, o = {}) { return this.add(o.tint ? tinted(name, o.tint) : ASSETS.M[name], null, x, y, z, { ...o, raw: 1 }); }
  lantern(x, y, z, r, c = 0xff5a34) { // ribbed paper chochin
    const g = new T.SphereGeometry(r, 18, 22), p = g.attributes.position, C = new Float32Array(p.count * 3), warm = c === 0xff5a34 || c === EMBER; _c.set(warm ? 0xff4a20 : 0xffc07a);
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) / r, rib = Math.abs(Math.sin(v * 17)), k = 1 + rib * .045; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 1.25, p.getZ(i) * k); const b = (.16 + .84 * rib) * (1.05 - .6 * v * v) * (1 - .25 * v); C.set([_c.r * b, _c.g * b * (warm ? .8 + .5 * (1 - v * v) : 1), _c.b * b], i * 3); }
    g.setAttribute('color', new T.BufferAttribute(C, 3)); this.add(g, null, x, y, z, { glow: 1 });
    this.cyl(r * .5, r * .56, r * .24, x, y + r * 1.22, z, INK, { t: 'paint', seg: 14 }).cyl(r * .56, r * .48, r * .24, x, y - r * 1.22, z, INK, { t: 'paint', seg: 14 }).rod([x, y - r * 1.3, z], [x, y - r * 2.1, z], r * .09, r * .15, RED, 6, { t: 'cloth' }).rod([x, y + r * 1.3, z], [x, y + r * 1.7, z], .012, .012, INK, 4);
    return this.halo(x, y, z + r + .02, r * 6, warm ? 0x8c2010 : 0x8a5a2c);
  }
  // sweeping temple roof with upturned corners, laid with tile
  jroof(top, bot, h, x, y, z, col, snow = .5, o = {}) {
    const P = [], C = [], I = [], UV = [], S = 28, R = 16, sz = o.sz || 1, a = new T.Color(col), b = new T.Color(SNOW), sn = [];
    for (let s = 0; s < 4; s++) for (let r = 0; r <= R; r++) for (let i = 0; i <= S; i++) {
      const t = r / R, u = i / S * 2 - 1, H = lerp(top, bot, t), yy = h * Math.pow(1 - t, 1.7) + h * .28 * Math.pow(t, 4) * Math.pow(Math.abs(u), 3), ridge = snow ? Math.abs(Math.sin(u * H * 5.5)) * .09 : 0;
      const v = [u * H, yy + ridge, H], an = s * Math.PI / 2, cs = Math.cos(an), si = Math.sin(an); P.push(v[0] * cs + v[2] * si, v[1], (-v[0] * si + v[2] * cs) * sz);
      const k = !snow ? 0 : clamp((.95 - t * .55 + N1(u * H, t * 5 + s * 3) * .35 - (ridge > .06 ? .25 : 0)) * 1.4 - .3, 0, 1); _c.copy(a).multiplyScalar(.55 + ridge * 6).lerp(b, k); C.push(_c.r, _c.g, _c.b); UV.push(u * H * .55, (1 - t) * (h + bot - top) * .55);
      if (r < R && i < S) { const q = s * (R + 1) * (S + 1) + r * (S + 1) + i; I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); g.userData.uvm = 1;
    this.add(g, null, x, y, z, { t: 'tile' });
    if (snow) { this.box(top * 2.1, .5, top * 2.1 * sz, x, y + h, z, 0x35201a, { t: 'tile' }).box(top * 2.2, .2, top * 2.2 * sz, x, y + h + .3, z, SNOW); const n = Math.floor(bot * 2 / .55); for (let i = 0; i < n; i++) { const u = -bot * .93 + (i + .5) * bot * 1.86 / n; this.box(.13, .16, bot * .5, x + u, y - .12, z + (bot * .78) * sz, 0x4a2a20, { t: 'cedar' }).box(bot * .5, .16, .13, x - bot * .78, y - .12, z + u * sz, 0x4a2a20, { t: 'cedar' }); } }
    return this.box(bot * 1.9, .14, bot * 1.9 * sz, x, y - .02, z, 0x261612, { t: 'cedar' });
  }
  gable(w, h, d, x, y, z, col, snow = true) { // pitched tile roof along z, with rafters and snow that has slid a little
    const a = Math.atan2(h, w / 2), L = Math.hypot(h, w / 2) + .1;
    for (const s of [-1, 1]) {
      this.box(L, .14, d, x + s * w / 4, y + h / 2, z, 0x8b8f98, { rz: -s * a, t: 'tile', sw: 1 }).box(L * .98, .1, d * .99, x + s * w / 4, y + h / 2 - .13, z, 0x35241d, { rz: -s * a, t: 'cedar' });
      if (snow) { let q = -d / 2; while (q < d / 2 - .3) { const l = Math.min(rnd(1.4, 3.4), d / 2 - q), k = rnd(.72, .95); this.box(L * k, rnd(.2, .34), l, x + s * (w / 4 * .98 - (1 - k) * w * .2), y + h / 2 + .19 + (1 - k) * h * .42, z + q + l / 2, SNOW, { rz: -s * a }); q += l; } }
    }
    for (let i = -d / 2 + .3; i < d / 2; i += .62) this.box(.7, .1, .09, x - w / 2 + .2, y - .02, z + i, 0x3a2820, { rz: a, t: 'cedar' });
    return this.cyl(.17, .17, d + .12, x, y + h + .06, z, 0x6d7078, { rx: Math.PI / 2, t: 'tile', seg: 10 }).box(.36, .22, d + .05, x, y + h + .24, z, snow ? SNOW : col);
  }
  make() {
    const out = {}; out.lamps = this.lamps;
    for (const k in this.b) if (this.b[k].length) {
      let nv = 0, ni = 0; for (const { geo } of this.b[k]) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), W = new Float32Array(nv * 2), M = k === 'lit' ? new Float32Array(nv * 4) : null, I = new Uint32Array(ni); let b = 0, q = 0;
      for (const { geo, col, m, s, sw, us } of this.b[k]) {
        const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, gc = geo.attributes.color, am = geo.attributes.aM, nm = new T.Matrix3().getNormalMatrix(m), n = pos.count, S = s[1] * (us || 1), G = geo.parameters || {}, flat = geo.type === 'BoxGeometry' || geo.type === 'ExtrudeGeometry' || geo.userData.flat, ou = rnd(1), ov = rnd(1);
        if (col !== null) _c.set(col); const du = geo.type.startsWith('Cyl') ? 6.283 * Math.max(G.radiusTop, G.radiusBottom) : geo.type.startsWith('Sph') ? 6.283 * G.radius : 1, dv = geo.type.startsWith('Cyl') ? G.height : geo.type.startsWith('Sph') ? 3.14 * G.radius : 1, hf = m.elements;
        const flip = m.determinant() < 0;
        for (let i = 0; i < n; i++) {
          const j = (b + i) * 3; _p.fromBufferAttribute(pos, i); _n.fromBufferAttribute(nor, i); const lx = _p.x, ly = _p.y, lz = _p.z, ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
          _p.applyMatrix4(m); P[j] = _p.x; P[j + 1] = _p.y; P[j + 2] = _p.z; _n.applyMatrix3(nm).normalize(); N[j] = _n.x; N[j + 1] = _n.y; N[j + 2] = _n.z;
          if (gc) { C[j] = gc.getX(i); C[j + 1] = gc.getY(i); C[j + 2] = gc.getZ(i); } else { C[j] = _c.r; C[j + 1] = _c.g; C[j + 2] = _c.b; }
          let u = uv ? uv.getX(i) : 0, v = uv ? uv.getY(i) : 0;
          if (k === 'lit' && !am && !geo.userData.uvm) { if (flat || !uv || geo.type === 'PlaneGeometry') { if (geo.userData.top || ay >= ax && ay >= az) { u = lx; v = lz; } else if (ax >= az) { u = lz; v = ly; } else { u = lx; v = ly; } if (sw) [u, v] = [v, u]; u = u * S + ou; v = v * S + ov; } else { u = u * Math.max(1, Math.round(du * S)) + ou; v = v * dv * S + ov; } }
          W[(b + i) * 2] = u; W[(b + i) * 2 + 1] = v; if (M) M.set(am ? [am.getX(i), am.getY(i), am.getZ(i), am.getW(i)] : [s[0], s[3], s[2], s[4]], (b + i) * 4);
        }
        const c = geo.index ? geo.index.count : n; for (let i = 0; i < c; i++) I[q + i] = b + (geo.index ? geo.index.getX(i) : i); if (flip) for (let i = q; i < q + c; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
        q += c; b += n; if (!am) geo.dispose();
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(W, 2)); if (M) g.setAttribute('aM', new T.BufferAttribute(M, 4)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeBoundingBox(); out[k] = g;
    }
    return out;
  }
}
const TINTS = {};
function tinted(name, t) { // recolour the robe, sash, trousers, straw and scarf of a Blender model
  const id = name + JSON.stringify(t); if (TINTS[id]) return TINTS[id]; const s = ASSETS.M[name], g = new T.BufferGeometry(); for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); g.userData = s.userData;
  const c = s.attributes.color.array.slice(), r = s.userData.roles, L = [null, t.robe, t.trim, t.pants, t.straw, t.scarf].map(v => v === undefined || v === null ? null : new T.Color(v)); for (let i = 0; i < r.length; i++) { const q = L[r[i]]; if (q) { c[i * 3] *= q.r; c[i * 3 + 1] *= q.g; c[i * 3 + 2] *= q.b; } } g.setAttribute('color', new T.BufferAttribute(c, 3)); return TINTS[id] = g;
}
function inst(geos) {
  const g = new T.Group(); g.userData.lamps = geos.lamps;
  for (const k in MATS) if (geos[k]) { const m = new T.Mesh(geos[k], MATS[k]); m.frustumCulled = false; if (k === 'halo') m.renderOrder = 5; if (k === 'pool') m.renderOrder = 2; if (k === 'lit') { m.receiveShadow = true; m.castShadow = true; m.customDepthMaterial = depthM; } g.add(m); g.userData[k] = m; } return g;
}
const DEF = {}, GEO = {}, POOL = {};
function get(name) {
  if (!GEO[name]) { const b = new Builder(); DEF[name](b); GEO[name] = b.make(); POOL[name] = []; }
  const o = POOL[name].pop() || inst(GEO[name]); o.userData.n = name; o.visible = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); scene.add(o); return o;
}
function put(o) { scene.remove(o); POOL[o.userData.n].push(o); }

// ---------- buildings: the front faces -x and sits at x=0, the body extends to +x ----------
function shoji(b, x, y, z, h, w, col = WARM) { // lit paper screen in a cedar frame, set back into the wall
  b.box(.05, h, w, x + .1, y, z, col, { glow: 1 }); const F = 0x2a1a14, T0 = { t: 'cedar' }; for (const s of [-1, 1]) b.box(.16, h + .16, .1, x + .04, y, z + s * w / 2, F, T0).box(.16, .1, w + .1, x + .04, y + s * h / 2, z, F, T0);
  const n = Math.max(2, Math.round(w / .42)), r = Math.max(2, Math.round(h / .42)); for (let i = 1; i < n; i++) b.box(.05, h, i % 3 ? .024 : .06, x + .05, y, z - w / 2 + i * w / n, F, T0); for (let i = 1; i < r; i++) b.box(.045, .024, w, x + .05, y - h / 2 + i * h / r, z, F, T0);
}
function machiya(b, v) {
  const L = 9, H = 3.1, wall = [0x6a5a50, 0x80685a, 0x584e4a][v]; b.t('wood');
  b.box(7, H * 2 - .4, L - .4, 4.2, H - .2, 0, wall); b.t('stone').box(7.2, .42, L - .2, 4.15, .21, 0, 0x8a8684).box(.7, .24, 1.6, .3, .12, v === 1 ? 2 : -1.6, 0x9a9694);
  b.t('plaster').box(.08, 1.5, L - .8, .68, 4.6, 0, [0xb7a792, 0x8a7a6a, 0xa59a8c][v]); b.t('cedar');
  for (const z of [-4.2, -1.4, 1.4, 4.2]) b.box(.2, 5.4, .2, .66, 2.9, z, BONE); for (const y of [.5, 2.75, 3.75, 5.35]) b.box(.18, .17, L - .5, .67, y, 0, BONE);
  const zs = v === 1 ? 2 : -1.6; shoji(b, .6, 1.55, zs, 1.9, 2.5); for (let i = 0; i < 15; i++) b.box(.07, 1.85, .055, .52, 1.6, -zs * .9 - 1.3 + i * .19, 0x3a2720);
  b.box(.1, .09, 2.9, .5, .72, -zs * .9, 0x3a2720).box(.1, .09, 2.9, .5, 2.5, -zs * .9, 0x3a2720);
  if (v !== 2) shoji(b, .58, 4.55, v ? -2.6 : 2.6, 1.05, 1.9, v ? 0xff8a4e : WARM); else shoji(b, .58, 4.55, 0, .9, 1.5, 0xff9a5a);
  b.box(.5, .08, 3, .4, 3.98, v ? 2.4 : -2.4, BONE); for (let i = 0; i < 12; i++) b.box(.05, .62, .05, .2, 4.3, (v ? 2.4 : -2.4) - 1.4 + i * .255, BONE); b.box(.07, .06, 3, .2, 4.62, v ? 2.4 : -2.4, BONE);
  b.box(2.1, .1, L, .1, 3.05, 0, 0x8b8f98, { rz: .32, t: 'tile', sw: 1 }); for (let i = 0; i < 15; i++) b.box(1.9, .1, .08, .12, 2.95, -4.2 + i * .6, 0x3a2820, { rz: .32 });
  let q = -L / 2 + .1; while (q < L / 2 - .4) { const l = Math.min(rnd(1.2, 3), L / 2 - .1 - q); b.box(rnd(1.3, 1.85), rnd(.18, .3), l, .16, 3.24, q + l / 2, SNOW, { rz: .32 }); q += l; }
  for (let i = 0; i < 16; i++) b.cyl(.022, 0, rnd(.12, .42), -.88, 2.56, -4.2 + i * .55 + rnd(.2), 0xcfd8e6, { seg: 5, t: 'glass' });
  b.gable(9, 2.3, L + .3, 4.2, 5.7, 0, 0x120b0a); b.lantern(-.5, 2.15, 3.2, .26, v === 2 ? EMBER : 0xffd9a0).lamp(-.9, 2.1, 3.2, v === 2 ? 0xff6a3a : 0xffb070, .8);
  if (v === 1) { b.t('cloth'); for (let i = 0; i < 4; i++) b.box(.025, .8, .66, -.1, 2.25, -3 + i * .69, 0x8a1c10, { rx: rnd(-.03, .03), rz: rnd(-.12, .12) }).box(.03, .3, .3, -.115, 2.25, -3 + i * .69, CREAM, { rx: .785 }); b.t('cedar').rod([-.1, 2.68, -3.5], [-.1, 2.68, -.4], .025, .025, BONE); }
  if (v === 2) b.box(.9, 1.7, .12, -.35, 4.6, -3.08, 0x2a1c16).sign(1, .8, 1.6, -.35, 4.6, -3.015); if (v === 0) b.mesh('barrel', -.1, .0, 3.6, { sx: 1.05, sy: 1.05, sz: 1.05 }).mesh('barrel', -.25, 0, 2.6, { ry: 1 }).box(.6, .12, .6, -.1, 1.05, 3.6, SNOW); if (v === 2) b.mesh('crate', -.15, 0, 1.4, { ry: 1.5 }).mesh('crate', -.1, .47, 1.5, { ry: 1.7, sx: .9, sy: .9, sz: .9 }); if (v === 1) b.mesh('utility', .2, 0, -4, { ry: -1.57 });
  b.t('plain').box(1.7, .3, L, -.1, .06, 0, SNOW).pool(-1.5, 3, 7, 0x70360f).pool(-1.2, zs, 7, 0x6b3c18);
}
[0, 1, 2].forEach(v => DEF['machiya' + v] = b => machiya(b, v));
DEF.gas = b => {
  const c = 0xa8adb8; b.t('concrete').box(8, 3.6, 13, 8, 1.8, 0, 0x9a9da6).box(9, .16, 15, 3, .05, 0, 0x74757c); b.t('metal').box(8.2, .4, 13.2, 8, 3.55, 0, 0x7d1f13);
  b.box(.06, 2, 5, 4.05, 1.5, 1.5, 0xffd09a, { glow: 1 }); b.t('iron'); for (let i = 0; i < 5; i++) b.box(.16, 2.1, .08, 3.96, 1.5, -1 + i * 1.25, 0x4a4548); b.box(.16, .1, 5.1, 3.96, 2.55, 1.5, 0x4a4548).box(.16, .1, 5.1, 3.96, .5, 1.5, 0x4a4548).box(.12, 2.3, 1.2, 3.92, 1.2, -4, 0x4a4446); for (let i = 0; i < 7; i++) b.box(.5, rnd(.3, .9), .5, 4.4, .9, -.7 + i * .7, pick([0x6a2418, 0x3c4a5a, 0x7a6a4a]), { t: 'plain' });
  b.box(8.4, .34, 13.4, 8, 3.75, 0, SNOW); b.t('metal').box(8.6, .9, 15, 2.6, 4.5, 0, c); for (const [y, k] of [[4.85, RED], [4.15, EMBER]]) b.box(8.7, .1, 15.1, 2.6, y, 0, k, { glow: 1 }); b.box(8.68, .34, 15.08, 2.6, 4.5, 0, 0xa52314, { t: 'paint' }).box(8.4, .4, 14.6, 2.6, 5.05, 0, SNOW);
  for (const z of [-4.5, 4.5]) { b.t('metal'); b.cyl(.2, .2, 4.2, 1, 2.1, z, c).cyl(.2, .2, 4.2, .4, 2.1, z, c); b.t('concrete').box(2.6, .2, 3.4, 1.2, .1, z + .4, 0x9a9a9c, { bv: .05 }); for (const e of [0, 1.1]) { b.box(.72, 1.55, .52, 1.6, .95, z + e, 0xb02a18, { bv: .05, t: 'paint' }).box(.74, .3, .34, 1.6, 1.45, z + e, 0xffe6c0, { glow: 1 }).box(.76, .1, .56, 1.6, 1.78, z + e, 0xc9c9cc, { t: 'chrome' }).rod([1.2, 1.3, z + e], [1.1, .7, z + e + .15], .025, .025, INK, 6, { t: 'leather' }).rod([1.1, .7, z + e + .15], [1.22, 1.1, z + e + .28], .025, .025, INK, 6, { t: 'leather' }); } }
  for (const z of [-5, 0, 5]) for (const x of [.4, 4]) b.box(.9, .06, .9, x, 4.02, z, 0xfff0d8, { glow: 1 }).halo(x, 3.9, z, 2.4, 0x6b4a34).pool(x, z, 9, 0x8a6038).lamp(x, 3.7, z, 0xffe0b8, 1.6);
  b.t('metal').cyl(.13, .17, 10, -1.6, 5, 6, c).sph(.42, -1.6, 10.2, 6, 0xfff2dc, { glow: 1 }).halo(-1.6, 10.2, 6.5, 5, 0xa86f48); b.mesh('barrel', 3.4, .1, -5.6).mesh('crate', 3.5, .1, -6.6, { ry: .3 });
};
function block(b, w, h, d, col, dens, bal) {
  b.t('concrete').box(w, h, d, w / 2, h / 2, 0, col); const cols = Math.floor(d / 1.9), rows = Math.floor(h / 2.7), W0 = [0xffdcae, 0xffc27a, WARM, 0xcfe0ff];
  for (let r = 0; r < rows; r++) {
    const y = 2.75 + r * 2.7; if (bal) { b.box(1, .14, d - .5, -.42, y - .82, 0, col).box(.1, .85, d - .5, -.9, y - .35, 0, col).box(.14, .06, d - .45, -.9, y + .1, 0, 0x9a9a9e, { t: 'chrome' }); for (let c = 1; c < cols; c += 2) b.box(1, 2.1, .08, -.42, y + .1, -d / 2 + .25 + c * 1.9, col); } else b.box(.14, .16, d + .06, -.03, y - .75, 0, col);
    for (let c = 0; c < cols; c++) { const z = -d / 2 + 1.2 + c * 1.9, on = Math.random() < dens; b.box(.05, bal ? 1.6 : 1.05, 1.1, -.005, y + (bal ? .05 : 0), z, on ? pick(W0) : 0x0c0e14, on ? { glow: 1 } : { t: 'glass' }).box(.1, .07, 1.25, -.03, y + (bal ? .88 : .56), z, 0x6a6668, { t: 'metal' }).box(.09, bal ? 1.6 : 1.05, .05, -.03, y + (bal ? .05 : 0), z, 0x6a6668, { t: 'metal' }).box(.16, .08, 1.25, -.05, y - (bal ? .78 : .56), z, 0x6a6668, { t: 'metal' });
      if (bal && Math.random() < .3) b.box(.34, .6, .8, -.62, y - .42, z + .3, 0xb9b8b4, { t: 'metal' }).cyl(.22, .22, .02, -.8, y - .4, z + .3, 0x3a3a3c, { rz: 1.57, t: 'iron' }); if (bal && Math.random() < .22) for (let k = 0; k < 3; k++) b.box(.03, rnd(.5, .9), .34, -.72, y + .35, z - .4 + k * .4, pick([0xb8b2a8, 0x6a2a20, 0x3c465a, 0x9a8a70]), { t: 'cloth' }); }
    for (let c = 0; c < Math.floor(w / 2.2); c++) { const on = Math.random() < dens * .8; b.box(.95, 1.05, .05, 1.3 + c * 2.2, y, d / 2 + .02, on ? pick(W0) : 0x0c0e14, on ? { glow: 1 } : { t: 'glass' }).box(1.1, .08, .14, 1.3 + c * 2.2, y - .57, d / 2 + .05, 0x6a6668, { t: 'metal' }); }
  }
  for (const z of [-d / 2 + .1, d / 2 - .5]) b.rod([-.12, .3, z], [-.12, h, z], .06, .06, 0x5a5654, 8, { t: 'metal' }); b.box(w + .3, .5, d + .3, w / 2, h, 0, col).box(w, .36, d, w / 2, h + .3, 0, SNOW);
}
function shopfront(b, d) {
  b.t('iron').box(.5, 3, d * .62, -.12, 1.5, 0, 0x2a2224).box(.05, 1.9, d * .5, -.4, 1.35, 0, pick([0xffd09a, 0xff9f5c]), { glow: 1 }); b.t('cedar'); for (let i = 0; i < 9; i++) b.box(.1, 2, .07, -.43, 1.35, -d * .25 + i * d * .0625, 0x2f1f18); b.box(.12, .1, d * .5, -.43, 1.75, 0, 0x2f1f18).box(.12, .45, d * .52, -.42, .3, 0, 0x3a2820);
  b.t('metal').box(1.5, .06, d * .62, -.85, 2.75, 0, 0x7a2014, { rz: .2 }).box(1.35, .18, d * .6, -.85, 2.88, 0, SNOW, { rz: .2 }); b.t('iron').box(1.1, 2.1, .14, -.85, 5, d / 2 - 1.08, 0x221c1c).sign(rnd(8) | 0, 1, 2, -.85, 5, d / 2 - 1).box(.9, 1.7, .14, -.75, 4.2, -.08, 0x221c1c).sign(rnd(8) | 0, .8, 1.6, -.75, 4.2, 0);
  b.halo(-.85, 5, d / 2 - .9, 4, 0x5e2614).pool(-2, 0, 11, 0x8a4418).lamp(-1.6, 2.3, 0, 0xffa060, 1.2).mesh('utility', -.55, 0, d / 2 - .5, { ry: -1.57 }).mesh('crate', -.7, 0, -d / 2 + 1.2, { ry: 1.3 }).mesh('barrel', -.8, 0, -d / 2 + 2.4); b.box(1.6, .3, d, -.6, .05, 0, SNOW);
}
DEF.danchi0 = b => { block(b, 13, 33, 15, 0x8c5a50, .2, true); b.t('metal').cyl(1.4, 1.4, 2, 5, 34.2, 0, 0x6a5a56).cyl(.05, .05, 6, 9, 36, 3, IRON).box(.06, .06, 2.4, 9, 38, 3, IRON); shopfront(b, 15); };
DEF.danchi1 = b => { block(b, 11, 22, 13, 0x74605a, .28, false); b.t('metal').box(.06, 5, .06, 4, 24, 0, IRON); shopfront(b, 13); };
DEF.tower = b => {
  b.t('concrete').box(16, 40, 18, 8.5, 25, 0, 0x8c4a3c); for (let i = 0; i < 18; i++) b.box(.45, 40, .3, .35, 25, -8.5 + i, 0x7a3a2e); for (let i = 0; i < 16; i++) b.box(.3, 40, .45, 1 + i, 25, 9.1, 0x7a3a2e); for (let j = 0; j < 13; j++) b.box(.3, .5, 18, .42, 6 + j * 3, 0, 0x6a3228);
  for (let j = 0; j < 13; j++) for (let i = 0; i < 17; i++) { const on = Math.random() < .2; b.box(.05, 2.2, .62, .48, 7.5 + j * 3, -8 + i, on ? pick([0xffdcae, 0xffc27a, 0xcfe0ff]) : 0x0c0e14, on ? { glow: 1 } : { t: 'glass' }); }
  for (const z of [-7, 0, 7]) b.cyl(.8, .8, 5, 1.6, 2.5, z, 0x8f4a3c, { seg: 22 }); b.box(.1, 3.4, 16, 3.4, 1.9, 0, 0xff9a5c, { glow: 1 }); b.t('iron'); for (let i = 0; i < 9; i++) b.box(.24, 3.5, .1, 3.3, 1.9, -8 + i * 2, 0x4a3a36); b.box(.24, .12, 16, 3.3, 2.5, 0, 0x4a3a36);
  for (let i = 0; i < 6; i++) b.sph(.16, 1, 4.9, -7.5 + i * 3, 0xffd8a8, { glow: 1 }).halo(1, 4.9, -7.3 + i * 3, 1.4, 0xffc48c); b.pool(-1.5, 0, 18, 0x84401c).lamp(-.4, 4.2, 0, 0xffb070, 1.5).box(3, .3, 18, -.4, .05, 0, SNOW);
};
DEF.temple = b => {
  const R = 0x9c2c18; b.t('stone').box(9, .8, 14, 6, .4, 0, 0x9a9698); for (let i = 0; i < 3; i++) b.box(.4, .26 * (3 - i), 4, 1.3 - i * .38, .13 * (3 - i), 0, 0xa09c9e); b.t('plaster').box(7.6, 3.7, 11.6, 6.1, 2.6, 0, 0xc4b49e); b.t('cedar');
  for (let i = 0; i < 6; i++) { const z = -5.5 + i * 2.2; b.cyl(.2, .22, 3.8, 1.7, 2.6, z, R, { seg: 18, t: 'paint' }).cyl(.3, .32, .22, 1.7, .9, z, 0x8a8688, { t: 'stone' }).box(1.1, .2, .2, 1.55, 4.15, z, R).box(.2, .2, 1.1, 1.7, 4.3, z, R).box(.7, .18, .18, 1.35, 4.4, z, 0xd9b26a); } b.box(.26, .3, 12.6, 1.7, 3.95, 0, R).box(.18, .16, 12.4, 1.6, 1.5, 0, R).box(.16, .12, 12.4, 1.6, 2, 0, R);
  b.jroof(2.2, 6.4, 3.4, 6, 4.6, 0, 0x7c8088, .5, { sz: 1.35 }); for (let i = 0; i < 3; i++) shoji(b, 2.05, 2.3, -3.2 + i * 3.2, 2.2, 1.9, 0xff9a5a); for (let i = 0; i < 6; i++) b.lantern(-.5, 3.3, -6 + i * 2.4, .46); b.rod([-.5, 4.12, -7.4], [-.5, 4.12, 7.4], .02, .02, INK, 4).pool(-1.5, 0, 17, 0x9a3414).lamp(-1, 3, -3, 0xff7040, 1.3).lamp(-1, 3, 3, 0xff7040, 1.3).box(2, .3, 14, -.2, .05, 0, SNOW);
};
DEF.stall = b => {
  b.t('cedar').box(2.4, .9, 3.6, 1.6, .45, 0, 0x8a5a40).box(2.5, .07, 3.7, 1.6, .94, 0, 0xc79a6c, { bv: .02 }); for (let i = 0; i < 9; i++) b.box(.04, .85, .05, .38, .45, -1.7 + i * .42, 0x5a3a2a); b.box(.05, .9, 3.2, 2.75, 1.6, 0, 0xffc080, { glow: 1 });
  for (const z of [-1.7, 1.7]) b.box(.09, 2.6, .09, .5, 1.3, z, BONE).box(.09, 2.6, .09, 2.7, 1.3, z, BONE); b.t('cloth'); for (let i = 0; i < 8; i++) b.box(2.9, .035, .455, 1.5, 2.75, -1.6 + i * .455, i % 2 ? 0xd8cbb6 : 0xa82414, { rz: .16 }).box(.03, .3, .44, .08, 2.38, -1.6 + i * .455, i % 2 ? 0xd8cbb6 : 0xa82414, { rz: rnd(-.1, .1) });
  b.box(2.5, .22, 3.3, 1.65, 2.9, 0, SNOW, { rz: .16 }).lantern(-.05, 1.95, -1.4, .24).lantern(-.05, 1.95, 1.4, .24).pool(-.6, 0, 9, 0x9a4014).lamp(.6, 2, 0, 0xff9050, 1.1); b.t('plain'); for (let i = 0; i < 12; i++) b.cyl(.09, .07, .12, rnd(.8, 1.3), 1.03, -1.5 + i * .27, pick([0x8a2a1a, 0xd8cbb8, 0x3a4456]), { seg: 12 }); for (let i = 0; i < 3; i++) b.cyl(.06, .045, .28, 1.9, 1.1, -1 + i * .7, 0x6a4a38); b.mesh('barrel', .1, 0, 2.3).mesh('andon', .9, .97, 1.5).sph(.07, .9, 1.2, 1.5, 0xffa04a, { glow: 1 });
};
[0, 1, 2].forEach(v => DEF['tree' + v] = b => {
  b.t('bark'); const grow = (p, dir, len, r, d) => {
    let q = p, D = dir; const n = d > 3 ? 3 : 2; for (let i = 0; i < n; i++) { const w = new T.Vector3(D[0] + rnd(-.16, .16), D[1] + rnd(-.1, .12), D[2] + rnd(-.16, .16)).normalize(), e = [q[0] + w.x * len / n, q[1] + w.y * len / n, q[2] + w.z * len / n], k0 = lerp(1, .68, i / n), k1 = lerp(1, .68, (i + 1) / n); b.rod(q, e, r * k0, r * k1, 0x6a5a52, d > 3 ? 10 : d > 1 ? 6 : 3); if (d > 0 && Math.abs(w.y) < .88) b.rod([q[0], q[1] + r * .75, q[2]], [e[0], e[1] + r * .5, e[2]], r * k0 * .6 + .008, r * k1 * .5 + .006, SNOW, 5); q = e; D = [w.x, w.y, w.z]; }
    if (!d) return; for (let i = 0; i < (d > 3 ? 3 : d > 1 ? 3 : 2); i++) { const w = new T.Vector3(D[0] + rnd(-.8, .8), D[1] + rnd(-.3, .45), D[2] + rnd(-.8, .8)).normalize(); grow(q, [w.x, w.y, w.z], len * rnd(.62, .84), r * .6, d - 1); }
  };
  grow([0, 0, 0], [-.05, 1, 0], 3.1, .34, 5); for (let i = 0; i < 5; i++) { const a = i * 1.26; b.rod([Math.cos(a) * .1, .7, Math.sin(a) * .1], [Math.cos(a) * .75, -.05, Math.sin(a) * .75], .22, .08, 0x6a5a52, 7); } b.add(new T.SphereGeometry(1.2, 22, 10), SNOW, 0, 0, 0, { sy: .25 });
});
const wire = (b, x0, x1, y, L) => { const f = t => [lerp(x0, x1, t), y - Math.sin(t * Math.PI) * 1.1, -t * L]; for (let i = 0; i < 10; i++) b.rod(f(i / 10), f((i + 1) / 10), .018, .018, 0x141012, 3, { t: 'leather' }); };
DEF.pole = b => {
  b.t('concrete').cyl(.12, .19, 10.5, 0, 5.25, 0, 0x9a9490, { seg: 16 }); b.t('metal'); for (const y of [9.6, 8.7]) { b.box(2.4, .1, .1, 0, y, 0, 0x7a7674); for (const x of [-1, -.5, .5, 1]) { for (let i = 0; i < 3; i++) b.cyl(.07, .07, .035, x, y + .09 + i * .055, 0, 0xc9c4bc, { t: 'glass', seg: 10 }); wire(b, x, x, y + .26, 30); } }
  b.cyl(.28, .28, .9, .38, 7.8, 0, 0x8a8a8c, { seg: 18 }).cyl(.3, .3, .06, .38, 8.26, 0, 0x6a6a6c).box(.5, .08, .1, .2, 7.5, 0, 0x5a5a5c).box(.4, .7, .25, -.05, 2.6, .24, 0x8a8c90); for (let i = 0; i < 9; i++) b.rod([-.17, 3 + i * .5, 0], [-.36, 3 + i * .5, 0], .015, .015, IRON, 4); b.box(.03, .9, .3, -.2, 1.8, 0, 0xb8b0a0, { t: 'paint' }).add(new T.SphereGeometry(.62, 16, 8), SNOW, 0, 0, 0, { sy: .4 }); wire(b, .1, .1, 7.2, 30);
};
DEF.lamp = b => {
  b.t('metal').cyl(.06, .1, 7, 0, 3.5, 0, 0x6a686a, { seg: 14 }).cyl(.15, .17, .7, 0, .35, 0, 0x5a585a).rod([0, 7, 0], [-.7, 7.5, 0], .06, .05, 0x6a686a, 10).rod([-.7, 7.5, 0], [-2, 7.45, 0], .05, .05, 0x6a686a, 10).box(.95, .13, .36, -2.2, 7.42, 0, 0x7a787a, { bv: .04 }).box(.7, .05, .26, -2.2, 7.34, 0, 0xffe2b8, { glow: 1 }).box(.9, .1, .32, -2.2, 7.54, 0, SNOW);
  b.halo(-2.2, 7.3, .3, 4, 0xb58a66).pool(-2.4, 0, 13, 0xa06c40).lamp(-2.3, 6.4, 0, 0xffc890, 3).add(new T.SphereGeometry(.45, 14, 8), SNOW, 0, 0, 0, { sy: .4 });
};
DEF.oldlamp = b => { b.mesh('gaslamp', 0, 0, 0, { sx: 1.18, sy: 1.18, sz: 1.18 }).cyl(.075, .05, .2, 0, 4.12, 0, 0xffc478, { glow: 1, seg: 6 }).halo(0, 4.12, .3, 2.6, 0xa06a3c).pool(-.6, 0, 9, 0x9c5c28).lamp(-.4, 3.8, 0, 0xffb468, 1.6).add(new T.SphereGeometry(.45, 14, 8), SNOW, 0, 0, 0, { sy: .4 }); };
DEF.bank = b => { const g = new T.PlaneGeometry(2.6, 16, 14, 70); g.rotateX(-Math.PI / 2); const p = g.attributes.position, o = rnd(40); for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 1.3, z = p.getZ(i), e = Math.min(1, (8 - Math.abs(z)) / 2.4), k = Math.max(0, 1 - x * x) ** .8 * Math.sin(e * 1.571); p.setY(i, k * (.55 + N1(x * 1.6 + o, z * .8 + o) * .22 + N1(x * 5, z * 3.4 + o) * .07) - .05); } g.computeVertexNormals(); g.userData.top = 1; b.add(g, SNOW, 0, 0, 0); for (let i = 0; i < 26; i++) b.sph(rnd(.05, .17), rnd(-1.2, 1), rnd(.02, .3), rnd(-7, 7), SNOW, { seg: 7, seg2: 5, sy: .8 }); };
function board(b, y = .16, tilt = 0) {
  b.box(.42, .05, 1.1, 0, y, 0, 0xd8371f).box(.42, .05, .32, 0, y + .06, -.68, 0xd8371f, { rx: .4 }).box(.42, .05, .32, 0, y + .06, .68, 0xd8371f, { rx: -.4 }).box(.36, .02, 1.1, 0, y + .035, 0, 0x171012);
  for (const x of [-.18, .18]) for (const z of [-.42, .42]) b.cyl(.07, .07, .07, x, y - .09, z, 0xfff0d8, { rz: Math.PI / 2 });
}
DEF.board = b => { board(b); b.pool(0, 0, 2.4, 0x5a1c0c, .03); };
DEF.umbrella = b => { b.cyl(.04, 1.05, .42, 0, 2.55, 0, 0xc9341e, { seg: 16 }).cyl(.03, .03, 1.6, 0, 1.85, 0, 0xc7a67c); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.rod([0, 2.78, 0], [Math.cos(a) * 1.06, 2.35, Math.sin(a) * 1.06], .012, .016, 0x3a0f08, 3); } };
DEF.shuriken = b => { for (let i = 0; i < 4; i++) b.cyl(0, .11, .36, Math.cos(i * 1.5708) * .16, Math.sin(i * 1.5708) * .16, 0, 0xf4f1f0, { glow: 1, rz: i * 1.5708 - 1.5708, seg: 4, sz: .3 }); b.halo(0, 0, 0, 1.5, 0x8a5a48); };
DEF.kunai = b => { b.t('chrome').cyl(.1, 0, .7, 0, 0, .3, 0xd8d4d0, { rx: -Math.PI / 2, seg: 4 }).cyl(.04, .04, .4, 0, 0, -.2, 0x3a1a14, { rx: Math.PI / 2, t: 'cloth' }).add(new T.TorusGeometry(.06, .015, 6, 14), 0xb8b4b0, 0, 0, -.44).box(.02, .02, .8, 0, .02, .3, 0xff7a4a, { glow: 1 }).halo(0, 0, .3, 1.6, 0xa8301a); };

// ---------- distant landmarks, one per district ----------
const LAND = [
  b => { for (let i = 0; i < 5; i++) { const x = -90 + i * 42; b.rod([x - 4, 0, 0], [x, 34, 0], .4, .2, 0x3d1109, 4).rod([x + 4, 0, 0], [x, 34, 0], .4, .2, 0x3d1109, 4); for (let k = 0; k < 6; k++) { const y = k * 5, w = 4 * (1 - y / 34); b.rod([x - w, y, 0], [x + w * .85, y + 5, 0], .16, .16, 0x3d1109, 3).rod([x + w, y, 0], [x - w * .85, y + 5, 0], .16, .16, 0x3d1109, 3); } b.box(16, .4, .4, x, 26, 0, 0x3d1109).box(11, .4, .4, x, 31, 0, 0x3d1109); } },
  b => { const g = new T.PlaneGeometry(230, 70, 110, 40), p = g.attributes.position, C = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = (p.getY(i) + 35) / 70, w = lerp(105, 9, Math.pow(t, .62)), X = x / 115 * w, y = t * 62, r = (N1(X * .11 + 3, y * .13) + N1(X * .31 - y * .2, y * .22) * .6) * (1 - t * .5); p.setXYZ(i, X + 25, y - 4 + r * .5 * (1 - t), r * 3); const s = clamp((t - .5 + r * .16 + N1(x * .9, t * 1.5) * .12) * 4, 0, 1); _c.set(0x2c1c28).lerp(new T.Color(0xf4ecf4), s).multiplyScalar(.8 + r * .3); C.push(_c.r, _c.g, _c.b); } g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); b.add(g, null, 0, 0, -10); },
  b => { for (const [x, h, w] of [[-52, 74, 15], [-33, 90, 13], [48, 60, 18], [72, 82, 14], [16, 44, 20], [-78, 58, 16], [96, 66, 17]]) { b.box(w, h, 10, x, h / 2, 0, 0x3a1c18).box(w * .4, 5, 4, x, h + 2, 0, 0x2a1412).box(.4, 12, .4, x + w * .2, h + 8, 0, 0x2a1412); for (let r = 0; r < h / 2 - 2; r++) for (let c = 0; c < w / 1.2 - 1; c++) if (Math.random() < .36) b.box(.55, .7, .2, x - w / 2 + 1 + c * 1.2, 4 + r * 2, 5.1, pick([0xffb070, 0xffd8a8, 0xff8a50]), { sz: 1 }); } },
  b => { let y = 0; for (let i = 0; i < 5; i++) { const w = 21 - i * 2.6; b.box(w * 1.15, 9, w, 0, y + 4, 0, 0x5a2018); for (let k = 0; k < 5; k++) b.box(w * .13, 3.4, .3, (k - 2) * w * .21, y + 4, w * .5, 0xffa060); b.jroof(w * .45, w, 6, 0, y + 9, 0, 0x6a3a34, 0); y += 12.5; } b.cyl(.4, .9, 26, 0, y + 10, 0, 0x5a2018); for (let i = 0; i < 9; i++) b.cyl(2.2 - i * .12, 2.2 - i * .12, .7, 0, y + 3 + i * 1.7, 0, 0x5a2018); }
];
// Landmarks sit deep in the haze: they take the colour of the sky behind them, thicker near the ground.
const mland = () => hook(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'vec3 q=vFW-cameraPosition;q=normalize(q);gl_FragColor.rgb=mix(gl_FragColor.rgb*(uHaze*2.+.12),hazeC(q),clamp(.98-vFW.y*.0105,.3,.98));'); }, 'land');

// ---------- districts ----------
const ZONES = [
  { jp: '国道', name: 'Midnight highway', top: 0x0d1024, haze: 0x331a20, sun: 0xffa88c, key: 2.2, env: 1.0, disc: 0, snow: .16, rails: 0, dens: .0085, build: ['gas', 'tree0', 'machiya2', 'tree1'], gap: [17, 9, 11, 9], lamp: 'lamp' },
  { jp: '旧市街', name: 'Tram street', top: 0x2a1734, haze: 0x642a28, sun: 0xff7448, key: 3.6, env: 1.0, disc: 1, snow: .42, rails: 1, dens: .0095, build: ['machiya0', 'machiya1', 'machiya2'], gap: [9.4, 9.4, 9.4], lamp: 'oldlamp' },
  { jp: '団地', name: 'Concrete city', top: 0x35203a, haze: 0x7c4034, sun: 0xff9a60, key: 3.4, env: 1.05, disc: 0, snow: .5, rails: 0, dens: .0105, build: ['danchi0', 'danchi1', 'tower', 'machiya1'], gap: [16.5, 14.5, 20, 9.6], lamp: 'lamp' },
  { jp: '雪寺', name: 'Temple of snow', top: 0x39435f, haze: 0x6a5a68, sun: 0xffb494, key: 2.9, env: 1.1, disc: 0, snow: .66, rails: 0, dens: .0125, build: ['temple', 'stall', 'stall', 'tree2'], gap: [16.5, 5, 5, 8], lamp: 'oldlamp' },
  { top: 0x1a0406, haze: 0x8a1208, sun: 0xff2a10, key: 4.2, env: 1, disc: 1, dens: .009 } // Red Moon
];


DEF.torii = b => {
  const R = 0xc8371f; b.t('paint'); for (const x of [-5.6, 5.6]) b.cyl(.34, .42, 8, x, 4, 0, R, { seg: 26 }).cyl(.5, .54, .9, x, .45, 0, INK, { seg: 24 }).box(1.3, .3, 1.3, x, .1, 0, 0x8a8688, { t: 'stone', bv: .06 }).box(.16, .3, .8, x, 6.5, 0, R);
  b.box(12.2, .5, .42, 0, 6.5, 0, R, { bv: .04 }); for (let i = 0; i < 12; i++) { const u = (i + .5) / 6 - 1, y = 8 + u * u * .45, a = u * .15; b.box(1.27, .5, .7, u * 7.4, y, 0, R, { rz: a }).box(1.29, .26, .95, u * 7.5, y + .37, 0, 0x2a2222, { rz: a, t: 'tile' }).box(1.3, .24, .95, u * 7.5, y + .58, 0, SNOW, { rz: a }); }
  b.box(1, 1.2, .24, 0, 7.25, 0, 0x2a1a14, { bv: .04 }).sign(5, .8, 1, 0, 7.25, .13); b.t('straw'); for (let i = 0; i < 26; i++) { const t = i / 26, f = q => [lerp(-5.3, 5.3, q), 6.2 - Math.sin(q * Math.PI) * .55, .3]; b.rod(f(t), f((i + 1.3) / 26), .1 + Math.sin(t * 3.14) * .08, .09 + Math.sin(t * 3.14) * .08, 0xd8bd84, 9); } b.t('plaster'); for (const x of [-3, -1, 1, 3]) b.box(.26, .3, .02, x, 5.35, .32, 0xefeae0).box(.26, .3, .02, x + .14, 5.1, .33, 0xefeae0).box(.26, .3, .02, x, 4.85, .34, 0xefeae0);
};
DEF.garland = b => {
  b.t('cedar'); for (const x of [-6, 6]) b.cyl(.07, .1, 6.4, x, 3.2, 0, 0x6a4c3a, { seg: 10 }); for (let i = 0; i < 9; i++) { const t = (i + .5) / 9, x = lerp(-6, 6, t); b.lantern(x, 5.85 - Math.sin(t * Math.PI) * .9, 0, .3, i % 2 ? 0xffd9a0 : EMBER); }
  for (let i = 0; i < 14; i++) { const f = t => [lerp(-6, 6, t), 6.4 - Math.sin(t * Math.PI) * .9, 0]; b.rod(f(i / 14), f((i + 1) / 14), .018, .018, INK, 4); } b.pool(-3, 0, 9, 0x7a3014).pool(3, 0, 9, 0x7a3014).lamp(0, 4.6, 0, 0xff8a50, 1.6);
};
const CAR = { mat: 'paint' };
function carShape(b, col, o = {}) {
  b.mesh('car', 0, 0, 0, { tint: { robe: col } }).box(1.16, .16, 1, 0, 1.44, .2, SNOW).box(1.2, .1, .7, 0, 1, 1.78, SNOW, { rx: .06 }).box(1.35, .08, 1, 0, .95, -1.5, SNOW, { rx: -.06 });
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) b.cyl(.075, .075, .03, s * (.36 + i * .2), .72, 2.225, 0xff2a12, { glow: 1, rx: 1.571, seg: 18 }); b.sph(.075, s * .6, .66, -2.19, 0xffe8c0, { glow: 1, sz: .3 }).halo(s * .47, .72, 2.34, 1.1, 0x9c2411); }
  b.pool(0, 3.2, 4.4, 0x8a1606).pool(0, 0, 5.2, 0);
}
DEF.car0 = b => carShape(b, 0xa82214);
DEF.car1 = b => b.mesh('covered', 0, 0, 0, { sx: 1.04, sy: .86, sz: 1.02, ry: Math.PI }).box(.95, .16, 1.3, 0, 1.45, -.25, SNOW).box(1.2, .1, .8, 0, .98, 1.55, SNOW, { rx: .1 }).pool(0, 0, 5, 0);
DEF.car2 = b => carShape(b, 0x222630);
DEF.head = b => { for (const s of [-1, 1]) b.halo(s * .6, .66, 2.4, 2.4, 0xffd7a0); b.lamp(0, .9, 4, 0xffd9a0, 2).pool(0, 6, 11, 0xd89a58); };
DEF.van = b => { // boxy delivery truck
  const C = 0xa62a18, K = { t: 'chrome' }; b.t('paint').box(1.86, 1.0, 1.35, 0, 1.0, 1.38, C, { bv: .12 }).box(1.74, .72, 1.1, 0, 1.78, 1.25, C, { bv: .14 }).box(1.9, .22, 4.05, 0, .52, 0, 0x2a2626, { t: 'iron', bv: .04 }); b.t('metal').box(1.9, 1.62, 2.7, 0, 1.5, -.68, 0xb9b2a8, { bv: .04 }); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(.03, 1.5, .05, s * .955, 1.5, -1.9 + i * .49, 0x9a948c); for (const y of [.75, 2.27]) b.box(1.94, .07, 2.74, 0, y, -.68, 0x7a7470, { t: 'iron' });
  b.box(.02, 1.45, .03, 0, 1.5, -2.045, 0x3a3634, { t: 'iron' }); for (const s of [-1, 1]) b.box(.03, 1.3, .03, s * .22, 1.5, -2.06, 0xb8b6b4, K).box(.24, .12, .05, s * .72, .56, -2.05, 0xff2a12, { glow: 1 }).halo(s * .72, .56, -2.1, .8, 0x7a1a0c); b.box(1.7, .12, .1, 0, .4, -2.06, 0x4a4644, { t: 'iron' }).box(1.5, .5, .04, 0, 1.8, 1.8, 0x0b0c0f, { t: 'glass', rx: -.06 }).box(1.8, .13, .12, 0, .52, 2.08, 0xb8b6b4, { ...K, bv: .04 }).box(1.2, .16, .04, 0, .98, 2.07, 0x111011, { t: 'iron' }).box(1.7, .26, 2.6, 0, 2.38, -.68, SNOW).box(1.5, .14, .95, 0, 2.17, 1.25, SNOW).box(.36, .17, .02, 0, .7, 2.1, 0xe4e0d4);
  for (const s of [-1, 1]) { b.box(.03, .45, .7, s * .86, 1.8, 1.2, 0x0b0c0f, { t: 'glass' }).cyl(.13, .13, .05, s * .66, .98, 2.07, 0xb8b6b4, { ...K, rx: 1.571, seg: 20 }).sph(.1, s * .66, .98, 2.09, 0xffe6b8, { glow: 1, sz: .3 }).rod([s * .9, 1.7, 1.75], [s * 1.02, 1.8, 1.8], .012, .012, IRON, 5).box(.05, .26, .14, s * 1.02, 1.8, 1.8, IRON, { bv: .02 }); for (const z of [-1.3, 1.35]) b.add(new T.TorusGeometry(.255, .1, 12, 28), 0x141212, s * .84, .36, z, { ry: 1.571, t: 'leather' }).cyl(.17, .17, .16, s * .84, .36, z, 0xa8a6a4, { ...K, rz: 1.571, seg: 18 }); } b.pool(0, 0, 5, 0);
};
DEF.tram = b => {
  const R = 0xa8281a, D = 0x5c160e, L = 12, K = { t: 'chrome' }; b.t('paint').box(2.2, 1.25, L, 0, 1.25, 0, R, { bv: .1 }).box(2.23, .07, L - .1, 0, 1.78, 0, CREAM).box(2.22, .1, L - .1, 0, .72, 0, CREAM); b.t('iron').box(2, .5, L - .8, 0, .38, 0, 0x2a2424).box(2.05, 1, L - .16, 0, 2.3, 0, 0x120c0b, { t: 'glass' });
  b.t('paint').box(2.24, .2, L, 0, 2.86, 0, D, { bv: .06 }); b.t('metal').box(2.05, .14, L - .1, 0, 3, 0, 0x77726f, { bv: .05 }).box(1.9, .16, L - .5, 0, 3.1, 0, SNOW);
  for (const s of [-1, 1]) { b.t('paint'); for (let i = 0; i < 9; i++) b.box(.1, 1.02, .16, s * 1.06, 2.32, -5.77 + i * 1.44, R, { bv: .02 }); for (let i = 0; i < 8; i++) { const z = -5.05 + i * 1.44; b.box(.03, .86, 1.24, s * 1.045, 2.32, z, pick([0xffa862, 0xff9a54, 0xffb878]), { glow: 1 }).box(.05, .04, 1.24, s * 1.07, 2.5, z, 0x7a6a58).box(.05, .05, 1.28, s * 1.08, 1.9, z, 0xb8a890, K); } for (const z of [-4.3, 0, 4.3]) { b.box(.03, 1.9, .03, s * 1.105, 1.8, z - .5, 0x2a0d08).box(.03, 1.9, .03, s * 1.105, 1.8, z + .5, 0x2a0d08); } for (let i = 0; i < 26; i++) b.sph(.018, s * 1.108, .84, -5.7 + i * .455, 0x6a1a10, { seg: 5, seg2: 4 }); for (const z of [-3.6, -2.4, 2.4, 3.6]) b.cyl(.33, .33, .1, s * .72, .33, z, 0x5a5656, { rz: 1.571, seg: 22, t: 'metal' }); }
  for (const e of [-1, 1]) { b.t('paint'); for (const x of [-.68, 0, .68]) b.box(.54, .82, .03, x, 2.34, e * (L / 2 - .05), 0xffb070, { glow: 1 }); b.box(2.16, .14, .12, 0, 1.88, e * (L / 2 - .02), R); for (const x of [-1.03, -.34, .34, 1.03]) b.box(.12, 1, .12, x, 2.33, e * (L / 2 - .02), R, { bv: .02 }); b.box(1.5, .5, .04, 0, 1.2, e * (L / 2 + .02), D, { bv: .015 }).box(2.1, .2, .3, 0, .6, e * (L / 2 + .06), 0x6a6462, { ...K, bv: .05 }).box(.3, .16, .4, 0, .45, e * (L / 2 + .2), IRON, { t: 'iron' }).box(.8, .26, .1, 0, 2.86, e * (L / 2 + .02), 0xffd9a0, { glow: 1 });
    for (const x of [-.8, .8]) b.cyl(.15, .15, .06, x, 1.25, e * (L / 2 + .03), 0xb8b6b4, { ...K, rx: 1.571, seg: 20 }).sph(.115, x, 1.25, e * (L / 2 + .05), 0xffe8c0, { glow: 1, sz: .4 }); b.cyl(.17, .17, .2, 0, 3.14, e * (L / 2 - .1), IRON, { rx: 1.571, t: 'iron' }).sph(.14, 0, 3.14, e * L / 2, 0xfff0d0, { glow: 1, sz: .5 }).rod([-.9, 1.7, e * (L / 2 + .06)], [.9, 1.55, e * (L / 2 + .07)], .015, .015, 0xb8b6b4, 6, K); }
  b.halo(0, 3.14, L / 2 + .3, 3, 0xc88a54).pool(0, L / 2 + 2, 8, 0xa05020).pool(-1.8, 0, 9, 0x60300f).pool(1.8, 0, 9, 0x60300f).lamp(0, 2, L / 2 + 1.2, 0xffb878, 1.4);
};
DEF.ramp = b => { // ploughed snow, packed hard on top
  const g = new T.PlaneGeometry(2.6, 6.4, 20, 44); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 1.3, z = p.getZ(i), t = (3.2 - z) / 6.4, s = 1 - Math.pow(Math.abs(x), 5); p.setX(i, x * (1.12 + .16 * (1 - s) + .06 * N1(z, 2))); p.setY(i, 3.1 * t * s + .03 + (N1(x * 3, z * 2) * .09 + N1(x * 9, z * 7) * .04) * (.3 + Math.abs(x)) * Math.min(1, t * 4)); if (t > .99) p.setZ(i, z + .05); } g.computeVertexNormals(); g.userData.top = 1; b.add(g, SNOW, 0, 0, 0);
  b.box(1.9, 2.9, .1, 0, 1.42, -3.16, 0x9aa0ae, { t: 'snow' }); for (let i = 0; i < 22; i++) b.sph(rnd(.07, .22), pick([-1, 1]) * rnd(1.2, 1.7), .06, rnd(-3, 3.2), SNOW, { seg: 7, seg2: 5 }); b.t('cedar'); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(.72, .04, .12, s * .3, .85 + i * .8, 1.6 - i * 1.65, EMBER, { glow: 1, ry: s * .6, rx: .45 });
};
DEF.low = b => {
  b.t('cedar'); for (const x of [-.85, .85]) b.box(.1, 1, .1, x, .45, .22, 0x9a7050, { rx: -.24 }).box(.1, 1, .1, x, .45, -.16, 0x9a7050, { rx: .24 }); for (let i = 0; i < 8; i++) b.box(.265, .3, .055, -.94 + i * .268, .7, .12, i % 2 ? 0xddd2be : 0xb42614, { t: 'paint' }); b.box(2.15, .09, .06, 0, .32, .16, 0x8a6246).box(2.2, .16, .2, 0, .92, .08, SNOW);
  for (const x of [-.85, .85]) b.cyl(.1, .11, .06, x, .99, .08, IRON, { t: 'iron', seg: 16 }).sph(.1, x, 1.07, .08, 0xff8a2a, { glow: 1 }).halo(x, 1.07, .25, 1.1, 0xa04a1c); b.pool(0, .8, 3.6, 0x7a3410).add(new T.SphereGeometry(.5, 12, 6), SNOW, -.6, 0, .1, { sy: .2 });
};
DEF.high = b => {
  b.t('cedar'); for (const x of [-1.1, 1.1]) b.cyl(.075, .1, 3.2, x, 1.6, 0, 0x8a6048, { seg: 12 }).add(new T.SphereGeometry(.35, 12, 6), SNOW, x, 0, 0, { sy: .4 }); b.cyl(.075, .075, 2.7, 0, 3, 0, 0x8a6048, { rz: 1.571, seg: 12 }).box(2.6, .2, .22, 0, 3.12, 0, SNOW).cyl(.04, .04, 2.4, 0, 1.2, 0, 0x8a6048, { rz: 1.571 });
  b.t('cloth'); for (let i = 0; i < 4; i++) { const g = new T.PlaneGeometry(.55, 1.72, 6, 14), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 9 + i) * .03 + Math.sin(p.getY(k) * 3 + i * 2) * .05); g.computeVertexNormals(); g.userData.flat = 1; b.add(g, i % 2 ? 0xb8260f : 0x8c1a0c, -.86 + i * .575, 2.08, 0); } b.sign(6, .7, 1.15, 0, 2.15, .1).lantern(-.98, 2.55, .16, .15).lantern(.98, 2.55, .16, .15).pool(0, .6, 5, 0x6a2410);
};
const bamboo = (b, y0, y1) => {
  b.t('paint'); for (let i = 0; i < 28; i++) { const x = -3.92 + i * .29, h = y1 - y0 + (y0 ? (i % 3) * .18 + rnd(.12) : 0), zz = (i % 2) * .07, c = pick([0xc2a35e, 0xb08f4c, 0x9c8a48, 0xc9ae70]), r = rnd(.115, .145); b.cyl(r, r, h, x, y0 + h / 2, zz, c, { seg: 14 }); for (let y = y0 + rnd(.2, .45); y < y0 + h; y += .52) b.add(new T.TorusGeometry(r, .014, 5, 14), 0x8a7440, x, y, zz, { rx: 1.571 }); if (y0) b.cyl(r * .8, r * .8, .01, x, y0 + h + .005, zz, 0x5a4a2a); }
  b.t('straw'); for (const y of [.35, .9]) b.cyl(.05, .05, 8.1, 0, y0 + y, .17, 0xa88a54, { rz: 1.571 }); for (let i = 0; i < 14; i++) b.box(.09, .16, .12, -3.8 + i * .58, y0 + .9, .17, 0x4a2a1c, { t: 'cloth' });
};
DEF.bamLo = b => { bamboo(b, 0, 1.2); b.box(8, .3, .6, 0, .05, .2, SNOW); };
DEF.bamHi = b => { bamboo(b, 1.2, 2.9); b.box(7.6, .05, .03, 0, 1.75, .26, 0xffc890, { glow: 1, rz: .06 }); };
DEF.rail = b => { b.t('chrome').cyl(.07, .07, 16, 0, .92, 0, 0xd8482c, { rx: Math.PI / 2, seg: 18, t: 'paint' }).box(.035, .02, 16, 0, .995, 0, 0xffc09a, { glow: 1 }); for (let i = 0; i < 9; i++) b.cyl(.045, .045, .9, 0, .45, -7.8 + i * 1.95, 0x8a8684, { t: 'metal' }).cyl(.11, .13, .06, 0, .05, -7.8 + i * 1.95, 0x6a6664, { t: 'metal' }); b.box(.5, .14, 16, 0, .03, 0, SNOW); };
DEF.daruma = b => {
  b.t('paint').sph(1.15, 0, 0, 0, 0xb82412, { seg: 40, seg2: 28 }).sph(.8, 0, .25, .52, CREAM, { seg: 28, seg2: 18, sz: .85, sy: .8, t: 'plaster' });
  for (const s of [-1, 1]) b.sph(.24, s * .3, .35, 1.1, 0xf0e8da, { sz: .5, seg: 20 }).sph(.12, s * .3, .35, 1.24, INK, { sz: .5, t: 'glass' }).box(.42, .12, .1, s * .32, .72, 1.02, INK, { rz: -s * .3, rx: -.4 });
  b.box(.5, .08, .1, 0, -.12, 1.2, INK).box(.12, 1.2, .1, 0, -.5, 1.06, 0xd9a04a, { rx: .5 });
  b.cyl(.6, .6, .05, 0, 0, -1.13, CREAM, { rx: Math.PI / 2 });
};
DEF.obake = b => {
  b.t('plaster').cyl(.05, .75, 1.25, 0, 1.35, 0, 0xc93a22, { seg: 28 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.rod([Math.cos(a) * .05, 1.98, Math.sin(a) * .05], [Math.cos(a) * .77, .73, Math.sin(a) * .77], .02, .025, 0x2a0d08, 3); }
  b.cyl(.06, .06, .75, 0, .4, 0, 0xc9a27c).box(.16, .08, .4, 0, .04, .08, 0x3a2016);
  b.sph(.26, 0, 1.25, .45, 0xf0e8da, { sz: .6, seg: 20 }).sph(.12, 0, 1.25, .6, INK, { sz: .5 }).box(.2, .42, .05, 0, .72, .72, 0xd84a3a, { rx: .3, t: 'leather' }).cyl(.03, .03, .2, 0, 2.05, 0, INK);
};
DEF.bike = b => {
  for (const z of [-.75, .75]) b.add(new T.TorusGeometry(.36, .1, 14, 30), 0x141111, 0, .42, z, { ry: Math.PI / 2, t: 'leather' }).cyl(.12, .12, .14, 0, .42, z, 0x9a9ca6, { rz: Math.PI / 2 });
  b.t('paint').box(.36, .4, 1.1, 0, .74, 0, 0xa82214, { bv: .14 }).box(.24, .36, .5, 0, .5, .05, 0x8a8886, { t: 'metal', bv: .05 }).rod([-.12, .42, -.75], [-.12, 1.15, -.5], .03, .03, 0xc8c6c4, 8, { t: 'chrome' }).rod([.12, .42, -.75], [.12, 1.15, -.5], .03, .03, 0xc8c6c4, 8, { t: 'chrome' }).box(.34, .14, .9, 0, .98, .3, 0x171012).box(.3, .7, .1, 0, 1.35, .82, 0x171012, { rx: .3 }).box(.8, .06, .06, 0, 1.18, -.55, 0x9a9ca6);
  for (const s of [-1, 1]) b.cyl(.06, .08, 1.3, s * .28, .5, .6, 0xc8c6c4, { t: 'chrome', rx: Math.PI / 2 - .3 });
  b.t('leather').cyl(.17, .2, .66, 0, 1.36, .18, 0x2a2022, { rx: -.35, seg: 18 }).cyl(.2, .17, .16, 0, 1.6, .08, 0x3a2a2c, { rx: -.35, seg: 18 }).sph(.165, 0, 1.86, -.04, 0x9c2214, { t: 'paint', seg: 24, seg2: 16, sy: 1.1 }).box(.24, .1, .06, 0, 1.87, -.19, 0x0b0c0f, { t: 'glass' }).rod([-.13, 1.1, .3], [-.24, .75, -.12], .1, .08, 0x1c1618, 10).rod([.13, 1.1, .3], [.24, .75, -.12], .1, .08, 0x1c1618, 10);
  b.rod([.3, 1.6, .1], [.36, 1.15, -.5], .07, .06, 0x2a1a1c).rod([-.3, 1.6, .1], [-.36, 1.15, -.5], .07, .06, 0x2a1a1c);
  b.box(.06, 1.7, .06, .3, 1.7, .85, 0x1a1011).box(.04, .8, .9, .3, 2.2, 1.3, 0xe03a20, { glow: 1 });
  b.box(.2, .1, .06, 0, .9, .82, 0xff3a1c, { glow: 1 }).halo(0, .9, .9, 1.8, 0xc02a10).sph(.14, 0, 1.02, -.8, 0xfff0cf, { glow: 1 }).pool(0, -4, 7, 0xd89a58);
};
DEF.arrows = b => { b.t('cedar'); for (let i = 0; i < 14; i++) { const x = rnd(-.95, .95), z = rnd(-.9, .9), t = rnd(-.15, .15); b.cyl(.028, .028, 1.5, x, .7, z, 0xcbb28a, { rz: t, rx: -.35, seg: 5 }).box(.16, .34, .02, x - t * .7, 1.35, z - .25, i % 2 ? CREAM : 0xe8402a, { rz: t, rx: -.35 }).box(.02, .34, .16, x - t * .7, 1.35, z - .25, CREAM, { rz: t, rx: -.35 }); } };
DEF.spikes = b => { for (let i = 0; i < 15; i++) b.cyl(0, .34, rnd(1.1, 2.4), rnd(-.9, .9), .7, rnd(-.8, .8), 0xbfd0e6, { t: 'glass', rx: rnd(-.3, .3), rz: rnd(-.4, .4), seg: 5 }); b.halo(0, .8, .9, 4, 0x9c2411); };
DEF.coin = b => { // old square-holed mon
  const s = new T.Shape(); s.absarc(0, 0, .3, 0, 6.2832); const h = new T.Path(); h.moveTo(-.075, -.075); h.lineTo(-.075, .075); h.lineTo(.075, .075); h.lineTo(.075, -.075); h.closePath(); s.holes.push(h);
  const g = new T.ExtrudeGeometry(s, { depth: .035, bevelEnabled: true, bevelSize: .018, bevelThickness: .014, bevelSegments: 2, curveSegments: 26 }); g.translate(0, 0, -.018); b.t('paint').add(g, 0xffb040, 0, 0, 0).add(new T.TorusGeometry(.275, .03, 8, 30), 0xb8661c, 0, 0, 0, { glow: 1, sz: 1.3 }); for (let i = 0; i < 4; i++) b.box(.07, .07, .075, Math.cos(i * 1.571) * .165, Math.sin(i * 1.571) * .165, 0, 0xffd27a); b.halo(0, 0, .1, 1.1, 0x5a3412);
};
const orb = (b, c) => b.add(new T.TorusGeometry(.72, .035, 6, 28), 0xffe9c4, 0, 0, 0, { glow: 1 }).halo(0, 0, -.1, 3.6, c);
DEF.pkBoard = b => { orb(b, 0x9c3a18); board(b, 0, 0); };
DEF.pkPearl = b => { orb(b, 0xb0502c); b.sph(.38, 0, 0, 0, 0xffe3cf, { glow: 1, seg: 16 }); for (let i = 0; i < 6; i++) b.cyl(0, .1, .4, Math.cos(i) * .4, Math.sin(i) * .4, 0, 0xff5a34, { glow: 1, rz: i - 1.57 }); };
DEF.pkUmb = b => { orb(b, 0x9c3a18); b.cyl(.03, .55, .3, 0, .22, 0, 0xd8371f, { seg: 12 }).cyl(.025, .025, .8, 0, -.12, 0, 0xe8cfa8); };
DEF.pkCat = b => {
  orb(b, 0x8a6a48); b.sph(.27, 0, -.14, 0, 0xfff4e6, { sy: 1.1 }).sph(.24, 0, .24, 0, 0xfff4e6).box(.34, .06, .34, 0, .04, 0, RED).sph(.06, 0, -.02, .24, 0xffc046, { glow: 1 }).rod([.2, 0, .1], [.32, .42, .1], .08, .08, 0xfff4e6);
  for (const s of [-1, 1]) b.cyl(0, .09, .18, s * .14, .48, 0, 0xfff4e6, { seg: 4 }).sph(.035, s * .09, .27, .22, INK);
};