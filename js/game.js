'use strict';
{
const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// Open the page with #dev for unlimited coins. Coins and robes are not saved in this mode, so the real save stays as it was.
const dev = location.hash === '#dev'; addEventListener('hashchange', () => location.reload());
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rsr-' + k)) ?? d; } catch { return d; } }, set(k, v) { if (dev && ['coins', 'robes', 'robe'].includes(k)) return; try { localStorage.setItem('rsr-' + k, JSON.stringify(v)); } catch {} } };
DEF.mark = b => { b.add(new T.RingGeometry(.78, .92, 28), 0xff4a28, 0, .05, 0, { glow: 1, rx: -Math.PI / 2 }).add(new T.RingGeometry(.3, .36, 20), 0xff4a28, 0, .05, 0, { glow: 1, rx: -Math.PI / 2 }).pool(0, 0, 3.4, 0x9c2411, .06); };

// ---------- state ----------
const ROBES = [
  { n: 'Ronin', c: 0, robe: 0x352830, trim: 0xd8371f, pants: 0x1f171b, scarf: 0xe8351c },
  { n: 'Ghost', c: 150, robe: 0xd6d4dc, trim: 0x8c1d10, pants: 0x9b98a6, scarf: 0xe8351c },
  { n: 'Crimson', c: 400, robe: 0xb5281a, trim: 0x1a1012, pants: 0x3a1410, scarf: 0xf3e6d4 },
  { n: 'Shogun', c: 900, robe: 0x1a1216, trim: 0xffb84e, pants: 0x4a1710, scarf: 0xffb84e, straw: 0xe0a040 }
];
let bank = dev ? Infinity : store.get('coins', 0), best = store.get('best', 0), owned = store.get('robes', [0]), robe = store.get('robe', 0), seen = store.get('seen', {});
const G = { mode: 'menu', t: 0, dist: 0, v: 0, score: 0, coins: 0, mult: 1, focus: 0, moon: 0, heat: 0, ev: null, hold: false, cur: -60, shake: 0, slow: 1, kills: 0, zone: 0, level: 0 };
const p = { lane: 0, prev: 0, laneT: 9, x: 0, y: 0, vy: 0, ground: true, slide: 0, slash: 0, inv: 0, board: 0, umb: 0, cat: 0, sky: 0, buf: 0, glide: false, h: 1.6 };
let ents = [], scen = [], shots = [];
let hero, scarf; const boardM = get('board'), umbM = get('umbrella');
function dress() {
  if (hero) { scene.remove(hero.root); scene.remove(scarf.m); }
  const r = ROBES[robe]; hero = makeFighter({ ...r, hat: 'kasa' }); scene.add(hero.root); scarf = new Scarf(r.scarf);
}
dress();
const gang = [0, 1, 2].map(i => { const f = makeFighter({ robe: [0x3b1512, 0x1d1719, 0x4a1a12][i], pants: 0x140f10, trim: [CREAM, RED, 0xffb060][i], mask: 1, hat: ['band', 'jingasa', 'band'][i], armed: 1 }); f.z = 14; f.x = 0; scene.add(f.root); return f; });
const foes = [0, 1, 2].map(i => { const f = makeFighter({ robe: [0xa82a18, 0x2a1d22, 0xc9c4cc][i], pants: 0x171012, trim: [CREAM, RED, RED][i], mask: 1, hat: ['jingasa', 'band', 'kasa'][i], armed: 1 }); f.root.visible = false; scene.add(f.root); return f; });
const oni = makeFighter({ robe: 0x5a1a12, pants: 0x1a1012, trim: 0xffb060, oni: 1 }); oni.root.scale.setScalar(3.4); oni.root.visible = false; scene.add(oni.root);
const ride = new Dragon(20), cross = [new Dragon(26), new Dragon(26)];
const warn = [-1, 0, 1].map(l => { const m = new T.Mesh(new T.PlaneGeometry(2.1, 60, 1, 30), hook(new T.MeshBasicMaterial({ color: new T.Color(3, .35, .1), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false }), null, 'flat')); m.rotation.x = -Math.PI / 2; m.position.set(l * LANE, .05, -24); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
const arc = new T.Mesh(new T.RingGeometry(1, 1.75, 30, 1, .15, Math.PI - .3), hook(new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.4, 1.9), transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, fog: false }), null, 'flat')); arc.visible = false; scene.add(arc);
const landMat = mland(), lands = LAND.map((f, i) => { const b = new Builder(); f(b); const m = new T.Mesh(b.make().lit, landMat); m.position.set([0, 0, 0, -18][i], -140, -235); m.renderOrder = -5; m.frustumCulled = false; scene.add(m); return m; });

// ---------- interface ----------
const jpHint = (a, b) => touch ? b : a;
const HINTS = {
  low: jpHint('Jump over it: <kbd>↑</kbd>', 'Swipe up to jump'), high: jpHint('Slide under it: <kbd>↓</kbd>', 'Swipe down to slide'),
  bam: jpHint('Cut through: <kbd>F</kbd>', 'Tap to slash'), tram: jpHint('Take the snow ramp or switch lane: <kbd>←</kbd> <kbd>→</kbd>', 'Swipe sideways, or take the snow ramp'),
  dragon: 'Low back? Jump it. High arch? Slide under.', obake: jpHint('Slash the umbrella ghost: <kbd>F</kbd>', 'Tap to slash the umbrella ghost'),
  duel: jpHint('Type the numbers <kbd>1</kbd> to <kbd>4</kbd> to throw shuriken', 'Tap the numbers in order to throw shuriken'), bikes: 'Get out of the glowing lane', boss: 'Dodge the glowing lanes, then throw',
  moon: jpHint('Focus is full. Press <kbd>E</kbd> for Red Moon', 'Focus is full. Tap the moon'), rail: 'Jump on the rail and grind', mark: 'Stay off the red circles'
};
let hintT = 0;
function hint(k, force) { if (p.sky > 0 && k !== 'moon' || !force && (seen[k] || 0) >= 2) return; if (hintT > 0 && !force) return; seen[k] = (seen[k] || 0) + 1; store.set('seen', seen); $('hint').innerHTML = HINTS[k]; $('hint').className = 'on'; hintT = 2.6; }
let banT; function banner(jp, en) { $('bjp').textContent = jp; $('ben').textContent = en; const b = $('ban'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => b.classList.remove('on'), 2300); }
function pop(txt, pts) {
  const d = document.createElement('div'); d.className = 'pop'; d.textContent = pts ? `${txt} +${pts}` : txt; const s = proj(p.x, p.y + 2.5, 0); d.style.left = s.x + 'px'; d.style.top = s.y - $('pops').children.length * 27 + 'px'; $('pops').append(d); setTimeout(() => d.remove(), 900);
  while ($('pops').children.length > 4) $('pops').firstChild.remove();
}
const _v = new T.Vector3();
const proj = (x, y, z) => { _v.set(x + U.bend.value.x * Math.max(0, -z - 6) ** 2, y, z).project(cam); return { x: (_v.x * .5 + .5) * innerWidth, y: (-_v.y * .5 + .5) * innerHeight }; };
function gain(n, txt, m = 1) { const s = Math.round(n * G.mult); G.score += s; if (m) G.mult = Math.min(10, G.mult + m); if (txt) pop(txt, s); }
function focus(n) { const was = G.focus; if (G.moon > 0) return; G.focus = clamp(G.focus + n, 0, 100); if (was < 100 && G.focus >= 100) { hint('moon', (seen.moon || 0) < 3); Snd.play('pick'); } }
function hud() {
  $('score').textContent = Math.floor(G.score).toLocaleString('en-US'); $('dist').textContent = Math.floor(G.dist) + ' m'; $('coins').textContent = G.coins; $('mult').textContent = '×' + G.mult;
  $('moon').style.setProperty('--f', (G.moon > 0 ? G.moon / 6 * 100 : G.focus) + '%'); $('moon').classList.toggle('full', G.focus >= 100 || G.moon > 0);
  $('gap').style.setProperty('--g', clamp(1 - G.heat / 7, 0, 1)); $('gap').classList.toggle('hot', G.heat > 0);
  for (const [k, id, m] of [['board', 'tb', 16], ['umb', 'tu', 16], ['cat', 'tc', 14], ['sky', 'ts', 10]]) { const e = $(id); e.hidden = !(p[k] > 0); if (p[k] > 0) e.style.setProperty('--t', clamp(p[k] / m, 0, 1)); }
}
function showSeq() { const e = G.ev, el = $('seq'); el.innerHTML = e.seq.map((n, i) => `<b class="${i < e.i ? 'done' : i === e.i ? 'now' : ''}">${n}</b>`).join('') + '<i><u></u></i>'; el.hidden = false; $('pad').hidden = false; }
function hideSeq() { $('seq').hidden = true; $('pad').hidden = true; }

