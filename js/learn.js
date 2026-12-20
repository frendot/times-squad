// Spaced repetition boxes, mastery tiers and helper mode (spec 7.2, 7.3, 7.6). Pure functions on a fact record.
import { CONFIG } from './config.js';
import { parseFact } from './facts.js';

export const TIERS = ['grey', 'bronze', 'silver', 'gold'];
const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const daysBetween = (a, b) => {
  const f = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((f(b) - f(a)) / 86400000);
};
export const maxDay = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

export function newFact(id) {
  const [a, b] = parseFact(id);
  return { factId: id, a, b, box: 0, tier: 'grey', introducedOn: null, lastPromotedOn: null, dueOn: null,
    firstTryRightDays: [], lastFirstTryTimesMs: [], rightOn3Gate: false, recentResults: [], helper: false,
    attempts: 0, firstTryRights: 0, misses: 0 };
}
export function introduce(f, today, key = null) {
  f.box = 1; f.introducedOn = today; f.lastPromotedOn = today; f.dueOn = today;
  if (key) f.introKey = key; // v0.7a (A3): which level play introduced it ('day|level|play'); box 2 needs a right answer from ANOTHER play
}
// v0.7a (A3): saves from v0.6b / v0.6.1 may hold facts that jumped to box 2 on one quick right answer (fastStart). When that fact has had
// only that one right answer, it goes back to box 1 and is due today; the next right answer (any later play) moves it up. Idempotent:
// the flag is removed on every fact. Returns the ids that changed.
export function undoFastStart(facts, today) {
  const out = [];
  for (const f of Object.values(facts || {})) {
    if (!f || !('fastStart' in f)) continue;
    if (f.fastStart === true && f.box === 2 && (f.firstTryRights || 0) <= 1) { f.box = 1; f.dueOn = today; f.introKey = 'migrated'; }
    delete f.fastStart; out.push(f.factId);
  }
  return out;
}
export const isDue = (f, today) => f.box >= 1 && f.dueOn && f.dueOn <= today;
const median = (xs) => { const s = xs.slice().sort((p, q) => p - q); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
export function tierFor(f) {
  const days = f.firstTryRightDays.length;
  if (days >= CONFIG.GOLD_DAYS && f.lastFirstTryTimesMs.length >= 3 && median(f.lastFirstTryTimesMs.slice(-3)) <= CONFIG.GOLD_MEDIAN_MS && f.rightOn3Gate && !f.helper) return 'gold';
  if (days >= CONFIG.SILVER_DAYS) return 'silver';
  if (days >= 1) return 'bronze';
  return 'grey';
}
const raise = (f) => { const t = tierFor(f); if (TIERS.indexOf(t) > TIERS.indexOf(f.tier)) { const old = f.tier; f.tier = t; return old; } return null; };
function helperAfter(f, firstTryRight) {
  f.recentResults = [...f.recentResults, firstTryRight].slice(-5);
  if (!f.helper && f.recentResults.filter((x) => !x).length >= 2) f.helper = true;
  else if (f.helper && f.recentResults.length >= 2 && f.recentResults.slice(-2).every(Boolean)) f.helper = false;
}
// A first try on a normal or boss gate. Returns { tierUp: oldTier|null }.
export function firstTry(f, { right, timeMs, k, today, key = null, typed = false }) {
  f.attempts++;
  helperAfter(f, right);
  if (right) {
    f.firstTryRights++;
    // v0.7a (A3): 1 -> 2 on a right answer from a DIFFERENT level play than the one that introduced the fact (same day or later);
    // every other step keeps the one-promotion-per-day gate
    // v0.7c (C3): from box 3 up a promotion needs a TYPED first-try right; a picked right keeps the box and comes back tomorrow (typed)
    if (f.box >= 3 && !typed) f.dueOn = addDays(today, 1);
    else if (today > (f.lastPromotedOn || '') || (f.box === 1 && f.introKey && key && f.introKey !== key)) {
      f.box = Math.min(5, f.box + 1); f.lastPromotedOn = today; f.dueOn = addDays(today, CONFIG.BOX_INTERVAL_DAYS[f.box]);
    }
    if (!f.firstTryRightDays.includes(today)) f.firstTryRightDays = [...f.firstTryRightDays, today].slice(-10);
    f.lastFirstTryTimesMs = [...f.lastFirstTryTimesMs, Math.max(0, Math.round(timeMs))].slice(-3);
    if (k === 3) f.rightOn3Gate = true;
  } else {
    f.misses++;
    f.box = Math.max(1, f.box - 1); f.dueOn = today;
  }
  return { tierUp: raise(f) };
}

// ---- v1.2.0-c Milestone C: pd.cards Leitner records (d:<c>:<b>, mr:<factId>, ml:<factId>) ----
export function parseCardId(cardId) {
  const s = String(cardId || '');
  if (s.startsWith('d:')) {
    const [, cs, bs] = s.split(':');
    const c = Number(cs), b = Number(bs);
    if (!Number.isInteger(c) || !Number.isInteger(b) || b < 1 || c < 1 || c % b !== 0) return null;
    const k = c / b;
    const fam = b <= k ? `${b}x${k}` : `${k}x${b}`;
    return { kind: 'div', cardId: s, family: fam, dividend: c, divisor: b, answer: k, a: b, b: k, c };
  }
  if (s.startsWith('mr:') || s.startsWith('ml:')) {
    const kind = s.slice(0, 2);
    const fam = s.slice(3);
    const [a, b] = fam.split('x').map(Number);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) return null;
    return { kind, cardId: s, family: fam, a, b, c: a * b };
  }
  const [a, b] = s.split('x').map(Number);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) return null;
  const fam = a <= b ? `${a}x${b}` : `${b}x${a}`;
  return { kind: 'mul', cardId: fam, family: fam, a, b, c: a * b, answer: a * b };
}
export function newCard(cardId, family = null) {
  const parsed = parseCardId(cardId);
  const fam = family || (parsed ? parsed.family : cardId);
  return { ...newFact(cardId), cardId, family: fam, familySeenOn: null };
}
// Cross-family Leitner update (PEDAGOGY.md §1.4):
// - A first-try answer moves ONLY its own card.
// - A first-try miss on d:, mr:, or ml: marks pd.facts[family] due today WITHOUT dropping its box.
// - A first-try right on d: NEVER promotes pd.facts[family]; sets familySeenOn = today.
// - A first-try miss on a box 4-5 multiplication card marks its family division cards due today (no box drop).
export function firstTryCard(pd, cardId, family, opts) {
  pd.cards = pd.cards || {};
  const c = pd.cards[cardId] || (pd.cards[cardId] = newCard(cardId, family));
  const res = firstTry(c, opts);
  const famId = c.family || family;
  const fam = pd.facts && pd.facts[famId];
  if (!opts.right) {
    if (fam && fam.box > 0 && !isDue(fam, opts.today)) fam.dueOn = opts.today;
  } else if (cardId.startsWith('d:')) {
    c.familySeenOn = opts.today;
    if (fam) fam.familySeenOn = opts.today;
  }
  return res;
}
export function onMulMissFamily(pd, factId, boxBefore, today) {
  if (boxBefore < 4 || !pd.cards) return [];
  const touched = [];
  for (const [cid, c] of Object.entries(pd.cards)) {
    if (cid.startsWith('d:') && c && c.family === factId && c.box > 0 && !isDue(c, today)) {
      c.dueOn = today;
      touched.push(cid);
    }
  }
  return touched;
}
