import { EXPERT_S } from './experts.js';
// All tunable numbers for Times Squad v0.4 (the side-scroller). 1 T = 1 tile. Change these after playtests.
export const CONFIG = {
  VERSION: '0.7.0-f',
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
  GOLD_X: 2.0, SILVER_X: 2.8, ROUND_TO_S: 1, EXPERT_S,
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
// Medal targets in seconds for a level (rounded up to whole seconds). Pass the level JSON (it carries expertS).
export function targets(levelId, lvl = null) {
  const E = (lvl && lvl.expertS) || CONFIG.EXPERT_S[levelId] || 90, up = (s) => Math.ceil(s / CONFIG.ROUND_TO_S) * CONFIG.ROUND_TO_S;
  return { gold: up(E * CONFIG.GOLD_X), silver: up(E * CONFIG.SILVER_X) };
}

// v0.7a (A4): the Hard-time mark (a bolt next to the medal, not a medal tier): the Hard run, with the extra seconds, is within this many seconds.
export function hardLimitS(levelId, lvl = null) {
  const E = (lvl && lvl.expertS) || CONFIG.EXPERT_S[levelId] || 90; return Math.ceil(E * CONFIG.HARD_TIME_X);
}
// v0.7a (A4): medal from first-try sparks (N = planned questions): gold = N - 1 or more, silver = N - 2, else bronze. Time is not used.
export const medalForSparks = (sparks, N, hard = false) => (sparks >= N - (hard ? CONFIG.GOLD_MISS_OK_HARD : CONFIG.GOLD_MISS_OK) ? 3 : sparks >= N - CONFIG.SILVER_MISS_OK ? 2 : 1);
// v0.7b: the Brain Star bonus follows SPARK_ACORNS (2 x), so the 2 numbers can never drift apart.
CONFIG.BRAIN_STAR_ACORNS = CONFIG.SPARK_ACORNS * 2;
// v0.7b: bonus acorns for a run: SPARK_ACORNS per first-try spark, plus BRAIN_STAR_ACORNS for a Brain Star (all first try).
export const sparkBonus = (sparks, brain) => sparks * CONFIG.SPARK_ACORNS + (brain ? CONFIG.BRAIN_STAR_ACORNS : 0);
