// The pure, fixed-step platformer simulation (spec 4, 5.6, 6.1, 7, 8). No drawing, no DOM, no clock, no Math.random:
// the same level + the same question context + the same input log always gives the same run, step for step (AC-21, AC-30).
// Units: 1 T (tile). y points up; the ground top is y = 0.
import { CONFIG as C } from './config.js';

const DT = C.STEP_S;
export const BITS = { left: 1, right: 2, jump: 4, down: 8, pick1: 16, pick2: 32, pick3: 64 };
// v0.7c (C2): the number pad sends a key code in bits 7-10: digit d = d + 1 (1-10), 11 = delete, 12 = OK. A new code (an edge) = one key press.
export const PAD = { shift: 7, del: 11, ok: 12, code: (bits) => (bits >> 7) & 15, bits: (code) => code << 7 }; // v0.6: pick1-3 = the Fix-it card buttons (keys 1-3)
// v0.7a (A2) Fix-it card: 2 buttons, the right answer and ONE wrong number: never a number the child already chose on this bay. If every
// other number of the question was already chosen (a second miss), a new near miss is made (c +/- the table, c +/- 1 ...). The order of the
// 2 buttons is fixed by the question and the miss count: (a*7 + b*3 + n) % 2. No RNG, so replays match. `tried` = the numbers chosen so far.
export function cardOpts(q, n = 0, tried = []) {
  let wrong = q.choices.find((v) => v > 0 && v !== q.c && !tried.includes(v));
  if (wrong === undefined) {
    const cand = [q.c + q.a, q.c - q.a, q.c + q.b, q.c - q.b, q.c + 1, q.c - 1, q.c + 10, q.c - 10, q.c + 2, q.c - 2];
    wrong = cand.find((v) => v > 0 && v !== q.c && !tried.includes(v) && !q.choices.includes(v)) ?? cand.find((v) => v > 0 && v !== q.c && !tried.includes(v)) ?? q.c + 3;
  }
  const opts = (q.a * 7 + q.b * 3 + n) % 2 === 0 ? [q.c, wrong] : [wrong, q.c];
  return { opts, right: opts.indexOf(q.c) };
}
// v0.5 B2: Fox's height (a slide makes Fox low)
export const foxH = (f) => (f.slide > 0 ? C.SLIDE_H : C.FOX_H);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tri = (t, period) => { const p = ((t / period) % 1 + 1) % 1; return p < 0.5 ? p * 4 - 1 : 3 - p * 4; }; // -1..1..-1

export function newWorld(lvl, opts = {}) {
  const w = {
    lvl, kind: lvl.kind, steps: 0, timer: 0, timerOn: false, started: false, finished: false, frozen: 0,
    mode: 'play', modeT: 0, card: null, events: [], acorns: 0, acornsGot: 0,
    jumpHelp: !!opts.jumpHelp, autoHelp: opts.autoHelp !== false, pits: 0, reachMiss: 0, slow: opts.calm ? C.CALM_SLOW : 1, hard: !!opts.hard, penalty: 0, rightCount: 0,
    fox: { x: lvl.start, y: 0, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, held: false, face: 1, inv: 0, push: 0, sink: 0, wobble: 0,
      safe: { x: lvl.start, y: 0 }, still: 0, bop: 0, land: 0, launch: null, dj: false, glide: false, slide: 0, jy: null, cut: false, wall: false },
    prev: 0, power: null, powerT: 0, powersGot: 0,
    pickups: [...(lvl.acorns || []).map(([x, y]) => ({ kind: 'acorn', x, y, got: false })), ...(lvl.parts || []).map(([x, y], i) => ({ kind: 'part', i, x, y, got: false, had: (opts.hadParts || []).includes(i) }))],
    partsGot: [], // v0.5b2 shuttle parts found in this run
    mons: (lvl.monsters || []).map((m, i) => ({ ...m, id: i, x: m.x, y: m.y || 0, state: 'live', t: 0, dir: 1 })),
    bays: (lvl.bays || []).map((b) => ({ ...b, q: null, state: 'wait', sunk: [], gone: [], misses: 0, plY: [0, 0, 0], open: 0, glow: -1, landed: -1 })),
    tricks: (lvl.trick || []).map((p) => ({ ...p, r: 0, seen: false })), // v0.7d: trick props (drawn only; r = how far the steps are shown, 0-1)
    qi: -1, qShown: false, answers: [], checkpoint: false, bossBops: 0, boss: null,
  };
  if (lvl.kind === 'boss') w.boss = { bops: 0, phase: 'intro', t: 0, attack: null, attackI: 0, drift: 0, driftOn: true, q: null, sunk: [], gone: [], misses: 0, plY: [0, 0, 0], glow: -1, retry: [], scale: 1, done: false };
  if (opts.resume) Object.assign(w, opts.resume(w));
  return w;
}
const emit = (w, type, data = {}) => w.events.push({ type, ...data });

