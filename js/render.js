// Drawing the side-scroller (spec 10): 960 x 540 logical view, letterboxed; 1 T = 48 px. Numbers are always drawn as text.
import { CONFIG as C } from './config.js';
import { art } from './artpack.js';
import { drawFox, runPose, poseOf, blend, rigReady, rigKeys } from './puppet.js';
import { onewaysAt, bossPlats, gustNow, bounceOn, raftLive, ringLive, cartLive, liftLive, cannonLive, cannonArc, skiLive, skiArc, carLive, carArc, physK } from './sim.js';
import { WORLDS, BOSSES } from './levels.js';
import { fx, t } from './ui.js';
import { trickFor, BOSS_SCALE, BOSS_LIFT } from './tricks.js';

export const VW = 960, VH = 540, T = 48;
const GY = VH - 96; // screen y of the ground top when the camera is low
let P = WORLDS.x2; // the current world's ground and platform colours
const R = { bossHit: 0, paradeT: 0, cam: { x: 0, y: 0 }, phase: 0, idleT: 0, parts: [], blinkT: 3, t: 0, poseK: 0, last: null, fx: [] };
// v0.5a: Calm mode view flags, the right-answer shake and platform flash, and the focus moment (dim + pulse) at each sign
const V = { shake: true, fewFx: false, looks: [], outfit: null }; // v0.8 W1: outfit = the world outfit Fox wears (null: none) // v0.6b: looks = the Squad fuel looks the player wears
export function setView(o) { Object.assign(V, o); }
export const viewOf = () => ({ ...V });
export const foxBox = () => (R.foxBox ? { ...R.foxBox } : null); // v0.8 W6: Fox's box on screen in game px (960 x 540) // v0.8 W1: read-only copy (tests)
export function resetView(w) { R.shakeT = 0; R.flashT = 0; R.pulseT = 0; R.dim = 0; R.paradeOn = false; R.paradeDone = false; R.paradeT = 0; R.bossHit = 0; R.cam.x = Math.max(0, w.fox.x - 7); R.cam.y = 0; R.parts = []; R.fx = []; R.phase = 0; }
const sx = (x) => (x - R.cam.x) * T, sy = (y) => GY - (y - R.cam.y) * T;
const reduced = () => !!(self.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function outlineFill(g, fill, out = '#3a2116', lw = 4) { g.fillStyle = fill; g.fill(); g.strokeStyle = out; g.lineWidth = lw; g.stroke(); }
function img(g, a, x, y, h, { flip = false, alpha = 1, rot = 0, sxs = 1, sys = 1 } = {}) {
  if (!a) return false;
  const w = (a.w / a.h) * h;
  g.save(); g.globalAlpha *= alpha; g.translate(x, y); if (rot) g.rotate(rot); g.scale((flip ? -1 : 1) * sxs, sys);
  g.drawImage(a.img, -w * a.ax, -h * a.ay, w, h); g.restore(); return true;
}

// ---- background ----
function background(g, w) {
  const far = art(['bg', P.bg, 'far']);
  if (far) {
    const h = VH, wd = (far.w / far.h) * h, off = (R.cam.x * T * 0.08) % wd;
    for (let x = -off; x < VW; x += wd) g.drawImage(far.img, x, -R.cam.y * T * 0.05, wd, h);
  } else { const gr = g.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, '#8fd3ff'); gr.addColorStop(1, '#dff5ff'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH); }
  const mid = art(['bg', P.bg, 'mid']);
  if (mid) {
    const h = P.bg === 'spring' ? 150 : Math.max(60, Math.min(150, mid.h * 0.6)), wd = (mid.w / mid.h) * h, off = (R.cam.x * T * 0.35) % wd, y = sy(0) - h + 24 + R.cam.y * T * 0.6;
    g.save(); g.globalAlpha = 0.8; for (let x = -off; x < VW; x += wd) g.drawImage(mid.img, x, y, wd, h); g.restore();
  }
}
function leafBed(g, x0, x1) {
  const a = sx(x0), b = sx(x1), y = sy(-1.15);
  if (b < -20 || a > VW + 20) return;
  g.fillStyle = P.dot; g.fillRect(a, y + 10, b - a, VH - y);
  for (let x = a + 6, i = 0; x < b - 4; x += 13, i++) { g.beginPath(); g.ellipse(x, y + 8 + (i % 3) * 4, 10, 6, (i % 5) * 0.6, 0, Math.PI * 2); g.fillStyle = P.bed[i % 4]; g.fill(); }
}
function earth(g, x0, x1, top, bot) {
  const a = sx(x0), b = sx(x1), y = sy(top), yb = bot <= -10 ? VH + 10 : sy(bot);
  if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, yb - y, 10); outlineFill(g, P.dirt);
  g.fillStyle = P.dot; for (let x = a + 14; x < b - 10; x += 34) for (let yy = y + 30; yy < Math.min(yb - 8, VH); yy += 30) { g.beginPath(); g.arc(x + ((yy / 30) % 2) * 12, yy, 4, 0, 7); g.fill(); }
  rr(g, a - 3, y - 4, b - a + 6, 16, 8); outlineFill(g, P.grass);
  g.fillStyle = P.grass2; g.fillRect(a + 4, y - 1, b - a - 8, 4);
}
// v0.8 W4b Cloud Land clouds (Mario-style): puffy white tops on the ground, floating cloud platforms, and springy bounce clouds (a spring under them,
// up arrows on them, a squash when Fox bounces). Drawn when lvl.clouds is in play (w.clouds); a bounce cloud looks like a plain cloud when it does not bounce.
function puffs(g, pts, fill, out, lw = 7) { // pts: [x, y, r] in screen px; outline first, then fill, so only the outer edge shows
  g.beginPath(); for (const [x, y, r] of pts) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.strokeStyle = out; g.lineWidth = lw; g.stroke(); g.fillStyle = fill; g.fill(); }
