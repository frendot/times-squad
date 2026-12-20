// v1.1 Milestone B: Cosmetic Gear Locker (Shards, Brain Stars, Rainbow clear, Pro-Mode Golds).
// 100% cosmetic — zero math hints, zero speed boosts, zero randomness, zero loot boxes.
// Preserves all v0.9.0 / v1.0.0-a fuel.js acorn looks without data loss.

export const GEAR_TABS = ['trails', 'visors', 'tints', 'emotes', 'proflex', 'acorns'];

export const TRAILS = [
  { id: 'cyan', slot: 'trail',      rule: { kind: 'starter' },              color: '#37e6ff' },
  { id: 'comet', slot: 'trail',     rule: { kind: 'shards', n: 4 },         color: '#ffe680' },
  { id: 'frost', slot: 'trail',     rule: { kind: 'shards', n: 8 },         color: '#8ee8ff' },
  { id: 'magma', slot: 'trail',     rule: { kind: 'shards', n: 12 },        color: '#ff6a2b' },
  { id: 'neon', slot: 'trail',      rule: { kind: 'shards', n: 16 },        color: '#ff4fd8' },
  { id: 'rainbow', slot: 'trail',   rule: { kind: 'rainbow' },              color: '#ff6fa8' },
  { id: 'lightning', slot: 'trail', rule: { kind: 'proGolds', n: 3 },       color: '#fff2a6', pro: true },
];

export const VISORS = [
  { id: 'shades', slot: 'visor',    rule: { kind: 'shards', n: 3 } },
  { id: 'monocle', slot: 'visor',   rule: { kind: 'shards', n: 7 } },
  { id: 'goggles', slot: 'visor',   rule: { kind: 'shards', n: 11 } },
  { id: 'holocrown', slot: 'visor', rule: { kind: 'shards', n: 15 } },
  { id: 'storm', slot: 'visor',     rule: { kind: 'shards', n: 20 } },
  { id: 'overclock', slot: 'visor', rule: { kind: 'proGolds', n: 5 },       pro: true },
];

export const TINTS = [
  { id: 'carbon', slot: 'tint',    rule: { kind: 'shards', n: 5 },         main: '#1f2430', glow: '#f2f6ff' },
  { id: 'hazard', slot: 'tint',    rule: { kind: 'shards', n: 9 },         main: '#ff7b1a', glow: '#ffd23f' },
  { id: 'chrome', slot: 'tint',    rule: { kind: 'shards', n: 14 },        main: '#b8d4ec', glow: '#ffffff' },
  { id: 'plasma', slot: 'tint',    rule: { kind: 'shards', n: 18 },        main: '#5928b8', glow: '#c97bff' },
];

export const EMOTES = [
  { id: 'signature', slot: 'emote', rule: { kind: 'starter' } },
  { id: 'micdrop', slot: 'emote',   rule: { kind: 'shards', n: 6 } },
  { id: 'backflip', slot: 'emote',  rule: { kind: 'shards', n: 12 } },
  { id: 'highfive', slot: 'emote',  rule: { kind: 'brainStars', n: 5 } },
  { id: 'squad', slot: 'emote',     rule: { kind: 'shardsOrRainbow', n: 10 } },
];

export const PRO_FLEX = [
  { id: 'apex',      slot: 'trim',  rule: { kind: 'proGolds', n: 1 },            pro: true },
  { id: 'lightning', slot: 'trail', rule: { kind: 'proGolds', n: 3 },            pro: true },
  { id: 'overclock', slot: 'visor', rule: { kind: 'proGolds', n: 5 },            pro: true },
  { id: 'champion',  slot: 'aura',  rule: { kind: 'proGoldsOrRb', n: 10 },       pro: true },
];

export const DEFAULT_GEAR = Object.freeze({ trail: 'cyan', visor: null, tint: null, emote: 'signature', trim: null, aura: null });

export function totalShards(pd) {
  const sh = pd && pd.progress && pd.progress.shards;
  if (!sh || typeof sh !== 'object') return 0;
  let n = 0;
  for (const arr of Object.values(sh)) if (Array.isArray(arr)) n += arr.length;
  return n;
}

