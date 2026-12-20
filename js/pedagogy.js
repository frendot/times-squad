// Milestone C (v1.2.0-c): Pedagogy & Learning Modes — PEDAGOGY.md + SPEC.md §5
// Missing-factor bridge, Flip Portal (Umkehr-Portal), Daily Ops (Tages-Mission), Codebreaker (Code-Knacker).
import { CONFIG } from './config.js';
import { factId, parseFact } from './facts.js';
import { ORDER, WORLD_IDS, CHAIN, tableOf, isBoss, levelNo, worldOf } from './levels.js';
import { isDone, canPlay, testAll } from './player.js';
import { newFact, newCard, parseCardId, daysBetween, isDue } from './learn.js';
import { rngOn, seedFrom } from './rng.js';
import { readyToday, hashStr, tableFacts, RAINBOW_FACTS } from './questions.js';

// ---- Flip Portal (Umkehr-Portal) ----
export const INV_IDS = [...ORDER.map((t) => `x${t}-inv`), 'rb-inv'];
export const isInv = (id) => typeof id === 'string' && /^(x\d+|rb)-inv$/.test(id);
export const invTableOf = (id) => { const m = /^x(\d+)-inv$/.exec(String(id || '')); return m ? +m[1] : null; };
export const invLayoutId = (id) => (id === 'rb-inv' ? 'rb-L1' : String(id).replace('-inv', '-L1'));
export const invWorldOf = (id) => String(id || '').split('-')[0];

// ---- Missing-factor bridge (PEDAGOGY.md §2.2 & §1.2) ----
// Opens for table t once x<t>-boss is done.
export function mfOpenForTable(pd, t) {
  if (!t || !pd) return false;
  if (testAll()) return true;
  return isDone(pd.levels && pd.levels[`x${t}-boss`]);
}
// Number of distinct family factIds of table t with >= 1 first-try right on mr: or ml:.
export function mfBridgeCount(pd, t) {
  if (!t || !pd || !pd.cards) return 0;
  const fams = new Set();
  const tf = new Set(tableFacts(t));
  for (const [cid, c] of Object.entries(pd.cards)) {
    if (!c || !(c.firstTryRights > 0)) continue;
    if (!cid.startsWith('mr:') && !cid.startsWith('ml:')) continue;
    const fam = c.family || cid.slice(3);
    if (tf.has(fam)) fams.add(fam);
  }
  return fams.size;
}
// Left-blank (? · t = c) unlocks on next play after >= 2 first-try rights on right-blank cards of table t.
export function mfLeftUnlocked(pd, t) {
  if (!t || !pd || !pd.cards) return false;
  const tf = new Set(tableFacts(t));
  let rights = 0;
  for (const [cid, c] of Object.entries(pd.cards)) {
    if (!cid.startsWith('mr:') || !c) continue;
    const fam = c.family || cid.slice(3);
    if (tf.has(fam)) rights += c.firstTryRights || 0;
  }
  return rights >= CONFIG.MF_LEFT_AFTER;
}
// Flip Portal x<t>-inv opens when x<t>-boss is done AND missing-factor bridge >= 4.
// Rainbow Flip Portal rb-inv opens when rb-boss is done AND >= 5 table Flip Portals are done.
export function invUnlocked(pd, invId) {
  if (!pd || !isInv(invId)) return false;
  if (testAll()) return true;
  if (invId === 'rb-inv') {
    if (!isDone(pd.levels && pd.levels['rb-boss'])) return false;
    const doneCount = ORDER.filter((t) => isDone(pd.levels && pd.levels[`x${t}-inv`])).length;
    return doneCount >= 5;
  }
  const t = invTableOf(invId);
  if (!t) return false;
  return isDone(pd.levels && pd.levels[`x${t}-boss`]) && mfBridgeCount(pd, t) >= CONFIG.INV_BRIDGE_COUNT;
}
// Distinct division mastery tier for a fact family on the Times Map (PEDAGOGY.md §1.4).
const TIER_ORD = ['grey', 'bronze', 'silver', 'gold'];
export function invTierForFamily(pd, famId) {
  if (!pd || !pd.cards) return null;
  let best = null;
  for (const [cid, c] of Object.entries(pd.cards)) {
    if (!cid.startsWith('d:') || !c || c.family !== famId || !(c.attempts > 0)) continue;
    const ti = c.tier || 'grey';
    if (!best || TIER_ORD.indexOf(ti) > TIER_ORD.indexOf(best)) best = ti;
  }
  return best;
}