// ---- geometry ----
function moverY(m, t) { return m.y + m.range * tri(t * m.speed / (4 * m.range) + (m.phase || 0), 1); }
export function solidsAt(w) {
  const L = w.lvl, out = [];
  for (const g of L.ground) out.push({ x0: g[0], x1: g[1], top: g[2] ?? 0, bot: -40 });
  for (const s of L.solids || []) out.push({ x0: s[0], x1: s[1], top: s[2], bot: s[3] ?? 0 });
  for (const b of w.bays) if (b.open < 1) out.push({ x0: b.curtain, x1: b.curtain + 0.6, top: 9, bot: -40, curtain: true });
  if (L.walls) for (const x of L.walls) out.push({ x0: x - 0.5, x1: x + 0.5, top: 30, bot: -40 });
  return out;
}
export function onewaysAt(w) {
  const t = w.steps * DT, out = [];
  for (const p of w.lvl.oneway || []) out.push({ x0: p[0], x1: p[1], y: p[2] });
  for (const m of w.lvl.movers || []) { const y = moverY(m, t); out.push({ x0: m.x0, x1: m.x1, y, mover: m, dy: y - moverY(m, t - DT) }); }
  for (const b of w.bays) if (b.q && b.q.typed) out.push({ x0: b.plats[0] - C.PLAT_W / 2, x1: b.plats[b.plats.length - 1] + C.PLAT_W / 2, y: C.PLAT_Y, bay: b, i: 9, num: true, typed: true }); // v0.7c: one wide pad stone
  else if (b.q || b.state === 'wait') b.plats.forEach((cx, i) => { if (!b.sunk.includes(i) && !b.gone.includes(i)) out.push({ x0: cx - C.PLAT_W / 2, x1: cx + C.PLAT_W / 2, y: C.PLAT_Y + b.plY[i], bay: b, i, num: true }); });
  if (w.boss && w.boss.q && w.boss.phase === 'ask') bossPlats(w).forEach((p, i) => { if (!w.boss.sunk.includes(i) && !w.boss.gone.includes(i)) out.push({ ...p, y: C.PLAT_Y + w.boss.plY[i], boss: true, i, num: true }); });
  if (w.lvl.ledges) for (const p of w.lvl.ledges) out.push({ x0: p[0], x1: p[1], y: p[2] });
  return out;
}
export function bossPlats(w) {
  const B = w.boss, off = clamp(B.drift, -1, 1);
  return w.lvl.bossPlats.map((cx) => ({ x0: cx + off - C.PLAT_W / 2, x1: cx + off + C.PLAT_W / 2, cx: cx + off }));
}
// v0.5 B2: is there a solid right above a sliding Fox (so Fox cannot stand up yet)?
function roofOver(w, f) { const hw = C.FOX_W / 2; return solidsAt(w).some((s) => f.x + hw > s.x0 && f.x - hw < s.x1 && s.bot > f.y + 0.01 && s.bot < f.y + C.FOX_H); }
// v0.5 B2: a surface right below a falling Fox (a jump press here is a buffered ground jump, not a double jump)
function nearFloor(w, f) {
  const hw = C.FOX_W / 2, reach = Math.max(0.35, -f.vy * C.JUMP_BUFFER_S);
  if (f.vy > 0) return false;
  return solidsAt(w).some((s) => f.x + hw > s.x0 && f.x - hw < s.x1 && s.top <= f.y + 0.001 && s.top >= f.y - reach) || onewaysAt(w).some((p) => f.x >= p.x0 && f.x <= p.x1 && p.y <= f.y + 0.001 && p.y >= f.y - reach);
}
export const inBay = (w) => w.bays.find((b) => w.fox.x > b.x0 && w.fox.x < b.curtain + 0.6) || null;

