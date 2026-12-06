// The pure, fixed-step platformer simulation (spec 4, 5.6, 6.1, 7, 8). No drawing, no DOM, no clock, no Math.random:
// the same level + the same question context + the same input log always gives the same run, step for step (AC-21, AC-30).
// Units: 1 T (tile). y points up; the ground top is y = 0.
import { CONFIG as C } from './config.js';
import { moonAcorns } from './trails.js';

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

// v0.8 W4b: Cloud Land clouds are there when world moves are allowed (opts.clouds; the game passes it also with Plain moves); tests pass opts.moves
export const cloudsOn = (lvl, opts = {}) => !!((opts.clouds ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.clouds && C.PHYS[lvl.world]);
// v0.8 W5: Autumn Alps leaf piles, the same way (opts.leaves; the game passes it also with Plain moves)
export const leavesOn = (lvl, opts = {}) => !!((opts.leaves ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.leaves && C.PHYS[lvl.world]);
// v0.8 W6: Tropical Island rafts, the same way (opts.rafts; the game passes it also with Plain moves). raftLive: they bob and dip (world moves on, not off after 3 pits)
export const raftsOn = (lvl, opts = {}) => !!((opts.rafts ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.rafts && C.PHYS[lvl.world]);
export const raftLive = (w) => !!(w.rafts && w.moves && !w.movesOff);
// v0.8 W7: Saturn ring launchers, the same way (opts.rings; the game passes it also with Plain moves). ringLive: they fire (world moves on, not off after 3 pits)
export const ringsOn = (lvl, opts = {}) => !!((opts.rings ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.rings && C.PHYS[lvl.world]);
export const ringLive = (w) => !!(w.rings && w.moves && !w.movesOff);
// v0.8 W8: Red Canyon mine carts, the same way (opts.carts; with Plain moves the cart stands parked, Fox runs past it). cartLive: Fox can ride (world moves on, not off after 3 pits)
export const cartsOn = (lvl, opts = {}) => !!((opts.carts ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.carts && C.PHYS[lvl.world]);
export const cartLive = (w) => !!(w.carts && w.moves && !w.movesOff);
// v0.8 W9: Jupiter storm lift tubes, the same way (opts.lifts; with Plain moves the tube is still and Fox runs under the high path). liftLive: the tube lifts
export const liftsOn = (lvl, opts = {}) => !!((opts.lifts ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.lifts && C.PHYS[lvl.world]);
export const liftLive = (w) => !!(w.lifts && w.moves && !w.movesOff);
// v0.8 W10: Tropical Island coconut cannons, the same way (opts.cannons; with Plain moves the cannon stands as a prop, Fox runs past). cannonLive: it fires
export const cannonsOn = (lvl, opts = {}) => !!((opts.cannons ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.cannons && C.PHYS[lvl.world]);
export const cannonLive = (w) => !!(w.cannons && w.moves && !w.movesOff);
// v0.8 W11: Snow Land ski slopes, the same way (opts.skis; with Plain moves the skis stay in the rack, Fox walks the same floor). skiLive: Fox can ski
export const skisOn = (lvl, opts = {}) => !!((opts.skis ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.skis && C.PHYS[lvl.world]);
export const skiLive = (w) => !!(w.skis && w.moves && !w.movesOff);
// v0.8 W12: Autumn Alps cable cars, the same way (opts.cars; with Plain moves the cabin waits at the station as a prop, Fox walks under the cable). carLive: it runs
// v0.8 W13: Moon craters (opts.craters; the game passes it also with Plain moves: a low step, no bounce)
export const cratersOn = (lvl, opts = {}) => !!((opts.craters ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.craters && C.PHYS[lvl.world]);
export const carsOn = (lvl, opts = {}) => !!((opts.cars ?? opts.moves) && C.WORLD_MOVES && lvl.kind !== 'boss' && lvl.cars && C.PHYS[lvl.world]);
export const carLive = (w) => !!(w.cars && w.moves && !w.movesOff);
// the cable path from the low station (x, on the floor) over the tall middle pylon to the far station (land): also for the acorn and the drawn cable
export const carArc = (c, k) => [c.x + (c.land - c.x) * k, C.CAR.H * Math.sin(Math.PI * k)];
// the end-jump arc from the lip (x1, on the floor) to the landing (also for the acorns on it and the drawn path)
export const skiArc = (s, k) => [s.x1 + (s.land - s.x1) * k, C.SKI.H * 4 * k * (1 - k)];
// the fixed cannon arc (also for the acorns on it and the drawn path)
export const cannonArc = (g, k) => { const x0 = g.x + C.CANNON.MX, y0 = C.CANNON.Y0; return [x0 + (g.land - x0) * k, y0 + (0 - y0) * k + C.CANNON.H * 4 * k * (1 - k)]; };
const BK = (b) => (b && b.k === 'leaf' ? C.LEAF : b && b.k === 'crater' ? C.CRATER : C.CLOUD); // the bouncer's numbers (cloud or leaf pile)
export const bounceOn = (w, x = w.fox.x) => !!((w.clouds || w.leaves || w.craters) && w.moves && !w.movesOff && physK(w, x) > 0.5);
// v0.8 W7 set-piece insert (proposal 'Set-piece insert'): lvl.rings.insert = [[X, D], ...] (level coordinates). Only with CONFIG.WORLD_MOVES (the release keeps the
// level as it is): D T of flat ground go in at X (right after a curtain or the start, before the next sign, so no sum is on screen), everything from X on moves D T
// right. lvl.rings.sets / acorns are in the new coordinates. Idempotent (a ringed level is returned as it is).
const RINGED = new WeakMap();
export function ringLevel(lvl) {
  const sp = lvl && (lvl.rings || lvl.carts || lvl.lifts || lvl.cannons || lvl.skis || lvl.cars); // v0.8 W8: the Red Canyon carts use the same insert (lvl.carts.insert)
  if (!lvl || lvl.ringed || !C.WORLD_MOVES || lvl.kind === 'boss' || !sp || !(sp.insert || []).length || !C.PHYS[lvl.world]) return lvl;
  if (RINGED.has(lvl)) return RINGED.get(lvl);
  const ins = sp.insert, sh = (x) => (typeof x === 'number' ? x + ins.reduce((a, [X, D]) => a + (x >= X ? D : 0), 0) : x);
  const pt = (a) => [sh(a[0]), ...a.slice(1)], seg = (a) => [sh(a[0]), sh(a[1]), ...a.slice(2)];
  const out = { ...lvl, ringed: true, ground: lvl.ground.map(seg), solids: (lvl.solids || []).map(seg), oneway: (lvl.oneway || []).map(seg), movers: (lvl.movers || []).map((m) => ({ ...m, x0: sh(m.x0), x1: sh(m.x1) })),
    mushrooms: (lvl.mushrooms || []).map(pt), acorns: (lvl.acorns || []).map(pt), parts: (lvl.parts || []).map(pt), monsters: (lvl.monsters || []).map((m) => ({ ...m, x: sh(m.x), ...(m.x0 !== undefined ? { x0: sh(m.x0), x1: sh(m.x1) } : {}) })),
    bays: (lvl.bays || []).map((b) => ({ ...b, x0: sh(b.x0), sign: sh(b.sign), curtain: sh(b.curtain), plats: b.plats.map(sh) })), trick: (lvl.trick || []).map((q) => ({ ...q, ...(q.x !== undefined ? { x: sh(q.x) } : {}) })),
    zones: lvl.zones ? lvl.zones.flatMap((z) => { const cut = ins.filter(([X]) => X > z.x0 && X < z.x1); if (!cut.length) return [{ ...z, x0: sh(z.x0), x1: sh(z.x1) }]; const pts = [z.x0, ...cut.map(([X]) => X), z.x1]; return pts.slice(1).map((b, i) => ({ ...z, x0: sh(pts[i]), x1: i < cut.length ? sh(b) - cut[i][1] : sh(b) })); }) : lvl.zones, /* v0.8 W11: a zone the insert lands in is cut there (the insert is plain floor) */ leaves: lvl.leaves ? { ...lvl.leaves, piles: (lvl.leaves.piles || []).map(sh), acorns: (lvl.leaves.acorns || []).map(pt) } : lvl.leaves, /* v0.8 W12: the Alps leaf piles move with the insert too */ rafts: lvl.rafts ? { ...lvl.rafts, rafts: (lvl.rafts.rafts || []).map(seg), acorns: (lvl.rafts.acorns || []).map(pt) } : lvl.rafts, /* v0.8 W10: the Island rafts move with the insert too */ checkpoint: sh(lvl.checkpoint), finish: sh(lvl.finish), length: sh(lvl.length), expertS: undefined };
  RINGED.set(lvl, out); return out;
}
export function newWorld(lvl, opts = {}) {
  lvl = ringLevel(lvl);
  const cl = cloudsOn(lvl, opts), lv = leavesOn(lvl, opts), rf = raftsOn(lvl, opts), rg = ringsOn(lvl, opts), ca = cartsOn(lvl, opts), lf = liftsOn(lvl, opts), cn = cannonsOn(lvl, opts), sk = skisOn(lvl, opts), cr = carsOn(lvl, opts), cz = cratersOn(lvl, opts);
  const w = {
    lvl, kind: lvl.kind, steps: 0, timer: 0, timerOn: false, started: false, finished: false, frozen: 0,
    mode: 'play', modeT: 0, card: null, events: [], acorns: 0, acornsGot: 0,
    moves: !!(opts.moves && C.WORLD_MOVES && lvl.kind !== 'boss' && C.PHYS[lvl.world]), movesOff: false, ph: { g: 1, gf: 1, v: 1, a: 1, k: 0 }, // v0.8 W1 world moves (opts.moves: the game passes Plain moves / Ready / flag)
    jumpHelp: !!opts.jumpHelp, autoHelp: opts.autoHelp !== false, pits: 0, reachMiss: 0, slow: opts.calm ? C.CALM_SLOW : 1, hard: !!opts.hard, penalty: 0, rightCount: 0,
    fox: { x: lvl.start, y: 0, vx: 0, vy: 0, ground: true, on: null, coyote: 0, buf: 0, held: false, face: 1, inv: 0, push: 0, sink: 0, wobble: 0,
      safe: { x: lvl.start, y: 0 }, still: 0, bop: 0, land: 0, launch: null, dj: false, glide: false, slide: 0, jy: null, cut: false, wall: false },
    prev: 0, power: null, powerT: 0, powersGot: 0,
    clouds: cl, leaves: lv, craters: cz, rings: rg ? (lvl.rings.sets || []).map((pads, i) => ({ i, pads })) : null, carts: ca ? (lvl.carts.rides || []).map(({ x0, x1, rocks }, i) => ({ i, x0, x1, rocks: rocks || [], x: x0, v: 0, v0: 0, t: 0, ck: 0, wob: 0, passed: 0, state: 'park' })) : null, /* v0.8 W8 */ lifts: lf ? (lvl.lifts.tubes || []).map(({ x, p0, p1 }, i) => ({ i, x, p0, p1, n: 0 })) : null, /* v0.8 W9 */ cannons: cn ? (lvl.cannons.guns || []).map(({ x, land }, i) => ({ i, x, land, t: 0, n: 0 })) : null, /* v0.8 W10 */ skis: sk ? (lvl.skis.runs || []).map(({ x0, x1, land, bumps }, i) => ({ i, x0, x1, land, bumps: bumps || [], v: 0, v0: 0, t: 0, sw: 0, passed: 0, state: 'park' })) : null, /* v0.8 W11 */ cars: cr ? (lvl.cars.cars || []).map(({ x, land }, i) => ({ i, x, land, t: 0, cx: x, cy: 0, state: 'wait' })) : null, /* v0.8 W12 */ rafts: rf ? (lvl.rafts.rafts || []).map(([x0, x1], i) => ({ i, x0, x1, d: 0, v: 0, y: C.RAFT.Y, dy: 0 })) : null, pickups: [...(lvl.acorns || []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false })), ...(cl ? lvl.clouds.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true })), /* v0.8 W4b: extra high acorns over the bounce clouds */ ...(lv ? lvl.leaves.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, leaf: true })), /* v0.8 W5: extra high acorns over the leaf piles (after the level's own, so acorn indexes stay) */ ...(rf ? lvl.rafts.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, raft: true })), /* v0.8 W6: extra acorns just over the rafts */ ...(rg && opts.moves ? lvl.rings.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, ring: true })), /* v0.8 W7: acorns on the ring flights (with world moves only: up there only a flight reaches them) */ ...(ca && opts.moves ? lvl.carts.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, cart: true })), /* v0.8 W8: an acorn over each rock (a jump from the riding cart) */ ...(lf && opts.moves ? lvl.lifts.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, lift: true })), /* v0.8 W9: acorns on the high path (only a lift gets Fox up there) */ ...(cn && opts.moves ? lvl.cannons.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, cannon: true })), /* v0.8 W10: acorns on the cannon arc */ ...(sk && opts.moves ? lvl.skis.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, ski: true })), /* v0.8 W11: acorns over the bumps and on the end jump */ ...(cr && opts.moves ? lvl.cars.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, car: true })), /* v0.8 W12: the acorn at the top of the cable */ ...(cz && opts.moves ? lvl.craters.acorns || [] : []).map(([x, y]) => ({ kind: 'acorn', x, y, px: x, py: y, got: false, cloud: true, crater: true })), /* v0.8 W13: acorns on the high crater ledges (with world moves only) */ ...(lvl.parts || []).map(([x, y], i) => ({ kind: 'part', i, x, y, got: false, had: (opts.hadParts || []).includes(i) }))],
    partsGot: [], // v0.5b2 shuttle parts found in this run
    mons: (lvl.monsters || []).map((m, i) => ({ ...m, id: i, x: m.x, y: m.y || 0, state: 'live', t: 0, dir: 1 })),
    bays: (lvl.bays || []).map((b) => ({ ...b, sign: b.sign + (opts.moves && C.WORLD_MOVES && b.signLate && C.PHYS[lvl.world] ? b.signLate : 0), q: null, /* v0.8 W1: with world moves the first x5-L1 sign stands signLate T later ('try it') */ state: 'wait', sunk: [], gone: [], misses: 0, plY: [0, 0, 0], open: 0, glow: -1, landed: -1 })),
    tricks: (lvl.trick || []).map((p) => ({ ...p, r: 0, seen: false })), // v0.7d: trick props (drawn only; r = how far the steps are shown, 0-1)
    qi: -1, qShown: false, answers: [], checkpoint: false, bossBops: 0, boss: null,
  };
  if (lvl.kind === 'boss') w.boss = { bops: 0, phase: 'intro', t: 0, attack: null, attackI: 0, drift: 0, driftOn: true, q: null, sunk: [], gone: [], misses: 0, plY: [0, 0, 0], glow: -1, retry: [], scale: 1, done: false };
  if (opts.resume) Object.assign(w, opts.resume(w));
  trailsFit(w); // v0.8 W1b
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
  if (w.lifts) for (const l of w.lifts) out.push({ x0: l.p0, x1: l.p1, y: C.LIFT.Y, lift: l }); // v0.8 W9: the high path after a lift tube
  for (const m of w.lvl.movers || []) { const y = moverY(m, t); out.push({ x0: m.x0, x1: m.x1, y, mover: m, dy: y - moverY(m, t - DT) }); }
  for (const b of w.bays) if (b.q && b.q.typed) out.push({ x0: b.plats[0] - C.PLAT_W / 2, x1: b.plats[b.plats.length - 1] + C.PLAT_W / 2, y: C.PLAT_Y, bay: b, i: 9, num: true, typed: true }); // v0.7c: one wide pad stone
  else if (b.q || b.state === 'wait') b.plats.forEach((cx, i) => { if (!b.sunk.includes(i) && !b.gone.includes(i)) out.push({ x0: cx - C.PLAT_W / 2, x1: cx + C.PLAT_W / 2, y: C.PLAT_Y + b.plY[i], bay: b, i, num: true }); });
  if (w.boss && w.boss.q && w.boss.phase === 'ask') bossPlats(w).forEach((p, i) => { if (!w.boss.sunk.includes(i) && !w.boss.gone.includes(i)) out.push({ ...p, y: C.PLAT_Y + w.boss.plY[i], boss: true, i, num: true }); });
  if (w.lvl.ledges) for (const p of w.lvl.ledges) out.push({ x0: p[0], x1: p[1], y: p[2] });
  if (w.clouds) { for (const [x, y] of w.lvl.clouds.bounce || []) out.push({ x0: x - C.CLOUD.W / 2, x1: x + C.CLOUD.W / 2, y, cloud: true, bounce: true }); for (const [x0, x1, y] of w.lvl.clouds.sky || []) out.push({ x0, x1, y, cloud: true }); } // v0.8 W4b
  if (w.rafts) for (const r of w.rafts) out.push({ x0: r.x0, x1: r.x1, y: r.y, raft: r, dy: r.dy }); // v0.8 W6 rafts
  if (w.carts) for (const c of w.carts) if (c.state === 'ride') out.push({ x0: c.x - C.CART.W / 2, x1: c.x + C.CART.W / 2, y: C.CART.Y, cart: c }); // v0.8 W8: the cart floor while it rolls
  if (w.leaves) for (const x of w.lvl.leaves.piles || []) out.push({ x0: x - C.LEAF.W / 2, x1: x + C.LEAF.W / 2, y: C.LEAF.Y, leaf: true, bounce: true }); // v0.8 W5 leaf piles
  if (w.craters) { for (const x of w.lvl.craters.pads || []) out.push({ x0: x - C.CRATER.W / 2, x1: x + C.CRATER.W / 2, y: C.CRATER.Y, crater: true, bounce: true }); for (const [x0, x1, y] of w.lvl.craters.ledges || []) out.push({ x0, x1, y, crater: true, ledge: true }); } // v0.8 W13 Moon craters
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
// v0.8 W5 (bounce fix): will a falling Fox land on a live bounce cloud within the jump buffer? (a press then = the early boost, never the double jump)
function bounceAhead(w, f, ph) {
  if (!(w.clouds || w.leaves || w.craters) || !w.moves || w.movesOff) return false; const hw = C.FOX_W / 2;
  const cl = onewaysAt(w).filter((p) => p.bounce); if (!cl.length) return false;
  let x = f.x, y = f.y, vy = f.vy;
  for (let t = 0; t < C.JUMP_BUFFER_S + 1e-9; t += DT) { const py = y; vy = Math.max(-30, vy - C.GRAVITY * (vy > 0 ? ph.g : ph.gf) * DT); y += vy * DT; x += f.vx * DT;
    if (vy < 0 && cl.some((p) => x + hw > p.x0 && x - hw < p.x1 && py >= p.y - 0.001 && y <= p.y + 0.001)) return bounceOn(w, x); } // (the Bay Rule at the landing spot, as the bounce itself checks)
  return false;
}
// a Fox still falling over a bounce cloud (keeps an early boost press alive while Tail Spin slows the fall)
const overBounce = (w, f) => !f.ground && f.vy <= 0 && onewaysAt(w).some((p) => p.bounce && f.x + C.FOX_W / 2 > p.x0 && f.x - C.FOX_W / 2 < p.x1 && f.y >= p.y - 0.001);
// v0.8 W1 Bay Rule: 0 inside a bay and PHYS_BAY_PAD_T (or the world's pad) before it, easing to 1 over PHYS_EASE_T (sums always use plain physics)
export function physK(w, x = w.fox.x) {
  if (!w.moves || w.movesOff) return 0;
  let k = 1; const P = C.PHYS[w.lvl.world], pad = (P && P.pad) || C.PHYS_BAY_PAD_T; // v0.8 W4b: 12 T in the Moon and Cloud Land (read every step, also in the air)
  for (const b of w.bays) {
    const a = b.x0 - pad, z = b.curtain + 0.6;
    const d = x < a ? a - x : x > z ? x - z : 0;
    k = Math.min(k, d / C.PHYS_EASE_T);
  }
  return Math.max(0, Math.min(1, k));
}
// v0.8 W1b Moon trails: with the world's moves on, the acorns not yet picked up sit on the Moon arcs (trails.js); back on the plain arcs
// when the moves go off (Plain moves switch, or 3 pits). Same acorns, same count.
const PICK = { rx: 0.75, ry: 0.95 };
export function trailsFit(w) {
  const T = w.moves && !w.movesOff && C.PHYS[w.lvl.world] ? C.PHYS[w.lvl.world].trail : null, on = !!T;
  if (w.trailMoon === on) return; w.trailMoon = on;
  const pos = on ? moonAcorns(w.lvl, T) : null; let i = 0;
  for (const p of w.pickups) if (p.kind === 'acorn' && p.px !== undefined && !p.cloud) { const q = pos ? pos[i] : [p.px, p.py]; i++; if (!p.got) { p.x = q[0]; p.y = q[1]; } }
}
export const worldKind = (w) => (w.moves && C.PHYS[w.lvl.world] ? C.PHYS[w.lvl.world].kind : null); // 'moon' (x5), 'heavy' (x7), 'ice' (x8)
function physNow(w) { // fills w.ph = { g, v, k }: factors for this step
  trailsFit(w);
  const P = w.moves ? C.PHYS[w.lvl.world] : null, k = P && w.mode === 'play' ? physK(w) : 0;
  w.ph = { g: 1 + ((P ? P.g : 1) - 1) * k, gf: 1 + ((P ? P.gf || P.g : 1) - 1) * k, v: 1 + ((P ? P.v : 1) - 1) * k, a: 1 + ((P ? P.a || 1 : 1) - 1) * k, k }; // v0.8 W2 a: run speed-up time factor // v0.8 W1b gf: a slower fall
  return w.ph;
}
// v0.8 W3: the ice factor under Fox (0..1): standing on the ground of an ice zone, world moves on, times physK (0 in a bay and 8 T before it)
export function iceAt(w, f = w.fox) {
  if (!w.moves || w.movesOff || !f.ground || !w.lvl.zones) return 0;
  const P = C.PHYS[w.lvl.world]; if (!P || !P.grip) return 0;
  for (const z of w.lvl.zones) if (z.kind === 'ice' && f.x >= z.x0 && f.x <= z.x1 && Math.abs(f.y - (z.y || 0)) < 0.02) return physK(w, f.x);
  return 0;
}
// v0.8 W4: the gust clock (seconds since the first key) -> { warn, push 0..1 } for the x3 gust cycle (warn 1 s, on 3 s, off 2 s)
export function gustNow(w) {
  const P = C.PHYS[w.lvl.world]; if (!P || !P.gust) return { warn: false, push: 0 };
  const G = P.gust, per = G.warn + G.on + G.off, t = (w.timer / 60) % per;
  if (t < G.warn) return { warn: true, push: 0 };
  const u = t - G.warn; if (u >= G.on) return { warn: false, push: 0 };
  return { warn: false, push: Math.min(1, u / G.ramp, (G.on - u) / G.ramp) };
}
export const inZone = (w, kind, x = w.fox.x) => (w.lvl.zones || []).find((z) => z.kind === kind && x >= z.x0 && x <= z.x1) || null;
// v0.8 W4: the wind push under Fox (T/s, 0 when calm): world moves on, inside a wind zone, times the gust and physK (no wind in a bay and 8 T before it)
export function windAt(w, x = w.fox.x) {
  if (!w.moves || w.movesOff || !w.lvl.zones) return 0;
  const P = C.PHYS[w.lvl.world]; if (!P || !P.wind || !inZone(w, 'wind', x)) return 0;
  return P.wind * gustNow(w).push * physK(w, x);
}
export const inBay = (w) => w.bays.find((b) => w.fox.x > b.x0 && w.fox.x < b.curtain + 0.6) || null;