// ---------- entity helpers ----------
const add = e => { e.o.position.set(e.x, e.y || 0, e.z); ents.push(Object.assign({ hw: .95, hz: .3, y0: 0, y1: 1, vz: 0, t: 0, y: 0 }, e)); return ents[ents.length - 1]; };
const K = {
  low: (l, z) => add({ k: 'low', o: get('low'), x: l * LANE, z, y1: .95, fx: 'trip', near: 1 }),
  high: (l, z) => add({ k: 'high', o: get('high'), x: l * LANE, z, y0: 1.08, y1: 3.2, fx: 'trip', near: 1 }),
  car: (l, z, vz = 0) => { const n = pick(['car0', 'car1', 'car2', 'van']); const o = get(n); if (n === 'van' ? !vz : vz) o.rotation.y = Math.PI; const e = add({ k: 'car', o, x: l * LANE, z, hw: .92, hz: 2.2, y1: n === 'van' ? 2.4 : 1.42, fx: 'die', top: 1, near: 1 }); if (vz) { oncoming(e, vz); e.o2 = get('head'); e.o2.position.copy(o.position); } return e; },
  tram: (l, z, vz = 0) => { const e = add({ k: 'tram', o: get('tram'), x: l * LANE, z, hw: 1.08, hz: 6, y1: 3.12, fx: 'die', top: 1, near: 1 }); if (vz) oncoming(e, vz); return e; },
  ramp: (l, z) => add({ k: 'ramp', o: get('ramp'), x: l * LANE, z, hw: 1.15, hz: 3.2, y1: 3.12, top: 1, ramp: 1 }),
  rail: (l, z) => add({ k: 'rail', o: get('rail'), x: l * LANE, z, hw: .3, hz: 8, y1: 1.02, fx: 'trip', top: 1 }),
  bam: z => add({ k: 'bam', o: get('bamLo'), o2: get('bamHi'), x: 0, z, hw: 4, y1: 3, fx: 'trip', cut: 1 }),
  daruma: (l, z) => { const e = add({ k: 'daruma', o: get('daruma'), x: l * LANE, z, y: 1.15, hw: 1, hz: .9, y1: 2.2, fx: 'trip', near: 1, upd: (e, dt) => { e.o.rotation.x += (e.go ? e.vz : 0) / 1.15 * dt; } }); oncoming(e, 7); return e; },
  obake: (l, z) => add({ k: 'obake', o: get('obake'), x: l * LANE, z, hw: .7, hz: .5, y1: 1.9, fx: 'trip', cut: 1, near: 1, upd: (e, dt) => { const h = Math.abs(Math.sin(e.t * 4 + l)); e.y = h * .75; e.o.rotation.z = Math.sin(e.t * 8) * .12; e.o.scale.y = .86 + h * .2; } }),
  arrows: (l, z) => add({ k: 'mark', o: get('mark'), o2: get('arrows'), x: l * LANE, z, hw: .85, hz: .9, y1: 1.25, fx: null, near: 1, upd: e => { const s = (G.v * 1.05 + 4 + e.z) / 9; if (s < 0) { e.o2.visible = false; return; } e.o2.visible = true; const y = Math.max(0, 9 - s * 11); e.o2.position.set(e.x, y, e.z - y * .5); if (!y && !e.fx) { e.fx = 'trip'; Snd.play('hit'); FX.emit(8, e.x, .2, e.z, SNOW, { sp: 3 }); } } }),
  coin: (x, y, z) => add({ k: 'coin', o: get('coin'), x, y, z, coin: 1, upd: (e, dt) => { e.o.rotation.y = G.t * 3 + e.z * .1; } }),
  pk: (l, z, w, y = 1) => add({ k: w, o: get(w), x: l * LANE, y, z, pk: w, upd: e => { e.o.rotation.y = Math.sin(e.t * 2) * .5; e.y = y + Math.sin(e.t * 3) * .12; } }),
  trig: (z, fn) => add({ k: 'trig', o: new T.Group(), x: 0, z, trig: fn }),
  kunai: (x, z, y = 1.05) => add({ k: 'kunai', o: get('kunai'), x, y, z, hw: .25, hz: .4, y0: y - .15, y1: y + .15, vz: 15, go: 1, fx: 'trip', cut: 1, near: 1 }),
  spikes: (l, z) => add({ k: 'spikes', o: get('spikes'), x: l * LANE, z, hw: .95, hz: .8, y1: 1.9, vz: 9, go: 1, fx: 'trip', near: 1, upd: (e, dt) => { e.o.scale.setScalar(.8 + Math.sin(e.t * 22) * .18); if (Math.random() < .4) FX.emit(2, e.x, .3, e.z, SNOW, { sp: 3 }); } }),
  bike: l => add({ k: 'bike', o: get('bike'), x: l * LANE, z: 16, hw: .55, hz: 1, y1: 1.9, vz: -(17 + G.v), go: 1, fx: 'trip', cut: 1, near: 1, upd: e => { e.o.rotation.z = Math.sin(e.t * 9) * .05; if (Math.random() < .5) FX.emit(1, e.x, .15, e.z + 1, SNOW, { sp: 2, up: 2 }); } }),
  dragon: z => {
    const D = cross.find(d => !d.busy); if (!D) return; D.busy = 1; D.g.visible = true; const ph = rnd(6.28), dir = pick([-1, 1]);
    const h = (e, x) => 1.55 + Math.sin(x * .87 + e.ph) * 1.02;
    return add({ k: 'dragon', o: D.g, D, x: 0, z, hw: 5, hz: .5, fx: 'trip', ph, hAt: h, upd: (e, dt) => { if (e.z > -70) e.ph += dt * .45; D.pose((i, v) => { const x = dir * (6 - i * 1.04); v.set(x, h(e, x) + (i < 3 ? (3 - i) * .35 : 0), Math.sin(x * .5 + e.t) * .3); }); } });
  }
};
function oncoming(e, vz) { e.vz = vz; e.go = 0; const far = 95, v = Math.max(14, G.v); e.z -= far * vz / v; e.trigZ = -far - far * vz / v; e.o.position.z = e.z; }
function drop(e) { e.dead = 1; if (e.D) { e.D.busy = 0; e.D.g.visible = false; scene.add(e.D.g); } else if (e.o.userData.n) put(e.o); if (e.o2) put(e.o2); }
const coins = (l, z, n, f = () => .9) => { for (let i = 0; i < n; i++) K.coin(l * LANE, f(i / (n - 1 || 1)), z - i * 1.9); };
const arcY = t => 1 + Math.sin(t * Math.PI) * 1.7;
const shuffle = () => [-1, 0, 1].sort(() => Math.random() - .5);

