import { CONFIG } from './config.js';
// v0.6 Drop B (B8) Squad fuel: acorns fill a bar; fixed amounts open fixed, free looks for the player's animal.
// No random drops, no timers, no money. The bar never goes down (it counts every acorn ever found).
export const LOOKS = [
  { id: 'hat', at: 120 },     // party hat    (v0.7a: all amounts x2, because sparks now give bonus acorns)
  { id: 'tail', at: 300 },    // rainbow tail
  { id: 'glasses', at: 540 }, // star glasses
  { id: 'scarf', at: 840 },   // cozy scarf
  { id: 'crown', at: 1200 },  // little crown
];
export const total = (pd) => (pd && pd.progress && pd.progress.scroller && pd.progress.scroller.acornsTotal) || 0;
// v0.7a: a look the child already opened (it is in progress.fuelGot) stays opened, even if the new amount is higher than their acorns.
export const opened = (n, pd = null) => { const got = (pd && pd.progress && pd.progress.fuelGot) || []; return LOOKS.filter((L) => n >= L.at || got.includes(L.id)).map((L) => L.id); };
// The bar: from the last opened look to the next one. Returns { have, from, to, k (0..1), next (look or null) }.
export function fuelBar(n, pd = null) {
  const open = opened(n, pd), next = LOOKS.find((L) => !open.includes(L.id)) || null, prev = [...LOOKS].reverse().find((L) => open.includes(L.id) && L.at <= n);
  const from = prev ? prev.at : 0, to = next ? next.at : from;
  return { have: n, from, to, next, left: next ? next.at - n : 0, k: next ? Math.max(0, Math.min(1, (n - from) / (to - from))) : 1 };
}
// Looks opened since they were last announced (and marks them announced).
export function newLooks(pd) {
  const p = pd.progress, got = p.fuelGot || (p.fuelGot = []);
  const fresh = opened(total(pd), pd).filter((id) => !got.includes(id));
  for (const id of fresh) { got.push(id); if (!CONFIG.WORLD_MOVES && !(p.wear || (p.wear = [])).includes(id)) p.wear.push(id); } // a new look is put on at once (the child can take it off); v0.9 S1 (Tester C1, PLAN): with WORLD_MOVES nothing is put on by itself
  return fresh;
}
export function toggleWear(pd, id) {
  const p = pd.progress, w = p.wear || (p.wear = []);
  if (!opened(total(pd), pd).includes(id)) return false;
  const i = w.indexOf(id); if (i >= 0) w.splice(i, 1); else w.push(id);
  return w.includes(id);
}
export const wearing = (pd) => ((pd && pd.progress && pd.progress.wear) || []).filter((id) => opened(total(pd), pd).includes(id));
