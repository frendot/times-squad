// v0.7d (Drop D): one maths trick per world. A trick prop stands between the sign and bays 2 and 5 (and 1 in the boss arena).
// It always uses that bay's numbers (the same table as the bay's Fix-it card: cardTable), shows the steps of the trick one by one
// as Fox runs past, and the last step is always '?': a prop never shows the answer. Props are only drawn: no physics, no slowing.
import { strategyCard, cardTable } from './questions.js';
import { worldOf } from './levels.js';
// the trick each world teaches (plan Drop D table); review facts from other tables use their own table's trick
export const WORLD_TRICK = { x2: 'double', x10: 'ten', x5: 'half', x3: 'double1', x4: 'ddouble', x9: 'nine', x6: 'five1', x8: 'double4', x7: 'five2', rb: 'turn' };
const SPLIT_KIND = { 3: 'double1', 4: 'ddouble', 6: 'five1', 8: 'double4', 7: 'five2' };
export const trickKind = (tb, k) => { const sc = strategyCard(tb, k); return sc.kind === 'split' ? SPLIT_KIND[tb] : sc.kind; };
// The prop for a question q in level levelId. mul(a, b) writes a product the way the app does (EN 'x', DE '·').
// Returns { kind, tb, k, steps: [text...] (the last one is '?'), rows: [[rows, cols, part]...] } - rows are the dot/plank groups drawn.
export function trickFor(levelId, q, mul = (a, b) => `${a} x ${b}`) {
  if (!q) return null;
  const tb = cardTable(levelId, q.factId), k = q.a === tb ? q.b : q.a;
  let kind = trickKind(tb, k);
  if (worldOf(levelId) === 'rb' && q.a !== q.b) kind = 'turn';
  const S = {
    one: { steps: ['?'], rows: [[1, tb, 0]] },
    count: { steps: ['?'], rows: [[tb, k, 0]] },
    double: { steps: [`${k}`, `+ ${k}`, '= ?'], rows: [[1, k, 0], [1, k, 1]] },
    // v0.7e: count up in tens and the next one is the answer; from 10 x 5 the middle is '…' but the last 2 tens before the answer are always shown
    ten: { steps: [...(k <= 4 ? Array.from({ length: Math.max(0, k - 1) }, (_, i) => `${10 * (i + 1)}`) : ['10', '…', `${10 * (k - 2)}`, `${10 * (k - 1)}`]), '?'], rows: [[k, 10, 0]] },
    half: { steps: [`${mul(10, k)} = ${10 * k}`, '½ = ?'], rows: [[5, k, 0], [5, k, 1]] },
    double1: { steps: [`${mul(2, k)} = ${2 * k}`, `+ ${k}`, '= ?'], rows: [[2, k, 0], [1, k, 1]] },
    ddouble: { steps: [`${k}`, `${2 * k}`, '?'], rows: [[2, k, 0], [2, k, 1]] },
    nine: { steps: [`${mul(10, k)} = ${10 * k}`, `− ${k}`, '= ?'], rows: [[9, k, 0], [1, k, 2]] },
    five1: { steps: [`${mul(5, k)} = ${5 * k}`, `+ ${k}`, '= ?'], rows: [[5, k, 0], [1, k, 1]] },
    double4: { steps: [`${mul(4, k)} = ${4 * k}`, `${4 * k} + ${4 * k}`, '= ?'], rows: [[4, k, 0], [4, k, 1]] },
    five2: { steps: [`${mul(5, k)} = ${5 * k}`, `+ ${2 * k}`, '= ?'], rows: [[5, k, 0], [2, k, 1]] }, // v0.7e: '+ 2 x k = 2k' did not fit for k >= 7 (the blue dots are the 2 x k)
    turn: { steps: [mul(q.a, q.b), `= ${mul(q.b, q.a)}`, '?'], rows: [] },
  }[kind] || { steps: ['?'], rows: [] };
  return { kind, tb, k, c: q.c, ...S };
}
// Where the props go (used by tools/add-tricks.mjs and tools/make-levels.mjs): before bays 2 and 5 (i = 1 and 4)
// (after the sign, on the running path; 14 T or more before the bay); in the boss arena 1 prop near the start ledge. Pure function of the level JSON.
// v0.7e: the board's box in T (220 x 150 px on 40 px posts, 1 T = 48 px; the boss board is 0.7 x and stands on BOSS_LIFT px longer posts)
export const BOARD = { halfW: 110 / 48, y0: 40 / 48, y1: 190 / 48 }, BOSS_SCALE = 0.7, BOSS_LIFT = 40;
export const boardBox = (p) => (p.boss ? { x0: p.x - BOARD.halfW * BOSS_SCALE, x1: p.x + BOARD.halfW * BOSS_SCALE, y0: (p.y || 0) + (40 + BOSS_LIFT) * BOSS_SCALE / 48, y1: (p.y || 0) + (190 + BOSS_LIFT) * BOSS_SCALE / 48 }
  : { x0: p.x - BOARD.halfW, x1: p.x + BOARD.halfW, y0: (p.y || 0) + BOARD.y0, y1: (p.y || 0) + BOARD.y1 });