// ---- input: one bitmask per step (left 1, right 2, jump 4) ----
export function step(w, bits, ctx) {
  w.events = [];
  const f = w.fox;
  if (w.finished) return w;
  if (!w.started && bits) { w.started = true; if (w.kind !== 'boss') { w.timerOn = true; emit(w, 'timer_start'); } }
  if (w.restoreHold && bits) w.restoreHold = false;
  const jumpEdge = (bits & 4) && !(w.prev & 4), downEdge = (bits & 8) && !(w.prev & 8);
  const pickEdge = [16, 32, 64].findIndex((m) => (bits & m) && !(w.prev & m));
  const code = PAD.code(bits), codeEdge = code && code !== PAD.code(w.prev) ? code : 0;
  w.prev = bits;
  // ---- v0.7c (C2) the number pad on a typed bay: the world and the timer wait while it is open (every mode) ----
  if (w.mode === 'pad' || w.mode === 'padshake') { padStep(w, codeEdge, ctx); return w; }
  // ---- wrong-answer moment: sink, then the Fix-it card (the world and the timer are frozen) ----
  // v0.6: the card closes only after the right button (keys 1-3 or a tap); the buttons are locked for CARD_MIN_S.
  // A wrong tap only wobbles that button. No auto-close, no closing on jump or on a tap anywhere.
  if (w.mode === 'sink' || w.mode === 'card' || w.mode === 'cardok') {
    if (w.mode === 'sink') {
      w.modeT -= DT; const b = w.card.bay; b.plY[w.card.i] -= DT / C.SINK_S * 0.8; f.y = C.PLAT_Y + b.plY[w.card.i];
      if (w.modeT <= 0) { w.mode = 'card'; w.modeT = 0; emit(w, 'card', { card: w.card }); }
    } else if (w.mode === 'card') {
      w.modeT += DT;
      // v0.7a (A2): the buttons are locked for CARD_MIN_S, and for CARD_WRONG_LOCK_S more after a wrong tap
      if (pickEdge >= 0 && pickEdge < w.card.opts.length && w.modeT >= Math.max(C.CARD_MIN_S, w.card.lockUntil || 0) - 1e-9) {
        if (pickEdge === w.card.right) { w.mode = 'cardok'; w.modeT = C.CARD_OK_S; emit(w, 'card_right', { card: w.card }); }
        else if (!w.card.greyed.includes(pickEdge)) { w.card.wrongTaps = (w.card.wrongTaps || 0) + 1; w.card.greyed.push(pickEdge); w.card.lockUntil = w.modeT + C.CARD_WRONG_LOCK_S; emit(w, 'card_wobble', { k: pickEdge }); } // a wrong button wobbles once, then stays grey and does nothing
      }
    } else {
      w.modeT -= DT;
      if (w.modeT <= 0 && w.card.typed) { const b = w.card.bay; w.card = null; w.mode = 'pad'; w.modeT = 0; w.pad = { bay: b, q: b.q, txt: '', again: true }; emit(w, 'card_close'); emit(w, 'pad_open', { again: true, q: b.q }); }
      else if (w.modeT <= 0) { const b = w.card.bay; b.sunk.push(w.card.i); f.on = null; f.ground = false; f.vy = 0; w.mode = 'play'; w.card = null; emit(w, 'card_close'); }
    }
    return w;
  }
  if (w.restoreHold) return w; // after a checkpoint restore: everything waits for the first input
  w.steps++;
  if (w.timerOn) w.timer++;
  const bay = inBay(w);
  if (w.power && !bay) { w.powerT -= DT; if (w.powerT <= 0) { emit(w, 'power_end', { power: w.power }); w.power = null; } }
  if (w.boss) bossStep(w, ctx);
  // ---- pit: sink in the leaves, bounce back to the last safe edge ----
  if (f.sink > 0) {
    f.sink -= DT;
    if (f.sink <= 0) { f.x = f.safe.x; f.y = f.safe.y + 0.01; f.vx = 0; f.vy = 6; f.ground = false; emit(w, 'pit_back'); }
    return endStep(w, ctx);
  }
  if (f.launch) { // scripted arc (boss spring or sneeze)
    const L = f.launch; L.t += DT; const k = Math.min(1, L.t / L.dur);
    f.x = L.x0 + (L.x1 - L.x0) * k; f.y = L.y0 + (L.y1 - L.y0) * k + L.h * 4 * k * (1 - k);
    if (k >= 1) { f.launch = null; f.vx = 0; f.vy = L.after || 0; if (L.done) L.done(w); }
    return endStep(w, ctx);
  }
  // ---- horizontal ----
  const want = ((bits & 2) ? 1 : 0) - ((bits & 1) ? 1 : 0);
  const acc = C.RUN_SPEED / C.RUN_ACCEL_S;
  let target = f.push > 0 || f.wobble > 0 ? f.vx : want * C.RUN_SPEED;
  // ---- v0.5 B2 Slide: Down while running on the ground; Fox stays low and keeps going for SLIDE_S (longer while under something) ----
  if (downEdge && f.ground && !f.slide && Math.abs(f.vx) >= C.SLIDE_MIN_V && f.push <= 0 && f.wobble <= 0 && !f.pend) { f.slide = C.SLIDE_S; f.slideDir = Math.sign(f.vx); emit(w, 'slide'); }
  if (f.slide > 0) {
    target = f.slideDir * C.RUN_SPEED * C.SLIDE_SPEED;
    f.slide -= DT;
    if (f.slide <= 0 || !f.ground) { if (roofOver(w, f)) f.slide = Math.max(f.slide, DT); else f.slide = 0; }
  }
  if (f.push > 0) f.push -= DT;
  if (f.wobble > 0) { f.wobble -= DT; target = 0; }
  if (w.boss && w.boss.attack && w.boss.attack.kind === 'spin' && w.boss.attack.live) target -= C.WIND_V;
  if (f.vx < target) f.vx = Math.min(target, f.vx + acc * DT); else if (f.vx > target) f.vx = Math.max(target, f.vx - acc * DT);
  if (want) f.face = want;
  // ---- jump (coyote time, jump buffer, variable height) ----
  const coyoteS = w.jumpHelp ? C.JUMP_HELP.COYOTE_S : C.COYOTE_S;
  if (f.ground) f.coyote = coyoteS; else f.coyote -= DT;
  if (jumpEdge) f.buf = C.JUMP_BUFFER_S; else f.buf -= DT;
  if (f.ground) { f.dj = false; f.glide = false; }
  if (f.buf > 0 && f.coyote > 0 && f.wobble <= 0 && !(f.slide > 0 && roofOver(w, f))) {
    const boots = w.power === 'boots'; f.slide = 0;
    f.vy = (boots ? C.BOOTS_JUMP_V : C.JUMP_V) * (w.jumpHelp ? Math.sqrt(C.JUMP_HELP.JUMP_MULT) : 1);
    f.ground = false; f.on = null; f.coyote = 0; f.buf = 0; f.held = true; f.jy = f.y; f.cut = false; f.wall = false; emit(w, boots ? 'jump_big' : 'jump');
  }
  // ---- v0.5 B2 double jump: one more jump in the air (not just before a landing, where the jump buffer works) ----
  else if (jumpEdge && !f.ground && f.coyote <= 0 && !f.dj && f.wobble <= 0 && f.push <= 0 && !nearFloor(w, f)) {
    f.vy = C.DJUMP_V; f.dj = true; f.held = true; f.buf = 0; f.glide = false; f.jy = null; emit(w, 'jump2');
  }
  if (!(bits & 4)) { if (f.held && f.vy > C.HOP_CUT_V) { f.vy = C.HOP_CUT_V; f.cut = true; } f.held = false; }
  f.vy = Math.max(-30, f.vy - C.GRAVITY * DT);
  // ---- v0.5 B2 Tail Spin: hold jump while falling to float down slowly ----
  if (!f.ground && f.vy < -C.GLIDE_V && (bits & 4) && f.push <= 0 && f.wobble <= 0) { f.vy = -C.GLIDE_V; if (!f.glide) { f.glide = true; emit(w, 'glide'); } }
  else if (f.glide && (!(bits & 4) || f.ground)) f.glide = false;
  // ride a moving platform
  if (f.ground && f.on && f.on.mover) f.y += f.on.dy;
  // ---- move x, collide with solids ----
  const hw = C.FOX_W / 2, H = foxH(f), solids = solidsAt(w);
  let nx = f.x + f.vx * DT;
  for (const s of solids) {
    if (f.y < s.top - 0.001 && f.y + H > s.bot && nx + hw > s.x0 && nx - hw < s.x1) {
      if (f.vx > 0 || nx < s.x0 + (s.x1 - s.x0) / 2) nx = Math.min(nx, s.x0 - hw); else nx = Math.max(nx, s.x1 + hw);
      if (f.push <= 0) f.vx = 0;
      if (!f.ground && f.jy !== null && s.top > f.jy + C.REACH_WALL_T) f.wall = true; // v0.6b: bumped into a ledge too high for this jump
    }
  }
  f.x = nx;
  // ---- move y, land on solids and one-way platforms ----
  const py = f.y; let ny = f.y + f.vy * DT; let landed = null;
  for (const s of solids) {
    if (f.x + hw > s.x0 && f.x - hw < s.x1) {
      if (f.vy <= 0 && py >= s.top - 0.001 && ny < s.top) { ny = s.top; landed = s; }
      else if (f.vy > 0 && py + H <= s.bot + 0.001 && ny + H > s.bot) { ny = s.bot - H; f.vy = 0; }
    }
  }
  if (!landed && f.vy <= 0) {
    for (const p of onewaysAt(w)) {
      // a platform counts only when the middle of the feet is inside its edges (spec 4.4)
      const pad = p.num ? C.PLAT_EDGE_PAD : 0;
      if (f.x >= p.x0 - pad && f.x <= p.x1 + pad && py >= p.y - 0.001 - Math.max(0, p.dy || 0) && ny < p.y) { if (!landed || p.y > landed.top) { ny = p.y; landed = { ...p, top: p.y }; } }
    }
  }
  const wasGround = f.ground;
  f.y = ny;
  if (landed) {
    f.vy = 0; f.ground = true; f.on = landed;
    if (!wasGround) { f.land = 0.12; emit(w, 'land');
      // v0.6b (D): a 'missed reach' = a short hop (jump let go early) that hit a higher ledge and came back down to the same height
      if (f.jy !== null && f.cut && f.wall && f.y <= f.jy + 0.05) { w.reachMiss++; emit(w, 'reach_miss', { n: w.reachMiss }); }
      f.jy = null; }
    if (landed.mush) { f.vy = C.BOUNCE_V; f.ground = false; f.on = null; emit(w, 'mushroom'); }
    else if (!landed.mover && !landed.num && !landed.curtain && !wasGround) f.safe = { x: clamp(f.x, landed.x0 + 0.7, landed.x1 - 0.7), y: landed.top };
    else if (!landed.mover && !landed.num && wasGround && f.x > landed.x0 + 0.7 && f.x < landed.x1 - 0.7) f.safe = { x: f.x, y: landed.top };
    // v0.5a: a number counts only after Fox stays on it LAND_CONFIRM_S (a landing while pushed or bounced never starts it)
    if (landed.num && !wasGround && f.push <= 0 && f.bop <= 0) f.pend = { i: landed.i, boss: !!landed.boss, bay: landed.bay || null, t: 0 };
  } else { f.ground = false; f.on = null; }
  if (f.pend) {
    const o = f.on, P = f.pend;
    if (f.ground && o && o.num && o.i === P.i && !!o.boss === P.boss && (o.bay || null) === P.bay) { P.t += DT; if (P.t >= C.LAND_CONFIRM_S - 1e-9) { f.pend = null; platformLanding(w, o, ctx); } }
    else f.pend = null;
  }
  // mushrooms are short solids that bounce
  for (const m of w.lvl.mushrooms || []) if (f.vy <= 0 && Math.abs(f.x - m[0]) < 0.7 && py >= 0.6 - 0.001 && f.y <= 0.6 && f.y > 0.1) { f.y = 0.6; f.vy = C.BOUNCE_V; f.ground = false; emit(w, 'mushroom'); }
  if (f.y < -1.4 && f.sink <= 0) { f.sink = C.PIT_SINK_S; f.vy = 0; f.vx = 0; f.jy = null; w.pits++; emit(w, 'pit');
    // v0.6b (D): after 3 pit falls in one level Jump Help turns on quietly (no message)
    if (w.autoHelp && !w.jumpHelp && w.pits >= C.HELP_AFTER_PITS) { w.jumpHelp = true; emit(w, 'help_on'); } }
  if (f.inv > 0) f.inv -= DT;
  if (f.land > 0) f.land -= DT;
  if (f.bop > 0) f.bop -= DT;
  f.still = f.ground && Math.abs(f.vx) < 0.1 ? f.still + DT : 0;
  return endStep(w, ctx);
}

