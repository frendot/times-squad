// Drawing the side-scroller (spec 10): 960 x 540 logical view, letterboxed; 1 T = 48 px. Numbers are always drawn as text.
import { CONFIG as C } from './config.js';
import { art, heroStrip, heroArtState, onHeroArt, preloadHero } from './artpack.js';
import { tintPalette, DEFAULT_GEAR } from './gear.js';
import { drawFox, runPose, poseOf, blend, rigReady, rigKeys } from './puppet.js';
import { lineK, hookXY, hookAim, zipHandle, zipCableY, cartRailY, slabsOf, pileCrates, facOn, beltV, pressBot, cityLive, cityCabins, onewaysAt, bossPlats, gustNow, bounceOn, raftLive, ringLive, portalLive, portalBay, blasterLive, blastSpots, cartLive, liftLive, cannonLive, cannonArc, skiLive, skiArc, carLive, carArc, physK, snowLive, snowDrop, snowSlope, plugOpen, blastTarget, blastBayBlocked , pikeState } from './sim.js';
import { WORLDS, BOSSES } from './levels.js';
import { fx, t, qPromptShort } from './ui.js';
import { trickFor, BOSS_SCALE, BOSS_LIFT } from './tricks.js';

export const VW = 960, VH = 540, T = 48;
const GY = VH - 96; // screen y of the ground top when the camera is low
let P = WORLDS.x2; // the current world's ground and platform colours
// v0.9 S3: per-world look for solids (and, on Saturn, for ground / props / pits). Forest world (x2 Spring Meadow; v0.9 W9a: x9 is Night City now, look 'city')
// keep the wooden log and the leafy low branch exactly. Every other world has its own pieces, so none of them reuse the forest art.
export const LOOK = { x2: 'forest', x9: 'city', x10: 'island', x5: 'moon', x3: 'cloud', x4: 'canyon', x6: 'tech', x8: 'snow', x7: 'factory', rb: 'rainbow' }; // v0.9 S3: per-world solid art (forest keeps wood)
export const slideTipKey = (wd) => { const look = LOOK[wd] || 'forest'; return look === 'forest' ? 'slide' : 'slide_' + look; }; // v0.9 S3: per-world slide tip; seen flag stays tips.slide
let WLOOK = 'forest';
const SC0 = { ink: '#1d2433', frame: '#3b4252', frame2: '#545d70', suit: '#c9d1de', teal: '#37e6ff', teal2: '#9bffea', violet: '#9b6bff', rock: '#5a5470', rock2: '#76708c' };
let SC = SC0; // v0.9 W8a: swapped to SC_SNOW in Snow Land (the same no-wood props in steel, ice and orange)
const R = { camE: 0, eK: 0, bossHit: 0, paradeT: 0, cam: { x: 0, y: 0 }, phase: 0, idleT: 0, parts: [], blinkT: 3, t: 0, poseK: 0, last: null, fx: [] };
// v0.5a: Calm mode view flags, the right-answer shake and platform flash, and the focus moment (dim + pulse) at each sign
const V = { shake: true, fewFx: false, looks: [], outfit: null, hero: 'fox', gear: { ...DEFAULT_GEAR } }; // v0.8 W1: outfit = the world outfit Fox wears (null: none) // v0.6b: looks = the Squad fuel looks the player wears
export function setView(o) { Object.assign(V, o); }
export const lastGhostAlpha = () => R.ghostAlpha || 0;
export const viewOf = () => ({ ...V });
export const viewCam = () => ({ x: R.cam.x, y: R.cam.y }); // W7b fix 2: the camera (tests: where the pile drop zone is on screen)
export const warnBoxes = () => (R.warn || []).map((b) => ({ ...b })); // v0.9 W2a: the warnings on screen (game px): the tip never covers one
export const foxBox = () => (R.foxBox ? { ...R.foxBox } : null); // v0.8 W6: Fox's box on screen in game px (960 x 540) // v0.8 W1: read-only copy (tests)
export function resetView(w) { R.shakeT = 0; R.flashT = 0; R.pulseT = 0; R.dim = 0; R.paradeOn = false; R.paradeDone = false; R.paradeT = 0; R.bossHit = 0; R.camE = 0; R.eK = 0; R.cam.x = Math.max(0, w.fox.x - 7); R.cam.y = 0; R.parts = []; R.fx = []; R.phase = 0; }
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
    const h = P.bg === 'spring' ? 150 : Math.max(60, Math.min(150, mid.h * 0.6)), wd = (mid.w / mid.h) * h, off = (R.cam.x * T * 0.35) % wd, y = sy(0) - h + 24 + R.cam.y * T * 0.6 - (SNW ? R.eK * T : 0);
    g.save(); g.globalAlpha = 0.8; for (let x = -off; x < VW; x += wd) g.drawImage(mid.img, x, y, wd, h); g.restore();
  }
}
function leafBed(g, x0, x1) {
  if (WLOOK === 'tech') return spacePit(g, x0, x1);
  if (WLOOK === 'city') return cityPit(g, x0, x1); // v0.9 W9a
  if (WLOOK === 'factory') return moltenPit(g, x0, x1); // v0.9 W7a
  const a = sx(x0), b = sx(x1), y = sy(-1.15);
  if (b < -20 || a > VW + 20) return;
  g.fillStyle = P.dot; g.fillRect(a, y + 10, b - a, VH - y);
  for (let x = a + 6, i = 0; x < b - 4; x += 13, i++) { g.beginPath(); g.ellipse(x, y + 8 + (i % 3) * 4, 10, 6, (i % 5) * 0.6, 0, Math.PI * 2); g.fillStyle = P.bed[i % 4]; g.fill(); }
}
function earth(g, x0, x1, top, bot) {
  if (WLOOK === 'tech') return techGround(g, x0, x1, top, bot);
  if (WLOOK === 'city') return cityRoof(g, x0, x1, top, bot); // v0.9 W9a
  if (WLOOK === 'factory') return facFloor(g, x0, x1, top, bot); // v0.9 W7a
  const a = sx(x0), b = sx(x1), y = sy(top), yb = bot <= -10 ? VH + 10 : sy(bot);
  if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, yb - y, 10); outlineFill(g, P.dirt);
  g.fillStyle = P.dot; for (let x = a + 14; x < b - 10; x += 34) for (let yy = y + 30; yy < Math.min(yb - 8, VH); yy += 30) { g.beginPath(); g.arc(x + ((yy / 30) % 2) * 12, yy, 4, 0, 7); g.fill(); }
  rr(g, a - 3, y - 4, b - a + 6, 16, 8); outlineFill(g, P.grass);
  g.fillStyle = P.grass2; g.fillRect(a + 4, y - 1, b - a - 8, 4);
}
// v1.6.0: sculptural continuous terrain — joins touching L.ground segments of varied heights with beveled slopes, layered earth/rock strata, and continuous grass/surface cap down to the bottom of the screen.
function sculptTerrain(g, gr) {
  if (!gr.length) return;
  // Group touching ground segments (gap <= 0.05 T) into continuous landscape runs
  const runs = [];
  for (const s of gr) {
    const last = runs[runs.length - 1];
    if (last && Math.abs(s[0] - last[last.length - 1][1]) <= 0.05) last.push(s);
    else runs.push([s]);
  }
  for (const run of runs) {
    // Single flat segment or special tech/city/factory worlds: keep world-native earth() for flat runs, or sculpt stepped runs
    const varied = run.length > 1 && run.some((s) => Math.abs((s[2] ?? 0) - (run[0][2] ?? 0)) > 0.02);
    if (!varied || WLOOK === 'tech' || WLOOK === 'city' || WLOOK === 'factory') {
      for (const s of run) earth(g, s[0], s[1], s[2] ?? 0, -40);
      continue;
    }
    const xStart = run[0][0], xEnd = run[run.length - 1][1];
    const a0 = sx(xStart), b0 = sx(xEnd);
    if (b0 < -60 || a0 > VW + 60) continue;
    // Build top contour points with gentle beveled slopes (0.45 T bevel) at height transitions
    const pts = [];
    for (let i = 0; i < run.length; i++) {
      const s = run[i], x0 = s[0], x1 = s[1], y = s[2] ?? 0;
      const prevY = i > 0 ? (run[i - 1][2] ?? 0) : y;
      const nextY = i < run.length - 1 ? (run[i + 1][2] ?? 0) : y;
      const bevL = i > 0 && Math.abs(y - prevY) > 0.02 ? Math.min(0.45, (x1 - x0) * 0.25) : 0;
      const bevR = i < run.length - 1 && Math.abs(y - nextY) > 0.02 ? Math.min(0.45, (x1 - x0) * 0.25) : 0;
      if (i === 0) pts.push([sx(x0), sy(y)]);
      else if (bevL > 0) pts.push([sx(x0 + bevL), sy(y)]);
      else pts.push([sx(x0), sy(y)]);
      if (i === run.length - 1) pts.push([sx(x1), sy(y)]);
      else if (bevR > 0) pts.push([sx(x1 - bevR), sy(y)]);
    }
    // 1. Full earth/rock fill all the way down to bottom of screen
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0], VH + 14);
    for (const [px, py] of pts) g.lineTo(px, py);
    g.lineTo(pts[pts.length - 1][0], VH + 14);
    g.closePath();
    outlineFill(g, P.dirt);
    // Clip to earth interior for rock strata & pebble dots
    g.clip();
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.beginPath();
    g.moveTo(pts[0][0], VH + 14);
    for (const [px, py] of pts) g.lineTo(px, py + 44);
    g.lineTo(pts[pts.length - 1][0], VH + 14);
    g.closePath();
    g.fill();
    g.fillStyle = P.dot;
    const minY = Math.min(...pts.map((p) => p[1]));
    for (let x = Math.max(-20, a0 + 14); x < Math.min(VW + 20, b0 - 10); x += 34) {
      for (let yy = minY + 30; yy < VH + 6; yy += 30) {
        g.beginPath(); g.arc(x + ((Math.floor(yy / 30)) % 2) * 12, yy, 4, 0, 7); g.fill();
      }
    }
    g.restore();
    // 2. Continuous grass / surface cap following the sculpted contour
    g.save();
    g.beginPath();
    g.moveTo(pts[0][0] - 3, pts[0][1] - 4);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + (i === pts.length - 1 ? 3 : 0), pts[i][1] - 4);
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0] + (i === pts.length - 1 ? 3 : i === 0 ? -3 : 0), pts[i][1] + 12);
    g.closePath();
    outlineFill(g, P.grass);
    g.strokeStyle = P.grass2; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < pts.length; i++) { if (!i) g.moveTo(pts[i][0] + 2, pts[i][1]); else g.lineTo(pts[i][0] - (i === pts.length - 1 ? 2 : 0), pts[i][1]); }
    g.stroke();
    g.restore();
  }
}
// v0.8 W4b Cloud Land clouds (Mario-style): puffy white tops on the ground, floating cloud platforms, and springy bounce clouds (a spring under them,
// up arrows on them, a squash when Fox bounces). Drawn when lvl.clouds is in play (w.clouds); a bounce cloud looks like a plain cloud when it does not bounce.
function puffs(g, pts, fill, out, lw = 7) { // pts: [x, y, r] in screen px; outline first, then fill, so only the outer edge shows
  g.beginPath(); for (const [x, y, r] of pts) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.strokeStyle = out; g.lineWidth = lw; g.stroke(); g.fillStyle = fill; g.fill(); }
function cloudGround(g, x0, x1, top) {
  const a = sx(x0), b = sx(x1), y = sy(top); if (b < -40 || a > VW + 40) return; const pts = [];
  for (let x = a + 10, i = 0; x < b - 6; x += 22, i++) pts.push([x, y + 4 - (i % 3) * 2, 13 + ((i * 7) % 3) * 2]);
  if (pts.length) { pts.push([b - 10, y + 4, 13]); puffs(g, pts, '#ffffff', '#5a7cb5', 7); g.fillStyle = '#ffffff'; g.fillRect(a + 4, y + 2, b - a - 8, 13); g.fillStyle = '#cfe2ff'; g.fillRect(a + 4, y + 13, b - a - 8, 6); g.fillStyle = '#eef6ff'; for (let x = a + 16; x < b - 14; x += 44) { g.beginPath(); g.arc(x, y - 3, 6, Math.PI * 1.1, Math.PI * 1.9); g.fill(); } }
}
function cloudPlat(g, x0, x1, y, bounce = false, squash = 0) {
  const a = sx(x0), b = sx(x1), yy = sy(y); if (b < -60 || a > VW + 60) return;
  if (bounce) { const gy = sy(0), top = yy + 14; g.strokeStyle = '#3a2116'; g.lineWidth = 4; g.beginPath(); const n = 5, m = (a + b) / 2; for (let i = 0; i <= n; i++) { const yk = top + (gy - top) * i / n; g.lineTo(m + (i % 2 ? 12 : -12), yk); } g.stroke(); g.strokeStyle = '#ff8fc8'; g.lineWidth = 2; g.stroke(); }
  g.save(); g.translate(0, yy + 16); g.scale(1, 1 - 0.38 * squash); g.translate(0, -(yy + 16));
  const pts = [], w2 = b - a; for (let i = 0; i < Math.max(3, Math.round(w2 / 20)); i++) { const t = (i + 0.5) / Math.max(3, Math.round(w2 / 20)); pts.push([a + w2 * t, yy + 4 - Math.sin(t * Math.PI) * 6, 12 + Math.sin(t * Math.PI) * 5]); }
  pts.push([a + 6, yy + 10, 9], [b - 6, yy + 10, 9]); puffs(g, pts, bounce ? '#ffd6ec' : '#ffffff', bounce ? '#b24f86' : '#7d8fb8', 6);
  g.fillStyle = bounce ? '#ffd6ec' : '#ffffff'; g.fillRect(a + 6, yy + 4, w2 - 12, 12); g.fillStyle = bounce ? '#f2a5ce' : '#cfe2ff'; g.fillRect(a + 8, yy + 13, w2 - 16, 4);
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

// ---- v0.9 S3 per-world solids (a look lookup) + Saturn tech props (style B: graphite, teal lights, no wood, no leaves, no grass) ----
function worldSolid(g, s) {
  const x0 = s[0], x1 = s[1], top = s[2], bot = s[3] ?? 0;
  const low = bot > 0.5 && top - bot < 1.2, step = bot > 0.05 || top - bot <= 1.05;
  if (!step) return earth(g, x0, x1, top, bot);
  if (low) return (SOLID_LOW[WLOOK] || lowBranch)(g, x0, x1, top, bot);
  return (SOLID_STEP[WLOOK] || log)(g, x0, x1, top, bot);
}
function techGround(g, x0, x1, top, bot) { // dark rock with a teal light strip on the lip (no grass)
  const a = sx(x0), b = sx(x1), y = sy(top), yb = bot <= -10 ? VH + 10 : sy(bot);
  if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, yb - y, 8); outlineFill(g, SC.frame, SC.ink, 4);
  g.fillStyle = '#2f3544'; for (let x = a + 14; x < b - 10; x += 34) for (let yy = y + 28; yy < Math.min(yb - 8, VH); yy += 30) { g.beginPath(); g.arc(x + ((yy / 30) % 2) * 12, yy, 3, 0, 7); g.fill(); }
  rr(g, a - 2, y - 4, b - a + 4, 14, 6); outlineFill(g, SC.frame2, SC.ink, 3);
  g.fillStyle = SC.teal; g.fillRect(a + 8, y + 2, Math.max(0, b - a - 16), 3);
}
function techPad(g, x0, x1, top, bot) { // a metal hover-pad (the old wooden log)
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  if (b < -40 || a > VW + 40) return;
  if (bot > 0.05) { g.fillStyle = 'rgba(55,230,255,0.22)'; g.beginPath(); g.ellipse((a + b) / 2, yb + 6, (b - a) / 2 + 4, 7, 0, 0, 7); g.fill(); }
  rr(g, a, y, b - a, Math.max(8, yb - y), 8); outlineFill(g, SC.frame2, SC.ink, 3);
  g.fillStyle = SC.teal; g.fillRect(a + 6, y + 4, Math.max(0, b - a - 12), 3);
  g.fillStyle = '#8b93a6'; for (const x of [a + 8, b - 8]) { g.beginPath(); g.arc(x, (y + yb) / 2, 2.5, 0, 7); g.fill(); }
  g.strokeStyle = SC.ink; g.lineWidth = 2; g.beginPath(); g.moveTo((a + b) / 2, y + 6); g.lineTo((a + b) / 2, yb - 4); g.stroke();
}
function techGirder(g, x0, x1, top, bot) { // a low hanging girder on two pipes (the old leafy branch)
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  g.strokeStyle = SC.ink; g.lineWidth = 7; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); }
  g.strokeStyle = SC.frame2; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); }
  rr(g, a - 2, y, b - a + 4, Math.max(8, yb - y), 5); outlineFill(g, SC.frame, SC.ink, 3);
  g.fillStyle = SC.teal; g.fillRect(a + 4, y + 3, Math.max(0, b - a - 8), 3); g.fillRect(a + 4, yb - 8, Math.max(0, b - a - 8), 3);
}
function techPlank(g, x0, x1, y) { // a metal walk-slab (the old wood plank)
  const a = sx(x0), b = sx(x1), yy = sy(y); rr(g, a, yy - 2, b - a, 16, 6); outlineFill(g, SC.frame2, SC.ink, 3);
  g.fillStyle = SC.teal; g.fillRect(a + 6, yy + 4, Math.max(0, b - a - 12), 3);
  g.strokeStyle = SC.ink; g.lineWidth = 2; for (let x = a + 24; x < b - 8; x += 24) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 12); g.stroke(); }
}
function techCrystal(g, x) { // a small crystal beacon (the old red mushroom)
  const X = sx(x), Y = sy(0);
  rr(g, X - 8, Y - 18, 16, 20, 4); outlineFill(g, SC.frame, SC.ink, 3);
  g.beginPath(); g.moveTo(X, Y - 48); g.lineTo(X + 16, Y - 20); g.lineTo(X - 16, Y - 20); g.closePath(); outlineFill(g, '#9eefff', SC.ink, 3);
  g.beginPath(); g.moveTo(X, Y - 48); g.lineTo(X - 16, Y - 20); g.lineTo(X - 4, Y - 20); g.closePath(); g.fillStyle = '#37e6ff'; g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X - 2, Y - 42); g.lineTo(X - 4, Y - 26); g.stroke();
}
function techFlag(g, x, finish) {
  const X = sx(x), Y = sy(0); g.fillStyle = SC.frame; g.fillRect(X - 3, Y - 150, 6, 150);
  g.fillStyle = SC.teal; g.fillRect(X - 3, Y - 150, 6, 6);
  const wave = Math.sin(R.t * 4) * 4;
  g.beginPath(); g.moveTo(X + 3, Y - 148); g.quadraticCurveTo(X + 40, Y - 156 + wave, X + 70, Y - 140); g.lineTo(X + 70, Y - 100); g.quadraticCurveTo(X + 40, Y - 116 + wave, X + 3, Y - 106); g.closePath();
  if (finish) { g.save(); g.clip(); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : SC.frame; g.fillRect(X + 3 + i * 12, Y - 160 + j * 14, 12, 14); } g.restore(); g.strokeStyle = SC.ink; g.lineWidth = 3; g.stroke(); }
  else outlineFill(g, '#ffd23f', SC.ink, 3);
}

function drawSignEq(g, q, cx, cy, dark) {
  if (!q) { g.fillText('?', cx, cy); return; }
  if (q.form === 'mr' || q.form === 'ml') {
    const left = q.form === 'mr' ? `${q.shownA} · ` : '';
    const right = q.form === 'mr' ? ` = ${q.prod}` : ` · ${q.shownB} = ${q.prod}`;
    g.font = 'bold 26px system-ui, sans-serif';
    const wL = g.measureText(left).width, wR = g.measureText(right).width, bw = 30, bh = 32;
    const tot = wL + bw + wR, x0 = cx - tot / 2;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    if (left) g.fillText(left, x0, cy);
    const bx = x0 + wL, by = cy - bh / 2;
    g.save();
    rr(g, bx, by, bw, bh, 7);
    g.fillStyle = dark ? 'rgba(55, 230, 255, 0.18)' : 'rgba(255, 224, 102, 0.45)'; g.fill();
    g.strokeStyle = dark ? '#37e6ff' : '#d97706'; g.lineWidth = 3; g.stroke();
    g.fillStyle = dark ? '#7df9ff' : '#9a3412'; g.textAlign = 'center'; g.fillText('?', bx + bw / 2, cy + 1);
    g.restore();
    g.fillStyle = dark ? '#e8f7ff' : '#3a2116'; g.textAlign = 'left';
    g.fillText(right, bx + bw, cy);
    g.textAlign = 'center';
    return;
  }
  const txt = qPromptShort(q);
  g.font = txt.length > 7 ? 'bold 28px system-ui, sans-serif' : 'bold 34px system-ui, sans-serif';
  g.fillText(txt, cx, cy);
}

function techSign(g, b) {
  const X = sx(b.sign), Y = sy(0); if (X < -200 || X > VW + 200) return;
  g.fillStyle = SC.frame; g.fillRect(X - 5, Y - 110, 10, 110); g.fillStyle = SC.teal; g.fillRect(X - 5, Y - 110, 10, 5);
  const wd = b.q && (b.q.form === 'mr' || b.q.form === 'ml') ? 196 : 170, ht = b.q && b.q.dots ? 120 : 70;
  rr(g, X - wd / 2, Y - 110 - ht, wd, ht, 12); outlineFill(g, '#1c2230', SC.ink, 5);
  g.strokeStyle = SC.teal; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#e8f7ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  drawSignEq(g, b.q, X, Y - 110 - ht + 36, true);
  if (b.q && b.q.dots) dotsAt(g, b.q.a, b.q.b, X, Y - 110 - ht + 88, 140, 48);
}
function techCurtain(g, b) { // an energy gate (the old leafy vine curtain)
  const X = sx(b.curtain), top = sy(9), bot = sy(0), k = b.open, len = (bot - top) * (1 - k);
  if (X < -60 || X > VW + 60) return;
  rr(g, X - 6, top - 10, 36, 12, 4); outlineFill(g, SC.frame, SC.ink, 3);
  g.fillStyle = SC.teal; g.fillRect(X - 2, top - 6, 28, 3);
  for (let i = 0; i < 3; i++) {
    const x = X + 4 + i * 8;
    g.strokeStyle = i === 1 ? SC.violet : SC.teal; g.lineWidth = 5; g.globalAlpha = 0.85;
    g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + len); g.stroke();
  }
  g.globalAlpha = 1;
}
function techNumPlat(g, x0, y, value, { glow = false, ok = false, fade = 1, pulse = 0, flash = 0 } = {}) {
  const a = sx(x0), b = sx(x0 + C.PLAT_W), yy = sy(y);
  g.save(); g.globalAlpha *= fade;
  if (pulse > 0) { const k = 1 + 0.12 * Math.sin(Math.PI * Math.min(1, pulse)); const mx = (a + b) / 2; g.translate(mx, yy); g.scale(k, k); g.translate(-mx, -yy); }
  if (flash > 0) { g.shadowColor = '#ffffff'; g.shadowBlur = 40 * flash; }
  if (glow) { g.shadowColor = SC.teal2; g.shadowBlur = 24; }
  rr(g, a, yy - 4, b - a, 26, 10); outlineFill(g, flash > 0.3 ? '#ffffff' : ok ? '#9be07a' : SC.frame2, SC.ink, 4);
  g.fillStyle = SC.teal; g.fillRect(a + 8, yy + 6, b - a - 16, 3); g.shadowBlur = 0;
  rr(g, (a + b) / 2 - 38, yy - 64, 76, 50, 14); outlineFill(g, glow ? '#e8fff8' : '#ffffff', SC.ink, 4);
  g.strokeStyle = SC.teal; g.lineWidth = 2; g.stroke();
  g.fillStyle = SC.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  if (value !== null && value !== undefined) g.fillText(String(value), (a + b) / 2, yy - 38);
  g.restore();
}
function techPadStone(g, b) {
  const x0 = b.plats[0] - C.PLAT_W / 2, x1 = b.plats[b.plats.length - 1] + C.PLAT_W / 2, a = sx(x0), e = sx(x1), yy = sy(C.PLAT_Y);
  g.save();
  if (b.bridge) {
    const n = 7, wd = (e - a) / n;
    for (let i = 0; i < n; i++) { rr(g, a + i * wd + 2, yy - 4, wd - 4, 24, 6); outlineFill(g, i % 2 ? SC.frame : SC.frame2, SC.ink, 3); g.fillStyle = SC.teal; g.fillRect(a + i * wd + 8, yy + 6, wd - 16, 3); }
    g.fillStyle = '#e8f7ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 18px system-ui, sans-serif';
    const c = b.q.ans ?? b.q.c; for (let i = 0; i < n; i++) if (i % 2 === 1) g.fillText(String(c), a + (i + 0.5) * wd, yy + 8);
  } else {
    rr(g, a, yy - 4, e - a, 28, 12); outlineFill(g, SC.frame2, SC.ink, 4);
    g.fillStyle = SC.teal; g.fillRect(a + 10, yy + 8, e - a - 20, 3);
    const mx = (a + e) / 2; rr(g, mx - 34, yy - 66, 68, 54, 12); outlineFill(g, '#1c2230', SC.ink, 4);
    g.fillStyle = SC.teal; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { rr(g, mx - 25 + c * 17, yy - 59 + r * 14, 13, 10, 3); g.fill(); }
  }
  g.restore();
}
function techTrick(g, w, p) {
  const X = sx(p.x), base = sy(p.y || 0);
  if (X < -160 || X > VW + 160 || !p.q) return;
  const tr = trickFor(V.levelId ?? ((w.lvl && w.lvl.id) || ''), p.q, fx); if (!tr) return;
  const sc = p.boss ? BOSS_SCALE : 1, lift = p.boss ? BOSS_LIFT : 0;
  g.save(); g.translate(X, base); g.scale(sc, sc); g.translate(-X, -base);
  const W = 220, H = 150, top = base - 40 - lift - H;
  g.fillStyle = SC.frame; g.fillRect(X - W / 2 + 18, top + H - 4, 8, 44 + lift); g.fillRect(X + W / 2 - 26, top + H - 4, 8, 44 + lift);
  rr(g, X - W / 2, top, W, H, 14); outlineFill(g, '#1c2230', SC.ink, 4);
  g.strokeStyle = SC.teal; g.lineWidth = 2; g.stroke();
  const r = p.r || 0, groups = tr.rows, nG = groups.length, steps = tr.steps, nS = steps.length;
  const areaW = W - 24, areaH = 70, gap = 14, totC = groups.reduce((a, q) => a + q[1], 0) || 1;
  let gx = X - W / 2 + 12;
  groups.forEach(([rows, cols, part], j) => {
    const gw = (areaW - gap * (nG - 1)) * cols / totC, on = r >= (j + 0.5) / Math.max(1, nG) * 0.6;
    g.save(); g.globalAlpha *= on ? 1 : 0.18;
    const d = Math.min(gw / cols, areaH / rows, 12), rad = d * 0.38, cx = gx + gw / 2, cy = top + 12 + areaH / 2;
    for (let i = 0; i < rows; i++) for (let jj = 0; jj < cols; jj++) { g.beginPath(); g.arc(cx + (jj - (cols - 1) / 2) * d, cy + (i - (rows - 1) / 2) * d, rad, 0, 7); g.fillStyle = PART_COL[part] || PART_COL[0]; g.fill(); }
    g.restore();
    if (j < nG - 1) { g.fillStyle = '#e8f7ff'; g.font = 'bold 18px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tr.kind === 'nine' ? '−' : '+', gx + gw + gap / 2, cy); }
    gx += gw + gap;
  });
  if (tr.kind === 'turn') {
    const flip = Math.min(1, Math.max(0, (r - 0.2) / 0.4)), sc2 = Math.abs(Math.cos(flip * Math.PI)), txt = flip < 0.5 ? steps[0] : fx(p.q.b, p.q.a);
    g.save(); g.translate(X, top + 47); g.scale(1, Math.max(0.08, sc2)); rr(g, -70, -28, 140, 56, 10); outlineFill(g, '#1c2230', SC.ink, 4);
    g.fillStyle = '#e8f7ff'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 2); g.restore();
  }
  const shown = steps.filter((_, i) => r >= 0.6 + (i / nS) * 0.4 || (r >= 1 && i === nS - 1)).slice(tr.kind === 'turn' ? 1 : 0);
  if (shown.length) {
    const txt = shown.join('  '); let fs = 26; g.font = `bold ${fs}px system-ui, sans-serif`;
    while (g.measureText(txt).width > W - 20 && fs > 14) { fs -= 2; g.font = `bold ${fs}px system-ui, sans-serif`; }
    g.fillStyle = '#e8f7ff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, X, top + H - 30);
  }
  g.restore();
}
function spacePit(g, x0, x1) { // a starry drop (the old leaf-bed pit), only used in a non-lava gap
  const a = sx(x0), b = sx(x1), y = sy(-1.15); if (b < -20 || a > VW + 20) return;
  const gr = g.createLinearGradient(0, y, 0, VH); gr.addColorStop(0, '#2a2440'); gr.addColorStop(1, '#0e0c18');
  g.fillStyle = gr; g.fillRect(a, y, b - a, VH - y);
  g.fillStyle = '#ffffff'; for (let x = a + 8, i = 0; x < b - 4; x += 16, i++) { g.globalAlpha = 0.45 + (i % 3) * 0.2; g.beginPath(); g.arc(x, y + 14 + (i * 17 % 40), 1.4 + (i % 2), 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
// other worlds' step / low solids (not forest logs). Colours follow each world's own ground.
function islandBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 8); outlineFill(g, '#d9b46c', '#6a4a22', 3); g.fillStyle = '#c49a52'; for (let x = a + 12; x < b - 8; x += 22) { g.beginPath(); g.arc(x, (y + yb) / 2, 3, 0, 7); g.fill(); } }
function islandLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#6a4a22'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 5, y / 2, x, y + 2); g.stroke(); } rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#e9d18a', '#6a4a22', 3); }
function moonBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 10); outlineFill(g, '#a9adbd', '#4a4e5c', 3); g.fillStyle = '#7a7e8e'; for (const [dx, r] of [[0.3, 5], [0.7, 4]]) { g.beginPath(); g.arc(a + (b - a) * dx, (y + yb) / 2, r, 0, 7); g.fill(); } }
function moonLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#5f6373'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#c9ccd6', '#4a4e5c', 3); }
function cloudBlock(g, x0, x1, top, bot) { cloudPlat(g, x0, x1, top, false, 0); }
function cloudLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top); g.strokeStyle = '#7d8fb8'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } cloudPlat(g, x0, x1, top, false, 0); }
function canyonBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#c45a32', '#6a2a18', 3); g.strokeStyle = '#9a4a28'; g.lineWidth = 2; for (let yy = y + 8; yy < yb - 4; yy += 8) { g.beginPath(); g.moveTo(a + 4, yy); g.lineTo(b - 4, yy); g.stroke(); } }
function canyonLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#6a2a18'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } rr(g, a, y, b - a, yb - y, 5); outlineFill(g, '#e0a25a', '#6a2a18', 3); }
function snowBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 8); outlineFill(g, '#eef6ff', '#4f86ad', 3); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(a + 8, y + 6); g.lineTo(a + (b - a) * 0.45, y + 6); g.stroke(); }
function snowLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#4f86ad'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#ffffff', '#4f86ad', 3); }
function rockBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 8); outlineFill(g, '#c08a5a', '#6a4a28', 3); g.fillStyle = '#a87448'; for (let x = a + 14; x < b - 8; x += 26) { g.beginPath(); g.arc(x, (y + yb) / 2, 3, 0, 7); g.fill(); } }
function rockLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#6a4a28'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#f0d2a0', '#6a4a28', 3); }
function rainbowBlock(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); rr(g, a, y, b - a, yb - y, 8); const gr = g.createLinearGradient(a, y, b, y); for (const [k, c] of [[0, '#ff8a8a'], [0.33, '#ffd36b'], [0.66, '#8ae08a'], [1, '#8ab8ff']]) gr.addColorStop(k, c); outlineFill(g, gr, '#4a2a6a', 3); }
function rainbowLintel(g, x0, x1, top, bot) { const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); g.strokeStyle = '#4a2a6a'; g.lineWidth = 4; for (const x of [a + 10, b - 10]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); } rainbowBlock(g, x0, x1, top, bot); }
const SOLID_STEP = { forest: log, island: islandBlock, moon: moonBlock, cloud: cloudBlock, canyon: canyonBlock, tech: techPad, snow: snowBlock, city: cityBlock, factory: facBlock, rock: rockBlock, rainbow: rainbowBlock };
const SOLID_LOW = { forest: lowBranch, island: islandLintel, moon: moonLintel, cloud: cloudLintel, canyon: canyonLintel, tech: techGirder, snow: snowLintel, city: cityLintel, factory: facLintel, rock: rockLintel, rainbow: rainbowLintel };