// ---- Codebreaker / Code-Knacker (PEDAGOGY.md §4) ----
function cardRecord(pd, cardId) {
  if (!pd) return newFact(cardId);
  if (cardId.startsWith('d:') || cardId.startsWith('mr:') || cardId.startsWith('ml:')) {
    return (pd.cards && pd.cards[cardId]) || newCard(cardId);
  }
  return (pd.facts && pd.facts[cardId]) || newFact(cardId);
}
function cardRecentMisses(pd, cardId, today, days = 14) {
  return (pd.attempts || []).filter((a) => (a.cardId || a.factId) === cardId && !a.right && a.firstTry && a.day && daysBetween(a.day, today) <= days).length;
}
export function knackDayUsed(pd, today) {
  const p = pd.progress || {};
  const kd = p.knackDay || { day: '', ids: [] };
  return kd.day === today && Array.isArray(kd.ids) ? kd.ids : [];
}
export function markKnackDayUsed(pd, cardId, today) {
  const p = pd.progress || (pd.progress = {});
  if (!p.knackDay || p.knackDay.day !== today) p.knackDay = { day: today, ids: [] };
  if (!p.knackDay.ids.includes(cardId)) p.knackDay.ids.push(cardId);
}
// Enters pool on a first-try miss on a planned question (never Again, never restarted) if box <= 2 OR >= 2 misses in 14 days.
export function recordKnackMiss(pd, cardId, box, today) {
  if (!pd || !cardId) return false;
  const p = pd.progress || (pd.progress = {});
  p.knack = p.knack || {};
  const rec = p.knack[cardId];
  const misses14 = cardRecentMisses(pd, cardId, today, 14);
  if (box <= 2 || misses14 >= 2) {
    if (!rec || rec.state === 'graduated') {
      p.knack[cardId] = { enteredOn: today, crackedDays: [], state: 'open' };
      return true;
    }
  }
  return false;
}
// First-try right cracks a pool card. Cracked on 2 different days -> graduated (leaves pool).
export function recordKnackCrack(pd, cardId, today) {
  const p = pd && pd.progress;
  if (!p || !p.knack || !p.knack[cardId]) return null;
  const rec = p.knack[cardId];
  if (rec.state === 'graduated') return null;
  rec.crackedDays = Array.isArray(rec.crackedDays) ? rec.crackedDays : [];
  if (!rec.crackedDays.includes(today)) rec.crackedDays.push(today);
  if (rec.crackedDays.length >= CONFIG.KNACK_GRAD_DAYS) {
    rec.state = 'graduated';
    return 'graduated';
  }
  rec.state = 'cracked';
  return 'cracked';
}
// Open/cracked pool cards sorted by: lowest box, most 14-day misses, oldest entry.
export function openKnacks(pd, today) {
  const kn = (pd && pd.progress && pd.progress.knack) || {};
  return Object.entries(kn)
    .filter(([, r]) => r && r.state !== 'graduated')
    .sort(([idA, a], [idB, b]) =>
      (cardRecord(pd, idA).box || 0) - (cardRecord(pd, idB).box || 0) ||
      cardRecentMisses(pd, idB, today) - cardRecentMisses(pd, idA, today) ||
      String(a.enteredOn || '').localeCompare(String(b.enteredOn || '')) ||
      idA.localeCompare(idB)
    )
    .map(([id]) => id);
}
export function knackAvailable(pd, today) {
  const open = openKnacks(pd, today);
  if (open.length < CONFIG.KNACK_MIN_POOL) return false;
  const used = knackDayUsed(pd, today);
  const avail = open.filter((id) => !used.includes(id) || used.length < CONFIG.KNACK_DAY_CAP);
  return avail.length >= CONFIG.KNACK_MIN_POOL && (used.length < CONFIG.KNACK_DAY_CAP || open.some((id) => used.includes(id)));
}
// 4-question Codebreaker plan: [Known, Knack1, Known, Knack2].
// Respects daily cap of 3 different knacks/day across the whole game.
export function knackPlan(pd, today, rng) {
  const open = openKnacks(pd, today);
  const used = knackDayUsed(pd, today);
  const remainingCap = Math.max(0, CONFIG.KNACK_DAY_CAP - used.length);
  const chosenKnacks = [];
  // Prefer fresh knacks up to daily cap, then already-used-today open knacks so a session can always run if pool >= 2
  for (const id of open) {
    if (chosenKnacks.length >= 2) break;
    if (used.includes(id)) continue;
    if (chosenKnacks.length < remainingCap) chosenKnacks.push(id);
  }
  for (const id of open) {
    if (chosenKnacks.length >= 2) break;
    if (!chosenKnacks.includes(id)) chosenKnacks.push(id);
  }
  if (chosenKnacks.length < 2) return null;
  const knackFams = new Set(chosenKnacks.map((cid) => (parseCardId(cid) || {}).family || cid));
  // Known confidence builders: box >= 3 multiplication facts, fallback to strongest met facts, fallback to x2 starters
  const allFacts = Object.values(pd.facts || {}).filter((f) => f && f.factId && !knackFams.has(f.factId));
  let knownPool = allFacts.filter((f) => f.box >= 3).sort((a, b) => b.box - a.box || rng() - 0.5).map((f) => f.factId);
  if (knownPool.length < 2) {
    const more = allFacts.filter((f) => !knownPool.includes(f.factId)).sort((a, b) => b.box - a.box || rng() - 0.5).map((f) => f.factId);
    knownPool = [...knownPool, ...more];
  }
  for (const fb of ['2x2', '2x5', '2x3', '2x4', '3x2', '5x2']) {
    if (knownPool.length >= 2) break;
    if (!knownPool.includes(fb) && !knackFams.has(fb)) knownPool.push(fb);
  }
  const k1 = knownPool[0] || '2x2', k2 = knownPool[1] || '2x5';
  return {
    items: [
      { cardId: k1, isKnack: false },
      { cardId: chosenKnacks[0], isKnack: true },
      { cardId: k2, isKnack: false },
      { cardId: chosenKnacks[1], isKnack: true },
    ],
    knackIds: chosenKnacks,
  };
}

