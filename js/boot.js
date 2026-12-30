// Loads three.js, the scanned materials and the Blender models, then starts the game scripts in order.
import * as THREE from '../vendor/three.module.js';
window.THREE = { ...THREE };
const bar = document.getElementById('load'), step = (() => { let n = 0; return total => { n++; bar.style.setProperty('--p', Math.min(1, n / total)); }; })();
const fail = e => { console.error(e); document.getElementById('err').hidden = false; };
const saved = (() => { try { return JSON.parse(localStorage.getItem('rsr-gfx')) || 'auto'; } catch { return 'auto'; } })();
const phone = matchMedia('(pointer:coarse)').matches;
const hi = saved === 'high' || saved === 'auto' && !phone && (navigator.deviceMemory || 8) >= 8;
async function texArray(kind, n, srgb, total) {
  const S = hi ? 1024 : 512, data = new Uint8Array(S * S * 4 * n), c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true });
  const imgs = Array.from({ length: n }, (_, i) => fetch(`assets/tex/${hi ? 'hi' : 'lo'}/${String(i).padStart(2, '0')}_${kind}.webp`).then(r => { if (!r.ok) throw Error('texture ' + i); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
  for (let i = 0; i < n; i++) { const m = await imgs[i]; g.drawImage(m, 0, 0, S, S); m.close(); data.set(g.getImageData(0, 0, S, S).data, i * S * S * 4); step(total); }
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = hi ? 8 : 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// models.bin: float positions and uvs, packed normals, colours, surface settings and bone weights
async function models() {
  const [h, b] = await Promise.all([fetch('assets/models.json').then(r => r.json()), fetch('assets/models.bin').then(r => r.arrayBuffer())]), out = {};
  for (const m of h) {
    const g = new THREE.BufferGeometry(), at = (T, k, n) => new T(b, m[k], m.nv * n);
    g.setAttribute('position', new THREE.BufferAttribute(at(Float32Array, 'pos', 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(at(Float32Array, 'uv', 2), 2));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(at(Int8Array, 'nor', 4), 4), 3, 0, true)); const cs = at(Uint8Array, 'col', 4), cf = new Float32Array(m.nv * 3); for (let i = 0; i < m.nv; i++) for (let k = 0; k < 3; k++) cf[i * 3 + k] = (cs[i * 4 + k] / 255) ** 2;
    g.setAttribute('color', new THREE.BufferAttribute(cf, 3)); m.roles = at(Uint8Array, 'role', 1);
    g.setAttribute('aM', new THREE.BufferAttribute(at(Float32Array, 'mat', 4), 4));
    if (m.ski !== undefined) { g.setAttribute('skinIndex', new THREE.BufferAttribute(at(Uint8Array, 'ski', 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(at(Uint8Array, 'skw', 4), 4, true)); }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, m.idx, m.ni), 1)); g.userData = m; out[m.name] = g;
  }
  return out;
}
const script = s => new Promise((ok, no) => { const e = document.createElement('script'); e.src = s; e.onload = ok; e.onerror = () => no(Error(s)); document.body.append(e); });
try {
  const N = (await fetch('assets/tex/layers.json').then(r => r.json())).length, total = N * 2 + 6;
  const [tC, tN, M] = await Promise.all([texArray('c', N, true, total), texArray('n', N, false, total), models()]);
  window.ASSETS = { tC, tN, M, gfx: saved, hi }; step(total);
  for (const s of ['engine', 'models', 'people', 'audio', 'game']) { await script(`js/${s}.js`); step(total); }
  bar.classList.add('done'); setTimeout(() => bar.remove(), 900);
} catch (e) { fail(e); }