function cloudGround(g, x0, x1, top) {
  const a = sx(x0), b = sx(x1), y = sy(top); if (b < -40 || a > VW + 40) return; const pts = [];
  for (let x = a + 10, i = 0; x < b - 6; x += 22, i++) pts.push([x, y + 4 - (i % 3) * 2, 13 + ((i * 7) % 3) * 2]);
  if (pts.length) { pts.push([b - 10, y + 4, 12]); puffs(g, pts, '#ffffff', '#7d8fb8'); g.fillStyle = '#ffffff'; g.fillRect(a + 4, y + 2, b - a - 8, 12); g.fillStyle = '#dde7fb'; g.fillRect(a + 4, y + 13, b - a - 8, 4); }
}
function cloudPlat(g, x0, x1, y, bounce = false, squash = 0) {
  const a = sx(x0), b = sx(x1), yy = sy(y); if (b < -60 || a > VW + 60) return;
  if (bounce) { const gy = sy(0), top = yy + 14; g.strokeStyle = '#3a2116'; g.lineWidth = 4; g.beginPath(); const n = 5, m = (a + b) / 2; for (let i = 0; i <= n; i++) { const yk = top + (gy - top) * i / n; g.lineTo(m + (i % 2 ? 12 : -12), yk); } g.stroke(); g.strokeStyle = '#ff8fc8'; g.lineWidth = 2; g.stroke(); }
  g.save(); g.translate(0, yy + 16); g.scale(1, 1 - 0.38 * squash); g.translate(0, -(yy + 16));
  const pts = [], w2 = b - a; for (let i = 0; i < Math.max(3, Math.round(w2 / 20)); i++) { const t = (i + 0.5) / Math.max(3, Math.round(w2 / 20)); pts.push([a + w2 * t, yy + 4 - Math.sin(t * Math.PI) * 6, 12 + Math.sin(t * Math.PI) * 5]); }
  pts.push([a + 6, yy + 10, 9], [b - 6, yy + 10, 9]); puffs(g, pts, bounce ? '#ffd6ec' : '#ffffff', bounce ? '#b24f86' : '#7d8fb8', 6);
  g.fillStyle = bounce ? '#ffd6ec' : '#ffffff'; g.fillRect(a + 6, yy + 4, w2 - 12, 12);
  if (bounce) { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; for (const dx of [-14, 14]) { const X = (a + b) / 2 + dx; g.beginPath(); g.moveTo(X - 7, yy + 6); g.lineTo(X, yy - 2); g.lineTo(X + 7, yy + 6); g.stroke(); } } // up arrows: not colour only
  g.restore();
}
// v0.8 W4 Cloud Land wind: white streaks blowing right across each wind zone: a few faint ones in the 1 s warning, many in a gust (static arrows with reduced motion)
function windStreaks(g, w) {
  const gn = gustNow(w); if (!gn.warn && gn.push <= 0) return;
  const still = reduced(), a = gn.warn ? 0.35 : 0.25 + 0.6 * gn.push, n = gn.warn ? 6 : 16;
  for (const z of w.lvl.zones) { if (z.kind !== 'wind') continue; const za = sx(z.x0), zb = sx(z.x1); if (zb < 0 || za > VW) continue;
    g.save(); g.beginPath(); g.rect(Math.max(0, za), 0, Math.min(VW, zb) - Math.max(0, za), VH); g.clip(); g.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const span = zb - za + 300, base = (i * 137.5) % span, x = za - 150 + (still ? base : (base + R.t * 520 * (1 + (i % 3) * 0.25)) % span), y = 60 + ((i * 89) % 380), L2 = 40 + (i % 4) * 22;
      for (const pass of [0, 1]) { g.strokeStyle = pass ? `rgba(255,255,255,${a.toFixed(2)})` : `rgba(70,110,170,${(a * 0.55).toFixed(2)})`; g.lineWidth = 3 + (i % 2) * 2 + (pass ? 0 : 3); // a soft blue edge so the white shows on pale clouds
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L2 * 0.5, y - 6, x + L2, y); g.stroke();
        if (still || i % 4 === 0) { g.beginPath(); g.moveTo(x + L2 - 8, y - 6); g.lineTo(x + L2, y); g.lineTo(x + L2 - 8, y + 6); g.stroke(); } } }
    g.restore(); }
}
// v0.8 W3 Snow Land ice: a pale blue glassy strip on the ground top with white slanted stripes and twinkling sparkles (shape cues, not only colour)
function iceStrip(g, z) {
  const a = sx(z.x0), b = sx(z.x1), y = sy(z.y || 0); if (b < -40 || a > VW + 40) return;
  g.save(); rr(g, a, y - 6, b - a, 18, 8); g.fillStyle = 'rgba(206,238,255,0.95)'; g.fill(); g.strokeStyle = '#6aa8d8'; g.lineWidth = 3; g.stroke(); g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 4; for (let x = a - 20 + ((z.x0 * 7) % 26); x < b + 20; x += 26) { g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + 12, y - 6); g.stroke(); }
  g.restore();
  const still = reduced(); g.fillStyle = '#ffffff';
  for (let x = Math.ceil(z.x0 * 1.3) / 1.3; x < z.x1; x += 1 / 1.3) { const ph = (x * 2.7) % 1, k = still ? 0.7 : 0.4 + 0.6 * Math.abs(Math.sin(R.t * 2.4 + ph * 6.28)); if (ph > 0.55) continue;
    const X = sx(x) + ph * 20, Y = y - 12 - ph * 10, r = 4 + 4 * k; g.globalAlpha = 0.7 + 0.3 * k; g.beginPath(); for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, rr2 = i % 2 ? r * 0.3 : r; g.lineTo(X + Math.cos(an) * rr2, Y + Math.sin(an) * rr2); } g.closePath(); g.strokeStyle = '#4f93cf'; g.lineWidth = 1.5; g.stroke(); g.fill(); }
  g.globalAlpha = 1;
}
function log(g, x0, x1, top, bot) {
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  rr(g, a, y, b - a, yb - y, (yb - y) / 2); outlineFill(g, '#8b5a2b');
  g.beginPath(); g.ellipse(b - (yb - y) * 0.3, (y + yb) / 2, (yb - y) * 0.28, (yb - y) * 0.42, 0, 0, 7); outlineFill(g, '#e0b77a', '#3a2116', 3);
  g.strokeStyle = '#5e3a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(a + 10, y + 12); g.lineTo(b - 30, y + 12); g.stroke();
  g.fillStyle = '#7cc251'; g.beginPath(); g.ellipse(a + (b - a) * 0.35, y + 2, 14, 6, 0, 0, 7); g.fill();
}
// v0.5b2 low branch (slide under it): a leafy branch hanging on 2 vines from above, so it reads as "duck under me"
function lowBranch(g, x0, x1, top, bot) {
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  g.strokeStyle = '#3f7a2a'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 6, y / 2, x, y + 4); g.stroke(); }
  log(g, x0, x1, top, bot);
  g.fillStyle = '#5cbf4a'; g.strokeStyle = '#24531d'; g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { const lx = a + (b - a) * (0.15 + i * 0.24); g.beginPath(); g.ellipse(lx, yb + 6, 7, 11, i % 2 ? 0.4 : -0.4, 0, 7); g.fill(); g.stroke(); }
}
function plank(g, x0, x1, y) { const a = sx(x0), b = sx(x1), yy = sy(y); rr(g, a, yy - 2, b - a, 16, 6); outlineFill(g, P.plank); g.strokeStyle = P.plank2; g.lineWidth = 2; for (let x = a + 24; x < b - 8; x += 24) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 12); g.stroke(); } }
function leaf(g, x0, x1, y) { const a = sx(x0), b = sx(x1), yy = sy(y); g.beginPath(); g.moveTo(a - 6, yy + 4); g.quadraticCurveTo((a + b) / 2, yy - 14, b + 8, yy + 2); g.quadraticCurveTo((a + b) / 2, yy + 22, a - 6, yy + 4); outlineFill(g, P.leaf, '#24531d'); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a, yy + 5); g.lineTo(b, yy + 3); g.stroke(); }
function mushroom(g, x) { const X = sx(x), Y = sy(0); rr(g, X - 9, Y - 20, 18, 22, 6); outlineFill(g, '#fff1dc'); g.beginPath(); g.ellipse(X, Y - 22, 30, 16, 0, Math.PI, 0); g.closePath(); outlineFill(g, '#e8433b'); g.fillStyle = '#fff'; for (const [dx, dy] of [[-14, -28], [2, -33], [16, -26]]) { g.beginPath(); g.arc(X + dx, Y + dy, 4, 0, 7); g.fill(); } }
function acorn(g, x, y, s = 1) { const X = sx(x), Y = sy(y); g.save(); g.translate(X, Y); g.scale(s, s); g.beginPath(); g.ellipse(0, 4, 8, 10, 0, 0, 7); outlineFill(g, '#c9852f', '#3a2116', 3); g.beginPath(); g.ellipse(0, -4, 10, 6, 0, Math.PI, 0); g.closePath(); outlineFill(g, '#7a4d24', '#3a2116', 3); g.fillStyle = '#3a2116'; g.fillRect(-1.5, -14, 3, 6); g.restore(); }
function flower(g, x, y) { const X = sx(x), Y = sy(y); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + R.t; g.beginPath(); g.arc(X + Math.cos(a) * 9, Y + Math.sin(a) * 9, 7, 0, 7); outlineFill(g, '#ff8fc8', '#7a2a55', 2); } g.beginPath(); g.arc(X, Y, 6, 0, 7); outlineFill(g, '#ffd23f', '#7a5a10', 2); }
export function powerIcon(g, kind, X, Y, s = 1) {
  g.save(); g.translate(X, Y); g.scale(s, s);
  if (kind === 'boots') { rr(g, -12, -4, 22, 14, 5); outlineFill(g, '#4f7cff', '#1d2a66', 3); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(-8, 12 + i * 3); g.lineTo(6, 13.5 + i * 3); } g.stroke(); rr(g, -12, -16, 12, 14, 4); outlineFill(g, '#4f7cff', '#1d2a66', 3); }
  else { g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fillStyle = 'rgba(150,220,255,0.55)'; g.fill(); g.strokeStyle = '#2b7bd6'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, -5, 4, 0, 7); g.fill(); }
  g.restore();
}
function bubble(g, p) { const X = sx(p.x), Y = sy(p.y) + Math.sin(R.t * 3) * 3; g.beginPath(); g.arc(X, Y, 22, 0, 7); g.fillStyle = 'rgba(190,235,255,0.5)'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke(); powerIcon(g, p.power, X, Y, 0.9); }
function flag(g, x, finish) {
  const X = sx(x), Y = sy(0); g.fillStyle = '#5a3a1e'; g.fillRect(X - 3, Y - 150, 6, 150);
  const wave = Math.sin(R.t * 4) * 4;
  g.beginPath(); g.moveTo(X + 3, Y - 148); g.quadraticCurveTo(X + 40, Y - 156 + wave, X + 70, Y - 140); g.lineTo(X + 70, Y - 100); g.quadraticCurveTo(X + 40, Y - 116 + wave, X + 3, Y - 106); g.closePath();
  if (finish) { g.save(); g.clip(); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#333'; g.fillRect(X + 3 + i * 12, Y - 160 + j * 14, 12, 14); } g.restore(); g.strokeStyle = '#333'; g.lineWidth = 3; g.stroke(); }
  else outlineFill(g, '#ffd23f');
}
// The sign before a bay: the sum as text; a new fact also shows its dot array.
function sign(g, b) {
  const X = sx(b.sign), Y = sy(0);
  if (X < -200 || X > VW + 200) return;
  g.fillStyle = '#6b4423'; g.fillRect(X - 5, Y - 110, 10, 110);
  const wd = 170, ht = b.q && b.q.dots ? 120 : 70;
  rr(g, X - wd / 2, Y - 110 - ht, wd, ht, 12); outlineFill(g, '#f3d9a4', '#5a3a1e', 5);
  g.fillStyle = '#3a2116'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  const txt = b.q ? fx(b.q.a, b.q.b) : '?';
  g.fillText(txt, X, Y - 110 - ht + 36);
  if (b.q && b.q.dots) dotsAt(g, b.q.a, b.q.b, X, Y - 110 - ht + 88, 140, 48);
}
// v0.6 (A2): the small 'Again!' tag over a bay that asks a missed fact again
function againTag(g, x, y) {
  const X = sx(x), Y = sy(y), txt = t('again_tag');
  g.font = 'bold 24px system-ui, sans-serif'; const w = g.measureText(txt).width + 28;
  rr(g, X - w / 2, Y - 20, w, 40, 20); outlineFill(g, '#ffe066', '#5a3a1e', 4);
  g.fillStyle = '#3a2116'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, X, Y + 1);
}
function dotsAt(g, rows, cols, cx, cy, maxW, maxH) {
  const d = Math.min(maxW / cols, maxH / rows, 14), r = d * 0.36;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { g.beginPath(); g.arc(cx + (j - (cols - 1) / 2) * d, cy + (i - (rows - 1) / 2) * d, r, 0, 7); g.fillStyle = '#e8572a'; g.fill(); }
}
// v0.7d (D1/D2): a trick prop: a small board on 2 posts with the bay's numbers. Dot groups (one colour per part of the trick)
// light up one by one, then the steps of the trick; the last step is always '?'. r = how far Fox has come (0-1).
const PART_COL = ['#e8572a', '#3d8bd9', '#b9b2a6'];
function trickProp(g, w, p) {
  const X = sx(p.x), base = sy(p.y || 0);
  if (X < -160 || X > VW + 160 || !p.q) return;
  const tr = trickFor(V.levelId ?? ((w.lvl && w.lvl.id) || ''), p.q, fx); if (!tr) return;
  const sc = p.boss ? BOSS_SCALE : 1, lift = p.boss ? BOSS_LIFT : 0; // the boss board is smaller (it stands on the high ledge, on longer posts over the acorns)
  g.save(); g.translate(X, base); g.scale(sc, sc); g.translate(-X, -base);
  const W = 220, H = 150, top = base - 40 - lift - H;
  g.fillStyle = '#6b4423'; g.fillRect(X - W / 2 + 18, top + H - 4, 8, 44 + lift); g.fillRect(X + W / 2 - 26, top + H - 4, 8, 44 + lift);
  rr(g, X - W / 2, top, W, H, 14); outlineFill(g, '#fff6df', '#5a3a1e', 4);
  const r = p.r || 0, groups = tr.rows, nG = groups.length, steps = tr.steps, nS = steps.length;
  // dots: the groups side by side, each shown once r passes its share of the first 60 %
  const areaW = W - 24, areaH = 70, gap = 14, totC = groups.reduce((a, q) => a + q[1], 0) || 1;
  let gx = X - W / 2 + 12;
  groups.forEach(([rows, cols, part], j) => {
    const gw = (areaW - gap * (nG - 1)) * cols / totC, on = r >= (j + 0.5) / Math.max(1, nG) * 0.6;
    g.save(); g.globalAlpha *= on ? 1 : 0.18;
    const d = Math.min(gw / cols, areaH / rows, 12), rad = d * 0.38, cx = gx + gw / 2, cy = top + 12 + areaH / 2;
    for (let i = 0; i < rows; i++) for (let jj = 0; jj < cols; jj++) { g.beginPath(); g.arc(cx + (jj - (cols - 1) / 2) * d, cy + (i - (rows - 1) / 2) * d, rad, 0, 7); g.fillStyle = PART_COL[part] || PART_COL[0]; g.fill(); }
    g.restore();
    if (j < nG - 1) { g.fillStyle = '#3a2116'; g.font = 'bold 18px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tr.kind === 'nine' ? '−' : '+', gx + gw + gap / 2, cy); }
    gx += gw + gap;
  });
  if (tr.kind === 'turn') { // the flip tile: a x b turns into b x a
    const flip = Math.min(1, Math.max(0, (r - 0.2) / 0.4)), sc = Math.abs(Math.cos(flip * Math.PI)), txt = flip < 0.5 ? steps[0] : fx(p.q.b, p.q.a);
    g.save(); g.translate(X, top + 47); g.scale(1, Math.max(0.08, sc)); rr(g, -70, -28, 140, 56, 10); outlineFill(g, '#ffe066', '#5a3a1e', 4);
    g.fillStyle = '#3a2116'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 2); g.restore();
  }
  // the steps, one by one (in the last 40 % ... the '?' comes last)
  const shown = steps.filter((_, i) => r >= 0.6 + (i / nS) * 0.4 || (r >= 1 && i === nS - 1)).slice(tr.kind === 'turn' ? 1 : 0);
  if (shown.length) {
    const txt = shown.join('  '); let fs = 26; g.font = `bold ${fs}px system-ui, sans-serif`;
    while (g.measureText(txt).width > W - 20 && fs > 14) { fs -= 2; g.font = `bold ${fs}px system-ui, sans-serif`; }
    g.fillStyle = '#3a2116'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, X, top + H - 30);
  }
  g.restore();
}
// v0.7c (C2): the pad stone of a typed bay: one wide stone with a small keypad mark; after the right answer a bridge of number planks.
function padStone(g, b) {
  const x0 = b.plats[0] - C.PLAT_W / 2, x1 = b.plats[b.plats.length - 1] + C.PLAT_W / 2, a = sx(x0), e = sx(x1), yy = sy(C.PLAT_Y);
  g.save();
  if (b.bridge) {
    const n = 7, wd = (e - a) / n;
    for (let i = 0; i < n; i++) { rr(g, a + i * wd + 2, yy - 4, wd - 4, 24, 6); outlineFill(g, i % 2 ? '#d9a55b' : '#e8b96e', '#4a3a2a', 3); }
    g.fillStyle = '#4a3a2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 18px system-ui, sans-serif';
    const c = b.q.c; for (let i = 0; i < n; i++) if (i % 2 === 1) g.fillText(String(c), a + (i + 0.5) * wd, yy + 8);
  } else {
    rr(g, a, yy - 4, e - a, 28, 12); outlineFill(g, '#c9d6e8', '#4a3a2a', 4);
    const mx = (a + e) / 2; rr(g, mx - 34, yy - 66, 68, 54, 12); outlineFill(g, '#ffffff', '#4a3a2a', 4);
    g.fillStyle = '#4a3a2a'; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { rr(g, mx - 25 + c * 17, yy - 59 + r * 14, 13, 10, 3); g.fill(); }
  }
  g.restore();
}
// Answer platform: a flat stone with the number as text.
function numPlat(g, x0, y, value, { glow = false, ok = false, fade = 1, pulse = 0, flash = 0 } = {}) {
  const a = sx(x0), b = sx(x0 + C.PLAT_W), yy = sy(y);
  g.save(); g.globalAlpha *= fade;
  if (pulse > 0) { const k = 1 + 0.12 * Math.sin(Math.PI * Math.min(1, pulse)); const mx = (a + b) / 2; g.translate(mx, yy); g.scale(k, k); g.translate(-mx, -yy); }
  if (flash > 0) { g.shadowColor = '#ffffff'; g.shadowBlur = 40 * flash; }
  if (glow) { g.shadowColor = '#fff36b'; g.shadowBlur = 24; }
  rr(g, a, yy - 4, b - a, 26, 10); outlineFill(g, flash > 0.3 ? '#ffffff' : ok ? '#9be07a' : '#e9e3d4', '#4a3a2a', 4);
  g.shadowBlur = 0;
  // the number floats above the plate so Fox never covers it
  rr(g, (a + b) / 2 - 38, yy - 64, 76, 50, 14); outlineFill(g, glow ? '#fff7b0' : '#ffffff', '#4a3a2a', 4);
  g.fillStyle = '#2a1d12'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  if (value !== null && value !== undefined) g.fillText(String(value), (a + b) / 2, yy - 38);
  g.restore();
}
function curtain(g, b) {
  const X = sx(b.curtain), top = sy(9), bot = sy(0), k = b.open;
  if (X < -60 || X > VW + 60) return;
  const len = (bot - top) * (1 - k);
  for (let i = 0; i < 4; i++) {
    const x = X + 4 + i * 6, sway = Math.sin(R.t * 2 + i) * 3 * k;
    g.strokeStyle = '#2f7a28'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, top); g.quadraticCurveTo(x + sway + 4, top + len / 2, x + sway, top + len); g.stroke();
    g.fillStyle = '#5cbf4a'; for (let y = top + 10; y < top + len - 4; y += 26) { g.beginPath(); g.ellipse(x + (i % 2 ? 6 : -6), y, 8, 5, i % 2 ? 0.6 : -0.6, 0, 7); g.fill(); }
  }
  g.fillStyle = '#6b4423'; g.fillRect(X - 6, top - 10, 36, 12);
}
// v0.5b2: 2 painted bad guys per world (art/bad_<name>_<pose>.webp): a 2-pose walk/fly cycle, a dizzy bopped pose, then a cartoon
// exit in the bad guy's own style (fly off up, roll away, bounce away, spin away). Nobody is hurt: it is a poof, not a defeat.
function badGuy(g, m, X, Y, bopped) {
  const name = m.bad, mv = m.move || 'walk';
  const pose = bopped ? (m.t < 0.45 ? 'bopped' : 'away') : (Math.floor(R.t * (mv === 'roll' ? 6 : 4) + m.id) % 2 ? 'move2' : 'move1');
  const a = art(['bad', name, pose]) || art(['bad', name, 'move1']); if (!a) return false;
  const base = mv === 'fly' ? 1.05 : mv === 'roll' ? 1.05 : 1.2;
  let h = base * T, rot = 0, sxs = 1, sys = 1, alpha = 1, dx = 0, dy = 0;
  if (!bopped) {
    if (mv === 'roll') rot = Math.sin(R.t * 10 + m.id) * 0.08; // a rolling wobble (the faces stay upright)
    else if (mv === 'hop' || mv === 'float') { const air = m.y > 0.05; sys = air ? 1.08 : 0.94 + Math.sin(R.t * 6 + m.id) * 0.03; sxs = air ? 0.93 : 1.05; }
    else if (mv === 'fly') dy = 0;
    else sys = 1 + Math.abs(Math.sin(R.t * 8 + m.id)) * 0.04;
  } else {
    const k = m.t; alpha = Math.max(0, 1 - Math.max(0, k - 0.45) / 1.05);
    if (k < 0.45) { sys = 0.8 + 0.2 * Math.min(1, k / 0.2); sxs = 1.15; } // squash: the cartoon bop
    else { const e = k - 0.45;
      if (mv === 'fly') { dy = e * e * 6 * T; rot = Math.sin(e * 12) * 0.2; }
      else if (mv === 'roll') { dx = e * 5 * T * m.dir; rot = e * 9 * m.dir; }
      else if (mv === 'hop' || mv === 'float') { dy = Math.abs(Math.sin(e * 7)) * T * 1.2; }
      else rot = e * 10 * m.dir; }
  }
  // flyers face their way; the cut sprites mostly face left, so flip when moving right
  img(g, a, X + dx, Y - dy, h, { flip: m.dir > 0 && mv !== 'roll', rot, sxs, sys, alpha });
  if (bopped && m.t < 0.6) { g.save(); g.globalAlpha = 1 - m.t / 0.6; g.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) { const an = i * 1.05 + m.t * 4; g.beginPath(); g.arc(X + Math.cos(an) * (14 + m.t * 60), Y - h * 0.5 + Math.sin(an) * (10 + m.t * 40), 7 * (1 - m.t), 0, 7); g.fill(); } g.restore(); }
  return true;
}
function monster(g, m) {
  if (m.state === 'gone') return;
  const X = sx(m.x), Y = sy(m.y);
  if (X < -80 || X > VW + 80) return;
  const bopped = m.state === 'bopped';
  if (m.bad && badGuy(g, m, X, Y, bopped)) return;
  if (m.type === 'pine') {
    const a = art(['monster', 'pinecone']); const h = 1.35 * T, bob = bopped ? 0 : Math.abs(Math.sin(R.t * 8 + m.id)) * 3;
    if (!img(g, a, X, Y - bob, h, { flip: m.dir > 0, rot: bopped ? m.t * 10 * m.dir : 0, alpha: bopped ? Math.max(0, 1 - m.t / 1.5) : 1 })) { g.beginPath(); g.ellipse(X, Y - 30, 22, 30, 0, 0, 7); outlineFill(g, '#8b5a2b'); }
  } else {
    const a = art(['monster', 'frog']); const air = m.y > 0.05; const h = 1.2 * T;
    if (!img(g, a, X, Y, h, { flip: false, sys: air ? 1.1 : 0.92 + Math.sin(R.t * 6) * 0.03, sxs: air ? 0.9 : 1.06, rot: bopped ? m.t * 10 * m.dir : 0, alpha: bopped ? Math.max(0, 1 - m.t / 1.5) : 1 })) { g.beginPath(); g.ellipse(X, Y - 22, 28, 22, 0, 0, 7); outlineFill(g, '#5cbf4a'); }
  }
}
// v0.5b2: a shuttle part (the world's part type) floats with a soft glow; a part found before is drawn faint (it can be found again)
function shuttlePart(g, p, w) {
  const a = art(['part', w.lvl.world || 'x2']); const X = sx(p.x), Y = sy(p.y + Math.sin(R.t * 2.5 + p.x) * 0.12);
  g.save(); g.globalAlpha *= p.had ? 0.45 : 1;
  const gl = g.createRadialGradient(X, Y - 0.45 * T, 4, X, Y - 0.45 * T, 0.9 * T); gl.addColorStop(0, 'rgba(255,250,200,0.85)'); gl.addColorStop(1, 'rgba(255,250,200,0)');
  g.fillStyle = gl; g.beginPath(); g.arc(X, Y - 0.45 * T, 0.9 * T, 0, 7); g.fill();
  if (!img(g, a, X, Y, 0.95 * T, { rot: Math.sin(R.t * 2 + p.i) * 0.12 })) { rr(g, X - 18, Y - 40, 36, 36, 8); outlineFill(g, '#cfd8e3', '#4a3a2a', 3); }
  g.restore();
}
// v0.4.1: each world has its own boss with 4 poses (idle, move = attack, bopped, friendly); the sum is drawn as text on its belly.
let BOSSART = null;
function bossSprite(wd, pose) { return art(['boss', wd, pose]) || art(['boss', wd, 'idle']) || art(['boss', 'x2', 'idle']); }
const BELLY = { // hand-set belly spots (art-src/bosses-v4.1/bosses.json): centre and size as fractions of the idle sprite
  x2: [0.5, 0.80, 0.34, 0.13], x10: [0.5, 0.81, 0.40, 0.13], x5: [0.5, 0.70, 0.40, 0.20], x3: [0.5, 0.66, 0.46, 0.18], x4: [0.5, 0.71, 0.42, 0.18],
  x9: [0.48, 0.70, 0.30, 0.13], x6: [0.5, 0.64, 0.42, 0.16], x8: [0.5, 0.80, 0.42, 0.18], x7: [0.5, 0.74, 0.42, 0.18], rb: [0.37, 0.71, 0.28, 0.18] };