// no acorn is drawn over the board (an acorn is about 0.42 x 0.6 T and bobs 0.06 T)
export const acornsClear = (lvl, p) => { const bx = boardBox(p); return !(lvl.acorns || []).some(([ax, ay]) => ax + 0.25 > bx.x0 && ax - 0.25 < bx.x1 && ay + 0.4 > bx.y0 && ay - 0.4 < bx.y1); };
// the steps line ('... = ?') of a level board: 200 px wide, 1.0 - 1.95 T over the ground; it is always kept clear of acorns
export const stepsClear = (lvl, x) => !(lvl.acorns || []).some(([ax, ay]) => Math.abs(ax - x) < 100 / 48 + 0.25 && ay + 0.4 > 1.0 && ay - 0.4 < 1.95);
export const spotOk = (lvl, x) => (lvl.ground || []).some(([a, b, y]) => y === 0 && a <= x - 1.6 && b >= x + 1.6) && !(lvl.solids || []).some(([a, b]) => b > x - 1.6 && a < x + 1.6)
    && !(lvl.movers || []).some((m) => m.x1 > x - 1.6 && m.x0 < x + 1.6) && !(lvl.mushrooms || []).some(([m]) => Math.abs(m - x) < 1.6)
    && !(lvl.monsters || []).some((m) => (m.type === 'pine' ? m.x1 + 2 > x - 1.6 && m.x0 - 2 < x + 1.6 : Math.abs(m.x - x) < 3.6));
export const spotFree = (lvl, x) => acornsClear(lvl, { x }) && spotOk(lvl, x);
export const TRICK_BAYS = [1, 4];
export function trickProps(lvl) {
  if (lvl.kind === 'boss') return [{ boss: true, x: 3.6, y: 5.5 }]; // on the high ledge (the answer stones are below)
  // a free spot on flat ground (no block, mover or mushroom within 1.6 T), searched from 5 T before the bay back towards the sign
  const free = (x) => spotFree(lvl, x);
  return TRICK_BAYS.filter((i) => lvl.bays[i]).map((i) => {
    // 14 T before the bay: Fox passes it while the camera still follows Fox (the camera frames the bay only from 8 T before it)
    const b = lvl.bays[i]; let x = b.x0 - 14;
    let found = false;
    for (let d = 0; d <= 60; d++) { const c = b.x0 - 14 - d * 0.5; if (c < b.sign + 3) break; if (free(c)) { x = c; found = true; break; } }
    // v0.7e: no spot with the whole board clear of acorns (acorn arcs over gaps): then one where no acorn touches the steps line
    if (!found) for (let d = 0; d <= 60; d++) { const c = b.x0 - 14 - d * 0.5; if (c < b.sign + 3) break; if (spotOk(lvl, c) && stepsClear(lvl, c)) { x = c; found = true; break; } }
    // last resort (x4-L2 bay 2: a frog and an acorn arc fill the stretch): up to 11 T before the bay, still with the steps line clear
    if (!found) for (let c = b.x0 - 13.5; c <= b.x0 - 11; c += 0.5) if (spotOk(lvl, c) && stepsClear(lvl, c)) { x = c; break; }
    return { bay: i, x: Math.round(x * 100) / 100 };
  });
}

// v0.7e: the Fix-it card / assist hint lines (the world's trick, plan table EN / DE), pure so tools/trick-chain-test.mjs can check every k.
// t(key, vars) is the app's string function; sc is strategyCard(tb, k) (sc.c may be '?').
export function trickCardLines(sc, t, countSeq) {
  const { t: tb, k, c } = sc;
  if (sc.kind === 'one') return [t('st_one', { k: tb })];
  if (sc.kind === 'double') return [t('st_double', { k }), t('st_sum', { x: k, y: k, c })];
  if (sc.kind === 'ten') return [t('st_ten', { k }), t('st_tens', { k, c })];
  if (sc.kind === 'half') return [t('st_half', { k }), t('st_halfof', { d: sc.d, c })];
  if (sc.kind === 'nine') return [t('st_nine', { k }), t('st_minus', { d: sc.d, k, c })];
  if (sc.kind === 'split' && tb === 4) return [t('st_s4', { k }), t('st_then', { x: 2 * k, c })];
  if (sc.kind === 'split' && [3, 6, 7, 8].includes(tb)) return [t('st_s' + tb, { k }), t('st_sum', { x: sc.sum[0], y: sc.sum[1], c })];
  if (sc.kind === 'split') return [t('st_split', { t: tb, k, p: sc.pq[0], q: sc.pq[1] }), t('st_sum', { x: sc.sum[0], y: sc.sum[1], c })];
  return [t('st_count', { seq: countSeq(tb, k), c })];
}