// ---- Daily Ops / Tages-Mission (PEDAGOGY.md §3) ----
export function recordDayPlayed(pd, today) {
  if (!pd || !today) return;
  const p = pd.progress || (pd.progress = {});
  p.daysPlayed = Array.isArray(p.daysPlayed) ? p.daysPlayed : [];
  if (!p.daysPlayed.includes(today)) {
    p.daysPlayed = [...p.daysPlayed, today].sort().slice(-CONFIG.DAYS_PLAYED_KEEP);
  }
}
function isAllDone(pd) {
  return CHAIN.every((id) => isDone(pd.levels && pd.levels[id]));
}
function slot1Candidates(pd, today) {
  const sc = (pd.progress && pd.progress.scroller) || { unlocked: ['x2-L1', 'x3-L1'] };
  const out = [];
  const rt = readyToday(pd, today);
  if (rt) out.push({ kind: 'ready', id: 'ready', labelKey: 'ready_short' });
  // Earliest done table in ORDER that has due or weak (box 1-2) facts, preferring L1
  const weakTables = ORDER.filter((t) => {
    const l1 = `x${t}-L1`, l2 = `x${t}-L2`;
    const hasDone = isDone(pd.levels && pd.levels[l1]) || isDone(pd.levels && pd.levels[l2]);
    if (!hasDone) return false;
    return tableFacts(t).some((fid) => { const f = pd.facts && pd.facts[fid]; return f && (f.box <= 2 || isDue(f, today)); });
  });
  for (const t of weakTables) {
    const id = isDone(pd.levels && pd.levels[`x${t}-L1`]) ? `x${t}-L1` : `x${t}-L2`;
    if (canPlay(sc, id) && !out.some((x) => x.id === id)) out.push({ kind: 'level', id });
  }
  // Any done L1 in ORDER
  for (const t of ORDER) {
    const id = `x${t}-L1`;
    if (isDone(pd.levels && pd.levels[id]) && canPlay(sc, id) && !out.some((x) => x.id === id)) out.push({ kind: 'level', id });
  }
  if (!out.some((x) => x.id === 'x2-L1')) out.push({ kind: 'level', id: 'x2-L1' });
  if (!out.some((x) => x.id === 'x3-L1') && canPlay(sc, 'x3-L1')) out.push({ kind: 'level', id: 'x3-L1' });
  return out;
}
function slot2Candidates(pd, today, usedIds) {
  const sc = (pd.progress && pd.progress.scroller) || { unlocked: ['x2-L1', 'x3-L1'] };
  const out = [];
  if (isAllDone(pd)) {
    // Late game: Rainbow level with weakest facts, or rb-inv if open
    if (invUnlocked(pd, 'rb-inv')) out.push({ kind: 'inv', id: 'rb-inv' });
    for (const id of ['rb-L1', 'rb-L2', 'rb-boss']) if (canPlay(sc, id)) out.push({ kind: 'level', id });
    return out;
  }
  // First unlocked undone node in CHAIN (respecting starter stretch if played)
  for (const id of CHAIN) {
    if (canPlay(sc, id) && !isDone(pd.levels && pd.levels[id])) {
      out.push({ kind: 'level', id });
    }
  }
  // Day 1: if x2-L1 is in slot 1, prefer x3-L1 in slot 2
  if (usedIds.has('x2-L1') && out.length > 1 && out[0].id === 'x2-L1') {
    const i3 = out.findIndex((x) => x.id === 'x3-L1');
    if (i3 > 0) { const [m] = out.splice(i3, 1); out.unshift(m); }
  }
  if (!out.length) out.push({ kind: 'level', id: canPlay(sc, 'x3-L1') && !usedIds.has('x3-L1') ? 'x3-L1' : 'x2-L1' });
  return out;
}
function slot3Candidates(pd, today, usedIds, slot2) {
  const sc = (pd.progress && pd.progress.scroller) || { unlocked: ['x2-L1', 'x3-L1'] };
  const out = [];
  // 1. Codebreaker if pool >= 2
  if (knackAvailable(pd, today)) out.push({ kind: 'knack', id: 'knack' });
  // 2. Newest open Flip Portal not yet finished with gold
  const openInvs = [...INV_IDS].reverse().filter((id) => invUnlocked(pd, id));
  for (const id of openInvs) {
    const r = pd.levels && pd.levels[id];
    if (!r || (r.medal || 0) < 3) out.push({ kind: 'inv', id });
  }
  // 3. Level 2 replay of newest done table that has missing factors open
  for (const t of [...ORDER].reverse()) {
    const l2 = `x${t}-L2`;
    if (mfOpenForTable(pd, t) && canPlay(sc, l2) && !usedIds.has(l2)) out.push({ kind: 'mf', id: l2 });
  }
  // 4. Late game: any open Flip Portal (weakest division cards)
  for (const id of openInvs) if (!out.some((x) => x.id === id)) out.push({ kind: 'inv', id });
  // 5. Rainbow if open
  for (const id of ['rb-L1', 'rb-L2']) if (canPlay(sc, id) && !usedIds.has(id) && !out.some((x) => x.id === id)) out.push({ kind: 'level', id });
  // 6. Next open level after slot 2, or Day 1 fallback (x2-L2 if open, else x3-L1 / x2-L1 replay)
  const s2Idx = slot2 ? CHAIN.indexOf(slot2.id) : -1;
  for (let i = Math.max(0, s2Idx + 1); i < CHAIN.length; i++) {
    const id = CHAIN[i];
    if (canPlay(sc, id) && !usedIds.has(id) && !out.some((x) => x.id === id)) out.push({ kind: 'level', id });
  }
  for (const fb of ['x2-L2', 'x3-L1', 'x2-L1']) {
    if (canPlay(sc, fb) && !out.some((x) => x.id === fb)) out.push({ kind: 'level', id: fb });
  }
  // v1.2.0-c QA P2-2: Day-1 fresh save (only x2-L1, x3-L1 open) -> alternate, so Slot 3 is x2-L1 after Slot 2 x3-L1 (never x3-L1 twice in a row)
  const prev = slot2 && slot2.id;
  if (prev && out.length && out.every((x) => usedIds.has(x.id))) {
    const altId = prev === 'x3-L1' ? 'x2-L1' : 'x3-L1';
    if (canPlay(sc, altId) && altId !== prev && !out.some((x) => x.id === altId)) out.unshift({ kind: 'level', id: altId });
  }
  return out;
}
export function dailyOps(pd, today) {
  const p = pd.progress || (pd.progress = {});
  if (p.mission && p.mission.day === today && Array.isArray(p.mission.slots) && p.mission.slots.length === 3) {
    return p.mission;
  }
  const used = new Set();
  const pick = (cands) => {
    const fresh = cands.find((c) => !used.has(c.id)) || cands[0];
    if (fresh) used.add(fresh.id);
    return fresh;
  };
  const s1 = pick(slot1Candidates(pd, today));
  const s2 = pick(slot2Candidates(pd, today, used));
  // v1.2.0-c QA P2-2: if every Slot 3 choice is already used, repeat Slot 1's level rather than Slot 2's (no back-to-back identical slots)
  const c3 = slot3Candidates(pd, today, used, s2);
  const s3 = c3.find((c) => !used.has(c.id)) || (s2 && c3.find((c) => c.id !== s2.id)) || c3[0];
  if (s3) used.add(s3.id);
  p.mission = {
    day: today,
    slots: [s1, s2, s3],
    done: [false, false, false],
    swaps: [false, false, false],
    stickerGiven: false,
  };
  return p.mission;
}
export function swapDailySlot(pd, today, idx) {
  const m = dailyOps(pd, today);
  if (idx < 0 || idx > 2 || m.done[idx] || m.swaps[idx]) return false;
  const cur = m.slots[idx];
  const used = new Set(m.slots.map((s) => s.id));
  const cands = idx === 0 ? slot1Candidates(pd, today) : idx === 1 ? slot2Candidates(pd, today, used) : slot3Candidates(pd, today, used, m.slots[1]);
  // v1.2.0-c QA P2-2: a swap never makes a slot identical to the slot right before or after it, if any other choice exists
  const nb = new Set([m.slots[idx - 1] && m.slots[idx - 1].id, m.slots[idx + 1] && m.slots[idx + 1].id].filter(Boolean));
  const alt = cands.find((c) => c.id !== cur.id && !used.has(c.id) && !nb.has(c.id)) || cands.find((c) => c.id !== cur.id && !nb.has(c.id))
    || cands.find((c) => c.id !== cur.id && !used.has(c.id)) || cands.find((c) => c.id !== cur.id);
  if (!alt) return false;
  m.slots[idx] = alt;
  m.swaps[idx] = true;
  return true;
}
export function completeDailySlot(pd, today, idx) {
  const m = dailyOps(pd, today);
  if (idx >= 0 && idx <= 2) m.done[idx] = true;
  recordDayPlayed(pd, today);
  let newSticker = false;
  if (m.done.every(Boolean) && !m.stickerGiven) {
    m.stickerGiven = true;
    const p = pd.progress;
    p.stickers = Array.isArray(p.stickers) ? p.stickers : [];
    const sid = `mission:${today}`;
    if (!p.stickers.includes(sid)) { p.stickers.push(sid); newSticker = true; }
  }
  return { allDone: m.done.every(Boolean), newSticker };
}
