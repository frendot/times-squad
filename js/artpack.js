// Hand-painted sprite pack (PNG/WebP files in art/, listed in art/manifest.json) + v1.0 4-hero WebP sprite strips in art/chars/.
// Every sprite is optional: if a file is not there, the game falls back cleanly (no errors).
const pack = { ready: false, list: [], img: {}, meta: {} };
const chars = { ready: false, man: null, portraits: {}, strips: {}, loading: {}, done: {}, listeners: new Set() };
// UI canvases (foxCanvas) subscribe here so they redraw once a hero's WebP strips have arrived.
export function onHeroArt(fn) { chars.listeners.add(fn); return () => chars.listeners.delete(fn); }
const notifyHeroArt = () => { for (const fn of chars.listeners) { try { fn(); } catch { /* a detached canvas must never stop loading */ } } };
// 'ready' = strips usable, 'pending' = still loading (draw nothing, never the puppet), 'failed' = missing/broken (puppet fallback allowed)
export function heroArtState(hero) {
  hero = hero || 'fox';
  if (chars.strips[hero + ':idle'] || chars.strips[hero + ':win']) return 'ready';
  if (!chars.man) return chars.ready ? 'failed' : 'pending';
  return chars.done[hero] ? 'failed' : 'pending';
}
const norm = (s) => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

const loadImg = (url) => new Promise((ok) => {
  const im = new Image(); im.decoding = 'async';
  im.onload = () => ok(im);
  im.onerror = () => ok(null);
  im.src = url;
});

export async function preloadHero(hero) {
  if (!hero || !chars.man) return;
  if (chars.loading[hero]) return chars.loading[hero];
  const anims = Object.keys(chars.man.anims || {});
  chars.loading[hero] = Promise.all(anims.map(async (anim) => {
    const key = hero + ':' + anim;
    if (chars.strips[key]) return;
    const url = new URL('../art/chars/char_' + hero + '_' + anim + '.webp', import.meta.url).href;
    const im = await loadImg(url);
    if (im) chars.strips[key] = im;
  })).then(() => { chars.done[hero] = true; notifyHeroArt(); });
  return chars.loading[hero];
}

export async function loadArt() {
  let man = null, cman = null;
  try { const r = await fetch(new URL('../art/manifest.json', import.meta.url)); if (r.ok) man = await r.json(); } catch { man = null; }
  try { const r = await fetch(new URL('../art/chars/manifest.json', import.meta.url)); if (r.ok) cman = await r.json(); } catch { cman = null; }
  const jobs = [];
  if (man && Array.isArray(man.sprites)) {
    for (const s of man.sprites) {
      jobs.push(loadImg(new URL('../art/' + s.file, import.meta.url).href).then((im) => {
        if (!im) return;
        pack.img[s.file] = im; pack.meta[s.file] = s;
        pack.list.push({ file: s.file, words: norm(s.key || s.file).split(' ') });
      }));
    }
  }
  if (cman && Array.isArray(cman.heroes)) {
    chars.man = cman;
    for (const h of cman.heroes) {
      const url = new URL('../art/chars/char_' + h + '_portrait.webp', import.meta.url).href;
      jobs.push(loadImg(url).then((im) => { if (im) chars.portraits[h] = im; }));
    }
  }
  await Promise.all(jobs);
  pack.ready = true;
  if (chars.man) {
    chars.ready = true;
    // Preload default hero immediately; lazy-load remaining 3 heroes in background for instant picker/parade switching
    await preloadHero('fox');
    for (const h of chars.man.heroes) if (h !== 'fox') preloadHero(h);
  } else { chars.ready = true; notifyHeroArt(); } // no hero manifest: the puppet fallback is allowed
  return pack;
}

const cache = new Map();
export function art(...alts) {
  const key = JSON.stringify(alts);
  if (cache.has(key)) return cache.get(key);
  let hit = null;
  for (const a of alts) {
    const words = Array.isArray(a) ? a : [a];
    const cands = pack.list.filter((x) => words.every((w) => x.words.includes(w)));
    if (cands.length) { cands.sort((p, q) => p.words.length - q.words.length); hit = cands[0]; break; }
  }
  const out = hit ? (() => { const m = pack.meta[hit.file], im = pack.img[hit.file]; return { img: im, ax: m.anchor ? m.anchor[0] : 0.5, ay: m.anchor ? m.anchor[1] : 1, w: im.naturalWidth, h: im.naturalHeight, file: hit.file }; })() : null;
  if (pack.ready) cache.set(key, out);
  return out;
}
export const heroPortraitUrl = (hero) => (chars.portraits[hero] ? chars.portraits[hero].src : null);
export const heroStrip = (hero, anim) => {
  if (!chars.man) return null;
  const im = chars.strips[hero + ':' + anim] || chars.strips[hero + ':idle'];
  if (!im) return null;
  const a = (chars.man.anims && chars.man.anims[anim]) || { frames: 1, fps: 10 };
  return { img: im, fw: chars.man.frameW || 256, fh: chars.man.frameH || 256, frames: a.frames || 1, fps: a.fps || 10, ax: (chars.man.anchor && chars.man.anchor[0]) || 0.5, ay: (chars.man.anchor && chars.man.anchor[1]) || 0.94 };
};
export const charManifest = () => chars.man;
export const artReady = () => pack.ready;
export const artCount = () => pack.list.length;
export const artFile = (f) => (pack.img[f] ? new URL('../art/' + f, import.meta.url).href : null);
