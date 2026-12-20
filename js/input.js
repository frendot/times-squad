// Controls (spec 9 + v1.6.0): keys on a computer; wide continuous left/right rocker + giant Jump + big ZAP on iPad/touch.
const held = { left: new Set(), right: new Set(), jump: new Set(), down: new Set(), p1: new Set(), p2: new Set(), p3: new Set(), zap: new Set(), spin: new Set() };
const seen = { left: false, right: false, jump: false, down: false, p1: false, p2: false, p3: false, zap: false, spin: false };
let onPause = null, touchSeen = false, root = null, zoomLocked = false;
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
  Digit1: 'p1', Digit2: 'p2', Digit3: 'p3', Numpad1: 'p1', Numpad2: 'p2', Numpad3: 'p3', KeyX: 'zap' };
const pad = new Map(); let padOn = () => false;
const PADKEYS = { Backspace: 11, Delete: 11, Enter: 12, NumpadEnter: 12 };
for (let d = 0; d <= 9; d++) { PADKEYS['Digit' + d] = d + 1; PADKEYS['Numpad' + d] = d + 1; }
export function setPadCheck(fn) { padOn = fn; }
const tapQ = []; let tapBusy = false;
function nextTap() { if (!tapQ.length) { tapBusy = false; return; } tapBusy = true; pad.set('tap', { c: tapQ.shift(), seen: false, up: false }); setTimeout(() => { pad.delete('tap'); setTimeout(nextTap, 50); }, 80); }
export function tapPad(code) { tapQ.push(code); if (!tapBusy) nextTap(); }
function kd(e) {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (onPause) { e.preventDefault(); onPause(); } return; }
  if (PADKEYS[e.code]) { if (padOn()) e.preventDefault(); if (!e.repeat) { pad.delete('k' + e.code); pad.set('k' + e.code, { c: PADKEYS[e.code], seen: false, up: false }); } }
  const k = KEYS[e.code]; if (!k) return; e.preventDefault(); held[k].add('k' + e.code); seen[k] = false;
}
function ku(e) { const k = KEYS[e.code]; if (k) { held[k].delete('k' + e.code); if (!seen[k]) held[k].add('latched'); } const p = pad.get('k' + e.code); if (p) { if (p.seen) pad.delete('k' + e.code); else p.up = true; } }
function blur() { for (const s of Object.values(held)) s.clear(); for (const k of Object.keys(seen)) seen[k] = false; pad.clear(); tapQ.length = 0; tapBusy = false; }
const padBits = () => { let c = 0, last = null; for (const v of pad.values()) last = v; if (last) { c = last.c; last.seen = true; } for (const [k, v] of pad) if (v.up && v.seen) pad.delete(k); return c << 7; };
export function bits() { const b = (held.left.size ? 1 : 0) | (held.right.size ? 2 : 0) | (held.jump.size ? 4 : 0) | (held.down.size ? 8 : 0) | (held.p1.size ? 16 : 0) | (held.p2.size ? 32 : 0) | (held.p3.size ? 64 : 0) | (held.zap.size ? (1 << 11) : 0) | (held.spin.size ? (1 << 12) : 0) | padBits();
  for (const k of Object.keys(seen)) { seen[k] = true; held[k].delete('latched'); } return b; }
export function tapPick(k) { const s = held['p' + (k + 1)]; if (!s) return; s.add('tap'); setTimeout(() => s.delete('tap'), 120); }
export const SWIPE_PX = 48;
function swipeDown() { held.down.add('swipe'); setTimeout(() => held.down.delete('swipe'), 120); }
export function clear() { blur(); }
function showTouch() { touchSeen = true; if (root) root.classList.add('touch'); }

// v1.6.0: disable iPad Safari pinch-zoom & double-tap zoom + keep visualViewport anchored at (0, 0)
let lastTouchEnd = 0;
function installSafariZoomLock() {
  if (zoomLocked) return;
  zoomLocked = true;
  const prevent = (e) => { e.preventDefault(); };
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(ev, prevent, { passive: false });
  }
  document.addEventListener('touchend', (e) => {
    const now = performance.now();
    if (now - lastTouchEnd <= 350 && e.target && e.target.closest && e.target.closest('.stage, .pad, .rocker-zone, .zapb, .tb')) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });
  if (self.visualViewport) {
    const snap = () => { if (self.scrollX || self.scrollY) self.scrollTo(0, 0); };
    self.visualViewport.addEventListener('resize', snap);
    self.visualViewport.addEventListener('scroll', snap);
  }
}

