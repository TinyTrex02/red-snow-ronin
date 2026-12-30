'use strict';
// Skinned fighters, the cloth scarf and the festival dragon.
// Bones: 0 body, 1-2 left leg, 3-4 right leg, 5-6 left arm, 7-8 right arm, 9 sash and hem, 10 head
const PARENT = [-1, 0, 1, 0, 3, 0, 5, 0, 7, 0, 0];
function makeFighter(o = {}) {
  const kind = o.oni ? 'oni' : o.mask ? 'bandit' : 'ronin', at = ASSETS.M[kind].userData.bones, root = new T.Group();
  const tint = { robe: o.robe ?? 0x2b2024, trim: o.trim ?? RED, pants: o.pants ?? 0x1c1518, straw: o.straw ?? 0xffffff, scarf: o.scarf ?? 0xc02a14 };
  const B = at.map(() => { const b = new T.Bone(); b.rotation.order = 'YXZ'; return b; }); at.forEach((v, i) => { const q = PARENT[i] < 0 ? [0, 0, 0] : at[PARENT[i]]; B[i].position.set(v[0] - q[0], v[1] - q[1], v[2] - q[2]); if (i) B[PARENT[i]].add(B[i]); });
  root.add(B[0]); root.updateMatrixWorld(true); const sk = new T.Skeleton(B);
  const wear = n => { const m = new T.SkinnedMesh(tinted(n, tint), MLit); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthM; m.bind(sk, new T.Matrix4()); root.add(m); return m; };
  wear(kind); if (o.mask) wear('hat_' + (o.hat || 'band'));
  const grip = new T.Group(); grip.position.set(0, kind === 'oni' ? -.3 : -.285, -.005); B[8].add(grip);
  const b = new Builder(); if (o.oni) b.mesh('kanabo', 0, 0, -.1); else b.mesh('katana', 0, 0, .14, { rx: -Math.PI / 2, order: 'XYZ' }); const sword = inst(b.make()); grip.add(sword); sword.visible = !!o.armed || !!o.oni;
  return { root, body: B[0], L: [B[1], B[2]], R: [B[3], B[4]], aL: B[5], aR: B[7], eL: B[6], eR: B[8], coat: B[9], head: B[10], sword, ph: rnd(6), slashT: 0, flip: 0, armed: !!o.armed || !!o.oni, lean: 0 };
}
// mode: run, air, slide, stand, ride, fall
function animate(f, dt, mode, rate = 1) {
  f.ph += dt * 11.5 * Math.min(1.5, .35 + rate * .65); const s = Math.sin(f.ph), c = Math.cos(f.ph), B = f.body, k = 16;
  let bx = 0, by = .88, l = [0, 0, 0, 0], a = [0, 0], e = [.25, .25], az = .1, cx = .1, bry = 0, hx = 0;
  if (mode === 'run') { // drive, flight and contact, with the trunk turning against the hips
    bx = -.3; by = .845 + Math.abs(Math.cos(f.ph + .5)) * .075; const kn = q => -.22 - 1.5 * Math.max(0, Math.sin(q)) ** 1.4 - .25 * Math.max(0, -Math.sin(q + .9)); l = [s * .92 + .28, kn(f.ph - 1.9), -s * .92 + .28, kn(f.ph + Math.PI - 1.9)];
    a = f.armed ? [-s * .85, .55 + s * .22] : [-s * .95 - .1, s * .95 - .1]; e = f.armed ? [1.35, .8] : [1.35 + s * -.25, 1.35 + s * .25]; bry = s * .16; cx = -.55 + s * .12 + c * .06; hx = .2; az = .2;
  } else if (mode === 'air') { bx = -.2; l = [1.25, -1.6, .25, -1.15]; a = [-.75, .5]; e = [.6, .9]; az = .75; cx = -.8; hx = .1; }
  else if (mode === 'slide') { bx = .95; by = .36; l = [.75, -.15, .3, -.9]; a = [-.9, .5]; e = [.3, .9]; az = .5; cx = -.3; hx = -.7; }
  else if (mode === 'ride') { bx = -.18; by = .8 + s * .008; bry = -1.05; l = [.5, -.72, -.36, -.5]; a = [.4, -.4]; e = [.4, .5]; az = .85; cx = -.25; hx = .1; }
  else if (mode === 'stand') { const w = Math.sin(f.ph * .14); bx = -.02 + w * .008; by = .875 + w * .004; l = [.05, -.03, -.08, -.02]; a = [.08 + w * .015, .16]; e = [.2, .55]; cx = -.05 + Math.sin(f.ph * .11) * .06; az = .1; hx = -.06; }
  else if (mode === 'fall') { bx = 1.4; by = .22; l = [.5, -.7, .1, -.3]; a = [2.4, 2.0]; e = [.5, .8]; az = .8; }
  if (f.flip > 0) f.flip = Math.max(0, f.flip - dt * 1.55);
  B.rotation.x = f.flip > 0 ? bx - f.flip * Math.PI * 2 * (f.flip < 1 ? 1 : 0) : damp(B.rotation.x % 6.283, bx, k, dt);
  B.rotation.y = damp(B.rotation.y, bry, k, dt); B.rotation.z = damp(B.rotation.z, mode === 'run' ? c * .035 : 0, k, dt); B.position.y = damp(B.position.y, by, 22, dt);
  for (const [o, v] of [[f.L[0], l[0]], [f.L[1], l[1]], [f.R[0], l[2]], [f.R[1], l[3]], [f.aL, a[0]], [f.aR, a[1]], [f.eL, e[0]], [f.eR, e[1]], [f.coat, cx], [f.head, hx]]) o.rotation.x = damp(o.rotation.x, v, 26, dt);
  f.head.rotation.y = damp(f.head.rotation.y, -bry * .8, k, dt); f.aL.rotation.z = damp(f.aL.rotation.z, -az, k, dt); f.aR.rotation.z = damp(f.aR.rotation.z, az, k, dt);
  if (f.slashT > 0) { f.slashT -= dt; const t = 1 - f.slashT / .28; f.sword.visible = true; f.aR.rotation.x = 1.5; f.eR.rotation.x = .15; f.aR.rotation.z = lerp(1.9, -1.5, clamp(t * 1.4, 0, 1)); B.rotation.y = lerp(-.8, .7, clamp(t * 1.4, 0, 1)); } else f.sword.visible = f.armed;
}
const litBasics = (g, n, lay, rough = 1.1, snow = .1) => { const M = new Float32Array(n * 4); for (let i = 0; i < n; i++) M.set([lay, 0, rough, snow], i * 4); g.setAttribute('aM', new T.BufferAttribute(M, 4)); };
class Scarf { // two strips of cloth that trail and flap
  constructor(col, n = 15) {
    this.n = n; this.W = 5; this.p = [0, 1].map(() => Array.from({ length: n }, () => new T.Vector3())); const V = n * this.W * 2; this.g = new T.BufferGeometry(); this.a = new Float32Array(V * 3); this.g.setAttribute('position', new T.BufferAttribute(this.a, 3)); this.g.setAttribute('normal', new T.BufferAttribute(new Float32Array(V * 3), 3));
    const C = new Float32Array(V * 3), uv = new Float32Array(V * 2), I = []; _c.set(col); for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) for (let j = 0; j < this.W; j++) { const q = (s * n + i) * this.W + j; C.set([_c.r, _c.g, _c.b], q * 3); uv.set([j * .12, i * .2], q * 2); if (i < n - 1 && j < this.W - 1) I.push(q, q + 1, q + this.W, q + 1, q + this.W + 1, q + this.W); }
    this.g.setAttribute('color', new T.BufferAttribute(C, 3)); this.g.setAttribute('uv', new T.BufferAttribute(uv, 2)); litBasics(this.g, V, LAY.cloth); this.g.setIndex(I); this.m = new T.Mesh(this.g, MLit); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; this.m.customDepthMaterial = depthM; scene.add(this.m);
  }
  tick(x, y, z, t, v) {
    this.p.forEach((p, s) => {
      const L = s ? .055 : .07, sp = s * 1.7; p[0].set(x + (s ? .05 : -.04), y, z); for (let i = 1; i < this.n; i++) { const q = p[i], w = i / this.n, st = v < 2; q.x = lerp(q.x, p[i - 1].x + Math.sin(t * 8.5 - i * .55 + sp) * .032 * w * 2 + (st ? 0 : (s ? .03 : .022)), .5); q.y = lerp(q.y, p[i - 1].y + Math.sin(t * 10 - i * .6 + sp) * .034 * (st ? .3 : 1) - (st ? L * .95 : -.012 + .012 * s), .6); q.z = p[i - 1].z + (st ? .012 : L); }
      for (let i = 0; i < this.n; i++) for (let j = 0; j < this.W; j++) { const u = j / (this.W - 1) - .5, wd = .085 + i * .0025, tw = Math.sin(t * 5 - i * .28 + sp) * .7 + .35, q = p[i], r = Math.cos(u * 6 + i * .7 + t * 6) * .012; this.a.set([q.x + Math.cos(tw) * u * wd + Math.sin(tw) * r, q.y + Math.sin(tw) * u * wd + Math.cos(tw) * r, q.z], ((s * this.n + i) * this.W + j) * 3); }
    }); this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}
