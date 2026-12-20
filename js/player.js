// Player data for v0.4. Same IndexedDB records as v0.1-v0.3: facts and attempts carry over, so the Times Map keeps its colours.
// v0.2's progress.runner block (coins, skins) is kept untouched but never shown.
export { LEVEL_IDS, BOSS_IDS, CHAIN, nextLevel } from './levels.js';
import { CHAIN } from './levels.js';
import { CONFIG } from './config.js';
// v0.5a tester switch. Tests can force the normal chain with self.__tsChainOnly (set before the app loads).
export const testAll = () => !!CONFIG.TEST_UNLOCK_ALL && !(typeof self !== 'undefined' && self.__tsChainOnly);
export const canPlay = (sc, id) => testAll() || sc.unlocked.includes(id);
export const defaultScroller = () => ({ acornsTotal: 0, unlocked: ['x2-L1', 'x3-L1'], timerVisible: true, jumpHelp: false, l1Missed: {}, l1Asked: {},
  hardMode: false, calm: false, calmNoShake: false, calmFewFx: false, calmSoft: false, calmNoMusic: false, calmSlow: false, calmNoWorld: null }); // v0.8 W1 calmNoWorld (Plain moves): null = follow prefers-reduced-motion; v0.5a: Hard mode and Calm mode, both off
