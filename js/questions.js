// Questions for one level play (spec 5): the 8-question plan, distractors, platform positions, powers.
// Everything here uses the seeded run stream. The level layout never depends on the answers.
import { CONFIG } from './config.js';
import { factId, parseFact } from './facts.js';
import { candidates } from './gen.js';
import { rngOn, seedFrom, weighted } from './rng.js';
import { newFact, introduce, firstTry, daysBetween, isDue, addDays } from './learn.js';
import { ORDER, tableOf, isBoss, levelIndex, levelNo } from './levels.js';

// v0.4: each table x2..x10 has its own facts (t x 1 .. t x 10); the Rainbow stage mixes all of them.
export const tableFacts = (t) => [...new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => factId(t, k)))];
export const RAINBOW_FACTS = [...new Set(ORDER.flatMap((t) => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => factId(t, k))))];
export const factsFor = (levelId) => (tableOf(levelId) ? tableFacts(tableOf(levelId)) : RAINBOW_FACTS);
export const questionsFor = (levelId) => (isBoss(levelId) ? 5 : 6);
export const QUESTIONS = new Proxy({}, { get: (_, id) => questionsFor(String(id)) });
const LEVEL_INDEX = new Proxy({}, { get: (_, id) => levelIndex(String(id)) });
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
// v0.6 (B7): a quick restart (Hold R) used to give the same seed, so the same questions on the same platforms. The restart count
// now goes into the seed (0 restarts = the old seed).
export const runSeed = (pid, levelId, playCount, restarts = 0) => seedFrom(hashStr(pid) ^ LEVEL_INDEX[levelId] ^ Math.imul(playCount + 1, 0x9e37) ^ Math.imul(restarts, 0x2c1b3c6d));