function plank(g, x0, x1, y) { if (WLOOK === 'tech') return techPlank(g, x0, x1, y); const a = sx(x0), b = sx(x1), yy = sy(y); rr(g, a, yy - 2, b - a, 16, 6); outlineFill(g, P.plank); g.strokeStyle = P.plank2; g.lineWidth = 2; for (let x = a + 24; x < b - 8; x += 24) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 12); g.stroke(); } }
function leaf(g, x0, x1, y) { const a = sx(x0), b = sx(x1), yy = sy(y); g.beginPath(); g.moveTo(a - 6, yy + 4); g.quadraticCurveTo((a + b) / 2, yy - 14, b + 8, yy + 2); g.quadraticCurveTo((a + b) / 2, yy + 22, a - 6, yy + 4); outlineFill(g, P.leaf, '#24531d'); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(a, yy + 5); g.lineTo(b, yy + 3); g.stroke(); }
function mushroom(g, x) { if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techCrystal(g, x); const X = sx(x), Y = sy(0); rr(g, X - 9, Y - 20, 18, 22, 6); outlineFill(g, '#fff1dc'); g.beginPath(); g.ellipse(X, Y - 22, 30, 16, 0, Math.PI, 0); g.closePath(); outlineFill(g, '#e8433b'); g.fillStyle = '#fff'; for (const [dx, dy] of [[-14, -28], [2, -33], [16, -26]]) { g.beginPath(); g.arc(X + dx, Y + dy, 4, 0, 7); g.fill(); } }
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
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techFlag(g, x, finish);
  const X = sx(x), Y = sy(0); g.fillStyle = '#5a3a1e'; g.fillRect(X - 3, Y - 150, 6, 150);
  const wave = Math.sin(R.t * 4) * 4;
  g.beginPath(); g.moveTo(X + 3, Y - 148); g.quadraticCurveTo(X + 40, Y - 156 + wave, X + 70, Y - 140); g.lineTo(X + 70, Y - 100); g.quadraticCurveTo(X + 40, Y - 116 + wave, X + 3, Y - 106); g.closePath();
  if (finish) { g.save(); g.clip(); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#333'; g.fillRect(X + 3 + i * 12, Y - 160 + j * 14, 12, 14); } g.restore(); g.strokeStyle = '#333'; g.lineWidth = 3; g.stroke(); }
  else outlineFill(g, '#ffd23f');
}
// The sign before a bay: the sum as text; a new fact also shows its dot array.
function sign(g, b) {
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techSign(g, b);
  const X = sx(b.sign), Y = sy(0);
  if (X < -200 || X > VW + 200) return;
  g.fillStyle = '#6b4423'; g.fillRect(X - 5, Y - 110, 10, 110);
  const wd = b.q && (b.q.form === 'mr' || b.q.form === 'ml') ? 196 : 170, ht = b.q && b.q.dots ? 120 : 70;
  rr(g, X - wd / 2, Y - 110 - ht, wd, ht, 12); outlineFill(g, '#f3d9a4', '#5a3a1e', 5);
  g.fillStyle = '#3a2116'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  drawSignEq(g, b.q, X, Y - 110 - ht + 36, false);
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
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techTrick(g, w, p);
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
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techPadStone(g, b);
  const x0 = b.plats[0] - C.PLAT_W / 2, x1 = b.plats[b.plats.length - 1] + C.PLAT_W / 2, a = sx(x0), e = sx(x1), yy = sy(C.PLAT_Y);
  g.save();
  if (b.bridge) {
    const n = 7, wd = (e - a) / n;
    for (let i = 0; i < n; i++) { rr(g, a + i * wd + 2, yy - 4, wd - 4, 24, 6); outlineFill(g, i % 2 ? '#d9a55b' : '#e8b96e', '#4a3a2a', 3); }
    g.fillStyle = '#4a3a2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 18px system-ui, sans-serif';
    const c = b.q.ans ?? b.q.c; for (let i = 0; i < n; i++) if (i % 2 === 1) g.fillText(String(c), a + (i + 0.5) * wd, yy + 8);
  } else {
    rr(g, a, yy - 4, e - a, 28, 12); outlineFill(g, '#c9d6e8', '#4a3a2a', 4);
    const mx = (a + e) / 2; rr(g, mx - 34, yy - 66, 68, 54, 12); outlineFill(g, '#ffffff', '#4a3a2a', 4);
    g.fillStyle = '#4a3a2a'; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { rr(g, mx - 25 + c * 17, yy - 59 + r * 14, 13, 10, 3); g.fill(); }
  }
  g.restore();
}
// Answer platform: a flat stone with the number as text.
function numPlat(g, x0, y, value, { glow = false, ok = false, fade = 1, pulse = 0, flash = 0 } = {}) {
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techNumPlat(g, x0, y, value, { glow, ok, fade, pulse, flash });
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
  if (WLOOK === 'tech' || WLOOK === 'snow' || WLOOK === 'city' || WLOOK === 'factory') return techCurtain(g, b);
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
export const CITY_BAD = { pinecone: 'cone', cheese: 'tire', pine: 'cone' }; // v0.9 W9a (sim names stay, so release layouts are unchanged)
export const FAC_BAD = { storm: 'drone', moon: 'nut', pine: 'nut' }; // v0.9 W7a Robot Factory: Spark Drone and Hex Nut (the x5 Moon keeps bad_moon)
function badGuy(g, m, X, Y, bopped) {
  const name = (WLOOK === 'city' && CITY_BAD[m.bad]) || (WLOOK === 'factory' && FAC_BAD[m.bad]) || m.bad, mv = m.move || 'walk'; // v0.9 W9a: Night City reskins the old Alps bad guys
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
  if ((WLOOK === 'city' || WLOOK === 'factory') && m.type === 'pine' && badGuy(g, { ...m, bad: 'pine' }, X, Y, bopped)) return; // v0.9 W9a: no pinecones in Night City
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
// v0.9 BP1: cartoon dizzy stars orbiting above a defeated boss (static crown in reduced motion)
function drawDizzyStars(g, cx, cy, rx, t) {
  const n = 5, ry = rx * 0.28, red = reduced();
  g.save();
  g.strokeStyle = 'rgba(255,224,102,0.55)'; g.lineWidth = 2.5;
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (red ? 0 : t * 3.4);
    const sx0 = cx + Math.cos(a) * rx, sy0 = cy + Math.sin(a) * ry;
    const r = 7 + (Math.sin(a) > 0 ? 2.5 : 0);
    g.save(); g.translate(sx0, sy0); g.rotate(red ? 0 : t * 4 + i);
    g.fillStyle = i % 2 ? '#ffe066' : '#fff3b0'; g.strokeStyle = '#6b4200'; g.lineWidth = 1.8;
    g.beginPath();
    for (let j = 0; j < 10; j++) {
      const ang = (j * Math.PI) / 5 - Math.PI / 2, rad = j % 2 ? r * 0.45 : r;
      if (j === 0) g.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad); else g.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  g.restore();
}
// v0.9 BP1: Big Bolt — Robot Factory Boss (replaces Jumbo Jupiter when WORLD_MOVES is on; friendly mech who cheers in Rainbow)
function drawFactoryBoss(g, X, Y, hh, pose = 'idle', { rot = 0, sxs = 1, sys = 1, alpha = 1 } = {}) {
  const s = hh / 180;
  g.save(); g.globalAlpha *= alpha; g.translate(X, Y); g.rotate(rot); g.scale(sxs * s, sys * s);
  const ink = '#1e2736';
  // Hydraulic boots & legs
  g.fillStyle = '#3c4a5e'; g.strokeStyle = ink; g.lineWidth = 4;
  rr(g, -46, -28, 34, 28, 7); g.fill(); g.stroke();
  rr(g, 12, -28, 34, 28, 7); g.fill(); g.stroke();
  // Torso (steel-teal factory chassis)
  rr(g, -58, -118, 116, 94, 16); outlineFill(g, '#2f8f9d', ink, 4);
  // Hazard stripe belt
  g.fillStyle = '#f5c23b'; g.fillRect(-52, -40, 104, 12);
  g.fillStyle = ink; for (let i = -48; i < 46; i += 18) g.fillRect(i, -40, 8, 12);
  // Chest monitor plate (belly sum area)
  rr(g, -42, -96, 84, 48, 10); outlineFill(g, '#182433', '#37e6ff', 3);
  // Hydraulic press arms
  const armY = pose === 'move' ? -136 : pose === 'friendly' ? -128 : -96;
  const armR = pose === 'move' ? -0.35 : pose === 'friendly' ? -0.55 : 0.12;
  for (const side of [-1, 1]) {
    g.save(); g.translate(side * 66, armY + 18); g.rotate(side * armR);
    rr(g, -14, -22, 28, 46, 8); outlineFill(g, '#4f6278', ink, 4);
    rr(g, -18, 16, 36, 22, 6); outlineFill(g, '#f5c23b', ink, 3.5);
    g.restore();
  }
  // Head + hex-bolt crown + antenna
  rr(g, -40, -166, 80, 52, 12); outlineFill(g, '#3da8b8', ink, 4);
  rr(g, -16, -180, 32, 16, 4); outlineFill(g, '#f5c23b', ink, 3.5);
  g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -180); g.lineTo(0, -196); g.stroke();
  g.fillStyle = pose === 'friendly' ? '#ffe066' : '#37e6ff'; g.beginPath(); g.arc(0, -198, 7, 0, Math.PI * 2); g.fill(); g.stroke();
  // Glowing visor & expression
  rr(g, -30, -154, 60, 26, 7); outlineFill(g, '#121c29', '#37e6ff', 2.5);
  g.strokeStyle = pose === 'friendly' ? '#ffe066' : '#37e6ff'; g.fillStyle = g.strokeStyle; g.lineWidth = 3.5;
  if (pose === 'friendly') {
    for (const ex of [-13, 13]) { g.beginPath(); g.arc(ex, -138, 7, Math.PI, 0); g.stroke(); }
  } else if (pose === 'bopped') {
    for (const ex of [-13, 13]) { g.beginPath(); g.moveTo(ex - 6, -145); g.lineTo(ex + 6, -135); g.moveTo(ex + 6, -145); g.lineTo(ex - 6, -135); g.stroke(); }
  } else {
    for (const ex of [-13, 13]) { g.beginPath(); g.arc(ex, -141, 6, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
}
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
  // v0.9 BP1: cooler confident ready-stance breathing + warning lean when WORLD_MOVES is on
  if (C.WORLD_MOVES && !reduced() && !A && B.phase !== 'win') {
    const br = Math.sin(R.t * 3.4); sxs *= 1 + br * 0.025; sys *= 1 - br * 0.025;
  }
  if (C.WORLD_MOVES && A && A.t < C.ATTACK_WARN_S) { rot = -0.05; }
  if (R.bossHit > 0 && B.phase !== 'win') { pose = 'bopped'; sys = 1; rot = 0; dy = 0; }
  if (B.phase === 'win') {
    pose = 'friendly'; const k = B.winT || 0;
    if (C.WORLD_MOVES) { rot = reduced() ? 0 : Math.sin(k * 9) * 0.08 * Math.max(0, 1 - k / 2.6); dy = Math.max(0, Math.sin(k * 5) * T * 0.22 * Math.max(0, 1 - k / 2.4)); }
    else dy = Math.abs(Math.sin(k * 6)) * T * 0.4 * Math.max(0, 1 - k / 2.5);
  }
  const a = bossSprite(wd, pose), facBoss = C.WORLD_MOVES && wd === 'x7' && !a, hh = pose === 'bopped' ? h * 0.72 : h, Y = sy(0) - dy;
  let X = sx(L.bossX) + dx;
  if (!facBoss && a) X = Math.min(X, VW - 6 - (a.w / a.h) * hh * sxs * (1 - a.ax)); // keep wide bosses inside the view
  // v1.4.0-d: Boss Phase-Shift Overdrive visual aura/surge + object-only wall switch target
  if (B.overdrive && B.phase !== 'win') {
    const pulse = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(R.t * 10);
    const surge = B.phase === 'overdrive';
    if (surge && !reduced()) dx += Math.sin(R.t * 48) * 5;
    g.save();
    const gr = g.createRadialGradient(X, Y - hh * 0.45, hh * 0.12, X, Y - hh * 0.45, hh * (surge ? 0.92 : 0.72));
    gr.addColorStop(0, 'rgba(255, 210, 63, ' + (surge ? 0.48 : 0.24 + pulse * 0.14) + ')');
    gr.addColorStop(0.55, 'rgba(255, 92, 56, ' + (surge ? 0.34 : 0.16 + pulse * 0.1) + ')');
    gr.addColorStop(1, 'rgba(255, 92, 56, 0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(X, Y - hh * 0.45, hh * (surge ? 0.92 : 0.72), 0, Math.PI * 2); g.fill();
    g.strokeStyle = surge ? '#ffd23f' : BT.tint;
    g.lineWidth = surge ? 5 : 3;
    g.globalAlpha = surge ? 0.9 : 0.5 + pulse * 0.3;
    g.beginPath(); g.ellipse(X, sy(0) + 2, hh * (0.52 + pulse * 0.08), 16, 0, 0, Math.PI * 2); g.stroke();
    if (!reduced()) {
      for (let i = 0; i < 6; i++) {
        const ang = R.t * 2.6 + i * (Math.PI / 3);
        const rx = X + Math.cos(ang) * hh * 0.46;
        const ry = Y - hh * (0.2 + ((R.t * 0.7 + i * 0.19) % 0.85));
        g.fillStyle = i % 2 ? '#ffd23f' : '#37e6ff';
        g.beginPath(); g.arc(rx, ry, surge ? 5 : 3.5, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
  if (B.wallSwitch && B.phase !== 'win') {
    const sw = B.wallSwitch, swx = sx(sw.x), swy = sy(sw.y), hit = !!sw.hit;
    g.save();
    g.fillStyle = '#334155'; g.strokeStyle = '#0f172a'; g.lineWidth = 2.5;
    g.beginPath(); g.roundRect(swx - 16, swy - 18, 32, 36, 8); g.fill(); g.stroke();
    const p2 = reduced() ? 0.5 : 0.5 + 0.5 * Math.sin(R.t * 8);
    g.fillStyle = hit ? '#4ade80' : '#37e6ff';
    g.beginPath(); g.arc(swx, swy, hit ? 9 : 9 + p2 * 2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = hit ? '#166534' : '#ffd23f'; g.lineWidth = 2.5; g.stroke();
    if (!hit) {
      g.strokeStyle = 'rgba(55, 230, 255, ' + (0.35 + p2 * 0.45) + ')';
      g.lineWidth = 2.5;
      g.beginPath(); g.arc(swx, swy, 17 + p2 * 5, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = '#0f172a'; g.font = '900 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(hit ? '✓' : '⚡', swx, swy + 1);
    g.restore();
  }
  if (C.WORLD_MOVES) {
    g.save(); g.fillStyle = 'rgba(18,24,40,0.28)'; g.beginPath(); g.ellipse(X, sy(0) + 4, hh * 0.42, 11, 0, 0, 7); g.fill();
    if (A && A.t < C.ATTACK_WARN_S) { g.strokeStyle = BT.tint; g.lineWidth = 4; g.globalAlpha = 0.65; g.beginPath(); g.ellipse(X, sy(0) + 2, hh * 0.48 + Math.sin(A.t * 18) * 6, 15, 0, 0, 7); g.stroke(); }
    g.restore();
  }
  if (facBoss) drawFactoryBoss(g, X, Y, hh, pose, { rot, sxs, sys, alpha });
  else if (!img(g, a, X, Y, hh, { rot, sxs, sys, alpha })) { g.beginPath(); g.arc(X, sy(h / T / 2), h / 2, 0, 7); outlineFill(g, BT.tint); }
  // v0.9 BP1: dizzy-stars defeated ending above boss head
  if (C.WORLD_MOVES && B.phase === 'win') drawDizzyStars(g, X, Y - hh * (facBoss ? 1.06 : 0.96), hh * 0.36, B.winT || 0);
  // the sum on the belly (idle and move poses only), always as text on a soft light patch so it is easy to read
  if (B.q && B.phase === 'ask' && (facBoss || a) && pose !== 'bopped') {
    const [bx, by, bw, bh] = bossBelly(wd), wpx = facBoss ? hh * 0.9 : (a.w / a.h) * hh;
    const cx = facBoss ? X : X + (bx - a.ax) * wpx * sxs, cy = facBoss ? Y - hh * 0.40 : Y + (by - a.ay) * hh * sys, ew = Math.max(96, bw * wpx), eh = Math.max(40, bh * hh);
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
  // v0.9 BP1: signature world-move attack VFX per boss
  if (look === 'vinezip') {
    const sw = Math.sin(k * 5.2) * 5.5;
    g.strokeStyle = '#3f9d3a'; g.lineWidth = 8; g.beginPath(); g.moveTo(sx(bx - 4), top); g.quadraticCurveTo(sx(bx - 5 + sw), sy(3.6), sx(bx - 7 + sw * 1.3), sy(1.2)); g.stroke();
    g.fillStyle = '#7bd957'; g.beginPath(); g.arc(sx(bx - 7 + sw * 1.3), sy(1.2), 14, 0, 7); g.fill();
  } else if (look === 'cocoshots') {
    for (let i = 0; i < 2; i++) { const t0 = k - i * 0.28; if (t0 < 0) continue; const x = bx - 1.2 - t0 * 8.5, y = Math.max(0.5, Math.sin(Math.min(1, t0 * 1.1) * Math.PI) * 4.2 + 0.5);
      if (x < -1) continue; g.fillStyle = '#7a4b22'; g.strokeStyle = '#2b1a0c'; g.lineWidth = 3; g.beginPath(); g.arc(sx(x), sy(y), 18, 0, 7); g.fill(); g.stroke(); }
  } else if (look === 'floatstomp') {
    const rr0 = 36 + k * 240; g.strokeStyle = '#d7e3ff'; g.lineWidth = 7; g.globalAlpha = Math.max(0, 1 - k / 1.1);
    g.beginPath(); g.ellipse(sx(bx), sy(0.25), rr0, rr0 * 0.28, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
  } else if (look === 'gustburst') {
    g.strokeStyle = '#dff2ff'; g.lineWidth = 5;
    for (let i = 0; i < 6; i++) { const y = sy(1 + i * 0.9), off = ((R.t * 720 + i * 130) % (VW + 180)); g.beginPath(); g.moveTo(VW - off, y); g.lineTo(VW - off - 85, y); g.stroke(); }
  } else if (look === 'cartroll') {
    const x = bx - 1.4 - k * 10; if (x > -2) { const cx = sx(x), cy = sy(0.75); rr(g, cx - 28, cy - 22, 56, 30, 6); outlineFill(g, '#c46a34', '#2e1a10', 3.5);
      g.fillStyle = '#333'; g.beginPath(); g.arc(cx - 16, cy + 12, 9, 0, 7); g.arc(cx + 16, cy + 12, 9, 0, 7); g.fill(); }
  } else if (look === 'gondola') {
    g.strokeStyle = '#37e6ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, sy(5.6)); g.lineTo(VW, sy(5.0)); g.stroke();
    const x = bx - 1 - k * 8.5; if (x > -2) { const gx = sx(x), gy = sy(3.3 + Math.sin(k * 7) * 0.25);
      g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.moveTo(gx, sy(5.3)); g.lineTo(gx, gy - 26); g.stroke();
      rr(g, gx - 26, gy - 26, 52, 34, 8); outlineFill(g, '#ff4fd8', '#1e2238', 3.5); g.fillStyle = '#37e6ff'; g.fillRect(gx - 18, gy - 18, 36, 12); }
  } else if (look === 'ringpop') {
    const rr0 = 32 + k * 210; g.strokeStyle = '#ff66d9'; g.lineWidth = 8; g.beginPath(); g.ellipse(sx(bx - 1.5), sy(2.2), rr0 * 0.45, Math.min(90, rr0 * 0.7), 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); g.ellipse(sx(bx - 1.5), sy(2.2), rr0 * 0.32, Math.min(72, rr0 * 0.52), 0, 0, Math.PI * 2); g.stroke();
  } else if (look === 'skislide') {
    g.fillStyle = 'rgba(180,230,255,0.65)'; g.fillRect(0, sy(0) - 10, VW, 12);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4;
    for (let i = 0; i < 5; i++) { const x = sx(bx - 1 - k * 9 - i * 1.4); g.beginPath(); g.arc(x, sy(0.35 + (i % 2) * 0.25), 9, 0, 7); g.stroke(); }
  } else if (look === 'presslift') {
    const px = sx(bx - 3.6); rr(g, px - 24, top, 48, Math.min(sy(0) - top - 14, 70 + k * 260), 6); outlineFill(g, '#f5c23b', '#1e2736', 3.5);
    g.fillStyle = 'rgba(55,230,255,0.28)'; g.fillRect(sx(bx - 7.5) - 22, top, 44, sy(0) - top);
  } else if (look === 'remix') {
    const rr0 = 40 + k * 260;
    RBW.forEach((cc, j) => { g.strokeStyle = cc; g.lineWidth = 6; g.globalAlpha = Math.max(0, 1 - k / 1.4);
      g.beginPath(); g.ellipse(sx(bx), sy(1.8), Math.max(4, rr0 - j * 10), Math.max(4, (rr0 - j * 10) * 0.45), 0, 0, Math.PI * 2); g.stroke(); });
    g.globalAlpha = 1;
  }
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
    const py = sy(0.9) - h * 0.15 - Math.abs(Math.sin(R.paradeT * 7 + i)) * 10, pr = Math.sin(R.paradeT * 5 + i) * 0.08;
    if (C.WORLD_MOVES && wd === 'x7') drawFactoryBoss(g, x, py, h * 0.85, 'friendly', { rot: pr }); else img(g, a, x, py, h, { rot: pr }); });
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
  else if (f.hang && f.hang.cart) { pose = [0, 8, -4, 25 + Math.sin(R.t * 8) * 8, 30, 50, -20, 45, 30, 20, 150 + Math.sin(R.t * 6) * 12, 25]; face = 'joy'; } // v0.9 W4a: riding the mine cart: crouched, a fist pumping up
  else if (f.hang) { pose = [0, Math.sin(R.t * 5) * 6, -6, 25, 12, 35, -8, 25, 172, 0, 178, 0]; face = 'joy'; } // v0.9 W7b: hanging from a magnet ring, both arms up
  else if (f.launch) { pose = poseOf('jump'); face = 'joy'; }
  else if (f.bop > 0) { pose = poseOf('bop'); face = 'joy'; }
  else if (!f.ground) { pose = f.vy > 3 ? poseOf('jump') : blend(poseOf('jump'), poseOf('fall'), Math.min(1, (3 - f.vy) / 10)); }
  else if (f.sk || f.brake) { pose = blend(poseOf('idle'), poseOf('land'), f.tuck ? 0.8 : f.brake || f.carve ? 0.62 : 0.45); face = 'joy'; } // v0.9 W8a: a skier's crouch (deeper in a tuck)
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
const LEAFC0 = ['#e88a2f', '#d9542c', '#f2b33d', '#b5452a', '#e8a33d']; let LEAFC = LEAFC0;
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
// ---- v0.9 S1 Saturn portals (style B 'Tech Suit': graphite frames, teal light strips, a swirling portal centre; colour + shape, never colour only) ----
const PC0 = { frame: '#3b4252', frame2: '#545d70', strip: '#37e6ff', out: '#1d2433', inA: '#6a3cff', inB: '#45e0ff', exA: '#ff7a2e', exB: '#ffd23f', grey: '#8a8f9c' };
let PC = PC0;
function lavaPit(g, x0, x1) {
  const a = sx(x0), b = sx(x1), y = sy(-0.9); if (b < -20 || a > VW + 20) return;
  const gr = g.createLinearGradient(0, y, 0, VH); gr.addColorStop(0, '#ffb23a'); gr.addColorStop(0.25, '#ff5a1f'); gr.addColorStop(1, '#8a1a0a');
  g.fillStyle = gr; g.fillRect(a, y, b - a, VH - y);
  const ph = reduced() ? 0 : R.t; g.fillStyle = 'rgba(255,230,120,0.8)'; for (let x = a + 10, i = 0; x < b - 6; x += 22, i++) { const r = 3 + 2 * Math.abs(Math.sin(ph * 2 + i)); g.beginPath(); g.arc(x, y + 6 + (i % 3) * 5, r, 0, 7); g.fill(); }
  for (let x = a + 14, i = 0; x < b - 12; x += 30, i++) { const h = 26 + (i % 3) * 12, X = x + (i % 2) * 6; g.beginPath(); g.moveTo(X - 11, y + 30); g.quadraticCurveTo(X - 4, y + 10 - h * 0.4, X, y + 22 - h); g.quadraticCurveTo(X + 4, y + 10 - h * 0.4, X + 11, y + 30); g.closePath(); g.fillStyle = '#3a3440'; g.fill(); g.strokeStyle = PC.out; g.lineWidth = 3; g.stroke(); } // rounded cartoon spike rocks
}
function techBlock(g, x0, x1, y) { const a = sx(x0), b = sx(x1), yy = sy(y); rr(g, a, yy - 2, b - a, 18, 6); outlineFill(g, PC.frame2, PC.out, 3); g.fillStyle = PC.strip; g.fillRect(a + 8, yy + 6, b - a - 16, 3); }
function bridge(g, x0, x1) { const a = sx(x0), b = sx(x1), y = sy(0); if (b < -20 || a > VW + 20) return; rr(g, a - 4, y - 2, b - a + 8, 22, 6); outlineFill(g, '#9aa1ae', PC.out, 3); g.strokeStyle = '#6d7482'; g.lineWidth = 2; for (let x = a + 30; x < b - 10; x += 34) { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x, y + 18); g.stroke(); } }
function spawnFlag(g, x) { const X = sx(x), Y = sy(0); if (X < -40 || X > VW + 40) return; g.strokeStyle = PC.out; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - 70); g.stroke(); g.beginPath(); g.moveTo(X, Y - 70); g.lineTo(X + 26, Y - 62); g.lineTo(X, Y - 54); g.closePath(); g.fillStyle = PC.strip; g.fill(); g.stroke(); }
function portalRing(g, x, entry, live, glow = 0) { // an upright ring on a graphite base; centre swirl violet/teal (entry, an arrow in) or orange/yellow (exit, a burst out); grey when not live
  const X = sx(x), Y = sy(0); if (X < -90 || X > VW + 90) return;
  const cy = Y - 1.35 * T, r = 1.2 * T, A = live ? (entry ? PC.inA : PC.exA) : PC.grey, B = live ? (entry ? PC.inB : PC.exB) : '#c3c7cf';
  g.save();
  rr(g, X - 40, Y - 14, 80, 16, 6); outlineFill(g, PC.frame, PC.out, 3);
  if (live && glow > 0) { g.shadowColor = B; g.shadowBlur = 18 + 22 * glow; }
  const gr = g.createRadialGradient(X, cy, 4, X, cy, r); gr.addColorStop(0, B); gr.addColorStop(0.6, A); gr.addColorStop(1, PC.out);
  g.beginPath(); g.ellipse(X, cy, r * 0.62, r, 0, 0, 7); g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
  if (live) { const a0 = reduced() ? 0 : R.t * (entry ? 3 : -3); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(X, cy, r * 0.42 - i * 7, r * 0.7 - i * 11, 0, a0 + i * 2.1, a0 + i * 2.1 + 2.2); g.stroke(); } }
  g.beginPath(); g.ellipse(X, cy, r * 0.62, r, 0, 0, 7); g.strokeStyle = PC.frame; g.lineWidth = 12; g.stroke(); g.strokeStyle = PC.out; g.lineWidth = 2.5; g.beginPath(); g.ellipse(X, cy, r * 0.62 + 6, r + 6, 0, 0, 7); g.stroke();
  g.strokeStyle = live ? PC.strip : '#b0b5bf'; g.lineWidth = 3; g.beginPath(); g.ellipse(X, cy, r * 0.62, r, 0, -2.2, -0.9); g.stroke();
  g.fillStyle = '#ffffff'; g.strokeStyle = PC.out; g.lineWidth = 2.5; // the badge: an arrow into the entry ring, a star burst on the exit ring
  if (entry) { g.beginPath(); g.moveTo(X - 12, cy - 9); g.lineTo(X + 4, cy); g.lineTo(X - 12, cy + 9); g.closePath(); if (live) { g.fill(); g.stroke(); } }
  else { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr2 = i % 2 ? 5 : 11; g.lineTo(X + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } g.closePath(); if (live) { g.fill(); g.stroke(); } }
  g.restore();
}
// ---- v0.9 S2 wrist blaster objects (PLAN Saturn moments; cartoon objects, never a face): the warp-rock lid on a rock column beside the field (zapped: a side shelf with a ring
// sparkle, cosmetic), the lava lip (zapped: a 2 T ice stepping stone), the ring-wall switch (zapped: lit + a 2nd lit exit ring). Teal cracks / lamp = zappable (live only). ----
function blastObjects(g, w, s, i, sp, live) {
  const st = w.pstate[i], k = live && !reduced() ? 0.6 + 0.4 * Math.sin(R.t * 4) : 0;
  { const [lx, ly] = sp.lid.at, a = sx(lx - 1), b = sx(lx + 1), Y = sy(0), top = sy(ly - 0.5); // the rock column (background, Fox walks in front of it)
    if (b > -40 && a < VW + 40) { g.save(); g.globalAlpha = 0.92; rr(g, a, top, b - a, Y - top, 10); outlineFill(g, '#5a5470', PC.out, 3); g.globalAlpha = 1;
      if (!st.lid) { const m = sx(lx), t2 = sy(ly + 0.55); g.beginPath(); g.ellipse(m, t2 + 12, (b - a) / 2 + 4, 20, 0, Math.PI, 0); g.closePath(); outlineFill(g, '#76708c', PC.out, 3); // the cracked meteor lid
        if (live) { g.shadowColor = '#9bffea'; g.shadowBlur = 8 + 8 * k; } g.strokeStyle = live ? PC.strip : '#3a3647'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(m - 14, t2 + 6); g.lineTo(m - 4, t2 - 2); g.lineTo(m + 3, t2 + 8); g.lineTo(m + 14, t2); g.stroke(); g.shadowBlur = 0; }
      else { const m = sx(lx), t2 = top + 2; rr(g, a - 8, t2 - 6, b - a + 16, 10, 4); outlineFill(g, PC.frame2, PC.out, 3); const rk = reduced() ? 1 : 0.8 + 0.2 * Math.sin(R.t * 3); g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); g.ellipse(m, t2 - 20, 12 * rk, 12 * rk, 0, 0, 7); g.stroke(); g.fillStyle = '#ffffff'; for (let q = 0; q < 4; q++) { const an = q * 1.57 + (reduced() ? 0 : R.t * 2); g.beginPath(); g.arc(m + Math.cos(an) * 18, t2 - 20 + Math.sin(an) * 18, 2.5, 0, 7); g.fill(); } } // the side shelf with a ring sparkle
      g.restore(); } }
  if (st.lip) { const B = C.PORTAL.BLAST, a = sx(s.f0 + B.LIP[0]), b = sx(s.f0 + B.LIP[1]), y = sy(0); rr(g, a, y - 3, b - a, 20, 8); const gr = g.createLinearGradient(0, y - 3, 0, y + 17); gr.addColorStop(0, '#f2fbff'); gr.addColorStop(1, '#9fd8f2'); outlineFill(g, gr, PC.out, 3); g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(a + 8, y + 2); g.lineTo(a + (b - a) * 0.5, y + 2); g.stroke(); }
  else if (live) { const B = C.PORTAL.BLAST, a = sx(s.f0 + B.LIP[0]), b = sx(s.f0 + B.LIP[1]), y = sy(0); g.save(); g.strokeStyle = `rgba(155,255,234,${0.35 + 0.35 * k})`; g.setLineDash([6, 8]); g.lineWidth = 3; rr(g, a, y - 3, b - a, 20, 8); g.stroke(); g.restore(); } // the lava lip: a faint teal outline where the stone would be
  { const [wx, wy] = sp.sw.at, X = sx(wx), Y = sy(0), top = sy(wy + 0.6); if (X > -60 && X < VW + 60) { // the ring-wall switch on a short graphite post
    rr(g, X - 9, top, 18, Y - top, 5); outlineFill(g, PC.frame, PC.out, 3); rr(g, X - 14, top - 20, 28, 24, 6); outlineFill(g, PC.frame2, PC.out, 3);
    g.beginPath(); g.arc(X, top - 8, 7, 0, 7); if (st.sw) { g.shadowColor = '#ffd23f'; g.shadowBlur = 12; g.fillStyle = '#ffd23f'; } else g.fillStyle = live ? `rgba(55,230,255,${0.5 + 0.5 * k})` : '#6b7383'; g.fill(); g.shadowBlur = 0; g.strokeStyle = PC.out; g.lineWidth = 2; g.stroke();
    if (st.sw) portalRing(g, s.end - 0.5, false, true, 0.6); } } // a 2nd lit exit ring (decor only, 3 T past the switch)
}
function drawZap(g, dt) {
  const z = R.zap; if (!z) return; z.t += dt; const life = z.miss ? 0.28 : 0.4; if (z.t > life) { R.zap = null; return; }
  const f = z.fox, x0 = sx(f.x + 0.45 * (f.face || 1)), y0 = sy(f.y + 1.05) + ED(f.x), x1 = sx(z.x), y1 = sy(z.y + (z.miss ? 0 : 0.4)) + ED(z.x), k = 1 - z.t / life;
  g.save(); g.globalAlpha = Math.min(1, k * 1.6); g.lineCap = 'round';
  const path = (amp) => { g.beginPath(); g.moveTo(x0, y0); const n = 10; for (let i = 1; i <= n; i++) { const u = i / n, w8 = reduced() ? 0 : Math.sin(u * 9 + z.t * 40) * amp * Math.sin(u * Math.PI); g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + w8); } };
  g.strokeStyle = 'rgba(80,230,255,0.45)'; g.lineWidth = 14; path(6); g.stroke(); g.strokeStyle = '#37e6ff'; g.lineWidth = 7; path(5); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; path(4); g.stroke();
  const rr2 = 10 + (1 - k) * 46; g.strokeStyle = '#9bffea'; g.lineWidth = 4 * k + 1; g.beginPath(); g.arc(x1, y1, rr2, 0, 7); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0, y0, 6 * k + 2, 0, 7); g.fill(); g.restore();
}
function portalSets(g, w) {
  const live = portalLive(w);
  for (const [i, s] of w.ptrench.entries()) {
    if (sx(s.end) < -100 || sx(s.a) > VW + 100) continue;
    if (!live) bridge(g, s.f0, s.f1);
    spawnFlag(g, s.flag);
    const ws = w.portals && w.portals[i], hint = live && ws && ws.falls >= C.PORTAL.HINT;
    if (live && !reduced()) { g.save(); g.setLineDash([3, 14]); g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 4; g.beginPath(); g.moveTo(sx(s.ring), sy(1.35) - 1.4 * T); g.quadraticCurveTo(sx((s.ring + s.exit) / 2), sy(5.2), sx(s.exit), sy(1.35) - 1.4 * T); g.stroke(); g.restore(); } // the warp line (faint)
    portalRing(g, s.ring, true, live, hint ? 0.5 + 0.5 * Math.sin(R.t * 5) : 0.3);
    portalRing(g, s.exit, false, live, 0.2);
    const sp = w.pstate && blastSpots(s, i); if (sp) blastObjects(g, w, s, i, sp, blasterLive(w)); // v0.9 S2 wrist blaster objects
  }
}
const APC = [['#6a3cff', '#45e0ff'], ['#0fa3a3', '#9bffea'], ['#ff7a2e', '#ffd23f']]; // answer portals: violet / teal / orange, each with its own shape badge (circle, triangle, square)
function answerPortal(g, x, i, value, { sunk = false, glow = false, ok = false, pulse = 0, fade = 1 } = {}) {
  const X = sx(x), Y = sy(0); if (X < -90 || X > VW + 90) return;
  const cy = Y - 1.25 * T, r = 1.05 * T, [A, B] = sunk ? [PC.grey, '#c3c7cf'] : APC[i % 3];
  g.save(); g.globalAlpha *= fade;
  if (pulse > 0) { const k = 1 + 0.1 * Math.sin(Math.PI * Math.min(1, pulse)); g.translate(X, cy); g.scale(k, k); g.translate(-X, -cy); }
  rr(g, X - 36, Y - 12, 72, 14, 6); outlineFill(g, PC.frame, PC.out, 3);
  if (glow || ok) { g.shadowColor = ok ? '#9be07a' : '#fff36b'; g.shadowBlur = 26; }
  const gr = g.createRadialGradient(X, cy, 3, X, cy, r); gr.addColorStop(0, B); gr.addColorStop(0.65, A); gr.addColorStop(1, PC.out);
  g.beginPath(); g.ellipse(X, cy, r * 0.62, r, 0, 0, 7); g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
  if (!sunk && !reduced()) { const a0 = R.t * 2.5 + i; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, cy, r * 0.4, r * 0.66, 0, a0, a0 + 2.4); g.stroke(); }
  g.beginPath(); g.ellipse(X, cy, r * 0.62, r, 0, 0, 7); g.strokeStyle = PC.frame; g.lineWidth = 10; g.stroke(); g.strokeStyle = PC.out; g.lineWidth = 2.5; g.beginPath(); g.ellipse(X, cy, r * 0.62 + 5, r + 5, 0, 0, 7); g.stroke();
  g.fillStyle = '#ffffff'; g.strokeStyle = PC.out; g.lineWidth = 2.5; g.beginPath(); // the shape badge on the frame base
  if (i % 3 === 0) g.arc(X, Y - 5, 6, 0, 7); else if (i % 3 === 1) { g.moveTo(X, Y - 12); g.lineTo(X + 7, Y + 1); g.lineTo(X - 7, Y + 1); g.closePath(); } else g.rect(X - 6, Y - 11, 12, 12);
  g.fill(); g.stroke();
  // the number floats above the portal (Fox never covers it)
  rr(g, X - 38, cy - r - 62, 76, 50, 14); outlineFill(g, glow ? '#fff7b0' : '#ffffff', PC.out, 4);
  g.fillStyle = '#1d2433'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 34px system-ui, sans-serif';
  if (value !== null && value !== undefined) g.fillText(String(value), X, cy - r - 36);
  g.restore();
}
function shardGem(g, x, y, had = false) { const X = sx(x), Y = sy(y) + (reduced() ? 0 : Math.sin(R.t * 3) * 3); g.save(); if (had) g.globalAlpha *= 0.42; g.shadowColor = '#6ad7ff'; g.shadowBlur = 16; g.beginPath(); g.moveTo(X, Y - 18); g.lineTo(X + 10, Y - 2); g.lineTo(X, Y + 14); g.lineTo(X - 10, Y - 2); g.closePath(); const gr = g.createLinearGradient(X - 10, Y - 18, X + 10, Y + 14); gr.addColorStop(0, '#d9fbff'); gr.addColorStop(0.5, '#6ad7ff'); gr.addColorStop(1, '#9b6bff'); g.fillStyle = gr; g.fill(); g.shadowBlur = 0; g.strokeStyle = PC.out; g.lineWidth = 2.5; g.stroke(); g.beginPath(); g.moveTo(X - 10, Y - 2); g.lineTo(X + 10, Y - 2); g.moveTo(X, Y - 18); g.lineTo(X, Y + 14); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; g.stroke(); g.restore(); }

// v1.0 Milestone A: Illustrated Tech Suit WebP sprite-strip renderer for all 4 heroes (identical hitbox/physics, puppet.js fallback).
function heroAnimFor(w) {
  const f = w.fox;
  if (R.zap && R.zap.t < 0.35) return 'zap';
  if (f.sink > 0 || (f.inv > 0.7 && !w.power)) return 'hurt';
  if (w.mode === 'win' || w.mode === 'parade') return 'win';
  if (f.slide > 0) return 'slide';
  if (f.glide && !f.ground) return 'spin';
  if (!f.ground) return f.vy > 0.5 ? 'jump' : 'fall';
  if (Math.abs(f.vx) > 0.6) return 'run';
  return 'idle';
}
// v1.1 Milestone B: Cosmetic Gear overlays (visors, pack/blaster tints, Pro-Gold trim & Champion Aura) calibrated for all 4 Tech Suit heroes.
const HERO_ANCHOR = {
  // v1.1.0-b QA P1-2: Fox pack tint sits on the backpack (was floating behind the tail), cuff tints sit on each hero's front wrist, Fox Star Shades centred on the eyes, Owl visor lowered onto the eyes.
  fox:   { eyeX: 0.615, eyeY: 0.285, browY: 0.225, topY: 0.13, packX: 0.465, packY: 0.47, cuffX: 0.678, cuffY: 0.60, chestY: 0.46 },
  panda: { eyeX: 0.56, eyeY: 0.24, browY: 0.17, topY: 0.10, packX: 0.37, packY: 0.47, cuffX: 0.645, cuffY: 0.585, chestY: 0.45 },
  frog:  { eyeX: 0.56, eyeY: 0.23, browY: 0.16, topY: 0.10, packX: 0.38, packY: 0.46, cuffX: 0.635, cuffY: 0.605, chestY: 0.45 },
  owl:   { eyeX: 0.55, eyeY: 0.25, browY: 0.18, topY: 0.09, packX: 0.39, packY: 0.46, cuffX: 0.665, cuffY: 0.565, chestY: 0.45 },
};
function drawGearBehind(g, hero, x0, y0, drawW, drawH, gear, timeS) {
  if (!gear) return;
  const A = HERO_ANCHOR[hero] || HERO_ANCHOR.fox, sc = drawH / 134;
  if (gear.aura === 'champion') {
    const cx = x0 + drawW * 0.5, cy = y0 + drawH * 0.52;
    const pulse = reduced() ? 0 : Math.sin(timeS * 5) * 2.5 * sc;
    g.save();
    const gr = g.createRadialGradient(cx, cy, drawW * 0.18, cx, cy, drawW * 0.48 + pulse);
    gr.addColorStop(0, 'rgba(255,220,90,0.0)');
    gr.addColorStop(0.7, 'rgba(255,205,55,0.22)');
    gr.addColorStop(1, 'rgba(255,180,30,0.0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, drawW * 0.48 + pulse, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,226,110,0.75)'; g.lineWidth = 2.2 * sc;
    g.setLineDash([6 * sc, 5 * sc]);
    g.beginPath(); g.ellipse(cx, cy, drawW * 0.34 + pulse * 0.5, drawH * 0.42 + pulse * 0.5, 0, 0, 7); g.stroke();
    g.restore();
  }
  const tp = tintPalette(gear.tint);
  if (tp) {
    const px = x0 + drawW * A.packX, py = y0 + drawH * A.packY;
    g.save();
    rr(g, px - 10 * sc, py - 14 * sc, 13 * sc, 24 * sc, 4 * sc);
    g.fillStyle = tp.main; g.fill(); g.strokeStyle = '#141a29'; g.lineWidth = 2 * sc; g.stroke();
    g.fillStyle = tp.glow; rr(g, px - 7 * sc, py - 9 * sc, 6 * sc, 12 * sc, 2 * sc); g.fill();
    g.restore();
  }
}
function drawGearFront(g, hero, x0, y0, drawW, drawH, gear, timeS, { badge = false } = {}) {
  if (!gear) return;
  const A = HERO_ANCHOR[hero] || HERO_ANCHOR.fox, sc = drawH / 134;
  if (gear.trim === 'apex') {
    const cx = x0 + drawW * 0.5, cy = y0 + drawH * A.chestY;
    g.save();
    g.strokeStyle = '#ffd644'; g.lineWidth = 2.6 * sc; g.lineCap = 'round'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(255,214,68,0.75)'; g.shadowBlur = 6 * sc;
    g.beginPath(); g.moveTo(cx - 11 * sc, cy - 6 * sc); g.lineTo(cx, cy + 4 * sc); g.lineTo(cx + 11 * sc, cy - 6 * sc); g.stroke();
    g.beginPath(); g.moveTo(cx - 8 * sc, cy + 9 * sc); g.lineTo(cx + 8 * sc, cy + 9 * sc); g.stroke();
    g.restore();
  }
  const tp = tintPalette(gear.tint);
  if (tp) {
    const cx = x0 + drawW * A.cuffX, cy = y0 + drawH * A.cuffY;
    g.save();
    g.fillStyle = tp.main; g.strokeStyle = tp.glow; g.lineWidth = 1.8 * sc;
    rr(g, cx - 5 * sc, cy - 4 * sc, 10 * sc, 7 * sc, 2.5 * sc); g.fill(); g.stroke();
    g.restore();
  }
  const v = gear.visor;
  if (v) {
    const ex = x0 + drawW * A.eyeX, ey = y0 + drawH * A.eyeY, by = y0 + drawH * A.browY, ty = y0 + drawH * A.topY;
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    if (v === 'shades') {
      g.fillStyle = '#151b28'; g.strokeStyle = '#37e6ff'; g.lineWidth = 1.6 * sc;
      g.beginPath(); g.moveTo(ex - 11 * sc, ey - 3.5 * sc); g.lineTo(ex + 12 * sc, ey - 3.5 * sc); g.lineTo(ex + 9 * sc, ey + 4.5 * sc); g.lineTo(ex + 1 * sc, ey + 4.5 * sc); g.lineTo(ex - 1 * sc, ey + 1.5 * sc); g.lineTo(ex - 8 * sc, ey + 4.5 * sc); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 1.2 * sc; g.beginPath(); g.moveTo(ex - 6 * sc, ey - 1.5 * sc); g.lineTo(ex - 1 * sc, ey - 1.5 * sc); g.stroke();
    } else if (v === 'monocle') {
      g.fillStyle = 'rgba(55,230,255,0.32)'; g.strokeStyle = '#37e6ff'; g.lineWidth = 2 * sc;
      g.beginPath(); g.arc(ex + 3 * sc, ey, 6.2 * sc, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(ex - 3.2 * sc, ey); g.lineTo(ex - 11 * sc, ey - 2 * sc); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex + 5 * sc, ey - 2 * sc, 1.4 * sc, 0, 7); g.fill();
    } else if (v === 'goggles') {
      g.fillStyle = '#d49a38'; g.strokeStyle = '#3a2410'; g.lineWidth = 1.8 * sc;
      rr(g, ex - 13 * sc, by - 4.5 * sc, 24 * sc, 9 * sc, 4 * sc); g.fill(); g.stroke();
      for (const dx of [-5, 5]) { g.fillStyle = '#7fe7ff'; g.beginPath(); g.arc(ex + dx * sc, by, 3.6 * sc, 0, 7); g.fill(); g.stroke(); }
    } else if (v === 'holocrown') {
      const bob = reduced() ? 0 : Math.sin(timeS * 4) * 1.8 * sc;
      g.fillStyle = 'rgba(106,215,255,0.45)'; g.strokeStyle = '#7ff3ff'; g.lineWidth = 2 * sc;
      g.shadowColor = '#37e6ff'; g.shadowBlur = 8 * sc;
      g.beginPath(); g.moveTo(ex - 11 * sc, ty + bob); g.lineTo(ex - 13 * sc, ty - 11 * sc + bob); g.lineTo(ex - 5 * sc, ty - 5 * sc + bob); g.lineTo(ex, ty - 14 * sc + bob); g.lineTo(ex + 5 * sc, ty - 5 * sc + bob); g.lineTo(ex + 13 * sc, ty - 11 * sc + bob); g.lineTo(ex + 11 * sc, ty + bob); g.closePath(); g.fill(); g.stroke();
    } else if (v === 'storm') {
      g.fillStyle = 'rgba(30,60,120,0.88)'; g.strokeStyle = '#9be8ff'; g.lineWidth = 2 * sc;
      rr(g, ex - 12 * sc, ey - 4.5 * sc, 24 * sc, 9 * sc, 4 * sc); g.fill(); g.stroke();
      g.strokeStyle = '#fff59d'; g.lineWidth = 1.8 * sc;
      g.beginPath(); g.moveTo(ex - 5 * sc, ey - 2.5 * sc); g.lineTo(ex, ey); g.lineTo(ex - 2 * sc, ey + 2.5 * sc); g.lineTo(ex + 6 * sc, ey - 1.5 * sc); g.stroke();
    } else if (v === 'overclock') {
      g.fillStyle = '#121622'; g.strokeStyle = '#ffd23f'; g.lineWidth = 1.8 * sc;
      rr(g, ex - 12 * sc, ey - 4.5 * sc, 24 * sc, 9 * sc, 4 * sc); g.fill(); g.stroke();
      const scan = reduced() ? 0 : Math.sin(timeS * 8) * 7 * sc;
      g.fillStyle = '#ff4466'; g.shadowColor = '#ff4466'; g.shadowBlur = 6 * sc;
      rr(g, ex + scan - 3 * sc, ey - 2 * sc, 6 * sc, 4 * sc, 1.5 * sc); g.fill();
    }
    g.restore();
  }
  if (gear.aura === 'champion' && badge) {
    const bx = x0 + drawW * 0.78, by = y0 + drawH * 0.20;
    g.save();
    rr(g, bx - 16 * sc, by - 9 * sc, 32 * sc, 18 * sc, 6 * sc);
    g.fillStyle = '#ffd23f'; g.fill(); g.strokeStyle = '#2b1e08'; g.lineWidth = 2 * sc; g.stroke();
    g.fillStyle = '#2b1e08'; g.font = '900 ' + Math.max(8, Math.round(10 * sc)) + 'px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PRO', bx, by + 0.5 * sc);
    g.restore();
  }
}
function spawnHeroTrail(w, f, dt) {
  const tr = (V.gear && V.gear.trail) || 'cyan';
  if (reduced()) return;
  const speed = Math.abs(f.vx);
  if (speed < 1.8 && f.ground) return;
  const step = V.fewFx ? 0.10 : 0.032;
  if ((R.trT = (R.trT || 0) + dt) < step) return;
  R.trT = 0;
  const bx = f.x - f.face * 0.42, by = f.y + (f.ground ? 0.28 : 0.52);
  const jitter = ((R.t * 59) % 1) - 0.5;
  if (tr === 'cyan') R.parts.push({ x: bx, y: by + jitter * 0.25, vx: -f.face * 2.4, vy: 0.3, t: 0.26, c: '#37e6ff', shape: 'dash' });
  else if (tr === 'comet') R.parts.push({ x: bx, y: by + jitter * 0.35, vx: -f.face * 1.6, vy: 0.8 + jitter, t: 0.42, c: ((R.t * 17) % 2) < 1 ? '#fff7cc' : '#ffd23f', shape: 'star' });
  else if (tr === 'frost') R.parts.push({ x: bx, y: by + jitter * 0.35, vx: -f.face * 1.4, vy: 0.5, t: 0.45, c: ((R.t * 19) % 2) < 1 ? '#d8f8ff' : '#7fd9ff', shape: 'diamond' });
  else if (tr === 'magma') R.parts.push({ x: bx, y: by + jitter * 0.3, vx: -f.face * 1.2, vy: 2.2 + Math.abs(jitter), t: 0.44, c: ((R.t * 23) % 2) < 1 ? '#ff6a2b' : '#ffd23f', shape: 'dot' });
  else if (tr === 'neon') {
    R.parts.push({ x: bx, y: by + 0.16, vx: -f.face * 2.6, vy: 0.1, t: 0.32, c: '#ff4fd8', shape: 'dash' });
    R.parts.push({ x: bx, y: by - 0.10, vx: -f.face * 2.6, vy: 0.1, t: 0.32, c: '#37e6ff', shape: 'dash' });
  } else if (tr === 'rainbow') {
    const RC = ['#ff5a5f', '#ff9f1c', '#ffd23f', '#55d970', '#37e6ff', '#9b6bff'];
    R.parts.push({ x: bx, y: by + jitter * 0.3, vx: -f.face * 2.0, vy: 0.4, t: 0.42, c: RC[Math.floor(R.t * 16) % RC.length], shape: 'diamond' });
  } else if (tr === 'lightning') {
    R.parts.push({ x: bx, y: by + jitter * 0.4, vx: -f.face * 2.8, vy: jitter * 1.4, t: 0.28, c: '#fff6b0', shape: 'bolt' });
  }
}
function drawHeroSprite(g, hero, anim, timeS, { h = 134, outfit = null, alpha = 1, tint = null, gear = V.gear, badge = false } = {}) {
  const sp = heroStrip(hero || 'fox', anim);
  if (!sp || !sp.img || !sp.img.naturalWidth) return false;
  const fIdx = reduced() ? 0 : Math.floor(Math.max(0, timeS) * sp.fps) % sp.frames;
  const drawH = h, drawW = drawH * (sp.fw / sp.fh);
  g.save();
  if (alpha < 1) g.globalAlpha *= alpha;
  // Subtle high-contrast shadow/rim so every hero pops cleanly against bright, dark, and metallic worlds
  g.shadowColor = tint ? tint : 'rgba(12,18,32,0.55)';
  g.shadowBlur = tint ? 12 : 6;
  const x0 = -drawW * sp.ax, y0 = -drawH * sp.ay;
  if (!tint && gear) drawGearBehind(g, hero || 'fox', x0, y0, drawW, drawH, gear, timeS);
  g.drawImage(sp.img, fIdx * sp.fw, 0, sp.fw, sp.fh, x0, y0, drawW, drawH);
  g.shadowBlur = 0;
  if (!tint && gear) drawGearFront(g, hero || 'fox', x0, y0, drawW, drawH, gear, timeS, { badge });
  g.restore();
  return true;
}
function warpFox(g, w, f) { // in: Fox shrinks into a streak (first 22 %); out: he pops out of the exit ring (last 22 %); in between he is inside the warp. Reduced motion: a soft fade.
  const W = f.warp, k = W.t / W.dur, X = sx(f.x), Y = sy(0);
  const s = k < 0.22 ? 1 - k / 0.22 : k > 0.78 ? (k - 0.78) / 0.22 : 0; if (s <= 0.02) return;
  const { pose, face } = foxPose(w, 0);
  g.save(); g.translate(X, Y); const sc = 0.9 * (f.face || 1);
  if (reduced()) { g.globalAlpha = s; g.scale(sc, 0.9); } else g.scale(sc * (k < 0.5 ? 1 + (1 - s) * 1.6 : s), 0.9 * s);
  if (!drawHeroSprite(g, V.hero, heroAnimFor(w), R.t, { outfit: V.outfit })) drawFox(g, pose, { face, looks: V.looks, outfit: V.outfit, t: R.t, vx: 0 }); g.restore();
}
function fox(g, w, dt) {
  if (!rigReady()) return;
  const f = w.fox; const { pose, face } = foxPose(w, dt);
  if (f.skid && f.ground && !reduced() && (R.skidT = (R.skidT || 0) + dt) > (V.fewFx ? 0.12 : 0.04)) { R.skidT = 0; R.parts.push({ x: f.x + Math.sign(f.vx) * 0.35, y: f.y + 0.05, vx: Math.sign(f.vx) * (1.5 + (R.t * 37 % 1) * 1.5), vy: 1.2 + (R.t * 53 % 1), t: 0.35, c: (R.t * 91 % 1) < 0.5 ? '#ffffff' : '#bfe6ff' }); } // v0.8 W3: ice spray at the feet
  R.blinkT -= dt; const blink = R.blinkT < 0.12; if (R.blinkT < 0) R.blinkT = 2.5 + ((R.t * 7.3) % 2);
  { const X = sx(f.x), Y = sy(f.y) + ED(f.x); R.foxBox = { x0: X - 56, x1: X + 56, y0: Y - 172, y1: Y + 12 }; } // v0.8 W6: where Fox is on screen (game px, with hats, flips and the pile/raft sink), so the tip bubble never covers him
  if (f.inCannon) return; // v0.8 W10: Fox is inside the barrel
  if (f.warp) { warpFox(g, w, f); return; } // v0.9 S1: Fox inside a portal warp
  if (f.inv > 0 && Math.floor(f.inv * 12) % 2 && !w.power) return;
  const soft = w.clouds && f.ground && (f.y < 0.01 || (f.on && f.on.cloud)); // v0.8 W4b: Fox sinks in a little on a cloud, with small puffs as he runs
  const inPile = w.leaves && f.ground && f.on && f.on.leaf; // v0.8 W5: Fox sinks into a leaf pile; leaves fly from his feet as he runs on the leaf carpet
  if (w.leaves && f.ground && f.y < 0.01 && Math.abs(f.vx) > 2 && !reduced() && (R.stepT = (R.stepT || 0) + dt) > (V.fewFx ? 0.4 : 0.2)) { R.stepT = 0; R.parts.push({ x: f.x - Math.sign(f.vx) * 0.3, y: f.y + 0.1, vx: -f.vx * 0.15, vy: 1.4, t: 0.4, c: LEAFC[Math.floor(R.t * 13) % 5] }); }
  if (f.cart && f.cart.state === 'ride' && !reduced() && (R.cartT = (R.cartT || 0) + dt) > (V.fewFx ? 0.1 : 0.035)) { R.cartT = 0; const c = f.cart, k = Math.floor(R.t * 31) % 3; R.parts.push({ x: c.x - C.CART.W * 0.3 - 0.3, y: 0.15, vx: -3 - k, vy: 0.8 + k * 0.5, t: 0.45, c: ['#d9a066', '#c98b5a', '#ffd23f'][k] }); if (k === 0) R.parts.push({ x: c.x - 1.4, y: 1.0 + (R.t * 7 % 1), vx: -9, vy: 0, t: 0.18, c: '#ffffff' }); } // v0.8 W8: wheel dust and speed lines
  if (f.launch && f.launch.cannon && !reduced() && (R.cnT = (R.cnT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.cnT = 0; const k = Math.floor(R.t * 29) % 3; R.parts.push({ x: f.x - 0.4, y: f.y + 0.4, vx: -1.2, vy: 0.6 + k * 0.4, t: 0.45, c: ['#ffffff', '#f2e6c9', '#d9d0c0'][k] }); } // v0.8 W10: a smoke trail behind the cannon flight
  const onSki = !!(f.ski || f.sk || f.brake || (f.launch && (f.launch.ski || f.launch.kick))); // v0.9 W8a: + the Snow Land run // v0.8 W11: skis on Fox (on the run and in the end jump): snow spray at the feet, speed lines
  if (onSki && !reduced() && (R.skT = (R.skT || 0) + dt) > (V.fewFx ? 0.1 : 0.03)) { R.skT = 0; const k = Math.floor(R.t * 31) % 3; if (f.ground || f.ski) R.parts.push({ x: f.x - 0.5, y: f.y + 0.1, vx: -4 - k, vy: 1 + k * 0.6, t: 0.4, c: ['#ffffff', '#dbeeff', '#bfe6ff'][k] }); R.parts.push({ x: f.x - 1.2, y: f.y + 0.4 + (R.t * 7 % 1) * 1.2, vx: -12, vy: 0, t: 0.16, c: '#ffffff' }); }
  if (f.launch && f.launch.lift && !reduced() && (R.lfT = (R.lfT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.lfT = 0; const k = Math.floor(R.t * 29) % 3; R.parts.push({ x: f.x + (k - 1) * 0.4, y: f.y - 0.1, vx: (k - 1) * 0.8, vy: -2.5, t: 0.4, c: ['#fff4d6', '#e07a3f', '#ffffff'][k] }); } // v0.8 W9: storm puffs under Fox as the tube lifts him
  if (f.launch && f.launch.ring && !reduced() && (R.trT = (R.trT || 0) + dt) > (V.fewFx ? 0.09 : 0.03)) { R.trT = 0; R.parts.push({ x: f.x - 0.3, y: f.y + 0.5, vx: -1.5, vy: 1.6, t: 0.5, c: ['#ffd23f', '#b07cff', '#ffffff', '#7fd9ff'][Math.floor(R.t * 23) % 4] }); } // v0.8 W7: a star trail behind a ring flight
  if (soft && Math.abs(f.vx) > 2 && !reduced() && (R.stepT = (R.stepT || 0) + dt) > (V.fewFx ? 0.3 : 0.14)) { R.stepT = 0; for (const d of [-1, 1]) R.parts.push({ x: f.x + d * 0.25, y: f.y + 0.1, vx: d * 0.9 - f.vx * 0.08, vy: 0.9, t: 0.35, c: '#c9d8f5' }); }
  g.save(); g.translate(sx(f.x), sy(f.y) + (f.sink > 0 ? (1 - f.sink / C.PIT_SINK_S) * 30 : 0) + (soft ? 6 : 0) + (inPile ? 9 : 0)); const s = 0.9;
  const fd = f.slide > 0 ? (f.slideDir || f.face) : f.face; g.scale(s * fd, s);
  const hAnim = heroAnimFor(w), hasStrip = !!heroStrip(V.hero || 'fox', hAnim);
  if (f.slide > 0 && !hasStrip) { g.translate(-6, -4); g.rotate(-1.2); } // lying back, feet first (puppet fallback)
  else if (R.flipT > 0) { g.translate(0, -30); g.rotate(-(1 - R.flipT / 0.35) * Math.PI * 2); g.translate(0, 30); } // the double jump: a quick flip
  if (w.power === 'boots') { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(-14, -2 - i * 4); g.lineTo(14, -4 - i * 4); } g.stroke(); }
  R.propA = (R.propA || 0) + dt * (reduced() ? 0 : f.glide && !f.ground ? 30 : (f.wind || 0) > 0.5 ? 16 : 1.5); // v0.8 W4: the propeller turns fast in a gust and in Tail Spin
  if (onSki) { if (SNW && (f.sk || f.brake) && !f.launch) g.rotate(f.ground ? Math.atan(snowSlope(w, f.x)) - (f.brake ? 0.12 : 0) : 0.06); /* v0.9 W8a: skis flat on the drawn slope; leaning back to brake */
    else if (f.launch && f.launch.kick) { g.rotate(-0.12); if (f.launch.trick && !reduced()) { g.translate(0, -46); g.rotate(-Math.PI * 2 * Math.min(1, f.launch.t / (f.launch.dur * 0.85))); g.translate(0, 46); } } /* a trick spin (jump held on the kicker) */
    else g.rotate(f.launch ? -0.12 : 0.1); } // v0.8 W11: leaning into the slope; nose up in the jump
  if (SNW && (f.carve || f.brake) && f.ground && !reduced() && (R.cvT = (R.cvT || 0) + dt) > (V.fewFx ? 0.08 : 0.025)) { R.cvT = 0; const k = Math.floor(R.t * 37) % 3; R.parts.push({ x: f.x + 0.6, y: f.y + 0.15, vx: 2 + k * 1.5, vy: 2.2 + k * 0.8, t: 0.45, c: ['#ffffff', '#dbeeff', '#bfe6ff'][k] }); } // v0.9 W8a: carve / brake spray
  spawnHeroTrail(w, f, dt);
  if (!drawHeroSprite(g, V.hero || 'fox', hAnim, R.t, { outfit: V.outfit, gear: V.gear })) drawFox(g, pose, { face, blink, looks: V.looks, outfit: V.outfit, t: reduced() ? 0 : R.t, spin: R.propA, gust: Math.min(1, (f.wind || 0) / 2.5), vx: f.vx, blast: blasterLive(w) ? w.blast || 0 : null }); // v1.0 4-hero WebP sprite with puppet fallback
  if (onSki) { skiSkis(g, -4, 2, '#e0443f'); skiSkis(g, 4, 6, '#3f6fe0'); }
  if (w.power === 'boots') { for (const dx of [-8, 8]) { rr(g, dx - 10, -14, 20, 12, 5); outlineFill(g, '#4f7cff', '#1d2a66', 3); } }
  g.restore();
  if (f.launch && f.launch.ski && f.launch.t < 0.6) { const k = f.launch.t / 0.6, r = (reduced() ? 18 : 10 + 26 * Math.sin(k * Math.PI)), X = sx(f.x) + 16, Y = sy(f.y) - 118; g.save(); g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.moveTo(X, Y - r); g.lineTo(X + r * 0.22, Y - r * 0.22); g.lineTo(X + r, Y); g.lineTo(X + r * 0.22, Y + r * 0.22); g.lineTo(X, Y + r); g.lineTo(X - r * 0.22, Y + r * 0.22); g.lineTo(X - r, Y); g.lineTo(X - r * 0.22, Y - r * 0.22); g.closePath(); g.fill(); g.restore(); } // v0.8 W11: the goggle flash as the jump starts
  if (f.glide && !f.ground) { const X = sx(f.x) - 22 * f.face, Y = sy(f.y + 0.9); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const a = R.t * 22 + i * 2.1; g.beginPath(); g.ellipse(X, Y, 26, 9, 0, a, a + 1.3); g.stroke(); } }
  if (w.power === 'bubble') { g.beginPath(); g.arc(sx(f.x), sy(f.y + 0.8), 46, 0, 7); g.fillStyle = 'rgba(160,220,255,0.25)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.stroke(); }
}
function ghost(g, w, gs) {
  if (!gs) { R.ghostAlpha = 0; return; }
  const f = w && w.fox;
  const inBay = !!(w && w.bays && w.bays.some((b) => (f && f.x >= b.x0 - 4 && f.x <= b.curtain + 1) || (gs.x >= b.x0 - 1 && gs.x <= b.curtain + 1)));
  const near = !!(f && Math.hypot(f.x - gs.x, f.y - gs.y) < 4);
  const alpha = (inBay || near) ? (C.GHOST_BAY_ALPHA || 0.10) : (C.GHOST_ALPHA || 0.35);
  R.ghostAlpha = alpha;
  if (gs.trail && gs.trail.length > 1) {
    g.save(); g.globalAlpha = alpha * 0.75; g.strokeStyle = '#9ef4ff'; g.lineWidth = 3; g.setLineDash([4, 8]); g.lineCap = 'round';
    g.beginPath();
    gs.trail.forEach((pt, idx) => { const tx = sx(pt[0]), ty = sy(pt[1]) + ED(pt[0]) - 28; if (idx === 0) g.moveTo(tx, ty); else g.lineTo(tx, ty); });
    g.stroke(); g.restore();
  }
  g.save(); g.globalAlpha = alpha; g.translate(sx(gs.x), sy(gs.y) + ED(gs.x)); g.scale(0.9 * (gs.face || 1), 0.9);
  const gAnim = gs.air ? 'jump' : gs.moving ? 'run' : 'idle';
  if (!drawHeroSprite(g, gs.hero || V.hero || 'fox', gAnim, R.t, { tint: '#8ff6ff', gear: null })) {
    if (rigReady()) { const pose = gs.air ? poseOf('jump') : gs.moving ? runPose(gs.x / 1.75) : poseOf('idle'); drawFox(g, pose, { tint: '#8ff6ff' }); }
  }
  g.restore();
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
    if (e.type === 'cap_bounce') { const cy = w.cityL && w.cityL.canyon, mn = w.cityL && w.cityL.moon, il = w.cityL && w.cityL.island, cl = w.cityL && w.cityL.cloud; R.cap = { x: e.x, t: 0 }; for (let i = 0; i < (e.boost ? 18 : 12); i += few) R.parts.push({ x: e.x + (i % 7 - 3) * 0.3, y: (cl ? C.SKY.UPDRAFT.Y : il ? C.ISLAND.BLOW.Y : mn ? C.MOON.VENT.Y : cy ? C.CANYON.GEY.Y : C.MEADOW.CAP.Y) + 0.3, vx: (i % 7 - 3) * 1.4, vy: 2.5 + (i % 4) * 0.9, t: 0.7, c: cl ? (i % 3 ? '#ffffff' : '#ffd644') : il ? (i % 3 ? '#d8fbff' : '#00e5c8') : mn ? (i % 3 ? '#60e6ff' : '#d8b4ff') : cy ? (i % 3 ? '#f4f1ec' : '#ffb27a') : i % 3 ? '#ffffff' : '#ffd3c8' }); } // v0.9 W4a: steam from the geyser
    if (e.type === 'slab_crack' || e.type === 'slab_fall') for (let i = 0; i < (e.type === 'slab_fall' ? 12 : 6); i += few) R.parts.push({ x: e.x + (i % 6 - 2.5) * 0.4, y: 0.1, vx: (i % 6 - 2.5) * 1.2, vy: e.type === 'slab_fall' ? 0.5 : 2, t: 0.6, c: i % 2 ? '#e27a4a' : '#d9b48a' }); // v0.9 W4a: rock dust
    if (e.type === 'cart_hop' || e.type === 'cart_land' || e.type === 'cart_jump') for (let i = 0; i < 8; i += few) R.parts.push({ x: w.fox.x - 0.6, y: w.fox.y - 0.3, vx: -2 - (i % 4), vy: 1.5 + (i % 3), t: 0.4, c: i % 2 ? '#ffd23f' : '#ff8a1f' }); // v0.9 W4a: sparks off the rail // v0.9 W2a: spores puff from the cap
    if (e.type === 'zip_grab' || e.type === 'zip_off') for (let i = 0; i < 8; i += few) R.parts.push({ x: w.fox.x, y: w.fox.y + 1.6, vx: Math.cos(i * 0.8) * 3, vy: Math.sin(i * 0.8) * 3 + 1, t: 0.4, c: '#ffd23f' });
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
    if (e.type === 'portal_in' || e.type === 'portal_out') for (let i = 0; i < 16; i += few) R.parts.push({ x: e.x + (e.type === 'portal_out' ? 1 : 0), y: 1.3, vx: Math.cos(i * 0.39) * 5, vy: Math.sin(i * 0.39) * 5 + 1, t: 0.6, c: e.type === 'portal_in' ? (i % 2 ? '#b07cff' : '#6ad7ff') : (i % 2 ? '#ff9b2e' : '#ffd23f') }); // v0.9 S1
    if (e.type === 'pit' && e.city) { R.flashT = 0.12; for (let i = 0; i < 14; i += few) R.parts.push({ x: w.fox.x + (i % 5 - 2) * 0.35, y: -1.2, vx: (i % 5 - 2) * 1.1, vy: 3 + (i % 3) * 1.1, t: 0.8, c: CITYC[i % 4] }); } // v0.9 W9a: a glowing drop: a neon puff from the street below
    if (e.type === 'sign_up' || e.type === 'city_assist') for (let i = 0; i < 8; i += few) R.parts.push({ x: (e.x ?? w.fox.x) + 0.5, y: e.type === 'sign_up' ? 1.2 : 0.3, vx: Math.cos(i * 0.8) * 2.5, vy: 1.5 + Math.sin(i * 0.8) * 2, t: 0.5, c: CITYC[i % 4] }); // v0.9 W9a: the grace (a sign swings up / the auto-hop)
    if (e.type === 'pit' && e.lava) for (let i = 0; i < 12; i += few) R.parts.push({ x: w.fox.x + (i % 4 - 1.5) * 0.3, y: -0.6, vx: (i % 4 - 1.5) * 1.2, vy: 2.5 + (i % 3) * 0.8, t: 0.7, c: i % 3 ? '#3a3a42' : '#ff7a2e' }); // v0.9 S1: a soot puff from the lava
    if (e.type === 'zap') { R.zap = { t: 0, x: e.x, y: e.y, fox: w.fox }; const pal = e.kind === 'mon' ? ['#ffffff', '#ffd23f', '#37e6ff', '#ff9be0'] : e.kind === 'lip' ? ['#ffffff', '#bfe6ff', '#9bffea'] : e.kind === 'sw' ? ['#ffd23f', '#ffffff', '#ff9b2e'] : ['#76708c', '#37e6ff', '#5c5672']; const nP = e.kind === 'mon' ? 22 : 18; for (let i = 0; i < nP; i += few) R.parts.push({ x: e.x + (i % 6 - 2.5) * 0.25, y: e.y + 0.3, vx: (i % 6 - 2.5) * 1.8, vy: 2.2 + (i % 4) * 1.2, t: 0.75, c: pal[i % pal.length], shape: e.kind === 'mon' && i % 3 === 0 ? 'star' : 'dot' }); } // v1.6.0: playful cartoon poof + sparkles on baddie ZAP
    if (e.type === 'pike_bounce') { for (let i = 0; i < 16; i += few) R.parts.push({ x: e.x + (i % 5 - 2) * 0.28, y: e.y + 0.2, vx: (i % 5 - 2) * 1.6, vy: 2.6 + (i % 4) * 1.1, t: 0.65, c: i % 3 === 0 ? '#ffd23f' : i % 2 ? '#ffffff' : '#7fd3ff' }); }
    if (e.type === 'zap_miss') R.zap = { t: 0, x: e.x, y: e.y, fox: w.fox, miss: true }; // v0.9 S4: short miss beam, no burst, charge kept
    if (e.type === 'shard') for (let i = 0; i < 12; i += few) R.parts.push({ x: e.x, y: e.y, vx: Math.cos(i * 0.52) * 3.5, vy: Math.sin(i * 0.52) * 3.5 + 1, t: 0.6, c: i % 2 ? '#6ad7ff' : '#b07cff' });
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
  if (R.zap) drawZap(g, dt); // v0.9 S2
  for (const p of R.parts) {
    p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.shape || p.shape === 'dot') p.vy -= 12 * (R.pg || 1) * dt;
    g.globalAlpha = Math.max(0, Math.min(1, p.t * 3)); g.fillStyle = p.c; g.strokeStyle = p.c;
    const X = sx(p.x), Y = sy(p.y) + ED(p.x);
    if (p.shape === 'dash') { g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(X - 8, Y); g.lineTo(X + 8, Y); g.stroke(); }
    else if (p.shape === 'diamond') { g.beginPath(); g.moveTo(X, Y - 5); g.lineTo(X + 4, Y); g.lineTo(X, Y + 5); g.lineTo(X - 4, Y); g.closePath(); g.fill(); }
    else if (p.shape === 'star') { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 2.2 : 5.5; g.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); } g.closePath(); g.fill(); }
    else if (p.shape === 'bolt') { g.lineWidth = 2.6; g.beginPath(); g.moveTo(X - 7, Y - 4); g.lineTo(X, Y); g.lineTo(X - 2, Y + 4); g.lineTo(X + 7, Y - 1); g.stroke(); }
    else { g.beginPath(); g.arc(X, Y, 4, 0, 7); g.fill(); }
  } // v0.9 W8a: + the drop
  g.globalAlpha = 1; R.parts = R.parts.filter((p) => p.t > 0);
  for (const e of R.fx) { e.t += dt; if (e.kind === 'poof') img(g, art(['fx', 'poof']), sx(e.x), sy(e.y) + ED(e.x), 1.8 * T * (0.6 + e.t), { alpha: Math.max(0, 1 - e.t / 0.6) }); else { g.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - e.t * 2)})`; g.lineWidth = 4; g.beginPath(); g.arc(sx(e.x), sy(e.y) + ED(e.x), 46 + e.t * 80, 0, 7); g.stroke(); } }
  R.fx = R.fx.filter((e) => e.t < 0.7);
}

function fence(g, x) {
  const X = sx(x), Y = sy(0);
  g.fillStyle = P.plank; g.strokeStyle = '#3a2116'; g.lineWidth = 3;
  for (const dx of [-14, 0, 14]) { rr(g, X + dx - 5, Y - 62, 10, 62, 3); g.fill(); g.stroke(); }
  for (const dy of [-48, -22]) { rr(g, X - 22, Y + dy, 44, 9, 3); g.fill(); g.stroke(); }
}
// ---- v0.9 W8a Snow Land downhill ski run. The sim floor is flat; the drop is DRAWN: each terrain segment (a run, or a flat pad / bay / start) is sheared by its slope
// (canvas transform, clipped to the segment), and every sprite (Fox, acorns, signs, bays, flags, effects) moves down by the drop at its own x (ED). Camera: Fox's
// height stays put (the mountain scrolls up past him); R.eK lifts the view while a run drops away ahead, back to the normal view in a bay. No roll, no shake.
// Snow look: packed snow and ice, steel and orange race markers, deep-blue glowing crevasses with icicles (cartoon danger), no wood anywhere.
// ---- v0.9 W9a Night City (x9, look 'city'): rooftops with lit windows and a neon roof edge, deep glowing street canyons (the pits), metal roof props,
// hanging neon bars (the low solids), striped bounce cushions (the old leaf piles), and the gondola line: stations, the cabin rail over the gap, cabins
// (Fox rides on their roofs), the tall hanging neon signs (slide under; the first one after a respawn swings up), the steel footbridge (Plain moves / 3 pits)
// and the zap objects (stuck brake, travelator, dark billboard). No wood, no leaves, no grass. Static with reduced motion.
const SC_CITY = { ink: '#141826', frame: '#2c3148', frame2: '#4a5270', suit: '#e8ecf5', teal: '#ff4fd8', teal2: '#ffb3ee', violet: '#37e6ff', rock: '#3a4058', rock2: '#545d78' };
const PC_CITY = { frame: '#2c3148', frame2: '#4a5270', strip: '#ff4fd8', out: '#141826', inA: '#6a3cff', inB: '#45e0ff', exA: '#ff4fd8', exB: '#ffd23f', grey: '#8a8f9c' };
const CITYC = ['#ff4fd8', '#37e6ff', '#ffd23f', '#9b6bff', '#ffffff'];
const glow = (g, c, b) => { g.shadowColor = c; g.shadowBlur = b; };
function cityRoof(g, x0, x1, top, bot) { // a dark building top: lit windows, a concrete roof ledge with a magenta neon strip
  const a = sx(x0), b = sx(x1), y = sy(top), yb = bot <= -10 ? VH + 10 : sy(bot);
  if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, yb - y, 6); outlineFill(g, '#262b40', SC.ink, 4);
  for (let i = 0, x = a + 12; x < b - 14; x += 26, i++) for (let j = 0, yy = y + 26; yy < Math.min(yb - 10, VH); yy += 32, j++) { const h = (i * 7 + j * 13 + Math.round(x0 * 3)) % 9; g.fillStyle = h < 3 ? '#ffd76a' : h === 3 ? '#7fe9ff' : '#1a1e2e'; g.fillRect(x, yy, 11, 15); }
  rr(g, a - 3, y - 5, b - a + 6, 14, 4); outlineFill(g, '#8d93a8', SC.ink, 3);
  g.save(); glow(g, '#ff4fd8', 8); g.fillStyle = '#ff4fd8'; g.fillRect(a + 6, y + 2, Math.max(0, b - a - 12), 3); g.restore();
}
function cityPit(g, x0, x1) { // a deep street canyon: dark, a neon glow from the street far below, car light streaks (the danger is plain to see)
  const a = sx(x0), b = sx(x1), y = sy(0) + 6; if (b < -20 || a > VW + 20) return;
  const gr = g.createLinearGradient(0, y, 0, VH); gr.addColorStop(0, '#0b0d18'); gr.addColorStop(0.55, '#1a1030'); gr.addColorStop(1, '#5a1a5e');
  g.fillStyle = gr; g.fillRect(a, y, b - a, VH - y);
  const k = reduced() ? 0.7 : 0.6 + 0.4 * Math.sin(R.t * 3); const gl = g.createLinearGradient(0, VH - 150, 0, VH); gl.addColorStop(0, 'rgba(255,79,216,0)'); gl.addColorStop(1, `rgba(255,79,216,${(0.55 * k).toFixed(2)})`);
  g.fillStyle = gl; g.fillRect(a, VH - 150, b - a, 150);
  const hz = g.createLinearGradient(0, y - 70, 0, y + 30); hz.addColorStop(0, 'rgba(255,79,216,0)'); hz.addColorStop(1, `rgba(255,79,216,${(0.35 * k).toFixed(2)})`); g.fillStyle = hz; g.fillRect(a, y - 70, b - a, 100); // W9a: the drop glows up over the edge
  g.save(); g.globalAlpha = 0.9; glow(g, '#ff4fd8', 14); g.strokeStyle = '#ff4fd8'; g.lineWidth = 3; for (const x of [a, b]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, VH); g.stroke(); } g.restore(); // neon edge lines down the walls
  g.save(); g.beginPath(); g.rect(a, y, b - a, VH - y); g.clip(); const t = reduced() ? 0 : R.t;
  for (let i = 0; i < 10; i++) { const span = b - a + 80, x = a - 40 + ((i * 53 + t * (60 + (i % 3) * 30)) % span), yy = VH - 18 - (i % 3) * 9; g.fillStyle = i % 2 ? '#ffd23f' : '#7fe9ff'; g.fillRect(x, yy, 18 + (i % 4) * 6, 3); }
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2; for (let x = a + 20; x < b; x += 46) { g.beginPath(); g.moveTo(x, y + 20); g.lineTo(x, VH); g.stroke(); }
  g.restore();
}
function cityBlock(g, x0, x1, top, bot) { // a metal roof AC unit (the old log)
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, Math.max(8, yb - y), 5); outlineFill(g, '#5a627c', SC.ink, 3);
  g.strokeStyle = '#3a4058'; g.lineWidth = 2; for (let yy = y + 8; yy < yb - 5; yy += 6) { g.beginPath(); g.moveTo(a + 6, yy); g.lineTo(a + (b - a) * 0.55, yy); g.stroke(); }
  const r = Math.min(10, (yb - y) / 2 - 3); if (r > 4) { g.beginPath(); g.arc(a + (b - a) * 0.78, (y + yb) / 2, r, 0, 7); outlineFill(g, '#3a4058', SC.ink, 2); }
  g.save(); glow(g, '#37e6ff', 6); g.fillStyle = '#37e6ff'; g.beginPath(); g.arc(a + 8, y + 6, 2.5, 0, 7); g.fill(); g.restore();
}
function cityLintel(g, x0, x1, top, bot) { // a low hanging neon bar on 2 cables, down chevrons: "duck under me"
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  g.strokeStyle = '#8d93a8'; g.lineWidth = 3; for (const x of [a + 8, b - 8]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); }
  rr(g, a, y, b - a, Math.max(8, yb - y), 5); outlineFill(g, '#1d2133', SC.ink, 3);
  g.save(); glow(g, '#ff4fd8', 10); g.strokeStyle = '#ff4fd8'; g.lineWidth = 3; g.lineCap = 'round'; const m = (a + b) / 2;
  for (const dx of [-12, 0, 12]) { g.beginPath(); g.moveTo(m + dx - 5, y + 6); g.lineTo(m + dx, Math.min(yb - 5, y + 12)); g.lineTo(m + dx + 5, y + 6); g.stroke(); } g.restore();
}
function cushion(g, x, bounce = false, squash = 0) { // a striped bounce cushion (the old leaf pile): magenta and white stripes, up arrows when it bounces
  const a = sx(x - C.LEAF.W / 2), b = sx(x + C.LEAF.W / 2), gy = sy(0), hgt = (bounce ? C.LEAF.Y : C.LEAF.Y * 0.6) * T; if (b < -60 || a > VW + 60) return;
  g.save(); g.translate(0, gy); g.scale(1, 1 - 0.45 * squash); g.translate(0, -gy);
  rr(g, a - 2, gy - hgt - 4, b - a + 4, hgt + 6, 10); outlineFill(g, '#ffffff', SC.ink, 3); g.save(); g.clip();
  g.fillStyle = '#ff4fd8'; for (let x2 = a - 10; x2 < b + 10; x2 += 16) { g.beginPath(); g.moveTo(x2, gy + 4); g.lineTo(x2 + 8, gy + 4); g.lineTo(x2 + 16, gy - hgt - 6); g.lineTo(x2 + 8, gy - hgt - 6); g.closePath(); g.fill(); } g.restore();
  if (bounce) { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; for (const dx of [-12, 12]) { const X = (a + b) / 2 + dx, Y = gy - hgt - 10; g.beginPath(); g.moveTo(X - 7, Y + 6); g.lineTo(X, Y - 2); g.lineTo(X + 7, Y + 6); g.stroke(); } }
  g.restore();
}
function cityHut(g, x0, x1, flag) { // a gondola station on the roof: a steel frame with a cyan canopy light and the gondola sign (a cabin pictogram)
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(4.2); if (b < -80 || a > VW + 80) return;
  g.strokeStyle = SC.ink; g.lineWidth = 7; for (const x of [a + 6, b - 6]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
  g.strokeStyle = '#8d93a8'; g.lineWidth = 4; for (const x of [a + 6, b - 6]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
  rr(g, a - 6, y1 - 14, b - a + 12, 16, 5); outlineFill(g, '#3a4058', SC.ink, 3);
  g.save(); glow(g, '#37e6ff', 10); g.fillStyle = '#37e6ff'; g.fillRect(a, y1 - 1, b - a, 3); g.restore();
  const m = (a + b) / 2; rr(g, m - 28, y1 - 46, 56, 30, 6); outlineFill(g, '#1d2133', SC.ink, 3);
  g.save(); glow(g, '#ffd23f', 8); g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(m - 20, y1 - 38); g.lineTo(m + 20, y1 - 42); g.stroke(); rr(g, m - 9, y1 - 37, 18, 14, 3); g.stroke(); g.restore();
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, '#37e6ff', 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = '#37e6ff'; g.fill(); g.restore(); }
}
function cityCabin(g, x0, x1, top) { // a gondola cabin: a flat steel roof (Fox stands here), lit windows, wheels on the rail
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(top - 1.3); if (b < -40 || a > VW + 40) return; // W9a: short cabins, so the glowing drop shows under them
  rr(g, a, y + 4, b - a, yb - y - 4, 10); outlineFill(g, '#e8ecf5', SC.ink, 3);
  for (let x = a + 10; x < b - 18; x += 26) { rr(g, x, y + 14, 18, 22, 4); g.fillStyle = '#7fe9ff'; g.fill(); g.strokeStyle = SC.ink; g.lineWidth = 2; g.stroke(); }
  g.fillStyle = '#ff4fd8'; g.fillRect(a + 4, yb - 14, b - a - 8, 5);
  rr(g, a - 2, y - 3, b - a + 4, 10, 4); outlineFill(g, '#8d93a8', SC.ink, 3);
  for (const x of [a + 16, b - 16]) { g.beginPath(); g.arc(x, sy(top - 1.6), 6, 0, 7); outlineFill(g, '#3a4058', SC.ink, 2); g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(x, yb); g.lineTo(x, sy(top - 1.6)); g.stroke(); }
}
function citySign(g, x, live, up) { // a tall hanging neon sign (bottom SIGN[0], top SIGN[1]); live: down chevrons at the bottom (slide!); up: swung up out of the way; not live: raised high
  const K = C.CITY, a = sx(x), b = sx(x + K.SIGN_W); if (b < -60 || a > VW + 60) return;
  const lift = live ? 0 : 3.6, yt = sy(K.SIGN[1] + lift), yb = sy(K.SIGN[0] + lift), m = (a + b) / 2;
  g.strokeStyle = '#8d93a8'; g.lineWidth = 3; g.beginPath(); g.moveTo(m, 0); g.lineTo(m, yt); g.stroke();
  g.save(); if (up) { g.translate(m, yt); g.rotate(-1.25); g.translate(-m, -yt); }
  rr(g, a, yt, b - a, yb - yt, 6); outlineFill(g, '#1d2133', SC.ink, 3);
  g.save(); glow(g, '#ff4fd8', 12); g.strokeStyle = '#ff4fd8'; g.lineWidth = 3; rr(g, a + 5, yt + 5, b - a - 10, yb - yt - 10, 4); g.stroke();
  glow(g, '#37e6ff', 10); g.fillStyle = '#37e6ff'; const n = Math.floor((yb - yt - 50) / 34); for (let i = 0; i < n; i++) { const cy = yt + 24 + i * 34; if (i % 3 === 0) { g.beginPath(); g.arc(m, cy, 8, 0, 7); g.fill(); } else if (i % 3 === 1) { g.beginPath(); g.moveTo(m, cy - 9); g.lineTo(m + 9, cy + 7); g.lineTo(m - 9, cy + 7); g.closePath(); g.fill(); } else g.fillRect(m - 8, cy - 8, 16, 16); }
  if (live && !up) { const k = reduced() ? 1 : 0.6 + 0.4 * Math.sin(R.t * 6); glow(g, '#ffd23f', 10); g.strokeStyle = `rgba(255,210,63,${k.toFixed(2)})`; g.lineWidth = 3.5; g.lineCap = 'round'; for (const dy of [-22, -12]) { g.beginPath(); g.moveTo(m - 8, yb + dy - 4); g.lineTo(m, yb + dy + 4); g.lineTo(m + 8, yb + dy - 4); g.stroke(); } }
  g.restore(); g.restore();
}
function cityBridge(g, x0, x1) { // the steel footbridge over the gap (Plain moves / 3 pits): a deck with cyan rail lights
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  g.strokeStyle = SC.ink; g.lineWidth = 3; for (let x = a + 6; x <= b - 4; x += 36) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke(); g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + 18, y + 30); g.lineTo(x + 36, y + 12); g.stroke(); }
  g.beginPath(); g.moveTo(a, y - 34); g.lineTo(b, y - 34); g.lineWidth = 4; g.stroke(); g.save(); glow(g, '#37e6ff', 8); g.strokeStyle = '#37e6ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(a, y - 35); g.lineTo(b, y - 35); g.stroke(); g.restore();
  rr(g, a - 2, y - 2, b - a + 4, 14, 4); outlineFill(g, '#8d93a8', SC.ink, 3); g.fillStyle = '#5a627c'; for (let x = a + 10; x < b - 6; x += 20) g.fillRect(x, y + 3, 10, 4);
}
function cityZaps(g, w) { // the zap objects: the stuck brake (sparks until zapped, then a green light), the travelator (lit chevrons that run once zapped), the dark billboard (lights up)
  const live = cityLive(w), f = w.fox, tgt = live && w.blast > 0 ? blastTarget(w) : null, t = reduced() ? 0 : R.t;
  for (const z of w.snowZ || []) { const on = !!(tgt && tgt.i === z.i && !blastBayBlocked(w, f.x)), X = sx(z.at[0]), Y = sy(z.at[1]);
    if (z.kind === 'walk') { const [x0, x1] = w.cityL.walks[z.walk], a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) continue;
      rr(g, a, y - 6, b - a, 10, 4); outlineFill(g, '#2c3148', SC.ink, 2); g.save(); if (z.done) glow(g, '#37e6ff', 8); g.strokeStyle = z.done ? '#37e6ff' : '#4a5270'; g.lineWidth = 3;
      const off = z.done ? (t * 60) % 20 : 0; g.beginPath(); g.rect(a, y - 8, b - a, 14); g.clip(); for (let x = a - 20 + off; x < b; x += 20) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 6, y - 1); g.lineTo(x, y + 2); g.stroke(); } g.restore();
      rr(g, X - 9, Y - 10, 18, 24, 4); outlineFill(g, z.done ? '#37e6ff' : '#5a627c', SC.ink, 2); }
    else if (z.kind === 'brake') { if (X < -60 || X > VW + 60) continue; rr(g, X - 14, Y - 12, 28, 24, 5); outlineFill(g, '#3a4058', SC.ink, 3);
      g.save(); glow(g, z.done ? '#5cff8a' : '#ff3b3b', 12); g.fillStyle = z.done ? '#5cff8a' : '#ff3b3b'; g.beginPath(); g.arc(X, Y - 2, 6, 0, 7); g.fill(); g.restore();
      if (!z.done && live) { g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const an = i * 1.6 + t * 9, r = 14 + ((t * 40 + i * 7) % 10); g.beginPath(); g.moveTo(X + Math.cos(an) * 12, Y + 14 + Math.sin(an) * 4); g.lineTo(X + Math.cos(an) * r, Y + 16 + Math.sin(an) * 6); g.stroke(); } } }
    else { if (X < -90 || X > VW + 90) continue; g.strokeStyle = SC.ink; g.lineWidth = 5; for (const dx of [-30, 30]) { g.beginPath(); g.moveTo(X + dx, sy(0)); g.lineTo(X + dx, Y + 30); g.stroke(); }
      rr(g, X - 48, Y - 32, 96, 62, 8); outlineFill(g, z.done ? '#1d2133' : '#2a2e3e', SC.ink, 3);
      if (z.done) { g.save(); glow(g, '#ff4fd8', 14); g.strokeStyle = '#ff4fd8'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(X - 20, Y + 14); g.lineTo(X - 22, Y - 18); g.lineTo(X - 8, Y - 6); g.lineTo(X + 8, Y - 6); g.lineTo(X + 22, Y - 18); g.lineTo(X + 20, Y + 14); g.closePath(); g.stroke();
        glow(g, '#37e6ff', 10); g.fillStyle = '#37e6ff'; for (const dx of [-8, 8]) { g.beginPath(); g.arc(X + dx, Y + 2, 3, 0, 7); g.fill(); } glow(g, '#ffd23f', 10); g.fillStyle = '#ffd23f'; for (let i = 0; i < 5; i++) { const an = i * 1.26 + t * 2; g.beginPath(); g.arc(X + Math.cos(an) * 40, Y + Math.sin(an) * 24, 2.5, 0, 7); g.fill(); } g.restore(); }
      else { g.strokeStyle = '#4a5270'; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 20, Y + 14); g.lineTo(X - 22, Y - 18); g.lineTo(X - 8, Y - 6); g.lineTo(X + 8, Y - 6); g.lineTo(X + 22, Y - 18); g.lineTo(X + 20, Y + 14); g.closePath(); g.stroke(); } }
    if (on) { g.save(); g.strokeStyle = `rgba(55,230,255,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); } }
}
function cityLine(g, w) { // stations, rail, cabins (clipped to the gap while they roll), signs, footbridge
  const live = cityLive(w), K = C.CITY;
  w.cityL.lines.forEach((l, li) => { if (sx(l.b) < -100 || sx(l.a) > VW + 100) return;
    cityHut(g, l.a + 0.6, l.g0 - 0.3, l.flag); cityHut(g, l.g1 + 0.3, l.b - 0.6);
    const ry = sy(-1.6); g.strokeStyle = SC.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(sx(l.g0), ry); g.lineTo(sx(l.g1), ry); g.stroke(); g.strokeStyle = '#8d93a8'; g.lineWidth = 3; g.stroke();
    const cabs = cityCabins(w, li);
    if (live) { g.save(); g.beginPath(); g.rect(sx(l.g0), 0, sx(l.g1) - sx(l.g0), VH); g.clip(); for (const [a, b] of cabs) cityCabin(g, a, b, 0); g.restore(); }
    else { for (const [a, b] of cabs) cityCabin(g, a - K.CL - 1.4, b - K.CL - 1.4, -0.6); cityBridge(g, l.g0, l.g1); }
    g.strokeStyle = '#8d93a8'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(l.g0), sy(7.2)); g.lineTo(sx(l.g1), sy(7.2)); g.stroke();
    for (const x of l.signs) citySign(g, x, live, !!(w.signUp && w.signUp.has(x)));
  });
}
// ---- v0.9 W7a Robot Factory (x7, look 'factory'): steel deck floors with hazard-striped lips, molten-metal pits (orange glow, slow bubbles, heat shimmer,
// striped edges: the danger is plain to see), steel crates and striped girders, and the crane line: gantry stations, the overhead rail, magnet cranes
// (a trolley, cables, a red magnet and the steel plate Fox rides), the stamping presses (slide under; striped head, sparks on the slam; a raised press
// shows down chevrons), conveyor belts (chevrons run at the belt speed), the catwalk (Plain moves / 3 pits) and the zap objects (belt switch, crane clamp,
// jammed gate). No wood, no plants, friendly robot arms only in the backdrop. Static with reduced motion.
const SC_FAC = { ink: '#161a24', frame: '#3a4254', frame2: '#5a647a', suit: '#e8ecf3', teal: '#ff8a1f', teal2: '#ffd2a0', violet: '#ffd23f', rock: '#3e4658', rock2: '#5c667c' };
const PC_FAC = { frame: '#3a4254', frame2: '#5a647a', strip: '#ff8a1f', out: '#161a24', inA: '#ff6a00', inB: '#ffd23f', exA: '#ff8a1f', exB: '#ffd23f', grey: '#8a8f9c' };
function hazard(g, a, y, wd, h) { g.save(); g.beginPath(); g.rect(a, y, wd, h); g.clip(); g.fillStyle = '#ffc42e'; g.fillRect(a, y, wd, h); g.fillStyle = '#1c2130'; for (let x = a - h; x < a + wd + h; x += 2 * h) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + h, y + h); g.lineTo(x + 2 * h, y); g.lineTo(x + h, y); g.closePath(); g.fill(); } g.restore(); }
function facFloor(g, x0, x1, top, bot) { // a steel deck: dark plates with rivets, a bright top plate with a hazard-striped lip
  const a = sx(x0), b = sx(x1), y = sy(top), yb = bot <= -10 ? VH + 10 : sy(bot); if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, yb - y, 5); outlineFill(g, '#2e3546', SC.ink, 4);
  g.strokeStyle = '#3e4658'; g.lineWidth = 2; for (let x = a + 40; x < b - 10; x += 64) { g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x, Math.min(yb, VH)); g.stroke(); }
  g.fillStyle = '#566078'; for (let x = a + 12; x < b - 8; x += 32) for (let yy = y + 26; yy < Math.min(yb - 8, VH); yy += 40) { g.beginPath(); g.arc(x, yy, 2.5, 0, 7); g.fill(); }
  rr(g, a - 3, y - 5, b - a + 6, 14, 3); outlineFill(g, '#8a93a8', SC.ink, 3); hazard(g, a + 2, y + 9, Math.max(0, b - a - 4), 6);
}
function moltenPit(g, x0, x1) { // molten metal: a bright orange surface a little below the deck, slow bubbles, glow up over the edge, striped walls
  const a = sx(x0), b = sx(x1), y = sy(0) + 8, ym = sy(-1.0); if (b < -20 || a > VW + 20) return; const t = reduced() ? 0 : R.t;
  g.fillStyle = '#20242f'; g.fillRect(a, y, b - a, ym - y);
  const gr = g.createLinearGradient(0, ym, 0, VH); gr.addColorStop(0, '#ffd24a'); gr.addColorStop(0.15, '#ff8a1f'); gr.addColorStop(0.6, '#e2400f'); gr.addColorStop(1, '#7a1d08');
  g.fillStyle = gr; g.beginPath(); g.moveTo(a, VH); for (let x = a; x <= b; x += 12) g.lineTo(x, ym + 3 * Math.sin(x * 0.05 + t * 2)); g.lineTo(b, VH); g.closePath(); g.fill();
  const k = reduced() ? 0.75 : 0.6 + 0.4 * Math.sin(t * 2.5); const hz = g.createLinearGradient(0, y - 90, 0, ym); hz.addColorStop(0, 'rgba(255,138,31,0)'); hz.addColorStop(1, `rgba(255,138,31,${(0.55 * k).toFixed(2)})`); g.fillStyle = hz; g.fillRect(a, y - 90, b - a, ym - y + 90);
  g.save(); g.beginPath(); g.rect(a, ym - 20, b - a, VH); g.clip(); for (let i = 0; i < 8; i++) { const span = Math.max(1, b - a), x = a + ((i * 97 + 31) % span), ph = (t * 0.7 + i * 0.37) % 1, r = 4 + (i % 3) * 3; g.globalAlpha = 1 - ph; g.fillStyle = '#ffe58a'; g.beginPath(); g.arc(x, ym + 10 - ph * 18, r * (0.5 + ph), 0, 7); g.fill(); } g.restore();
  g.save(); g.lineWidth = 4; g.strokeStyle = SC.ink; for (const x of [a, b]) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, ym); g.stroke(); } g.restore();
  for (const x of [a - 8, b]) hazard(g, x, y - 4, 8, Math.max(0, ym - y + 4));
}
function facBlock(g, x0, x1, top, bot) { // a steel crate with corner plates and a hazard band
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot); if (b < -40 || a > VW + 40) return;
  rr(g, a, y, b - a, Math.max(8, yb - y), 4); outlineFill(g, '#59627a', SC.ink, 3);
  if (yb - y > 24) hazard(g, a + 4, y + (yb - y) / 2 - 4, b - a - 8, 8);
  g.fillStyle = '#8a93a8'; for (const [x, yy] of [[a + 6, y + 6], [b - 6, y + 6], [a + 6, yb - 6], [b - 6, yb - 6]]) { g.beginPath(); g.arc(x, yy, 2.5, 0, 7); g.fill(); }
}
function facLintel(g, x0, x1, top, bot) { // a low striped girder on 2 chains, down chevrons: "duck under me"
  const a = sx(x0), b = sx(x1), y = sy(top), yb = sy(bot);
  g.strokeStyle = '#8a93a8'; g.lineWidth = 3; for (const x of [a + 8, b - 8]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y + 2); g.stroke(); }
  rr(g, a, y, b - a, Math.max(8, yb - y), 3); outlineFill(g, '#3a4254', SC.ink, 3); hazard(g, a + 3, y + 3, b - a - 6, Math.max(4, Math.min(10, yb - y - 6)));
  g.save(); glow(g, '#ff8a1f', 8); g.strokeStyle = '#ff8a1f'; g.lineWidth = 3; g.lineCap = 'round'; const m = (a + b) / 2;
  for (const dx of [-12, 0, 12]) { g.beginPath(); g.moveTo(m + dx - 5, yb + 4); g.lineTo(m + dx, yb + 10); g.lineTo(m + dx + 5, yb + 4); g.stroke(); } g.restore();
}
function facHut(g, x0, x1, flag) { // a crane station: two steel gantry legs, a striped top beam, a warning lamp and a magnet pictogram; the respawn flag
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(7.2); if (b < -80 || a > VW + 80) return;
  g.strokeStyle = SC.ink; g.lineWidth = 9; for (const x of [a + 8, b - 8]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
  g.strokeStyle = '#6a748c'; g.lineWidth = 5; for (const x of [a + 8, b - 8]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
  g.strokeStyle = '#6a748c'; g.lineWidth = 2; for (let yy = y0 - 30; yy > y1 + 20; yy -= 40) for (const x of [a + 8, b - 8]) { g.beginPath(); g.moveTo(x - 6, yy); g.lineTo(x + 6, yy - 20); g.stroke(); }
  rr(g, a - 6, y1 - 12, b - a + 12, 18, 3); outlineFill(g, '#3a4254', SC.ink, 3); hazard(g, a - 3, y1 - 9, b - a + 6, 12);
  const k = reduced() ? 1 : 0.5 + 0.5 * Math.sin(R.t * 4); g.save(); glow(g, '#ff8a1f', 12 * k); g.fillStyle = `rgba(255,138,31,${(0.5 + 0.5 * k).toFixed(2)})`; g.beginPath(); g.arc((a + b) / 2, y1 - 18, 6, Math.PI, 0); g.fill(); g.restore();
  const m = (a + b) / 2; rr(g, m - 24, sy(4.4), 48, 34, 6); outlineFill(g, '#1f2432', SC.ink, 3);
  g.save(); g.strokeStyle = '#ff3b3b'; g.lineWidth = 6; g.beginPath(); g.arc(m, sy(4.4) + 14, 9, Math.PI, 0); g.stroke(); g.strokeStyle = '#d8dde8'; g.beginPath(); g.moveTo(m - 9, sy(4.4) + 14); g.lineTo(m - 9, sy(4.4) + 22); g.moveTo(m + 9, sy(4.4) + 14); g.lineTo(m + 9, sy(4.4) + 22); g.stroke(); g.restore();
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, '#ffd23f', 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.restore(); }
}
function facCrane(g, x0, x1, top, live) { // a magnet crane: the trolley on the rail (7.2), two cables, the red magnet, and the striped steel plate Fox rides (its top = the floor)
  const a = sx(x0), b = sx(x1), y = sy(top), m = (a + b) / 2, yr = sy(7.2), ym = sy(top + 3.4); if (b < -60 || a > VW + 60) return;
  rr(g, m - 22, yr - 6, 44, 16, 4); outlineFill(g, '#ffc42e', SC.ink, 3); for (const dx of [-12, 12]) { g.beginPath(); g.arc(m + dx, yr - 6, 5, 0, 7); outlineFill(g, '#3a4254', SC.ink, 2); }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(m - 8, yr + 10); g.lineTo(m - 8, ym - 12); g.moveTo(m + 8, yr + 10); g.lineTo(m + 8, ym - 12); g.stroke();
  g.save(); g.lineWidth = 12; g.strokeStyle = SC.ink; g.beginPath(); g.arc(m, ym, 20, Math.PI, 0); g.stroke(); g.lineWidth = 8; g.strokeStyle = '#e8343b'; g.stroke(); g.restore();
  for (const dx of [-20, 20]) { rr(g, m + dx - 6, ym - 2, 12, 10, 2); outlineFill(g, '#d8dde8', SC.ink, 2); }
  if (live) { g.save(); const k = reduced() ? 0.7 : 0.5 + 0.5 * Math.sin(R.t * 8); g.strokeStyle = `rgba(127,233,255,${(0.35 + 0.45 * k).toFixed(2)})`; g.lineWidth = 2; for (const dx of [-14, 0, 14]) { g.beginPath(); g.moveTo(m + dx, ym + 10); g.quadraticCurveTo(m + dx * 1.6, (ym + y) / 2 + 4, m + dx * 2.2, y - 4); g.stroke(); } g.restore(); }
  rr(g, a, y - 2, b - a, 18, 3); outlineFill(g, '#8a93a8', SC.ink, 3); hazard(g, a + 3, y + 8, b - a - 6, 6);
  g.fillStyle = '#566078'; for (let x = a + 10; x < b - 6; x += 22) { g.beginPath(); g.arc(x, y + 3, 2, 0, 7); g.fill(); }
}
function facPress(g, x, bot, live) { // a stamping press: the piston from the ceiling, a heavy striped head (bottom = bot); raised: orange down chevrons (slide when it drops)
  const K = C.CITY, a = sx(x), b = sx(x + K.SIGN_W), m = (a + b) / 2, yt = sy(K.SIGN[1]), yb = sy(live ? bot : C.FACTORY.UP + 3.6); if (b < -60 || a > VW + 60) return;
  g.strokeStyle = SC.ink; g.lineWidth = 14; g.beginPath(); g.moveTo(m, 0); g.lineTo(m, yt + 6); g.stroke(); g.strokeStyle = '#b8c0d0'; g.lineWidth = 8; g.stroke();
  rr(g, a - 8, yt - 10, b - a + 16, 14, 3); outlineFill(g, '#3a4254', SC.ink, 3);
  g.strokeStyle = SC.ink; g.lineWidth = 12; g.beginPath(); g.moveTo(m, yt); g.lineTo(m, yb - 30); g.stroke(); g.strokeStyle = '#d8dde8'; g.lineWidth = 6; g.stroke();
  rr(g, a - 6, yb - 34, b - a + 12, 34, 4); outlineFill(g, '#59627a', SC.ink, 3); hazard(g, a - 3, yb - 14, b - a + 6, 11);
  const down = live && bot < C.CITY.SIGN[0] + 0.15;
  if (live && !down) { const k = reduced() ? 1 : 0.6 + 0.4 * Math.sin(R.t * 6); g.save(); glow(g, '#ff8a1f', 10); g.strokeStyle = `rgba(255,138,31,${k.toFixed(2)})`; g.lineWidth = 3.5; g.lineCap = 'round'; for (const dy of [10, 20]) { g.beginPath(); g.moveTo(m - 8, yb + dy - 4); g.lineTo(m, yb + dy + 4); g.lineTo(m + 8, yb + dy - 4); g.stroke(); } g.restore(); }
  if (down && !reduced()) { g.save(); glow(g, '#ffd23f', 8); g.fillStyle = '#ffd23f'; for (let i = 0; i < 6; i++) { const an = i * 1.05 + R.t * 3, r = 10 + ((R.t * 50 + i * 9) % 16); g.beginPath(); g.arc(m + Math.cos(an) * r * 1.6, yb - 4 + Math.abs(Math.sin(an)) * 4, 2, 0, 7); g.fill(); } g.restore(); }
}
function facBelt(g, x0, x1, v) { // a conveyor belt on the deck: rollers, a dark belt, orange chevrons that run at the belt speed (still when it stands)
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  rr(g, a, y - 8, b - a, 14, 7); outlineFill(g, '#262c3a', SC.ink, 3); for (const x of [a + 7, b - 7]) { g.beginPath(); g.arc(x, y - 1, 5, 0, 7); outlineFill(g, '#8a93a8', SC.ink, 2); }
  const off = reduced() ? 0 : (R.t * v * T) % 22; g.save(); g.beginPath(); g.rect(a + 12, y - 8, b - a - 24, 14); g.clip(); g.strokeStyle = v > 0 ? (v > C.FACTORY.BELT.V0 + 0.1 ? '#ffd23f' : '#ff8a1f') : '#4a5270'; g.lineWidth = 3;
  if (v > C.FACTORY.BELT.V0 + 0.1) glow(g, '#ffd23f', 8); for (let x = a - 22 + off; x < b; x += 22) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 6, y - 1); g.lineTo(x, y + 3); g.stroke(); } g.restore();
}
function facCatwalk(g, x0, x1) { // the steel catwalk over the molten gap (Plain moves / 3 pits): a grated deck, yellow rails, truss underneath
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  g.strokeStyle = SC.ink; g.lineWidth = 3; for (let x = a + 6; x <= b - 4; x += 36) { g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + 18, y + 30); g.lineTo(x + 36, y + 12); g.stroke(); }
  g.strokeStyle = SC.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(a, y - 34); g.lineTo(b, y - 34); g.stroke(); for (let x = a + 6; x <= b - 4; x += 36) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke(); }
  g.strokeStyle = '#ffc42e'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, y - 34); g.lineTo(b, y - 34); g.stroke(); g.beginPath(); g.moveTo(a, y - 17); g.lineTo(b, y - 17); g.stroke();
  rr(g, a - 2, y - 2, b - a + 4, 14, 3); outlineFill(g, '#6a748c', SC.ink, 3); g.strokeStyle = '#3a4254'; g.lineWidth = 2; for (let x = a + 6; x < b - 4; x += 8) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 10); g.stroke(); }
}
function facZaps(g, w) { // the zap objects: the belt switch (a lever box: red until zapped, then green and the belt runs fast), the crane clamp (stuck, sparks; zapped: green, the cranes speed up), the jammed gate (half shut, sparks; zapped: slides open)
  const live = cityLive(w), f = w.fox, tgt = live && w.blast > 0 ? blastTarget(w) : null, t = reduced() ? 0 : R.t;
  for (const z of w.snowZ || []) { const on = !!(tgt && tgt.i === z.i && !blastBayBlocked(w, f.x)), X = sx(z.at[0]), Y = sy(z.at[1]); if (X < -90 || X > VW + 90) continue;
    if (z.kind === 'walk') { g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, sy(0)); g.lineTo(X, Y + 12); g.stroke(); rr(g, X - 13, Y - 14, 26, 28, 4); outlineFill(g, '#3a4254', SC.ink, 3);
      g.save(); g.translate(X, Y + 6); g.rotate(z.done ? 0.7 : -0.7); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -20); g.stroke(); g.beginPath(); g.arc(0, -20, 5, 0, 7); g.fillStyle = z.done ? '#5cff8a' : '#ff3b3b'; g.fill(); g.stroke(); g.restore(); }
    else if (z.kind === 'brake') { rr(g, X - 16, Y - 12, 32, 24, 4); outlineFill(g, '#3a4254', SC.ink, 3); hazard(g, X - 13, Y + 4, 26, 6);
      g.save(); glow(g, z.done ? '#5cff8a' : '#ff3b3b', 12); g.fillStyle = z.done ? '#5cff8a' : '#ff3b3b'; g.beginPath(); g.arc(X, Y - 3, 5, 0, 7); g.fill(); g.restore();
      if (!z.done && live) { g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const an = i * 1.6 + t * 9, r = 14 + ((t * 40 + i * 7) % 10); g.beginPath(); g.moveTo(X + Math.cos(an) * 12, Y + 14 + Math.sin(an) * 4); g.lineTo(X + Math.cos(an) * r, Y + 16 + Math.sin(an) * 6); g.stroke(); } } }
    else { const y0 = sy(0), hgt = 120, open = z.done ? 1 : 0.35; g.strokeStyle = SC.ink; g.lineWidth = 8; for (const dx of [-34, 34]) { g.beginPath(); g.moveTo(X + dx, y0); g.lineTo(X + dx, y0 - hgt); g.stroke(); } g.strokeStyle = '#6a748c'; g.lineWidth = 4; for (const dx of [-34, 34]) { g.beginPath(); g.moveTo(X + dx, y0); g.lineTo(X + dx, y0 - hgt); g.stroke(); }
      const gy = y0 - hgt + 6, gh = (hgt - 10) * (1 - open); rr(g, X - 30, gy, 60, Math.max(6, gh), 3); outlineFill(g, '#59627a', SC.ink, 3); if (gh > 14) hazard(g, X - 27, gy + gh - 12, 54, 9);
      g.save(); glow(g, z.done ? '#5cff8a' : '#ff3b3b', 10); g.fillStyle = z.done ? '#5cff8a' : '#ff3b3b'; g.beginPath(); g.arc(X + 34, y0 - hgt - 8, 5, 0, 7); g.fill(); g.restore();
      if (!z.done && live) { g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { const an = i * 2.1 + t * 8; g.beginPath(); g.moveTo(X - 28, gy + gh); g.lineTo(X - 28 + Math.cos(an) * 12, gy + gh + 6 + Math.sin(an) * 6); g.stroke(); } } }
    if (on) { g.save(); g.strokeStyle = `rgba(255,210,63,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); } }
}
function facRings(g, w, l, li, live) { // v0.9 W7b: the magnet ring chain: a trolley on the rail, a chain down to a big red-and-steel ring; the next ring glows green when a jump now reaches it
  const K = C.FACTORY.RING, f = w.fox, ry = sy(7.2), t = reduced() ? 0 : R.t; let next = -9;
  if (live && f.hang && f.hang.li === li) next = hookAim(w, li, f.hang.j);
  l.hooks.forEach((h, j) => { const [x, y] = live ? hookXY(w, li, j) : [h.x, K.Y], X = sx(x), Y = sy(y), Xt = sx(h.kind === 'swing' ? h.x : x);
    if (X < -80 || X > VW + 80) return;
    rr(g, Xt - 16, ry - 4, 32, 14, 4); outlineFill(g, h.kind === 'fix' ? '#5a647a' : '#ff8a1f', SC.ink, 3); // the trolley (orange = it moves)
    g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(Xt, ry + 8); g.lineTo(X, Y - 0.5 * T); g.stroke(); g.strokeStyle = '#aab3c5'; g.lineWidth = 2.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(Xt, ry + 8); g.lineTo(X, Y - 0.5 * T); g.stroke(); g.setLineDash([]);
    const ok = next === j; g.save(); if (ok) glow(g, '#5cff8a', 22 + 6 * Math.sin(t * 10)); g.lineWidth = 12; g.strokeStyle = SC.ink; g.beginPath(); g.arc(X, Y, 0.45 * T, 0, 7); g.stroke();
    g.lineWidth = 7; g.strokeStyle = ok ? '#5cff8a' : j === (f.hang && f.hang.li === li ? f.hang.j : -1) ? '#ffd23f' : '#e8433b'; g.beginPath(); g.arc(X, Y, 0.45 * T, 0, 7); g.stroke(); g.restore();
    g.fillStyle = '#ffffff'; g.globalAlpha = 0.7; g.beginPath(); g.arc(X - 0.2 * T, Y - 0.25 * T, 3, 0, 7); g.fill(); g.globalAlpha = 1; });
  if (!live) facCatwalk(g, l.g0, l.g1);
}
function facPile(g, w, l, li, live) { // v0.9 W7b: the falling pile: the overhead conveyor with crates, a red warning lamp + floor shadow before a crate drops, steel crates (stripes) stacking into a stair, the exit wall
  const P = C.FACTORY.PILE, t = reduced() ? 0 : R.t, yc = sy(P.Y0 + P.CH + 0.3), a = sx(l.g0 - 3), b = sx(l.g1 + 1.2);
  facBlock(g, l.wall[0], l.wall[1], l.wall[2], -0.2); hazard(g, sx(l.wall[0]) + 4, sy(l.wall[2]) + 4, sx(l.wall[1]) - sx(l.wall[0]) - 8, 8);
  { const X = sx(l.wall[0] + 2.2), Y = sy(l.wall[2] + 1.1), u = 0.32 * T; g.save(); glow(g, '#5cff8a', 12); g.beginPath(); g.moveTo(X - u, Y - u * 0.45); g.lineTo(X + u * 0.2, Y - u * 0.45); g.lineTo(X + u * 0.2, Y - u); g.lineTo(X + u * 1.3, Y); g.lineTo(X + u * 0.2, Y + u); g.lineTo(X + u * 0.2, Y + u * 0.45); g.lineTo(X - u, Y + u * 0.45); g.closePath(); g.fillStyle = '#5cff8a'; g.fill(); g.strokeStyle = SC.ink; g.lineWidth = 3; g.stroke(); g.restore(); } // the exit arrow up on the wall (no text)
  g.fillStyle = SC.ink; g.fillRect(sx(l.g0 - 2.6) - 4, yc, 8, sy(0) - yc); g.fillRect(sx(l.wall[0] + 0.8) - 4, yc, 8, sy(l.wall[2]) - yc); // the conveyor legs (the far one stands on the wall)
  rr(g, a, yc - 10, b - a, 20, 8); outlineFill(g, '#2e3546', SC.ink, 3); g.fillStyle = '#ff8a1f'; for (let x = a + 8 + ((t * 40) % 24); x < b - 8; x += 24) { g.beginPath(); g.moveTo(x, yc - 4); g.lineTo(x + 7, yc); g.lineTo(x, yc + 4); g.fill(); }
  const cr = pileCrates(w, li), seen = new Set();
  for (const q of cr) { const X0 = sx(q.x0), X1 = sx(q.x1), cx = (X0 + X1) / 2;
    if (q.warn || q.fall) { const on = q.fall || Math.sin(t * 18) > -0.3; g.save(); if (on) glow(g, '#ff3b3b', 18); g.fillStyle = on ? '#ff3b3b' : '#7a1d1d'; g.beginPath(); g.arc(cx, yc - 16, 8, Math.PI, 0); g.fill(); g.restore(); // the warning lamp on the conveyor
      const land = sy(q.land), k = q.fall ? Math.min(1, (P.Y0 - q.y) / Math.max(0.1, P.Y0 - q.land)) : 0.25; g.fillStyle = `rgba(0,0,0,${(0.25 + 0.4 * k).toFixed(2)})`; g.beginPath(); g.ellipse(cx, land - 2, (X1 - X0) * (0.35 + 0.2 * k), 6, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,59,59,0.6)'; g.setLineDash([6, 6]); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, sy(q.fall ? q.y : P.Y0)); g.lineTo(cx, land - 8); g.stroke(); g.setLineDash([]); }
    if ((q.warn || q.wait) && !seen.has(q.c)) { seen.add(q.c); const sh = q.warn ? Math.sin(t * 30) * 0.03 : 0; facBlock(g, q.x0 + 0.05 + sh, q.x1 - 0.05 + sh, P.Y0 + P.CH, P.Y0); } // the next crate, hanging under the conveyor
    if (q.landed || q.fall) facBlock(g, q.x0 + 0.03, q.x1 - 0.03, q.y + P.CH, q.y); }
}
function facLine(g, w) { // stations, the overhead rail, belts, cranes (clipped to the gap while they move), presses, catwalk; v0.9 W7b: ring chains, press corridors, falling piles
  const live = cityLive(w), K = C.CITY;
  (w.cityL.walks || []).forEach((q, i) => facBelt(g, q[0], q[1], beltV(w, i)));
  w.cityL.lines.forEach((l, li) => { if (sx(l.b) < -100 || sx(l.a) > VW + 100) return; const k = lineK(l);
    if (k === 'pile') { facHut(g, l.a + 0.6, l.a + 3.4, l.flag); facPile(g, w, l, li, live); return; }
    if (k === 'press') { facHut(g, l.a + 0.4, l.g0 - 0.4, l.flag); const ry = sy(7.2); g.fillStyle = SC.ink; g.fillRect(sx(l.g0), ry - 8, sx(l.g1) - sx(l.g0), 12); g.fillStyle = '#8a93a8'; g.fillRect(sx(l.g0), ry - 6, sx(l.g1) - sx(l.g0), 6); l.signs.forEach((x, k2) => facPress(g, x, pressBot(w, li, k2), live)); return; }
    facHut(g, l.a + 0.6, l.g0 - 0.3, l.flag); facHut(g, l.g1 + 0.3, l.b - 0.6);
    const ry = sy(7.2); g.fillStyle = SC.ink; g.fillRect(sx(l.a), ry - 8, sx(l.b) - sx(l.a), 12); g.fillStyle = '#8a93a8'; g.fillRect(sx(l.a), ry - 6, sx(l.b) - sx(l.a), 6);
    if (k === 'rings') { facRings(g, w, l, li, live); return; }
    const cabs = cityCabins(w, li);
    if (live) { g.save(); g.beginPath(); g.rect(sx(l.g0), 0, sx(l.g1) - sx(l.g0), VH); g.clip(); for (const [a, b] of cabs) facCrane(g, a, b, 0, true); g.restore(); }
    else { for (const [a, b] of cabs) facCrane(g, a - K.CL - 1.4, b - K.CL - 1.4, 2.2, false); facCatwalk(g, l.g0, l.g1); }
    l.signs.forEach((x, k2) => facPress(g, x, pressBot(w, li, k2), live));
  });
}
// ---- v0.9 W2a Spring Meadow (lvl.city.mead): wooden zip towers, the zip-line over the pike river, mushroom caps and vine rings over the bramble
// ravine, the log bridge (Plain moves / 3 pits), the pulley brake and the beehive gate (ZAP objects). R.warn = the warnings on screen this frame
// (danger signs, a pike about to snap, the glowing next ring) in game px: the tip bubble never covers one (game.js tipDodge).
const MW = { wood: '#9a6436', wood2: '#c48a52', dark: '#5a3418', leaf: '#5fbf4a', leaf2: '#8ee06a', water: '#3fa7e0', water2: '#7fd3ff', thorn: '#4a2f4f', thorn2: '#6e4a6a', cap: '#ff5a3c', cap2: '#ffd3c8', rope: '#d9a45a' };
const RIVER_Y = -0.35;
function meadTower(g, x0, x1, top, flag) { // a wooden tower: two log posts, a plank deck roof with a leafy tuft; the respawn flag
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(top); if (b < -80 || a > VW + 80) return;
  for (const x of [a + 8, b - 8]) { rr(g, x - 6, y1, 12, y0 - y1, 4); outlineFill(g, MW.wood, SC.ink, 3); g.strokeStyle = MW.dark; g.lineWidth = 2; for (let yy = y1 + 18; yy < y0 - 6; yy += 22) { g.beginPath(); g.moveTo(x - 4, yy); g.lineTo(x + 3, yy + 5); g.stroke(); } }
  g.strokeStyle = MW.dark; g.lineWidth = 4; g.beginPath(); g.moveTo(a + 8, y0 - 14); g.lineTo(b - 8, y1 + 22); g.moveTo(b - 8, y0 - 14); g.lineTo(a + 8, y1 + 22); g.stroke();
  rr(g, a - 6, y1 - 12, b - a + 12, 16, 4); outlineFill(g, MW.wood2, SC.ink, 3);
  for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(a + (b - a) * (i + 0.5) / 5, y1 - 16, 11, 0, 7); outlineFill(g, i % 2 ? MW.leaf : MW.leaf2, SC.ink, 2.5); }
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, '#ffd23f', 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.restore(); }
}
function meadDanger(g, x, kind) { // a red-and-white warning sign at the edge: a pike (river) or thorns (ravine); a warning (R.warn)
  const X = sx(x), y0 = sy(0), Y = sy(2.2); if (X < -60 || X > VW + 60) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, Y + 10); g.stroke(); g.strokeStyle = MW.wood; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(X, Y - 22); g.lineTo(X + 22, Y + 16); g.lineTo(X - 22, Y + 16); g.closePath(); outlineFill(g, '#ffffff', SC.ink, 3);
  g.beginPath(); g.moveTo(X, Y - 15); g.lineTo(X + 15, Y + 11); g.lineTo(X - 15, Y + 11); g.closePath(); g.strokeStyle = '#e8343b'; g.lineWidth = 4; g.stroke();
  if (kind === 'river') { g.fillStyle = '#2a7fb8'; g.beginPath(); g.ellipse(X, Y + 4, 8, 4, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(X + 6, Y + 4); g.lineTo(X + 11, Y); g.lineTo(X + 11, Y + 8); g.fill(); }
  else { g.strokeStyle = MW.thorn; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X - 8, Y + 7); g.lineTo(X - 2, Y - 3); g.lineTo(X + 3, Y + 7); g.lineTo(X + 8, Y - 1); g.stroke(); }
  R.warn.push({ x0: X - 24, x1: X + 24, y0: Y - 24, y1: Y + 18, k: 'sign' });
}
function meadRiver(g, l, w) { // the river in the gap with two cartoon pike: ripples (warning), a leap with snapping jaws, back under; they stay down near Fox
  const a = sx(l.g0), b = sx(l.g1), ys = sy(RIVER_Y), t = reduced() ? 0 : R.t; if (b < -40 || a > VW + 40) return;
  g.fillStyle = MW.water; g.fillRect(a, ys, b - a, VH - ys + 40); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(a, ys + 26, b - a, 10);
  g.strokeStyle = MW.water2; g.lineWidth = 3; for (let k = 0; k < 2; k++) { g.beginPath(); for (let x = a; x <= b; x += 8) { const y = ys + 6 + k * 16 + Math.sin(x * 0.05 + t * 3 + k) * 3; if (x === a) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, ys); g.lineTo(b, ys); g.stroke();
  const pt = reduced() ? 0 : (w.steps / 60);
  (l.pike || []).forEach((px, i) => {
    const X = sx(px); if (X < -70 || X > VW + 70) return;
    const ps = pikeState(pt, i);
    if (reduced() || ps.mode === 'fin') {
      g.save(); g.beginPath(); g.rect(a - 40, -100, (b - a) + 80, ys + 102); g.clip();
      const fx = X + Math.sin(pt * 2.2 + i) * 10;
      g.fillStyle = '#2a6f3a'; g.beginPath(); g.moveTo(fx - 10, ys + 2); g.lineTo(fx, ys - 12); g.lineTo(fx + 8, ys + 2); g.closePath(); g.fill(); g.strokeStyle = SC.ink; g.lineWidth = 2; g.stroke();
      g.restore(); return;
    }
    if (ps.mode === 'ripple') {
      const k = ps.k; g.strokeStyle = '#ffffff'; g.lineWidth = 3;
      for (let r = 0; r < 3; r++) { g.beginPath(); g.ellipse(X, ys + 2, 10 + r * 9 + k * 8, 3 + r * 2, 0, 0, 7); g.stroke(); }
      R.warn.push({ x0: X - 40, x1: X + 40, y0: ys - 14, y1: ys + 14, k: 'pike' }); return;
    }
    const k = ps.k, y = sy(ps.y), jaw = 0.5 + 0.5 * Math.sin(pt * 22);
    // Clip cleanly at the river surface (ys) so the fish emerges and dives smoothly with zero pop-in/out
    g.save(); g.beginPath(); g.rect(a - 50, -120, (b - a) + 100, ys + 120); g.clip();
    g.save(); g.translate(X, y); g.rotate((k - 0.5) * 1.45);
    g.beginPath(); g.ellipse(0, 0, 32, 13, 0, 0, 7); outlineFill(g, '#5aa05a', SC.ink, 3);
    g.fillStyle = '#c8e8a0'; g.beginPath(); g.ellipse(2, 5, 23, 5.5, 0, 0, Math.PI); g.fill();
    // Friendly spring-bounce stripe on the fish's back
    g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(-2, -9, 14, 3.5, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-30, 0); g.lineTo(-44, -13); g.lineTo(-44, 13); g.closePath(); outlineFill(g, '#4a8a4a', SC.ink, 3);
    g.beginPath(); g.moveTo(27, -2); g.lineTo(44, -4 - 9 * jaw); g.lineTo(29, -8); g.closePath(); outlineFill(g, '#5aa05a', SC.ink, 2.5);
    g.beginPath(); g.moveTo(27, 2); g.lineTo(44, 4 + 7 * jaw); g.lineTo(29, 7); g.closePath(); outlineFill(g, '#5aa05a', SC.ink, 2.5);
    g.beginPath(); g.arc(14, -4, 5.5, 0, 7); outlineFill(g, '#ffffff', SC.ink, 2); g.fillStyle = SC.ink; g.beginPath(); g.arc(15, -4, 2.4, 0, 7); g.fill();
    g.restore(); g.restore();
    // Water splash droplets on exit (k < 0.28) and re-entry (k > 0.72)
    if (k < 0.28 || k > 0.72) {
      const sk = k < 0.28 ? k / 0.28 : (1 - k) / 0.28;
      g.fillStyle = '#ffffff';
      for (let j = 0; j < 6; j++) {
        const dx = (j - 2.5) * 11 * (0.5 + sk * 0.7), dy = Math.sin(Math.PI * sk) * (16 + (j % 3) * 8);
        g.beginPath(); g.arc(X + dx, ys - 3 - dy, 3.5 * (1 - sk * 0.35), 0, 7); g.fill();
      }
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(X, ys + 2, 16 + sk * 22, 4 + sk * 3, 0, 0, 7); g.stroke();
    }
    R.warn.push({ x0: X - 48, x1: X + 48, y0: y - 24, y1: ys + 14, k: 'pike' });
  });
}
function meadBrambles(g, x0, x1) { // the bramble ravine: dark thorny vines with spikes (a fall = back to the flag)
  const a = sx(x0), b = sx(x1), ys = sy(-0.25); if (b < -40 || a > VW + 40) return;
  g.fillStyle = '#2e2236'; g.fillRect(a, ys, b - a, VH - ys + 40);
  for (let k = 0; k < 3; k++) { g.strokeStyle = k ? MW.thorn2 : MW.thorn; g.lineWidth = 7 - k * 2; g.beginPath(); for (let x = a; x <= b; x += 14) { const y = ys + 10 + k * 18 + ((Math.floor(x / 14) + k) % 2 ? -8 : 8); if (x === a) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
    g.fillStyle = '#e8d0ff'; for (let x = a + 7; x < b; x += 28) { const y = ys + 6 + k * 18; g.beginPath(); g.moveTo(x - 3, y + 4); g.lineTo(x, y - 7); g.lineTo(x + 3, y + 4); g.closePath(); g.fill(); } }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, ys); g.lineTo(b, ys); g.stroke();
}
function meadBridge(g, x0, x1) { // the log bridge (the safe route): planks, two rope rails on posts
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; for (let x = a + 4; x <= b - 2; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 34); g.stroke(); }
  g.strokeStyle = MW.rope; g.lineWidth = 3; for (const h of [34, 18]) { g.beginPath(); for (let x = a; x <= b; x += 24) { const yy = y - h + Math.sin(((x - a) / 48) * Math.PI) * 4; if (x === a) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke(); }
  for (let x = a; x < b; x += 16) { rr(g, x, y - 2, Math.min(15, b - x), 14, 3); outlineFill(g, (Math.floor((x - a) / 16) % 2) ? MW.wood : MW.wood2, SC.ink, 2.5); }
}
function meadZip(g, w, l, li, live) { // the zip cable from tower to tower (sagging); the trolley runs on it with a lanyard down to the zip clip on Fox's harness (nothing over his face or ears); speed lines while Fox rides
  const Z = C.MEADOW.ZIP, UP = 1.5, x0 = l.g0 - Z.IN, x1 = l.g1 + Z.OUT, f = w.fox, t = reduced() ? 0 : R.t; if (sx(x1) < -60 || sx(x0) > VW + 60) return;
  const riding = !!(f.hang && f.hang.zip && f.hang.li === li), wob = riding && !reduced() ? Math.sin(t * 30) * 1.5 : 0;
  g.strokeStyle = SC.ink; g.lineWidth = 6; g.beginPath(); for (let k = 0; k <= 40; k++) { const x = x0 + (x1 - x0) * k / 40, y = sy(zipCableY(l, x) + UP) + (k % 2 ? wob : -wob); if (!k) g.moveTo(sx(x), y); else g.lineTo(sx(x), y); } g.stroke();
  g.strokeStyle = '#d8dde8'; g.lineWidth = 2.5; g.stroke();
  const [hx, hy] = live ? zipHandle(w, li) : [x0, Z.Y], X = sx(hx) - 6, Yc = sy(hy + UP), Ye = riding ? sy(f.y + 1.15) : sy(hy + UP - 1.7);
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, Yc); g.lineTo(X, Ye); g.stroke(); g.strokeStyle = '#ff8a1f'; g.lineWidth = 2.5; g.stroke();
  rr(g, X - 13, Yc - 9, 26, 12, 5); outlineFill(g, '#ffc42e', SC.ink, 3); for (const dx of [-6, 6]) { g.beginPath(); g.arc(X + dx, Yc - 9, 4, 0, 7); outlineFill(g, '#566078', SC.ink, 2); }
  if (!riding) { g.beginPath(); g.ellipse(X, Ye + 6, 5, 7, 0, 0, 7); g.strokeStyle = SC.ink; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = '#ff8a1f'; g.lineWidth = 2.5; g.stroke(); }
  if (!riding && live) { const k = 0.5 + 0.5 * Math.sin(t * 6); g.save(); g.strokeStyle = `rgba(255,255,255,${(0.4 + 0.5 * k).toFixed(2)})`; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.arc(X, Ye + 4, 20 + 4 * k, 0, 7); g.stroke(); g.restore(); }
  if (riding && !reduced()) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const yy = sy(f.y + 0.4 + i * 0.3), len = 30 + ((t * 300 + i * 37) % 40); g.beginPath(); g.moveTo(sx(f.x) - 40, yy); g.lineTo(sx(f.x) - 40 - len, yy); g.stroke(); } }
}
function meadCap(g, x, k) { // a big springy mushroom cap (top = the floor), its stalk down into the ravine; k = squash (0..1) after a bounce
  const P = C.MEADOW.CAP, X = sx(x), Y = sy(P.Y), wd = P.W * T / 2, sq = k * 8; if (X < -90 || X > VW + 90) return;
  rr(g, X - 13, Y + 10, 26, VH - Y, 8); outlineFill(g, '#f3e6c8', SC.ink, 3);
  g.beginPath(); g.moveTo(X - wd - sq, Y + 12); g.quadraticCurveTo(X - wd, Y - 26 + sq, X, Y - 30 + sq); g.quadraticCurveTo(X + wd, Y - 26 + sq, X + wd + sq, Y + 12); g.closePath(); outlineFill(g, MW.cap, SC.ink, 3.5);
  g.fillStyle = '#ffffff'; for (const [dx, dy, r] of [[-0.55, -6, 6], [0, -18, 7], [0.5, -8, 5.5], [-0.2, 2, 4], [0.75, 4, 3.5]]) { g.beginPath(); g.arc(X + dx * wd, Y + dy + sq * 0.5, r, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(X - wd + 6, Y + 8, 2 * wd - 12, 4);
}
function meadRings(g, w, l, li, live) { // vine rings: a high branch, a vine down to a ring of twisted vine; the next ring glows green when a jump now reaches it (a warning: R.warn)
  const K = C.FACTORY.RING, f = w.fox, by = sy(7.2), t = reduced() ? 0 : R.t; let next = -9;
  if (live && f.hang && !f.hang.zip && f.hang.li === li) next = hookAim(w, li, f.hang.j);
  rr(g, sx(l.a), by - 10, sx(l.b) - sx(l.a), 18, 9); outlineFill(g, MW.wood, SC.ink, 3);
  for (let x = sx(l.a) + 20; x < sx(l.b); x += 70) { g.beginPath(); g.arc(x, by - 14, 13, 0, 7); outlineFill(g, MW.leaf, SC.ink, 2.5); }
  l.hooks.forEach((h, j) => { const [x, y] = live ? hookXY(w, li, j) : [h.x, K.Y], X = sx(x), Y = sy(y), Xt = sx(h.kind === 'swing' ? h.x : x); if (X < -80 || X > VW + 80) return;
    if (h.kind === 'slide') { rr(g, Xt - 14, by - 6, 28, 14, 6); outlineFill(g, '#ff8a1f', SC.ink, 3); }
    g.strokeStyle = SC.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(Xt, by + 6); g.lineTo(X, Y - 0.45 * T); g.stroke(); g.strokeStyle = '#4f9a3a'; g.lineWidth = 3; g.stroke();
    const ok = next === j, cur = f.hang && !f.hang.zip && f.hang.li === li && f.hang.j === j; g.save(); if (ok) glow(g, '#5cff8a', 24 + 6 * Math.sin(t * 10));
    g.lineWidth = 13; g.strokeStyle = SC.ink; g.beginPath(); g.arc(X, Y, 0.45 * T, 0, 7); g.stroke(); g.lineWidth = 8; g.strokeStyle = ok ? '#5cff8a' : cur ? '#ffd23f' : MW.rope; g.stroke(); g.restore();
    g.fillStyle = MW.leaf2; for (const an of [0.6, 2.4, 4.2]) { g.beginPath(); g.ellipse(X + Math.cos(an) * 0.45 * T, Y + Math.sin(an) * 0.45 * T, 6, 3.5, an, 0, 7); g.fill(); }
    if (ok) R.warn.push({ x0: X - 0.45 * T - 16, x1: X + 0.45 * T + 16, y0: Y - 0.45 * T - 16, y1: Y + 0.45 * T + 16, k: 'ring' }); });
}
function meadLine(g, w) { // every meadow section: towers, the danger under the gap (river / brambles), its set-piece; Plain moves / 3 pits: the log bridge
  const live = cityLive(w);
  w.cityL.lines.forEach((l, li) => { if (sx(l.b) < -120 || sx(l.a) > VW + 120) return; const k = lineK(l);
    if (k === 'zip') meadRiver(g, l, w); else meadBrambles(g, l.g0, l.g1);
    meadTower(g, l.a + 0.6, l.g0 - 0.2, k === 'zip' ? C.MEADOW.ZIP.Y + 1.9 : 4.4, l.flag); meadTower(g, l.g1 + 0.2, l.b - 0.6, k === 'zip' ? C.MEADOW.ZIP.Y + 1.9 : 4.4);
    if (!live) { meadBridge(g, l.g0, l.g1); if (k === 'caps') l.caps.forEach((x) => meadCap(g, x, 0)); return; }
    meadDanger(g, l.g0 - 0.9, k === 'zip' ? 'river' : 'thorns');
    if (k === 'zip') meadZip(g, w, l, li, live);
    else if (k === 'caps') l.caps.forEach((x) => meadCap(g, x, R.cap && Math.abs(R.cap.x - x) < 0.1 ? 1 - R.cap.t / 0.25 : 0));
    else meadRings(g, w, l, li, live); });
}
function meadZaps(g, w) { // the zap objects: the pulley brake (a clamp on the zip wheel: red until zapped, then green, the wheel spins, a faster ride), the beehive gate (shut; zapped: it swings open, bees out happily)
  const live = cityLive(w), f = w.fox, tgt = live && w.blast > 0 ? blastTarget(w) : null, t = reduced() ? 0 : R.t;
  for (const z of w.snowZ || []) { const on = !!(tgt && tgt.i === z.i && !blastBayBlocked(w, f.x)), X = sx(z.at[0]), Y = sy(z.at[1]); if (X < -90 || X > VW + 90) continue;
    if (z.kind === 'brake') { g.save(); g.translate(X, Y); g.rotate(z.done ? t * 6 : 0); g.beginPath(); g.arc(0, 0, 13, 0, 7); outlineFill(g, '#c9d1de', SC.ink, 3); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.strokeStyle = SC.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(11, 0); g.stroke(); } g.restore();
      rr(g, X - 18, Y + 9, 36, 10, 3); outlineFill(g, z.done ? '#5cff8a' : '#ff3b3b', SC.ink, 3); }
    else { const y0 = sy(0), hgt = 110, open = z.done ? 1 : 0; for (const dx of [-30, 30]) { rr(g, X + dx - 5, y0 - hgt, 10, hgt, 3); outlineFill(g, MW.wood, SC.ink, 3); }
      rr(g, X - 34, y0 - hgt - 10, 68, 12, 4); outlineFill(g, MW.wood2, SC.ink, 3);
      g.save(); g.translate(X - 25, y0 - 20); g.scale(1 - 0.85 * open, 1); for (let i = 0; i < 3; i++) { rr(g, 0, -60 + i * 22, 50, 8, 2); outlineFill(g, MW.wood2, SC.ink, 2); } g.restore();
      const hy = Y; rr(g, X - 4, hy + 18, 8, y0 - hgt - 10 - hy - 18, 2); outlineFill(g, MW.wood, SC.ink, 2.5); g.beginPath(); g.ellipse(X, hy, 20, 24, 0, 0, 7); outlineFill(g, '#ffc42e', SC.ink, 3); g.strokeStyle = '#a8740e'; g.lineWidth = 3; for (const dy of [-10, 0, 10]) { g.beginPath(); g.ellipse(X, hy + dy, 18 - Math.abs(dy) * 0.6, 3, 0, 0, Math.PI); g.stroke(); }
      g.fillStyle = SC.ink; g.beginPath(); g.arc(X, hy + 10, 4, 0, 7); g.fill();
      const nb = z.done ? 5 : 2; for (let i = 0; i < nb; i++) { const an = t * (z.done ? 3 : 5) + i * 1.9, r = z.done ? 30 + 10 * Math.sin(t * 2 + i) : 26, bx = X + Math.cos(an) * r, by = hy - 6 + Math.sin(an * 1.3) * r * 0.6;
        g.beginPath(); g.ellipse(bx, by, 5, 3.5, 0, 0, 7); outlineFill(g, '#ffd23f', SC.ink, 1.5); g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.ellipse(bx - 1, by - 4, 3, 2, 0, 0, 7); g.fill(); } }
    if (on) { g.save(); g.strokeStyle = `rgba(255,210,63,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); } }
}
// ---- v0.9 W4a Red Canyon (lvl.city.canyon): steel scaffold stations on red rock, the canyon drop under the cart rail (a steel trestle with broken spans),
// crumbling red-rock slabs over the chasm (a crack = a warning, R.warn 'crack'), geysers over the boiling mud pool, the steel bridge (Plain moves / 3 pits),
// the rail switch lever and the old mine gate (ZAP objects; wood only for old mine props). R.warn: danger signs, cracking slabs.
const CW = { rock: '#c4532f', rock2: '#e27a4a', rock3: '#f2a070', dark: '#7a2e1d', abyss: '#2b0f0b', abyss2: '#4a1a12', steel: '#8b95a8', steel2: '#4b5466', rail: '#c9ced8', rust: '#b5562a', mud: '#6b4232', mud2: '#9a6248', steam: '#f4f1ec', stripe: '#ffcf33', wood: '#8a5a32', wood2: '#b37a45' };
function canStation(g, x0, x1, top, flag) { // a steel scaffold: two I-beam posts, cross bracing, a deck with hazard stripes; red rock mesa under it; the respawn flag
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(top); if (b < -80 || a > VW + 80) return;
  for (const x of [a + 8, b - 8]) { rr(g, x - 6, y1, 12, y0 - y1, 2); outlineFill(g, CW.steel, SC.ink, 3); g.fillStyle = CW.steel2; g.fillRect(x - 2, y1 + 4, 4, y0 - y1 - 8); }
  g.strokeStyle = CW.steel2; g.lineWidth = 4; g.beginPath(); g.moveTo(a + 8, y0 - 12); g.lineTo(b - 8, y1 + 20); g.moveTo(b - 8, y0 - 12); g.lineTo(a + 8, y1 + 20); g.stroke();
  rr(g, a - 6, y1 - 12, b - a + 12, 14, 3); outlineFill(g, CW.steel2, SC.ink, 3);
  g.save(); g.beginPath(); g.rect(a - 4, y1 - 10, b - a + 8, 10); g.clip(); g.fillStyle = CW.stripe; for (let x = a - 20; x < b + 10; x += 22) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x + 10, y1 - 10); g.lineTo(x + 20, y1 - 10); g.lineTo(x + 10, y1); g.closePath(); g.fill(); } g.restore();
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, '#ffd23f', 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.restore(); }
}
function canDanger(g, x, kind) { // a yellow-and-black warning sign at the edge: a drop (canyon), a crack (bridge) or steam (mud pool); a warning (R.warn)
  const X = sx(x), y0 = sy(0), Y = sy(2.2); if (X < -60 || X > VW + 60) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, Y + 12); g.stroke(); g.strokeStyle = CW.steel; g.lineWidth = 3; g.stroke();
  g.save(); g.translate(X, Y); g.rotate(Math.PI / 4); rr(g, -17, -17, 34, 34, 4); outlineFill(g, CW.stripe, SC.ink, 3); g.restore();
  g.strokeStyle = SC.ink; g.fillStyle = SC.ink; g.lineWidth = 3;
  if (kind === 'drop') { g.beginPath(); g.moveTo(X - 11, Y - 4); g.lineTo(X - 2, Y - 4); g.lineTo(X - 2, Y + 11); g.stroke(); g.beginPath(); g.moveTo(X + 6, Y - 2); g.lineTo(X + 6, Y + 8); g.moveTo(X + 2, Y + 4); g.lineTo(X + 6, Y + 9); g.lineTo(X + 10, Y + 4); g.stroke(); }
  else if (kind === 'crack') { g.beginPath(); g.moveTo(X - 10, Y + 4); g.lineTo(X - 3, Y - 2); g.lineTo(X + 1, Y + 6); g.lineTo(X + 5, Y - 6); g.lineTo(X + 10, Y + 2); g.stroke(); }
  else { for (const dx of [-6, 0, 6]) { g.beginPath(); g.moveTo(X + dx, Y + 9); g.bezierCurveTo(X + dx - 5, Y + 3, X + dx + 5, Y - 2, X + dx, Y - 9); g.stroke(); } }
  R.warn.push({ x0: X - 26, x1: X + 26, y0: Y - 26, y1: Y + 22, k: 'sign' });
}
function canChasm(g, x0, x1) { // the canyon drop: jagged red rock walls going down into a dark gorge (a fall = back to the flag)
  const a = sx(x0), b = sx(x1), ys = sy(0); if (b < -40 || a > VW + 40) return;
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, CW.abyss2); gr.addColorStop(1, CW.abyss); g.fillStyle = gr; g.fillRect(a, ys, b - a, VH - ys + 40);
  g.fillStyle = 'rgba(255,140,80,0.10)'; for (let k = 1; k < 4; k++) g.fillRect(a, ys + k * 34, b - a, 6); // far rock layers
  for (const [e, s] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(e, ys); for (let k = 0; k <= 6; k++) g.lineTo(e + s * (k % 2 ? 22 : 8), ys + k * 26); g.lineTo(e, VH + 40); g.closePath(); outlineFill(g, CW.rock, SC.ink, 3); }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, ys); g.lineTo(b, ys); g.globalAlpha = 0.25; g.stroke(); g.globalAlpha = 1;
}
function canMud(g, x0, x1) { // the boiling mud pool: brown mud with bubbles that pop and wisps of steam (hot: a fall = back to the flag)
  const a = sx(x0), b = sx(x1), y0 = sy(0), ys = sy(-1.3), t = reduced() ? 0 : R.t; if (b < -40 || a > VW + 40) return;
  const gw = g.createLinearGradient(0, y0, 0, ys); gw.addColorStop(0, CW.abyss2); gw.addColorStop(1, '#5a2414'); g.fillStyle = gw; g.fillRect(a, y0, b - a, ys - y0); // the pit walls down to the mud
  for (const [e, s2] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(e, y0); g.lineTo(e + s2 * 14, y0 + 20); g.lineTo(e + s2 * 6, ys + 10); g.lineTo(e, ys + 10); g.closePath(); outlineFill(g, CW.rock, SC.ink, 3); }
  const gm = g.createLinearGradient(0, ys, 0, VH); gm.addColorStop(0, '#b0683e'); gm.addColorStop(0.3, CW.mud); gm.addColorStop(1, '#3e2219'); g.fillStyle = gm; g.fillRect(a, ys, b - a, VH - ys + 40);
  g.save(); glow(g, '#ff8a3d', 14); g.fillStyle = '#d9834f'; g.fillRect(a, ys, b - a, 5); g.restore(); // hot
  if (!reduced()) { g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3; for (let x = a + 30, i = 0; x < b; x += 70, i++) { const ph = ((t * 0.6 + i * 0.29) % 1 + 1) % 1, yy = ys - 6 - ph * 40; g.globalAlpha = 1 - ph; g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x - 6, yy - 8, x + 6, yy - 14, x, yy - 22); g.stroke(); } g.globalAlpha = 1; } // steam wisps
  for (let x = a + 18, i = 0; x < b; x += 46, i++) { const ph = ((t * 0.9 + i * 0.37) % 1 + 1) % 1, r = 4 + 9 * ph; g.beginPath(); g.arc(x, ys + 4 - r * 0.4, r, Math.PI, 0); g.strokeStyle = SC.ink; g.lineWidth = 2.5; g.stroke(); g.fillStyle = CW.mud2; g.fill(); }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, ys); g.lineTo(b, ys); g.stroke();
}
function canBridge(g, x0, x1) { // the steel bridge (the safe route): a grey girder deck with rivets and a railing
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  g.strokeStyle = SC.ink; g.lineWidth = 4; for (let x = a + 4; x <= b - 2; x += 52) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 32); g.stroke(); }
  g.strokeStyle = CW.steel2; g.lineWidth = 4; g.beginPath(); g.moveTo(a, y - 32); g.lineTo(b, y - 32); g.stroke(); g.strokeStyle = CW.steel; g.lineWidth = 2; g.stroke();
  rr(g, a, y - 2, b - a, 14, 2); outlineFill(g, CW.steel, SC.ink, 3); g.fillStyle = CW.steel2; for (let x = a + 8; x < b; x += 18) { g.beginPath(); g.arc(x, y + 5, 2.2, 0, 7); g.fill(); }
  g.strokeStyle = CW.steel2; g.lineWidth = 3; g.beginPath(); for (let x = a; x < b - 20; x += 40) { g.moveTo(x, y + 12); g.lineTo(x + 20, y + 30); g.lineTo(x + 40, y + 12); } g.stroke();
}
function canRail(g, w, l) { // the cart rail over the drop: a steel trestle (legs into the gorge), two rails, broken spans with twisted ends (the cart hops them)
  const P = C.CANYON.CART, x0 = l.g0 - P.IN - 1, x1 = l.g1 + P.OUT + 1, br = l.breaks || [], inBr = (x) => br.some(([b0, b1]) => x > b0 && x < b1);
  for (let x = Math.ceil(x0); x <= x1; x += 2.2) { if (inBr(x) || x < l.g0 || x > l.g1) continue; const X = sx(x); if (X < -30 || X > VW + 30) continue; const Y = sy(cartRailY(l, x)) + 6; g.strokeStyle = SC.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - 14, VH + 20); g.moveTo(X, Y); g.lineTo(X + 14, VH + 20); g.stroke(); g.strokeStyle = CW.steel2; g.lineWidth = 3; g.stroke(); }
  const seg = (a, b) => { const p = []; for (let x = a; x <= b + 1e-6; x += 0.25) p.push([sx(x), sy(cartRailY(l, x))]); return p; }, cuts = [x0, ...br.flat(), x1];
  for (let i = 0; i < cuts.length; i += 2) { const p = seg(cuts[i], cuts[i + 1]); if (p.length < 2 || p[p.length - 1][0] < -30 || p[0][0] > VW + 30) continue;
    g.fillStyle = CW.steel2; for (const [X, Y] of p.filter((_, k) => k % 3 === 0)) g.fillRect(X - 5, Y - 1, 10, 7); // sleepers (steel)
    for (const [w2, c] of [[6, SC.ink], [3, CW.rail]]) { g.strokeStyle = c; g.lineWidth = w2; g.beginPath(); p.forEach(([X, Y], k) => (k ? g.lineTo(X, Y - 2) : g.moveTo(X, Y - 2))); g.stroke(); } }
  for (const [b0, b1] of br) for (const [x, s] of [[b0, 1], [b1, -1]]) { const X = sx(x), Y = sy(cartRailY(l, x)) - 2; g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + s * 10, Y - 9); g.stroke(); g.strokeStyle = CW.rust; g.lineWidth = 2.5; g.stroke(); } // twisted ends
}
function canCart(g, X, Y, tilt, front) { // a riveted steel ore cart (rust patches), 2 wheels; front = only the front panel (drawn over Fox's legs)
  const wd = 1.9 * T, h = 0.95 * T; g.save(); g.translate(X, Y); g.rotate(tilt);
  if (!front) for (const dx of [-wd * 0.3, wd * 0.3]) { g.beginPath(); g.arc(dx, -2, 11, 0, 7); outlineFill(g, '#3d4250', SC.ink, 3); g.strokeStyle = CW.rail; g.lineWidth = 2.5; g.beginPath(); g.moveTo(dx - 7, -2); g.lineTo(dx + 7, -2); g.stroke(); }
  g.beginPath(); g.moveTo(-wd / 2, -h); g.lineTo(wd / 2, -h); g.lineTo(wd / 2 - 8, -8); g.lineTo(-wd / 2 + 8, -8); g.closePath(); outlineFill(g, '#7f8a9c', SC.ink, 4);
  g.fillStyle = CW.rust; g.beginPath(); g.ellipse(-wd * 0.18, -h * 0.45, 10, 6, 0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(wd * 0.22, -h * 0.7, 7, 4, -0.2, 0, 7); g.fill();
  g.fillStyle = CW.steel2; g.fillRect(-wd / 2, -h - 2, wd, 6); for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(-wd / 2 + 10 + k * (wd - 20) / 4, -h + 10, 2.2, 0, 7); g.fill(); }
  g.fillStyle = CW.stripe; g.fillRect(wd / 2 - 14, -h + 14, 8, h - 26); g.restore();
}
function canCartLine(g, w, l, li, live) { // the cart: parked at station A (an arrow over it), riding with Fox (sparks and speed lines), back again after a ride
  const P = C.CANYON.CART, f = w.fox, t = reduced() ? 0 : R.t, riding = !!(f.hang && f.hang.cart && f.hang.li === li);
  const [hx, hy] = live ? zipHandle(w, li) : [l.g0 - P.IN, P.Y]; if (sx(hx) < -90 || sx(hx) > VW + 90) return;
  const tilt = riding ? Math.atan2(cartRailY(l, hx + 0.2) - cartRailY(l, hx - 0.2), 0.4) * -0.8 : 0;
  canCart(g, sx(hx), sy(hy) - 8, tilt, false);
  if (!riding && live) { const up = 5 * Math.sin(t * 5); g.save(); g.translate(sx(hx), sy(hy) - 0.95 * T - 52 - up); g.beginPath(); g.moveTo(-16, -7); g.lineTo(4, -7); g.lineTo(4, -15); g.lineTo(20, 0); g.lineTo(4, 15); g.lineTo(4, 7); g.lineTo(-16, 7); g.closePath(); outlineFill(g, CW.stripe, SC.ink, 3); g.restore(); }
  if (riding && !reduced()) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const yy = sy(f.y + 0.3 + i * 0.32), len = 30 + ((t * 300 + i * 37) % 40); g.beginPath(); g.moveTo(sx(f.x) - 44, yy); g.lineTo(sx(f.x) - 44 - len, yy); g.stroke(); }
    if (f.hang.jy <= 0) for (let i = 0; i < 3; i++) { const a = t * 40 + i * 2.1; g.strokeStyle = i % 2 ? '#ffd23f' : '#ff8a1f'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx(f.x) - 20, sy(hy) - 2); g.lineTo(sx(f.x) - 30 - 10 * Math.abs(Math.cos(a)), sy(hy) - 10 * Math.abs(Math.sin(a))); g.stroke(); } }
}
function canSlabs(g, w, l, li, live) { // the crumbling bridge: red rock slabs; a slab Fox stood on cracks (lines grow, it shakes, dust) = a warning; then it drops away
  const P = C.CANYON.SLAB, t = reduced() ? 0 : R.t;
  for (const q of slabsOf(w, li)) { const a = sx(q.x0), b = sx(q.x1); if (b < -40 || a > VW + 40) continue;
    if (q.miss && live) { for (const [x, s] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(x, sy(0)); g.lineTo(x + s * 10, sy(0) + 10); g.lineTo(x, sy(0) + 22); g.closePath(); outlineFill(g, CW.rock, SC.ink, 2.5); } continue; } // already gone: broken stubs
    const sh = q.crack > 0 && !q.gone && !reduced() ? Math.sin(t * 70 + q.i) * 2 * q.crack : 0, y = sy(live ? q.y : 0); if (y > VH + 60) continue;
    g.save(); g.translate(sh, 0); g.beginPath(); g.moveTo(a + 1, y); g.lineTo(b - 1, y); g.lineTo(b - 6, y + 22); g.lineTo(b - 14, y + 30); g.lineTo(a + 12, y + 28); g.lineTo(a + 5, y + 20); g.closePath(); outlineFill(g, q.crack > 0 ? CW.rock : CW.rock2, SC.ink, 3);
    g.fillStyle = CW.rock3; g.fillRect(a + 4, y + 3, b - a - 8, 4);
    if (q.crack > 0 && live) { const n = 1 + Math.floor(q.crack * 4); g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); for (let k = 0; k < n; k++) { const cx = a + (b - a) * (0.2 + 0.2 * k); g.moveTo(cx, y); g.lineTo(cx + 6, y + 9); g.lineTo(cx - 4, y + 16); g.lineTo(cx + 3, y + 26); } g.stroke();
      if (!q.gone) { g.strokeStyle = `rgba(255,70,40,${(0.5 + 0.5 * Math.sin(t * 18)).toFixed(2)})`; g.lineWidth = 3; g.strokeRect(a + 2, y - 2, b - a - 4, 30); R.warn.push({ x0: a - 6, x1: b + 6, y0: y - 12, y1: y + 34, k: 'crack' }); } }
    g.restore(); }
}
function canGeyser(g, x, k, live) { // a geyser: a rock vent ring in the mud, a steam plume up to the floor line with a puffy top (the bounce); k = squash after a bounce
  const P = C.CANYON.GEY, X = sx(x), Y = sy(P.Y), wd = P.W * T / 2, t = reduced() ? 0 : R.t; if (X < -90 || X > VW + 90) return;
  const ys = sy(-1.3); g.beginPath(); g.ellipse(X, ys + 2, wd * 0.5, 8, 0, 0, 7); outlineFill(g, CW.dark, SC.ink, 3); // the vent in the mud
  if (!live) return;
  g.save(); g.globalAlpha = 0.85; const gr = g.createLinearGradient(0, Y, 0, ys); gr.addColorStop(0, CW.steam); gr.addColorStop(1, 'rgba(244,241,236,0.35)'); g.fillStyle = gr;
  g.beginPath(); g.moveTo(X - wd * 0.35, ys); g.quadraticCurveTo(X - wd * 0.6 + Math.sin(t * 6) * 4, (Y + ys) / 2, X - wd * 0.8, Y + 6); g.lineTo(X + wd * 0.8, Y + 6); g.quadraticCurveTo(X + wd * 0.6 + Math.sin(t * 6 + 1) * 4, (Y + ys) / 2, X + wd * 0.35, ys); g.closePath(); g.fill(); g.restore();
  const sq = k * 6; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(X + i * wd * 0.38, Y - 4 + sq + Math.sin(t * 7 + i) * 2 - (2 - Math.abs(i)) * 5, 13 - Math.abs(i) * 1.5, 0, 7); outlineFill(g, '#ffffff', '#8d8a86', 2.5); }
}
function canyonLine(g, w) { // every canyon section: stations, the danger under the gap (drop / mud), its set-piece; Plain moves / 3 pits: the steel bridge
  const live = cityLive(w);
  w.cityL.lines.forEach((l, li) => { if (sx(l.b) < -120 || sx(l.a) > VW + 120) return; const k = lineK(l);
    if (k === 'geyser') canMud(g, l.g0, l.g1); else canChasm(g, l.g0, l.g1);
    canStation(g, l.a + 0.6, l.g0 - 0.2, 4.2, l.flag); canStation(g, l.g1 + 0.2, l.b - 0.6, 4.2);
    if (!live) { canBridge(g, l.g0, l.g1); if (k === 'geyser') l.caps.forEach((x) => canGeyser(g, x, 0, false)); if (k === 'cart') canCartLine(g, w, l, li, false); return; }
    canDanger(g, l.g0 - 0.9, k === 'cart' ? 'drop' : k === 'crumble' ? 'crack' : 'steam');
    if (k === 'cart') { canRail(g, w, l); canCartLine(g, w, l, li, live); }
    else if (k === 'crumble') canSlabs(g, w, l, li, live);
    else l.caps.forEach((x) => canGeyser(g, x, R.cap && Math.abs(R.cap.x - x) < 0.1 ? 1 - R.cap.t / 0.25 : 0, live)); });
}
function canyonZaps(g, w) { // the zap objects: the rail switch lever (red, zapped: green + TURBO arrows, a faster cart), the old mine gate (shut timber boards; zapped: they burst open, a lantern lights)
  const live = cityLive(w), f = w.fox, tgt = live && w.blast > 0 ? blastTarget(w) : null, t = reduced() ? 0 : R.t;
  for (const z of w.snowZ || []) { const on = !!(tgt && tgt.i === z.i && !blastBayBlocked(w, f.x)), X = sx(z.at[0]), Y = sy(z.at[1]); if (X < -90 || X > VW + 90) continue;
    if (z.kind === 'brake') { const y0 = sy(0); rr(g, X - 4, Y + 12, 8, y0 - Y - 12, 2); outlineFill(g, CW.steel2, SC.ink, 2.5); rr(g, X - 18, Y - 4, 36, 20, 4); outlineFill(g, '#3d4250', SC.ink, 3);
      g.save(); g.translate(X, Y + 2); g.rotate(z.done ? 0.7 : -0.7); rr(g, -3, -26, 6, 26, 3); outlineFill(g, CW.steel, SC.ink, 2.5); g.beginPath(); g.arc(0, -27, 7, 0, 7); outlineFill(g, z.done ? '#5cff8a' : '#ff3b3b', SC.ink, 2.5); g.restore();
      if (z.done) { g.fillStyle = '#5cff8a'; for (let i = 0; i < 2; i++) { const xx = X + 24 + i * 14 + ((t * 30) % 14); g.beginPath(); g.moveTo(xx, Y - 2); g.lineTo(xx + 9, Y + 6); g.lineTo(xx, Y + 14); g.closePath(); g.fill(); } } }
    else { const y0 = sy(0), hgt = 110, open = z.done ? 1 : 0; for (const dx of [-32, 32]) { rr(g, X + dx - 6, y0 - hgt, 12, hgt, 2); outlineFill(g, CW.wood, SC.ink, 3); }
      rr(g, X - 40, y0 - hgt - 12, 80, 14, 2); outlineFill(g, CW.wood2, SC.ink, 3);
      for (let i = 0; i < 4; i++) { g.save(); g.translate(X - 26 + (open ? (i - 1.5) * 26 : 0), y0 - 24 - i * 22 - (open ? 30 + i * 6 : 0)); g.rotate(open ? (i - 1.5) * 0.5 : (i % 2 ? 0.06 : -0.06)); rr(g, 0, -6, 52, 12, 2); outlineFill(g, CW.wood2, SC.ink, 2); g.restore(); }
      g.strokeStyle = SC.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(X, y0 - hgt); g.lineTo(X, y0 - hgt + 14); g.stroke(); g.save(); if (z.done) glow(g, '#ffd23f', 18); g.beginPath(); g.arc(X, y0 - hgt + 22, 9, 0, 7); outlineFill(g, z.done ? '#ffe680' : '#7a6a40', SC.ink, 2.5); g.restore();
      if (z.done && !reduced()) { g.fillStyle = 'rgba(230,180,130,0.5)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(X - 20 + i * 14, y0 - 30 - ((t * 20 + i * 9) % 30), 8, 0, 7); g.fill(); } } }
    if (on) { g.save(); g.strokeStyle = `rgba(255,210,63,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); } }
}

// ---- v0.9 W5a Moon (lvl.city.moon): lunar launchpad stations, glowing indigo Crater Chasm under the lunar rover rail (broken spans),
// trembling asteroid slabs over a low-grav abyss (R.warn 'crack'), glowing cyan lunar vent geysers over a moon-lava fissure, lunar steel bridge (Plain / 3 pits),
// Turbo Relay tower + Meteor Barrier crystal gate (ZAP objects). R.warn: danger signs, cracking slabs.
const MNW = { rock: '#7d88a8', rock2: '#a4b0cf', rock3: '#d0daf0', dark: '#2d3552', abyss: '#0a0e22', abyss2: '#1a2244', steel: '#9aa8c4', steel2: '#465272', rail: '#d8e4ff', cyan: '#60e6ff', violet: '#9d6bff', lava: '#5c2a8c', lava2: '#b04cff', stripe: '#ffd23f', rover: '#dce6f8', rover2: '#5c6b8f' };
function moonStation(g, x0, x1, top, flag) {
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(top); if (b < -80 || a > VW + 80) return;
  for (const x of [a + 8, b - 8]) { rr(g, x - 6, y1, 12, y0 - y1, 3); outlineFill(g, MNW.steel, SC.ink, 3); g.fillStyle = MNW.cyan; g.fillRect(x - 2, y1 + 10, 4, y0 - y1 - 20); }
  g.strokeStyle = MNW.steel2; g.lineWidth = 3.5; g.beginPath(); g.moveTo(a + 8, y0 - 12); g.lineTo(b - 8, y1 + 18); g.moveTo(b - 8, y0 - 12); g.lineTo(a + 8, y1 + 18); g.stroke();
  rr(g, a - 6, y1 - 12, b - a + 12, 14, 4); outlineFill(g, MNW.steel2, SC.ink, 3);
  g.fillStyle = MNW.cyan; for (let x = a + 8; x < b - 8; x += 28) { g.beginPath(); g.arc(x, y1 - 5, 3, 0, 7); g.fill(); }
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, MNW.cyan, 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = MNW.cyan; g.fill(); g.restore(); }
}
function moonDanger(g, x, kind) {
  const X = sx(x), y0 = sy(0), Y = sy(2.2); if (X < -60 || X > VW + 60) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, Y + 12); g.stroke(); g.strokeStyle = MNW.steel; g.lineWidth = 3; g.stroke();
  g.save(); g.translate(X, Y); g.rotate(Math.PI / 4); rr(g, -17, -17, 34, 34, 4); outlineFill(g, MNW.stripe, SC.ink, 3); g.restore();
  g.strokeStyle = SC.ink; g.fillStyle = SC.ink; g.lineWidth = 3;
  if (kind === 'drop') { g.beginPath(); g.moveTo(X - 11, Y - 4); g.lineTo(X - 2, Y - 4); g.lineTo(X - 2, Y + 11); g.stroke(); g.beginPath(); g.moveTo(X + 6, Y - 2); g.lineTo(X + 6, Y + 8); g.moveTo(X + 2, Y + 4); g.lineTo(X + 6, Y + 9); g.lineTo(X + 10, Y + 4); g.stroke(); }
  else if (kind === 'crack') { g.beginPath(); g.moveTo(X - 10, Y + 4); g.lineTo(X - 3, Y - 2); g.lineTo(X + 1, Y + 6); g.lineTo(X + 5, Y - 6); g.lineTo(X + 10, Y + 2); g.stroke(); }
  else { for (const dx of [-6, 0, 6]) { g.beginPath(); g.moveTo(X + dx, Y + 9); g.bezierCurveTo(X + dx - 5, Y + 3, X + dx + 5, Y - 2, X + dx, Y - 9); g.stroke(); } }
  R.warn.push({ x0: X - 26, x1: X + 26, y0: Y - 26, y1: Y + 22, k: 'sign' });
}
function moonChasm(g, x0, x1) {
  const a = sx(x0), b = sx(x1), ys = sy(0); if (b < -40 || a > VW + 40) return;
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, MNW.abyss2); gr.addColorStop(1, MNW.abyss); g.fillStyle = gr; g.fillRect(a, ys, b - a, VH - ys + 40);
  g.fillStyle = 'rgba(160,220,255,0.45)'; for (let x = a + 18; x < b - 18; x += 34) { const yy = ys + 24 + ((Math.round(x) * 37) % Math.max(30, Math.round(VH - ys - 30))); g.fillRect(x, yy, 3, 3); }
  g.fillStyle = MNW.dark; g.strokeStyle = SC.ink; g.lineWidth = 3;
  for (const [edge, dir] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(edge, ys); for (let y = ys; y <= VH + 24; y += 22) g.lineTo(edge + dir * (10 + ((y / 22) % 2) * 10), y); g.lineTo(edge, VH + 24); g.closePath(); g.fill(); g.stroke(); }
}
function moonLava(g, x0, x1) {
  const a = sx(x0), b = sx(x1), ys = sy(-0.15), yb = sy(-1.35), t = R.t; if (b < -40 || a > VW + 40) return;
  moonChasm(g, x0, x1);
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, MNW.lava2); gr.addColorStop(0.55, MNW.lava); gr.addColorStop(1, '#260e42'); g.fillStyle = gr; g.fillRect(a + 4, ys, b - a - 8, VH - ys + 40);
  g.strokeStyle = '#e0aaff'; g.lineWidth = 3.5; g.beginPath(); for (let x = a + 6; x <= b - 6; x += 14) { const yy = ys + Math.sin(x * 0.08 + t * 3.2) * 3.5; if (x === a + 6) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke();
  for (let x = a + 24; x < b - 24; x += 48) { const ph = (t * 0.85 + x * 0.017) % 1, r = 4 + Math.sin(ph * Math.PI) * 5; g.beginPath(); g.arc(x, ys + 14 + (yb - ys) * 0.25 * (1 - ph), r, 0, 7); g.fillStyle = 'rgba(216,160,255,0.65)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
}
function moonBridge(g, x0, x1) {
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -60 || a > VW + 60) return;
  rr(g, a - 4, y - 4, b - a + 8, 16, 3); outlineFill(g, MNW.steel, SC.ink, 3);
  g.strokeStyle = MNW.cyan; g.lineWidth = 2.5; g.beginPath(); for (let x = a + 6; x < b - 10; x += 26) { g.moveTo(x, y + 12); g.lineTo(x + 13, y + 26); g.lineTo(x + 26, y + 12); } g.stroke();
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, y - 24); g.lineTo(b, y - 24); for (let x = a + 10; x < b; x += 36) { g.moveTo(x, y - 4); g.lineTo(x, y - 24); } g.stroke();
}
function moonRail(g, l) {
  const a = sx(l.g0 - 1.2), b = sx(l.g1 + 1.5), y = sy(C.MOON.ROVER.Y); if (b < -80 || a > VW + 80) return;
  const brs = (l.breaks || []).map(([x0, x1]) => [sx(x0), sx(x1)]);
  const inBr = (x) => brs.some(([p, q]) => x > p && x < q);
  g.strokeStyle = MNW.steel2; g.lineWidth = 4; for (let x = Math.max(a + 24, sx(l.g0)); x < Math.min(b - 20, sx(l.g1)); x += 68) { if (inBr(x)) continue; g.beginPath(); g.moveTo(x - 10, VH + 10); g.lineTo(x, y + 6); g.lineTo(x + 10, VH + 10); g.stroke(); }
  const segs = [[a, b]]; for (const [p, q] of brs) { const cur = segs.pop(); segs.push([cur[0], p], [q, cur[1]]); }
  for (const [p, q] of segs) { rr(g, p, y - 3, q - p, 8, 2); outlineFill(g, MNW.rail, SC.ink, 2.5); g.fillStyle = MNW.cyan; for (let x = p + 12; x < q - 12; x += 26) g.fillRect(x, y - 1, 8, 3); }
  for (const [p, q] of brs) { g.strokeStyle = MNW.cyan; g.lineWidth = 4; g.beginPath(); g.moveTo(p - 12, y); g.lineTo(p + 18, y - 16); g.moveTo(q + 12, y); g.lineTo(q - 18, y - 16); g.stroke(); }
}
function moonRover(g, x, y, ang, front) {
  g.save(); g.translate(x, y); g.rotate(ang || 0);
  if (!front) { rr(g, -30, -24, 60, 20, 6); outlineFill(g, MNW.rover2, SC.ink, 3); }
  rr(g, -32, -20, 64, 18, 6); outlineFill(g, MNW.rover, SC.ink, 3);
  g.fillStyle = MNW.cyan; g.fillRect(-20, -14, 34, 5);
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(24, -12, 4, 0, 7); g.fill();
  for (const wx of [-18, 0, 18]) { g.beginPath(); g.arc(wx, 2, 9, 0, 7); outlineFill(g, MNW.dark, SC.ink, 3); g.beginPath(); g.arc(wx, 2, 3.5, 0, 7); g.fillStyle = MNW.cyan; g.fill(); }
  g.restore();
}
function moonRoverLine(g, w, l, li, live) {
  moonChasm(g, l.g0, l.g1);
  if (!live) { moonBridge(g, l.g0, l.g1); moonRover(g, sx(l.g0 - C.MOON.ROVER.IN), sy(0) - 8, 0, false); return; }
  moonRail(g, l); moonDanger(g, l.g0 - 1.2, 'drop');
  const [hx, hy] = zipHandle(w, li);
  if (!(w.fox.hang && w.fox.hang.li === li)) moonRover(g, sx(hx), sy(hy) - 8, Math.atan2(cartRailY(l, hx + 0.2) - cartRailY(l, hx - 0.2), 0.4) * -0.8, false);
}
function moonPads(g, w, l, li, live) {
  moonChasm(g, l.g0, l.g1);
  if (!live) { moonBridge(g, l.g0, l.g1); return; }
  moonDanger(g, l.g0 - 1.2, 'crack');
  for (const q of slabsOf(w, li)) {
    if (q.miss || q.y < -12) continue;
    const a = sx(q.x0) + 2, b = sx(q.x1) - 2, sh = q.crack > 0 && !q.gone && !reduced() ? Math.sin(R.t * 48 + q.i) * 3 * q.crack : 0, y = sy(q.y);
    if (b < -40 || a > VW + 40) continue;
    rr(g, a + sh, y - 3, b - a, 24, 6); outlineFill(g, q.crack > 0 ? MNW.rock3 : MNW.rock2, SC.ink, 3);
    g.fillStyle = MNW.rock; g.beginPath(); g.arc((a + b) / 2 + sh - 12, y + 9, 5, 0, 7); g.arc((a + b) / 2 + sh + 14, y + 11, 3.5, 0, 7); g.fill();
    if (q.crack > 0) {
      g.strokeStyle = '#ff4d6d'; g.lineWidth = 3; g.beginPath(); g.moveTo((a + b) / 2 + sh - 10, y - 2); g.lineTo((a + b) / 2 + sh, y + 9); g.lineTo((a + b) / 2 + sh + 9, y + 20); g.stroke();
      g.save(); g.strokeStyle = `rgba(255,77,109,${(0.55 + 0.45 * Math.sin(R.t * 16)).toFixed(2)})`; g.lineWidth = 3.5; rr(g, a + sh - 3, y - 6, b - a + 6, 30, 7); g.stroke(); g.restore();
      if (!q.gone) R.warn.push({ x0: a - 4, x1: b + 4, y0: y - 10, y1: y + 24, k: 'crack' });
    }
  }
}
function moonVent(g, w, l, live) {
  moonLava(g, l.g0, l.g1);
  if (!live) { moonBridge(g, l.g0, l.g1); return; }
  moonDanger(g, l.g0 - 1.2, 'steam');
  const P = C.MOON.VENT, t = R.t;
  for (const x of l.caps) {
    const X = sx(x), y = sy(P.Y), rw = P.W * T * 0.46; if (X < -80 || X > VW + 80) continue;
    const hit = R.cap && Math.abs(R.cap.x - x) < 0.2 ? Math.max(0, 1 - R.cap.t / 0.35) : 0;
    const gr = g.createLinearGradient(0, y - 26, 0, VH); gr.addColorStop(0, 'rgba(96,230,255,0.92)'); gr.addColorStop(0.6, 'rgba(157,107,255,0.6)'); gr.addColorStop(1, 'rgba(157,107,255,0.1)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(X - rw * 0.45, VH); g.lineTo(X - rw * 0.85, y + 6); g.quadraticCurveTo(X, y - 16 - hit * 14, X + rw * 0.85, y + 6); g.lineTo(X + rw * 0.45, VH); g.closePath(); g.fill();
    rr(g, X - rw, y - 6 - hit * 6, rw * 2, 16, 8); outlineFill(g, '#c8f6ff', SC.ink, 3);
    g.fillStyle = MNW.cyan; g.beginPath(); g.arc(X - 10, y + 2 - hit * 6, 4, 0, 7); g.arc(X + 10, y + 2 - hit * 6, 4, 0, 7); g.fill();
    if (!reduced()) { g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; const dy = ((t * 42 + x * 13) % 28); g.beginPath(); g.moveTo(X - 8, y + 36 - dy); g.lineTo(X - 8, y + 22 - dy); g.moveTo(X + 8, y + 28 - dy); g.lineTo(X + 8, y + 14 - dy); g.stroke(); }
  }
}
function moonLine(g, w) {
  const live = cityLive(w);
  w.cityL.lines.forEach((l, li) => {
    const k = lineK(l);
    moonStation(g, l.a, l.g0, 3.6, l.flag); moonStation(g, l.g1, l.b, 3.6);
    if (k === 'rover') moonRoverLine(g, w, l, li, live);
    else if (k === 'pads') moonPads(g, w, l, li, live);
    else if (k === 'vent') moonVent(g, w, l, live);
  });
}
function moonZaps(g, w) {
  const t = R.t, near = w.blastNear;
  for (const z of w.snowZ || []) {
    const X = sx(z.at[0]), Y = sy(z.at[1]), y0 = sy(0), on = near === z && !z.done; if (X < -90 || X > VW + 90) continue;
    if (z.kind === 'brake') {
      rr(g, X - 14, y0 - 44, 28, 44, 5); outlineFill(g, MNW.steel2, SC.ink, 3);
      g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0 - 44); g.lineTo(X, Y + 10); g.stroke();
      g.save(); glow(g, z.done ? MNW.cyan : '#ff4d6d', 14); g.beginPath(); g.arc(X, Y, 13, 0, 7); outlineFill(g, z.done ? MNW.cyan : '#ff4d6d', SC.ink, 3); g.restore();
      if (z.done) { g.strokeStyle = MNW.cyan; g.lineWidth = 3.5; for (let i = 0; i < 3; i++) { const ax = X + 22 + i * 14; g.beginPath(); g.moveTo(ax, Y - 7); g.lineTo(ax + 7, Y); g.lineTo(ax, Y + 7); g.stroke(); } }
    } else {
      const hgt = 110; rr(g, X - 36, y0 - hgt, 12, hgt, 3); outlineFill(g, MNW.steel, SC.ink, 3); rr(g, X + 24, y0 - hgt, 12, hgt, 3); outlineFill(g, MNW.steel, SC.ink, 3);
      rr(g, X - 40, y0 - hgt - 10, 80, 14, 4); outlineFill(g, MNW.steel2, SC.ink, 3);
      const open = z.done;
      for (let i = 0; i < 3; i++) { g.save(); g.translate(X - 18 + i * 18 + (open ? (i - 1) * 28 : 0), y0 - 44 - (open ? 36 + i * 8 : 0)); g.rotate(open ? (i - 1) * 0.65 : (i - 1) * 0.12); g.beginPath(); g.moveTo(0, -24); g.lineTo(11, 0); g.lineTo(0, 24); g.lineTo(-11, 0); g.closePath(); outlineFill(g, open ? MNW.cyan : MNW.violet, SC.ink, 2.5); g.restore(); }
      g.save(); if (z.done) glow(g, MNW.cyan, 16); g.beginPath(); g.arc(X, y0 - hgt - 3, 7, 0, 7); outlineFill(g, z.done ? MNW.cyan : MNW.violet, SC.ink, 2); g.restore();
    }
    if (on) { g.save(); g.strokeStyle = `rgba(96,230,255,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); }
  }
}


// ---- v0.9 W10a Tropical Island (lvl.city.island): pier scaffold stations, Shark Lagoon under the surf-skiff rail (broken spans + patrolling shark fins),
// crumbling bamboo dock over a reef chasm (R.warn 'crack'), foaming blowhole geysers over a boiling tide pool, island pier bridge (Plain / 3 pits),
// Dock Switch + Tiki Gate (ZAP objects). R.warn: danger signs, cracking planks.
// v0.9 W3a Cloud Land (x3): cloud glider sky-rail over storm-cloud abyss, crumbling wisp-cloud stepping stones over thunder gap, warm sky-updraft columns over lightning chasm.
// v0.9 RB1 Rainbow Finale (rb-L1 Tour, rb-L2 Mix, rb-L3 Centre): remixes signature world moves over visible cartoon Danger Gaps + cheering bosses in Centre + rainbow prism bridge in Plain/3-pit.
const RBW = ['#ff4d6d', '#ff9f1c', '#ffd644', '#2ec4b6', '#3b9eff', '#9b5de5'];
function rbBridge(g, g0, g1) { // safe Rainbow Prism Bridge (Plain moves / 3-pit auto-off)
  const a = sx(g0), b = sx(g1), y = sy(0); if (b < -40 || a > VW + 40) return;
  rr(g, a - 4, y - 4, b - a + 8, 18, 6); outlineFill(g, '#ffffff', SC.ink, 3);
  const sw = Math.max(12, (b - a) / RBW.length);
  RBW.forEach((c, i) => { g.fillStyle = c; g.fillRect(a + i * sw, y, Math.min(sw + 1, b - (a + i * sw)), 10); });
}
function rainbowCheer(g, w) { // rb-L3 Centre: all 9 friendly world bosses cheering along the calm sidelines!
  if (!(w.cityL && w.cityL.stage === 'centre')) return;
  const cast = ['x2', 'x10', 'x5', 'x3', 'x4', 'x9', 'x6', 'x8', 'x7'];
  const y0 = sy(0);
  for (let i = 0; i < cast.length; i++) {
    const bx = 56 + i * 52;
    if (w.cityL.lines.some((l) => bx > l.a - 4 && bx < l.b + 4)) continue;
    if (w.lvl.bays.some((b) => bx > b.x0 - 4 && bx < b.curtain + 4)) continue;
    const X = sx(bx); if (X < -80 || X > VW + 80) continue;
    const hop = reduced() ? 0 : Math.abs(Math.sin(R.t * 4.5 + i * 0.9)) * 12;
    const sp = art(['boss', cast[i], 'friendly']);
    g.save();
    g.fillStyle = RBW[i % RBW.length]; g.beginPath(); g.arc(X, y0 - 78 - hop, 5, 0, 7); g.fill();
    if (C.WORLD_MOVES && cast[i] === 'x7') drawFactoryBoss(g, X, y0 - hop, 64, 'friendly'); else if (sp && sp.img) g.drawImage(sp.img, X - 34, y0 - 68 - hop, 68, 68);
    else { g.beginPath(); g.arc(X, y0 - 34 - hop, 24, 0, 7); outlineFill(g, RBW[i % RBW.length], SC.ink, 3); }
    g.restore();
  }
}
function rainbowLine(g, w) {
  const live = cityLive(w);
  rainbowCheer(g, w);
  w.cityL.lines.forEach((l, li) => {
    const k = lineK(l);
    if (k === 'skiff') islSkiffLine(g, w, l, li, live);
    else if (k === 'dock') islDock(g, w, l, li, live);
    else if (k === 'blowhole') islBlowhole(g, w, l, live);
    else if (k === 'glider') cldGliderLine(g, w, l, li, live);
    else if (k === 'wisp') cldWisp(g, w, l, li, live);
    else if (k === 'updraft') cldUpdraft(g, w, l, li, live);
    else if (k === 'cart') { canChasm(g, l.g0, l.g1); canStation(g, l.a, l.g0, 3.6, l.flag); canStation(g, l.g1, l.b, 3.6); canDanger(g, l.g0 - 1.5, 'drop'); if (live) { canRail(g, w, l); canCartLine(g, w, l, li, live); } }
    else if (k === 'crumble') { canChasm(g, l.g0, l.g1); canStation(g, l.a, l.g0, 3.6, l.flag); canStation(g, l.g1, l.b, 3.6); canDanger(g, l.g0 - 1.5, 'crack'); if (live) canSlabs(g, w, l, li, live); }
    else if (k === 'geyser') { canMud(g, l.g0, l.g1); canStation(g, l.a, l.g0, 3.6, l.flag); canStation(g, l.g1, l.b, 3.6); canDanger(g, l.g0 - 1.5, 'steam'); if (live) for (const x of l.caps || []) canGeyser(g, x, R.cap && Math.abs(R.cap.x - x) < 0.2 ? Math.max(0, 1 - R.cap.t / 0.35) : 0, live); }
    else if (k === 'caps') { meadBrambles(g, l.g0, l.g1); meadTower(g, l.a, l.g0, 3.6, l.flag); meadTower(g, l.g1, l.b, 3.6); meadDanger(g, l.g0 - 1.5, 'thorns'); if (live) for (const x of l.caps || []) meadCap(g, x, R.cap && Math.abs(R.cap.x - x) < 0.2 ? Math.max(0, 1 - R.cap.t / 0.35) : 0); }
    if (!live) rbBridge(g, l.g0, l.g1);
  });
}
function rainbowZaps(g, w) {
  if (!w.snowZ || !cityLive(w)) return;
  for (const z of w.snowZ) {
    const X = sx(z.at[0]), Y = sy(z.at[1]), y0 = sy(0); if (X < -100 || X > VW + 100) continue;
    if (z.kind === 'brake') { // Colour-Panel / Shuttle-Clamp Switch
      rr(g, X - 14, y0 - 46, 28, 46, 6); outlineFill(g, '#2b2454', SC.ink, 3);
      g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0 - 46); g.lineTo(X, Y); g.stroke();
      g.save(); glow(g, z.done ? '#00e5c8' : '#ff4d94', 14); g.beginPath(); g.arc(X, Y, 13, 0, 7); outlineFill(g, z.done ? '#00e5c8' : '#ff4d94', SC.ink, 3); g.restore();
      if (z.done) { g.strokeStyle = '#ffd644'; g.lineWidth = 3.5; for (let i = 0; i < 3; i++) { const ax = X + 22 + i * 14; g.beginPath(); g.moveTo(ax, Y - 7); g.lineTo(ax + 7, Y); g.lineTo(ax, Y + 7); g.stroke(); } }
    } else if (z.kind === 'gate') { // Rainbow Prism Gate
      const hgt = 112; rr(g, X - 36, y0 - hgt, 14, hgt, 4); outlineFill(g, '#ffffff', SC.ink, 3); rr(g, X + 22, y0 - hgt, 14, hgt, 4); outlineFill(g, '#ffffff', SC.ink, 3);
      rr(g, X - 42, y0 - hgt - 12, 84, 16, 6); outlineFill(g, '#9b5de5', SC.ink, 3);
      const open = z.done ? 1 : 0;
      for (let i = 0; i < 3; i++) { g.save(); g.translate(X - 18 + i * 18 + (open ? (i - 1) * 28 : 0), y0 - 44 - (open ? 36 + i * 8 : 0)); g.rotate(open ? (i - 1) * 0.65 : 0); rr(g, -9, -22, 18, 44, 5); outlineFill(g, RBW[(i * 2 + (open ? 3 : 0)) % RBW.length], SC.ink, 2.5); g.restore(); }
      g.save(); if (z.done) glow(g, '#ffd644', 16); g.beginPath(); g.arc(X, y0 - hgt - 4, 7, 0, 7); outlineFill(g, z.done ? '#ffd644' : '#2b2454', SC.ink, 2); g.restore();
    }
  }
}
const CLW = { storm: '#2e2b54', storm2: '#4a467d', bolt: '#ffe14d', sky: '#5cc4ff', cloud: '#ffffff', shade: '#cfe2ff', gold: '#ffd644', azure: '#2b7de9', dark: '#1f365c', coral: '#ff5a3c', rail: '#e8f5ff' };
function cldStation(g, x0, x1, flag) {
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(3.6); if (b < -80 || a > VW + 80) return;
  for (const x of [a + 8, b - 8]) { rr(g, x - 6, y1, 12, y0 - y1, 4); outlineFill(g, CLW.cloud, SC.ink, 3); g.fillStyle = CLW.azure; g.fillRect(x - 6, y1 + 20, 12, 6); }
  g.strokeStyle = CLW.azure; g.lineWidth = 3.5; g.beginPath(); g.moveTo(a + 8, y0 - 12); g.lineTo(b - 8, y1 + 18); g.moveTo(b - 8, y0 - 12); g.lineTo(a + 8, y1 + 18); g.stroke();
  rr(g, a - 6, y1 - 12, b - a + 12, 14, 5); outlineFill(g, CLW.azure, SC.ink, 3);
  g.fillStyle = CLW.gold; for (let x = a + 8; x < b - 8; x += 26) { g.beginPath(); g.arc(x, y1 - 5, 3.2, 0, 7); g.fill(); }
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, CLW.gold, 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = CLW.coral; g.fill(); g.restore(); }
}
function cldDanger(g, x) {
  const X = sx(x), y0 = sy(0), Y = sy(2.1); if (X < -40 || X > VW + 40) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, Y + 12); g.stroke(); g.strokeStyle = CLW.azure; g.lineWidth = 3; g.stroke();
  g.save(); g.translate(X, Y); g.rotate(Math.PI / 4); rr(g, -17, -17, 34, 34, 4); outlineFill(g, CLW.gold, SC.ink, 3); g.restore();
  g.fillStyle = SC.ink; g.fillRect(X - 2.5, Y - 10, 5, 12); g.beginPath(); g.arc(X, Y + 7, 3, 0, 7); g.fill();
  R.warn.push({ k: 'sign', x0: X - 26, y0: Y - 26, x1: X + 26, y1: Y + 26 });
}
function cldAbyss(g, g0, g1, t) { // rumbling cartoon storm-cloud abyss with animated yellow lightning sparks
  const a = sx(g0), b = sx(g1), ys = sy(-0.7); if (b < -40 || a > VW + 40) return;
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, CLW.storm2); gr.addColorStop(0.55, CLW.storm); gr.addColorStop(1, '#1a1836'); g.fillStyle = gr; g.fillRect(a, ys, b - a, VH - ys + 40);
  g.save(); g.beginPath(); g.rect(a, ys - 16, b - a, VH - ys + 56); g.clip();
  const pts = []; for (let x = a + 12, i = 0; x < b + 12; x += 34, i++) pts.push([x, ys + 6 + Math.sin(t * 2.5 + i) * 3, 18 + (i % 3) * 4]);
  if (pts.length) puffs(g, pts, CLW.storm2, '#221f42', 4);
  if (!reduced()) {
    for (let x = a + 55, i = 0; x < b - 40; x += 130, i++) {
      const flash = Math.sin(t * 4.2 + i * 2.1); if (flash < 0.35) continue;
      g.strokeStyle = CLW.bolt; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, ys + 6); g.lineTo(x - 10, ys + 34); g.lineTo(x + 6, ys + 34); g.lineTo(x - 8, ys + 68); g.stroke();
    }
  }
  g.restore();
}
function cldStormPool(g, g0, g1, t) { // swirling cartoon lightning-spark chasm under warm updrafts
  const a = sx(g0), b = sx(g1), ys = sy(-0.65); if (b < -40 || a > VW + 40) return;
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, '#3e3a73'); gr.addColorStop(0.6, CLW.storm); gr.addColorStop(1, '#181633'); g.fillStyle = gr; g.fillRect(a, ys, b - a, VH - ys + 40);
  const pts = []; for (let x = a + 14, i = 0; x < b + 12; x += 30, i++) pts.push([x, ys + 4 + Math.cos(t * 3 + i) * 3, 16 + (i % 2) * 4]);
  if (pts.length) puffs(g, pts, '#545094', '#221f42', 4);
  for (let x = a + 36, i = 0; x < b - 24; x += 64, i++) {
    const ph = ((t * 1.4 + i * 0.43) % 1), r = 4 + Math.sin(ph * Math.PI) * 5;
    g.fillStyle = CLW.bolt; g.beginPath(); g.arc(x, ys + 24 - ph * 18, r * 0.55, 0, 7); g.fill();
  }
}
function cldBridge(g, g0, g1) { // safe sunlit Mario sky bridge (Plain moves / 3-pit auto-off)
  const a = sx(g0), b = sx(g1), y = sy(0); if (b < -40 || a > VW + 40) return;
  rr(g, a - 4, y - 4, b - a + 8, 16, 6); outlineFill(g, CLW.cloud, CLW.azure, 3);
  g.fillStyle = CLW.gold; for (let x = a + 14; x < b - 10; x += 28) g.fillRect(x, y + 1, 14, 5);
  for (let x = a + 30; x < b - 24; x += 72) { g.beginPath(); g.arc(x, y + 14, 12, 0, 7); outlineFill(g, CLW.shade, CLW.azure, 2); }
}
function cldRail(g, l) {
  const a = sx(l.g0 - C.SKY.GLIDER.IN), b = sx(l.g1 + C.SKY.GLIDER.OUT), y = sy(C.SKY.GLIDER.Y); if (b < -40 || a > VW + 40) return;
  const brs = (l.breaks || []).map(([p, q]) => [sx(p), sx(q)]), inBr = (x) => brs.some(([p, q]) => x > p - 8 && x < q + 8);
  g.strokeStyle = CLW.shade; g.lineWidth = 4; for (let x = Math.max(a + 24, sx(l.g0)); x < Math.min(b - 20, sx(l.g1)); x += 68) { if (inBr(x)) continue; g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x, VH + 10); g.stroke(); }
  const segs = []; let cur = a; for (const [p, q] of brs) { if (p > cur) segs.push([cur, p]); cur = q; } if (b > cur) segs.push([cur, b]);
  for (const [p, q] of segs) { rr(g, p, y - 3, q - p, 8, 4); outlineFill(g, CLW.rail, CLW.azure, 2.5); g.fillStyle = CLW.gold; for (let x = p + 12; x < q - 12; x += 26) g.fillRect(x, y - 1, 8, 3); }
  for (const [p, q] of brs) { g.strokeStyle = CLW.gold; g.lineWidth = 4; g.beginPath(); g.moveTo(p - 12, y); g.lineTo(p + 18, y - 16); g.moveTo(q + 12, y); g.lineTo(q - 18, y - 16); g.stroke(); }
}
function cldGlider(g, x, y, ang, front) {
  g.save(); g.translate(x, y); g.rotate(ang);
  if (!front) { g.beginPath(); g.moveTo(-26, -18); g.lineTo(28, -22); g.lineTo(18, -8); g.lineTo(-28, -8); g.closePath(); outlineFill(g, CLW.cloud, CLW.azure, 2.5); }
  g.beginPath(); g.moveTo(-30, -14); g.lineTo(28, -14); g.lineTo(38, -5); g.lineTo(24, 5); g.lineTo(-26, 5); g.closePath(); outlineFill(g, CLW.azure, SC.ink, 3);
  g.fillStyle = CLW.gold; g.fillRect(-18, -9, 36, 4.5);
  g.fillStyle = CLW.coral; g.beginPath(); g.moveTo(-30, -14); g.lineTo(-38, -24); g.lineTo(-20, -14); g.closePath(); g.fill();
  for (const wx of [-14, 14]) { g.beginPath(); g.arc(wx, 5, 6.5, 0, 7); outlineFill(g, CLW.dark, SC.ink, 2); g.beginPath(); g.arc(wx, 5, 2.6, 0, 7); g.fillStyle = CLW.gold; g.fill(); }
  g.restore();
}
function cldGliderLine(g, w, l, li, live) {
  cldAbyss(g, l.g0, l.g1, R.t); cldStation(g, l.a, l.g0, l.flag); cldStation(g, l.g1, l.b); cldDanger(g, l.g0 - 1.5);
  if (!live) { cldBridge(g, l.g0, l.g1); cldGlider(g, sx(l.g0 - C.SKY.GLIDER.IN), sy(0) - 8, 0, false); return; }
  cldRail(g, l);
  const [hx, hy] = zipHandle(w, li);
  if (!(w.fox.hang && w.fox.hang.li === li)) cldGlider(g, sx(hx), sy(hy) - 8, Math.atan2(cartRailY(l, hx + 0.2) - cartRailY(l, hx - 0.2), 0.4) * -0.8, false);
}
function cldWisp(g, w, l, li, live) {
  cldAbyss(g, l.g0, l.g1, R.t); cldStation(g, l.a, l.g0, l.flag); cldStation(g, l.g1, l.b); cldDanger(g, l.g0 - 1.5);
  if (!live) { cldBridge(g, l.g0, l.g1); return; }
  for (const q of slabsOf(w, li)) {
    if (q.miss || q.gone) continue;
    const a = sx(q.x0) + 2, b = sx(q.x1) - 2, y = sy(q.y); if (b < -40 || a > VW + 40) continue;
    const sh = q.crack > 0 && !reduced() ? Math.sin(R.t * 48) * 3 : 0;
    const w2 = b - a, pts = [[a + 14 + sh, y + 6, 13], [a + w2 * 0.5 + sh, y + 2, 16], [b - 14 + sh, y + 6, 13]];
    puffs(g, pts, q.crack > 0 ? '#ffe599' : CLW.cloud, q.crack > 0 ? '#d9483b' : CLW.azure, 4);
    if (q.crack > 0) {
      g.strokeStyle = '#ff3b30'; g.lineWidth = 3; const m = (a + b) / 2 + sh;
      g.beginPath(); g.moveTo(m - 10, y - 4); g.lineTo(m - 2, y + 6); g.lineTo(m + 8, y + 2); g.lineTo(m + 14, y + 12); g.stroke();
      const bx = (a + b) / 2; R.warn.push({ k: 'crack', x0: bx - 22, y0: y - 40, x1: bx + 22, y1: y + 4 });
      g.save(); glow(g, '#ff3b30', 10); g.beginPath(); g.arc(bx, y - 20, 12, 0, 7); outlineFill(g, '#ff3b30', SC.ink, 2.5);
      g.fillStyle = '#ffffff'; g.fillRect(bx - 2, y - 27, 4, 9); g.beginPath(); g.arc(bx, y - 14, 2.3, 0, 7); g.fill(); g.restore();
    }
  }
}
function cldUpdraft(g, w, l, li, live) {
  cldStormPool(g, l.g0, l.g1, R.t); cldStation(g, l.a, l.g0, l.flag); cldStation(g, l.g1, l.b); cldDanger(g, l.g0 - 1.5);
  if (!live) { cldBridge(g, l.g0, l.g1); return; }
  const P = C.SKY.UPDRAFT, y = sy(P.Y), ys = sy(-0.65);
  for (const x of l.caps) {
    const X = sx(x); if (X < -60 || X > VW + 60) continue;
    const hit = R.cap && Math.abs(R.cap.x - x) < 0.2 ? Math.max(0, 1 - R.cap.t / 0.35) : 0;
    const rw = P.W * T * 0.48;
    const gr = g.createLinearGradient(0, y - 14, 0, ys + 20); gr.addColorStop(0, 'rgba(255,255,255,0.92)'); gr.addColorStop(0.5, 'rgba(130,218,255,0.62)'); gr.addColorStop(1, 'rgba(92,196,255,0.12)');
    g.fillStyle = gr; g.fillRect(X - rw * 0.65, y - 8 - hit * 10, rw * 1.3, ys - y + 26);
    g.strokeStyle = CLW.gold; g.lineWidth = 3; g.lineCap = 'round';
    const up = reduced() ? 0 : (R.t * 28) % 24;
    for (const dy of [8, 28]) { const Y = y + dy - up * 0.6; g.beginPath(); g.moveTo(X - 10, Y + 6); g.lineTo(X, Y - 2); g.lineTo(X + 10, Y + 6); g.stroke(); }
    puffs(g, [[X - 14, y - 2 - hit * 6, 11], [X, y - 6 - hit * 6, 14], [X + 14, y - 2 - hit * 6, 11]], CLW.cloud, CLW.azure, 3.5);
  }
}
function cloudLine(g, w) {
  const live = cityLive(w);
  w.cityL.lines.forEach((l, li) => {
    const k = lineK(l);
    if (k === 'glider') cldGliderLine(g, w, l, li, live);
    else if (k === 'wisp') cldWisp(g, w, l, li, live);
    else if (k === 'updraft') cldUpdraft(g, w, l, li, live);
  });
}
function cloudZaps(g, w) {
  if (!w.snowZ || !cityLive(w)) return;
  for (const z of w.snowZ) {
    const X = sx(z.at[0]), Y = sy(z.at[1]), y0 = sy(0); if (X < -100 || X > VW + 100) continue;
    if (z.kind === 'brake') { // Wind-Vane Switch (speeds glider to 14.5 T/s)
      rr(g, X - 12, y0 - 46, 24, 46, 5); outlineFill(g, CLW.azure, SC.ink, 3);
      g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0 - 46); g.lineTo(X, Y); g.stroke();
      g.save(); glow(g, z.done ? CLW.gold : CLW.coral, 14); g.beginPath(); g.arc(X, Y, 13, 0, 7); outlineFill(g, z.done ? CLW.gold : CLW.coral, SC.ink, 3); g.restore();
      if (z.done) { g.strokeStyle = CLW.gold; g.lineWidth = 3.5; for (let i = 0; i < 3; i++) { const ax = X + 22 + i * 14; g.beginPath(); g.moveTo(ax, Y - 7); g.lineTo(ax + 7, Y); g.lineTo(ax, Y + 7); g.stroke(); } }
    } else if (z.kind === 'gate') { // Storm-Cloud Gate (bursts open into sunny clouds)
      const hgt = 110; rr(g, X - 36, y0 - hgt, 14, hgt, 4); outlineFill(g, CLW.cloud, CLW.azure, 3); rr(g, X + 22, y0 - hgt, 14, hgt, 4); outlineFill(g, CLW.cloud, CLW.azure, 3);
      rr(g, X - 42, y0 - hgt - 12, 84, 16, 6); outlineFill(g, CLW.azure, SC.ink, 3);
      const open = z.done ? 1 : 0;
      for (let i = 0; i < 3; i++) { g.save(); g.translate(X - 18 + i * 18 + (open ? (i - 1) * 28 : 0), y0 - 44 - (open ? 36 + i * 8 : 0)); g.rotate(open ? (i - 1) * 0.65 : 0); g.beginPath(); g.arc(0, 0, 15, 0, 7); outlineFill(g, open ? CLW.gold : CLW.storm2, SC.ink, 2.5); g.restore(); }
      g.save(); if (z.done) glow(g, CLW.gold, 16); g.beginPath(); g.arc(X, y0 - hgt - 4, 7, 0, 7); outlineFill(g, z.done ? CLW.gold : CLW.storm, SC.ink, 2); g.restore();
    }
  }
}
const ISW = { sea: '#0a4a6e', sea2: '#0f7c9e', foam: '#d8fbff', coral: '#d95d4b', reef: '#083049', bamboo: '#c9974c', bamboo2: '#e6be78', dark: '#5e3c1b', steel: '#8ea8b8', steel2: '#3f5a6b', rail: '#d8eef5', teal: '#00e5c8', stripe: '#ffd23f', skiff: '#ff7b54', skiff2: '#ffd93d' };
function islStation(g, x0, x1, top, flag) {
  const a = sx(x0), b = sx(x1), y0 = sy(0), y1 = sy(top); if (b < -80 || a > VW + 80) return;
  for (const x of [a + 8, b - 8]) { rr(g, x - 6, y1, 12, y0 - y1, 3); outlineFill(g, ISW.bamboo, SC.ink, 3); g.fillStyle = ISW.dark; for (let yy = y1 + 18; yy < y0 - 8; yy += 24) g.fillRect(x - 6, yy, 12, 3); }
  g.strokeStyle = ISW.steel2; g.lineWidth = 3.5; g.beginPath(); g.moveTo(a + 8, y0 - 12); g.lineTo(b - 8, y1 + 18); g.moveTo(b - 8, y0 - 12); g.lineTo(a + 8, y1 + 18); g.stroke();
  rr(g, a - 6, y1 - 12, b - a + 12, 14, 4); outlineFill(g, ISW.steel2, SC.ink, 3);
  g.fillStyle = ISW.teal; for (let x = a + 8; x < b - 8; x += 26) { g.beginPath(); g.arc(x, y1 - 5, 3, 0, 7); g.fill(); }
  if (flag !== undefined) { const X = sx(flag); g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, sy(2.6)); g.stroke(); g.save(); glow(g, ISW.teal, 10); g.beginPath(); g.moveTo(X, sy(2.6)); g.lineTo(X + 24, sy(2.3)); g.lineTo(X, sy(2.0)); g.closePath(); g.fillStyle = ISW.teal; g.fill(); g.restore(); }
}
function islDanger(g, x, kind) {
  const X = sx(x), y0 = sy(0), Y = sy(2.2); if (X < -60 || X > VW + 60) return;
  g.strokeStyle = SC.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(X, y0); g.lineTo(X, Y + 12); g.stroke(); g.strokeStyle = ISW.bamboo; g.lineWidth = 3; g.stroke();
  g.save(); g.translate(X, Y); g.rotate(Math.PI / 4); rr(g, -17, -17, 34, 34, 4); outlineFill(g, ISW.stripe, SC.ink, 3); g.restore();
  g.strokeStyle = SC.ink; g.fillStyle = SC.ink; g.lineWidth = 3;
  if (kind === 'drop') { g.beginPath(); g.moveTo(X - 10, Y + 6); g.quadraticCurveTo(X - 2, Y - 10, X + 6, Y + 6); g.closePath(); g.fill(); }
  else if (kind === 'crack') { g.beginPath(); g.moveTo(X - 10, Y + 4); g.lineTo(X - 3, Y - 2); g.lineTo(X + 1, Y + 6); g.lineTo(X + 5, Y - 6); g.lineTo(X + 10, Y + 2); g.stroke(); }
  else { for (const dx of [-6, 0, 6]) { g.beginPath(); g.moveTo(X + dx, Y + 9); g.bezierCurveTo(X + dx - 5, Y + 3, X + dx + 5, Y - 2, X + dx, Y - 9); g.stroke(); } }
  R.warn.push({ x0: X - 26, x1: X + 26, y0: Y - 26, y1: Y + 22, k: 'sign' });
}
function islLagoon(g, x0, x1, sharks) {
  const a = sx(x0), b = sx(x1), ys = sy(-0.1), t = R.t; if (b < -40 || a > VW + 40) return;
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, ISW.sea2); gr.addColorStop(0.5, ISW.sea); gr.addColorStop(1, ISW.reef); g.fillStyle = gr; g.fillRect(a, ys, b - a, VH - ys + 40);
  g.strokeStyle = ISW.foam; g.lineWidth = 3.5; g.beginPath(); for (let x = a + 4; x <= b - 4; x += 14) { const yy = ys + Math.sin(x * 0.08 + t * 3.5) * 3; if (x === a + 4) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke();
  if (sharks) {
    const n = Math.max(2, Math.floor((b - a) / 220));
    for (let i = 0; i < n; i++) {
      const span = Math.max(60, b - a - 80), ph = ((t * 0.25 + i / n) % 1), fx = a + 40 + (ph < 0.5 ? ph * 2 : 2 - ph * 2) * span, dir = ph < 0.5 ? 1 : -1;
      g.save(); g.translate(fx, ys + 4); g.scale(dir, 1); g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-4, -22, 10, -18); g.quadraticCurveTo(4, -6, 12, 0); g.closePath(); outlineFill(g, '#607d8b', SC.ink, 2.5); g.restore();
    }
  }
  g.fillStyle = ISW.coral; g.strokeStyle = SC.ink; g.lineWidth = 3;
  for (const [edge, dir] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(edge, ys); for (let y = ys; y <= VH + 24; y += 22) g.lineTo(edge + dir * (10 + ((y / 22) % 2) * 10), y); g.lineTo(edge, VH + 24); g.closePath(); g.fill(); g.stroke(); }
}
function islTidePool(g, x0, x1) {
  const a = sx(x0), b = sx(x1), ys = sy(-0.15), yb = sy(-1.35), t = R.t; if (b < -40 || a > VW + 40) return;
  islLagoon(g, x0, x1, false);
  const gr = g.createLinearGradient(0, ys, 0, VH); gr.addColorStop(0, '#00b4d8'); gr.addColorStop(0.55, '#0077b6'); gr.addColorStop(1, '#03045e'); g.fillStyle = gr; g.fillRect(a + 6, ys, b - a - 12, VH - ys + 40);
  for (let x = a + 24; x < b - 24; x += 44) { const ph = (t * 0.95 + x * 0.019) % 1, r = 4 + Math.sin(ph * Math.PI) * 5; g.beginPath(); g.arc(x, ys + 14 + (yb - ys) * 0.25 * (1 - ph), r, 0, 7); g.fillStyle = 'rgba(216,251,255,0.7)'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
}
function islBridge(g, x0, x1) {
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -60 || a > VW + 60) return;
  rr(g, a - 4, y - 4, b - a + 8, 16, 3); outlineFill(g, ISW.bamboo2, SC.ink, 3);
  g.strokeStyle = ISW.dark; g.lineWidth = 2.5; for (let x = a + 16; x < b - 10; x += 24) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y + 12); g.stroke(); }
  g.strokeStyle = SC.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(a, y - 24); g.lineTo(b, y - 24); for (let x = a + 10; x < b; x += 36) { g.moveTo(x, y - 4); g.lineTo(x, y - 24); } g.stroke();
}
function islRail(g, l) {
  const a = sx(l.g0 - 1.2), b = sx(l.g1 + 1.5), y = sy(C.ISLAND.SKIFF.Y); if (b < -80 || a > VW + 80) return;
  const brs = (l.breaks || []).map(([x0, x1]) => [sx(x0), sx(x1)]);
  const inBr = (x) => brs.some(([p, q]) => x > p && x < q);
  g.strokeStyle = ISW.bamboo; g.lineWidth = 5; for (let x = Math.max(a + 24, sx(l.g0)); x < Math.min(b - 20, sx(l.g1)); x += 68) { if (inBr(x)) continue; g.beginPath(); g.moveTo(x - 10, VH + 10); g.lineTo(x, y + 6); g.lineTo(x + 10, VH + 10); g.stroke(); }
  const segs = [[a, b]]; for (const [p, q] of brs) { const cur = segs.pop(); segs.push([cur[0], p], [q, cur[1]]); }
  for (const [p, q] of segs) { rr(g, p, y - 3, q - p, 8, 2); outlineFill(g, ISW.rail, SC.ink, 2.5); g.fillStyle = ISW.teal; for (let x = p + 12; x < q - 12; x += 26) g.fillRect(x, y - 1, 8, 3); }
  for (const [p, q] of brs) { g.strokeStyle = ISW.skiff2; g.lineWidth = 4; g.beginPath(); g.moveTo(p - 12, y); g.lineTo(p + 18, y - 16); g.moveTo(q + 12, y); g.lineTo(q - 18, y - 16); g.stroke(); }
}
function islSkiff(g, x, y, ang, front) {
  g.save(); g.translate(x, y); g.rotate(ang || 0);
  if (!front) { rr(g, -30, -22, 60, 18, 6); outlineFill(g, ISW.steel2, SC.ink, 3); }
  g.beginPath(); g.moveTo(-32, -16); g.lineTo(28, -16); g.lineTo(36, -6); g.lineTo(24, 4); g.lineTo(-28, 4); g.closePath(); outlineFill(g, ISW.skiff, SC.ink, 3);
  g.fillStyle = ISW.skiff2; g.fillRect(-20, -11, 38, 5);
  for (const wx of [-16, 16]) { g.beginPath(); g.arc(wx, 4, 8, 0, 7); outlineFill(g, ISW.steel2, SC.ink, 2.5); g.beginPath(); g.arc(wx, 4, 3, 0, 7); g.fillStyle = ISW.teal; g.fill(); }
  g.restore();
}
function islSkiffLine(g, w, l, li, live) {
  islLagoon(g, l.g0, l.g1, true);
  if (!live) { islBridge(g, l.g0, l.g1); islSkiff(g, sx(l.g0 - C.ISLAND.SKIFF.IN), sy(0) - 8, 0, false); return; }
  islRail(g, l); islDanger(g, l.g0 - 1.2, 'drop');
  const [hx, hy] = zipHandle(w, li);
  if (!(w.fox.hang && w.fox.hang.li === li)) islSkiff(g, sx(hx), sy(hy) - 8, Math.atan2(cartRailY(l, hx + 0.2) - cartRailY(l, hx - 0.2), 0.4) * -0.8, false);
}
function islDock(g, w, l, li, live) {
  islLagoon(g, l.g0, l.g1, true);
  if (!live) { islBridge(g, l.g0, l.g1); return; }
  islDanger(g, l.g0 - 1.2, 'crack');
  for (const q of slabsOf(w, li)) {
    if (q.miss || q.y < -12) continue;
    const a = sx(q.x0) + 2, b = sx(q.x1) - 2, sh = q.crack > 0 && !q.gone && !reduced() ? Math.sin(R.t * 48 + q.i) * 3 * q.crack : 0, y = sy(q.y);
    if (b < -40 || a > VW + 40) continue;
    rr(g, a + sh, y - 3, b - a, 22, 5); outlineFill(g, q.crack > 0 ? '#f4d38c' : ISW.bamboo2, SC.ink, 3);
    g.strokeStyle = ISW.dark; g.lineWidth = 2; g.beginPath(); g.moveTo(a + sh + 8, y + 8); g.lineTo(b + sh - 8, y + 8); g.stroke();
    if (q.crack > 0) {
      g.strokeStyle = '#ff4d6d'; g.lineWidth = 3; g.beginPath(); g.moveTo((a + b) / 2 + sh - 10, y - 2); g.lineTo((a + b) / 2 + sh, y + 9); g.lineTo((a + b) / 2 + sh + 9, y + 19); g.stroke();
      g.save(); g.strokeStyle = `rgba(255,77,109,${(0.55 + 0.45 * Math.sin(R.t * 16)).toFixed(2)})`; g.lineWidth = 3.5; rr(g, a + sh - 3, y - 6, b - a + 6, 28, 6); g.stroke(); g.restore();
      if (!q.gone) R.warn.push({ x0: a - 4, x1: b + 4, y0: y - 10, y1: y + 22, k: 'crack' });
    }
  }
}
function islBlowhole(g, w, l, live) {
  islTidePool(g, l.g0, l.g1);
  if (!live) { islBridge(g, l.g0, l.g1); return; }
  islDanger(g, l.g0 - 1.2, 'steam');
  const P = C.ISLAND.BLOW, t = R.t;
  for (const x of l.caps) {
    const X = sx(x), y = sy(P.Y), rw = P.W * T * 0.46; if (X < -80 || X > VW + 80) continue;
    const hit = R.cap && Math.abs(R.cap.x - x) < 0.2 ? Math.max(0, 1 - R.cap.t / 0.35) : 0;
    const gr = g.createLinearGradient(0, y - 26, 0, VH); gr.addColorStop(0, 'rgba(216,251,255,0.95)'); gr.addColorStop(0.55, 'rgba(0,229,200,0.65)'); gr.addColorStop(1, 'rgba(0,119,182,0.15)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(X - rw * 0.45, VH); g.lineTo(X - rw * 0.85, y + 6); g.quadraticCurveTo(X, y - 16 - hit * 14, X + rw * 0.85, y + 6); g.lineTo(X + rw * 0.45, VH); g.closePath(); g.fill();
    rr(g, X - rw, y - 6 - hit * 6, rw * 2, 16, 8); outlineFill(g, ISW.foam, SC.ink, 3);
    g.fillStyle = ISW.teal; g.beginPath(); g.arc(X - 10, y + 2 - hit * 6, 4, 0, 7); g.arc(X + 10, y + 2 - hit * 6, 4, 0, 7); g.fill();
    if (!reduced()) { g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; const dy = ((t * 44 + x * 11) % 28); g.beginPath(); g.moveTo(X - 8, y + 36 - dy); g.lineTo(X - 8, y + 22 - dy); g.moveTo(X + 8, y + 28 - dy); g.lineTo(X + 8, y + 14 - dy); g.stroke(); }
  }
}
function islandLine(g, w) {
  const live = cityLive(w);
  w.cityL.lines.forEach((l, li) => {
    const k = lineK(l);
    islStation(g, l.a, l.g0, 3.6, l.flag); islStation(g, l.g1, l.b, 3.6);
    if (k === 'skiff') islSkiffLine(g, w, l, li, live);
    else if (k === 'dock') islDock(g, w, l, li, live);
    else if (k === 'blowhole') islBlowhole(g, w, l, live);
  });
}
function islandZaps(g, w) {
  const t = R.t, near = w.blastNear;
  for (const z of w.snowZ || []) {
    const X = sx(z.at[0]), Y = sy(z.at[1]), y0 = sy(0), on = near === z && !z.done; if (X < -90 || X > VW + 90) continue;
    if (z.kind === 'brake') {
      rr(g, X - 14, y0 - 44, 28, 44, 5); outlineFill(g, ISW.steel2, SC.ink, 3);
      g.strokeStyle = SC.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(X, y0 - 44); g.lineTo(X, Y + 10); g.stroke();
      g.save(); glow(g, z.done ? ISW.teal : '#ff4d6d', 14); g.beginPath(); g.arc(X, Y, 13, 0, 7); outlineFill(g, z.done ? ISW.teal : '#ff4d6d', SC.ink, 3); g.restore();
      if (z.done) { g.strokeStyle = ISW.teal; g.lineWidth = 3.5; for (let i = 0; i < 3; i++) { const ax = X + 22 + i * 14; g.beginPath(); g.moveTo(ax, Y - 7); g.lineTo(ax + 7, Y); g.lineTo(ax, Y + 7); g.stroke(); } }
    } else {
      const hgt = 110; rr(g, X - 36, y0 - hgt, 14, hgt, 3); outlineFill(g, ISW.bamboo, SC.ink, 3); rr(g, X + 22, y0 - hgt, 14, hgt, 3); outlineFill(g, ISW.bamboo, SC.ink, 3);
      rr(g, X - 42, y0 - hgt - 12, 84, 16, 4); outlineFill(g, ISW.coral, SC.ink, 3);
      const open = z.done;
      for (let i = 0; i < 3; i++) { g.save(); g.translate(X - 18 + i * 18 + (open ? (i - 1) * 28 : 0), y0 - 44 - (open ? 36 + i * 8 : 0)); g.rotate(open ? (i - 1) * 0.65 : 0); rr(g, -9, -22, 18, 44, 4); outlineFill(g, open ? ISW.teal : ISW.bamboo2, SC.ink, 2.5); g.restore(); }
      g.save(); if (z.done) glow(g, ISW.stripe, 16); g.beginPath(); g.arc(X, y0 - hgt - 4, 7, 0, 7); outlineFill(g, z.done ? ISW.stripe : ISW.dark, SC.ink, 2); g.restore();
    }
    if (on) { g.save(); g.strokeStyle = `rgba(0,229,200,${(0.6 + 0.4 * Math.sin(t * 8)).toFixed(2)})`; g.lineWidth = 4; g.setLineDash([8, 6]); g.beginPath(); g.arc(X, Y, 30, 0, 7); g.stroke(); g.restore(); }
  }
}

let SNW = null; // the world while a snow layout is drawn (null otherwise)
const ED = (x) => (SNW ? (snowDrop(SNW, x) - R.camE) * T : 0);
const SNC = { snow: '#f7fbff', snow2: '#e3eef9', shade: '#c4d8ec', line: '#a9c6e3', ice: '#c9efff', ice2: '#7cc8f0', deep: '#1b4f8a', deep2: '#0b2449', out: '#1d2c45', steel: '#8394ab', steel2: '#4f5f78', orange: '#ff7a2e', red: '#e8433b', blue: '#2f7de1', navy: '#1c2230' };
const SC_SNOW = { ink: '#1d2c45', frame: '#7d8fa8', frame2: '#d6e3f2', suit: '#ffffff', teal: '#ff7a2e', teal2: '#ffd2a8', violet: '#7fd3ff', rock: '#9fb8cf', rock2: '#c4d6e8' }; // tech props in the snow palette (steel, ice, orange markers)
const PC_SNOW = { frame: '#7d8fa8', frame2: '#d6e3f2', strip: '#ff7a2e', out: '#1d2c45', inA: '#2f7de1', inB: '#bfe9ff', exA: '#ff7a2e', exB: '#ffd23f', grey: '#8a8f9c' };
function snowSegs(w) { const out = []; let x = -40; for (const r of w.snowL.runs) { if (r.a > x) out.push([x, r.a, 0]); out.push([r.a, r.e, C.SNOW.SLOPE]); x = r.e; } out.push([x, (w.lvl.length || x) + 60, 0]); return out; }
function snowGround(g, x0, x1, top) {
  const a = sx(x0), b = sx(x1), y = sy(top), yb = VH + 2400; if (b < -60 || a > VW + 60) return;
  const gr = g.createLinearGradient(0, y, 0, y + 260); gr.addColorStop(0, SNC.snow2); gr.addColorStop(1, SNC.shade);
  g.beginPath(); g.rect(a, y, b - a, yb - y); g.fillStyle = gr; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 3; g.beginPath(); g.moveTo(a, yb); g.lineTo(a, y); g.lineTo(b, y); g.lineTo(b, yb); g.stroke();
  g.strokeStyle = SNC.line; g.lineWidth = 2; for (let k = 1; k <= 4; k++) { const yy = y + 34 * k + (k % 2) * 6; g.beginPath(); g.moveTo(a + 6, yy); for (let x = a + 6; x < b - 6; x += 40) g.lineTo(Math.min(b - 6, x + 40), yy + ((x / 40) % 2 ? 3 : -3)); g.stroke(); }
  rr(g, a - 2, y - 7, b - a + 4, 16, 8); g.fillStyle = SNC.snow; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(160,200,235,0.55)'; for (let x = a + 18; x < b - 10; x += 52) g.fillRect(x, y + 2, 22, 3); // ski tracks
}
function crevasse(g, x0, x1) { // a deep blue glowing crack with icicle teeth on both lips and ice spikes far below (cartoon danger)
  const a = sx(x0), b = sx(x1), y = sy(0), yb = sy(-3.2); if (b < -60 || a > VW + 60) return;
  const gr = g.createLinearGradient(0, y, 0, yb + 80); gr.addColorStop(0, SNC.ice2); gr.addColorStop(0.35, SNC.deep); gr.addColorStop(1, SNC.deep2);
  g.fillStyle = gr; g.fillRect(a, y, b - a, VH + 2400 - y);
  const ph = reduced() ? 0 : R.t; g.fillStyle = `rgba(110,220,255,${(0.35 + 0.15 * Math.sin(ph * 2)).toFixed(2)})`; g.fillRect(a, yb - 6, b - a, 10); // the glow far down
  g.fillStyle = '#d8f6ff'; g.strokeStyle = SNC.out; g.lineWidth = 2;
  for (let x = a + 10; x < b - 8; x += 22) { const h = 26 + ((x * 0.37) % 3) * 8; g.beginPath(); g.moveTo(x - 8, yb + 30); g.lineTo(x, yb + 30 - h); g.lineTo(x + 8, yb + 30); g.closePath(); g.fill(); g.stroke(); } // ice spikes
  for (const [X, d] of [[a, 1], [b, -1]]) for (let i = 0; i < 3; i++) { const yy = y + 4 + i * 20, L = 22 - i * 5; g.beginPath(); g.moveTo(X, yy); g.lineTo(X + d * 9, yy + 5); g.lineTo(X, yy + L); g.closePath(); g.fillStyle = '#eafaff'; g.fill(); g.stroke(); } // icicles on the walls
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(a + 6, y + 4); g.lineTo(a + 6, y + 60); g.moveTo(b - 6, y + 4); g.lineTo(b - 6, y + 60); g.stroke();
}
function snowBridge(g, x0, x1, chute = false) { // Plain moves: a packed-snow bridge on steel cables; a zapped plug: the clear ice chute with arrows
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  if (chute) { rr(g, a - 8, y - 6, b - a + 16, 20, 8); g.fillStyle = 'rgba(190,236,255,0.9)'; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; for (let x = a + 6; x < b - 10; x += 24) { g.beginPath(); g.moveTo(x, y - 1); g.lineTo(x + 9, y + 4); g.lineTo(x, y + 9); g.stroke(); } return; }
  g.strokeStyle = SNC.steel2; g.lineWidth = 3; g.beginPath(); g.moveTo(a - 6, y + 2); g.quadraticCurveTo((a + b) / 2, y + 26, b + 6, y + 2); g.stroke();
  rr(g, a - 6, y - 6, b - a + 12, 22, 7); g.fillStyle = SNC.snow; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 3; g.stroke();
  g.fillStyle = SNC.shade; g.fillRect(a, y + 8, b - a, 5);
  g.lineCap = 'round'; for (const X of [a - 2, b + 2]) { g.strokeStyle = SNC.out; g.lineWidth = 6; g.beginPath(); g.moveTo(X, y - 4); g.lineTo(X, y - 34); g.stroke(); g.strokeStyle = SNC.steel2; g.lineWidth = 3; g.stroke(); } // steel posts
  g.strokeStyle = SNC.orange; g.lineWidth = 3; g.beginPath(); g.moveTo(a - 2, y - 30); g.quadraticCurveTo((a + b) / 2, y - 20, b + 2, y - 30); g.stroke(); // an orange safety rope
}
function kickerRamp(g, k) { // a packed-snow kicker with an orange lip marker (drawn in the run's sheared space)
  const X0 = sx(k - 2.2), X1 = sx(k + 1.5), Y = sy(0), H = 0.75 * T; if (X1 < -40 || X0 > VW + 40) return;
  g.beginPath(); g.moveTo(X0, Y + 2); g.quadraticCurveTo(X1 - 0.9 * T, Y + 2, X1, Y - H); g.lineTo(X1, Y + 2); g.closePath(); g.fillStyle = SNC.snow; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 3; g.stroke();
  g.fillStyle = SNC.orange; g.fillRect(X1 - 6, Y - H, 6, H + 2);
}
function brakePad(g, x0, x1) { // the braking pad: red and white chevrons painted on the snow
  const a = sx(x0), b = sx(x1), y = sy(0); if (b < -40 || a > VW + 40) return;
  g.save(); g.beginPath(); g.rect(a, y - 6, b - a, 14); g.clip();
  for (let x = a - 20, i = 0; x < b + 20; x += 26, i++) { g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 13, y + 1); g.lineTo(x, y + 8); g.lineTo(x + 9, y + 8); g.lineTo(x + 22, y + 1); g.lineTo(x + 9, y - 6); g.closePath(); g.fillStyle = i % 2 ? SNC.red : '#ffffff'; g.fill(); }
  g.restore();
}
function snowTerrain(g, w, gr) {
  const live = snowLive(w), S = w.snowL;
  for (const [x0, x1, s] of snowSegs(w)) {
    const a = sx(x0), b = sx(x1); if (b < -80 || a > VW + 80) continue;
    g.save(); g.beginPath(); g.rect(a - 0.5, -3000, b - a + 1, 9000); g.clip(); g.transform(1, s, 0, 1, 0, ED(x0) - s * a);
    for (let i = 1; i < gr.length; i++) if (gr[i][0] > gr[i - 1][1] && gr[i][0] > x0 - 8 && gr[i - 1][1] < x1 + 8) crevasse(g, gr[i - 1][1], gr[i][0]);
    for (const q of gr) if (q[1] > x0 - 2 && q[0] < x1 + 2) snowGround(g, q[0], q[1], q[2] ?? 0);
    for (const sd of w.lvl.solids || []) if (sd[1] > x0 && sd[0] < x1) worldSolid(g, sd);
    S.runs.forEach((r, ri) => { if (r.e < x0 - 10 || r.a > x1 + 10) return;
      r.gaps.forEach((q, j) => { if (!live) snowBridge(g, q[0], q[1]); else if (plugOpen(w, ri, j)) snowBridge(g, q[0], q[1], true); });
      for (const [k, land] of r.kicks) { if (live) kickerRamp(g, k); else snowBridge(g, k + 1.5, land - 1.5); }
      if (!s && r.e >= x0 - 0.01 && r.e < x1) brakePad(g, r.e, r.e + C.SNOW.PAD - 1);
    });
    g.restore();
  }
}
function raceFlag(g, x, lit) { const X = sx(x), Y = sy(0); if (X < -40 || X > VW + 40) return; g.strokeStyle = SNC.steel2; g.lineWidth = 5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - 84); g.stroke(); g.strokeStyle = SNC.steel; g.lineWidth = 2; g.stroke();
  const wv = reduced() ? 0 : Math.sin(R.t * 5 + x) * 3; g.beginPath(); g.moveTo(X + 2, Y - 84); g.lineTo(X + 34, Y - 74 + wv); g.lineTo(X + 2, Y - 62); g.closePath(); outlineFill(g, lit ? SNC.orange : SNC.blue, SNC.out, 3); }
