import { EXPERT_S, EXPERT_S_W } from './experts.js';
// All tunable numbers for Times Squad v0.4 (the side-scroller). 1 T = 1 tile. Change these after playtests.
export const CONFIG = {
  VERSION: '0.8.0-play1',
  // TESTER SWITCH (T F, until testing is done): true = every level and boss on the map can be played, and the map shows
  // 'Test build: all open'. Real progress (medals, unlocks, missed facts, ghosts) still saves underneath; a level played
  // only because of this switch never opens the next one and never counts as earned. Set to false for the normal chain.
  TEST_UNLOCK_ALL: true,
  PLAYERS: ['fox', 'panda', 'frog', 'owl'],
  // ---- view and physics (spec 4.1) ----
  STEP_S: 1 / 60, VIEW_W: 20, VIEW_H: 11.25, TILE_PX: 48,
  RUN_SPEED: 7, RUN_ACCEL_S: 0.15, GRAVITY: 50,
  JUMP_V: 17.3,               // 3 T high
  HOP_CUT_V: 12.2,            // letting go early: about 1.5 T hop (velocity is cut to this)
  BOOTS_JUMP_V: 24.5,         // 6 T high
  BOUNCE_V: 22.4,             // bounce mushroom: 5 T
  BOP_V: 14.2,                // bop bounce: 2 T
  COYOTE_S: 0.12, JUMP_BUFFER_S: 0.12,      // v0.5a: a little more forgiving (late jump / early jump)
  JUMP_HELP: { COYOTE_S: 0.2, JUMP_MULT: 1.15 },
  FOX_W: 1, FOX_H: 1.25,
  PIT_SINK_S: 0.6,
  HELP_AFTER_PITS: 3,         // v0.6b (D): Jump Help turns on quietly after this many pit falls in one level
  // v0.8 W1 (world-identity-proposal (e) "Moon test"): world moves. Test builds: on. Release: off until T F decides (publish.py --release sets it false).
  WORLD_MOVES: true,
  // v0.8 W4b Cloud Land clouds (x3): lvl.clouds = { bounce: [[x, y]], sky: [[x0, x1, y]], acorns: [[x, y]] } (tools/add-clouds.mjs). They exist when world moves are
  // allowed (flag on, not Ready Today, not a boss; also with Plain moves). A bounce cloud launches Fox BOUNCE_V (about 1.8x a plain jump); jump pressed on the bounce
  // (up to JUMP_BUFFER_S before or BOOST_LATE_S after) = BOOST_V (about 2.4x). With Plain moves / after 3 pits it is a plain cloud platform. W: cloud width in T.
  CLOUD: { BOUNCE_V: 23.2, BOOST_V: 26.8, BOOST_LATE_S: 0.15, W: 2.4, AIR: 0.55, AIR_S: 1 }, // AIR: sideways speed x0.55 for AIR_S after a bounce (a launch mostly up, so it lands near the cloud: Cloud Land has a pit every 20-30 T)
  // v0.8 W5 Autumn Alps leaf piles (x9): lvl.leaves = { piles: [x, ...], acorns: [[x, y]] } (tools/add-leaves.mjs). Soft bouncers on the ground: landing on one
  // bounces Fox BOUNCE_V (half a mushroom: 2.5 T), then softer (DAMP each time) until he stands on it; jump pressed on the bounce (same window as the clouds) = BOOST_V
  // (a full mushroom bounce, 5 T). Running through a pile on the ground only kicks the leaves. With Plain moves / after 3 pits a pile is a low soft step, no bounce.
  LEAF: { BOUNCE_V: 15.8, BOOST_V: 22.4, DAMP: 0.6, MIN_V: 8, W: 2.2, Y: 0.4, AIR: 0.45, AIR_S: 1 }, // AIR: sideways x0.6 for AIR_S after a bounce (lands near the pile; x9 has pits every 20-40 T)
  // v0.8 W6 Tropical Island rafts (x10): lvl.rafts = { rafts: [[x0, x1], ...], acorns: [[x, y]] } (tools/add-rafts.mjs). A raft floats in a pit (the pit is
  // water), edge to edge, so Fox cannot fall past it. Y: its top (0.35 T under the ground). With world moves it bobs on the waves (BOB T, every BOB_S s) and a landing
  // pushes it under (KICK x the landing speed, at least MINK T/s, a spring K / damping D, at most DMAX T down and UP T up, so it never rises above the ground; SIT = how far Fox's weight holds it down), with a splash. With Plain moves / after
  // 3 pits it is a still raft. A raft never helps a jump go further (it only goes down), so x10 keeps the 8 T bay buffer; rafts stand 12 T+ from every bay anyway.
  // v0.8 W7 Saturn ring launchers (x6, proposal W5 'set-pieces'): lvl.rings = { sets: [[[x, y], [x, y], [x, y], [x, y]], ...], acorns: [[x, y]] } (tools/add-rings.mjs).
  // A set = 3 glowing ring pads in a row + the landing spot. Fox steps (or lands) on a pad going right: after WAIT s he is fired on a fixed arc (DUR s, H T over
  // the higher end) to the next pad, and on, then lands on the spot (one 'whoosh' set-piece, about 4 s). The input waits during a flight, a fixed arc cannot be missed and
  // never lands in a pit. Going left over a pad, Plain moves, 3 pits: a pad is a plain floor ring. Sets stand 6 T+ after a curtain and end PHYS.x6.pad + 3 T before a bay.
  RING: { W: 1.6, H: 4.6, DUR: 1.15, WAIT: 0.12, VX: 0.5 },
  // v0.8 W8 Red Canyon mine cart (x4): run into the parked cart -> it rolls to the end of its rails at V x RUN_SPEED (RAMP s to speed); Fox stands in it at Y T,
  // can only jump (he flies with the cart, so he always lands back in it); rocks on the rails are a soft wobble (nothing lost); at the end stop a hop out (HOP up).
  // v0.8 W13 Moon craters (x5): lvl.craters = { pads: [x], ledges: [[x0, x1, y]], acorns: [[x, y]] } (tools/add-craters.mjs). A crater pad on the ground launches Fox BOUNCE_V (x ph.v on the Moon: about 6.7 T high, 1.5x a Moon jump)
  // when he lands on it; jump pressed on the bounce (same window as the clouds) = BOOST_V (about 8 T). A high rock ledge is there to land on, with the acorns. Plain moves / after 3 pits: a low plain step, no bounce.
  CRATER: { BOUNCE_V: 21, BOOST_V: 23, W: 2.6, Y: 0.35, AIR: 0.2, AIR_S: 1.6 },
  CAR: { W: 1.8, VX: 0.5, BOARD: 0.35, L: 30, H: 6.5, DUR: 3.2, ACORN_K: [0.5], ACORN_DY: 1, DOOR: 1.8 }, // v0.8 W12 Alps cable car (DOOR: a hop under this height still gets in): cabin width, min speed in, door time (s), ride length (T), top height (T), ride time (s), 1 acorn at the top, acorn over Fox's feet
  SKI: { V: 1.5, RAMP: 0.35, W: 1.6, VX: 0.5, BUMP: 11, SWISH: 0.32, JUMP: 16, H: 5, DUR: 1.8, ACORN_K: [0.5] }, // v0.8 W12: 1 acorn per jump, none over the bumps (acorn ratio careful/guesser 1.6x+) // v0.8 W11 Snow Land ski slope: speed (x RUN_SPEED), speed-up (s), ski rack width, min speed in, bump hop (vy), swish every s, end jump length (T), height (T), time (s, slow and floaty), acorns on the jump arc, acorn height over a bump
  CANNON: { W: 1.6, VX: 0.5, LOAD: 0.35, HOP: 24, Y0: 1.3, MX: 0.7, H: 7, DUR: 1.5, ACORN_K: [0.3, 0.5, 0.7] }, // v0.8 W10 Island coconut cannon: barrel width, min speed in, time in the barrel (s), flight length (T), mouth height / x offset, arc height, flight time
  LIFT: { W: 1.8, VX: 0.5, Y: 6, DUR: 1.0, H: 0.5, LAND: 2.2, P0: 0.9, PATH: 16, ACORN_Y: 6.7 }, // v0.8 W9 Jupiter storm lift tubes: column width, min speed in, path height (T), rise time (s), overshoot, landing x past the tube, path start/length
  CART: { V: 1.6, RAMP: 0.5, Y: 0.45, W: 1.7, VX: 0.5, HOP: 8, WOB: 0.3, CLACK: 0.26, ACORN_Y: 3.1 },
  RAFT: { Y: -0.35, M: 0.15, K: 36, D: 3, KICK: 0.5, MINK: 2.5, SIT: 0.25, DMAX: 0.75, UP: 0.2, BOB: 0.1, BOB_S: 2.4 },
  PHYS: { x5: { kind: 'moon', pad: 12, g: 0.5, gf: 0.3, v: 0.88, trail: { sx: 2.05, sy: 1.58, anchor: 0 }, pick: { rx: 1.0, ry: 1.9 } }, x7: { kind: 'heavy', g: 0.55, gf: 2.8, v: 0.664, a: 3, trail: { sx: 0.9, sy: 0.78, anchor: 0, overSign: true } }, x8: { kind: 'ice', g: 1, v: 1, grip: 0.3 }, x3: { kind: 'wind', pad: 12, g: 1, v: 1, wind: 2.5, gust: { warn: 1, on: 3, off: 2, ramp: 0.4 } }, x9: { kind: 'leaf', pad: 12, g: 1, v: 1 }, x10: { kind: 'raft', g: 1, v: 1 }, x6: { kind: 'ring', pad: 12, g: 1, v: 1 }, x4: { kind: 'cart', pad: 12, g: 1, v: 1 } }, // v0.8 W7: x6 ring launchers (normal gravity; 12 T buffer: a flight is long) // v0.8 W6: x10 rafts (normal gravity, 8 T buffer) // v0.8 W5: x9 leaf piles (normal gravity, 12 T buffer) // v0.8 W1b: clearly floaty Moon (jump 4.5 T vs 2.85 T, 1.37 s vs 0.67 s in the air; gf = a slower fall). trail: acorn jump arcs stretched to the Moon jump from the take-off end (trails.js). pick: Fox's acorn reach in Moon moves (plain 0.75 / 0.95). Bosses keep plain arena physics.
  PHYS_BAY_PAD_T: 8,          // Bay Rule: plain physics inside a bay and this far before it (v0.8 W4b: PHYS[w].pad = 12 T in the Moon and Cloud Land, one full world jump; Game Designer)
  PHYS_EASE_T: 3,             // ...easing back to the world's physics over this distance
  // v0.8 W4: x3 Cloud Land wind = gusts on the level's wind zones: 1 s of streaks (warning), 3 s pushing right (PHYS.x3.wind T/s, 0.4 s ramps), 2 s calm; the clock starts with the first key (w.timer), times physK
  // v0.8 W3: x8 Snow Land ice = PHYS.x8.grip on the level's ice zones (lvl.zones, tools/add-zones.mjs): ground only, times physK (Bay Rule)
  MOVES_OFF_PITS: 3,          // after this many pit falls in one level, world moves turn off quietly for the rest of it
  REACH_WALL_T: 1.2,          // v0.6b (D): a ledge this much higher than the jump start counts for a 'missed reach'
  REACH_TIP_AFTER: 2,         // v0.6b (D): the one-time 'Hold Jump to go higher' tip after this many missed reaches
  // ---- v0.5 B2 moves: double jump, Tail Spin (glide), Slide ----
  DJUMP_V: 14.2,              // the second jump: about 2 T more
  GLIDE_V: 2.6,               // Tail Spin: the slowest fall speed while jump is held
  SLIDE_S: 0.7, SLIDE_H: 0.6, SLIDE_SPEED: 1.15, SLIDE_MIN_V: 2.5,
  // ---- layout (spec 4.2 - 4.5) ----
  MAX_GAP_T: 3.5, MAX_STEP_T: 2.5,
  BAY_W: 15, PLAT_W: 3, PLAT_GAP: 2, PLAT_Y: 2.5,
  SIGN_BEFORE_BAY_T: [35, 40],
  CURTAIN_OPEN_S: 0.6,
  // ---- answers (spec 5.6) ----
  SINK_S: 0.4,                       // (v0.6b: the unused CARD_S / CARD2_S are removed)
  // ---- v0.5 Drop A ----
  CARD_MIN_S: 2.0,                   // v0.6 Fix-it card: the 3 answer buttons are locked for 2 s; only the right tap closes the card
  CARD_WRONG_LOCK_S: 1.0,            // v0.7a (A2): after a wrong tap both card buttons lock again for this long
  CARD_OK_S: 0.9,
  AGAIN_GAP_S: 0.8,                  // v0.6: a short break before the same bay asks an 'Again!' question
  AGAIN_MAX: 2,                      // v0.6: a missed fact comes back at most 2 times in one level (the level always ends)
  // (v0.6: no auto-close any more: it let kids skip the card. The timer stays paused while the card is open.)
  LAND_CONFIRM_S: 0.15,              // a number counts only after Fox stands on it this long (not while pushed or bounced)
  PLAT_EDGE_PAD: 0.2,                // number platforms catch Fox a little past their edges
  HARD_PENALTY_S: 5,                 // Hard mode only: +5 s per mistake (Normal mode: no penalty)
  RESTART_HOLD_S: 0.5,               // hold R (or the restart button) this long to start the level again
  CALM_SLOW: 0.6,                    // Calm mode: bad guys move at 60 % speed
  REVIEW_FROM: 1,                    // review facts from earlier tables start in the 2nd world (x10)
  RETURN_AFTER: [2, 3],
  MISS_LOOKBACK_DAYS: 14,
  POWER_ON_Q: [2, 4, 6],
  // ---- monsters and powers (spec 8) ----
  PINE_SPEED: 1.5, FLY_Y: 1.0, FLY_BOB: 0.2, FROG_HOP_T: 2, FROG_EVERY_S: 1.6,
  PUSH_T: 2, BLINK_S: 1, DROP_ACORNS: 3, FLOWER_ACORNS: 3,
  POWER_S: 8, POWERS: ['boots', 'bubble'],
  // ---- medals: Gold = E x 1.4, Silver = E x 1.9, rounded up to 1 s (v0.4; v0.3 rounded up to 5 s, which made gold too easy).
  // E (expert time) is measured per level by tools/expert4.mjs and written into src/levels/<id>.json as "expertS". ----
  // v0.6 (B6): Gold = E x 2.0, Silver = E x 2.8 (was 1.4 / 1.9). Tune here.
  GOLD_X: 2.0, SILVER_X: 2.8, ROUND_TO_S: 1, EXPERT_S, EXPERT_S_W, // v0.8 W7: EXPERT_S_W = expert times of levels whose layout changes with WORLD_MOVES (the Saturn set-piece insert); the release uses EXPERT_S
  // ---- v0.6 sparks and score (A4) ----
  SPARKS_FOR_BADGE: 6,               // first-try right answers in a level for the Brain badge
  // v0.7a (A4): medals come from first-try sparks, not from time (gold = N - 1 sparks, silver = N - 2, N = planned questions)
  GOLD_MISS_OK: 1, SILVER_MISS_OK: 2, HARD_TIME_X: 1.6,
  // v0.7d (CoS): Hard mode gold needs every question first try (0 misses); silver stays N - 2. Normal and Calm are unchanged.
  GOLD_MISS_OK_HARD: 0,
  PAD_HELP_AFTER: 2, // v0.7e: wrong re-types (after the Fix-it card) before the pad shows the hint and the answer to type over
  // v0.7c: ONE number for the spark bonus (CoS decision: 7). The Brain Star (6 of 6) gives 2 x this (14). Change only this line.
  SPARK_ACORNS: 7,
  // ---- v0.7b Ready Today (B1-B3) ----
  READY_MAX: 6, READY_MIN_DUE: 3,
  // ---- v0.7c typed answers (C1-C2) ----
  HARD_TYPED: ['x10', 'x6', 'x4'], // v0.8 W7 (T F): x10 Island (asked); x6 Saturn added because its Hard guesser gold was 0.5 % (1 of 200) with rings; v0.8 W8: x4 Red Canyon the same (0.5 % with carts). Hard mode in these worlds always has one typed question (bay 5), so luck alone never gives Hard gold
  TYPED_MAX: 2, TYPED_MAX_READY: 3, TYPED_MAX_CALM: 1, TYPED_FROM_BOX: 3, TYPED_DIGITS: 3, PAD_SHAKE_S: 0.5,
  GHOST_HZ: 10, GHOST_ALPHA: 0.4,
  // ---- boss (spec 7) ----
  BOSS_BOPS: 5, BOSS_DRIFT_V: 0.8, BOSS_DRIFT_T: 2, BOSS_SHRINK: 0.08, ATTACK_WARN_S: 1.2, ATTACK_S: 2,
  ATTACKS: ['spin', 'stomp', 'sneeze', 'spin'], WIND_V: 2,
  // v0.6 (B9): ATTACK_S was 3. A dodged attack (in the air when a stomp or a sneeze hits) earns the boss-friend sticker once.
  // ---- learning (same engine as v0.1 / v0.2) ----
  MAX_TABLE: 10,
  GOLD_MEDIAN_MS: 3000, GOLD_DAYS: 3, SILVER_DAYS: 2,
  BOX_INTERVAL_DAYS: [0, 0, 1, 3, 7, 14],
  CONFUSION_DAYS: 14,
  MAX_CHOICES: 3,
  DISTRACTOR_WEIGHTS: { ADJ: 40, OBF: 35, SWP: 15, ADD: 10 },
  RULE_KEEP_PROB: 0.75,
  ATTEMPTS_KEEP: 2000, HISTORY_KEEP: 200, PLAYTIME_KEEP_DAYS: 60,
  IDLE_STOP_MS: 60000, INSTALL_TIP_EVERY_DAYS: 7, RESET_HOLD_MS: 3000,
};
export const expertOf = (levelId, lvl = null) => (lvl && lvl.expertS) || (CONFIG.WORLD_MOVES && (CONFIG.EXPERT_S_W || {})[levelId]) || CONFIG.EXPERT_S[levelId] || 90; // v0.8 W7
// Medal targets in seconds for a level (rounded up to whole seconds). Pass the level JSON (it carries expertS).
export function targets(levelId, lvl = null) {
  const E = expertOf(levelId, lvl), up = (s) => Math.ceil(s / CONFIG.ROUND_TO_S) * CONFIG.ROUND_TO_S;
  return { gold: up(E * CONFIG.GOLD_X), silver: up(E * CONFIG.SILVER_X) };
}

