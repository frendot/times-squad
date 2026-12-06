// v0.8 W1b: Moon trails. In a world with its own moves (CONFIG.PHYS[world].trail), the acorn jump arcs follow the Moon jump:
// each arc (an acorn trail that rises and comes back to its start height) is stretched about its middle, sx wider and sy higher,
// with the same acorns. Straight lines and single acorns stay. An arc is only stretched if every acorn stays clear of the ground,
// solids, trick boards and bays, and no low acorn (under 1.2 T) hangs over a pit; else a smaller stretch is tried, else it stays plain.
// Pure function of the level JSON (cached per level object).
import { boardBox } from './tricks.js';
const cache = new WeakMap();
export function trailArcs(acorns) { // [[i...]...] index groups of the arcs in the level's acorn list
  const ix = acorns.map((a, i) => i).sort((p, q) => acorns[p][0] - acorns[q][0]);
  const groups = []; let g = [];
  const close = () => { if (g.length >= 4) { const ys = g.map((i) => acorns[i][1]), y0 = ys[0], y1 = ys[ys.length - 1], top = Math.max(...ys); if (Math.abs(y0 - y1) < 0.05 && top > y0 + 0.8) groups.push(g); } g = []; };
  for (const i of ix) {
    if (g.length) { const p = acorns[g[g.length - 1]], a = acorns[i], y0 = acorns[g[0]][1];
      const back = g.length >= 3 && Math.abs(p[1] - y0) < 0.05 && Math.max(...g.map((j) => acorns[j][1])) > y0 + 0.8; // came back down: the arc is over
      if (a[0] - p[0] > 2.1 || back) close(); }
    g.push(i);
  }
  close(); return groups;
}
const onSign = (lvl, x, y) => (lvl.bays || []).some((b) => [b.sign, b.sign + (b.signLate || 0)].some((sx) => Math.abs(x - sx) < 2.1 && y > 1.9 && y < 4.3));
// v0.8 W2b: T.overSign - an arc whose plain acorns already cross a sign board may cross it after the reshape too (x7-L1 bay 4)
export function okSpot(lvl, x, y, o = {}) {
  const onGround = (lvl.ground || []).some(([a, b]) => x >= a - 0.1 && x <= b + 0.1);
  if (y < 1.2 && !onGround) return false; // a low acorn over a pit
  if ((lvl.solids || []).some(([a, b, h, y0 = 0]) => x + 0.25 > a && x - 0.25 < b && y + 0.3 > y0 && y - 0.3 < h)) return false;
  if ((lvl.bays || []).some((b) => x > b.x0 - 1 && x < b.curtain + 1)) return false;
  if (o.signs !== false && onSign(lvl, x, y)) return false; // not on a sign board (the Moon sign stands signLate later)
  if ((lvl.trick || []).some((p) => { const bx = boardBox(p); return x + 0.25 > bx.x0 && x - 0.25 < bx.x1 && y + 0.4 > bx.y0 && y - 0.4 < bx.y1; })) return false;
  if ((lvl.parts || []).some(([px, py]) => Math.hypot(px - x, py - y) < 0.6)) return false;
  return y < 7.5;
}
export function moonAcorns(lvl, T) {
  if (!T) return lvl.acorns || [];
  const hit = cache.get(lvl); if (hit && hit.T === T) return hit.out;
  const src = lvl.acorns || [], out = src.map((a) => a.slice()), info = { arcs: 0, stretched: 0, partial: 0 };
  const arcs = trailArcs(src), span = (g) => [Math.min(...g.map((i) => out[i][0])), Math.max(...g.map((i) => out[i][0]))];
  for (const g of arcs) {
    info.arcs++;
    const xs = g.map((i) => src[i][0]), y0 = src[g[0]][1], x0 = Math.min(...xs), x1 = Math.max(...xs);
    const so = T.overSign && g.some((i) => onSign(lvl, src[i][0], src[i][1])) ? { signs: false } : {};
    const anchors = [...new Set([T.anchor === undefined ? 0.5 : T.anchor, 0.5, 1])]; // W1b: the take-off end first; then the middle, then the landing end (e.g. to keep clear of a sign)
    let done = false;
    for (const f of [1, 0.75, 0.5, 0.25]) {
      const sx = 1 + (T.sx - 1) * f, sy = 1 + (T.sy - 1) * f;
      for (const an of anchors) {
        const mid = x0 + (x1 - x0) * an;
        const np = g.map((i) => [+(mid + (src[i][0] - mid) * sx).toFixed(2), +(y0 + (src[i][1] - y0) * sy).toFixed(2)]);
        const others = out.filter((_, j) => !g.includes(j)); // W1b: arcs must not cross other acorns (keep 0.8 T apart)
        const nx0 = Math.min(...np.map((q) => q[0])), nx1 = Math.max(...np.map((q) => q[0])); // and not cross another arc (x spans 0.5 T apart)
        if (arcs.every((h) => h === g || (([a0, a1]) => nx1 < a0 - 0.5 || nx0 > a1 + 0.5)(span(h))) && np.every(([x, y]) => okSpot(lvl, x, y, so) && others.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= 0.8))) { g.forEach((i, k) => { out[i] = np[k]; }); info.stretched++; if (f < 1 || an !== anchors[0]) info.partial++; done = true; break; }
      }
      if (done) break;
    }
    if (!done) { /* stays plain */ }
  }
  cache.set(lvl, { T, out, info }); out.info = info; return out;
}