function startGate(g, x) { const a = sx(x - 1.1), b = sx(x + 1.1), Y = sy(0); if (b < -40 || a > VW + 40) return; // two steel poles and an orange banner with chevrons
  g.strokeStyle = SNC.steel2; g.lineWidth = 6; for (const X of [a, b]) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - 150); g.stroke(); }
  rr(g, a - 6, Y - 168, b - a + 12, 30, 6); outlineFill(g, SNC.orange, SNC.out, 3);
  g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const X = (a + b) / 2 - 22 + i * 16; g.beginPath(); g.moveTo(X, Y - 160); g.lineTo(X + 8, Y - 153); g.lineTo(X, Y - 146); g.stroke(); } }
function penguin(g, x, i, cheer) { const X = sx(x), Y = sy(0); if (X < -40 || X > VW + 40) return; const hop = cheer && !reduced() ? Math.abs(Math.sin(R.t * 7 + i)) * 8 : 0;
  g.save(); g.translate(X, Y - hop); g.lineWidth = 2.5; g.strokeStyle = SNC.out;
  g.beginPath(); g.ellipse(0, -20, 12, 20, 0, 0, 7); g.fillStyle = '#26324a'; g.fill(); g.stroke(); g.beginPath(); g.ellipse(2, -17, 7, 14, 0, 0, 7); g.fillStyle = '#ffffff'; g.fill();
  g.beginPath(); g.moveTo(9, -27); g.lineTo(17, -24); g.lineTo(9, -22); g.closePath(); g.fillStyle = SNC.orange; g.fill(); g.beginPath(); g.ellipse(5, -31, 6, 3.4, 0, 0, 7); g.fillStyle = SNC.orange; g.fill(); g.stroke(); // goggles
  const up = cheer ? -1.3 - (reduced() ? 0 : 0.4 * Math.sin(R.t * 9 + i)) : -0.2; g.save(); g.translate(-9, -24); g.rotate(up); g.beginPath(); g.ellipse(0, 8, 3.5, 10, 0, 0, 7); g.fillStyle = '#26324a'; g.fill(); g.stroke(); g.restore();
  g.beginPath(); g.ellipse(-4, 0, 6, 2.5, 0, 0, 7); g.ellipse(6, 0, 6, 2.5, 0, 0, 7); g.fillStyle = SNC.orange; g.fill(); g.restore(); }