export const bossBelly = (wd) => BELLY[wd] || BELLY.x2;
function boss(g, w) {
  const B = w.boss, L = w.lvl, wd = L.world || 'x2', BT = BOSSES[wd] || BOSSES.x2;
  let h = L.bossHead * T * B.scale, rot = 0, sxs = 1, sys = 1, alpha = 1, dx = 0, dy = 0, pose = 'idle';
  const A = B.attack, look = A ? A.look || A.kind : '';
  if (A) {
    const k = A.t, live = k >= C.ATTACK_WARN_S, kk = k - C.ATTACK_WARN_S;
    if (!live) dx = Math.sin(k * 40) * 4; // the warning wiggle
    else {
      pose = 'move';
      if (A.kind === 'spin') rot = Math.sin(kk * 9) * 0.12;
      else if (A.kind === 'stomp') { sys = 0.9 + Math.abs(Math.sin(kk * 10)) * 0.1; sxs = 1.05; if (/moonjump|hiccup|belly|puffs/.test(look)) dy = Math.abs(Math.sin(kk * (look === 'moonjump' ? 3 : 7))) * T * (look === 'moonjump' ? 2.2 : 1.2); }
      else if (A.kind === 'sneeze') sxs = 1 + Math.sin(k * 20) * 0.04;
    }
  }
  if (R.bossHit > 0 && B.phase !== 'win') { pose = 'bopped'; sys = 1; rot = 0; dy = 0; }
  if (B.phase === 'win') { pose = 'friendly'; const k = B.winT || 0; dy = Math.abs(Math.sin(k * 6)) * T * 0.4 * Math.max(0, 1 - k / 2.5); }
  const a = bossSprite(wd, pose), hh = pose === 'bopped' ? h * 0.72 : h, Y = sy(0) - dy;
  let X = sx(L.bossX) + dx; if (a) X = Math.min(X, VW - 6 - (a.w / a.h) * hh * sxs * (1 - a.ax)); // keep wide bosses inside the view
  if (!img(g, a, X, Y, hh, { rot, sxs, sys, alpha })) { g.beginPath(); g.arc(X, sy(h / T / 2), h / 2, 0, 7); outlineFill(g, BT.tint); }
  // the sum on the belly (idle and move poses only), always as text on a soft light patch so it is easy to read
  if (B.q && B.phase === 'ask' && a && pose !== 'bopped') {
    const [bx, by, bw, bh] = bossBelly(wd), wpx = (a.w / a.h) * hh;
    const cx = X + (bx - a.ax) * wpx * sxs, cy = Y + (by - a.ay) * hh * sys, ew = Math.max(96, bw * wpx), eh = Math.max(40, bh * hh);
    g.save(); g.fillStyle = 'rgba(255,253,244,0.88)'; g.strokeStyle = 'rgba(58,33,22,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, cy, ew / 2, eh / 2, 0, 0, 7); g.fill(); g.stroke();
    const txt = fx(B.q.a, B.q.b); let fs = Math.round(Math.min(eh * 0.62, 36)); g.font = `800 ${fs}px system-ui, sans-serif`;
    while (g.measureText(txt).width > ew * 0.86 && fs > 16) { fs -= 2; g.font = `800 ${fs}px system-ui, sans-serif`; }
    g.fillStyle = '#2b2238'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, cx, cy + 1); g.restore();
  }
  if (B.phase === 'win' && (B.winT || 0) < 1.6) { const p = art(['fx', 'poof']); img(g, p, sx(L.bossX), sy(2.5), 4 * T * Math.min(1, (B.winT || 0) * 2), { alpha: 1 - (B.winT || 0) / 1.6 }); }
  if (A && A.live) { g.save(); try { bossFx(g, w, A, BT.tint); } catch { /* an effect must never stop the game */ } g.restore(); }
}
// Move effects per look. Pictures only: what pushes Fox is the tested mechanic (spin / stomp / sneeze) in sim.js.
const ROLLERS = { coconut: ['#8a5a2b', 0.45], tumble: ['#b88a4a', 0.55], snowball: ['#ffffff', 0.6], babies: ['#58b947', 0.4], juggle: ['#e8e4f0', 0.3], moons: ['#d8cfc0', 0.3] };
const RINGS = { moo: '#ffffff', bell: '#ffd23f', tail: 'rainbow', ring: '#f2c46a', thunder: '#b9c6e0', stomp: '#d9c6a3', hey: '#ffffff', moonjump: '#e2e4ea', belly: '#f0d2a0', hiccup: '#ff8fc8', puffs: '#ffffff' };
const FALLERS = { rain: '#5b8fd9', leaves: '#e88a2f', sand: '#e0a25a', bubbles: 'bubble', colorsneeze: 'confetti', juice: '#ffc93c' };
function bossFx(g, w, A, tint) {
  if (reduced()) return;
  const k = A.t - C.ATTACK_WARN_S, look = A.look || A.kind, bx = w.lvl.bossX, top = 120; // keep effects off the top band (sum and HUD)
  if (A.kind === 'spin' || /hula|spinwind|storm|nose|ice|sand|leafspin/.test(look)) {
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 4;
    for (let i = 0; i < 5; i++) { const y = sy(1 + i * 1.1), off = ((R.t * 600 + i * 140) % (VW + 200)); g.beginPath(); g.moveTo(VW - off, y); g.lineTo(VW - off - 60, y); g.stroke(); }
  }
  if (ROLLERS[look]) { const [c, r] = ROLLERS[look]; const n = look === 'babies' || look === 'juggle' || look === 'moons' ? 3 : 2;
    for (let i = 0; i < n; i++) { const x = bx - 1.5 - (k * 6 + i * 2.2), y = r + (/babies|juggle|moons/.test(look) ? Math.abs(Math.sin(k * 6 + i)) * 1.6 : 0); if (x < -1) continue;
      g.save(); g.translate(sx(x), sy(y)); g.rotate(-k * 8); g.beginPath(); g.arc(0, 0, r * T, 0, 7); outlineFill(g, c); g.beginPath(); g.moveTo(-r * T * 0.6, 0); g.lineTo(r * T * 0.6, 0); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 3; g.stroke(); g.restore(); } }
  if (RINGS[look]) { const c = RINGS[look]; for (let i = 0; i < (look === 'hey' ? 3 : 1); i++) { const kk = k - i * 0.35; if (kk < 0) continue; const rr = 30 + kk * 260; g.lineWidth = 8; g.globalAlpha = Math.max(0, 1 - kk / 1.6);
      if (c === 'rainbow') ['#ff6b6b', '#ffd23f', '#6bd66b', '#6bb8ff', '#b28bff'].forEach((cc, j) => { g.strokeStyle = cc; g.beginPath(); g.ellipse(sx(bx), sy(0.3), Math.max(1, rr - j * 8), Math.max(1, rr - j * 8) * 0.35, 0, Math.PI, 2 * Math.PI); g.stroke(); });
      else { g.strokeStyle = c; g.beginPath(); g.ellipse(sx(bx), sy(0.3), rr, rr * 0.35, 0, Math.PI, 2 * Math.PI); g.stroke(); } g.globalAlpha = 1; } }
  if (FALLERS[look]) { const c = FALLERS[look];
    for (let i = 0; i < 18; i++) { const x = bx - 2 - ((i * 37) % 13) - k * (look === 'colorsneeze' || look === 'bubbles' ? 4 : 1), yy = 8.5 - ((k * (c === 'bubble' ? 1.2 : 4) + i * 0.47) % 8.5); const X = sx(x), Y = sy(yy); if (Y < top) continue;
      if (c === 'bubble') { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, 10 + (i % 3) * 5, 0, 7); g.stroke(); }
      else if (c === 'confetti') { g.fillStyle = ['#ff6b6b', '#ffd23f', '#6bd66b', '#6bb8ff', '#b28bff'][i % 5]; g.fillRect(X, Y, 9, 6); }
      else if (look === 'rain') { g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, 4, 9, 0, 0, 7); g.fill(); }
      else { g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, 7, 4, i, 0, 7); g.fill(); } } }
}
// The friend parade (Rainbow Dragon fight, one round): the bosses already beaten walk past far behind and wave.
function parade(g, w) {
  const B = w.boss, L = w.lvl, list = w.paradeWorlds || [];
  if (!L.parade || !list.length) return;
  if (!R.paradeOn && !R.paradeDone && B.bops === L.parade && B.phase === 'ask') { R.paradeOn = true; R.paradeT = 0; }
  if (!R.paradeOn) return;
  R.paradeT += R.dt || 1 / 60;
  const h = 2.4 * T, gap = 2.3 * T, v = 260, dur = (VW + list.length * gap + 3 * T) / v;
  if (R.paradeT > dur) { R.paradeOn = false; R.paradeDone = true; return; }
  g.save(); g.globalAlpha = 0.9;
  list.forEach((wd, i) => { const a = bossSprite(wd, 'friendly'); const x = 40 + R.paradeT * v - i * gap; if (x < -3 * T || x > VW + 3 * T) return;
    img(g, a, x, sy(0.9) - h * 0.15 - Math.abs(Math.sin(R.paradeT * 7 + i)) * 10, h, { rot: Math.sin(R.paradeT * 5 + i) * 0.08 }); });
  g.restore();
}
// ---- Fox ----
function foxPose(w, dt) {
  const f = w.fox; let pose, face = 'happy';
  const speed = Math.abs(f.vx);
  if (f.ground && speed > 0.2) R.phase += (speed * dt) / 1.75;
  if (w.finished) { pose = Math.floor(R.t * 3) % 2 ? poseOf('dance1') : poseOf('dance2'); face = 'joy'; }
  else if (f.sink > 0) { pose = poseOf('sink'); face = 'oops'; }
  else if (w.mode !== 'play') { pose = poseOf('idle'); face = 'oops'; }
  else if (f.push > 0 || (f.wobble > 0)) { pose = poseOf('pushed'); face = 'oops'; }
  else if (f.launch) { pose = poseOf('jump'); face = 'joy'; }
  else if (f.bop > 0) { pose = poseOf('bop'); face = 'joy'; }
  else if (!f.ground) { pose = f.vy > 3 ? poseOf('jump') : blend(poseOf('jump'), poseOf('fall'), Math.min(1, (3 - f.vy) / 10)); }
  else if (speed > 0.2) { const k = Math.min(1, speed / C.RUN_SPEED); pose = blend(poseOf('idle'), runPose(R.phase), Math.min(1, k * 1.4)); }
  else {
    const thinking = f.still > 3 && w.bays.some((b) => b.state === 'ask' && Math.abs(b.x0 + 7 - f.x) < 10);
    pose = thinking ? poseOf('think') : blend(poseOf('idle'), poseOf('idle2'), (Math.sin(R.t * 2.2) + 1) / 2);
    if (thinking) face = 'think';
  }
  if (f.land > 0 && f.ground && !w.finished) pose = blend(pose, poseOf('land'), Math.min(0.95, f.land / 0.12 * 0.7)); // v0.8 W2: a heavy landing squats longer and deeper
  // v0.5 B2: Tail Spin = the tail turns round and round like a propeller; Slide = the jump pose, laid back (see fox())
  if (f.glide && !f.ground && w.mode === 'play') { pose = blend(poseOf('jump'), poseOf('fall'), 0.3).slice(); const ti = rigKeys().indexOf('tail'); if (ti >= 0) pose[ti] = (R.t * 1500) % 360; face = 'joy'; }
  if (f.slide > 0 && w.mode === 'play') { pose = poseOf('jump'); face = 'joy'; }
  if (f.skid && f.ground && !(f.slide > 0) && w.mode === 'play') { pose = blend(pose, poseOf('land'), 0.45); face = 'joy'; } // v0.8 W3: braced and grinning while Fox slides on ice
  return { pose, face };
}
// v0.8 W5 Autumn Alps (x9): a carpet of coloured leaves on the ground, leaf piles (a soft bouncer: up arrows and a squash when they bounce; a low flat pile
// with Plain moves), and leaves falling across the sky. Drawn when lvl.leaves is in play (w.leaves). Shapes come from the index (no randomness).
const LEAFC = ['#e88a2f', '#d9542c', '#f2b33d', '#b5452a', '#e8a33d'];
function leafShape(g, x, y, r, a, c) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, r, r * 0.55, 0, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(70,35,15,0.55)'; g.lineWidth = 1.5; g.stroke(); g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke(); g.restore(); }
function leafGround(g, x0, x1, top) {
  const a = sx(x0), b = sx(x1), y = sy(top); if (b < -40 || a > VW + 40) return;
  const i0 = Math.max(0, Math.floor((R.cam.x - x0) * 3)), n = Math.ceil((x1 - x0) * 3);
  for (let i = i0; i < n && a + i * T / 3 < VW + 20; i++) { const h = (i * 37 + Math.round(x0 * 7)) % 11; leafShape(g, a + i * T / 3 + 4, y + 1 - (h % 3) * 2, 6 + (h % 3), (h - 5) * 0.4, LEAFC[h % 5]); }
}
function leafPile(g, x, bounce = false, squash = 0) {
  const a = sx(x - C.LEAF.W / 2), b = sx(x + C.LEAF.W / 2), gy = sy(0), m = (a + b) / 2, hgt = (bounce ? C.LEAF.Y : C.LEAF.Y * 0.6) * T; if (b < -60 || a > VW + 60) return;
  g.save(); g.translate(0, gy); g.scale(1, 1 - 0.45 * squash); g.translate(0, -gy);
  g.beginPath(); g.moveTo(a - 4, gy + 2); g.quadraticCurveTo(m, gy - hgt * 2.1, b + 4, gy + 2); g.closePath(); g.fillStyle = '#c4622a'; g.strokeStyle = '#5a2e14'; g.lineWidth = 4; g.fill(); g.stroke();
  for (let i = 0; i < 16; i++) { const t = (i + 0.5) / 16, hx = a + (b - a) * t, hy = gy - Math.sin(t * Math.PI) * hgt * (0.55 + (i % 3) * 0.2) + 2; leafShape(g, hx, hy, 7, (i * 1.7) % 3 - 1.5, LEAFC[(i * 3) % 5]); }
  if (bounce) { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; for (const dx of [-12, 12]) { const X = m + dx, Y = gy - hgt - 6; g.beginPath(); g.moveTo(X - 7, Y + 6); g.lineTo(X, Y - 2); g.lineTo(X + 7, Y + 6); g.stroke(); } } // up arrows: not colour only
  g.restore();
}
// v0.8 W6 Tropical Island (x10): the pits are lagoon water (waves on top, a light band, sparkles), rafts of 3-4 logs float in them, tilt as they bob
// and go under with a splash ring when Fox lands. Drawn when lvl.rafts is in play (w.rafts). Static with reduced motion.
const WATER_Y = -0.6;
function waterPit(g, x0, x1, front = false) {
  const a = sx(x0), b = sx(x1), tt = reduced() ? 0 : R.t; if (b < -20 || a > VW + 20) return;
  const wy = (x) => sy(WATER_Y) + Math.sin(x * 0.09 + tt * 2.4) * 3;
  g.save(); g.beginPath(); g.moveTo(a, VH + 20); for (let x = a; x <= b; x += 6) g.lineTo(x, wy(x)); g.lineTo(b, wy(b)); g.lineTo(b, VH + 20); g.closePath();
  if (front) { g.globalAlpha = 0.5; g.fillStyle = '#2fa6d0'; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#e6fbff'; g.lineWidth = 3; g.beginPath(); for (let x = a; x <= b; x += 6) g.lineTo(x, wy(x)); g.stroke(); g.restore(); return; }
  const gr = g.createLinearGradient(0, sy(WATER_Y), 0, VH); gr.addColorStop(0, '#5fd3ea'); gr.addColorStop(1, '#1b6fa8'); g.fillStyle = gr; g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 3; i++) { const x = a + ((i * 53 + tt * 20) % Math.max(10, b - a)); g.fillRect(x, sy(WATER_Y) + 14 + i * 9, 10, 2.5); }
  g.restore();
}
function raftDraw(g, r, live) {
  const a = sx(r.x0), b = sx(r.x1), top = sy(r.y), th = 0.34 * T; if (b < -40 || a > VW + 40) return;
  const tilt = live && !reduced() ? Math.max(-0.08, Math.min(0.08, (r.v || 0) * 0.03)) : 0, m = (a + b) / 2;
  g.save(); g.translate(m, top); g.rotate(tilt); g.translate(-m, -top);
  const n = Math.max(3, Math.round((b - a) / 30)), lw = (b - a) / n;
  for (let i = 0; i < n; i++) { rr(g, a + i * lw + 1, top, lw - 2, th, th / 2); outlineFill(g, i % 2 ? '#b97a3f' : '#c98b4a', '#4a2a14', 3);
    g.strokeStyle = '#8a5428'; g.lineWidth = 2; g.beginPath(); g.arc(a + i * lw + lw / 2, top + th / 2, 3.5, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = '#e8d29a'; g.lineWidth = 4; for (const q of [0.22, 0.78]) { g.beginPath(); g.moveTo(a + (b - a) * q, top - 1); g.lineTo(a + (b - a) * q, top + th + 1); g.stroke(); } // rope ties
  g.restore();
}
// v0.8 W7 Saturn ring launchers (x6): a glowing ring lies on the floor (a Saturn ring: gold, violet edge) with 2 chevrons up and to the right (not colour only)
// and a dotted flight path to the next pad while live. With Plain moves / after 3 pits: a grey floor ring, no path. Static with reduced motion.
function ringPad(g, x, y, live, j) {
  const X = sx(x), Y = sy(y) - 3, rx = C.RING.W / 2 * T * 1.15, tt = reduced() ? 0 : R.t; if (X < -80 || X > VW + 80) return;
  const pulse = live ? 0.5 + 0.5 * Math.sin(tt * 6 + j) : 0;
  g.save();
  if (live) { g.globalAlpha = 0.35 + 0.3 * pulse; g.fillStyle = '#ffe48a'; g.beginPath(); g.ellipse(X, Y, rx + 10, 12, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
  g.lineWidth = 9; g.strokeStyle = '#2a2140'; g.beginPath(); g.ellipse(X, Y, rx, 8, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5; g.strokeStyle = live ? '#ffd23f' : '#a9a6b8'; g.stroke();
  g.lineWidth = 2; g.strokeStyle = live ? '#b07cff' : '#7d7a8c'; g.beginPath(); g.ellipse(X, Y, rx - 6, 4, 0, 0, Math.PI * 2); g.stroke();
  if (live) { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; const up = 6 * pulse; for (const k of [0, 1]) { const cx = X + 4 + k * 12, cy = Y - 18 - k * 9 - up; g.beginPath(); g.moveTo(cx - 8, cy + 2); g.lineTo(cx + 2, cy - 4); g.lineTo(cx + 1, cy + 7); g.stroke(); } }
  g.restore();
}
// v0.8 W8 Red Canyon mine cart (x4): rails with sleepers from the cart to a striped end stop, small rocks on the rails, a wooden cart with iron bands and
// 2 wheels. Parked + live: a yellow arrow over it bobs (shape, not colour only). Riding: dust from the wheels and speed lines; a rock = the cart tilts a little.
// With Plain moves / after 3 pits: the cart stands parked, no arrow. Static with reduced motion.
function cartRails(g, c) {
  const a = sx(c.x0 - 3), b = sx(c.x1 + 1.2), Y = sy(0); if (b < -40 || a > VW + 40) return;
  g.save(); g.fillStyle = '#6b3f22'; for (let x = c.x0 - 3; x <= c.x1 + 1.2; x += 0.8) { const X = sx(x); if (X < -20 || X > VW + 20) continue; g.fillRect(X - 5, Y - 5, 10, 6); }
  g.strokeStyle = '#3a2116'; g.lineWidth = 5; g.beginPath(); g.moveTo(a, Y - 6); g.lineTo(b, Y - 6); g.stroke(); g.strokeStyle = '#b9b2a8'; g.lineWidth = 2.5; g.stroke();
  const E = sx(c.x1 + 1.3); rr(g, E - 7, Y - 40, 14, 38, 3); outlineFill(g, '#ffffff', '#3a2116', 3); g.fillStyle = '#e8434b'; for (const k of [0, 2]) g.fillRect(E - 5.5, Y - 38 + k * 12, 11, 7); // the end stop
  for (const x of c.rocks) { const X = sx(x); if (X < -30 || X > VW + 30) continue; g.beginPath(); g.moveTo(X - 13, Y - 4); g.quadraticCurveTo(X - 11, Y - 20, X - 1, Y - 19); g.quadraticCurveTo(X + 12, Y - 18, X + 13, Y - 4); g.closePath(); outlineFill(g, '#a89a8c', '#3a2116', 3);
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X - 6, Y - 14); g.lineTo(X + 1, Y - 15); g.stroke(); }
  g.restore();
}
function cartBody(g, c, live) {
  const X = sx(c.x), Y = sy(0) - 8, wd = C.CART.W * T, h = (C.CART.Y + 0.4) * T; if (X < -90 || X > VW + 90) return;
  const tt = reduced() ? 0 : R.t, tilt = c.wob > 0 && !reduced() ? Math.sin((C.CART.WOB - c.wob) * 40) * 0.08 * (c.wob / C.CART.WOB) : 0, spin = reduced() ? 0 : c.x * 2.2;
  g.save(); g.translate(X, Y); g.rotate(tilt);
  for (const dx of [-wd * 0.3, wd * 0.3]) { g.beginPath(); g.arc(dx, -2, 11, 0, Math.PI * 2); outlineFill(g, '#4a4f5a', '#1d1d24', 3); g.strokeStyle = '#c9ccd3'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(dx + Math.cos(spin) * 8, -2 + Math.sin(spin) * 8); g.lineTo(dx - Math.cos(spin) * 8, -2 - Math.sin(spin) * 8); g.stroke(); }
  g.beginPath(); g.moveTo(-wd / 2, -h); g.lineTo(wd / 2, -h); g.lineTo(wd / 2 - 8, -8); g.lineTo(-wd / 2 + 8, -8); g.closePath(); outlineFill(g, '#b5733c', '#3a2116', 4);
  g.strokeStyle = '#5d3a1f'; g.lineWidth = 2; for (const k of [0.33, 0.66]) { g.beginPath(); g.moveTo(-wd / 2 + 4, -8 - (h - 8) * k); g.lineTo(wd / 2 - 4, -8 - (h - 8) * k); g.stroke(); } // planks
  g.fillStyle = '#6d7480'; for (const dx of [-wd / 2 + 3, wd / 2 - 9]) g.fillRect(dx, -h, 6, h - 9); g.fillRect(-wd / 2, -h - 2, wd, 6); // iron bands
  g.restore();
  if (live && c.state === 'park') { const up = 5 * Math.sin(tt * 5); g.save(); g.translate(X, sy(0) - h - 52 - up); g.beginPath(); g.moveTo(-16, -7); g.lineTo(4, -7); g.lineTo(4, -15); g.lineTo(20, 0); g.lineTo(4, 15); g.lineTo(4, 7); g.lineTo(-16, 7); g.closePath(); outlineFill(g, '#ffd23f', '#3a2116', 3); g.restore(); }
}
// v0.8 W9 Jupiter storm lift tube (x7): a see-through column from a floor vent up to the high path, with storm bands (orange / cream, Jupiter colours)
// and white up-chevrons rising inside (shape, not colour only). The high path: a girder with a cloud-puff edge. With Plain moves / after 3 pits: the
// tube is an empty glass column, no swirl, no chevrons (Fox runs under the path). Static with reduced motion.
// v0.8 W10 Tropical Island coconut cannon (x10): a bamboo-banded barrel tilted up-right on a small wooden cart with 2 wheels, a palm leaf on top, 3 coconuts by
// the wheels. Live: the flight path is dotted (faint) and a white arrow bobs over the barrel (shape, not colour only); loaded (Fox inside): the barrel wobbles.
// With Plain moves / after 3 pits: the cannon stands as a prop, no arrow, no path. Static with reduced motion.
function cannonDraw(g, c, live, loaded) {
  const X = sx(c.x), Y = sy(0); if (X < -120 || X > VW + 120) return;
  const tt = reduced() ? 0 : R.t, wob = loaded && !reduced() ? Math.sin(tt * 40) * 0.05 : 0;
  if (live && !loaded) { g.save(); g.fillStyle = 'rgba(255,240,180,0.75)'; for (let k = 0.06; k < 0.97; k += 0.06) { const kk = k + (tt * 0.25) % 0.06, [ax, ay] = cannonArc(c, kk); g.beginPath(); g.arc(sx(ax), sy(ay + 0.4), 3, 0, Math.PI * 2); g.fill(); } g.restore(); }
  g.save(); g.translate(X, Y - 20);
  for (const dx of [-22, 22]) { g.beginPath(); g.arc(dx, 8, 12, 0, Math.PI * 2); outlineFill(g, '#8a5a32', '#3a2116', 3); g.fillStyle = '#3a2116'; g.beginPath(); g.arc(dx, 8, 3, 0, Math.PI * 2); g.fill(); }
  rr(g, -34, -8, 68, 14, 4); outlineFill(g, '#b5733c', '#3a2116', 3);
  g.save(); g.rotate(-0.85 + wob); rr(g, -14, -18, 78, 36, 14); outlineFill(g, '#6d4a2b', '#2a1a10', 4);
  g.fillStyle = '#d9b26a'; for (const bx of [4, 30, 52]) g.fillRect(bx, -19, 7, 38); // bamboo bands
  g.beginPath(); g.ellipse(64, 0, 7, 17, 0, 0, Math.PI * 2); outlineFill(g, '#2a1a10', '#2a1a10', 2); g.restore();
  g.fillStyle = '#5aa34a'; g.strokeStyle = '#2f5d27'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, -20); g.quadraticCurveTo(-30, -44, -48, -26); g.quadraticCurveTo(-26, -30, -6, -20); g.fill(); g.stroke(); // palm leaf
  for (const [cx, cy] of [[44, 10], [56, 12], [50, 2]]) { g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); outlineFill(g, '#7a4f2a', '#3a2116', 2); }
  g.restore();
  if (live && !loaded) { const up = 5 * Math.sin(tt * 5); g.save(); g.translate(X - 6, Y - 128 - up); g.beginPath(); g.moveTo(-7, -16); g.lineTo(7, -16); g.lineTo(7, 0); g.lineTo(16, 0); g.lineTo(0, 16); g.lineTo(-16, 0); g.lineTo(-7, 0); g.closePath(); outlineFill(g, '#ffffff', '#3a2116', 3); g.restore(); }
}
// v0.8 W11 Snow Land ski slope: the run (x0..x1) is drawn as a downhill: a snow band with fall-line stripes and red / blue gate flags, soft snow bumps,
// the ski rack at x0 (two skis stuck in the snow; empty once Fox has them), a snow kicker at the lip x1. Live and not used yet: a white arrow bobs over the
// rack and the jump arc is dotted (faint). Plain moves / after 3 pits: the same slope as a prop (skis stay in the rack, no arrow, no arc). Static with reduced motion.
// v0.8 W12 Autumn Alps cable car: a low station pylon at x, a tall middle pylon, a far station pylon at land, the cable along the fixed path (carArc, hung HANG T
// over the cabin floor), and the red cabin (windows, roof, hanger wheel). Live and waiting: a white arrow bobs over the open cabin and the cable glows (shape,
// not colour only). Plain moves / after 3 pits: the same car as a prop (no arrow). With Fox inside, the cabin's lower front is drawn again over his legs.
const HANG = 2.7;
// v0.8 W13 Moon craters: a grey crater bowl in the floor with a springy pad on it (glowing blue with white up arrows when it bounces; a plain grey step with Plain moves),
// and high moon-rock ledges for the acorns. Drawn when lvl.craters is in play (w.craters).
function craterPad(g, x, bounce = false, squash = 0) {
  const a = sx(x - C.CRATER.W / 2), b = sx(x + C.CRATER.W / 2), gy = sy(0), m = (a + b) / 2, hw = (b - a) / 2, py = gy - C.CRATER.Y * T; if (b < -60 || a > VW + 60) return;
  const tt = reduced() ? 0 : R.t; g.save();
  g.beginPath(); g.ellipse(m, gy + 3, hw + 10, 11, 0, 0, Math.PI * 2); g.fillStyle = '#3d4152'; g.fill(); g.strokeStyle = '#c9ccd8'; g.lineWidth = 4; g.stroke();
  g.beginPath(); g.ellipse(m, gy - 2, hw + 20, 7, 0, Math.PI, Math.PI * 2); g.strokeStyle = 'rgba(201,204,216,0.8)'; g.lineWidth = 5; g.stroke();
  if (bounce) { g.beginPath(); g.ellipse(m, py, hw + 4 + Math.sin(tt * 6) * 2, 14, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(106,215,255,0.35)'; g.fill(); }
  g.beginPath(); g.ellipse(m, py + 2, hw - 4, 9 * (1 - 0.55 * squash), 0, 0, Math.PI * 2); g.fillStyle = bounce ? '#6ad7ff' : '#8a90a6'; g.fill(); g.strokeStyle = bounce ? '#ffffff' : '#4a4f63'; g.lineWidth = 4; g.stroke();
  if (bounce) { g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; const up = reduced() ? 0 : 5 * Math.sin(tt * 5); for (const dy of [0, -16]) { const Y = py - 22 + dy - up; g.beginPath(); g.moveTo(m - 11, Y + 8); g.lineTo(m, Y - 3); g.lineTo(m + 11, Y + 8); g.stroke(); } } // up arrows: not colour only
  g.restore();
}
function craterLedge(g, x0, x1, y) {
  const X = sx(x0), W = (x1 - x0) * T, Y = sy(y); if (X + W < -40 || X > VW + 40) return;
  g.save(); rr(g, X, Y, W, 18, 7); outlineFill(g, '#b9bccb', '#4a4f63', 3); g.fillStyle = 'rgba(74,79,99,0.45)'; for (let i = 0; i < Math.max(2, Math.round(W / 46)); i++) { g.beginPath(); g.ellipse(X + 20 + i * 44 + (i % 2) * 6, Y + 10, 7, 3.5, 0, 0, Math.PI * 2); g.fill(); } g.restore();
}
function carPylon(g, x, top) { const X = sx(x), Y0 = sy(0), Y1 = sy(top); g.save(); g.strokeStyle = '#5a4632'; g.lineWidth = 6; g.beginPath(); g.moveTo(X - 14, Y0); g.lineTo(X, Y1); g.lineTo(X + 14, Y0); g.stroke(); g.lineWidth = 3; for (let y = Y0 - 30; y > Y1 + 10; y -= 34) { const k = (Y0 - y) / (Y0 - Y1), hw = 14 * (1 - k); g.beginPath(); g.moveTo(X - hw, y); g.lineTo(X + hw, y); g.stroke(); } rr(g, X - 18, Y1 - 6, 36, 10, 3); outlineFill(g, '#8a8f99', '#2d2f36', 2); g.restore(); }
function carCabin(g, x, y, front) { const X = sx(x), Yf = sy(y), wd = C.CAR.W * T, ht = 2.3 * T; g.save();
  if (!front) { g.strokeStyle = '#2d2f36'; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Yf - ht); g.lineTo(X, sy(y + HANG)); g.stroke(); g.beginPath(); g.arc(X, sy(y + HANG), 7, 0, Math.PI * 2); outlineFill(g, '#8a8f99', '#2d2f36', 2);
    rr(g, X - wd / 2 - 4, Yf - ht - 8, wd + 8, 12, 5); outlineFill(g, '#7a2a1e', '#3a1410', 3); rr(g, X - wd / 2, Yf - ht, wd, ht, 8); outlineFill(g, 'rgba(214,72,52,0.55)', '#3a1410', 4);
    g.strokeStyle = '#3a1410'; g.lineWidth = 3; g.beginPath(); g.moveTo(X, Yf - ht + 6); g.lineTo(X, Yf - ht * 0.45); g.stroke(); }
  rr(g, X - wd / 2, Yf - ht * 0.42, wd, ht * 0.42, 6); outlineFill(g, '#d64834', '#3a1410', 4); g.fillStyle = '#ffd23f'; g.fillRect(X - wd / 2 + 6, Yf - ht * 0.42 + 8, wd - 12, 5); g.restore(); }
function carDraw(g, c, live, fx) {
  const a = sx(c.x - 2), b = sx(c.land + 2); if (b < -160 || a > VW + 160) return;
  const tt = reduced() ? 0 : R.t, mid = (c.x + c.land) / 2;
  carPylon(g, c.x, HANG + 0.4); carPylon(g, mid, C.CAR.H + HANG + 0.4); carPylon(g, c.land, HANG + 0.4);
  g.save(); g.strokeStyle = live && c.state === 'wait' ? 'rgba(255,240,180,0.95)' : '#3a3f4a'; g.lineWidth = live && c.state === 'wait' ? 4 + Math.sin(tt * 6) : 3; g.beginPath();
  for (let k = 0; k <= 1.0001; k += 0.025) { const [x, y] = carArc(c, k); const X = sx(x), Y = sy(y + HANG); if (k === 0) g.moveTo(X, Y); else g.lineTo(X, Y); } g.stroke(); g.restore();
  carCabin(g, c.cx, c.cy, false); void fx;
  if (live && c.state === 'wait') { const up = 5 * Math.sin(tt * 5), X = sx(c.x), Y = sy(0) - 2.3 * T - 50 - up; g.save(); g.translate(X, Y); g.beginPath(); g.moveTo(-7, -16); g.lineTo(7, -16); g.lineTo(7, 0); g.lineTo(16, 0); g.lineTo(0, 16); g.lineTo(-16, 0); g.lineTo(-7, 0); g.closePath(); outlineFill(g, '#ffffff', '#3a1410', 3); g.restore(); }
}
function skiSkis(g, x, y, col) { g.save(); g.translate(x, y); rr(g, -34, -3, 66, 7, 3); outlineFill(g, col, '#1d2a66', 2); g.beginPath(); g.moveTo(30, -3); g.quadraticCurveTo(42, -4, 40, -14); g.lineWidth = 5; g.strokeStyle = col; g.stroke(); g.restore(); }
function skiSlope(g, s, live) {
  const a = sx(s.x0 - 1), b = sx(s.land + 1), Y = sy(0); if (b < -120 || a > VW + 120) return;
  const tt = reduced() ? 0 : R.t, x1 = sx(s.x1);
  g.save(); g.beginPath(); g.moveTo(a, Y); g.lineTo(a, Y - 60); g.lineTo(x1, Y - 10); g.lineTo(x1, Y); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill(); // the slope band (high at the rack, down to the lip)
  g.strokeStyle = 'rgba(150,190,235,0.6)'; g.lineWidth = 3; for (let x = a + 30; x < x1 - 10; x += 46) { const k = (x - a) / Math.max(1, x1 - a), top = Y - 60 + 50 * k; g.beginPath(); g.moveTo(x, top + 4); g.lineTo(x + 26, top + 14); g.stroke(); }
  for (const [i, bx] of s.bumps.entries()) { const X = sx(bx); g.beginPath(); g.ellipse(X, Y, 0.75 * T, 0.38 * T, 0, Math.PI, 0); outlineFill(g, '#ffffff', '#8fb3e0', 3);
    for (const d of [-1, 1]) { const px = X + d * 0.95 * T; g.strokeStyle = '#3a3f4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(px, Y); g.lineTo(px, Y - 52); g.stroke(); g.beginPath(); g.moveTo(px, Y - 52); g.lineTo(px + 18, Y - 45); g.lineTo(px, Y - 38); g.closePath(); g.fillStyle = i % 2 ? '#3f6fe0' : '#e0443f'; g.fill(); } } // gate flags (shape + colour)
  g.beginPath(); g.moveTo(x1 - 1.6 * T, Y); g.quadraticCurveTo(x1 - 0.4 * T, Y, x1, Y - 0.6 * T); g.lineTo(x1, Y); g.closePath(); outlineFill(g, '#ffffff', '#8fb3e0', 3); // the kicker
  const R0 = sx(s.x0); rr(g, R0 - 22, Y - 10, 44, 10, 3); outlineFill(g, '#8a5a32', '#3a2116', 2);
  if (s.state === 'park') for (const [dx, col] of [[-8, '#e0443f'], [8, '#3f6fe0']]) { g.save(); g.translate(R0 + dx, Y - 8); g.rotate(-Math.PI / 2 + dx * 0.012); skiSkis(g, 30, 0, col); g.restore(); }
  if (live && s.state === 'park') { g.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0.06; k < 0.97; k += 0.07) { const kk = k + (tt * 0.25) % 0.07, [ax, ay] = skiArc(s, kk); g.beginPath(); g.arc(sx(ax), sy(ay + 0.5), 3, 0, Math.PI * 2); g.fill(); }
    const up = 5 * Math.sin(tt * 5); g.save(); g.translate(R0, Y - 120 - up); g.beginPath(); g.moveTo(-7, -16); g.lineTo(7, -16); g.lineTo(7, 0); g.lineTo(16, 0); g.lineTo(0, 16); g.lineTo(-16, 0); g.lineTo(-7, 0); g.closePath(); outlineFill(g, '#ffffff', '#1d2a66', 3); g.restore(); }
  g.restore();
}
function liftTube(g, l, live) {
  const X = sx(l.x), wd = C.LIFT.W * T, Y0 = sy(0), Y1 = sy(C.LIFT.Y) - 10; if (X < -80 || X > VW + 80) return;
  const tt = reduced() ? 0 : R.t; g.save();
  g.beginPath(); g.rect(X - wd / 2, Y1, wd, Y0 - Y1); g.fillStyle = live ? 'rgba(255,190,120,0.30)' : 'rgba(220,225,235,0.16)'; g.fill();
  if (live) { g.save(); g.beginPath(); g.rect(X - wd / 2, Y1, wd, Y0 - Y1); g.clip();
    for (let k = 0; k < 7; k++) { const yy = Y0 - (((k / 7) + tt * 0.9) % 1) * (Y0 - Y1); g.strokeStyle = k % 2 ? 'rgba(255,244,214,0.75)' : 'rgba(214,120,62,0.7)'; g.lineWidth = 7; g.beginPath(); g.moveTo(X - wd / 2, yy + 8); g.quadraticCurveTo(X, yy - 10 + Math.sin(tt * 3 + k) * 5, X + wd / 2, yy + 8); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { const yy = Y0 - 20 - (((k / 3) + tt * 0.7) % 1) * (Y0 - Y1 - 40); g.beginPath(); g.moveTo(X - 13, yy + 8); g.lineTo(X, yy - 5); g.lineTo(X + 13, yy + 8); g.stroke(); }
    g.restore(); }
  g.strokeStyle = live ? '#7a3b1e' : '#6d7480'; g.lineWidth = 4; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(X + d * wd / 2, Y0); g.lineTo(X + d * wd / 2, Y1); g.stroke(); }
  rr(g, X - wd / 2 - 8, Y0 - 12, wd + 16, 12, 4); outlineFill(g, '#8a8f99', '#2d2f36', 3); // the floor vent
  rr(g, X - wd / 2 - 6, Y1 - 8, wd + 12, 12, 5); outlineFill(g, live ? '#e07a3f' : '#8a8f99', '#2d2f36', 3); // the top ring
  g.restore();
}
function liftPath(g, l) {
  const a = sx(l.p0), b = sx(l.p1), Y = sy(C.LIFT.Y); if (b < -40 || a > VW + 40) return;
  g.save(); rr(g, a, Y - 2, b - a, 14, 6); outlineFill(g, '#c9875a', '#3a2116', 3);
  g.strokeStyle = '#7a3b1e'; g.lineWidth = 2; g.beginPath(); for (let x = a + 8; x < b - 8; x += 22) { g.moveTo(x, Y + 11); g.lineTo(x + 11, Y + 1); g.lineTo(x + 22, Y + 11); } g.stroke();
  g.fillStyle = '#fff4d6'; for (let x = a + 6; x < b; x += 26) { g.beginPath(); g.arc(x, Y + 15, 7, 0, Math.PI); g.fill(); }
  g.restore();
}
function ringPath(g, p, q) { // dotted flight path (the fixed arc), faint
  const tt = reduced() ? 0 : R.t; g.save(); g.fillStyle = 'rgba(255,240,180,0.75)';
  for (let k = 0.08; k < 0.95; k += 0.07) { const kk = (k + (tt * 0.25) % 0.07), x = p[0] + (q[0] - p[0]) * kk, y = p[1] + (q[1] - p[1]) * kk + C.RING.H * 4 * kk * (1 - kk) + 0.6; g.beginPath(); g.arc(sx(x), sy(y), 3, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
function fallingLeaves(g) { // about 14 leaves drifting down and to the side across the view (static with reduced motion)
  const tt = reduced() ? 0 : R.t; for (let i = 0; i < (V.fewFx ? 5 : 14); i++) { const sp = 0.55 + (i % 5) * 0.12, ph = (i * 0.618) % 1, yy = ((ph + tt * sp * 0.08) % 1) * (VH + 40) - 20;
    const xx = ((i * 97.3 - R.cam.x * T * 0.35 + Math.sin(tt * 0.9 + i) * 30 + tt * 18) % (VW + 40) + VW + 40) % (VW + 40) - 20; leafShape(g, xx, yy, 7, tt * (1 + i % 3) + i, LEAFC[i % 5]); } }
function fox(g, w, dt) {
  if (!rigReady()) return;
  const f = w.fox; const { pose, face } = foxPose(w, dt);
  if (f.skid && f.ground && !reduced() && (R.skidT = (R.skidT || 0) + dt) > (V.fewFx ? 0.12 : 0.04)) { R.skidT = 0; R.parts.push({ x: f.x + Math.sign(f.vx) * 0.35, y: f.y + 0.05, vx: Math.sign(f.vx) * (1.5 + (R.t * 37 % 1) * 1.5), vy: 1.2 + (R.t * 53 % 1), t: 0.35, c: (R.t * 91 % 1) < 0.5 ? '#ffffff' : '#bfe6ff' }); } // v0.8 W3: ice spray at the feet
  R.blinkT -= dt; const blink = R.blinkT < 0.12; if (R.blinkT < 0) R.blinkT = 2.5 + ((R.t * 7.3) % 2);
  { const X = sx(f.x), Y = sy(f.y); R.foxBox = { x0: X - 56, x1: X + 56, y0: Y - 172, y1: Y + 12 }; } // v0.8 W6: where Fox is on screen (game px, with hats, flips and the pile/raft sink), so the tip bubble never covers him
  if (f.inCannon) return; // v0.8 W10: Fox is inside the barrel
  if (f.inv > 0 && Math.floor(f.inv * 12) % 2 && !w.power) return;
  const soft = w.clouds && f.ground && (f.y < 0.01 || (f.on && f.on.cloud)); // v0.8 W4b: Fox sinks in a little on a cloud, with small puffs as he runs
  const inPile = w.leaves && f.ground && f.on && f.on.leaf; // v0.8 W5: Fox sinks into a leaf pile; leaves fly from his feet as he runs on the leaf carpet
  if (w.leaves && f.ground && f.y < 0.01 && Math.abs(f.vx) > 2 && !reduced() && (R.stepT = (R.stepT || 0) + dt) > (V.fewFx ? 0.4 : 0.2)) { R.stepT = 0; R.parts.push({ x: f.x - Math.sign(f.vx) * 0.3, y: f.y + 0.1, vx: -f.vx * 0.15, vy: 1.4, t: 0.4, c: LEAFC[Math.floor(R.t * 13) % 5] }); }
  if (f.cart && f.cart.state === 'ride' && !reduced() && (R.cartT = (R.cartT || 0) + dt) > (V.fewFx ? 0.1 : 0.035)) { R.cartT = 0; const c = f.cart, k = Math.floor(R.t * 31) % 3; R.parts.push({ x: c.x - C.CART.W * 0.3 - 0.3, y: 0.15, vx: -3 - k, vy: 0.8 + k * 0.5, t: 0.45, c: ['#d9a066', '#c98b5a', '#ffd23f'][k] }); if (k === 0) R.parts.push({ x: c.x - 1.4, y: 1.0 + (R.t * 7 % 1), vx: -9, vy: 0, t: 0.18, c: '#ffffff' }); } // v0.8 W8: wheel dust and speed lines
  if (f.launch && f.launch.cannon && !reduced() && (R.cnT = (R.cnT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.cnT = 0; const k = Math.floor(R.t * 29) % 3; R.parts.push({ x: f.x - 0.4, y: f.y + 0.4, vx: -1.2, vy: 0.6 + k * 0.4, t: 0.45, c: ['#ffffff', '#f2e6c9', '#d9d0c0'][k] }); } // v0.8 W10: a smoke trail behind the cannon flight
  const onSki = !!(f.ski || (f.launch && f.launch.ski)); // v0.8 W11: skis on Fox (on the run and in the end jump): snow spray at the feet, speed lines
  if (onSki && !reduced() && (R.skT = (R.skT || 0) + dt) > (V.fewFx ? 0.1 : 0.03)) { R.skT = 0; const k = Math.floor(R.t * 31) % 3; if (f.ground || f.ski) R.parts.push({ x: f.x - 0.5, y: f.y + 0.1, vx: -4 - k, vy: 1 + k * 0.6, t: 0.4, c: ['#ffffff', '#dbeeff', '#bfe6ff'][k] }); R.parts.push({ x: f.x - 1.2, y: f.y + 0.4 + (R.t * 7 % 1) * 1.2, vx: -12, vy: 0, t: 0.16, c: '#ffffff' }); }
  if (f.launch && f.launch.lift && !reduced() && (R.lfT = (R.lfT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.lfT = 0; const k = Math.floor(R.t * 29) % 3; R.parts.push({ x: f.x + (k - 1) * 0.4, y: f.y - 0.1, vx: (k - 1) * 0.8, vy: -2.5, t: 0.4, c: ['#fff4d6', '#e07a3f', '#ffffff'][k] }); } // v0.8 W9: storm puffs under Fox as the tube lifts him
  if (f.launch && f.launch.ring && !reduced() && (R.trT = (R.trT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.trT = 0; R.parts.push({ x: f.x - 0.3, y: f.y + 0.5, vx: -1.5, vy: 1.6, t: 0.5, c: ['#ffd23f', '#b07cff', '#ffffff', '#7fd9ff'][Math.floor(R.t * 23) % 4] }); } // v0.8 W7: a star trail behind a ring flight
  if (soft && Math.abs(f.vx) > 2 && !reduced() && (R.stepT = (R.stepT || 0) + dt) > (V.fewFx ? 0.3 : 0.14)) { R.stepT = 0; for (const d of [-1, 1]) R.parts.push({ x: f.x + d * 0.25, y: f.y + 0.1, vx: d * 0.9 - f.vx * 0.08, vy: 0.9, t: 0.35, c: '#c9d8f5' }); }
  g.save(); g.translate(sx(f.x), sy(f.y) + (f.sink > 0 ? (1 - f.sink / C.PIT_SINK_S) * 30 : 0) + (soft ? 6 : 0) + (inPile ? 9 : 0)); const s = 0.9;
  const fd = f.slide > 0 ? (f.slideDir || f.face) : f.face; g.scale(s * fd, s);
  if (f.slide > 0) { g.translate(-6, -4); g.rotate(-1.2); } // lying back, feet first
  else if (R.flipT > 0) { g.translate(0, -30); g.rotate(-(1 - R.flipT / 0.35) * Math.PI * 2); g.translate(0, 30); } // the double jump: a quick flip
  if (w.power === 'boots') { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(-14, -2 - i * 4); g.lineTo(14, -4 - i * 4); } g.stroke(); }
  R.propA = (R.propA || 0) + dt * (reduced() ? 0 : f.glide && !f.ground ? 30 : (f.wind || 0) > 0.5 ? 16 : 1.5); // v0.8 W4: the propeller turns fast in a gust and in Tail Spin
  if (onSki) g.rotate(f.launch ? -0.12 : 0.1); // v0.8 W11: leaning into the slope; nose up in the jump
  drawFox(g, pose, { face, blink, looks: V.looks, outfit: V.outfit, t: reduced() ? 0 : R.t, spin: R.propA, gust: Math.min(1, (f.wind || 0) / 2.5), vx: f.vx });
  if (onSki) { skiSkis(g, -4, 2, '#e0443f'); skiSkis(g, 4, 6, '#3f6fe0'); }
  if (w.power === 'boots') { for (const dx of [-8, 8]) { rr(g, dx - 10, -14, 20, 12, 5); outlineFill(g, '#4f7cff', '#1d2a66', 3); } }
  g.restore();
  if (f.launch && f.launch.ski && f.launch.t < 0.6) { const k = f.launch.t / 0.6, r = (reduced() ? 18 : 10 + 26 * Math.sin(k * Math.PI)), X = sx(f.x) + 16, Y = sy(f.y) - 118; g.save(); g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.moveTo(X, Y - r); g.lineTo(X + r * 0.22, Y - r * 0.22); g.lineTo(X + r, Y); g.lineTo(X + r * 0.22, Y + r * 0.22); g.lineTo(X, Y + r); g.lineTo(X - r * 0.22, Y + r * 0.22); g.lineTo(X - r, Y); g.lineTo(X - r * 0.22, Y - r * 0.22); g.closePath(); g.fill(); g.restore(); } // v0.8 W11: the goggle flash as the jump starts
  if (f.glide && !f.ground) { const X = sx(f.x) - 22 * f.face, Y = sy(f.y + 0.9); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const a = R.t * 22 + i * 2.1; g.beginPath(); g.ellipse(X, Y, 26, 9, 0, a, a + 1.3); g.stroke(); } }
  if (w.power === 'bubble') { g.beginPath(); g.arc(sx(f.x), sy(f.y + 0.8), 46, 0, 7); g.fillStyle = 'rgba(160,220,255,0.25)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.stroke(); }
}
function ghost(g, gs) {
  if (!gs || !rigReady()) return;
  g.save(); g.globalAlpha = C.GHOST_ALPHA; g.translate(sx(gs.x), sy(gs.y)); g.scale(0.9 * (gs.face || 1), 0.9);
  const pose = gs.air ? poseOf('jump') : gs.moving ? runPose(gs.x / 1.75) : poseOf('idle');
  drawFox(g, pose, { tint: '#5b8cff' }); g.restore();
}
// ---- effects from sim events ----
export function effects(w, evs) {
  R.pg = w.ph ? w.ph.g : 1; // v0.8 W1 (the 1 render read): sparks and dust fall with the world's gravity
  for (const e of evs) {
    if (e.type === 'boss_bop') R.bossHit = 0.9;
    if (e.type === 'right') { R.flashT = 0.35; if (V.shake && !reduced()) R.shakeT = 0.18; }
    if (e.type === 'sign') R.pulseT = 0.6;
    if (e.type === 'jump2') R.flipT = 0.35;
  }
  if (reduced()) return;
  const few = V.fewFx ? 3 : 1; // Calm mode: about a third of the bits
  for (const e of evs) {
    if (e.type === 'acorn' || e.type === 'flower') for (let i = 0; i < 6; i += few) R.parts.push({ x: e.x, y: e.y, vx: Math.cos(i) * 2, vy: 2 + Math.sin(i) * 2, t: 0.5, c: '#ffd23f' });
    if (e.type === 'bop') R.fx.push({ kind: 'poof', x: e.x, y: e.y + 0.7, t: 0 });
    if (e.type === 'land' && e.heavy) { for (let i = 0; i < 16; i += few) R.parts.push({ x: w.fox.x + (i % 2 ? 0.3 : -0.3), y: w.fox.y + 0.05, vx: (i % 2 ? 1 : -1) * (2.2 + (i >> 1) * 0.55), vy: 0.5 + (i % 3) * 0.3, t: 0.45, c: '#c98b5a' }); if (V.shake && !reduced()) R.shakeT = Math.max(R.shakeT || 0, 0.12); } // v0.8 W2: Jupiter THUD: a dust ring both ways + a small bump (Calm/reduced motion: no bump, fewer bits)
    else if (e.type === 'land' && e.moon) for (let i = 0; i < 8; i++) R.parts.push({ x: w.fox.x + (i - 3.5) * 0.12, y: w.fox.y + 0.05, vx: (i - 3.5) * 0.9, vy: 0.6 + (i % 3) * 0.35, t: 0.6, c: '#c9c4d6' }); // v0.8 W1b: a light Moon dust puff on landing (visual only, no sound)
    else if (e.type === 'land' && Math.abs(w.fox.vx) > 1) for (let i = 0; i < 3; i++) R.parts.push({ x: w.fox.x, y: w.fox.y + 0.1, vx: (i - 1) * 1.5, vy: 1, t: 0.3, c: '#d9c6a3' });
    if (e.type === 'right' || e.type === 'boss_bop') for (let i = 0; i < 14; i += few) R.parts.push({ x: w.fox.x, y: w.fox.y + 1, vx: Math.cos(i * 0.45) * 5, vy: Math.sin(i * 0.45) * 5 + 2, t: 0.8, c: ['#ffd23f', '#ff8fc8', '#7fd9ff', '#9be07a'][i % 4] });
    if (e.type === 'cloud_bounce') { R.cb = { x: e.x, t: 0 }; if (!reduced()) for (let i = 0; i < 8; i += few) R.parts.push({ x: e.x + (i - 3.5) * 0.3, y: e.y, vx: (i - 3.5) * 1.1, vy: 1.2, t: 0.45, c: '#c9d8f5' }); } // v0.8 W4b
    if (e.type === 'cloud_boost' && !reduced()) for (let i = 0; i < 10; i += few) R.parts.push({ x: w.fox.x, y: w.fox.y + 0.3, vx: Math.cos(i * 0.63) * 4, vy: Math.sin(i * 0.63) * 4 + 2, t: 0.6, c: '#ffd23f' });
    if (e.type === 'leaf_bounce') { R.lb = { x: e.x, t: 0 }; for (let i = 0; i < (e.n ? 6 : 14); i += few) R.parts.push({ x: e.x + (i % 7 - 3) * 0.3, y: C.LEAF.Y, vx: (i % 7 - 3) * 1.3, vy: 2.5 + (i % 4) * 0.8, t: 0.7, c: LEAFC[i % 5] }); } // v0.8 W5: leaves burst from the pile
    if (e.type === 'leaf_boost') for (let i = 0; i < 12; i += few) R.parts.push({ x: w.fox.x, y: w.fox.y + 0.3, vx: Math.cos(i * 0.52) * 4.5, vy: Math.sin(i * 0.52) * 4.5 + 2, t: 0.7, c: i % 2 ? '#ffd23f' : LEAFC[i % 5] });
    if (e.type === 'crater_bounce') { R.kb = { x: e.x, t: 0 }; if (!reduced()) for (let i = 0; i < 14; i += few) R.parts.push({ x: e.x + (i % 7 - 3) * 0.35, y: C.CRATER.Y, vx: (i % 7 - 3) * 1.5, vy: 2.5 + (i % 4) * 0.9, t: 0.8, c: i % 3 ? '#c9ccd8' : '#6ad7ff' }); } // v0.8 W13: moon dust bursts from the crater
    if (e.type === 'crater_boost' && !reduced()) for (let i = 0; i < 12; i += few) R.parts.push({ x: w.fox.x, y: w.fox.y + 0.3, vx: Math.cos(i * 0.52) * 4.5, vy: Math.sin(i * 0.52) * 4.5 + 2, t: 0.7, c: i % 2 ? '#ffd23f' : '#6ad7ff' });
    if (e.type === 'raft_splash') { R.rip = { x: e.x, t: 0 }; const big = Math.min(1, e.v / 12); for (let i = 0; i < 18; i += few) R.parts.push({ x: e.x + (i % 9 - 4) * 0.28, y: WATER_Y + 0.2, vx: (i % 9 - 4) * (1 + big), vy: 3 + (i % 4) * 0.9 + big * 2, t: 0.6, c: i % 3 ? '#bfefff' : '#ffffff' }); } // v0.8 W6: a splash and a ring
    if (e.type === 'cart_bump') for (let i = 0; i < 8; i += few) R.parts.push({ x: e.x + (i % 4 - 1.5) * 0.2, y: 0.3, vx: (i % 4 - 1.5) * 1.6, vy: 1.8 + (i % 3) * 0.6, t: 0.4, c: i % 2 ? '#a89a8c' : '#ffd23f' }); // v0.8 W8: a rock under the cart
    if (e.type === 'cannon_fire') for (let i = 0; i < 14; i += few) R.parts.push({ x: e.x + 0.4 + (i % 4) * 0.15, y: e.y + 0.6 + (i % 3) * 0.2, vx: 1 + (i % 5) * 0.9, vy: 2 + (i % 4) * 0.9, t: 0.6, c: i % 3 ? '#ffffff' : '#d9d0c0' }); // v0.8 W10: the 'fwoomp' smoke puff
    if (e.type === 'car_go' || e.type === 'car_end') for (let i = 0; i < 10; i += few) R.parts.push({ x: e.x + (i % 5 - 2) * 0.3, y: 0.3, vx: (i % 5 - 2) * 1.2, vy: 1.4 + (i % 3) * 0.5, t: 0.45, c: LEAFC[i % 5] }); // v0.8 W12: a puff of leaves at the stations
    if (e.type === 'ski_jump') { for (let i = 0; i < 16; i += few) R.parts.push({ x: e.x + (i % 4) * 0.2, y: 0.3 + (i % 3) * 0.2, vx: 2 + (i % 5) * 1.2, vy: 2 + (i % 4) * 1.1, t: 0.6, c: i % 2 ? '#ffffff' : '#bfe6ff' }); } // v0.8 W11: snow burst and a goggle flash
    if (e.type === 'ski_bump' || e.type === 'ski_land') for (let i = 0; i < (e.type === 'ski_land' ? 12 : 6); i += few) R.parts.push({ x: e.x + (i % 4 - 1.5) * 0.3, y: 0.2, vx: (i % 4 - 1.5) * 1.6, vy: 1.6 + (i % 3) * 0.6, t: 0.4, c: '#ffffff' });
    if (e.type === 'cannon_land') for (let i = 0; i < 8; i += few) R.parts.push({ x: e.x + (i % 4 - 1.5) * 0.3, y: 0.2, vx: (i % 4 - 1.5) * 1.5, vy: 1.6 + (i % 3) * 0.5, t: 0.4, c: '#f2d9a0' }); // sand
    if (e.type === 'lift_top') for (let i = 0; i < 10; i += few) R.parts.push({ x: e.x + (i % 5 - 2) * 0.25, y: e.y + 0.2, vx: (i % 5 - 2) * 1.4, vy: 1.5 + (i % 3) * 0.7, t: 0.45, c: i % 2 ? '#fff4d6' : '#e07a3f' }); // v0.8 W9: a puff at the top of a tube
    if (e.type === 'cart_end') for (let i = 0; i < 10; i += few) R.parts.push({ x: e.x + 0.9, y: 0.8, vx: 1 + (i % 5) * 0.8, vy: 2 + (i % 3), t: 0.5, c: i % 2 ? '#ffd23f' : '#e8434b' });
    if (e.type === 'ring_launch') { R.rb = { x: e.x, y: e.y, t: 0 }; for (let i = 0; i < 12; i += few) R.parts.push({ x: e.x + (i % 6 - 2.5) * 0.25, y: e.y + 0.1, vx: (i % 6 - 2.5) * 1.4, vy: 2.5 + (i % 3), t: 0.55, c: i % 2 ? '#ffd23f' : '#b07cff' }); } // v0.8 W7: a ring fires (a gold ring burst + sparks)
    if (e.type === 'leaf_kick') for (let i = 0; i < 9; i += few) R.parts.push({ x: e.x, y: 0.3, vx: e.dir * (2 + (i % 3)) + (i % 2 ? 0.6 : -0.6), vy: 2 + (i % 4) * 0.7, t: 0.6, c: LEAFC[i % 5] });
    if (e.type === 'jump2') for (let i = 0; i < 8; i += few) R.parts.push({ x: w.fox.x + (i - 3.5) * 0.15, y: w.fox.y, vx: (i - 3.5) * 0.8, vy: -1.5, t: 0.4, c: '#ffffff' });
    if (e.type === 'slide') for (let i = 0; i < 6; i += few) R.parts.push({ x: w.fox.x - w.fox.face * 0.4, y: w.fox.y + 0.1, vx: -w.fox.face * (1 + i * 0.4), vy: 1.5 + i * 0.3, t: 0.4, c: '#d9c6a3' });
    if (e.type === 'bubble_pop') R.fx.push({ kind: 'ring', x: w.fox.x, y: w.fox.y + 0.8, t: 0 });
  }
}
function drawEffects(g, dt) {
  for (const p of R.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 12 * (R.pg || 1) * dt; /* v0.8 W1: dust floats in low gravity */ g.globalAlpha = Math.max(0, Math.min(1, p.t * 3)); g.fillStyle = p.c; g.beginPath(); g.arc(sx(p.x), sy(p.y), 4, 0, 7); g.fill(); }
  g.globalAlpha = 1; R.parts = R.parts.filter((p) => p.t > 0);
  for (const e of R.fx) { e.t += dt; if (e.kind === 'poof') img(g, art(['fx', 'poof']), sx(e.x), sy(e.y), 1.8 * T * (0.6 + e.t), { alpha: Math.max(0, 1 - e.t / 0.6) }); else { g.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - e.t * 2)})`; g.lineWidth = 4; g.beginPath(); g.arc(sx(e.x), sy(e.y), 46 + e.t * 80, 0, 7); g.stroke(); } }
  R.fx = R.fx.filter((e) => e.t < 0.7);
}

function fence(g, x) {
  const X = sx(x), Y = sy(0);
  g.fillStyle = P.plank; g.strokeStyle = '#3a2116'; g.lineWidth = 3;
  for (const dx of [-14, 0, 14]) { rr(g, X + dx - 5, Y - 62, 10, 62, 3); g.fill(); g.stroke(); }
  for (const dy of [-48, -22]) { rr(g, X - 22, Y + dy, 44, 9, 3); g.fill(); g.stroke(); }
}
// ---- one frame ----
export function draw(g, w, dt, { ghostAt = null } = {}) {
  R.t += dt; R.dt = dt; R.flipT = Math.max(0, (R.flipT || 0) - dt); R.bossHit = Math.max(0, R.bossHit - dt); R.shakeT = Math.max(0, (R.shakeT || 0) - dt); R.flashT = Math.max(0, (R.flashT || 0) - dt); R.pulseT = Math.max(0, (R.pulseT || 0) - dt); P = WORLDS[w.lvl.world] || WORLDS.x2;
  const f = w.fox, L = w.lvl;
  // camera: Fox at 35% from the left, smooth; up when Fox is high (Spring Boots)
  const len = L.length || 20;
  // in front of an open bay the camera frames the whole bay (all 3 numbers and the vine door)
  const bayNear = w.bays.find((b) => b.state === 'ask' && f.x > b.x0 - 8 && f.x < b.curtain + 1);
  const want = bayNear ? Math.max(f.x - 15, Math.min(f.x - 3, bayNear.x0 - 2.5)) : f.x - 7;
  const tx = w.kind === 'boss' ? 0 : Math.max(0, Math.min(len - 20, want));
  const ty = Math.max(0, f.y - 5.5);
  const k = Math.min(1, dt * 6);
  R.cam.x += (tx - R.cam.x) * (Math.abs(tx - R.cam.x) > 8 ? 1 : k); R.cam.y += (ty - R.cam.y) * k;
  g.save();
  if (R.shakeT > 0) g.translate(Math.sin(R.t * 90) * 6 * (R.shakeT / 0.18), Math.cos(R.t * 77) * 4 * (R.shakeT / 0.18));
  background(g, w);
  if (w.leaves) fallingLeaves(g); // v0.8 W5: autumn leaves drift across the sky
  // focus moment: the background dims a little while a sum is asked
  const asking = w.bays.some((b) => b.state === 'ask' && sx(b.x0) < VW && sx(b.curtain) > 0) || !!(w.boss && w.boss.q && w.boss.phase === 'ask');
  R.dim += ((asking ? 1 : 0) - (R.dim || 0)) * Math.min(1, dt * 5);
  if (R.dim > 0.01) { g.fillStyle = `rgba(20,24,40,${(0.18 * R.dim).toFixed(3)})`; g.fillRect(-20, -20, VW + 40, VH + 40); }
  if (w.boss) { try { parade(g, w); } catch { /* never stop the game for a background picture */ } }
  // pits (soft leaf floors) between ground pieces
  const gr = L.ground.slice().sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < gr.length; i++) if (gr[i][0] > gr[i - 1][1]) { if (w.rafts) waterPit(g, gr[i - 1][1], gr[i][0]); else leafBed(g, gr[i - 1][1], gr[i][0]); } // v0.8 W6: lagoon water on the Island
  for (const s of gr) earth(g, s[0], s[1], s[2] ?? 0, -40);
  if (w.clouds) for (const s of gr) cloudGround(g, s[0], s[1], s[2] ?? 0); // v0.8 W4b: puffy cloud ground
  if (w.leaves) for (const s of gr) leafGround(g, s[0], s[1], s[2] ?? 0); // v0.8 W5: the leaf carpet
  for (const s of L.solids || []) { if ((s[3] ?? 0) > 0.5 && s[2] - s[3] < 1.2) lowBranch(g, s[0], s[1], s[2], s[3]); else if ((s[3] ?? 0) > 0.05 || s[2] - (s[3] ?? 0) <= 1.05) log(g, s[0], s[1], s[2], s[3] ?? 0); else earth(g, s[0], s[1], s[2], s[3] ?? 0); }
  if (w.moves && !w.movesOff && L.zones && C.PHYS[L.world] && C.PHYS[L.world].wind) windStreaks(g, w); // v0.8 W4: gust streaks (1 s warning, then the push); gone with Plain moves
  if (w.moves && !w.movesOff && L.zones && C.PHYS[L.world] && C.PHYS[L.world].grip) for (const z of L.zones) if (z.kind === 'ice') iceStrip(g, z); // v0.8 W3: ice (stripes and sparkles, not only colour); gone with Plain moves
  // v0.4: walls are invisible (v0.3 drew them as full-height green bars); the boss arena shows a short fence instead.
  if (L.fence) fence(g, L.fence);
  for (const m of L.mushrooms || []) mushroom(g, m[0]);
  if (R.cb) { R.cb.t += dt; if (R.cb.t > 0.35) R.cb = null; }
  if (R.kb) { R.kb.t += dt; if (R.kb.t > 0.3) R.kb = null; }
  if (R.lb) { R.lb.t += dt; if (R.lb.t > 0.3) R.lb = null; }
  if (w.leaves) for (const x of L.leaves.piles || []) { const bo = bounceOn(w, x); leafPile(g, x, bo, bo && R.lb && Math.abs(R.lb.x - x) < 0.1 ? 1 - R.lb.t / 0.3 : 0); } // v0.8 W5 leaf piles
  if (w.craters) { for (const x of L.craters.pads || []) { const bo = bounceOn(w, x); craterPad(g, x, bo, bo && R.kb && Math.abs(R.kb.x - x) < 0.1 ? 1 - R.kb.t / 0.3 : 0); } for (const [x0, x1, y] of L.craters.ledges || []) craterLedge(g, x0, x1, y); } // v0.8 W13 Moon craters + ledges
  if (w.rings) { const live = ringLive(w); for (const st of w.rings) { if (live && physK(w, st.pads[0][0]) > 0.5) for (let j = 0; j < 3; j++) ringPath(g, st.pads[j], st.pads[j + 1]); for (let j = 0; j < 3; j++) ringPad(g, st.pads[j][0], st.pads[j][1], live, j); } } // v0.8 W7 ring pads (+ flight paths)
  if (w.cars) { const live = carLive(w); for (const c of w.cars) carDraw(g, c, live && physK(w, c.x) > 0.5, w.fox.inCar); } // v0.8 W12 cable cars
  if (w.skis) { const live = skiLive(w); for (const s of w.skis) skiSlope(g, s, live && physK(w, s.x0) > 0.5); } // v0.8 W11 ski slopes
  if (w.cannons) { const live = cannonLive(w); for (const c of w.cannons) cannonDraw(g, c, live && physK(w, c.x) > 0.5, w.fox.inCannon === c); } // v0.8 W10 coconut cannons
  if (w.lifts) { const live = liftLive(w); for (const l of w.lifts) { liftTube(g, l, live && physK(w, l.x) > 0.5); liftPath(g, l); } } // v0.8 W9 lift tubes + high paths
  if (w.carts) { const live = cartLive(w); for (const c of w.carts) { cartRails(g, c); if (w.fox.cart !== c) cartBody(g, c, live); } } // v0.8 W8 mine carts (the one Fox rides is drawn after him)
  if (R.rb) { R.rb.t += dt; if (R.rb.t > 0.5) R.rb = null; else { const k = R.rb.t / 0.5; g.strokeStyle = `rgba(255,210,63,${(1 - k).toFixed(2)})`; g.lineWidth = 5; g.beginPath(); g.ellipse(sx(R.rb.x), sy(R.rb.y) - 3, 30 + k * 80, 8 + k * 16, 0, 0, Math.PI * 2); g.stroke(); } }
  if (R.rip) { R.rip.t += dt; if (R.rip.t > 0.6) R.rip = null; }
  if (w.rafts) { const live = raftLive(w); for (const r of w.rafts) raftDraw(g, r, live); for (let i = 1; i < gr.length; i++) if (gr[i][0] > gr[i - 1][1]) waterPit(g, gr[i - 1][1], gr[i][0], true); // v0.8 W6 rafts, then the see-through front water
    if (R.rip) { const k = R.rip.t / 0.6; g.strokeStyle = `rgba(255,255,255,${(1 - k).toFixed(2)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(sx(R.rip.x), sy(WATER_Y), 20 + k * 70, 5 + k * 10, 0, 0, Math.PI * 2); g.stroke(); } }
  for (const p of onewaysAt(w)) { if (p.num || p.leaf || p.crater || p.raft || p.lift) continue; /* v0.8 W13: craters and ledges are drawn by craterPad / craterLedge */ /* v0.8 W9: the lift path is drawn by liftPath */ /* v0.8 W5: leaf piles are drawn by leafPile */ if (p.cloud || (p.mover && w.clouds)) { const bo = p.bounce && bounceOn(w, (p.x0 + p.x1) / 2); cloudPlat(g, p.x0, p.x1, p.y, bo, bo && R.cb && Math.abs(R.cb.x - (p.x0 + p.x1) / 2) < 0.1 ? 1 - R.cb.t / 0.35 : 0); } else if (p.mover) leaf(g, p.x0, p.x1, p.y); else plank(g, p.x0, p.x1, p.y); } // v0.8 W4b: cloud platforms
  for (const p of w.tricks || []) trickProp(g, w, p); // v0.7d trick props (behind Fox, in front of the ground)
  if (L.checkpoint) flag(g, L.checkpoint, false);
  if (L.finish) flag(g, L.finish, true);
  for (const b of w.bays) {
    sign(g, b);
    if (sx(b.x0) > VW + 100 || sx(b.curtain) < -100) { continue; }
    if (b.q && b.q.typed) { padStone(g, b); curtain(g, b); continue; } // v0.7c: one wide pad stone (a plank bridge once it is answered)
    b.plats.forEach((cx, i) => {
      if (b.gone && b.gone.includes(i)) return; // v0.5a assist: only 2 platforms
      const sunk = b.sunk.includes(i);
      const val = b.q && b.state !== 'next' ? b.q.choices[i] : null; // v0.6: blank stones for a moment before an 'Again!' question
      numPlat(g, cx - C.PLAT_W / 2, C.PLAT_Y + b.plY[i] - (sunk ? 0.8 : 0), val, { glow: b.glow === i, ok: b.state === 'done' && b.q && i === b.q.correctIndex, fade: sunk ? 0.45 : 1, pulse: b.state === 'ask' ? R.pulseT / 0.6 : 0, flash: b.state === 'done' && b.q && i === b.q.correctIndex ? R.flashT / 0.35 : 0 });
    });
    curtain(g, b);
    if (b.q && b.q.again && b.state === 'ask') againTag(g, b.plats[1], C.PLAT_Y + 3.1);
  }
  if (w.boss) {
    boss(g, w);
    const B = w.boss;
    if (B.q && B.phase === 'ask') bossPlats(w).forEach((p, i) => { if (B.gone && B.gone.includes(i)) return; const sunk = B.sunk.includes(i); numPlat(g, p.x0, C.PLAT_Y + B.plY[i] - (sunk ? 0.8 : 0), B.q.choices[i], { glow: B.glow === i, fade: sunk ? 0.45 : 1, pulse: R.pulseT / 0.6 }); });
  }
  for (const p of w.pickups) { if (p.got) continue; if (sx(p.x) < -30 || sx(p.x) > VW + 30) continue; if (p.kind === 'acorn') acorn(g, p.x, p.y + Math.sin(R.t * 3 + p.x) * 0.06); else if (p.kind === 'part') shuttlePart(g, p, w); else if (p.kind === 'flower') flower(g, p.x, p.y); else bubble(g, p); }
  for (const m of w.mons) monster(g, m);
  ghost(g, ghostAt);
  fox(g, w, dt);
  if (w.cars && w.fox.inCar) carCabin(g, w.fox.inCar.cx, w.fox.inCar.cy, true); // v0.8 W12: the cabin's lower front over Fox's legs
  if (w.carts && w.fox.cart) cartBody(g, w.fox.cart, true); // v0.8 W8: the cart's front over Fox's legs
  drawEffects(g, dt);
  g.restore();
}
// A still icon for menus (How to play, HUD power ring)
export function iconCanvas(kind, size = 56) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.scale(2, 2);
  if (kind === 'boots' || kind === 'bubble') powerIcon(g, kind, size / 2, size / 2, size / 36);
  c.className = 'icv'; c.style.width = c.style.height = size + 'px'; return c;
}
export function foxCanvas(poseName = 'idle', size = 120, face = 'happy', looks = V.looks) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.scale(2, 2);
  g.translate(size / 2, size * 0.95); const s = size / 130; g.scale(s, s); if (rigReady()) drawFox(g, poseOf(poseName), { face, looks });
  c.className = 'foxcv'; c.style.width = c.style.height = size + 'px'; return c;
}