// ---------- course patterns: each returns the length of street it used ----------
const gap = () => G.v * .62 + 7;
const PAT = {
  row(z) { const [a, b, c] = shuffle(), hard = Math.random() < G.level * .12; K.low(a, z); Math.random() < .6 ? K.high(b, z) : K.car(b, z - 2); if (hard) Math.random() < .5 ? K.high(c, z) : K.low(c, z); else coins(c, z + 4, 5); if (hard || Math.random() < .5) coins(a, z + 5, 6, arcY); return 4; },
  pair(z) { const [a, b, c] = shuffle(); K.low(a, z); K.car(b, z - 2); const g = G.v * .85 + 3; K.high(a, z - g); K.low(c, z - g); coins(a, z - 4, 4); return g + 4; },
  slalom(z) { const [a, b, c] = shuffle(), g = G.v * .72 + 8; K.car(a, z); K.car(b, z); coins(c, z + 3, 4); K.car(c, z - g); K.car(a, z - g); coins(b, z - g + 3, 4); K.car(b, z - g * 2); K.low(c, z - g * 2); return g * 2 + 4; },
  trams(z) {
    const [a, b, c] = shuffle(), n = 1 + (Math.random() * 2.4 | 0); K.ramp(a, z - 3.2); for (let i = 0; i < n; i++) K.tram(a, z - 12.6 - i * 12.3); coins(a, z - 10, 5 * n, () => 4);
    K.tram(b, z - 14 - rnd(4)); if (n > 1) K.tram(b, z - 32); K.low(c, z - 12); if (n > 1) K.high(c, z - 12 - G.v * .95); if (n > 1 && pkDue()) K.pk(a, z - 9 - n * 12, pickKind(), 4.2); return 8 + n * 12.4 + 6;
  },
  express(z) { const [a, b, c] = shuffle(); K.tram(a, z, 9); if (G.level > 1) K.car(b, z - 6, 9); else K.car(b, z); coins(c, z + 8, 10); return 66; },
  rail(z) { const [a, b, c] = shuffle(); K.rail(a, z - 9); coins(a, z - 3, 8, () => 1.95); K.car(b, z - 8); K.low(c, z - 4); K.high(c, z - 4 - G.v * .85); return 20 + G.v * .3; },
  bamboo(z) { const n = 1 + (G.level > 1 ? 1 : 0), g = G.v * .9 + 4; for (let i = 0; i < n; i++) K.bam(z - i * g); coins(0, z - 3, 5); return n * g; },
  dragon(z) { K.dragon(z); return 6; },
  daruma(z) { const [a, b] = shuffle(); K.daruma(a, z); if (G.level) K.daruma(b, z - 14); return 50; },
  ghosts(z) { const s = shuffle(), g = G.v * .5 + 5; s.forEach((l, i) => K.obake(l, z - i * g)); return g * 3; },
  volley(z) { const g = G.v * .62 + 4; let free = pick([-1, 0, 1]); for (let i = 0; i < 5; i++) { for (const l of [-1, 0, 1]) if (l !== free) K.arrows(l, z - i * g); coins(free, z - i * g + 2, 3); free = clamp(free + pick([-1, 1]), -1, 1); } return g * 5; }
};
const BAG = ['row', 'row', 'pair', 'slalom', 'trams', 'rail', 'bamboo', 'dragon', 'ghosts', 'daruma', 'volley', 'express', 'trams'];
const OPEN = ['row', 'row', 'bamboo', 'trams', 'rail'];
const EVENTS = ['duel', 'bikes', 'dragons', 'duel', 'boss', 'bikes', 'duel', 'dragons'];
let bag = [], evI = 0, evAt = 0, pkAt = 0, patN = 0;
const pkDue = () => G.dist - G.cur > pkAt;
const pickKind = () => { pkAt = G.dist - G.cur + rnd(230, 330); const o = ['pkBoard', 'pkUmb', 'pkCat', 'pkPearl'].filter(k => k !== pickKind.last); return pickKind.last = patN < 9 ? 'pkBoard' : pick(o); };
function direct() {
  while (!G.hold && G.cur > -195) {
    if (G.dist - G.cur > evAt) {
      const e = EVENTS[evI++ % EVENTS.length];
      if (e === 'dragons') { const g = G.v * 1.25 + 5; K.trig(G.cur + 60, () => { banner('龍舞', 'Dragon festival'); Snd.play('roar'); hint('dragon'); }); for (let i = 0; i < 2; i++) { K.dragon(G.cur - i * g); coins(pick([-1, 0, 1]), G.cur - i * g - 6, 5); } G.cur -= g * 2 + gap(); evAt = G.dist - G.cur + rnd(150, 210); }
      else { G.hold = true; K.trig(G.cur, () => p.sky > 0 ? endEv() : START[e]()); }
      continue;
    }
    if (!bag.length) bag = BAG.slice().sort(() => Math.random() - .5);
    const n = patN < OPEN.length ? OPEN[patN] : bag.pop(); patN++;
    if (pkDue()) { K.pk(pick([-1, 0, 1]), G.cur, pickKind()); G.cur -= 9; }
    G.cur -= PAT[n](G.cur) + gap();
  }
}
function endEv() { G.ev = null; G.hold = false; hideSeq(); warn.forEach(w => w.visible = false); G.cur = Math.min(G.cur, -125); evAt = G.dist + 125 + rnd(170, 240); Snd.st.mode = p.sky > 0 ? 'sky' : 'run'; }

// ---------- set pieces ----------
const newSeq = n => Array.from({ length: n }, () => 1 + (Math.random() * 4 | 0));
const START = {
  duel() {
    const f = foes[G.kills % 3], n = clamp(3 + (G.level * .7 | 0), 3, 6); f.root.visible = true; f.root.rotation.set(0, Math.PI, 0); f.root.scale.setScalar(1.12);
    G.ev = { k: 'duel', f, z: -17, y: 11, x: p.x, lane: p.lane, seq: newSeq(n), i: 0, hits: 0, t: 0, max: 3.2 + n * .95, thr: 2, laneT: 2 }; G.slow = calm ? 1 : .35; banner('決闘', 'A bandit blocks the road'); Snd.play('gong'); Snd.st.mode = 'duel'; showSeq(); hint('duel', (seen.duel || 0) < 3);
  },
  bikes() { G.ev = { k: 'bikes', n: 3 + Math.min(3, G.level), t: .9, w: 0 }; banner('暴走', 'Bikers behind you'); Snd.play('horn'); hint('bikes'); },
  boss() {
    oni.root.visible = true; oni.root.rotation.set(0, Math.PI, 0); G.ev = { k: 'boss', f: oni, hp: 3, z: -24, y: 26, x: 0, ph: 'drop', t: 0, n: 0, seq: [], i: 0, max: 1 }; banner('鬼', 'The Oni of the red street'); Snd.play('roar'); Snd.st.mode = 'duel'; hint('boss'); $('boss').hidden = false; bossBar();
  }
};
const bossBar = () => $('boss').style.setProperty('--h', G.ev.hp / 3);
function digit(n) {
  const e = G.ev; if (G.mode !== 'run' || !e || !e.seq || e.i >= e.seq.length || (e.k === 'boss' && e.ph !== 'open') || e.ph === 'lunge') return;
  if (e.seq[e.i] !== n) { Snd.play('no'); e.t += .35; const s = $('seq'); s.classList.remove('bad'); void s.offsetWidth; s.classList.add('bad'); return; }
  e.i++; Snd.play('throw'); hero.aR.rotation.x = 2.4; showSeq();
  shots.push({ o: get('shuriken'), x: p.x + .3, y: p.y + 1.5, z: -.4, t: 0, last: e.i >= e.seq.length, ev: e, side: rnd(-.8, .8) });
}
function tickShots(dt) {
  shots = shots.filter(s => {
    const e = s.ev; s.t += dt * 5.2; const k = Math.min(1, s.t), ty = e.y + (e.k === 'boss' ? 4.4 : 1.35);
    s.o.position.set(lerp(s.x, e.x, k) + Math.sin(k * Math.PI) * s.side, lerp(s.y, ty, k) + Math.sin(k * Math.PI) * .7, lerp(s.z, e.z, k)); s.o.rotation.z += dt * 40;
    if (k < 1) return true;
    put(s.o); if (G.ev !== e) return false; Snd.play('hit'); FX.emit(e.k === 'boss' ? 22 : 12, e.x, ty, e.z + .4, 0xffb070, { sp: 6, s: .14 }); e.flinch = .22; G.shake = Math.max(G.shake, .12); gain(30, '', 0);
    if (s.last) e.k === 'duel' ? slay(e, 'Clean kill') : bossHit(e); return false;
  });
}
function slay(e, txt) { e.ph = 'dead'; e.t = 0; G.kills++; hideSeq(); gain(400, txt, 2); focus(35); Snd.play('cut'); FX.emit(46, e.x, e.y + 1.1, e.z, 0xe8351c, { sp: 7, s: .2, life: 1.1 }); for (let i = 0; i < 8; i++) K.coin(e.x + rnd(-.3, .3), 1, e.z - i * 1.6); G.slow = calm ? 1 : .4; }
function bossHit(e) {
  e.hp--; bossBar(); hideSeq(); Snd.play('boom'); G.shake = .6; FX.emit(50, e.x, 4, e.z, 0xff7a3c, { sp: 10, s: .26 }); gain(600, 'Oni staggered', 1); focus(25);
  if (e.hp <= 0) { e.ph = 'dead'; e.t = 0; gain(3000, 'Oni felled', 3); banner('討伐', 'The Oni falls'); Snd.play('gong'); G.slow = calm ? 1 : .3; G.kills++; } else { e.ph = 'attack'; e.t = -.7; e.n = 2 + G.level * .4 | 0; }
}
function glowLanes(ls, a) { warn.forEach((w, i) => { const on = ls.includes(i - 1); w.visible = on; if (on) w.material.opacity = a * (.24 + .16 * Math.sin(G.t * 22)); }); }
function tickEv(dt) {
  const e = G.ev; if (!e) return; e.t += dt; if (e.flinch > 0) e.flinch -= dt;
  if (e.k === 'duel') {
    const f = e.f, R = f.root;
    if (e.ph === 'dead') { e.z += (G.v * .8) * dt; e.y = Math.max(0, e.y + (2 - e.t * 9) * dt); animate(f, dt, 'fall'); R.position.set(e.x, e.y, e.z); if (e.z > 9) { R.visible = false; endEv(); } return; }
    e.y = Math.max(0, e.y - dt * 26); if (!e.landed && e.y <= 0) { e.landed = 1; Snd.play('land'); FX.emit(20, e.x, .2, e.z, SNOW, { sp: 5, s: .2 }); }
    if (e.ph === 'lunge') {
      e.z += 15 * dt; if (e.z < -8) e.lane = p.lane; e.x = damp(e.x, e.lane * LANE, 9, dt); animate(f, dt, 'run', 1.5); f.aR.rotation.x = 2.7;
      if (Math.abs(e.z) < 1 && Math.abs(e.x - p.x) < 1.1 && p.y < 1.5 && !e.done) { e.done = 1; if (G.moon > 0) { slay(e, 'Red Moon'); return; } Snd.play('clang'); stumble(); }
      if (p.slash > 0 && e.z > -5.5 && e.z < 1 && Math.abs(e.x - p.x) < 1.6) { Snd.play('clang'); slay(e, 'Parry'); return; }
      if (e.z > 9) { R.visible = false; if (!e.done) gain(100, 'Dodged'); endEv(); }
    } else {
      e.z = damp(e.z, -11, 3, dt); e.laneT -= dt; if (e.laneT < 0) { e.laneT = rnd(1.4, 2.6); e.lane = clamp(e.lane + pick([-1, 1]), -1, 1); } e.x = damp(e.x, e.lane * LANE, 6, dt); animate(f, dt, 'run', 1.1); if (e.flinch > 0) f.body.rotation.x = .5;
      e.thr -= dt; if (e.thr < 0 && e.i < e.seq.length) { e.thr = clamp(2.6 - G.level * .2, 1.5, 3); f.aR.rotation.x = 2.8; K.kunai(e.x, e.z + 1); Snd.play('throw'); }
      if (e.t > e.max && e.i < e.seq.length) { e.ph = 'lunge'; hideSeq(); banner('斬', 'He lunges. Dodge or parry'); Snd.play('warn'); }
    }
    R.position.set(e.x, e.y, e.z); seqUI(e, e.y + 2.7);
  } else if (e.k === 'bikes') {
    if (e.w) { glowLanes(e.ls, 1); if (e.t > 1.05) { e.ls.forEach(l => K.bike(l)); e.w = 0; e.t = 0; e.n--; warn.forEach(w => w.visible = false); } }
    else if (e.t > 1 && e.n > 0) { e.w = 1; e.t = 0; e.ls = [p.lane]; if (G.level > 1 && Math.random() < .55) e.ls.push(pick([-1, 0, 1].filter(l => l !== p.lane))); Snd.play('engine'); }
    else if (e.n <= 0 && e.t > 1.3) { gain(200, 'Shook them off'); endEv(); }
  } else {
    const f = e.f; f.sword.visible = true;
    if (e.ph === 'drop') { e.y = Math.max(0, 26 - e.t * e.t * 38); if (!e.y) { e.ph = 'attack'; e.t = -.5; e.n = 2; G.shake = .8; Snd.play('boom'); FX.emit(60, 0, .3, e.z, SNOW, { sp: 11, s: .3 }); } animate(f, dt, 'air'); }
    else if (e.ph === 'attack') {
      animate(f, dt, 'run', .55); e.x = damp(e.x, 0, 2, dt);
      if (e.t > 0 && !e.ls) { e.ls = Math.random() < .35 ? [p.lane] : [p.lane, pick([-1, 0, 1].filter(l => l !== p.lane))]; Snd.play('warn'); }
      if (e.ls) { glowLanes(e.ls, 1); f.aR.rotation.x = 2.9; f.body.rotation.x = .25; }
      if (e.t > .95) { e.ls.forEach(l => K.spikes(l, e.z + 4)); f.aR.rotation.x = .7; f.body.rotation.x = -.8; Snd.play('boom'); G.shake = .45; e.ls = null; warn.forEach(w => w.visible = false); e.t = -.75; if (--e.n < 0) { e.ph = 'open'; e.t = 0; e.seq = newSeq(clamp(4 + (3 - e.hp), 4, 6)); e.i = 0; e.max = 6.4; showSeq(); } }
    } else if (e.ph === 'open') { animate(f, dt, 'run', .45); f.body.rotation.x = e.flinch > 0 ? .5 : -.5; f.body.rotation.y = Math.sin(e.t * 5) * .2; seqUI(e, 5.9); if (e.t > e.max && e.i < e.seq.length) { e.ph = 'attack'; e.t = -.3; e.n = 2; hideSeq(); } }
    else if (e.ph === 'dead') { animate(f, dt, 'fall'); if (e.t > .5) e.z += G.v * dt; e.y = Math.max(-1, e.y - dt * 2); $('boss').hidden = true; if (e.z > 12) { f.root.visible = false; K.pk(p.lane, -70, 'pkPearl'); endEv(); } }
    f.root.position.set(e.x, e.y, e.z);
  }
}
function seqUI(e, y) { const s = proj(e.x, y, e.z), el = $('seq'); if (el.hidden) return; const w = el.offsetWidth / 2 + 10; el.style.transform = `translate(${clamp(s.x, w, innerWidth - w)}px,${Math.max(hintT > 0 ? 238 : 118, s.y)}px) translate(-50%,-100%)`; el.style.setProperty('--t', clamp(1 - e.t / e.max, 0, 1)); }