function snowPlug(g, w, z, glow) { // a packed-snow boulder wedged in the crack (the chute behind it is closed)
  const X = sx(z.at[0]), Y = sy(0); if (X < -80 || X > VW + 80) return; const r = 0.95 * T;
  g.save(); if (glow) { g.shadowColor = '#9bffea'; g.shadowBlur = 26; }
  g.beginPath(); g.arc(X, Y + 6, r, 0, 7); g.fillStyle = '#f4f8fd'; g.fill(); g.strokeStyle = SNC.out; g.lineWidth = 4; g.stroke(); g.shadowBlur = 0;
  g.strokeStyle = SNC.line; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 20, Y - 12); g.lineTo(X - 4, Y + 2); g.lineTo(X + 14, Y - 8); g.moveTo(X - 4, Y + 2); g.lineTo(X - 2, Y + 22); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.arc(X - 10, Y - 10, 16, 3.6, 4.4); g.stroke(); g.restore(); }
function snowLift(g, w, z, glow) { // a chairlift over the run: two steel towers, the cable, 4 chairs; the service box on a post (zap: lights go green and the chairs run, a banner on one)
  const xa = z.at[0] - 10, xb = z.at[0] + 10, on = !!z.done, ta = reduced() ? 0 : R.t; const A = [sx(xa), sy(0) + ED(xa) - ED(z.at[0]) - 7 * T], B = [sx(xb), sy(0) + ED(xb) - ED(z.at[0]) - 7 * T];
  if (B[0] < -120 || A[0] > VW + 120) return;
  g.save(); g.strokeStyle = SNC.steel2; g.lineWidth = 8; for (const [X, Y] of [A, B]) { g.beginPath(); g.moveTo(X, Y + 7 * T + 4); g.lineTo(X, Y); g.stroke(); rr(g, X - 26, Y - 8, 52, 12, 4); outlineFill(g, SNC.steel, SNC.out, 3); }
  g.strokeStyle = SNC.out; g.lineWidth = 3; g.beginPath(); g.moveTo(A[0], A[1] - 2); g.lineTo(B[0], B[1] - 2); g.stroke();
  for (let i = 0; i < 4; i++) { const u = ((i + 0.5) / 4 + (on ? ta * 0.08 : 0)) % 1, X = A[0] + (B[0] - A[0]) * u, Y = A[1] + (B[1] - A[1]) * u; g.strokeStyle = SNC.steel2; g.lineWidth = 3; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y + 46); g.stroke();
    rr(g, X - 18, Y + 42, 36, 10, 4); outlineFill(g, on ? SNC.orange : SNC.steel, SNC.out, 2);
    if (on && i % 2 === 0) { g.save(); g.translate(0, Y + 42 - sy(0)); penguin(g, X / T + R.cam.x, i, true); g.restore(); }
    if (on && i === 1) { g.beginPath(); g.moveTo(X + 18, Y + 44); g.lineTo(X + 58, Y + 40 + (reduced() ? 0 : Math.sin(ta * 6) * 4)); g.lineTo(X + 18, Y + 30); g.closePath(); outlineFill(g, SNC.orange, SNC.out, 2); } }
  const X = sx(z.at[0]), Y = sy(0); g.strokeStyle = SNC.steel2; g.lineWidth = 6; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, sy(z.at[1]) + 12); g.stroke();
  if (glow) { g.shadowColor = '#9bffea'; g.shadowBlur = 24; } rr(g, X - 20, sy(z.at[1]) - 18, 40, 34, 6); outlineFill(g, SNC.navy, SNC.out, 3); g.shadowBlur = 0;
  g.beginPath(); g.arc(X, sy(z.at[1]) - 1, 8, 0, 7); g.fillStyle = on ? '#5be07a' : SNC.red; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke(); g.restore(); }
