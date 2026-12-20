// v0.8 W8 (T F): best times, the Hard bolt and ghosts are kept per LAYOUT, so a time or ghost from one layout is never shown on another.
// Layout id '' = the release layout (WORLD_MOVES off, or a level/run without world moves). Old saves keep their records there
// (rec.bestSteps / bestHard / hardTime, pd.ghosts[levelId]). Any other layout (WORLD_MOVES on in a world with moves) gets
// 'w' + a hash of the level as played (Saturn insert, rafts, rings, ...) and of its world-move settings, + 'm' (moves) or 'p' (Plain moves):
// its records live in rec.lays[id] and its ghost under pd.ghosts['<levelId>#<id>'], stamped with lay: id.
import { CONFIG as C } from './config.js';

export function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
// lvl = the level as played (after S.ringLevel); movesOk = world moves allowed for this run; moves = world moves on at the start (not Plain moves)
export function layoutId(lvl, { movesOk, moves }) {
  if (!movesOk || !lvl) return '';
  const P = C.PHYS[lvl.world] || null, K = P && P.kind ? C[String(P.kind).toUpperCase()] || null : null;
  const X = (lvl.lifts ? '|' + JSON.stringify(C.LIFT) : '') + (lvl.cannons ? '|' + JSON.stringify(C.CANNON) : '') + (lvl.skis ? '|' + JSON.stringify(C.SKI) : '') + (lvl.cars ? '|' + JSON.stringify(C.CAR) : '') + (lvl.craters ? '|' + JSON.stringify(C.CRATER) : '') + (lvl.snow ? '|' + JSON.stringify(C.SNOW) : '') + (lvl.city ? '|' + JSON.stringify(C.CITY) + (lvl.city.fac ? '|' + JSON.stringify(C.FACTORY) : '') + (lvl.city.cloud ? '|' + JSON.stringify(C.SKY) : '') + (lvl.city.rainbow ? '|' + JSON.stringify(C.RAINBOW) : '') : ''); /* v0.9 W7a: + the factory press / belt numbers */ /* v0.9 W9a: + the Night City gondola line (x9) */ // v0.8 W13: + the Moon crater numbers (x5) // v0.8 W12: + the cable car (x9) // v0.8 W11: + the ski slope (x8) // v0.8 W10: + the coconut cannon (x10) // v0.8 W9: a second move's settings (x7 lift tubes) are part of the layout too (only where it exists, so older ids stay)
  return 'w' + hash(JSON.stringify(lvl) + '|' + JSON.stringify(P) + '|' + JSON.stringify(K) + X) + (moves ? 'm' : 'p');
}
export const ghostKey = (levelId, lid, hard = false) => (hard ? levelId + '#' + (lid || 'std') + '#pro' : (lid ? levelId + '#' + lid : levelId));
const slot = (rec, lid) => (lid ? (rec.lays && rec.lays[lid]) || {} : rec);
export const bestOf = (rec, lid, hard = false) => (rec ? slot(rec, lid)[hard ? 'bestHard' : 'bestSteps'] ?? null : null);
export const hardTimeOf = (rec, lid) => !!(rec && slot(rec, lid).hardTime);
export function setBest(rec, lid, hard, steps) {
  const k = hard ? 'bestHard' : 'bestSteps';
  if (!lid) { rec[k] = steps; return; }
  rec.lays = rec.lays || {}; (rec.lays[lid] = rec.lays[lid] || {})[k] = steps;
}
export function setHardTime(rec, lid) { if (!lid) rec.hardTime = true; else { rec.lays = rec.lays || {}; (rec.lays[lid] = rec.lays[lid] || {}).hardTime = true; } }
// the ghost for this layout, or null: the key AND the stamp must match (an unstamped ghost is a release-layout ghost)
export function ghostFor(ghosts, levelId, lid, hard = false) { const g = ghosts && ghosts[ghostKey(levelId, lid, hard)]; return g && g.samples && (g.lay || '') === lid && !!g.hard === !!hard ? g : null; }
// the layout a menu screen shows records for: always '' in a build without WORLD_MOVES (every player build so far)
export const screenLid = (rec) => (C.WORLD_MOVES && rec && rec.lastLid) || '';
// Save migration (on load, idempotent): every ghost without a stamp is a release-layout ghost -> lay: ''. Level records are not
// changed: their bestSteps / bestHard / hardTime stay the release-layout records. Returns { ghosts, put, changed }.
export function migrateLayouts(ghosts) {
  const G = { ...ghosts }, put = [];
  for (const [k, g] of Object.entries(G)) if (g && typeof g === 'object' && !('lay' in g) && !k.includes('@') && !k.includes('#')) { G[k] = { ...g, lay: '' }; put.push(['ghosts', k, G[k]]); }
  return { ghosts: G, put, changed: put.length > 0 };
}
