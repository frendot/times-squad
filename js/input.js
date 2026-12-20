// Controls (spec 9): keys on a computer; big Left / Right / Jump buttons on a phone (they appear after the first touch).
const held = { left: new Set(), right: new Set(), jump: new Set(), down: new Set(), p1: new Set(), p2: new Set(), p3: new Set(), zap: new Set(), spin: new Set() };
const seen = { left: false, right: false, jump: false, down: false, p1: false, p2: false, p3: false, zap: false, spin: false };
let onPause = null, touchSeen = false, root = null;
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'down', KeyS: 'down',
  Digit1: 'p1', Digit2: 'p2', Digit3: 'p3', Numpad1: 'p1', Numpad2: 'p2', Numpad3: 'p3', KeyX: 'zap' }; // v0.9 S4: X = ZAP // v0.6: keys 1-3 = the Fix-it card buttons // v0.5 B2: Down = Slide
// v0.7c (C2): number pad keys (digits, Backspace, Enter) send a pad code in bits 7-10 (digit + 1, 11 delete, 12 OK); the last key pressed wins
const pad = new Map(); let padOn = () => false;
const PADKEYS = { Backspace: 11, Delete: 11, Enter: 12, NumpadEnter: 12 };
for (let d = 0; d <= 9; d++) { PADKEYS['Digit' + d] = d + 1; PADKEYS['Numpad' + d] = d + 1; }
export function setPadCheck(fn) { padOn = fn; }
// a tap = the code held for 80 ms, then 50 ms of nothing (so a quick second tap of the same key is a new press); taps queue up
const tapQ = []; let tapBusy = false;
function nextTap() { if (!tapQ.length) { tapBusy = false; return; } tapBusy = true; pad.set('tap', { c: tapQ.shift(), seen: false, up: false }); setTimeout(() => { pad.delete('tap'); setTimeout(nextTap, 50); }, 80); }
export function tapPad(code) { tapQ.push(code); if (!tapBusy) nextTap(); }
function kd(e) {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (onPause) { e.preventDefault(); onPause(); } return; }
  if (PADKEYS[e.code]) { if (padOn()) e.preventDefault(); if (!e.repeat) { pad.delete('k' + e.code); pad.set('k' + e.code, { c: PADKEYS[e.code], seen: false, up: false }); } }
  const k = KEYS[e.code]; if (!k) return; e.preventDefault(); held[k].add('k' + e.code); seen[k] = false;
}
// a very quick key tap (down and up before the next game step) still counts: the key is let go only after one step has seen it
function ku(e) { const k = KEYS[e.code]; if (k) { held[k].delete('k' + e.code); if (!seen[k]) held[k].add('latched'); } const p = pad.get('k' + e.code); if (p) { if (p.seen) pad.delete('k' + e.code); else p.up = true; } }
function blur() { for (const s of Object.values(held)) s.clear(); for (const k of Object.keys(seen)) seen[k] = false; pad.clear(); tapQ.length = 0; tapBusy = false; }
const padBits = () => { let c = 0, last = null; for (const v of pad.values()) last = v; if (last) { c = last.c; last.seen = true; } for (const [k, v] of pad) if (v.up && v.seen) pad.delete(k); return c << 7; };
export function bits() { const b = (held.left.size ? 1 : 0) | (held.right.size ? 2 : 0) | (held.jump.size ? 4 : 0) | (held.down.size ? 8 : 0) | (held.p1.size ? 16 : 0) | (held.p2.size ? 32 : 0) | (held.p3.size ? 64 : 0) | (held.zap.size ? (1 << 11) : 0) | (held.spin.size ? (1 << 12) : 0) | padBits();
  for (const k of Object.keys(seen)) { seen[k] = true; held[k].delete('latched'); } return b; }
// v0.6: a tap on Fix-it card button k (0-2) = a short press of pick k (like key 1-3)
export function tapPick(k) { const s = held['p' + (k + 1)]; if (!s) return; s.add('tap'); setTimeout(() => s.delete('tap'), 120); }
// v0.5 B2: a swipe down on a phone = Down for a short moment (the Slide)
export const SWIPE_PX = 48;
function swipeDown() { held.down.add('swipe'); setTimeout(() => held.down.delete('swipe'), 120); }
export function clear() { blur(); }
function showTouch() { touchSeen = true; if (root) root.classList.add('touch'); }
export function bind(node, { pause }) {
  root = node; onPause = pause;
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  if (touchSeen) node.classList.add('touch');
  node.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') showTouch(); });
  // swipe down on the game: Slide. v0.6b (D): a swipe that starts on a button (jump, arrows, pause, restart, card) is ignored; 48 px or more
  const sw = new Map();
  node.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' && !(e.target.closest && e.target.closest('button, [data-btn], .cardlayer.show, .menu.show'))) sw.set(e.pointerId, { y: e.clientY, x: e.clientX, t: performance.now(), done: false }); }, true);
  node.addEventListener('pointermove', (e) => { const s0 = sw.get(e.pointerId); if (!s0 || s0.done) return; const dy = e.clientY - s0.y, dx = Math.abs(e.clientX - s0.x);
    if (dy >= SWIPE_PX && dy > dx && performance.now() - s0.t < 600) { s0.done = true; swipeDown(); } }, true);
  for (const ev of ['pointerup', 'pointercancel']) node.addEventListener(ev, (e) => sw.delete(e.pointerId), true);
  for (const b of node.querySelectorAll('[data-btn]')) {
    const k = b.dataset.btn;
    const down = (e) => { e.preventDefault(); showTouch(); held[k].add('p' + e.pointerId); try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } b.classList.add('on'); };
    const up = (e) => { held[k].delete('p' + e.pointerId); if (!held[k].size) b.classList.remove('on'); };
    b.addEventListener('pointerdown', down);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}
export function unbind() { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); blur(); onPause = null; root = null; }
export const touchMode = () => touchSeen;
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchSeen = true; }, { passive: true, capture: true });