// ---------- actions ----------
const live = () => G.mode === 'run';
function move(d) { if (!live()) return; const n = clamp(p.lane + d, -1, 1); if (n === p.lane) return; p.prev = p.lane; p.lane = n; p.laneT = 0; Snd.play('lane'); }
function jump() { if (!live()) return; p.buf = .16; }
function slide() { if (!live() || p.sky > 0) return; if (!p.ground) p.vy = -22; p.slide = .68; Snd.play('slide'); if (p.board > 0 && !p.ground) { hero.flip = .99; gain(60, 'Kickflip'); } }
function slash() { if (!live() || p.slash > -.08) return; p.slash = .28; hero.slashT = .28; Snd.play('slash'); }
function moon() { if (!live() || G.focus < 100) return; G.focus = 0; G.moon = 6; G.slow = calm ? 1 : .3; banner('赤月', 'Red Moon'); Snd.play('gong'); G.shake = .4; }
function pause(f) { if (G.mode === 'run') { G.mode = 'pause'; $('pause').hidden = false; Snd.suspend(true); $('resume').focus(); } else if (G.mode === 'pause' && !f) { G.mode = 'run'; $('pause').hidden = true; Snd.suspend(false); } }
function fling(e, vx = rnd(-5, 5)) { e.fl = { vx, vy: rnd(7, 12), vz: -rnd(2, 12) - (e.vz > 0 ? 0 : 6), r: rnd(-8, 8) }; e.fx = null; e.top = 0; e.go = 0; e.upd = null; e.t = 0; if (e.k === 'arrows' || e.k === 'mark') { e.o.visible = false; } }
function clearNear(z0) { for (const e of ents) if (e.z > z0 && e.z < 9 && (e.fx || e.top || e.k === 'mark') && !e.fl) { FX.emit(12, e.x, 1, e.z, SNOW, { sp: 6, s: .22 }); if (e.D) { e.dead = 0; e.fx = null; e.kill = 1; } else fling(e); } }
function stumble() {
  if (p.inv > 0 || G.moon > 0 || p.sky > 0 || !live()) return;
  G.shake = .5; Snd.play('crash'); FX.emit(18, p.x, p.y + .8, 0, SNOW, { sp: 6, s: .2 });
  if (p.board > 0) { p.board = 0; p.inv = 1.6; pop('Board broken'); FX.emit(24, p.x, p.y + .2, 0, RED, { sp: 7 }); clearNear(-16); return; }
  G.mult = Math.max(1, G.mult >> 1); if (G.heat > 0) return die('The bandits caught you');
  G.heat = 7; p.inv = 1.3; G.slow = calm ? 1 : .55; banner('追手', 'They are right behind you'); hero.body.rotation.x = -1.1;
}
function die(why) {
  if (!live()) return; if (p.board > 0 || p.inv > 0 || G.moon > 0) return stumble();
  G.mode = 'dead'; G.deadT = 0; G.why = why; G.shake = .9; G.slow = calm ? 1 : .25; Snd.play('crash'); Snd.play('die'); Snd.st.mode = 'off'; hideSeq(); warn.forEach(w => w.visible = false); $('boss').hidden = true; $('hint').className = ''; $('pad').hidden = true;
  bank += G.coins; store.set('coins', bank); G.rec = G.score > best; if (G.rec) { best = Math.floor(G.score); store.set('best', best); }
}
function clearAll() { ents.forEach(e => e.dead || drop(e)); ents = []; shots.forEach(s => put(s.o)); shots = []; foes.forEach(f => f.root.visible = false); oni.root.visible = false; ride.g.visible = false; warn.forEach(w => w.visible = false); }
function start() {
  Snd.init(); clearAll();
  Object.assign(G, { mode: 'run', dist: 0, v: 15, score: 0, coins: 0, mult: 1, focus: 0, moon: 0, heat: 3.2, ev: null, hold: false, cur: -62, slow: 1, kills: 0, level: 0, camK: G.camK || 0 });
  Object.assign(p, { lane: 0, prev: 0, laneT: 9, x: p.x, y: 0, vy: 0, ground: true, slide: 0, slash: -1, inv: 0, board: 0, umb: 0, cat: 0, sky: 0, buf: 0 });
  bag = []; evI = 0; evAt = 330; pkAt = 210; patN = 0; G.zone = -1; hero.flip = 0; gang.forEach((f, i) => f.z = 5 + i); Snd.st.mode = 'run';
  document.body.className = 'run'; $('menu').hidden = $('over').hidden = $('pause').hidden = true; $('hud').hidden = false; $('boss').hidden = true; hideSeq(); document.activeElement?.blur();
}
function menu() { clearAll(); G.mode = 'menu'; G.dist = 0; G.v = 0; Snd.st.mode = 'menu'; document.body.className = ''; $('hud').hidden = $('over').hidden = $('pause').hidden = true; $('menu').hidden = false; Snd.suspend(false); stage(); shop(); }
function over() {
  $('over').hidden = false; $('hud').hidden = true; $('why').textContent = G.why; $('fs').textContent = Math.floor(G.score).toLocaleString('en-US'); $('fr').textContent = G.rec ? 'New best' : 'Best ' + best.toLocaleString('en-US');
  $('fd').textContent = Math.floor(G.dist) + ' m'; $('fk').textContent = G.kills; $('fc').textContent = G.coins; $('again').focus();
}