// v0.7d (D1) trick props: no physics at all (Fox runs through them); the steps light up one by one as Fox passes a prop
// (from 3 T before it to 2 T after it); in the boss arena they light up over 2 s while a question is asked.
// v0.7e: a board fills over TRICK_FILL_S seconds (not with Fox's position) from when Fox is TRICK_FROM T before it and the bay's sum is known,
// so a fast child still sees it fill, and it is full before the bay (14 T or more after it). The boss board fills in TRICK_BOSS_S of the ask.
export const TRICK_FROM = 8, TRICK_FILL_S = 1.6, TRICK_BOSS_S = 1;
function trickAt(w) {
  const f = w.fox;
  for (let i = 0; i < w.tricks.length; i++) {
    const p = w.tricks[i];
    if (p.boss) { const B = w.boss; p.r = B && B.phase === 'ask' && B.q ? Math.min(1, p.r + DT / TRICK_BOSS_S) : 0; p.q = B && B.q; continue; }
    const b = w.bays[p.bay]; p.q = b && b.state !== 'wait' ? b.q : null;
    if (!p.q || f.x < p.x - TRICK_FROM) continue;
    p.r = Math.min(1, p.r + DT / TRICK_FILL_S);
    if (!p.seen) { p.seen = true; emit(w, 'trick', { i, bay: p.bay }); }
  }
}
function endStep(w, ctx) {
  const f = w.fox, t = w.steps * DT;
  // ---- signs: the sum shows from the sign until the bay is answered ----
  for (let i = 0; i < w.bays.length; i++) {
    const b = w.bays[i];
    if (b.state === 'wait' && f.x >= b.sign) { w.qi = i; arm(w, b, i, ctx.next ? ctx.next(i, w) : ctx.ask(i, w)); }
    // v0.6: after a right answer the same bay can ask one more (an 'Again!' question for an earlier miss) after a short break
    if (b.state === 'next') { b.nextT -= DT; if (b.nextT <= 0) { const q = b.nextQ; b.nextQ = null; arm(w, b, i, q); } }
  }
  trickAt(w);
  // ---- curtains ----
  for (const b of w.bays) if (b.state === 'done' && b.open < 1) b.open = Math.min(1, b.open + DT / C.CURTAIN_OPEN_S);
  // ---- checkpoint and finish ----
  if (w.lvl.checkpoint && !w.checkpoint && f.x >= w.lvl.checkpoint) { w.checkpoint = true; emit(w, 'checkpoint'); }
  if (w.lvl.finish && f.x >= w.lvl.finish && !w.finished) { w.finished = true; w.timerOn = false; emit(w, 'finish', { steps: w.timer }); }
  // ---- pickups ----
  for (const p of w.pickups) {
    if (p.got) continue;
    if (p.kind === 'bubble') { p.y = Math.min(p.y + DT * 1.2, p.top); }
    if (w.power === 'magnet') { /* not in the demo */ }
    if (Math.abs(p.x - f.x) < 0.75 && Math.abs(p.y - (f.y + 0.6)) < 0.95) {
      p.got = true;
      if (p.kind === 'acorn') { w.acorns++; w.acornsGot++; emit(w, 'acorn', { x: p.x, y: p.y }); }
      else if (p.kind === 'flower') { w.acorns += C.FLOWER_ACORNS; w.acornsGot += C.FLOWER_ACORNS; emit(w, 'flower', { x: p.x, y: p.y }); }
      else if (p.kind === 'part') { w.partsGot.push(p.i); emit(w, 'part', { i: p.i, x: p.x, y: p.y, n: w.partsGot.length, had: p.had }); }
      else if (p.kind === 'bubble') { w.power = p.power; w.powerT = C.POWER_S; w.powersGot++; emit(w, 'power', { power: p.power }); }
    }
  }
  // ---- monsters: fixed patterns, no random numbers ----
  for (const m of w.mons) {
    if (m.state === 'bopped') { m.t += DT; m.x += 6 * DT * m.dir; m.y += (3 - m.t * 12) * DT; if (m.t > 1.5) m.state = 'gone'; continue; }
    if (m.state !== 'live') continue;
    if (m.type === 'pine') { const span = m.x1 - m.x0; const ph = (t * C.PINE_SPEED * w.slow) / span; const k = tri(ph / 2, 1); m.x = m.x0 + span * (k + 1) / 2; m.dir = Math.sign(tri((ph + 0.01) / 2, 1) - k) || 1; }
    if (m.fly) m.y = C.FLY_Y + Math.sin(t * 2.5 + m.id) * C.FLY_BOB; // v0.5b2 flyers hover: slide under or bop from above
    else if (m.type === 'frog') { const ph = (t % (C.FROG_EVERY_S / w.slow)); const hopT = 0.8; m.y = ph < hopT ? C.FROG_HOP_T * 4 * (ph / hopT) * (1 - ph / hopT) : 0; }
    const dx = Math.abs(m.x - f.x), dy = (f.y) - (m.y + 0.9);
    if (dx < 0.95 && f.y < m.y + (m.h || 1.0) && f.y + foxH(f) > m.y) {
      if (f.vy < 0 && dy > -0.55) { // landed on its head: bop
        m.state = 'bopped'; m.t = 0; m.dir = f.x < m.x ? 1 : -1; f.vy = C.BOP_V; f.ground = false; f.bop = 0.3;
        w.pickups.push({ kind: 'flower', x: m.x, y: m.y + 0.5, got: false });
        emit(w, 'bop', { m: m.type, bad: m.bad, x: m.x, y: m.y });
      } else if (f.inv <= 0) bump(w, m.x);
    }
  }
  return w;
}
function bump(w, fromX) {
  const f = w.fox;
  if (w.power === 'bubble') { w.power = null; f.inv = 0.6; emit(w, 'bubble_pop'); return; }
  const dir = f.x < fromX ? -1 : 1;
  f.vx = dir * C.PUSH_T / 0.3; f.push = 0.3; f.vy = 5; f.ground = false; f.inv = C.BLINK_S;
  const n = Math.min(C.DROP_ACORNS, w.acorns); w.acorns -= n;
  for (let i = 0; i < n; i++) w.pickups.push({ kind: 'acorn', x: f.x + dir * (1.2 + i * 0.8), y: Math.max(0.5, f.y + 0.5), got: false, dropped: true });
  emit(w, 'bump', { dropped: n });
}