// ---- input: one bitmask per step (left 1, right 2, jump 4) ----
// v0.8 W6: the rafts. Live: a spring (K, D) pulls each raft back to its rest (SIT deeper while Fox stands on it), plus the waves (BOB);
// a landing kicks it down (in step). Never deeper than DMAX. Not live (Plain moves, 3 pits): still, at RAFT.Y. Deterministic (w.steps clock).
function raftStep(w) {
  const R = C.RAFT, live = raftLive(w), f = w.fox, t = w.steps * DT;
  for (const r of w.rafts) {
    let y = R.Y;
    if (live) {
      const on = f.ground && f.on && f.on.raft === r;
      r.v += (-R.K * (r.d + (on ? R.SIT : 0)) - R.D * r.v) * DT; r.d += r.v * DT;
      if (r.d < -R.DMAX) { r.d = -R.DMAX; r.v = Math.max(0, r.v); }
      if (r.d > R.UP) { r.d = R.UP; r.v = Math.min(0, r.v); }
      y = R.Y + r.d + R.BOB * Math.sin((t / R.BOB_S + r.i * 0.37) * Math.PI * 2);
    } else { r.d = 0; r.v = 0; }
    r.dy = y - r.y; r.y = y;
  }
}
// v0.8 W7 Saturn ring launchers: Fox on the ground on a pad of a set, going right (or just landed there from the pad before) -> a fixed arc to the
// next pad (or the set's landing spot). WAIT s on a chained pad (a little crouch). Live only with world moves (not after 3 pits) and with physK 1 (placement keeps sets far from bays).
export function ringAt(w, f = w.fox) {
  if (!w.rings || !f.ground) return null; const hw = C.RING.W / 2;
  for (const s of w.rings) for (let j = 0; j < 3; j++) { const [x, y] = s.pads[j]; if (Math.abs(f.x - x) <= hw && Math.abs(f.y - y) < 0.05) return { s, j, x, y }; }
  return null;
}
function ringStep(w, f) {
  const at = ringLive(w) && w.mode === 'play' ? ringAt(w, f) : null;
  if (!at || physK(w, at.x) < 0.5 || !(f.ringNext || f.vx > C.RING.VX)) { if (!at && f.ground) { f.ringNext = false; f.ringW = 0; } return false; } // (in the air for a step after a flight: keep ringNext)
  if (f.ringNext && (f.ringW = (f.ringW || 0) + DT) < C.RING.WAIT - 1e-9) { f.vx = 0; return true; }
  const [x1, y1] = at.s.pads[at.j + 1], last = at.j === 2;
  f.ringW = 0; f.ringNext = false; f.buf = 0; f.held = false; f.dj = false; f.glide = false; f.slide = 0; f.jy = null; f.vy = 0; f.ground = false; f.on = null; f.bnc = null; f.bq = false;
  f.launch = { t: 0, dur: C.RING.DUR, x0: f.x, y0: f.y, x1, y1, h: C.RING.H, ring: true, done: (ww) => { ww.fox.ringNext = !last; ww.fox.ground = false; if (last) emit(ww, 'ring_land', { i: at.s.i, x: x1, y: y1 }); } };
  w.ringFlights = (w.ringFlights || 0) + 1; emit(w, 'ring_launch', { i: at.s.i, j: at.j, x: at.x, y: at.y, x1, y1 });
  return true;
}
// v0.8 W9 Jupiter storm lift tube: Fox in the column (|x - tube| <= W/2), going right (vx > VX), on the floor or in the air under the top, world moves
// live and plain physics around it (physK 1) -> a fixed rise (f.launch with lift easing: mostly straight up, then onto the high path at LIFT.Y). Nothing
// can fail: the floor goes on under the path, so stepping off the path end (or not taking the tube) just means the floor.
function liftStep(w, f) {
  if (!liftLive(w) || w.mode !== 'play' || !(f.vx > C.LIFT.VX) || f.y > C.LIFT.Y - 1 || f.cart) return false;
  const l = w.lifts.find((q) => Math.abs(f.x - q.x) <= C.LIFT.W / 2); if (!l || physK(w, l.x) < 0.5) return false;
  f.buf = 0; f.held = false; f.dj = false; f.glide = false; f.slide = 0; f.jy = null; f.vy = 0; f.ground = false; f.on = null; f.bnc = null; f.bq = false;
  const x1 = l.x + C.LIFT.LAND, y1 = C.LIFT.Y + 0.02; l.n++;
  f.launch = { t: 0, dur: C.LIFT.DUR * Math.max(0.4, (y1 - f.y) / y1), x0: f.x, y0: f.y, x1, y1, h: C.LIFT.H, lift: true, done: (ww) => { ww.fox.ground = false; emit(ww, 'lift_top', { i: l.i, x: x1, y: y1 }); } };
  w.liftRides = (w.liftRides || 0) + 1; emit(w, 'lift_in', { i: l.i, x: l.x, y: f.y });
  return true;
}
// v0.8 W10 Tropical Island coconut cannon: Fox on the floor at the barrel, going right (vx > VX), world moves live, plain physics there (physK 1) -> he
// hops in (LOAD s: hidden in the barrel, it wobbles), then 'fwoomp': a fixed arc (f.launch) to the landing spot HOP T on (flat floor under the whole arc).
// Nothing can fail. Plain moves switched on while he is in the barrel: he hops out where he is.
function cannonStep(w, f) {
  const K = C.CANNON;
  if (f.inCannon) { const g = f.inCannon;
    if (!cannonLive(w)) { f.inCannon = null; f.y = 0; f.vy = 4; f.ground = false; return false; }
    f.vx = 0; f.vy = 0; f.x = g.x; f.y = 0; f.ground = true; g.t += DT; if (g.t < K.LOAD - 1e-9) return true;
    const [x0, y0] = cannonArc(g, 0); f.inCannon = null; f.ground = false; f.on = null;
    f.launch = { t: 0, dur: K.DUR, x0, y0, x1: g.land, y1: 0, h: K.H, cannon: true, done: (ww) => { ww.fox.ground = false; emit(ww, 'cannon_land', { i: g.i, x: g.land }); } };
    emit(w, 'cannon_fire', { i: g.i, x: x0, y: y0 }); return true; }
  if (!cannonLive(w) || w.mode !== 'play' || !f.ground || f.y > 0.05 || !(f.vx > K.VX) || f.cart) return false;
  const g = w.cannons.find((q) => Math.abs(f.x - q.x) <= K.W / 2); if (!g || physK(w, g.x) < 0.5) return false;
  f.buf = 0; f.held = false; f.dj = false; f.glide = false; f.slide = 0; f.jy = null; f.vy = 0; f.bnc = null; f.bq = false;
  f.inCannon = g; g.t = 0; g.n++; f.x = g.x; f.vx = 0; w.cannonShots = (w.cannonShots || 0) + 1; emit(w, 'cannon_load', { i: g.i, x: g.x });
  return true;
}
// v0.8 W11 Snow Land ski slope (proposal (c) option C: a bonus stretch, no maths, no fail). Fox on the floor at the ski rack, going right (vx > VX), world
// moves live, plain physics there -> skis on; he goes right on his own, speeding up to V x RUN_SPEED in RAMP s (left / right do nothing). Jump works as
// normal. A snow bump under him on the floor = a small soft hop ('ski_bump'; an acorn hangs over every bump). At the lip (x1): the big slow jump (f.launch)
// to the landing spot (flat floor under the whole arc), then skis off and he runs on. Plain moves switched on mid-run: skis off at once, he walks on.
// v0.8 W12 Autumn Alps cable car (proposal x9 row + W7; Founder: big and obvious): Fox on the floor at the low station, going right (vx > VX), world moves live,
// plain physics there -> he steps into the cabin (BOARD s: the door closes), then the cabin glides along the cable up over the tall middle pylon (H T) and down to
// the far station (L T on, DUR s, eased), with Fox in it (no input needed; nothing can fail; flat floor under the whole cable). At the far station the door opens
// and he steps out. Plain moves / 3 pits switched on mid-ride: the door opens and he drops softly to the flat floor below.
const ease = (k) => k * k * (3 - 2 * k);
function carStep(w, f) {
  const K = C.CAR;
  if (f.inCar) { const c = f.inCar;
    if (!carLive(w)) { f.inCar = null; c.state = 'done'; f.ground = false; f.on = null; f.vx = 0; f.vy = 0; emit(w, 'car_drop', { i: c.i, x: f.x, y: f.y }); return false; }
    c.t += DT; f.vx = 0; f.vy = 0; f.ground = true; f.on = null;
    if (c.t < K.BOARD - 1e-9) { f.x = c.x; f.y = 0; return true; }
    if (c.state === 'wait') { c.state = 'ride'; emit(w, 'car_go', { i: c.i, x: c.x }); }
    const k = Math.min(1, (c.t - K.BOARD) / K.DUR), [x, y] = carArc(c, ease(k)); c.cx = x; c.cy = y; f.x = x; f.y = y;
    if (k >= 1) { f.inCar = null; c.state = 'done'; f.y = 0; f.ground = true; f.vx = C.RUN_SPEED * 0.5; emit(w, 'car_end', { i: c.i, x: c.land }); }
    return true; }
  if (!carLive(w) || w.mode !== 'play' || f.y > K.DOOR || f.launch || !(f.vx > K.VX) || f.cart || f.ski) return false; // on the floor, or a low hop into the open cabin (under the door top)
  const c = w.cars.find((q) => q.state === 'wait' && Math.abs(f.x - q.x) <= K.W / 2); if (!c || physK(w, c.x) < 0.5) return false;
  f.buf = 0; f.held = false; f.dj = false; f.glide = false; f.slide = 0; f.jy = null; f.vy = 0; f.bnc = null; f.bq = false;
  f.inCar = c; c.t = 0; f.x = c.x; f.vx = 0; w.carRides = (w.carRides || 0) + 1; emit(w, 'car_in', { i: c.i, x: c.x });
  return true;
}
function skiOff(w, f, s, why) { s.state = 'done'; if (f.ski === s) f.ski = null; emit(w, 'ski_off', { i: s.i, x: f.x, why }); }
function skiPre(w, f) {
  const K = C.SKI, live = skiLive(w) && w.mode === 'play';
  for (const s of w.skis) {
    if (s.state === 'park' && live && !f.ski && !f.cart && !f.launch && f.ground && f.y < 0.05 && Math.abs(f.x - s.x0) <= K.W / 2 && f.vx > K.VX && physK(w, s.x0) > 0.5) {
      s.state = 'ride'; s.t = 0; s.v0 = Math.min(f.vx, C.RUN_SPEED); s.v = s.v0; f.ski = s; f.slide = 0; f.buf = 0; f.held = false; f.dj = false; f.glide = false;
      w.skiRuns = (w.skiRuns || 0) + 1; emit(w, 'ski_on', { i: s.i, x: f.x }); }
    if (s.state === 'ride') {
      if (!live) { skiOff(w, f, s, 'plain'); continue; }
      s.t += DT; const V = K.V * C.RUN_SPEED; s.v = s.t >= K.RAMP ? V : s.v0 + (V - s.v0) * (s.t / K.RAMP); }
  }
}
function skiPost(w, f) {
  const K = C.SKI;
  for (const s of w.skis) {
    if (s.state !== 'ride' || f.ski !== s) continue;
    while (s.passed < s.bumps.length && f.x >= s.bumps[s.passed]) { const bx = s.bumps[s.passed++]; if (f.ground) { f.vy = K.BUMP; f.ground = false; f.on = null; f.coyote = 0; f.jy = null; emit(w, 'ski_bump', { i: s.i, x: bx }); } else emit(w, 'ski_hop', { i: s.i, x: bx }); }
    if (f.ground && (s.sw += DT) >= K.SWISH) { s.sw = 0; emit(w, 'ski_swish', { i: s.i }); }
    if (f.x >= s.x1 - 1e-9) { s.state = 'done'; f.ski = null; f.ground = false; f.on = null; f.slide = 0; f.dj = false; f.glide = false;
      f.launch = { t: 0, dur: K.DUR, x0: f.x, y0: f.y, x1: s.land, y1: 0, h: K.H, ski: true, done: (ww) => { ww.fox.ground = false; emit(ww, 'ski_land', { i: s.i, x: s.land }); } };
      emit(w, 'ski_jump', { i: s.i, x: f.x, y: f.y }); }
  }
}
// v0.8 W8 Red Canyon mine cart. Boarding: Fox on the floor at the parked cart, going right (vx > VX), world moves live, plain physics there (physK 1)
// -> he stands in it (y = CART.Y) and it rolls right, speeding up to V x RUN_SPEED in RAMP s. While riding, Fox's speed is the cart's (left / right do
// nothing, no slide); jump works as normal, so he always lands back in the cart. A rock on the rails: Fox in the cart = a soft wobble (no time, no acorns
// lost); Fox in the air over it = 'cart_hop' (an acorn hangs over every rock). At the end stop: 'cart_end', Fox hops out (HOP) and runs on.
// Plain moves switched on mid-ride: the cart stops at once and Fox hops out the same way.
function cartOut(w, f, c) { c.state = 'done'; c.v = 0; if (f.cart === c) { f.cart = null; if (f.ground && f.on && f.on.cart) { f.vy = C.CART.HOP; f.ground = false; f.on = null; f.vx = C.RUN_SPEED; f.coyote = 0; f.jy = null; } } emit(w, 'cart_end', { i: c.i, x: c.x }); }
function cartPre(w, f) {
  const live = cartLive(w) && w.mode === 'play';
  for (const c of w.carts) {
    if (c.state === 'park' && live && !f.cart && f.ground && f.y < 0.05 && Math.abs(f.x - c.x) <= C.CART.W / 2 && f.vx > C.CART.VX && physK(w, c.x) > 0.5) {
      c.state = 'ride'; c.t = 0; c.v0 = Math.min(f.vx, C.RUN_SPEED); c.v = c.v0; c.x = f.x; f.cart = c; f.y = C.CART.Y; f.vy = 0; f.ground = true; f.on = { x0: c.x - C.CART.W / 2, x1: c.x + C.CART.W / 2, y: C.CART.Y, top: C.CART.Y, cart: c };
      f.slide = 0; f.buf = 0; f.held = false; f.dj = false; f.glide = false; w.cartRides = (w.cartRides || 0) + 1; emit(w, 'cart_board', { i: c.i, x: c.x });
    }
    if (c.state === 'ride') {
      if (!live) { cartOut(w, f, c); continue; }
      c.t += DT; const V = C.CART.V * C.RUN_SPEED; c.v = c.t >= C.CART.RAMP ? V : c.v0 + (V - c.v0) * (c.t / C.CART.RAMP);
      if (c.wob > 0) c.wob = Math.max(0, c.wob - DT);
    }
  }
}
function cartPost(w, f) {
  for (const c of w.carts) {
    if (c.state !== 'ride') continue;
    c.x = Math.min(c.x1, c.x + c.v * DT); const inCart = f.cart === c && f.ground && f.on && f.on.cart === c;
    if (inCart) f.x = c.x;
    while (c.passed < c.rocks.length && c.x >= c.rocks[c.passed]) { const rx = c.rocks[c.passed++]; if (inCart) { c.wob = C.CART.WOB; emit(w, 'cart_bump', { i: c.i, x: rx }); } else emit(w, 'cart_hop', { i: c.i, x: rx }); }
    if (inCart && (c.ck += DT) >= C.CART.CLACK) { c.ck = 0; emit(w, 'cart_clack', { i: c.i }); }
    if (c.x >= c.x1 - 1e-9) cartOut(w, f, c);
  }
}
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
  if (w.rafts) raftStep(w); // v0.8 W6
  // ---- pit: sink in the leaves, bounce back to the last safe edge ----
  if (f.sink > 0) {
    f.sink -= DT;
    if (f.sink <= 0) { f.x = f.safe.x; f.y = f.safe.y + 0.01; f.vx = 0; f.vy = 6; f.ground = false; emit(w, 'pit_back'); }
    return endStep(w, ctx);
  }
  if (f.launch) { // scripted arc (boss spring or sneeze)
    const L = f.launch; L.t += DT; const k = Math.min(1, L.t / L.dur);
    if (L.lift) { const ky = 1 - (1 - k) * (1 - k); f.x = L.x0 + (L.x1 - L.x0) * k * k * k; f.y = L.y0 + (L.y1 - L.y0) * ky + L.h * 4 * k * (1 - k); } // v0.8 W9: up the tube, then sideways onto the path
    else { f.x = L.x0 + (L.x1 - L.x0) * k; f.y = L.y0 + (L.y1 - L.y0) * k + L.h * 4 * k * (1 - k); }
    if (k >= 1) { f.launch = null; f.vx = 0; f.vy = L.after || 0; if (L.done) L.done(w); }
    return endStep(w, ctx);
  }
  if (w.cars && carStep(w, f)) return endStep(w, ctx); // v0.8 W12: the cable car takes Fox across
  if (w.cannons && cannonStep(w, f)) return endStep(w, ctx); // v0.8 W10: the coconut cannon loads / fires Fox
  if (w.lifts && liftStep(w, f)) return endStep(w, ctx); // v0.8 W9: a storm tube lifts Fox (the rise starts next step)
  if (w.rings && ringStep(w, f)) return endStep(w, ctx); // v0.8 W7: a ring pad fires Fox (the flight starts next step)
  if (w.carts) cartPre(w, f); // v0.8 W8: board / speed up the mine cart
  if (w.skis) skiPre(w, f); // v0.8 W11: skis on / speed up on the ski slope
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
  // v0.8 W4 wind (x3 Cloud Land): a gust adds a push to the right (Fox drifts right when standing, runs faster to the right, slower to the left; in the air too)
  const wnd = w.mode === 'play' ? windAt(w) : 0; f.wind = wnd; if (wnd) target += wnd;
  if (f.bnc && !f.ground) target *= BK(f.bnc).AIR; // (v0.8 W5: leaf piles x0.6) // v0.8 W4b: after a cloud bounce Fox flies mostly up (sideways x0.55 for up to 1 s)
  if (wnd > 0.5 && !f.gusted) emit(w, 'gust', { wind: true }); f.gusted = wnd > 0.5 ? true : wnd <= 0 ? false : f.gusted;
  // v0.8 W3 ice (x8 Snow Land): on an ice zone Fox speeds up, stops and turns with PHYS.x8.grip of the grip (slides about 1.6 T when stopping); air control stays plain
  const ik = w.mode === 'play' ? iceAt(w) : 0, grip = ik > 0 ? 1 + (C.PHYS[w.lvl.world].grip - 1) * ik : 1; f.ice = ik;
  const skid = ik > 0.5 && Math.abs(f.vx) > 2 && (target === 0 || target * f.vx < 0);
  if (skid && !f.skid) emit(w, 'skid', { ice: true, dir: Math.sign(f.vx) }); f.skid = skid;
  const accN = (f.ground && Math.abs(target) > Math.abs(f.vx) && target * f.vx >= 0 ? acc / (w.ph.a || 1) : acc) * grip; // v0.8 W2: heavy = slow to get going on the ground (stopping, turning and air control stay plain, so no slide into a pit)
  if (f.vx < target) f.vx = Math.min(target, f.vx + accN * DT); else if (f.vx > target) f.vx = Math.max(target, f.vx - accN * DT);
  if (want) f.face = want;
  if (f.cart) { f.vx = f.cart.v; f.face = 1; f.slide = 0; f.wobble = 0; f.push = 0; } // v0.8 W8: in the cart Fox goes at the cart's speed (in the air too)
  if (f.ski) { f.vx = f.ski.v; f.face = 1; f.slide = 0; f.wobble = 0; f.push = 0; } // v0.8 W11: on skis Fox goes at the ski speed (in the air too)
  // ---- jump (coyote time, jump buffer, variable height) ----
  const ph = physNow(w);
  const coyoteS = w.jumpHelp ? C.JUMP_HELP.COYOTE_S : C.COYOTE_S;
  if (f.ground) f.coyote = coyoteS; else f.coyote -= DT;
  // v0.8 W4b: jump pressed just after a cloud bounce = the boost (as if pressed on the bounce), not a double jump
  let jEdge = jumpEdge;
  if (f.bnc) { f.bnc.t += DT; if (jEdge && f.bnc.t <= C.CLOUD.BOOST_LATE_S + 1e-9 && !f.ground) { if (!f.bnc.boost) { f.vy = BK(f.bnc).BOOST_V * ph.v - C.GRAVITY * ph.g * (f.bnc.t - DT); f.bnc.boost = true; emit(w, f.bnc.k + '_boost', { x: f.x, y: f.y }); } jEdge = false; } if (f.ground || f.bnc.t > BK(f.bnc).AIR_S) f.bnc = null; }
  // v0.8 W5 (bounce fix): an early press over a bounce cloud is queued for the boost (f.bq) and never uses up the double jump
  if (f.bq && (f.ground || !overBounce(w, f))) { f.bq = false; f.buf = 0; }
  if (jEdge && !f.ground && f.coyote <= 0 && bounceAhead(w, f, ph)) { f.bq = true; f.buf = C.JUMP_BUFFER_S; jEdge = false; }
  if (jEdge) f.buf = C.JUMP_BUFFER_S; else if (!f.bq) f.buf -= DT;
  if (f.ground) { f.dj = false; f.glide = false; f.lbn = 0; } // v0.8 W5: standing anywhere ends a leaf bounce chain
  if (f.buf > 0 && f.coyote > 0 && f.wobble <= 0 && !(f.slide > 0 && roofOver(w, f))) {
    const boots = w.power === 'boots'; f.slide = 0;
    f.vy = (boots ? C.BOOTS_JUMP_V : C.JUMP_V) * ph.v * (w.jumpHelp ? Math.sqrt(C.JUMP_HELP.JUMP_MULT) : 1);
    f.ground = false; f.on = null; f.coyote = 0; f.buf = 0; f.held = true; f.jy = f.y; f.cut = false; f.wall = false; emit(w, boots ? 'jump_big' : 'jump', ph.k > 0.5 && worldKind(w) !== 'ice' && worldKind(w) !== 'wind' && worldKind(w) !== 'leaf' && worldKind(w) !== 'raft' && worldKind(w) !== 'ring' && worldKind(w) !== 'cart' ? { [worldKind(w)]: true } : undefined); // v0.8 W3: ice changes no jump
  }
  // ---- v0.5 B2 double jump: one more jump in the air (not just before a landing, where the jump buffer works) ----
  else if (jEdge && !f.ground && f.coyote <= 0 && !f.dj && f.wobble <= 0 && f.push <= 0 && !nearFloor(w, f)) {
    f.vy = C.DJUMP_V * ph.v; f.dj = true; f.held = true; f.buf = 0; f.glide = false; f.jy = null; emit(w, 'jump2');
  }
  if (!(bits & 4)) { if (f.held && f.vy > C.HOP_CUT_V * ph.v) { f.vy = C.HOP_CUT_V * ph.v; f.cut = true; } f.held = false; }
  f.vy = Math.max(-30, f.vy - C.GRAVITY * (f.vy > 0 ? ph.g : ph.gf) * DT);
  // ---- v0.5 B2 Tail Spin: hold jump while falling to float down slowly ----
  // v0.8 W5: no Tail Spin while a boost press waits for the bounce cloud (Fox lands where he was going)
  if (!f.ground && f.vy < -C.GLIDE_V && (bits & 4) && f.push <= 0 && f.wobble <= 0 && !f.bq) { f.vy = -C.GLIDE_V; if (!f.glide) { f.glide = true; emit(w, 'glide'); } }
  else if (f.glide && (!(bits & 4) || f.ground)) f.glide = false;
  // ride a moving platform
  if (f.ground && f.on && f.on.mover) f.y += f.on.dy;
  else if (f.ground && f.on && f.on.raft) f.y = f.on.raft.y; // v0.8 W6: Fox rides the raft down and up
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
    const vImp = f.vy; f.vy = 0; f.ground = true; f.on = landed;
    if (!wasGround) { const hv = w.ph.k > 0.5 && worldKind(w) === 'heavy'; f.land = hv ? 0.22 : 0.12; emit(w, 'land', hv ? { heavy: true, v: +(-vImp).toFixed(1) } : w.ph.k > 0.5 && worldKind(w) === 'moon' ? { moon: true } : undefined); // v0.8 W2: a heavy Jupiter landing (THUD, squash, dust ring)
      // v0.6b (D): a 'missed reach' = a short hop (jump let go early) that hit a higher ledge and came back down to the same height
      if (f.jy !== null && f.cut && f.wall && f.y <= f.jy + 0.05) { w.reachMiss++; emit(w, 'reach_miss', { n: w.reachMiss }); }
      f.jy = null; }
    if (landed.raft && !wasGround && raftLive(w)) { const r = landed.raft; r.v -= Math.max(C.RAFT.MINK, -vImp * C.RAFT.KICK); emit(w, 'raft_splash', { x: (r.x0 + r.x1) / 2, i: r.i, v: +(-vImp).toFixed(1) }); } // v0.8 W6: the raft goes under with a splash
    if (landed.mush) { f.vy = C.BOUNCE_V * w.ph.v; f.ground = false; f.on = null; emit(w, 'mushroom'); }
    else if (landed.bounce && !wasGround && bounceOn(w, f.x)) { // (v0.8 W5: only a new landing bounces; Fox can rest on a leaf pile) // v0.8 W4b: a bounce cloud (jump pressed just before = the boost)
      const k = landed.crater ? 'crater' : landed.leaf ? 'leaf' : 'cloud', B = k === 'leaf' ? C.LEAF : k === 'crater' ? C.CRATER : C.CLOUD, boost = f.buf > 0 || !!f.bq, n = boost ? 0 : f.lbn || 0; // v0.8 W5: a leaf pile gets softer each bounce (DAMP) until Fox stands on it
      const v = boost ? B.BOOST_V : B.BOUNCE_V * (k === 'leaf' ? Math.pow(B.DAMP, n) : 1); f.bq = false;
      if (k === 'leaf' && v < B.MIN_V) { f.lbn = 0; emit(w, 'leaf_rest', { x: (landed.x0 + landed.x1) / 2 }); }
      else { f.vy = v * w.ph.v; f.ground = false; f.on = null; f.buf = 0; f.coyote = 0; f.held = false; f.jy = null; if (k === 'leaf') f.lbn = n + 1;
      f.bnc = { k, t: 0, boost, x: (landed.x0 + landed.x1) / 2, y: landed.top }; w.bounces = (w.bounces || 0) + 1; emit(w, k + '_bounce', { boost, x: f.bnc.x, y: landed.top, n }); if (boost) emit(w, k + '_boost', { x: f.x, y: f.y }); } }
    else if (!landed.mover && !landed.raft && !landed.num && !landed.curtain && !wasGround) f.safe = { x: clamp(f.x, landed.x0 + 0.7, landed.x1 - 0.7), y: landed.top };
    else if (!landed.mover && !landed.raft && !landed.num && wasGround && f.x > landed.x0 + 0.7 && f.x < landed.x1 - 0.7) f.safe = { x: f.x, y: landed.top };
    // v0.5a: a number counts only after Fox stays on it LAND_CONFIRM_S (a landing while pushed or bounced never starts it)
    if (landed.num && !wasGround && f.push <= 0 && f.bop <= 0) f.pend = { i: landed.i, boss: !!landed.boss, bay: landed.bay || null, t: 0 };
  } else { f.ground = false; f.on = null; }
  if (w.carts) cartPost(w, f); // v0.8 W8: the cart rolls on; rocks, clacks, the end stop
  if (w.skis) skiPost(w, f); // v0.8 W11: bumps, swish, the big end jump
  if (f.pend) {
    const o = f.on, P = f.pend;
    if (f.ground && o && o.num && o.i === P.i && !!o.boss === P.boss && (o.bay || null) === P.bay) { P.t += DT; if (P.t >= C.LAND_CONFIRM_S - 1e-9) { f.pend = null; platformLanding(w, o, ctx); } }
    else f.pend = null;
  }
  // v0.8 W5: running through a leaf pile on the ground kicks the leaves (drawn + a rustle; nothing else)
  if (w.leaves) { const pl = f.ground && f.y < 0.01 && Math.abs(f.vx) > 2 ? (w.lvl.leaves.piles || []).find((x) => Math.abs(f.x - x) < C.LEAF.W / 2) : undefined;
    if (pl !== undefined && f.kick !== pl) emit(w, 'leaf_kick', { x: pl, dir: Math.sign(f.vx) }); f.kick = pl; }
  // mushrooms are short solids that bounce
  for (const m of w.lvl.mushrooms || []) if (f.vy <= 0 && Math.abs(f.x - m[0]) < 0.7 && py >= 0.6 - 0.001 && f.y <= 0.6 && f.y > 0.1) { f.y = 0.6; f.vy = C.BOUNCE_V * w.ph.v; f.ground = false; emit(w, 'mushroom'); }
  if (f.y < -1.4 && f.sink <= 0) { f.sink = C.PIT_SINK_S; f.vy = 0; f.vx = 0; f.jy = null; w.pits++; emit(w, 'pit');
    // v0.6b (D): after 3 pit falls in one level Jump Help turns on quietly (no message)
    if (w.autoHelp && !w.jumpHelp && w.pits >= C.HELP_AFTER_PITS) { w.jumpHelp = true; emit(w, 'help_on'); }
    if (w.moves && !w.movesOff && w.pits >= C.MOVES_OFF_PITS) { w.movesOff = true; emit(w, 'moves_off'); } } // v0.8 W1: quietly, like Jump Help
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
  const pr = (w.trailMoon && C.PHYS[w.lvl.world].pick) || PICK; // v0.8 W1b: a slightly bigger reach in Moon moves (high jumps fly over low rows)
  for (const p of w.pickups) {
    if (p.got) continue;
    if (p.kind === 'bubble') { p.y = Math.min(p.y + DT * 1.2, p.top); }
    if (w.power === 'magnet') { /* not in the demo */ }
    if (Math.abs(p.x - f.x) < pr.rx && Math.abs(p.y - (f.y + 0.6)) < pr.ry) {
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
        m.state = 'bopped'; m.t = 0; m.dir = f.x < m.x ? 1 : -1; f.vy = C.BOP_V * w.ph.v; f.ground = false; f.bop = 0.3;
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