// ---------- scenery ----------
let sc = {};
function place(n, x, z, ry = 0) { const o = get(n); o.position.set(x, 0, z); o.rotation.y = ry; scen.push(o); return o; }
function scenery() {
  const zoneAt = z => ZONES[Math.floor(Math.max(0, G.dist - z) / 620) % 4];
  for (const s of [-1, 1]) {
    while (sc[s] > -235) { const Z = zoneAt(sc[s]); let i = Math.random() * Z.build.length | 0; if (i === sc.l) i = (i + 1) % Z.build.length; sc.l = i; const g = Z.gap[i]; sc[s] -= g / 2; const tr = Z.build[i].startsWith('tree'); place(Z.build[i], s * (tr ? 7.6 : 8.4), sc[s], (s < 0 ? Math.PI : 0) + (tr ? rnd(-.5, .5) : 0)).scale.y = Z.build[i].startsWith('machiya') ? rnd(.84, 1.2) : 1; sc[s] -= g / 2; }
    while (sc['b' + s] > -230) { place('bank', s * 5.5, sc['b' + s], pick([0, Math.PI])); sc['b' + s] -= rnd(14, 26); }
  }
  while (sc.p > -230) { place('pole', -7, sc.p); sc.p -= 30; }
  while (sc.a > -230) { const Z = zoneAt(sc.a); sc.as = -sc.as; place(Z.lamp, sc.as * 6.3, sc.a, sc.as < 0 ? Math.PI : 0); sc.a -= Z.lamp === 'lamp' ? 21 : 13; }
  while (sc.g > -230) { const i = Math.floor(Math.max(0, G.dist - sc.g) / 620) % 4; if (i === 3) { place(pick(['torii', 'garland', 'torii']), 0, sc.g); sc.g -= 44; } else if (i === 1) { place('garland', 0, sc.g); sc.g -= 75; } else sc.g -= 40; }
}
function stage() { // the title scene: a parked car outside the petrol station
  scen.forEach(put); scen = []; Object.assign(sc, { '-1': -30, 1: -44, 'b-1': 4, b1: -30, p: -4, a: -36, as: 1, g: -300 });
  place('gas', 8.4, -13); place('car0', 4.6, -6.2, .25); place('tree1', -8.4, -15); place('tree0', -9, -2, 1); place('lamp', -6.4, -20, Math.PI);
  scenery(); hero.root.position.set(1.5, 0, 0); p.x = 1.5; p.lane = 0; G.camK = 0; G.zone = -1; gang.forEach(f => f.z = 14); U.bend.value.x = 0;
}