// v0.7a (A4): the Hard-time mark (a bolt next to the medal, not a medal tier): the Hard run, with the extra seconds, is within this many seconds.
export function hardLimitS(levelId, lvl = null) {
  const E = expertOf(levelId, lvl); return Math.ceil(E * CONFIG.HARD_TIME_X);
}
// v0.7a (A4): medal from first-try sparks (N = planned questions): gold = N - 1 or more, silver = N - 2, else bronze. Time is not used.
export const medalForSparks = (sparks, N, hard = false) => (sparks >= N - (hard ? CONFIG.GOLD_MISS_OK_HARD : CONFIG.GOLD_MISS_OK) ? 3 : sparks >= N - CONFIG.SILVER_MISS_OK ? 2 : 1);
// v0.7b: the Brain Star bonus follows SPARK_ACORNS (2 x), so the 2 numbers can never drift apart.
CONFIG.BRAIN_STAR_ACORNS = CONFIG.SPARK_ACORNS * 2;
// v0.7b: bonus acorns for a run: SPARK_ACORNS per first-try spark, plus BRAIN_STAR_ACORNS for a Brain Star (all first try).
export const sparkBonus = (sparks, brain) => sparks * CONFIG.SPARK_ACORNS + (brain ? CONFIG.BRAIN_STAR_ACORNS : 0);