export function totalBrainStars(pd) {
  const lv = pd && pd.levels;
  if (!lv || typeof lv !== 'object') return 0;
  let n = 0;
  for (const r of Object.values(lv)) if (r && r.brainStar) n++;
  return n;
}

export function proGolds(pd) {
  const lv = pd && pd.levels;
  if (!lv || typeof lv !== 'object') return 0;
  let n = 0;
  for (const r of Object.values(lv)) if (r && r.proGold) n++;
  return n;
}

export function beatRainbow(pd) {
  const lv = pd && pd.levels;
  return !!(lv && lv['rb-boss'] && lv['rb-boss'].medal >= 1);
}

export function rainbowProGold(pd) {
  const lv = pd && pd.levels;
  return !!(lv && ['rb-L1', 'rb-L2', 'rb-L3', 'rb-boss'].some((id) => lv[id] && lv[id].proGold));
}

export function isUnlocked(a, b) {
  const item = a && a.rule ? a : b, pd = a && a.rule ? b : a;
  const r = item && item.rule;
  if (!r || r.kind === 'starter') return true;
  if (r.kind === 'shards') return totalShards(pd) >= r.n;
  if (r.kind === 'brainStars') return totalBrainStars(pd) >= r.n;
  if (r.kind === 'rainbow') return beatRainbow(pd);
  if (r.kind === 'shardsOrRainbow') return totalShards(pd) >= r.n || beatRainbow(pd);
  if (r.kind === 'proGolds') return proGolds(pd) >= r.n;
  if (r.kind === 'proGoldsOrRb') return proGolds(pd) >= r.n || rainbowProGold(pd);
  return false;
}

export function itemBySlot(slot, id) {
  if (slot === 'trail') return TRAILS.find((x) => x.id === id) || null;
  if (slot === 'visor') return VISORS.find((x) => x.id === id) || null;
  if (slot === 'tint') return TINTS.find((x) => x.id === id) || null;
  if (slot === 'emote') return EMOTES.find((x) => x.id === id) || null;
  if (slot === 'trim' || slot === 'aura') return PRO_FLEX.find((x) => x.slot === slot && x.id === id) || null;
  return null;
}

export function equippedGear(pd) {
  const g = (pd && pd.progress && pd.progress.gear) || {};
  const ok = (slot, id, fallback = null) => {
    if (!id) return fallback;
    const it = itemBySlot(slot, id);
    return it && isUnlocked(it, pd) ? id : fallback;
  };
  return {
    trail: ok('trail', g.trail, 'cyan'),
    visor: ok('visor', g.visor, null),
    tint:  ok('tint',  g.tint,  null),
    emote: ok('emote', g.emote, 'signature'),
    trim:  ok('trim',  g.trim,  null),
    aura:  ok('aura',  g.aura,  null),
  };
}

export function equipGear(pd, slot, id) {
  if (!pd || !pd.progress) return false;
  const g = pd.progress.gear || (pd.progress.gear = { ...DEFAULT_GEAR });
  if (id === null) {
    g[slot] = slot === 'trail' ? 'cyan' : slot === 'emote' ? 'signature' : null;
    return true;
  }
  const it = itemBySlot(slot, id);
  if (!it || !isUnlocked(it, pd)) return false;
  // Toggleable slots (visor, tint, trim, aura) unequip if already equipped
  if (['visor', 'tint', 'trim', 'aura'].includes(slot) && g[slot] === id) g[slot] = null;
  else g[slot] = id;
  return true;
}

export function tintPalette(id) {
  return TINTS.find((x) => x.id === id) || null;
}

export function ghostEnabled(pd, rec = null) {
  const sc = pd && pd.progress && pd.progress.scroller;
  if (sc && typeof sc.ghostOn === 'boolean') return sc.ghostOn;
  if (rec && typeof rec.ghostOn === 'boolean') return rec.ghostOn;
  return true;
}

export function setGhostEnabled(pd, on) {
  if (!pd || !pd.progress) return;
  const sc = pd.progress.scroller || (pd.progress.scroller = {});
  sc.ghostOn = !!on;
}