// ---------- main update ----------
const sunAt = (M, Z) => new T.Vector3(...(Z.disc ? [-.2, .235, -1] : [-.5, .42, -1])).normalize();
const L0 = ZONES.map(z => ({ top: new T.Color(z.top), haze: new T.Color(z.haze), sun: new T.Color(z.sun), dir: sunAt(0, z) })), now = { top: L0[0].top.clone(), haze: L0[0].haze.clone(), sun: L0[0].sun.clone(), key: ZONES[0].key, env: 1 }; let snowAmt = .12, railAmt = 0, envI = -1, envK = 1;
const ENV = L0.map((l, i) => bakeEnv(() => { skyU.top.value.copy(l.top); U.haze.value.copy(l.haze); U.sunC.value.copy(l.sun).multiplyScalar(ZONES[i].key * .5); U.sunD.value.copy(l.dir); skyU.disc.value = 0; skyU.moon.value = 0; }));
function mood(dt) {
  const zi = Math.floor((G.dist + (G.mode === 'menu' ? 0 : 40)) / 620) % 4, Z = ZONES[zi], k = G.mode === 'menu' ? 9 : .7, M = G.moon > 0, e = M ? 4 : zi, t = L0[e], q = 1 - Math.exp(-dt * (M ? 5 : k));
  if (zi !== G.zone) { G.zone = zi; if (G.mode === 'run' && G.dist > 30) { banner(Z.jp, Z.name); gain(500, '', 0); } }
  now.top.lerp(t.top, q); now.haze.lerp(t.haze, q); now.sun.lerp(t.sun, q); now.key += (ZONES[e].key - now.key) * q; U.sunD.value.lerp(t.dir, q).normalize(); scene.fog.density += (ZONES[e].dens - scene.fog.density) * q;
  snowAmt = damp(snowAmt, Z.snow, k, dt); railAmt = damp(railAmt, Z.rails, k, dt);
  skyU.top.value.copy(now.top); U.haze.value.copy(now.haze); U.sunC.value.copy(now.sun).multiplyScalar(now.key * .5); skyU.disc.value = damp(skyU.disc.value, Z.disc && !M ? 1 : 0, k, dt); skyU.moon.value = damp(skyU.moon.value, M ? 1 : 0, 4, dt);
  // swap the sky light while it is dimmed, so districts melt into each other
  if (envI !== e) { envK = Math.max(0, envK - dt * (envI < 0 ? 99 : 1.6)); if (!envK) { envI = e; scene.environment = ENV[e]; } } else envK = Math.min(1, envK + dt * 1.2); scene.environmentIntensity = (.55 + .45 * envK) * 1.9;
  key.color.copy(now.sun).lerp(tmpW, .25); key.intensity = now.key * 1.25; key.target.position.set(0, 0, -19); key.position.copy(U.sunD.value).multiplyScalar(85).add(key.target.position); hemi.color.copy(now.top).lerp(tmpB, .8); hemi.groundColor.copy(now.haze).multiplyScalar(.6); hemi.intensity = 1.15;
  U.snow.value = .32 + snowAmt * .5; roadU.snow.value = snowAmt; roadU.rails.value = railAmt; snowU.lc.value.copy(now.haze).multiplyScalar(1.6).add(tmpS);
  lands.forEach((m, i) => { m.position.y = damp(m.position.y, i === zi && !M ? 0 : -150, i === zi ? .9 : .6, dt); m.visible = m.position.y > -125; m.position.x = [0, 0, 0, -18][i] + U.bend.value.x * 24000 - p.x * .4; });
}
const tmpW = new T.Color(1, .93, .88), tmpB = new T.Color(.42, .5, .72), tmpS = new T.Color(.42, .43, .5);
// the four lamps nearest the runner light the street for real; the rest use painted pools of light
const near = []; function lampLight() {
  near.length = 0; for (const o of [...scen, ...ents.map(e => e.o), ...ents.map(e => e.o2)]) if (o && o.userData.lamps && o.userData.lamps.length && o.visible && o.position.z > -40) for (const l of o.userData.lamps) { const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), x = o.position.x + l.x * c + l.z * s, z = o.position.z - l.x * s + l.z * c, d = Math.abs(z + 4) + Math.abs(x) * .3; if (z > -24 && z < 9) near.push({ x: x + U.bend.value.x * Math.max(0, -z - 6) ** 2, y: o.position.y + l.y, z, d, l }); }
  near.sort((a, b) => a.d - b.d); const cut = near.length > 4 ? near[4].d : 24; LAMPS.forEach((L, i) => { const n = near[i]; if (!n) { L.intensity = 0; return; } L.position.set(n.x, n.y, n.z); L.color.set(n.l.c); L.intensity = 13 * n.l.p * clamp((cut - n.d) / 4, 0, 1); });
}
function platform() { // height of whatever is under the player's feet
  let g = 0; for (const e of ents) if (e.top && !e.fl && Math.abs(e.x - p.x) < e.hw + .22 && Math.abs(e.z) < e.hz + .3) { const h = e.ramp ? clamp((e.z + e.hz) / (2 * e.hz), 0, 1) * e.y1 : e.y1; if (e.ramp || p.y >= h - .6) if (h > g) { g = h; p.on = e.k; } } return g;
}
function player(dt) {
  p.laneT += dt; p.inv -= dt; p.slash -= dt; p.buf -= dt; p.slide -= dt; for (const k of ['board', 'umb', 'cat']) p[k] = Math.max(0, p[k] - dt);
  p.x = damp(p.x, p.lane * LANE, 15, dt); p.h = p.slide > 0 ? .85 : 1.6;
  if (p.sky > 0) {
    p.sky -= dt; p.y = damp(p.y, 13 + Math.sin(G.t * 1.8) * .5, 2.2, dt); p.vy = 0; p.ground = false; ride.g.visible = true;
    ride.pose((i, v) => { const j = i - 3; v.set(p.x * (1 - clamp(i, 0, 14) * .035) + Math.sin(G.t * 3 - i * .45) * .18 * Math.abs(j) * .5, p.y - .55 - Math.max(0, j - 1) * .2 + Math.sin(G.t * 3.4 - i * .5) * .12 * Math.abs(j), j * 1.04); });
    if (p.sky <= 0) { p.vy = 2; p.inv = 1.4; clearNear(-48); FX.emit(40, p.x, p.y, 0, 0xffb060, { sp: 8, s: .24 }); Snd.st.mode = G.ev ? 'duel' : 'run'; p.fall = 1; }
    return;
  }
  if (ride.g.visible) { ride.g.position.y += dt * 9; ride.g.position.z -= dt * 26; if (ride.g.position.z < -150) { ride.g.visible = false; } }
  p.on = ''; const g = platform();
  if (p.buf > 0 && p.ground) { p.vy = p.board > 0 ? 14.3 : 13; p.ground = false; p.buf = 0; p.slide = 0; hero.flip = p.y > 1 || p.board > 0 ? .99 : 0; Snd.play('jump'); FX.emit(9, p.x, p.y + .1, .2, SNOW, { sp: 3, s: .14 }); }
  if (!p.ground || p.y > g + .02) {
    p.vy -= 34 * dt; p.glide = p.umb > 0 && p.held && p.vy < -1.6; if (p.glide) p.vy = Math.max(p.vy, -2.4); if (p.fall) p.vy = Math.max(p.vy, -15); p.y += p.vy * dt; p.ground = false;
    if (p.y <= g && p.vy <= 0) { p.y = g; p.ground = true; p.glide = false; if (p.fall) { p.fall = 0; clearNear(-30); G.shake = .5; Snd.play('boom'); FX.emit(40, p.x, .2, 0, SNOW, { sp: 9, s: .26 }); gain(300, 'Dragon landing'); } else if (p.vy < -9) { Snd.play('land'); FX.emit(7, p.x, p.y + .05, 0, SNOW, { sp: 3, s: .13 }); } p.vy = 0; }
  } else { p.y = g; p.ground = true; p.vy = 0; }
  if (p.ground && p.on === 'rail') { G.score += 60 * dt * G.mult; focus(14 * dt); FX.emit(3, p.x, 1.05, .3, 0xffc070, { sp: 4, up: 2, s: .09, life: .4 }); if (!p.grind) { p.grind = 1; gain(50, 'Grind'); } } else p.grind = 0;
}
function collide(dt) {
  for (const e of ents) {
    if (e.fl || e.dead) continue; const dx = Math.abs(e.x - p.x);
    if (e.trig) { if (e.z > -3) { e.kill = 1; const f = e.trig; e.trig = null; f(); } continue; }
    if (e.coin) {
      if ((p.cat > 0 || p.sky > 0 && dx < 1) && e.z > -9 && e.z < 1.5 && Math.abs(e.y - p.y) < 6) { e.x = damp(e.x, p.x, 14, dt); e.y = damp(e.y, p.y + .9, 14, dt); if (e.z < -.5) e.z += dt * 16; }
      if (Math.abs(e.z) < .9 && dx < .95 && e.y > p.y - .5 && e.y < p.y + 2.1) { e.kill = 1; G.coins++; G.score += 10 * G.mult; focus(1.1); Snd.play('coin', G.coins); FX.emit(4, e.x, e.y, e.z, 0xffc876, { sp: 3, s: .1, life: .35 }); } continue;
    }
    if (e.pk) { if (Math.abs(e.z) < 1 && dx < 1.2 && Math.abs(e.y - p.y - .9) < 1.7) { e.kill = 1; grab(e.pk); } continue; }
    if (e.z > -G.v * 1.6 && e.z < -4 && HINTS[e.k] && (e.k === 'bam' || e.k === 'dragon' || dx < 1.2)) hint(e.k);
    if (e.cut && (p.slash > .06 || G.moon > 0 && e.z > -1.6) && e.z > -(4 + G.v * .07) && e.z < 2.2 && dx < Math.max(1.7, e.hw + .5)) {
      if (e.k === 'kunai') { Snd.play('clang'); gain(80, 'Deflect'); FX.emit(12, e.x, 1.2, e.z, 0xffe0b0, { sp: 7, s: .1 }); } else { Snd.play('cut'); gain(e.k === 'bam' ? 60 : 150, { bam: 'Cut', obake: 'Ghost cut', bike: 'Biker down' }[e.k]); if (e.k === 'bike') G.kills++; FX.emit(20, e.k === 'bam' ? p.x : e.x, 1.4, e.z, e.k === 'bam' ? 0xb39a66 : 0xe8351c, { sp: 7, s: .15, w: e.k === 'bam' ? 2 : .3 }); }
      focus(9); G.shake = Math.max(G.shake, .15); if (e.k === 'bam') { e.fx = null; e.cut = 0; e.o.scale.y = .28; e.hi = { vy: 9, vx: rnd(-2, 2) }; } else fling(e, pick([-6, 6])); continue;
    }
    if (!e.fx) continue;
    const zin = Math.abs(e.z) < e.hz + .32;
    if (zin && dx < e.hw + (e.hw > 3 ? 0 : .24)) {
      let y0 = e.y0, y1 = e.y1; if (e.hAt) { const h = e.hAt(e, p.x); y0 = h - .42; y1 = h + .42; } if (e.k === 'obake') { y0 = e.y; y1 = e.y + 1.8; }
      if (p.y + .16 < y1 - (e.top ? .55 : 0) && p.y + p.h > y0 && p.sky <= 0) {
        if (G.moon > 0 || p.fall) { Snd.play('cut'); FX.emit(26, e.x, 1.4, e.z, 0xffb070, { sp: 9, s: .2 }); G.shake = .4; if (e.D) e.fx = null; else fling(e, (e.x - p.x || rnd(-1, 1)) > 0 ? 9 : -9); gain(120, 'Smash'); continue; }
        if (p.inv > 0) continue;
        if (e.hz > 1 && p.laneT < .35 && e.z + e.hz > 1) { p.lane = p.prev; p.laneT = 9; stumble(); }
        else if (e.fx === 'die') die(e.k === 'tram' ? 'Flattened by the last tram' : 'You met a parked legend');
        else { if (!e.hAt) { e.fx = null; e.cut = 0; if (e.k !== 'bam' && e.k !== 'rail') fling(e); else if (e.k === 'bam') { e.o.scale.y = .28; e.hi = { vy: 7, vx: 1 }; } } else e.fx = null; stumble(); }
        if (!live()) return;
      }
    } else if (e.near && !e.passed && e.z > .2 && e.z < 2.4 && p.laneT < .42 && Math.abs(e.x - p.prev * LANE) < 1 && Math.abs(e.x - p.x) < 3.2) { e.passed = 1; gain(70, 'Close call'); focus(12); Snd.play('near'); }
  }
}
function grab(w) {
  Snd.play('pick'); FX.emit(26, p.x, p.y + 1, 0, 0xffc876, { sp: 6 });
  if (w === 'pkBoard') { p.board = 16; banner('板', 'Skateboard: higher jumps, one free crash'); }
  if (w === 'pkUmb') { p.umb = 16; banner('傘', touch ? 'Umbrella: swipe up and hold to glide' : 'Umbrella: hold jump to glide'); }
  if (w === 'pkCat') { p.cat = 14; banner('猫', 'Lucky cat: pulls in every coin'); }
  if (w === 'pkPearl') { p.sky = 10; p.fall = 0; p.slide = 0; ride.g.position.set(0, 0, 0); banner('昇龍', 'Ride the dragon'); Snd.play('roar'); Snd.st.mode = 'sky'; let l = p.lane; for (let i = 0; i < 9; i++) { const n = clamp(l + pick([-1, 0, 1]), -1, 1); for (let j = 0; j < 7; j++) K.coin(lerp(l, n, clamp((j - 4) / 3, 0, 1)) * LANE, 14 + Math.sin(i + j * .4) * .4, -30 - i * 22 - j * 2.6); l = n; } }
}
function update(dt) {
  G.t += dt; U.t.value += dt; const run = G.mode === 'run', dead = G.mode === 'dead';
  G.slow = damp(G.slow, 1, 1.6, dt); if (run || dead) dt *= clamp(G.slow, .2, 1);
  if (run) {
    G.level = Math.floor(G.dist / 450); const tv = Math.min(34, 16.5 + G.dist * .0052) * (G.moon > 0 ? 1.45 : 1) * (p.sky > 0 ? 1.35 : 1) * (p.board > 0 ? 1.08 : 1) * (p.inv > 0 && G.heat > 5 ? .82 : 1) * (G.ev && G.ev.k !== 'bikes' ? .92 : 1);
    G.v = damp(G.v, tv, 2.2, dt); G.heat = Math.max(0, G.heat - dt); G.score += G.v * dt * G.mult * .5; if (G.moon > 0) { G.moon -= dt; if (Math.random() < .6) FX.emit(1, p.x + rnd(-.5, .5), p.y + rnd(1.6), .3, 0xff5a34, { sp: 1, g: -3, s: .2 }); }
  } else if (dead) { G.v = damp(G.v, 0, 5, dt); G.deadT += dt; if (G.deadT > 1.15 && $('over').hidden) over(); }
  const ds = (G.mode === 'menu' ? 0 : G.v) * dt; G.dist += ds; G.cur += ds;
  // the street bends left and right as you run
  U.bend.value.x = damp(U.bend.value.x, G.mode === 'menu' ? 0 : (Math.sin(G.dist * .0061) + Math.sin(G.dist * .0023 + 1) * .7) * .00085 * (p.sky > 0 ? .4 : 1), 1, dt);
  for (const k in sc) if (typeof sc[k] === 'number' && !['as', 'l'].includes(k)) sc[k] += ds;
  scen = scen.filter(o => { o.position.z += ds; if (o.position.z > 34) { put(o); return false; } return true; }); scenery();
  if (run) { direct(); player(dt); tickEv(dt); tickShots(dt); }
  for (const e of ents) {
    e.t += dt; e.z += ds; if (e.trigZ && !e.go && e.z > e.trigZ) { e.go = 1; if (e.k === 'tram') Snd.play('horn'); } if (e.go && !dead) e.z += e.vz * dt;
    if (e.upd) e.upd(e, dt); if (e.fl) { e.x += e.fl.vx * dt; e.y += e.fl.vy * dt; e.fl.vy -= 22 * dt; e.z += e.fl.vz * dt; e.o.rotation.x += e.fl.r * dt; e.o.rotation.z += e.fl.r * .6 * dt; if (e.y < -5) e.kill = 1; }
    e.o.position.set(e.x, e.y, e.z); if (e.o2 && e.k === 'car') { e.o2.position.set(e.x, e.y, e.z); }
    if (e.k === 'bam') { e.o2.position.set(0, 0, e.z); if (e.hi) { e.hi.y = (e.hi.y || 0) + e.hi.vy * dt; e.hi.vy -= 20 * dt; e.hi.x = (e.hi.x || 0) + e.hi.vx * dt; e.o2.position.set(e.hi.x, e.hi.y, e.z - 1); e.o2.rotation.x -= dt * 2.4; e.o2.rotation.z += dt * e.hi.vx * .2; } }
    if (e.z > 13 + e.hz && !(e.vz < 0) || e.z < -330) e.kill = 1;
  }
  if (run) collide(dt);
  ents = ents.filter(e => { if (e.kill && !e.dead) drop(e); return !e.dead; });
  // characters
  const H = hero.root, onB = p.board > 0;
  if (G.mode === 'menu') { animate(hero, dt, 'stand'); H.position.set(1.5, 0, 0); H.rotation.y = -.18; }
  else { H.rotation.y = damp(H.rotation.y, clamp((p.x - p.lane * LANE) * .28, -.5, .5), 14, dt); H.rotation.z = (p.x - p.lane * LANE) * .07; H.position.set(p.x, p.y + (onB && p.sky <= 0 ? .2 : 0), dead ? .3 : 0); animate(hero, dt, dead ? 'fall' : p.sky > 0 ? 'ride' : p.slide > 0 && p.ground ? 'slide' : onB ? 'ride' : p.ground ? 'run' : 'air', G.v / 21); }
  H.visible = !(p.inv > 0 && run && !p.fall && Math.sin(G.t * 40) > .3 && G.heat < 6.4);
  boardM.visible = onB && p.sky <= 0; boardM.position.set(p.x, p.y + .02, 0); boardM.rotation.set(0, H.rotation.y * .6, hero.flip * 12.56); if (onB && p.ground && run && Math.random() < .5) FX.emit(1, p.x, p.y + .1, .7, SNOW, { sp: 2, up: 1 });
  umbM.visible = p.umb > 0 && !p.ground && p.sky <= 0; umbM.position.set(p.x + .1, p.y + .1, 0); umbM.rotation.z = (p.x - p.lane * LANE) * .15; if (umbM.visible) hero.aR.rotation.x = 2.9;
  if (run && p.ground && !onB && p.y < .1 && Math.random() < .3) FX.emit(1, p.x + rnd(-.2, .2), .08, .3, SNOW, { sp: 1.6, up: 1, s: .1 });
  const by = H.position.y + hero.body.position.y; scarf.tick(p.x + H.rotation.z * -.9, by + (p.slide > 0 && run ? .45 : .6), (p.slide > 0 && run ? .7 : hero.body.rotation.x < -.2 ? -.06 : .12), G.t, G.mode === 'menu' || dead ? 0 : G.v);
  arc.visible = p.slash > 0 && run; if (arc.visible) { const t = 1 - p.slash / .28; arc.position.set(p.x, p.y + 1.05, -.5); arc.rotation.set(-Math.PI / 2 + .25, 0, lerp(-1.1, .9, t)); arc.scale.setScalar(.9 + t * .7); arc.material.opacity = 1 - t * t; }
  gang.forEach((f, i) => { const tz = dead ? [1.3, 1.5, -1.6][i] : G.heat > 0 ? [2.5, 2.9, 4][i] : 14; f.z = damp(f.z, tz, dead ? 2.4 : G.heat > 0 ? 3 : .9, dt); f.x = damp(f.x, p.x + [-1.7, 1.75, .3][i], 5, dt); f.root.visible = f.z < 6.6; f.root.position.set(f.x, damp(f.root.position.y, p.sky > 0 ? 0 : p.y, 7, dt), f.z); f.root.rotation.y = dead ? [-.9, .9, Math.PI][i] * clamp(G.deadT, 0, 1) : 0; animate(f, dt, dead && G.deadT > .9 ? 'stand' : 'run', G.v / 20 + .1); if (!dead && G.heat > 0) f.aR.rotation.x = 2.2 + Math.sin(G.t * 6 + i) * .5; });
  mood(dt); lampLight(); FX.tick(dt, ds); Snd.st.tense = clamp(G.heat / 5, G.level * .1, 1); Snd.st.bpm = 126 + Math.min(34, G.dist * .01); Snd.tick(G.v);
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').className = '';
  view(dt, ds); if (run) hud();
}
const cp = new T.Vector3(), cl = new T.Vector3(); let shx = 0, camY = 0, fovK = 0;
function view(dt, ds) {
  const asp = innerWidth / innerHeight, tall = clamp((1.05 - asp) / .55, 0, 1); G.camK = damp(G.camK || 0, G.mode === 'menu' ? 0 : 1, 2.6, dt); const k = G.camK;
  camY = damp(camY, p.sky > 0 || p.ground ? p.y : Math.max(p.y * .55, Math.min(camY, p.y)), 5, dt); G.shake = Math.max(0, G.shake - dt * 1.5); const s = calm ? 0 : G.shake ** 2 * .6;
  const mx = tall ? 1.5 : lerp(-1.2, .2, tall), dz = G.mode === 'dead' ? -1.6 : 0;
  cp.set(lerp(mx + Math.sin(G.t * .22) * .15, p.x * .74, k), lerp(1.55, 3.75 + tall * .5 + camY * .93, k), lerp(6.6 + tall * 2.4, 6.7 + tall * 1.6 + dz, k));
  cl.set(lerp(tall ? 1.6 : -.4, p.x * .62, k), lerp(tall ? 2.5 : 2.75, 1.45 + camY * .9, k), -7);
  cam.position.copy(cp).add(_v.set(rnd(-s, s), rnd(-s, s), 0)); fovK = damp(fovK, calm ? 0 : clamp((G.v - 15) * .55, 0, 14) + (G.moon > 0 ? 6 : 0), 3, dt); cam.fov = 54 + tall * 14 + fovK * k; cam.aspect = asp; cam.up.set(calm ? 0 : -U.bend.value.x * 45 * k, 1, 0); cam.lookAt(cl); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  sky.position.copy(cam.position); snowU.dz.value = (snowU.dz.value + ds) % 66; snowU.st.value = calm ? 0 : clamp((G.v - 12) * .06, 0, 1.7) * k; snowU.cx.value = cam.position.x; snowU.cy.value = Math.max(0, cam.position.y - 5); roadU.dist.value = G.dist % 4096; outM.uniforms.spd.value = calm ? 0 : clamp((G.v - 17) / 22, 0, .8) * k;
}
const sunS = new T.Vector3(); let rayV = .3;
function render() {
  const all = [...scen, ...ents.map(e => e.o)]; renderer.info.reset();
  const q = GFX[level], back = [], rest = []; for (const o of all) { const L = o.userData.lit, z = o.position.z; if (L) L.castShadow = z > -q.cast && z < 14; if (o.visible && (z > 17 || z < -q.far)) { o.visible = false; rest.push(o); } }
  for (const f of [...gang, ...foes]) if (f.root.visible) back.push(f.root);
  // mirror the street into the wet asphalt
  rcam.position.set(cam.position.x, -cam.position.y, cam.position.z); rcam.up.set(cam.up.x, -cam.up.y, 0); rcam.lookAt(cl.x, -cl.y, cl.z); rcam.fov = cam.fov; rcam.aspect = cam.aspect; rcam.updateProjectionMatrix(); rcam.updateMatrixWorld();
  roadU.rm.value.multiplyMatrices(rcam.projectionMatrix, rcam.matrixWorldInverse.copy(rcam.matrixWorld).invert());
  const hid = []; for (const o of all) if (o.visible && (o.position.z < -q.mir || o.position.z > 6)) { o.visible = false; hid.push(o); }
  const sh = renderer.shadowMap; sh.autoUpdate = false; road.visible = false; for (const o of back) if (o.position.z > 1) { o.visible = false; hid.push(o); } sky.position.copy(rcam.position); sky.scale.y = -1; renderer.setRenderTarget(rt); renderer.render(scene, rcam); road.visible = true; sky.scale.y = 1; sky.position.copy(cam.position); hid.forEach(o => o.visible = true);
  sh.autoUpdate = true; renderer.setRenderTarget(hdr); renderer.render(scene, cam);
  sunS.copy(U.sunD.value).multiplyScalar(300).add(cam.position).project(cam); sunS.set(sunS.x * .5 + .5, sunS.y * .5 + .5, sunS.z < 1 ? 1 : 0); outM.uniforms.ray.value = .13; film(sunS); rest.forEach(o => o.visible = true);
}
// ---------- graphics settings ----------
const GFX = {
  high: { ratio: 1.6, px: 2.6e6, msaa: 4, shadow: 2048, ao: true, refl: .5, bloom: 6, far: 240, mir: 75, cast: 60 }, medium: { ratio: 1.2, px: 1.6e6, msaa: 4, shadow: 1536, ao: true, refl: .4, bloom: 5, far: 210, mir: 60, cast: 52 },
  low: { ratio: 1, px: 1.0e6, msaa: 0, shadow: 1024, ao: false, refl: .33, bloom: 4, far: 160, mir: 42, cast: 38 }, lowest: { ratio: .75, px: .55e6, msaa: 0, shadow: 512, ao: false, refl: .25, bloom: 3, far: 125, mir: 30, cast: 26 }
};
const LEVELS = ['high', 'medium', 'low', 'lowest']; let gfx = GFX[ASSETS.gfx] ? ASSETS.gfx : 'auto', level = gfx === 'auto' ? ASSETS.hi ? 'high' : 'medium' : gfx;
function size() {
  const q = GFX[level], w = innerWidth, h = innerHeight; let k = Math.min(devicePixelRatio || 1, q.ratio); k = Math.min(k, Math.sqrt(q.px / (w * h))); Object.assign(Q, { msaa: q.msaa, ao: q.ao, refl: q.refl, bloom: q.bloom });
  renderer.setPixelRatio(k); renderer.setSize(w, h, false); if (key.shadow.mapSize.x !== q.shadow) { key.shadow.mapSize.set(q.shadow, q.shadow); key.shadow.map?.dispose(); key.shadow.map = null; } targets(canvas.width, canvas.height); snowU.px.value = canvas.height / 900;
}
let tuned = gfx !== 'auto'; const paintGfx = () => document.querySelectorAll('.gfx').forEach(b => b.textContent = 'Graphics: ' + gfx);
function cycleGfx() { const o = ['auto', ...LEVELS]; gfx = o[(o.indexOf(gfx) + 1) % o.length]; store.set('gfx', gfx); level = gfx === 'auto' ? 'high' : gfx; tuned = gfx !== 'auto'; was = null; acc = cnt = 0; size(); paintGfx(); if (G.mode === 'pause') render(); }
addEventListener('resize', size);

