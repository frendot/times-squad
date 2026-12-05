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