export function bind(node, { pause }) {
  root = node; onPause = pause;
  installSafariZoomLock();
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  if (touchSeen) node.classList.add('touch');
  node.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') showTouch(); });
  // Non-passive touchstart guard on gameplay controls & multi-touch to prevent iOS double-tap / pinch zoom
  node.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 || (e.target && e.target.closest && e.target.closest('.pad, .rocker-zone, .zapb, .tb, canvas.cv'))) {
      e.preventDefault();
    }
  }, { passive: false });

  // Swipe down on the game: Slide (ignored when starting on a button or rocker)
  const sw = new Map();
  node.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && !(e.target.closest && e.target.closest('button, [data-btn], [data-rocker], .cardlayer.show, .menu.show'))) sw.set(e.pointerId, { y: e.clientY, x: e.clientX, t: performance.now(), done: false }); }, true);
  node.addEventListener('pointermove', (e) => { const s0 = sw.get(e.pointerId); if (!s0 || s0.done) return; const dy = e.clientY - s0.y, dx = Math.abs(e.clientX - s0.x);
    if (dy >= SWIPE_PX && dy > dx && performance.now() - s0.t < 600) { s0.done = true; swipeDown(); } }, true);
  for (const ev of ['pointerup', 'pointercancel']) node.addEventListener(ev, (e) => sw.delete(e.pointerId), true);

  // v1.6.0: Continuous wide left/right rocker (tap or slide smoothly left<->right)
  for (const rz of node.querySelectorAll('[data-rocker]')) {
    const pill = rz.querySelector('.rocker') || rz;
    const thumb = rz.querySelector('.rk-thumb');
    const active = new Map(); // pointerId -> 'left' | 'right' | null
    const apply = () => {
      let dir = null;
      for (const v of active.values()) if (v) dir = v;
      for (const k of ['left', 'right']) {
        if (dir === k) { held[k].add('rk'); seen[k] = false; }
        else held[k].delete('rk');
      }
      pill.classList.toggle('go-l', dir === 'left');
      pill.classList.toggle('go-r', dir === 'right');
      if (thumb) thumb.style.setProperty('--rx', dir === 'left' ? '-54px' : dir === 'right' ? '54px' : '0px');
    };
    const steer = (e) => {
      const r = pill.getBoundingClientRect();
      const cx = r.left + r.width / 2, half = Math.max(20, r.width / 2);
      const nx = (e.clientX - cx) / half;
      const dir = nx <= -0.14 ? 'left' : nx >= 0.14 ? 'right' : null;
      active.set(e.pointerId, dir);
      apply();
    };
    rz.addEventListener('pointerdown', (e) => {
      e.preventDefault(); showTouch();
      try { rz.setPointerCapture(e.pointerId); } catch { /* fine */ }
      steer(e);
    });
    rz.addEventListener('pointermove', (e) => {
      if (!active.has(e.pointerId)) return;
      e.preventDefault();
      steer(e);
    });
    const end = (e) => { if (!active.has(e.pointerId)) return; active.delete(e.pointerId); apply(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) rz.addEventListener(ev, end);
    rz.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  for (const b of node.querySelectorAll('[data-btn]')) {
    const k = b.dataset.btn;
    const down = (e) => { e.preventDefault(); showTouch(); held[k].add('p' + e.pointerId); seen[k] = false; try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } b.classList.add('on'); };
    const up = (e) => { held[k].delete('p' + e.pointerId); if (!held[k].size) b.classList.remove('on'); };
    b.addEventListener('pointerdown', down);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
export function unbind() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); blur(); onPause = null; root = null; }
export const touchMode = () => touchSeen;
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchSeen = true; }, { passive: true, capture: true });