// ---- answer bays ----
// v0.6: show a question on a bay (also again on the same bay). The assist keeps all 3 platforms; only Calm mode drops one (q.drop).
function arm(w, b, i, q) {
  b.q = q; b.state = 'ask'; b.sunk = []; b.misses = 0; b.plY = [0, 0, 0]; b.glow = -1; b.gone = q && q.drop >= 0 ? [q.drop] : [];
  if (q && q.assist) { q.assistTwo = b.gone.length > 0; emit(w, 'assist', { i, two: q.assistTwo }); }
  emit(w, 'sign', { i, q });
}
function platformLanding(w, p, ctx) {
  const holder = p.boss ? w.boss : p.bay;
  if (!holder || !holder.q || (holder.state && holder.state !== 'ask') || (p.boss && w.boss.phase !== 'ask')) return;
  if (p.typed && holder.q.typed) { // v0.7c: Fox stands on the pad stone (over the middle stone) and the pad opens
    w.mode = 'pad'; w.modeT = 0; w.fox.vx = 0; w.fox.x = holder.plats[1]; w.pad = { bay: holder, q: holder.q, txt: '', again: false };
    emit(w, 'pad_open', { again: false, q: holder.q }); return;
  }
  const q = holder.q, right = p.i === q.correctIndex, first = holder.misses === 0;
  emit(w, 'land_num', { i: p.i, right });
  if (right) {
    const res = ctx.answer(q, p.i, { first, w, misses: holder.misses });
    w.answers.push({ q: q.factId, first, misses: holder.misses, ...(q.again ? { again: true } : {}) }); w.rightCount++;
    holder.glow = p.i;
    if (first && !q.again) w.sparks = (w.sparks || 0) + 1; // v0.6 sparks: right on the first landing of a planned question
    if (p.boss) { bossRight(w, p, ctx); emit(w, 'right', { q, first, res, spark: first && !q.again }); return; }
    const bi = w.bays.indexOf(holder), more = ctx.next ? ctx.next(bi, w) : null;
    if (more) { holder.state = 'next'; holder.nextQ = more; holder.nextT = C.AGAIN_GAP_S; } else holder.state = 'done';
    w.qShownDone = true; w.fox.vy = 7; w.fox.ground = false; w.fox.on = null; // a quick happy hop
    emit(w, 'right', { q, first, res, i: holder.i, spark: first && !q.again, more: !!more });
    if (first && ctx.powerFor) { const pw = ctx.powerFor(holder.i, w); if (pw) { w.pickups.push({ kind: 'bubble', power: pw, x: p.x0 + C.PLAT_W / 2, y: C.PLAT_Y + 0.6, top: C.PLAT_Y + 2.6, got: false }); emit(w, 'bubble', { power: pw }); } }
  } else {
    const res = ctx.answer(q, p.i, { first, w, misses: holder.misses });
    holder.misses++;
    if (w.hard && !p.boss) { w.penalty += C.HARD_PENALTY_S * 60; emit(w, 'penalty', { s: C.HARD_PENALTY_S }); }
    w.mode = 'sink'; w.modeT = C.SINK_S;
    if (first) w.missCount = (w.missCount || 0) + 1;
    holder.tried = [...(holder.tried || []), q.choices[p.i]];
    w.card = { bay: holder, i: p.i, q, repeat: !!(res && res.repeat), chosen: q.choices[p.i], misses: holder.misses, greyed: [], lockUntil: 0, ...cardOpts(q, holder.misses, holder.tried) };
    holder.glow = -1; w.fox.vx = 0; // v0.6: no glow on the right platform (the card asks for the answer instead)
    if (p.boss) w.boss.driftOn = false;
    emit(w, 'wrong', { q, chosen: q.choices[p.i], first, res });
  }
}