function shuffle(rng, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const fact = (pd, id) => pd.facts[id] || newFact(id);
function recentMisses(pd, id, today, days = 14) {
  return (pd.attempts || []).filter((a) => a.factId === id && !a.right && a.firstTry && a.day && daysBetween(a.day, today) <= days).length;
}
// Weak first: lowest box, then most misses in the last 14 days, ties seeded.
function weakOrder(pd, ids, today, rng) {
  const tie = new Map(ids.map((id) => [id, rng()]));
  return ids.slice().sort((p, q) => fact(pd, p).box - fact(pd, q).box || recentMisses(pd, q, today) - recentMisses(pd, p, today) || tie.get(p) - tie.get(q));
}
// No fact twice in a row: swap forward when needed.
function noRepeats(plan) {
  for (let i = 1; i < plan.length; i++) if (plan[i] === plan[i - 1]) {
    const j = plan.findIndex((x, k) => k > i && x !== plan[i] && plan[k - 1] !== x && (k + 1 >= plan.length || plan[k + 1] !== plan[i]));
    if (j > 0) [plan[i], plan[j]] = [plan[j], plan[i]];
  }
  return plan;
}

// The plan. L1: a sure start, then weak first. L2: the facts this player missed in L1 come back (spaced out),
// then facts L1 did not ask, then weak first. Rainbow: all tables, weak first, with missed facts mixed in. Boss: the weakest five.
const strongest = (pd, ids, rng) => { const top = Math.max(...ids.map((id) => fact(pd, id).box)); const best = ids.filter((id) => fact(pd, id).box === top); return best[Math.floor(rng() * best.length)]; };
// v0.5a review: facts from tables earlier in the order (k >= 2), met before. Due ones first (Leitner dueOn), then the
// lowest box, then most recent misses; ties seeded. Returns up to `count` ids not in `skip`.
export function reviewFacts(pd, levelId, today, rng, count, skip = []) {
  const t = tableOf(levelId); if (!t || isBoss(levelId)) return [];
  const at = ORDER.indexOf(t); if (at < CONFIG.REVIEW_FROM) return [];
  const own = new Set(tableFacts(t));
  const pool = [...new Set(ORDER.slice(0, at).flatMap((tt) => [2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => factId(tt, k))))].filter((id) => !own.has(id) && !skip.includes(id));
  const met = pool.filter((id) => fact(pd, id).box >= 1);
  const tie = new Map(pool.map((id) => [id, rng()]));
  const key = (id) => [isDue(fact(pd, id), today) ? 0 : 1, fact(pd, id).box, -recentMisses(pd, id, today), tie.get(id)];
  const cmp = (p, q) => { const a = key(p), b = key(q); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  return (met.length ? met : pool).slice().sort(cmp).slice(0, count);
}
export const REVIEW_SLOTS = { 1: [4], 2: [4, 2] }; // L1: 1 review fact (question 5); L2: 1-2 (questions 5 and 3, if 3 is not a missed fact)
export function makePlan(pd, levelId, today, rng) {
  const plan0 = makePlanCore(pd, levelId, today, rng);
  const t = tableOf(levelId), lv = levelNo(levelId);
  if (!t || isBoss(levelId) || !REVIEW_SLOTS[lv]) return plan0;
  const keep = new Set(plan0.missIds || []), want = lv === 2 && keep.size >= 4 ? 1 : REVIEW_SLOTS[lv].length;
  const slots = [...REVIEW_SLOTS[lv], 5, 3, 1].filter((k, j, arr) => arr.indexOf(k) === j && k < plan0.length && !keep.has(plan0[k])).slice(0, want);
  const rev = reviewFacts(pd, levelId, today, rng, slots.length, plan0);
  const plan = plan0.slice();
  rev.forEach((id, j) => { if (slots[j] < plan.length) plan[slots[j]] = id; });
  return noRepeats(plan);
}
function makePlanCore(pd, levelId, today, rng) {
  const t = tableOf(levelId), n = questionsFor(levelId);
  // v0.5a: t x 1 stops taking a slot once it was answered right on the first try (unless it is a level 1 miss)
  const sc = (pd.progress && pd.progress.scroller) || {};
  const l1m = t ? (sc.l1Missed || {})[t] || [] : [];
  const ids = factsFor(levelId).filter((id) => !(t && !isBoss(levelId) && id === factId(t, 1) && fact(pd, id).firstTryRights > 0 && !l1m.includes(id)));
  const missedL1 = (t ? (sc.l1Missed || {})[t] || [] : Object.values(sc.l1Missed || {}).flat()).filter((id) => ids.includes(id));
  if (isBoss(levelId)) {
    const pri = new Map(ids.map((id) => [id, (missedL1.includes(id) ? 4 : 0) + Math.min(3, recentMisses(pd, id, today)) + (fact(pd, id).box <= 1 ? 2 : 0) + rng()]));
    return noRepeats(ids.slice().sort((p, q) => pri.get(q) - pri.get(p)).slice(0, n));
  }
  const allNew = ids.every((id) => fact(pd, id).box === 0);
  const lv = levelNo(levelId);
  let q1;
  if (allNew) q1 = t === 2 ? factId(2, 2) : t === 10 ? factId(2, 10) : t ? factId(t, 10) : factId(2, 10);
  else q1 = strongest(pd, ids.filter((id) => !missedL1.includes(id) || ids.length <= 1), rng) || strongest(pd, ids, rng);
  const plan = [q1];
  const used = new Set([q1]);
  const weak = weakOrder(pd, ids, today, rng);
  if (t && lv === 2) {
    // L2: missed facts at slots 1, 3, 5 (spaced); then facts L1 never asked; then weak first.
    const miss = shuffle(rng, missedL1.filter((id) => id !== q1));
    const asked = new Set((sc.l1Asked || {})[t] || []);
    const notAsked = weak.filter((id) => !asked.has(id) && !used.has(id) && !miss.includes(id));
    const slots = [1, 3, 5, 2].slice(0, Math.min(miss.length, n - 2)); plan.missSlots = slots; plan.missIds = [...miss]; // slot 4 stays free for a review fact
    const filler = [...notAsked, ...weak.filter((id) => !notAsked.includes(id) && !miss.includes(id) && id !== q1)];
    for (let i = 1; i < n; i++) {
      if (slots.includes(i) && miss.length) { const id = miss.shift(); plan.push(id); used.add(id); continue; }
      const id = filler.find((x) => !used.has(x)) || weak[i % weak.length]; plan.push(id); used.add(id);
    }
    return noRepeats(plan);
  }
  if (levelId === 'rb-L1') return rainbowRamp(pd, ids, n, missedL1, weak, rng);
  if (!t) {
    // Rainbow: up to 2 missed facts, the rest weak first with no table twice in a row where possible.
    const miss = shuffle(rng, missedL1.filter((id) => id !== q1)).slice(0, 2);
    const pool = weak.filter((id) => !used.has(id) && !miss.includes(id));
    for (let i = 1; i < n; i++) {
      if ((i === 2 || i === 4) && miss.length) { const id = miss.shift(); plan.push(id); used.add(id); continue; }
      const prevT = parseFact(plan[plan.length - 1]);
      const j = pool.findIndex((id) => { const f = parseFact(id); return !f.some((x) => prevT.includes(x) && x !== 1); });
      plan.push(pool.splice(j >= 0 ? j : 0, 1)[0]);
    }
    return noRepeats(plan);
  }
  // L1: weak first (new facts are box 0, so they come in), no fact twice.
  for (const id of weak) { if (plan.length >= n) break; if (!used.has(id)) { plan.push(id); used.add(id); } }
  return noRepeats(plan);
}
// v0.4.1 Rainbow level 1 ramps up: a sure start (x2 / x10 / x5 with a small number), then 2 easy facts (tables 2, 10, 5),
// then 2 middle facts (3, 4, 9), then 1 hard fact (6, 7, 8). Up to 2 missed facts may take the middle or hard slots. Seeded.
export const factTier = (id) => Math.min(...parseFact(id).filter((x) => x > 1).map((x) => Math.floor(ORDER.indexOf(x) / 3)));
export const SURE_START = [factId(2, 2), factId(2, 3), factId(2, 5), factId(2, 10), factId(3, 10), factId(5, 2), factId(5, 10), factId(10, 10)].filter((v, i, a) => a.indexOf(v) === i);
const RAMP = [0, 0, 0, 1, 1, 2];
function rainbowRamp(pd, ids, n, missedL1, weak, rng) {
  const sure = SURE_START.filter((id) => ids.includes(id));
  const top = Math.max(...sure.map((id) => fact(pd, id).box)), best = sure.filter((id) => fact(pd, id).box === top);
  const plan = [best[Math.floor(rng() * best.length)]], used = new Set(plan);
  const miss = shuffle(rng, missedL1.filter((id) => !used.has(id))).slice(0, 2);
  for (let i = 1; i < n; i++) {
    const tier = RAMP[Math.min(i, RAMP.length - 1)];
    if (tier >= 1 && (i === 3 || i === 5) && miss.length) { const id = miss.shift(); plan.push(id); used.add(id); continue; }
    const prevT = parseFact(plan[plan.length - 1]);
    const pool = weak.filter((id) => !used.has(id) && !miss.includes(id) && factTier(id) === tier);
    const pick = pool.find((id) => !parseFact(id).some((x) => prevT.includes(x) && x !== 1)) || pool[0] || weak.find((id) => !used.has(id));
    plan.push(pick); used.add(pick);
  }
  return plan;
}
// After a level: remember what L1 asked and missed (first try) so L2 can reuse the misses; L2 clears the ones it got right.
export function recordLevel(sc, levelId, answers) {
  const t = tableOf(levelId); if (!t || isBoss(levelId)) return sc;
  sc.l1Missed = sc.l1Missed || {}; sc.l1Asked = sc.l1Asked || {};
  answers = answers.filter((a) => tableFacts(t).includes(a.q) && !a.again); // v0.6: an 'Again!' answer is not a new first try // v0.5a: review facts from other tables are not this table's misses
  const asked = [...new Set(answers.map((a) => a.q))];
  const missed = [...new Set(answers.filter((a) => !a.first).map((a) => a.q))];
  const rightFirst = new Set(answers.filter((a) => a.first).map((a) => a.q));
  if (levelNo(levelId) === 1) { sc.l1Asked[t] = asked; sc.l1Missed[t] = [...new Set([...(sc.l1Missed[t] || []).filter((id) => !rightFirst.has(id)), ...missed])]; }
  else sc.l1Missed[t] = (sc.l1Missed[t] || []).filter((id) => !rightFirst.has(id) || missed.includes(id));
  return sc;
}

// Distractors (5.4) with even preference and a balanced "answer is biggest / smallest" share.
export function makeChoices(a, b, { rng, prev, recentWrong = [], balance }) {
  const c = a * b;
  let pool = candidates(a, b, prev);
  for (const v of [c + 2, c - 2, c + 4, c + 10]) if (v >= 1 && v <= 100 && v !== c && v !== prev && !pool.some((p) => p.value === v)) pool.push({ value: v, type: 'FALLBACK' });
  const W = { ADJ: 40, OBF: 35, SWP: 15, ADD: 10, FALLBACK: 4 };
  const evenRule = c % 2 === 0;
  const pickOne = (exclude) => {
    const items = pool.filter((p) => !exclude.includes(p.value));
    const rw = items.filter((p) => recentWrong.includes(p.value));
    if (rw.length && rng() < 0.5) return rw[Math.floor(rng() * rw.length)];
    if (evenRule) {
      const ev = items.filter((p) => p.value % 2 === 0), od = items.filter((p) => p.value % 2 !== 0);
      const useEven = ev.length && (!od.length || rng() < 0.75);
      const from = useEven ? ev : od;
      return weighted(rng, from.map((p) => [p, W[p.type]]));
    }
    return weighted(rng, items.map((p) => [p, W[p.type]]));
  };
  // Which shape do we want: answer biggest, smallest, or middle? Keep each near a third.
  const n = balance.n || 0, big = balance.big || 0, small = balance.small || 0;
  const want = big / Math.max(1, n) < 0.3 ? 'big' : small / Math.max(1, n) < 0.3 ? 'small' : null;
  let best = null;
  for (let t = 0; t < 30; t++) {
    const d1 = pickOne([]), d2 = pickOne([d1.value]);
    if (!d1 || !d2 || d1.value === d2.value) continue;
    const shape = c > d1.value && c > d2.value ? 'big' : c < d1.value && c < d2.value ? 'small' : 'mid';
    const tooMany = (shape === 'big' && big / Math.max(1, n) > 0.45) || (shape === 'small' && small / Math.max(1, n) > 0.45);
    if (!best && !tooMany) best = [d1, d2, shape];
    if ((!want || shape === want) && !tooMany) { best = [d1, d2, shape]; break; }
    if (t === 29 && !best) best = [d1, d2, shape];
  }
  balance.n = n + 1; if (best[2] === 'big') balance.big = big + 1; if (best[2] === 'small') balance.small = small + 1;
  return [best[0], best[1]];
}

// Right-answer positions: a bag of 3 left, 3 middle, 2 right (rotated per level), never 3 in a row.
export function positionBag(rng, levelId, n) {
  const li = LEVEL_INDEX[levelId] || 0;
  const counts = n <= 6 ? [2, 2, 2] : [[3, 3, 2], [2, 3, 3], [3, 2, 3]][li % 3];
  let bag = []; counts.forEach((k, p) => { for (let i = 0; i < k; i++) bag.push(p); });
  for (let tries = 0; tries < 50; tries++) {
    const s = shuffle(rng, bag);
    if (!s.some((p, i) => i >= 2 && s[i - 1] === p && s[i - 2] === p)) { bag = s; break; }
  }
  return bag.slice(0, n);
}

// The table a fact is shown under: the level's table, or (Rainbow) the bigger factor.
export const tableFor = (levelId, id) => { const [a, b] = parseFact(id); const t = tableOf(levelId); return t && (a === t || b === t) ? t : Math.max(a, b); };
// v0.5a strategy card (academic review): a derived fact from an easier table, split into dot blocks, plus "turn it around".
// tb = the table this fact is practised in, k = the other number. parts = dot blocks [rows, cols]; minus = rows shown faded.
const SPLIT = { 3: [2, 1], 4: [2, 2], 6: [5, 1], 7: [5, 2], 8: [4, 4] };
export function strategyCard(tb, k) {
  const c = tb * k;
  const turn = k > 1 && k !== tb && ([2, 5, 10].includes(k) || (ORDER.includes(k) && ORDER.indexOf(k) < ORDER.indexOf(tb)));
  let card;
  if (k === 1) card = { kind: 'one', parts: [[1, tb]] };
  else if (tb === 2) card = { kind: 'double', parts: [[1, k], [1, k]], sum: [k, k] };
  else if (tb === 10) card = { kind: 'ten', parts: [[10, k]] };
  else if (tb === 5) card = { kind: 'half', parts: [[5, k]], d: 10 * k };
  else if (tb === 9) card = { kind: 'nine', parts: [[10, k]], minus: 1, d: 10 * k };
  else if (SPLIT[tb]) { const [p, q] = SPLIT[tb]; card = { kind: 'split', parts: [[p, k], [q, k]], pq: [p, q], sum: [p * k, q * k] }; }
  else card = { kind: 'count', parts: [[tb, k]] };
  return { t: tb, k, c, turn, ...card };
}
// The table to explain a fact with: the level's table, or for a review fact the easier factor (earlier in the order).
export function cardTable(levelId, id) {
  const [a, b] = parseFact(id), t = tableOf(levelId);
  if (t && (a === t || b === t)) return t;
  const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
  if (ia < 0) return b; if (ib < 0) return a;
  return ia <= ib ? a : b;
}
export const strategyFor = (t, id) => { const [a, b] = parseFact(id); const k = a === t ? b : a; return { t, k, c: t * k }; };

// The context the simulation talks to. pd is changed in place (learning), and saved by the game.
// opts.restarts: quick restarts of this play (B7: answers in a restarted run never move a fact's box or tier).
// opts.calm: Calm mode (A3: only Calm mode takes a platform away for the assist).
export function makeCtx(pd, levelId, today, playCount, opts = {}) {
  const restarts = opts.restarts || 0, calm = !!opts.calm, boss = isBoss(levelId), ready = !!opts.ready;
  // v0.7b (B1): Ready Today plays on a Level 1 layout with its own plan (opts.plan) and its own seed (day, run count, restarts)
  const run = { rng: ready ? seedFrom(hashStr((pd.pid || 'p') + '|ready|' + today) ^ Math.imul(playCount + 1, 0x9e37) ^ Math.imul(restarts, 0x2c1b3c6d)) : runSeed(pd.pid || 'p', levelId, playCount, restarts) };
  const rng = rngOn(run);
  const plan = ready ? opts.plan.slice() : makePlan(pd, levelId, today, rng);
  const nQ = ready ? plan.length : QUESTIONS[levelId];
  // v0.7c (C1): typed questions go on planned facts in box >= 3 (at plan time): bays 2 and 5 first, then any bay but bay 1 (the sure start).
  // Never in a boss, never in a restarted run, never on an 'Again!' question. Max 2 (Ready Today 3, Calm 1). No RNG is used.
  const typedIds = new Set();
  if (!boss && !restarts) {
    const max = calm ? CONFIG.TYPED_MAX_CALM : ready ? CONFIG.TYPED_MAX_READY : CONFIG.TYPED_MAX;
    const order = [1, 4, ...plan.map((_, i) => i).filter((i) => i !== 1 && i !== 4 && i !== 0)].filter((i) => i < plan.length);
    for (const i of order) { if (typedIds.size >= max) break; if (fact(pd, plan[i]).box >= CONFIG.TYPED_FROM_BOX) typedIds.add(plan[i]); }
  }
  // v0.8 W7 (T F): Hard mode in the worlds of CONFIG.HARD_TYPED (x10 Tropical Island, the 10s: type the number with a 0 on the end; x6 Saturn since W7 rings, x4 Red Canyon since W8 carts) always has one typed
  // question, bay 5, also in a restarted run, so a pure guesser cannot get Hard gold by luck (3 stones x 6 = 1 in 729; a typed one is about 1 in 100 more)
  const hardTyped = !!(opts.hard && !boss && !ready && (CONFIG.HARD_TYPED || []).includes(levelId.split('-')[0]) && plan.length > 4);
  if (hardTyped) typedIds.add(plan[4]);
  const typedUsed = new Set();
  const bag = positionBag(rng, levelId, nQ);
  const balance = {};
  const missedHere = new Set();
  const powers = [];
  let prev = null;
  const seen = {}; // meetings this play (display order rule)
  // v0.6 (A2): every miss comes back in the same level as an extra 'Again!' question, 2 or 3 questions later
  // (the boss: 2 later). Misses near the end come back on the last bay (or at the end of the boss fight).
  const again = [], backs = {}; const ownAsked = new Set(); let bossOwn = 0, againAsked = 0;
  const build = (id, i, w, { again: ag = null } = {}) => {
    const f = fact(pd, id);
    const [x, y] = parseFact(id);
    const tt = ready ? cardTable('', id) : tableFor(levelId, id), other = x === tt ? y : x;
    const met = Math.max(f.attempts || 0, seen[id] || 0);
    seen[id] = (seen[id] || 0) + 1;
    const tFirst = met < 2 || rng() < 0.5; // the table number first for the first 2 meetings
    const a = tFirst ? tt : other, b = tFirst ? other : tt;
    const c = a * b;
    const recentWrong = ag ? [] : (pd.attempts || []).filter((t) => t.factId === id && !t.right && typeof t.chosen === 'number').slice(-3).map((t) => t.chosen);
    let ds = makeChoices(a, b, { rng, prev, recentWrong, balance });
    // an Again question: different wrong numbers from last time (a few seeded tries)
    for (let k = 0; ag && k < 8 && ds.some((d) => ag.vals.includes(d.value)); k++) ds = makeChoices(a, b, { rng, prev: null, recentWrong: [], balance });
    for (let k = 0; ag && k < 24 && ds.every((d) => ag.vals.includes(d.value)); k++) ds = makeChoices(a, b, { rng, prev: null, recentWrong: [], balance }); // small facts: at least one new wrong number
    let pos = boss ? Math.floor(rng() * 3) : bag[i % bag.length];
    if (boss && !ag && run.lastPos && run.lastPos[0] === run.lastPos[1] && pos === run.lastPos[0]) pos = (pos + 1 + Math.floor(rng() * 2)) % 3;
    if (ag) pos = (ag.pos + 1 + Math.floor(rng() * 2)) % 3; // and on a different platform
    run.lastPos = [pos, ...(run.lastPos || [])].slice(0, 2);
    const choices = [null, null, null]; choices[pos] = c;
    const rest = [0, 1, 2].filter((p) => p !== pos); choices[rest[0]] = ds[0].value; choices[rest[1]] = ds[1].value;
    prev = c;
    // assist after repeated misses (helper mode, or a fact missed here that was missed before): the sign shows split dots and
    // a one-line strategy. v0.6: all 3 platforms stay; only in Calm mode the closer lure goes away (2 platforms).
    const assist = !!(f.helper || (missedHere.has(id) && (f.misses || 0) >= 2));
    const drop = assist && calm ? rest.slice().sort((p, q) => Math.abs(choices[p] - c) - Math.abs(choices[q] - c) || p - q)[0] : -1;
    const review = !ready && !!(tableOf(levelId) && !boss && !tableFacts(tableOf(levelId)).includes(id));
    const typed = !ag && typedIds.has(id) && !typedUsed.has(id); if (typed) typedUsed.add(id);
    return { factId: id, a, b, c, choices, correctIndex: pos, distractors: ds.map((d) => ({ value: d.value, type: d.type })),
      dots: f.box === 0 || assist, assist, drop: typed ? -1 : drop, review, ...(typed ? { typed: true } : {}), askStep: w ? w.steps : 0, i, ...(ag ? { again: true } : {}) };
  };
  const askAgain = (item, i, w) => { againAsked++; return build(item.id, i, w, { again: item }); };
  const ctx = {
    plan, missedHere, run, again, restarts, ready, nQ, typedIds, hardTyped,
    // the planned question i (the bay's own question; the boss: the i-th planned question)
    ask(i, w) {
      if (i >= plan.length) plan.push(plan[i % Math.max(1, plan.length)]);
      let id = plan[i];
      if (id === prev && plan.length > i + 1) { [plan[i], plan[i + 1]] = [plan[i + 1], plan[i]]; id = plan[i]; }
      return build(id, i, w);
    },
    // v0.6: what bay i (or boss question number i) asks next: a due Again question first, then the bay's own question,
    // then (last bay / end of the boss) anything still waiting. null = nothing more here.
    next(i, w) {
      const d = again.findIndex((x) => x.due <= i);
      if (d >= 0) return askAgain(again.splice(d, 1)[0], i, w);
      if (boss) { if (bossOwn < nQ) { const q = ctx.ask(bossOwn++, w); q.i = i; return q; } }
      else if (!ownAsked.has(i)) { ownAsked.add(i); return ctx.ask(i, w); }
      if ((boss || i >= nQ - 1) && again.length) return askAgain(again.shift(), i, w);
      return null;
    },
    left: () => again.length + (boss ? nQ - bossOwn : 0),
    total: () => nQ + againAsked + again.length,
    // v0.7c (C2): a typed answer passes { typed: number }; right = the number is the product
    answer(q, idx, { first, w, misses, typed: tv = null }) {
      const right = tv !== null ? tv === q.c : idx === q.correctIndex;
      const f = pd.facts[q.factId] || (pd.facts[q.factId] = newFact(q.factId));
      const repeat = !right && (missedHere.has(q.factId) || misses > 0 || recentMisses(pd, q.factId, today, 14) > 0);
      if (first) {
        // a first try moves the box and the tier, except an Again question (the miss is already counted) and a restarted run (B7)
        // v0.7b (B1): in Ready Today a restart (or a second start after leaving) still counts, but only once per fact per day
        const counts = ready ? !q.again && !(pd.attempts || []).some((x) => x.day === today && x.factId === q.factId && x.firstTry) : !q.again && !restarts;
        const isNew = counts && f.box === 0;
        const key = ready ? `${today}|ready|${playCount}|${restarts}` : `${today}|${levelId}|${playCount}`;
        if (isNew) introduce(f, today, key);
        const lead = boss ? 0 : 5000;
        const timeMs = w ? Math.max(500, ((w.steps - q.askStep) / 60) * 1000 - lead) : 3000;
        if (counts) firstTry(f, { right, timeMs, k: 3, today, key, typed: tv !== null });
        // v0.7a (A3): no fast start. A new fact starts at box 1 and reaches box 2 only with a SECOND right answer from another level
        // play (same day or later), however quick the first one was. (v0.6b had a 'right within 3 s starts at box 2' rule; it rewarded lucky guesses.)
        pd.attempts = [...(pd.attempts || []), { day: today, factId: q.factId, shown: `${q.a} x ${q.b}`, chosen: tv !== null ? tv : q.choices[idx], right, firstTry: counts, ...(tv !== null ? { typed: true } : {}),
          timeMs: Math.round(timeMs), distractors: q.distractors, kind: boss ? 'boss' : 'scroller', ...(ready ? { ready: true } : {}), ...(q.again ? { again: true } : {}), ...(restarts ? { restarted: true } : {}) }].slice(-CONFIG.ATTEMPTS_KEEP);
        if (!right) {
          missedHere.add(q.factId);
          // v0.6: every miss (also a missed Again question) comes back later in this level
          // (at most AGAIN_MAX times per fact per level, so a level always ends; later misses still count in the learning data)
          const due = q.i + (boss ? 2 : rng() < 0.5 ? 2 : 3);
          backs[q.factId] = (backs[q.factId] || 0) + 1;
          if (backs[q.factId] <= CONFIG.AGAIN_MAX) again.push({ id: q.factId, due, pos: q.correctIndex, vals: tv !== null ? [tv] : q.choices.slice() });
        }
      }
      const s = strategyFor(ready ? cardTable('', q.factId) : tableFor(levelId, q.factId), q.factId);
      return { right, repeat, strategy: s };
    },
    powerFor(i) {
      if (!CONFIG.POWER_ON_Q.includes(i + 1)) return null;
      let p = CONFIG.POWERS[Math.floor(rng() * CONFIG.POWERS.length)];
      if (powers.length >= 2 && powers[powers.length - 1] === p && powers[powers.length - 2] === p) p = CONFIG.POWERS.find((x) => x !== p);
      powers.push(p); return p;
    },
  };
  return ctx;
}
function noRepeatsFrom(plan, from) {
  for (let i = Math.max(1, from); i < plan.length; i++) if (plan[i] === plan[i - 1]) {
    const j = plan.findIndex((x, k) => k > i && x !== plan[i] && plan[k - 1] !== x);
    if (j > 0) [plan[i], plan[j]] = [plan[j], plan[i]];
  }
}
// v0.6b (D): counting strategy as the real count: 'Count 7, 14, 21 … 56.' (the first 3 steps, then the answer)
export function countSeq(tb, k) {
  const n = Math.min(k - 1, 3), xs = Array.from({ length: Math.max(1, n) }, (_, i) => tb * (i + 1));
  return xs.join(', ') + (k - 1 > 3 ? ' …' : ',');
}

// ---- v0.7b (B1) Ready Today: the spaced check of facts that are due ----
// Tables the child has met: any table with a played level (Rainbow played = all tables).
export function metTables(pd) {
  const out = new Set();
  for (const [id, r] of Object.entries(pd.levels || {})) if (r && r.plays > 0) { const t = tableOf(id); if (t) out.add(t); else ORDER.forEach((x) => out.add(x)); }
  return out;
}
const sameTable = (p, q) => { const a = parseFact(p).filter((x) => x > 1), b = parseFact(q).filter((x) => x > 1); return a.some((x) => b.includes(x)); };
// Facts with a counting first try today (from pd.attempts).
const triedToday = (pd, today) => new Set((pd.attempts || []).filter((a) => a.day === today && a.firstTry).map((a) => a.factId));
const seenToday = (pd, today) => new Set((pd.attempts || []).filter((a) => a.day === today).map((a) => a.factId));
// No two facts in a row from the same table, if it can be avoided (keeps the given order otherwise).
function spreadTables(ids) {
  const left = ids.slice(), out = [];
  while (left.length) {
    const prev = out[out.length - 1];
    let j = prev ? left.findIndex((id) => !sameTable(prev, id)) : 0; if (j < 0) j = 0;
    out.push(left.splice(j, 1)[0]);
  }
  return out;
}
// readyPlan(pd, today, rng) -> { ids, due, soon } or null (fewer than READY_MIN_DUE due facts: no Ready Today).
// Pool: box >= 1, due, not learned today, no counting first try today, a met table. Order: most overdue first (dueOn), lowest box,
// most first-try misses in 14 days, seeded ties. Up to READY_MAX. 3-5 due: filled with 'soon' facts (box 1-2, due tomorrow, not seen today).
export function readyPlan(pd, today, rng) {
  const met = metTables(pd), tried = triedToday(pd, today), seen = seenToday(pd, today);
  const inMet = (id) => parseFact(id).some((x) => x > 1 && met.has(x)) || (parseFact(id).every((x) => x === 1) && met.size > 0);
  const facts = Object.values(pd.facts || {}).filter((f) => f && f.factId && f.box >= 1 && f.introducedOn !== today && inMet(f.factId));
  const tie = new Map(facts.map((f) => [f.factId, rng()]));
  const due = facts.filter((f) => isDue(f, today) && !tried.has(f.factId))
    .sort((p, q) => (p.dueOn < q.dueOn ? -1 : p.dueOn > q.dueOn ? 1 : 0) || p.box - q.box || recentMisses(pd, q.factId, today) - recentMisses(pd, p.factId, today) || tie.get(p.factId) - tie.get(q.factId))
    .map((f) => f.factId);
  if (due.length < CONFIG.READY_MIN_DUE) return null;
  const pick = due.slice(0, CONFIG.READY_MAX);
  let soon = [];
  if (pick.length < CONFIG.READY_MAX) {
    const tomorrow = addDays(today, 1);
    soon = facts.filter((f) => f.box <= 2 && f.dueOn === tomorrow && !seen.has(f.factId) && !pick.includes(f.factId))
      .sort((p, q) => p.box - q.box || tie.get(p.factId) - tie.get(q.factId)).slice(0, CONFIG.READY_MAX - pick.length).map((f) => f.factId);
  }
  return { ids: spreadTables([...pick, ...soon]), due: pick, soon };
}
// The layout for Ready Today: the Level 1 of a finished world, newest first, one per day (cycling).
export function readyLayout(pd, today) {
  const done = ['x2', 'x10', 'x5', 'x3', 'x4', 'x9', 'x6', 'x8', 'x7', 'rb'].map((w) => w + '-L1').filter((id) => pd.levels && pd.levels[id] && pd.levels[id].plays > 0).reverse();
  if (!done.length) return 'x2-L1';
  const n = Math.round(Date.parse(today + 'T12:00:00Z') / 86400000);
  return done[((n % done.length) + done.length) % done.length];
}
// v0.7b (B2): today's Ready Today list, fixed for the day once picked (leaving halfway and starting again keeps the same facts;
// the seed changes with the restart count). null = no Ready Today now (not enough due facts, or already finished today).
export function readyToday(pd, today) {
  const p = pd.progress || {};
  if (p.readyDoneOn === today) return null;
  if (p.readyPlan && p.readyPlan.day === today) return p.readyPlan;
  const r = readyPlan(pd, today, rngOn({ rng: seedFrom(hashStr((pd.pid || 'p') + '|readyplan|' + today)) }));
  return r ? { day: today, ...r } : null;
}