class Dragon { // one continuous scaled body with a mane along the spine
  constructor(n) {
    this.n = n; this.g = new T.Group(); const b = new Builder(); b.mesh('dhead', 0, .05, -.25, { sx: 1.12, sy: 1.12, sz: 1.12 }); for (const s of [-1, 1]) b.halo(s * .42, .4, -1.05, .8, 0xa8521e); this.h = inst(b.make()); this.g.add(this.h);
    const S = this.S = 22, R = this.R = n * 4, F = this.F = R, V = (R + 1) * (S + 1) + F * 6, C = new Float32Array(V * 3), uv = new Float32Array(V * 2), I = []; this.a = new Float32Array(V * 3); const g = this.geo = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.a, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(V * 3), 3)); litBasics(g, V, LAY.scales, .9, .5);
    const red = new T.Color(0xb02010), gold = new T.Color(0xe0a040), pale = new T.Color(0xe6c48c), M = g.attributes.aM.array;
    for (let r = 0; r <= R; r++) for (let s = 0; s <= S; s++) { const q = r * (S + 1) + s, up = Math.cos(s / S * 6.283); _c.copy(red).lerp(pale, clamp(-up * 2.2 - .9, 0, 1)); if (r % 8 === 0) _c.lerp(gold, .8); C.set([_c.r, _c.g, _c.b], q * 3); uv.set([s / S * 3, r * .23], q * 2); if (r < R && s < S) I.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
    const o = (R + 1) * (S + 1); for (let i = 0; i < F; i++) for (let j = 0; j < 6; j++) { const q = o + i * 6 + j; _c.copy([gold, red, pale][i % 3]).multiplyScalar(j % 3 === 2 ? 1.2 : .5); C.set([_c.r, _c.g, _c.b], q * 3); uv.set([j * .1, j % 3 * .3], q * 2); M.set([LAY.cloth, 0, 1.1, .4], q * 4); if (j % 3 === 2) I.push(q - 2, q - 1, q); }
    g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(I); const m = new T.Mesh(g, MLit); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthM; this.g.add(m); scene.add(this.g); this.g.visible = false;
  }
  pose(f) { // f(i) returns the point of joint i; the head is joint 0
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), up = new T.Vector3(0, 1, 0), m = new T.Matrix4(), S = this.S, R = this.R, A = this.a; f(-1, a); f(0, b); this.h.position.copy(b); this.h.quaternion.setFromRotationMatrix(m.lookAt(a, b, up)); this.h.rotateY(Math.PI);
    const J = []; for (let i = 0; i <= this.n; i++) { const v = new T.Vector3(); f(i, v); J.push(v); } let o = (R + 1) * (S + 1) * 3;
    for (let r = 0; r <= R; r++) {
      const t = r / 4, i = Math.min(this.n - 1, t | 0), u = t - i, P = k => J[clamp(k, 0, this.n)]; const cr = (q, x) => { const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; for (const k of ['x', 'y', 'z']) q[k] = .5 * (2 * p1[k] + (p2[k] - p0[k]) * x + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * x * x + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * x * x * x); }; cr(a, u); cr(b, u + .05); b.sub(a).normalize(); c.crossVectors(up, b).normalize(); d.crossVectors(b, c);
      const w = (t > this.n - 7 ? Math.max(.06, (this.n - t) / 7) : 1) * (.43 + .035 * Math.abs(Math.sin(t * Math.PI))), rib = r % 8 === 0 ? 1.07 : 1; for (let s = 0; s <= S; s++) { const g = s / S * 6.283, x = Math.sin(g) * w * rib, y = Math.cos(g) * w * rib * (Math.cos(g) > .9 ? 1.08 : 1), q = (r * (S + 1) + s) * 3; A[q] = a.x + c.x * x + d.x * y; A[q + 1] = a.y + c.y * x + d.y * y; A[q + 2] = a.z + c.z * x + d.z * y; }
      if (r < R) for (let z = -1; z < 2; z += 2) { const h = w * (1 + .5 * (r % 2)), sp = z * .1; for (const [k, y, x] of [[-.13, w * .95, 0], [.13, w * .95, 0], [.3, w + h * .62, sp]]) { A[o++] = a.x + b.x * k + d.x * y + c.x * x; A[o++] = a.y + b.y * k + d.y * y + c.y * x; A[o++] = a.z + b.z * k + d.z * y + c.z * x; } }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
}