// v0.7c (C2): one step of the number pad. Keys: digits (max TYPED_DIGITS), delete, OK. A wrong first answer: the typed number shakes
// (PAD_SHAKE_S), then the Fix-it card (2 buttons, never the typed number), then the pad again (empty) until the right number is typed.
function padStep(w, code, ctx) {
  const P = w.pad;
  if (w.mode === 'padshake') { w.modeT -= DT; if (w.modeT <= 0) { if (P.toCard) { w.pad = null; w.mode = 'card'; w.modeT = 0; emit(w, 'card', { card: w.card }); } else { P.txt = ''; w.mode = 'pad'; w.modeT = 0; } } return; }
  w.modeT += DT;
  if (!code) return;
  if (code >= 1 && code <= 10) { if (P.txt.length < C.TYPED_DIGITS) { P.txt = (P.txt === '0' ? '' : P.txt) + String(code - 1); emit(w, 'pad_key', { txt: P.txt }); } return; }
  if (code === PAD.del) { P.txt = P.txt.slice(0, -1); emit(w, 'pad_key', { txt: P.txt }); return; }
  if (code !== PAD.ok || !P.txt) return;
  const holder = P.bay, q = P.q, v = +P.txt, right = v === q.c;
  if (!P.again) {
    const first = holder.misses === 0, res = ctx.answer(q, -1, { first, w, misses: holder.misses, typed: v });
    if (right) return typedRight(w, holder, q, first, res, ctx);
    holder.misses++;
    if (w.hard) { w.penalty += C.HARD_PENALTY_S * 60; emit(w, 'penalty', { s: C.HARD_PENALTY_S }); }
    if (first) w.missCount = (w.missCount || 0) + 1;
    holder.tried = [...(holder.tried || []), v];
    w.card = { bay: holder, i: -1, typed: true, q, repeat: !!(res && res.repeat), chosen: v, misses: holder.misses, greyed: [], lockUntil: 0, ...cardOpts(q, holder.misses, holder.tried) };
    P.toCard = true; w.mode = 'padshake'; w.modeT = C.PAD_SHAKE_S;
    emit(w, 'pad_wrong', { txt: P.txt }); emit(w, 'wrong', { q, chosen: v, first, res, typed: true });
    return;
  }
  if (right) { const res = ctx.answer(q, -1, { first: false, w, misses: holder.misses, typed: v }); return typedRight(w, holder, q, false, res, ctx); }
  P.toCard = false; w.mode = 'padshake'; w.modeT = C.PAD_SHAKE_S; emit(w, 'pad_wrong', { txt: P.txt, again: true });
  // v0.7e: after the 2nd wrong re-type the pad shows the trick line and the dots, and the answer in faint digits to type over (no dead end)
  P.wrongs = (P.wrongs || 0) + 1; if (P.wrongs >= C.PAD_HELP_AFTER && !P.help) { P.help = true; emit(w, 'pad_help', { q }); }
}
function typedRight(w, holder, q, first, res, ctx) {
  w.answers.push({ q: q.factId, first, misses: holder.misses, typed: true, ...(q.again ? { again: true } : {}) }); w.rightCount++;
  if (first && !q.again) w.sparks = (w.sparks || 0) + 1;
  holder.bridge = true; w.pad = null; w.mode = 'play'; w.modeT = 0;
  const bi = w.bays.indexOf(holder), more = ctx.next ? ctx.next(bi, w) : null;
  if (more) { holder.state = 'next'; holder.nextQ = more; holder.nextT = C.AGAIN_GAP_S; } else holder.state = 'done';
  w.qShownDone = true;
  emit(w, 'pad_right', { q }); emit(w, 'right', { q, first, res, i: holder.i, spark: first && !q.again, more: !!more, typed: true });
  if (first && ctx.powerFor) { const pw = ctx.powerFor(holder.i, w); if (pw) { w.pickups.push({ kind: 'bubble', power: pw, x: holder.plats[1], y: C.PLAT_Y + 0.6, top: C.PLAT_Y + 2.6, got: false }); emit(w, 'bubble', { power: pw }); } }
}

