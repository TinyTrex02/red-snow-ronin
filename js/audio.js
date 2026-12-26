'use strict';
// Everything you hear is synthesised: taiko, shime, koto plucks, wind and effects.
const Snd = (() => {
  let ac, out, mus, sfx, noise, wind, on = true, step = 0, next = 0, bar = 0;
  const pl = {}, S = [146.83, 155.56, 196, 220, 233.08, 293.66, 311.13, 392, 440, 466.16];
  const LINES = [[5, 0, 4, 0, 3, 0, 4, 5, 0, 0, 6, 5, 4, 0, 3, 0], [5, 0, 0, 5, 6, 0, 5, 4, 0, 3, 0, 4, 3, 0, 1, 0], [7, 0, 6, 5, 0, 4, 5, 0, 6, 0, 5, 0, 4, 3, 4, 0], [2, 0, 3, 4, 0, 3, 0, 1, 2, 0, 3, 0, 5, 0, 4, 0]];
  const st = { tense: 0, mode: 'menu', bpm: 128 };
  function init() {
    if (ac) { ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); out = ac.createDynamicsCompressor(); const m = ac.createGain(); m.gain.value = .8; out.connect(m); m.connect(ac.destination); out.master = m;
    mus = ac.createGain(); mus.gain.value = .5; mus.connect(out); sfx = ac.createGain(); sfx.gain.value = .75; sfx.connect(out);
    const n = ac.sampleRate, b = ac.createBuffer(1, n * 2, n), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
    S.forEach((f, k) => { // Karplus-Strong koto
      const L = n * 1.4 | 0, B = ac.createBuffer(1, L, n), y = B.getChannelData(0), P = Math.round(n / f), r = new Float32Array(P); for (let i = 0; i < P; i++) r[i] = Math.random() * 2 - 1;
      for (let i = 0; i < L; i++) { const j = i % P, v = r[j]; r[j] = (v * .52 + r[(j + 1) % P] * .48) * .996; y[i] = v * Math.min(1, (L - i) / 4000); } pl[k] = B;
    });
    const w = ac.createBufferSource(); w.buffer = noise; w.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .7; wind = ac.createGain(); wind.gain.value = .05; w.connect(f); f.connect(wind); wind.connect(out); w.start(); wind.f = f;
    next = ac.currentTime + .1; api.mute(!on);
  }
  const env = (g, t, v, d) => { g.gain.setValueAtTime(Math.max(.0001, v), t); g.gain.exponentialRampToValueAtTime(.0001, t + d); };
  function tone(f0, f1, d, v, type = 'sine', t = ac.currentTime, dst = sfx) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, v, d); o.connect(g); g.connect(dst); o.start(t); o.stop(t + d); }
  function hiss(f0, f1, d, v, q = 1, t = ac.currentTime, dst = sfx, type = 'bandpass') { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, v, d); s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + d); }
  const taiko = (t, v) => { tone(128, 46, .42, v, 'sine', t, mus); hiss(320, 120, .07, v * .5, .8, t, mus); };
  const shime = (t, v) => { tone(520, 330, .07, v * .5, 'triangle', t, mus); hiss(2600, 1500, .05, v, 1.4, t, mus); };
  const pluck = (k, t, v) => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = pl[k]; g.gain.value = v; s.connect(g); g.connect(mus); s.start(t); };
  const F = {
    jump: () => hiss(500, 1500, .2, .22), slide: () => hiss(1900, 500, .4, .24), lane: () => hiss(900, 1600, .09, .12), land: () => { tone(110, 50, .12, .3); hiss(700, 200, .1, .15); },
    slash: () => { hiss(5200, 1100, .2, .5, 2.4); tone(2300, 1500, .12, .05, 'triangle'); }, cut: () => { hiss(1500, 300, .22, .6, .7); tone(240, 90, .15, .4, 'triangle'); },
    clang: () => { for (const f of [1870, 2630, 3710]) tone(f, f * .98, .5, .09, 'triangle'); hiss(6000, 3000, .06, .4); },
    throw: () => hiss(3200, 6200, .12, .28, 4), hit: () => { tone(300, 80, .16, .45, 'triangle'); hiss(2400, 700, .1, .4); }, no: () => tone(140, 95, .2, .28, 'square'),
    coin: (n = 0) => { const f = [880, 932, 1175, 1319, 1397, 1760][n % 6]; tone(f, f, .16, .09, 'triangle'); tone(f * 2, f * 2, .09, .04); },
    near: () => { tone(700, 1500, .16, .1, 'sine'); hiss(900, 3000, .18, .2); }, pick: () => [0, .07, .14, .21].forEach((d, i) => tone([587, 784, 880, 1175][i], [587, 784, 880, 1175][i], .3, .12, 'triangle', ac.currentTime + d)),
    crash: () => { hiss(900, 90, .5, .9, .5); tone(150, 32, .5, .8); }, gong: () => { for (const [f, v] of [[98, .4], [147, .2], [233, .14], [311, .1], [523, .05]]) tone(f, f * .985, 2.6, v); hiss(700, 200, .4, .15); },
    horn: () => { tone(330, 322, .5, .1, 'sawtooth'); tone(415, 405, .5, .1, 'sawtooth'); }, engine: () => { tone(58, 150, 1.2, .24, 'sawtooth'); tone(62, 156, 1.2, .2, 'sawtooth'); },
    roar: () => { tone(120, 46, 1.4, .4, 'sawtooth'); hiss(500, 130, 1.5, .8, .8); }, boom: () => { tone(90, 26, .8, 1); hiss(400, 60, .6, .8, .5); }, warn: () => { taiko(ac.currentTime, .9); taiko(ac.currentTime + .13, .7); }, die: () => { tone(220, 55, 1.6, .22, 'triangle'); F.gong(); }
  };
  const api = {
    st, init, get on() { return on; }, mute(m) { on = !m; if (ac) out.master.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .03); },
    play(n, a) { if (ac && on) F[n](a); }, suspend(p) { if (ac) p ? ac.suspend() : ac.resume(); },
    tick(speed) {
      if (!ac || ac.state !== 'running') return;
      wind.gain.setTargetAtTime(.035 + speed * .0022, ac.currentTime, .3); wind.f.frequency.setTargetAtTime(330 + speed * 17, ac.currentTime, .3);
      if (next < ac.currentTime - .5) next = ac.currentTime + .05;
      while (next < ac.currentTime + .14) {
        const i = step % 16, t = next, m = st.mode;
        if (m === 'menu') { if (i === 0 && bar % 2 === 0) taiko(t, .35); if (i % 4 === 0 && Math.random() < .55) pluck(pick([0, 1, 3, 4, 5, 6]), t, .32); }
        else if (m === 'run') {
          if ([0, 6, 10].includes(i)) taiko(t, i ? .55 : .9); if (i % 4 === 2) shime(t, .16); if (st.tense > .2 && i % 2) shime(t, .1 + st.tense * .12); if (st.tense > .6 && i % 4 === 0) taiko(t, .6);
          const v = LINES[(bar >> 1) % 4][i]; if (v && bar % 8 !== 7) pluck(v, t, .36); if (i === 0) pluck(0, t, .4); if (bar % 4 === 3 && i > 11) taiko(t, .5);
        } else if (m === 'duel') { if (i === 0 || i === 3) taiko(t, .9); if (i % 2 === 0) shime(t, .1 + i * .008); if (i === 8) pluck(1, t, .45); }
        else if (m === 'sky') { pluck([0, 3, 5, 7, 8, 7, 5, 3][step % 8], t, .34); if (i === 0) taiko(t, .5); if (i % 4 === 0) pluck([2, 4, 5, 9][bar % 4], t, .26); }
        next += 60 / st.bpm / 4; if (++step % 16 === 0) bar++;
      }
    }
  };
  return api;
})();