export const CALM_KEYS = ['calmNoShake', 'calmFewFx', 'calmSoft', 'calmNoMusic', 'calmSlow', 'calmNoWorld'];
// v0.8 W1 Plain moves (world-identity-proposal (f)): no world physics. Unset (null) = on when the device asks for reduced motion.
export const reducedMotion = () => { try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const plainMoves = (sc) => (sc.calmNoWorld === true || sc.calmNoWorld === false ? sc.calmNoWorld : reducedMotion());
// Calm mode: one switch sets all of these (and hides the timer); each one can also be changed alone.
export function setCalm(sc, on) { sc.calm = !!on; for (const k of CALM_KEYS) sc[k] = !!on; if (!on) sc.calmNoWorld = null; } // v0.8 W1: Calm off gives Plain moves back to the device setting // v0.7a: Calm mode no longer hides the timer (a grown-up can still switch it off on the parent page)
export const calmOf = (sc) => ({ shake: !sc.calmNoShake, fewFx: !!sc.calmFewFx, soft: !!sc.calmSoft, music: !!sc.calmNoMusic, slow: !!sc.calmSlow, world: !plainMoves(sc) });
export function newPlayerData(pid) {
  return { pid, progress: { schemaVersion: 12, howToSeen: false, scroller: defaultScroller(), warmups: [], parts: {}, stickers: [], friends: [], restarts: {}, tips: {}, wear: [], fuelGot: [], mission: null, daysPlayed: [], knack: {}, invAnnounced: [], invExampleSeen: {}, knackDay: { day: '', ids: [] } }, facts: {}, cards: {}, run: null, attempts: [], history: [], playtime: {}, levels: {}, ghosts: {} };
}
// v0.1 / v0.2 / v0.3 / v0.4 / v0.5a / v0.5b1 progress -> v0.6 progress (schema 10). Idempotent: running it twice changes nothing. Returns [progress, changed].
export function migrate(progress) {
  const p = { ...progress };
  let changed = false;
  if ((p.schemaVersion || 1) < 3) { p.howToSeen = false; changed = true; } // new controls (v0.3): show the how-to once
  const old = p.scroller || {};
  const sc = { ...defaultScroller(), ...old };
  if ((p.schemaVersion || 1) < 4) {
    // v0.3 had 5 nodes (x2-L1, x2-L2, x2-L3, x2-RR, spring-boss). Map the unlocks onto the new chain.
    const u = new Set(['x2-L1']);
    const was = Array.isArray(old.unlocked) ? old.unlocked : [];
    if (was.some((id) => ['x2-L2', 'x2-L3', 'x2-RR', 'spring-boss'].includes(id))) u.add('x2-L2');
    if (was.some((id) => ['x2-L3', 'x2-RR', 'spring-boss'].includes(id))) u.add('x2-boss');
    sc.unlocked = CHAIN.filter((id) => u.has(id));
    // The v0.3 Review Road list becomes the x2 "missed in level 1" list, so x2 level 2 brings those facts back.
    if (Array.isArray(old.reviewList) && old.reviewList.length) { sc.l1Missed = { ...(sc.l1Missed || {}), 2: [...new Set(old.reviewList)] }; }
    sc.v3 = { unlocked: was, reviewList: old.reviewList || [] }; // kept for reference, never shown
    delete sc.reviewList;
    p.schemaVersion = 4; changed = true;
  }
  if ((p.schemaVersion || 1) < 5) {
    // v0.5a: Hard mode and Calm mode come in switched off; everything else (unlocks, misses, medals) is kept as it is.
    for (const [k, v] of Object.entries(defaultScroller())) if (k.startsWith('calm') || k === 'hardMode') sc[k] = typeof sc[k] === 'boolean' ? sc[k] : v;
    p.schemaVersion = 5; changed = true;
  }
  if ((p.schemaVersion || 1) < 6) {
    // v0.5b1: Brain Warm-up results live in progress.warmups (on the device only). Old saves start with none; nothing else changes.
    p.warmups = Array.isArray(p.warmups) ? p.warmups : [];
    p.schemaVersion = 6; changed = true;
  }
  if ((p.schemaVersion || 1) < 7) {
    // v0.5b2: shuttle parts found per level and Share Door stickers. Old saves start with none; unlocks, medals and warm-ups are kept.
    p.parts = p.parts && typeof p.parts === 'object' && !Array.isArray(p.parts) ? p.parts : {};
    p.stickers = Array.isArray(p.stickers) ? p.stickers : [];
    p.schemaVersion = 7; changed = true;
  }
  if ((p.schemaVersion || 1) < 8) {
    // v0.6 Drop A: boss-friend stickers (a dodged attack) and the quick-restart count per level (it goes into the question seed).
    // Old saves start with none; unlocks, medals, warm-ups, parts and Share Door stickers are kept.
    p.friends = Array.isArray(p.friends) ? p.friends : [];
    p.restarts = p.restarts && typeof p.restarts === 'object' && !Array.isArray(p.restarts) ? p.restarts : {};
    p.schemaVersion = 8; changed = true;
  }
  if ((p.schemaVersion || 1) < 9) {
    // v0.6 Drop B: one-time move tips seen, Squad fuel looks worn and the looks already announced. A player who already saw
    // the how-to (with the moves card) does not get the first-use move tips again. Everything else is kept.
    p.tips = p.tips && typeof p.tips === 'object' && !Array.isArray(p.tips) ? p.tips : (p.howToSeen ? { dj: 1, glide: 1, slide: 1 } : {});
    p.wear = Array.isArray(p.wear) ? p.wear : [];
    p.fuelGot = Array.isArray(p.fuelGot) ? p.fuelGot : [];
    p.schemaVersion = 9; changed = true;
  }
  if ((p.schemaVersion || 1) < 10) {
    // v0.7 Drop A: medals come from first-try sparks, the score is gone, a new fact needs a second right answer for box 2. The progress
    // object itself gets no new field; the level records, facts and history are migrated in store.js (migrateV7Levels, undoFastStart).
    // The timer shows for everyone (also in Calm mode); the parent page keeps its switch to hide it (a hide made earlier in the pause menu is reset once).
    sc.timerVisible = true;
    p.schemaVersion = 10; changed = true;
  }
  if ((p.schemaVersion || 1) < 11) {
    // v0.8 W1: the Plain moves switch (calmNoWorld). Unset = follow the device's reduced-motion setting; a saved Calm mode turns it on.
    // Nothing else changes: acorns, medals, looks, parts and facts stay as they are.
    if (sc.calmNoWorld !== true && sc.calmNoWorld !== false) sc.calmNoWorld = sc.calm ? true : null;
    p.schemaVersion = 11; changed = true;
  }
  if ((p.schemaVersion || 1) < 12) {
    // v1.2.0-c Milestone C: Daily Ops (mission, daysPlayed), Codebreaker (knack, knackDay), Flip Portal flags.
    // Preserves all v0.9.0, v1.0.0-a, and v1.1.0-b fields (shards, gear, ghostOn, medals, unlocks, facts).
    if (!p.mission || typeof p.mission !== 'object') p.mission = null;
    if (!Array.isArray(p.daysPlayed)) p.daysPlayed = [];
    if (!p.knack || typeof p.knack !== 'object' || Array.isArray(p.knack)) p.knack = {};
    if (!Array.isArray(p.invAnnounced)) p.invAnnounced = [];
    if (!p.invExampleSeen || typeof p.invExampleSeen !== 'object' || Array.isArray(p.invExampleSeen)) p.invExampleSeen = {};
    if (!p.knackDay || typeof p.knackDay !== 'object') p.knackDay = { day: '', ids: [] };
    p.schemaVersion = 12; changed = true;
  }
  if (!Array.isArray(p.daysPlayed)) { p.daysPlayed = []; changed = true; }
  if (!p.knack || typeof p.knack !== 'object' || Array.isArray(p.knack)) { p.knack = {}; changed = true; }
  if (!Array.isArray(p.invAnnounced)) { p.invAnnounced = []; changed = true; }
  if (!p.invExampleSeen || typeof p.invExampleSeen !== 'object' || Array.isArray(p.invExampleSeen)) { p.invExampleSeen = {}; changed = true; }
  if (!p.knackDay || typeof p.knackDay !== 'object') { p.knackDay = { day: '', ids: [] }; changed = true; }
  if (!p.tips || typeof p.tips !== 'object' || Array.isArray(p.tips)) { p.tips = {}; changed = true; }
  if (!Array.isArray(p.wear)) { p.wear = []; changed = true; }
  if (!Array.isArray(p.fuelGot)) { p.fuelGot = []; changed = true; }
  if (!Array.isArray(p.friends)) { p.friends = []; changed = true; }
  if (!p.restarts || typeof p.restarts !== 'object' || Array.isArray(p.restarts)) { p.restarts = {}; changed = true; }
  if (!Array.isArray(p.warmups)) { p.warmups = []; changed = true; }
  if (!p.parts || typeof p.parts !== 'object' || Array.isArray(p.parts)) { p.parts = {}; changed = true; }
  if (!Array.isArray(p.stickers)) { p.stickers = []; changed = true; }
  if (!Array.isArray(sc.unlocked) || !sc.unlocked.includes('x2-L1')) sc.unlocked = ['x2-L1', ...(Array.isArray(sc.unlocked) ? sc.unlocked : [])];
  if (!sc.unlocked.includes('x3-L1')) sc.unlocked = [...sc.unlocked, 'x3-L1']; // v0.9.0: Cloud Land L1 is a starter for existing saves too
  if (!sc.l1Missed || typeof sc.l1Missed !== 'object') sc.l1Missed = {};
  if (!sc.l1Asked || typeof sc.l1Asked !== 'object') sc.l1Asked = {};
  if (JSON.stringify(sc) !== JSON.stringify(p.scroller)) { p.scroller = sc; changed = true; }
  return [p, changed];
}
// v0.3 level records and ghosts -> v0.4 ids (the old layouts are gone, so old best times cannot be compared).
// Medals, Brain Stars and plays are kept; old ghosts are kept under "<old id>@v3" (never replayed: a different course).
// Returns { levels, ghosts, put: [[store, id, value]], del: [[store, id]] }. Idempotent: v0.4 ids are left alone.
const MAP3 = { 'x2-L1': 'x2-L1', 'x2-L2': 'x2-L2', 'x2-L3': 'x2-L2', 'spring-boss': 'x2-boss' };
export function migrateLevels(levels, ghosts) {
  const L = { ...levels }, G = { ...ghosts }, put = [], del = [];
  const old = Object.keys(L).filter((id) => L[id] && !L[id].v4 && (id in MAP3 || id === 'x2-RR'));
  if (!old.length) return { levels: L, ghosts: G, put, del, changed: false };
  const fresh = {};
  for (const id of old) {
    const r = L[id], to = MAP3[id];
    put.push(['levels', id + '@v3', { ...r }]); L[id + '@v3'] = { ...r };
    if (to) {
      const n = fresh[to] || { bestSteps: null, medal: 0, brainStar: false, plays: 0, ghostOn: true, finishedOn: null, v4: true, fromV3: [] };
      n.medal = Math.max(n.medal, r.medal || 0); n.brainStar = n.brainStar || !!r.brainStar; n.plays += r.plays || 0;
      n.finishedOn = [n.finishedOn, r.finishedOn].filter(Boolean).sort().pop() || null;
      n.fromV3.push({ id, bestSteps: r.bestSteps ?? null, medal: r.medal || 0 });
      fresh[to] = n;
    }
    delete L[id]; del.push(['levels', id]);
    if (G[id]) { G[id + '@v3'] = G[id]; put.push(['ghosts', id + '@v3', G[id]]); delete G[id]; del.push(['ghosts', id]); }
  }
  for (const [id, n] of Object.entries(fresh)) { L[id] = n; put.push(['levels', id, n]); }
  return { levels: L, ghosts: G, put, del, changed: true };
}
// v0.7 (A5): the Fox Medal (medal 4, a time-only medal) and the score are gone. medal 4 becomes 3 (gold), the old value is kept as medalV6,
// bestScore is deleted. A medal is never taken away: 4 -> 3 is still gold. Idempotent (a record with medalV6 is left alone).
// Returns { levels, put: [[id, record]] } with only the changed records.
export function migrateV7Levels(levels) {
  const L = { ...levels }, put = [];
  for (const [id, r] of Object.entries(levels || {})) {
    if (!r || typeof r !== 'object' || id.includes('@')) continue;
    if ('medalV6' in r && !('bestScore' in r) && r.medal !== 4) continue;
    const n = { ...r };
    if (!('medalV6' in n)) n.medalV6 = n.medal || 0;
    if (n.medal === 4) n.medal = 3;
    delete n.bestScore;
    L[id] = n; put.push([id, n]);
  }
  return { levels: L, put };
}
// history rows keep their record of a Fox Medal as gold
export const fixHistoryMedal = (h) => (h && h.medal === 4 ? { ...h, medal: 3 } : h);
// Unlock repair, run on every load (v0.4 hotfix). A node counts as done when it has a medal or a finish date (boss wins too).
// 1) every node up to the furthest unlocked or done node is open (no gaps); 2) a done node opens the next one.
// Never removes an unlock. Returns true if it changed anything.
// v0.5a: a record made only because of TEST_UNLOCK_ALL (testOnly) is NOT done: it never opens anything.
export const isDone = (r) => !!(r && !r.testOnly && (r.medal || r.finishedOn));
export function repairUnlocks(sc, levels) {
  if (!Array.isArray(sc.unlocked)) sc.unlocked = ['x2-L1', 'x3-L1'];
  const before = sc.unlocked.join();
  const L = levels || {};
  // v0.9.0 QA fix: x2-L1 and x3-L1 are two independent starting points. Backfill only inside each start's own stretch:
  // x2 stretch = x2-L1 .. x5-boss, x3 stretch = x3-L1 .. rb-boss. A starter that is merely unlocked never opens the stretch before it.
  const s3 = CHAIN.indexOf('x3-L1');
  const open = new Set([...sc.unlocked, 'x2-L1', 'x3-L1']);
  for (const [a, b] of [[0, s3 - 1], [s3, CHAIN.length - 1]]) {
    let far = a;
    for (let i = a; i <= b; i++) {
      const id = CHAIN[i];
      if (isDone(L[id])) far = Math.max(far, i, Math.min(b, i + 1));
      else if (open.has(id) && i !== a) far = Math.max(far, i);
    }
    for (let i = a; i <= far; i++) open.add(CHAIN[i]);
  }
  sc.unlocked = [...CHAIN.filter((id) => open.has(id)), ...sc.unlocked.filter((id) => !CHAIN.includes(id))];
  return sc.unlocked.join() !== before;
}