// ---- boss (spec 7): always winnable, no timer, attacks only push or lift ----
function bossStep(w, ctx) {
  const B = w.boss, f = w.fox; B.t += DT;
  if (B.driftOn && B.phase === 'ask') B.drift = C.BOSS_DRIFT_T * 0.5 * tri(B.t * C.BOSS_DRIFT_V / (4 * C.BOSS_DRIFT_T * 0.5), 1);
  if (B.phase === 'intro' && B.t > 1.5) nextBossQ(w, ctx);
  if (B.phase === 'attack') {
    const A = B.attack; A.t += DT;
    if (!A.live && A.t >= C.ATTACK_WARN_S) {
      A.live = true; emit(w, 'attack', { kind: A.kind, look: A.look });
      // v0.6 (B9): a stomp or a sneeze that hits while Fox is in the air is dodged (the boss-friend sticker, once per boss)
      if ((A.kind === 'stomp' || A.kind === 'sneeze') && !f.ground && !f.launch) { A.dodged = true; emit(w, 'dodge', { kind: A.kind }); }
      if (A.kind === 'stomp' && f.ground) { f.vy = 6; f.ground = false; f.wobble = 0.4; }
      if (A.kind === 'sneeze' && !A.dodged) { f.launch = { t: 0, dur: 1, x0: f.x, y0: f.y, x1: (w.lvl.ledges[0][0] + w.lvl.ledges[0][1]) / 2, y1: w.lvl.ledges[0][2], h: 2 }; }
    }
    if (A.t >= C.ATTACK_WARN_S + (A.kind === 'stomp' ? 0.6 : A.kind === 'sneeze' ? 1.2 : C.ATTACK_S)) { B.attack = null; nextBossQ(w, ctx); }
  }
  if (B.phase === 'win') { B.winT = (B.winT || 0) + DT; if (B.winT > 3 && !B.done) { B.done = true; w.finished = true; emit(w, 'boss_done'); } }
}
function nextBossQ(w, ctx) {
  const B = w.boss;
  B.n = (B.n || 0) + 1; B.phase = 'ask'; B.q = ctx.next ? ctx.next(B.n - 1, w) : ctx.ask(B.bops, w); B.sunk = []; B.gone = B.q && B.q.drop >= 0 ? [B.q.drop] : []; if (B.q && B.q.assist) { B.q.assistTwo = B.gone.length > 0; emit(w, 'assist', { boss: true, two: B.q.assistTwo }); } B.misses = 0; B.plY = [0, 0, 0]; B.glow = -1; B.driftOn = true;
  emit(w, 'sign', { i: B.bops, q: B.q, boss: true });
}
function bossRight(w, p, ctx) {
  const B = w.boss, f = w.fox;
  B.phase = 'launch'; B.q = null;
  f.launch = { t: 0, dur: 1, x0: f.x, y0: f.y, x1: w.lvl.bossX, y1: w.lvl.bossHead * B.scale, h: 2.5, after: 9, done: (ww) => {
    const BB = ww.boss; BB.bops++; BB.scale *= 1 - C.BOSS_SHRINK; emit(ww, 'boss_bop', { bops: BB.bops });
    ww.fox.launch = { t: 0, dur: 0.7, x0: ww.fox.x, y0: ww.fox.y, x1: 7, y1: 0, h: 1.5 };
    // v0.6: missed facts come back as extra boss questions, so the boss is beaten when nothing is left to ask
    const more = ctx && ctx.left ? ctx.left(BB.n) > 0 : BB.bops < C.BOSS_BOPS;
    if (!more) { BB.phase = 'win'; BB.winT = 0; emit(ww, 'boss_win'); }
    else { const AT = ww.lvl.attacks || C.ATTACKS.map((k) => [k, k]); if (BB.bops <= AT.length) { const [kind, look] = AT[BB.bops - 1]; BB.phase = 'attack'; BB.attack = { kind, look, t: 0, live: false }; emit(ww, 'attack_warn', { kind, look }); } else nextBossQ(ww, ctx); }
  } };
}
// The steady state used by digest tests.
export function digest(w) { const f = w.fox; return [w.steps, w.timer, f.x.toFixed(3), f.y.toFixed(3), w.acorns, w.answers.map((a) => a.q + (a.first ? '+' : '-')).join(','), w.powersGot, w.mons.filter((m) => m.state !== 'live').length].join('|'); }