function snowProps(g, w, at) { // start gates, respawn flags, penguins at the pads, the zap objects (all sprites: moved by their own drop)
  const live = snowLive(w), S = w.snowL, f = w.fox, tgt = live && w.blast > 0 ? blastTarget(w) : null;
  S.runs.forEach((r, ri) => { if (sx(r.e + C.SNOW.PAD) < -200 || sx(r.a) > VW + 200) return;
    at(r.a, () => startGate(g, r.a));
    if (live) for (const q of r.gaps) at(q[2], () => raceFlag(g, q[2], f.flagX >= q[2] - 1e-9 && f.x >= q[2]));
    const cheer = Math.abs(f.x - r.e - 4) < 7 && (f.brake || f.stopT > 0 || (f.ground && Math.abs(f.vx) < 0.1));
    for (const [j, dx] of [[0, 1.6], [1, 2.6]]) at(r.e + dx, () => penguin(g, r.e + dx, j + ri, cheer));
  });
  for (const z of w.snowZ || []) { if (z.kind === 'plug' && (z.done || !live)) continue; const glow = !!(tgt && tgt.i === z.i && !blastBayBlocked(w, f.x)); at(z.at[0], () => (z.kind === 'plug' ? snowPlug : snowLift)(g, w, z, glow)); }
}
// ---- one frame ----
export function draw(g, w, dt, { ghostAt = null } = {}) {
  R.t += dt; R.dt = dt; R.flipT = Math.max(0, (R.flipT || 0) - dt); R.bossHit = Math.max(0, R.bossHit - dt); R.shakeT = Math.max(0, (R.shakeT || 0) - dt); R.flashT = Math.max(0, (R.flashT || 0) - dt); R.pulseT = Math.max(0, (R.pulseT || 0) - dt); P = WORLDS[w.lvl.world] || WORLDS.x2; WLOOK = LOOK[w.lvl.world] || 'forest'; SC = WLOOK === 'snow' ? SC_SNOW : WLOOK === 'city' ? SC_CITY : WLOOK === 'factory' ? SC_FAC : SC0; PC = WLOOK === 'snow' ? PC_SNOW : WLOOK === 'city' ? PC_CITY : WLOOK === 'factory' ? PC_FAC : PC0; LEAFC = WLOOK === 'city' ? CITYC : LEAFC0; SNW = w.snowL ? w : null; // v0.9 W8a; v0.9 W9a: the Night City palettes
  const f = w.fox, L = w.lvl;
  // camera: Fox at 35% from the left, smooth; up when Fox is high (Spring Boots)
  const len = L.length || 20;
  // in front of an open bay the camera frames the whole bay (all 3 numbers and the vine door)
  const bayNear = w.bays.find((b) => b.state === 'ask' && f.x > b.x0 - 8 && f.x < b.curtain + 1);
  R.lead = (R.lead || 0) + (((SNW && f.sk && !reduced()) ? 2.5 * Math.min(1, f.skv / (C.SNOW.V * C.RUN_SPEED)) : 0) - (R.lead || 0)) * Math.min(1, dt * 2); // v0.9 W8a: look further ahead at speed
  const want = bayNear ? Math.max(f.x - 15, Math.min(f.x - 3, bayNear.x0 - 2.5)) : f.x - 7 + R.lead;
  const wx = f.warp && reduced() ? (f.warp.t / f.warp.dur < 0.5 ? f.warp.x0 : f.warp.x1) - 7 : want; // v0.9 S1: reduced motion: no pan during a warp (a cut at the middle of the fade)
  const tx = w.kind === 'boss' ? 0 : Math.max(0, Math.min(len - 20, wx));
  const ty = Math.max(0, f.y - 5.5);
  const k = Math.min(1, dt * 6);
  R.cam.x += (tx - R.cam.x) * (Math.abs(tx - R.cam.x) > 8 || f.warp ? 1 : k); R.cam.y += (ty - R.cam.y) * k; // (v0.9 S1: the camera rides the warp pan)
  if (SNW) { const ahead = snowDrop(w, R.cam.x + 19) - snowDrop(w, f.x); R.eK += (Math.min(3.2, Math.max(0, ahead * 0.85)) - R.eK) * Math.min(1, dt * 2.5); R.camE = snowDrop(w, f.x) + R.eK; } else { R.camE = 0; R.eK = 0; } // v0.9 W8a: Fox's height stays; the view lifts while the run drops away ahead
  const at = (x, fn) => { if (!SNW) return fn(); g.save(); g.translate(0, ED(x)); fn(); g.restore(); }; // v0.9 W8a: a sprite moves down by the drop at its x
  g.save();
  if (R.shakeT > 0) g.translate(Math.sin(R.t * 90) * 6 * (R.shakeT / 0.18), Math.cos(R.t * 77) * 4 * (R.shakeT / 0.18));
  background(g, w);
  if (w.leaves && WLOOK !== 'city') fallingLeaves(g); // v0.8 W5: autumn leaves drift across the sky (v0.9 W9a: not in Night City)
  // focus moment: the background dims a little while a sum is asked
  const asking = w.bays.some((b) => b.state === 'ask' && sx(b.x0) < VW && sx(b.curtain) > 0) || !!(w.boss && w.boss.q && w.boss.phase === 'ask');
  R.dim += ((asking ? 1 : 0) - (R.dim || 0)) * Math.min(1, dt * 5);
  if (R.dim > 0.01) { g.fillStyle = `rgba(20,24,40,${(0.18 * R.dim).toFixed(3)})`; g.fillRect(-20, -20, VW + 40, VH + 40); }
  if (w.boss) { try { parade(g, w); } catch { /* never stop the game for a background picture */ } }
  // pits (soft leaf floors) between ground pieces
  const gr = L.ground.slice().sort((p, q) => p[0] - q[0]);
  if (SNW) snowTerrain(g, w, gr); else { // v0.9 W8a: the sheared snow mountain
  for (let i = 1; i < gr.length; i++) if (gr[i][0] > gr[i - 1][1]) { if (w.ptrench && w.ptrench.some((s) => gr[i - 1][1] >= s.f0 - 0.01 && gr[i][0] <= s.f1 + 0.01)) lavaPit(g, gr[i - 1][1], gr[i][0]); /* v0.9 S1: the trap field is lava with spike rocks */ else if (w.rafts) waterPit(g, gr[i - 1][1], gr[i][0]); else leafBed(g, gr[i - 1][1], gr[i][0]); } // v0.8 W6: lagoon water on the Island
  sculptTerrain(g, gr);
  if (w.clouds) for (const s of gr) cloudGround(g, s[0], s[1], s[2] ?? 0); // v0.8 W4b: puffy cloud ground
  if (w.leaves && WLOOK !== 'city') for (const s of gr) leafGround(g, s[0], s[1], s[2] ?? 0); // v0.8 W5: the leaf carpet (v0.9 W9a: not in Night City)
  for (const s of L.solids || []) worldSolid(g, s); } // v0.9 S3: per-world solid art (forest worlds still use log / lowBranch)
  if (w.moves && !w.movesOff && L.zones && C.PHYS[L.world] && C.PHYS[L.world].wind) windStreaks(g, w); // v0.8 W4: gust streaks (1 s warning, then the push); gone with Plain moves
  if (w.moves && !w.movesOff && L.zones && C.PHYS[L.world] && C.PHYS[L.world].grip) for (const z of L.zones) if (z.kind === 'ice') iceStrip(g, z); // v0.8 W3: ice (stripes and sparkles, not only colour); gone with Plain moves
  // v0.4: walls are invisible (v0.3 drew them as full-height green bars); the boss arena shows a short fence instead.
  if (L.fence) fence(g, L.fence);
  for (const m of L.mushrooms || []) mushroom(g, m[0]);
  if (R.cb) { R.cb.t += dt; if (R.cb.t > 0.35) R.cb = null; }
  if (R.kb) { R.kb.t += dt; if (R.kb.t > 0.3) R.kb = null; }
  if (R.lb) { R.lb.t += dt; if (R.lb.t > 0.3) R.lb = null; } if (R.cap) { R.cap.t += dt; if (R.cap.t > 0.25) R.cap = null; } // v0.9 W2a
  if (w.leaves) for (const x of L.leaves.piles || []) { const bo = bounceOn(w, x); (WLOOK === 'city' ? cushion : leafPile)(g, x, bo, bo && R.lb && Math.abs(R.lb.x - x) < 0.1 ? 1 - R.lb.t / 0.3 : 0); } // v0.8 W5 leaf piles (v0.9 W9a: bounce cushions in Night City)
  if (w.craters) { for (const x of L.craters.pads || []) { const bo = bounceOn(w, x); craterPad(g, x, bo, bo && R.kb && Math.abs(R.kb.x - x) < 0.1 ? 1 - R.kb.t / 0.3 : 0); } for (const [x0, x1, y] of L.craters.ledges || []) craterLedge(g, x0, x1, y); } // v0.8 W13 Moon craters + ledges
  if (w.rings) { const live = ringLive(w); for (const st of w.rings) { if (live && physK(w, st.pads[0][0]) > 0.5) for (let j = 0; j < 3; j++) ringPath(g, st.pads[j], st.pads[j + 1]); for (let j = 0; j < 3; j++) ringPad(g, st.pads[j][0], st.pads[j][1], live, j); } } // v0.8 W7 ring pads (+ flight paths)
  if (w.ptrench) portalSets(g, w); // v0.9 S1 Saturn portals: bridge (Plain moves), respawn flags, rings, the warp line
  R.warn = []; // v0.9 W2a: the warnings drawn this frame (the meadow fills it)
  if (w.cityL) { if (w.cityL.rainbow) { rainbowLine(g, w); rainbowZaps(g, w); } else if (w.cityL.cloud) { cloudLine(g, w); cloudZaps(g, w); } else if (w.cityL.island) { islandLine(g, w); islandZaps(g, w); } else if (w.cityL.moon) { moonLine(g, w); moonZaps(g, w); } else if (w.cityL.canyon) { canyonLine(g, w); canyonZaps(g, w); } else if (w.cityL.mead) { meadLine(g, w); meadZaps(g, w); } else if (w.cityL.fac) { facLine(g, w); facZaps(g, w); } else { cityLine(g, w); cityZaps(g, w); } } // v0.9 W2a: the Spring Meadow sections // v0.9 W9a: the Night City gondola line and zap objects
  if (w.cars) { const live = carLive(w); for (const c of w.cars) carDraw(g, c, live && physK(w, c.x) > 0.5, w.fox.inCar); } // v0.8 W12 cable cars
  if (w.skis) { const live = skiLive(w); for (const s of w.skis) skiSlope(g, s, live && physK(w, s.x0) > 0.5); } // v0.8 W11 ski slopes
  if (w.cannons) { const live = cannonLive(w); for (const c of w.cannons) cannonDraw(g, c, live && physK(w, c.x) > 0.5, w.fox.inCannon === c); } // v0.8 W10 coconut cannons
  if (w.lifts) { const live = liftLive(w); for (const l of w.lifts) { liftTube(g, l, live && physK(w, l.x) > 0.5); liftPath(g, l); } } // v0.8 W9 lift tubes + high paths
  if (w.carts) { const live = cartLive(w); for (const c of w.carts) { cartRails(g, c); if (w.fox.cart !== c) cartBody(g, c, live); } } // v0.8 W8 mine carts (the one Fox rides is drawn after him)
  if (R.rb) { R.rb.t += dt; if (R.rb.t > 0.5) R.rb = null; else { const k = R.rb.t / 0.5; g.strokeStyle = `rgba(255,210,63,${(1 - k).toFixed(2)})`; g.lineWidth = 5; g.beginPath(); g.ellipse(sx(R.rb.x), sy(R.rb.y) - 3, 30 + k * 80, 8 + k * 16, 0, 0, Math.PI * 2); g.stroke(); } }
  if (R.rip) { R.rip.t += dt; if (R.rip.t > 0.6) R.rip = null; }
  if (w.rafts) { const live = raftLive(w); for (const r of w.rafts) raftDraw(g, r, live); for (let i = 1; i < gr.length; i++) if (gr[i][0] > gr[i - 1][1]) waterPit(g, gr[i - 1][1], gr[i][0], true); // v0.8 W6 rafts, then the see-through front water
    if (R.rip) { const k = R.rip.t / 0.6; g.strokeStyle = `rgba(255,255,255,${(1 - k).toFixed(2)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(sx(R.rip.x), sy(WATER_Y), 20 + k * 70, 5 + k * 10, 0, 0, Math.PI * 2); g.stroke(); } }
  for (const p of onewaysAt(w)) at(p.x0, () => { if (p.num || p.leaf || p.crater || p.raft || p.lift) return; if (p.gond !== undefined || p.slab !== undefined || p.cap !== undefined) return; /* v0.9 W9a: cabins are drawn by cityLine (v0.9 W4a: slabs, caps and geyser tops by their line) */ if (p.pmover) { techBlock(g, p.x0, p.x1, p.y); return; } /* v0.9 S1: the lift block in a trap field */ /* v0.8 W13: craters and ledges are drawn by craterPad / craterLedge */ /* v0.8 W9: the lift path is drawn by liftPath */ /* v0.8 W5: leaf piles are drawn by leafPile */ if (p.cloud || (p.mover && w.clouds)) { const bo = p.bounce && bounceOn(w, (p.x0 + p.x1) / 2); cloudPlat(g, p.x0, p.x1, p.y, bo, bo && R.cb && Math.abs(R.cb.x - (p.x0 + p.x1) / 2) < 0.1 ? 1 - R.cb.t / 0.35 : 0); } else if (p.mover) leaf(g, p.x0, p.x1, p.y); else plank(g, p.x0, p.x1, p.y); }); // v0.8 W4b: cloud platforms
  for (const p of w.tricks || []) at(p.x, () => trickProp(g, w, p)); // v0.7d trick props (behind Fox, in front of the ground)
  if (L.checkpoint) at(L.checkpoint, () => flag(g, L.checkpoint, false));
  if (L.finish) at(L.finish, () => flag(g, L.finish, true));
  if (SNW) snowProps(g, w, at); // v0.9 W8a: start gates, respawn flags, penguins, the zap objects
  for (const b of w.bays) at(b.x0, () => {
    sign(g, b);
    if (sx(b.x0) > VW + 100 || sx(b.curtain) < -100) { return; }
    if (b.revealT > 0) { curtain(g, b); return; }
    if (b.q && b.q.typed) { padStone(g, b); curtain(g, b); return; }
    if (w.pbays && b.portal) { b.plats.forEach((cx, i) => { if (b.gone && b.gone.includes(i)) return; answerPortal(g, cx, i, b.q && b.state !== 'next' ? b.q.choices[i] : null, { sunk: b.sunk.includes(i), glow: b.glow === i, ok: b.state === 'done' && b.q && i === b.q.correctIndex, pulse: b.state === 'ask' ? R.pulseT / 0.6 : 0, fade: b.sunk.includes(i) ? Math.max(0.35, 1 + b.plY[i]) : 1 }); }); curtain(g, b); return; } // v0.9 S1 answer portals // v0.7c: one wide pad stone (a plank bridge once it is answered)
    b.plats.forEach((cx, i) => {
      if (b.gone && b.gone.includes(i)) return; // v0.5a assist: only 2 platforms
      const sunk = b.sunk.includes(i);
      const val = b.q && b.state !== 'next' ? b.q.choices[i] : null; // v0.6: blank stones for a moment before an 'Again!' question
      numPlat(g, cx - C.PLAT_W / 2, C.PLAT_Y + b.plY[i] - (sunk ? 0.8 : 0), val, { glow: b.glow === i, ok: b.state === 'done' && b.q && i === b.q.correctIndex, fade: sunk ? 0.45 : 1, pulse: b.state === 'ask' ? R.pulseT / 0.6 : 0, flash: b.state === 'done' && b.q && i === b.q.correctIndex ? R.flashT / 0.35 : 0 });
    });
    curtain(g, b);
    if (b.q && b.q.again && b.state === 'ask') againTag(g, b.plats[1], C.PLAT_Y + 3.1);
  });
  if (w.boss) {
    boss(g, w);
    const B = w.boss;
    if (B.q && B.phase === 'ask') bossPlats(w).forEach((p, i) => { if (B.gone && B.gone.includes(i)) return; const sunk = B.sunk.includes(i); numPlat(g, p.x0, C.PLAT_Y + B.plY[i] - (sunk ? 0.8 : 0), B.q.choices[i], { glow: B.glow === i, fade: sunk ? 0.45 : 1, pulse: R.pulseT / 0.6 }); });
  }
  for (const p of w.pickups) { if (p.got) continue; if (sx(p.x) < -30 || sx(p.x) > VW + 30) continue; at(p.x, () => { if (p.kind === 'acorn') acorn(g, p.x, p.y + Math.sin(R.t * 3 + p.x) * 0.06); else if (p.kind === 'part') shuttlePart(g, p, w); else if (p.kind === 'flower') flower(g, p.x, p.y); else if (p.kind === 'shard') shardGem(g, p.x, p.y, !!p.had); else bubble(g, p); }); }
  for (const m of w.mons) at(m.x, () => monster(g, m));
  if (ghostAt) at(ghostAt.x, () => ghost(g, w, ghostAt)); else R.ghostAlpha = 0;
  at(f.x, () => fox(g, w, dt));
  if (w.cars && w.fox.inCar) carCabin(g, w.fox.inCar.cx, w.fox.inCar.cy, true); // v0.8 W12: the cabin's lower front over Fox's legs
  if (w.carts && w.fox.cart) cartBody(g, w.fox.cart, true); // v0.8 W8: the cart's front over Fox's legs
  if (w.cityL && (w.cityL.canyon || w.cityL.moon || w.cityL.island || w.cityL.cloud || w.cityL.rainbow) && f.hang && f.hang.cart) { const l = w.cityL.lines[f.hang.li], k = lineK(l), [hx, hy] = zipHandle(w, f.hang.li), a = Math.atan2(cartRailY(l, hx + 0.2) - cartRailY(l, hx - 0.2), 0.4) * -0.8; (k === 'glider' ? cldGlider : k === 'skiff' ? islSkiff : k === 'rover' ? moonRover : canCart)(g, sx(hx), sy(hy) - 8, a, true); } // v0.9 W4a: the cart's front panel over Fox's legs
  if (w.portalTint) { g.save(); g.fillStyle = 'rgba(42, 24, 96, 0.14)'; g.fillRect(0, 0, VW, VH); g.strokeStyle = 'rgba(55, 230, 255, 0.35)'; g.lineWidth = 6; g.strokeRect(3, 3, VW - 6, VH - 6); g.restore(); }
  drawEffects(g, dt);
  g.restore();
}
// A still icon for menus (How to play, HUD power ring)
export function iconCanvas(kind, size = 56) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.scale(2, 2);
  if (kind === 'boots' || kind === 'bubble') powerIcon(g, kind, size / 2, size / 2, size / 36);
  c.className = 'icv'; c.style.width = c.style.height = size + 'px'; return c;
}
// UI hero canvas (Start, How-to, Looks, Hooray/Boss Win, Warm-up, Level Finish ...): draws the SELECTED hero's illustrated Tech Suit WebP.
// The procedural puppet (puppet.js) is only the offline / broken-image fallback, used when the hero WebP failed to load, never while it is loading.
const UI_POSE_ANIM = { dance1: 'win', dance: 'win', joy: 'win', jump: 'jump', fall: 'fall', run: 'run' };
const uiLook = (g, L, hx, hy, hs) => { // (hx, hy) = top centre of the hero's head // Squad-fuel head looks (party hat, star glasses, crown) kept on the Looks screen, drawn over the hero's head
  if (!L || !L.length) return;
  g.save(); g.translate(hx, hy + 14 * hs); g.scale(hs, hs); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#1d2433';
  if (L.includes('glasses')) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4 : 9; g.lineTo(9 + Math.cos(a) * r, -9 + Math.sin(a) * r); } g.closePath(); g.fillStyle = 'rgba(255,210,63,0.55)'; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -10); g.lineTo(-14, -12); g.stroke(); }
  if (L.includes('crown')) {
    g.beginPath(); g.moveTo(-11, -16); g.lineTo(-13, -32); g.lineTo(-6, -24); g.lineTo(0, -36); g.lineTo(6, -24); g.lineTo(13, -32); g.lineTo(11, -16); g.closePath();
    g.fillStyle = '#ffd23f'; g.fill(); g.stroke(); g.beginPath(); g.arc(0, -21, 2.5, 0, Math.PI * 2); g.fillStyle = '#e8434b'; g.fill();
  } else if (L.includes('hat')) {
    g.beginPath(); g.moveTo(-10, -17); g.lineTo(1, -48); g.lineTo(12, -17); g.closePath(); g.fillStyle = '#4f9dff'; g.fill(); g.stroke();
    g.save(); g.clip(); g.strokeStyle = '#ffd23f'; g.lineWidth = 4; for (const y of [-24, -33, -42]) { g.beginPath(); g.moveTo(-14, y + 4); g.lineTo(16, y - 3); g.stroke(); } g.restore();
    g.beginPath(); g.moveTo(-10, -17); g.lineTo(1, -48); g.lineTo(12, -17); g.closePath(); g.strokeStyle = '#1d2433'; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(1, -49, 4.5, 0, Math.PI * 2); g.fillStyle = '#e8434b'; g.fill(); g.stroke();
  }
  g.restore();
};
// top of the head in a strip frame: [x centre, y] as fractions of the frame (cached per image + frame)
const uiHeadCache = new WeakMap();
function uiHeadTop(sp, fIdx) {
  let m = uiHeadCache.get(sp.img); if (!m) { m = {}; uiHeadCache.set(sp.img, m); }
  if (m[fIdx]) return m[fIdx];
  let out = [0.5, 0.12];
  try {
    const c = document.createElement('canvas'); c.width = sp.fw; c.height = sp.fh; const q = c.getContext('2d', { willReadFrequently: true });
    q.drawImage(sp.img, fIdx * sp.fw, 0, sp.fw, sp.fh, 0, 0, sp.fw, sp.fh);
    const d = q.getImageData(0, 0, sp.fw, sp.fh).data;
    let top = -1;
    for (let y = 0; y < sp.fh && top < 0; y++) for (let x = 0; x < sp.fw; x++) if (d[(y * sp.fw + x) * 4 + 3] > 60) { top = y; break; }
    if (top >= 0) { // centre of the head band: opaque pixels in the top 18 % of the figure
      let sx0 = 0, n = 0; const band = Math.round(sp.fh * 0.18);
      for (let y = top; y < Math.min(sp.fh, top + band); y++) for (let x = 0; x < sp.fw; x++) if (d[(y * sp.fw + x) * 4 + 3] > 60) { sx0 += x; n++; }
      out = [n ? sx0 / n / sp.fw : 0.5, top / sp.fh];
    }
  } catch { /* keep the default */ }
  m[fIdx] = out; return out;
}
function drawUiEmote(g, emote, size, x0, y0, drawW, drawH) {
  if (!emote || emote === 'signature') return;
  const sc = drawH / 134;
  g.save();
  if (emote === 'micdrop') {
    const ax = x0 + drawW * 0.78, ay = y0 + drawH * 0.76;
    g.fillStyle = '#ffd23f'; g.strokeStyle = '#3a2116'; g.lineWidth = 2 * sc;
    g.beginPath(); g.ellipse(ax, ay, 7 * sc, 9 * sc, 0.2, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#8b572a'; g.beginPath(); g.arc(ax - 1 * sc, ay - 6 * sc, 7 * sc, Math.PI, 0); g.fill(); g.stroke();
    g.strokeStyle = '#fff59d'; g.lineWidth = 1.6 * sc;
    g.beginPath(); g.arc(ax, ay + 6 * sc, 11 * sc, 0, Math.PI); g.stroke();
  } else if (emote === 'backflip') {
    const cx = size / 2, cy = size * 0.52;
    g.strokeStyle = 'rgba(55,230,255,0.85)'; g.lineWidth = 3 * sc; g.setLineDash([6 * sc, 4 * sc]);
    g.beginPath(); g.arc(cx, cy, size * 0.36, -Math.PI * 0.8, Math.PI * 0.55); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#ffd23f';
    for (let i = 0; i < 6; i++) { const a = i * 1.05; g.beginPath(); g.arc(cx + Math.cos(a) * size * 0.34, cy + Math.sin(a) * size * 0.34, 2.8 * sc, 0, 7); g.fill(); }
  } else if (emote === 'highfive') {
    const dx = x0 + drawW * 0.82, dy = y0 + drawH * 0.28;
    g.fillStyle = 'rgba(55,230,255,0.35)'; g.strokeStyle = '#37e6ff'; g.lineWidth = 2 * sc;
    g.shadowColor = '#37e6ff'; g.shadowBlur = 8 * sc;
    g.beginPath(); g.ellipse(dx, dy, 10 * sc, 6.5 * sc, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(dx - 2 * sc, dy, 2.2 * sc, 0, 7); g.fill();
    g.beginPath(); g.moveTo(dx - 13 * sc, dy - 6 * sc); g.lineTo(dx - 7 * sc, dy - 2 * sc); g.moveTo(dx - 14 * sc, dy + 2 * sc); g.lineTo(dx - 8 * sc, dy + 2 * sc); g.stroke();
  }
  g.restore();
}
function drawUiTrailPreview(g, trail, size, x0, y0, drawW, drawH) {
  if (!trail) return;
  const cols = { cyan: ['#37e6ff'], comet: ['#fff7cc', '#ffd23f'], frost: ['#d8f8ff', '#7fd9ff'], magma: ['#ff6a2b', '#ffd23f'], neon: ['#ff4fd8', '#37e6ff'], rainbow: ['#ff5a5f', '#ffd23f', '#55d970', '#37e6ff', '#9b6bff'], lightning: ['#fff6b0', '#ffd23f'] };
  const pal = cols[trail] || cols.cyan;
  const sc = drawH / 134;
  g.save();
  for (let i = 0; i < 6; i++) {
    const px = x0 + drawW * (0.12 + i * 0.06), py = y0 + drawH * (0.78 - (i % 3) * 0.14);
    g.fillStyle = pal[i % pal.length]; g.strokeStyle = pal[i % pal.length];
    g.globalAlpha = 0.45 + i * 0.09;
    if (trail === 'lightning') { g.lineWidth = 2.2 * sc; g.beginPath(); g.moveTo(px - 6 * sc, py - 4 * sc); g.lineTo(px, py); g.lineTo(px - 2 * sc, py + 4 * sc); g.lineTo(px + 6 * sc, py); g.stroke(); }
    else if (trail === 'cyan' || trail === 'neon') { g.lineWidth = 2.8 * sc; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - 7 * sc, py); g.lineTo(px + 7 * sc, py); g.stroke(); }
    else { g.beginPath(); g.arc(px, py, 3.2 * sc, 0, 7); g.fill(); }
  }
  g.restore();
}
export function foxCanvas(poseName = 'idle', size = 120, face = 'happy', looks = V.looks, heroId = null, opts = {}) {
  const hero = heroId || V.hero || 'fox';
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.scale(2, 2);
  c.className = 'foxcv'; c.style.width = c.style.height = size + 'px'; c.dataset.hero = hero;
  const L = looks === undefined ? V.looks : looks;
  const gear = opts && 'gear' in opts ? opts.gear : V.gear;
  const emote = (opts && opts.emote) || (poseName === 'dance1' && gear && gear.emote) || 'signature';
  const anim = (opts && opts.anim) || UI_POSE_ANIM[poseName] || 'idle';
  const paint = () => {
    g.save(); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, size, size); g.restore();
    const st = heroArtState(hero);
    const sp = st === 'ready' ? heroStrip(hero, anim) : null;
    if (sp && sp.img && sp.img.naturalWidth) {
      if (emote === 'squad' && (poseName === 'dance1' || (opts && opts.emote === 'squad'))) {
        const others = ['fox', 'panda', 'frog', 'owl'].filter((h) => h !== hero);
        g.save();
        const cx = size / 2, cy = size * 0.56;
        g.strokeStyle = 'rgba(55,230,255,0.45)'; g.lineWidth = 2;
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(cx + Math.cos(a) * size * 0.22, cy + Math.sin(a) * size * 0.22); g.lineTo(cx + Math.cos(a) * size * 0.46, cy + Math.sin(a) * size * 0.46); g.stroke(); }
        g.restore();
        // v1.1.0-b QA P1-1: four distinct x positions (0.13, 0.38, 0.62, 0.87); the active hero stands at 0.38 in front
        const slots = [[others[0], 0.13, 0.88, 0.46], [others[1], 0.62, 0.88, 0.46], [others[2], 0.87, 0.88, 0.46]];
        for (const [oh, fx, fy, fh] of slots) {
          const osp = heroStrip(oh, 'win') || heroStrip(oh, 'idle');
          if (!osp || !osp.img || !osp.img.naturalWidth) continue;
          const dh = size * fh, dw = dh * (osp.fw / osp.fh);
          g.save(); g.shadowColor = 'rgba(12,18,32,0.35)'; g.shadowBlur = 4;
          g.drawImage(osp.img, 0, 0, osp.fw, osp.fh, size * fx - dw * osp.ax, size * fy - dh * osp.ay, dw, dh);
          g.restore();
        }
        const drawH = size * 0.56, drawW = drawH * (sp.fw / sp.fh);
        const x0 = size * 0.38 - drawW * sp.ax, y0 = size * 0.99 - drawH * sp.ay;
        drawGearBehind(g, hero, x0, y0, drawW, drawH, gear, R.t || 0);
        g.save(); g.shadowColor = 'rgba(12,18,32,0.45)'; g.shadowBlur = 6;
        g.drawImage(sp.img, 0, 0, sp.fw, sp.fh, x0, y0, drawW, drawH); g.restore();
        drawGearFront(g, hero, x0, y0, drawW, drawH, gear, R.t || 0, { badge: true });
        c.dataset.src = 'webp'; c.dataset.emote = 'squad';
        return;
      }
      const fIdx = reduced() ? 0 : Math.floor(Math.max(0, R.t || 0) * sp.fps) % sp.frames;
      const drawH = size * 0.76, drawW = drawH * (sp.fw / sp.fh);
      const x0 = size / 2 - drawW * sp.ax, y0 = size * 0.97 - drawH * sp.ay;
      if (opts && opts.trailPreview) drawUiTrailPreview(g, opts.trailPreview, size, x0, y0, drawW, drawH);
      drawGearBehind(g, hero, x0, y0, drawW, drawH, gear, R.t || 0);
      g.save();
      if (emote === 'backflip' && (poseName === 'dance1' || (opts && opts.emote === 'backflip'))) {
        g.translate(size / 2, size * 0.54); g.rotate(-0.28); g.translate(-size / 2, -size * 0.54);
      }
      g.translate(x0, y0);
      g.shadowColor = 'rgba(12,18,32,0.35)'; g.shadowBlur = 5;
      g.drawImage(sp.img, fIdx * sp.fw, 0, sp.fw, sp.fh, 0, 0, drawW, drawH);
      g.restore();
      drawGearFront(g, hero, x0, y0, drawW, drawH, gear, R.t || 0, { badge: true });
      if (poseName === 'dance1' || (opts && opts.emote)) drawUiEmote(g, emote, size, x0, y0, drawW, drawH);
      c.dataset.src = 'webp';
      if (L && L.length) {
        const top = uiHeadTop(sp, fIdx);
        uiLook(g, L, x0 + drawW * top[0], y0 + drawH * top[1], Math.max(0.45, drawH / 130 * 1.05));
      }
      return;
    }
    if (st === 'pending') { c.dataset.src = 'pending'; return; }
    g.save(); g.translate(size / 2, size * 0.95); const s = size / 130; g.scale(s, s); if (rigReady()) drawFox(g, poseOf(poseName), { face, looks: L }); g.restore();
    c.dataset.src = 'puppet';
  };
  paint();
  if (emote === 'squad') for (const oh of ['fox', 'panda', 'frog', 'owl']) if (oh !== hero && heroArtState(oh) !== 'ready') { preloadHero(oh); const offS = onHeroArt(() => { if (!c.isConnected) { offS(); return; } paint(); if (['fox', 'panda', 'frog', 'owl'].every((h) => heroArtState(h) === 'ready')) offS(); }); }
  if (c.dataset.src !== 'webp') {
    const off = onHeroArt(() => { if (!c.isConnected && c.dataset.seen) { off(); return; } paint(); if (c.dataset.src === 'webp' || c.dataset.src === 'puppet') off(); });
    preloadHero(hero);
  }
  return c;
}