// ---------- input ----------
const KEYS = { ArrowLeft: () => move(-1), KeyA: () => move(-1), ArrowRight: () => move(1), KeyD: () => move(1), ArrowUp: jump, KeyW: jump, Space: jump, ArrowDown: slide, KeyS: slide, KeyF: slash, KeyJ: slash, KeyE: moon, ShiftLeft: moon, Escape: () => pause(), KeyP: () => pause() };
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
  if (G.mode === 'run' || G.mode === 'pause') { if (m) { if (!e.repeat) digit(+m[1]); e.preventDefault(); return; } if (KEYS[e.code] && !(G.mode === 'pause' && e.code === 'Space')) { e.preventDefault(); if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) p.held = 1; if (!e.repeat) KEYS[e.code](); } }
  else if ((e.code === 'Enter' || e.code === 'Space') && !e.target.closest?.('button')) { if (G.mode === 'menu' || !$('over').hidden) { e.preventDefault(); start(); } }
  if (e.code === 'KeyM') toggleSound();
});
addEventListener('keyup', e => { if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) p.held = 0; });
let td = null;
canvas.addEventListener('pointerdown', e => { td = { x: e.clientX, y: e.clientY, used: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
canvas.addEventListener('pointermove', e => { if (!td || td.used) return; const dx = e.clientX - td.x, dy = e.clientY - td.y; if (Math.hypot(dx, dy) < 26) return; td.used = 1; if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx)); else if (dy < 0) { p.held = 1; jump(); } else slide(); });
const up = () => { if (td && !td.used) slash(); td = null; p.held = 0; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', () => { td = null; p.held = 0; });
$('pad').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); digit(+b.dataset.n); } });
$('pad').addEventListener('click', e => { if (!e.detail && e.target.dataset.n) digit(+e.target.dataset.n); });
$('moon').addEventListener('click', moon); $('pb').addEventListener('click', () => pause()); $('go').addEventListener('click', start); $('again').addEventListener('click', start); $('resume').addEventListener('click', () => pause()); $('quit').addEventListener('click', menu); $('home').addEventListener('click', menu);
function toggleSound() { Snd.mute(Snd.on); store.set('mute', !Snd.on); paintSound(); }
const paintSound = () => document.querySelectorAll('.snd').forEach(b => { b.textContent = Snd.on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', Snd.on); });
document.querySelectorAll('.snd').forEach(b => b.addEventListener('click', toggleSound)); if (store.get('mute', false)) Snd.mute(true); paintSound();
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); }); addEventListener('blur', () => pause(true));
document.querySelectorAll('.gfx').forEach(b => b.addEventListener('click', cycleGfx)); paintGfx();
function shop() {
  $('bank').textContent = dev ? 'unlimited' : bank; $('best').textContent = best.toLocaleString('en-US');
  $('robes').innerHTML = ROBES.map((r, i) => `<button data-i="${i}" id="robe${i}" aria-pressed="${i === robe}" ${!owned.includes(i) && bank < r.c ? 'disabled' : ''}><span style="background:linear-gradient(135deg,#${r.robe.toString(16).padStart(6, 0)} 60%,#${r.scarf.toString(16).padStart(6, 0)} 60%)"></span>${r.n}<small>${i === robe ? 'Worn' : owned.includes(i) ? 'Owned' : r.c + ' coins'}</small></button>`).join('');
}
$('robes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (!owned.includes(i)) { if (bank < ROBES[i].c) return; bank -= ROBES[i].c; owned.push(i); store.set('robes', owned); store.set('coins', bank); } robe = i; store.set('robe', i); dress(); shop(); $('robe' + i).focus(); });

// ---------- loop ----------
let last = 0, acc = 0, cnt = 0, was = null; size(); menu();
// On Auto, step down a level when frames run long, and undo it if that did not help (a capped frame rate, not a slow GPU).
function adapt(a) {
  if (was && a > was.a * .9) { level = was.level; size(); tuned = true; return; } const i = LEVELS.indexOf(level); if (a < .0192 || i === LEVELS.length - 1) { was = null; return; } was = { a, level }; level = LEVELS[i + 1]; size();
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, raw || .016); if (G.mode === 'pause') return;
  if (dt > .024) { update(dt / 2); update(dt / 2); } else update(dt); render();
  if (raw < .2 && !tuned) { acc += raw; if (++cnt === 90) { adapt(acc / 90); acc = cnt = 0; } }
}
requestAnimationFrame(loop);
window.RSR = { G, p, hero, foes, gang, oni, cam, quality(l) { level = l; tuned = true; size(); }, get level() { return level; }, renderer, get ents() { return ents; }, get scen() { return scen; }, update, render, start, move, jump, slide, slash, digit, moon, grab, START, PAT, K, clearAll };
}
