// Playing one level (S6 to S10): fixed 60 Hz steps of the pure simulation, drawing, HUD, the "Almost!" card,
// pause, ghost, checkpoint save, and the results with medals.
import { CONFIG as C, targets } from './config.js';
import { S, t, show, el, $, $$, today, dots, esc, fx } from './ui.js';
import * as A from './audio.js';
import * as store from './store.js';
import * as input from './input.js';
import * as SIM from './sim.js';
import { draw, effects, resetView, setView, VW, VH, iconCanvas, foxCanvas } from './render.js';
import { makeCtx, QUESTIONS, recordLevel, tableFor, strategyFor, strategyCard, cardTable, countSeq } from './questions.js';
import { calmOf, setCalm as setCalmAll } from './player.js';
import { nextLevel, isBoss, fileOf, worldOf, WORLDS, BOSSES, BOSS_IDS, levelNo, CHAIN } from './levels.js';
import { fuelBar, newLooks, wearing, total as fuelTotal } from './fuel.js';
import { bossImg, shareDoorScreen } from './screens.js';
import { art } from './artpack.js';
import { parseFact } from './facts.js';
import { addPart, partsFound, partsMax, worldGold, scoreFor, SHARE_TABLES, PART_WORLDS, worldBeaten } from './b2.js';

const levels = {};
export async function loadLevel(id) {
  if (!levels[id]) { const r = await fetch(new URL(`../levels/${fileOf(id)}.json`, import.meta.url)); const wd = worldOf(id), B = isBoss(id) ? BOSSES[wd] : null; levels[id] = { ...(await r.json()), world: wd, ...(B ? { attacks: B.attacks, parade: B.parade || 0 } : {}) }; }
  return levels[id];
}
export const fmtTime = (steps) => { const s = steps / 60; const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
const fmtTarget = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
let G = null; // the running game
export const isRunning = () => !!(G && !G.over);
export function pauseGame() { if (G && !G.over && !G.pausedMenu) openPause(); }
self.__tsGame = () => (G ? { level: G.levelId, mode: G.w.mode, timer: G.w.timer, penalty: G.w.penalty, hard: G.w.hard, slow: G.w.slow, right: G.w.rightCount, gone: G.w.bays.map((b) => b.gone.slice()), assist: G.w.bays.map((b) => !!(b.q && b.q.assist)), review: G.w.bays.map((b) => !!(b.q && b.q.review)), fox: { x: G.w.fox.x, y: G.w.fox.y, vx: G.w.fox.vx, pend: !!G.w.fox.pend, push: G.w.fox.push, wobble: G.w.fox.wobble, vy: G.w.fox.vy, ground: G.w.fox.ground, slide: G.w.fox.slide, glide: G.w.fox.glide, dj: G.w.fox.dj }, parts: G.w.partsGot.slice(), finished: G.w.finished, qi: G.w.qi, card: !!G.w.card, power: G.w.power, boss: G.w.boss && { bops: G.w.boss.bops, phase: G.w.boss.phase } } : null);

const SOUNDS = { jump: 'jump', jump_big: 'jump_big', land: 'land', mushroom: 'mushroom', pit: 'pit', pit_back: 'pit_back', sign: 'sign', acorn: 'acorn', flower: 'flower',
  power: 'power', power_end: 'power_end', bop: 'bop', bump: 'bump', bubble_pop: 'bubble_pop', right: 'right', wrong: 'wrong', checkpoint: 'checkpoint', finish: 'finish',
  attack_warn: 'attack_warn', boss_bop: 'boss_bop', bubble: 'bubble_in', penalty: 'penalty', jump2: 'jump2', glide: 'glide', slide: 'slide' }; // v0.5 B2 moves
SOUNDS.sign = 'focus'; // v0.5a focus moment: a soft glockenspiel note (real recording) when a sum sign appears

export async function playLevel(levelId, { exit, again }) {
  const lvl = await loadLevel(levelId);
  const pd = S.pd, d = today();
  const rec = pd.levels[levelId] || (pd.levels[levelId] = { bestSteps: null, medal: 0, brainStar: false, plays: 0, ghostOn: true, finishedOn: null, v4: true });
  const resume = pd.run && pd.run.kind === 'level' && pd.run.levelId === levelId && pd.run.playCount === rec.plays ? pd.run : null;
  const sc = pd.progress.scroller;
  // v0.6 (B7): quick restarts of this play go into the seed; answers in a restarted run do not move a fact's box or tier
  const restarts = ((pd.progress.restarts || {})[levelId]) || 0;
  const ctx = makeCtx(pd, levelId, d, rec.plays, { restarts, calm: !!sc.calm });
  const calm = calmOf(sc);
  const opts = { jumpHelp: !!sc.jumpHelp, autoHelp: true, calm: calm.slow, hard: !!sc.hardMode, hadParts: ((pd.progress.parts || {})[levelId] || []).slice() };
  setView({ shake: calm.shake, fewFx: calm.fewFx }); A.setCalm(calm);
  if (resume) opts.resume = (w) => {
    const done = new Set(resume.done || []);
    w.bays.forEach((b, i) => { if (done.has(i)) { b.state = 'done'; b.open = 1; } });
    const x = lvl.checkpoint + 0.5;
    return { timer: resume.timer, penalty: resume.penalty || 0, rightCount: (resume.answers || []).length, timerOn: true, started: true, restoreHold: true, checkpoint: true, acorns: resume.acorns || 0, answers: resume.answers || [], partsGot: (resume.parts || []).slice(),
      fox: { ...w.fox, x, safe: { x, y: 0 } } };
  };
  const w = SIM.newWorld(lvl, opts);
  if (lvl.parade) w.paradeWorlds = BOSS_IDS.filter((b) => b !== levelId && sc.unlocked.includes(nextLevel(b))).map(worldOf); // bosses already beaten
  const ghostData = rec.medal >= 1 && rec.ghostOn !== false && pd.ghosts[levelId] && pd.ghosts[levelId].samples ? pd.ghosts[levelId] : null;
  A.stopMusic();
  const scr = show('play', `<div class="stage"><canvas class="cv"></canvas>
    <div class="hud"><div class="hleft"><div class="hsum" aria-live="polite"></div><div class="hqd" aria-hidden="true"></div><div class="hhint hidden"></div></div><div class="hright"><span class="hok" aria-label="${t('sparks')}"><i class="spk"></i><b>0</b></span><span class="htime"></span><span class="hbest"></span><span class="hhard hidden">${t('hard')}</span><span class="hacorn hidden"><i class="ac"></i><b>0</b></span><span class="hpow"></span><span class="hbops"></span>
    <button class="icon pauseb" aria-label="${t('pause')}"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg></button></div></div>
    <div class="pad"><button class="tb tl" data-btn="left" aria-label="${t('left')}"><svg viewBox="0 0 24 24"><path d="M15 4 L7 12 L15 20Z"/></svg></button><button class="tb tr" data-btn="right" aria-label="${t('right_btn')}"><svg viewBox="0 0 24 24"><path d="M9 4 L17 12 L9 20Z"/></svg></button>
    <button class="tb tj" data-btn="jump" aria-label="${t('jump')}"><svg viewBox="0 0 24 24"><path d="M4 16 L12 7 L20 16Z"/></svg></button></div>
    <button class="icon restartb" aria-label="${t('restart')}"><i class="rfill"></i><svg viewBox="0 0 24 24"><path d="M12 5a7 7 0 1 1-6.6 4.7l2 .7A5 5 0 1 0 12 7v3L7.5 6 12 2z"/></svg></button>
    <div class="cardlayer"></div><div class="toast"></div><div class="htip" aria-live="polite"></div><div class="menu"></div></div>`);
  const stage = $('.stage', scr), cv = $('.cv', scr), g = cv.getContext('2d');
  const firstEver = !Object.values(pd.levels).some((r) => r && r.plays > 0); // v0.6b (B5): the very first level keeps to 1 how-to card, no move tips
  G = { firstEver, levelId, lvl, w, ctx, scr, stage, over: false, pausedMenu: false, samples: [], ghostData, exit, again, rec, resume, lastSave: 0, calm, rHeld: 0, lastRight: null };
  if (w.hard && !w.boss) $('.hhard', scr).classList.remove('hidden');
  bindRestart(scr, w);
  // v0.6 Fix-it card: only its 3 buttons answer it (a tap = a short press of key 1-3, so the simulation stays replayable)
  $('.cardlayer', scr).addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('.fixb'); if (!b || !G || G.w !== w || w.mode !== 'card') return; e.preventDefault(); input.tapPick(+b.dataset.k); });
  const fit = () => {
    const vw = innerWidth, vh = innerHeight, s = Math.min(vw / VW, vh / VH), dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(VW * s), ch = Math.round(VH * s);
    stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); G.scale = (cw * dpr) / VW;
  };
  fit(); addEventListener('resize', fit); G.fit = fit;
  input.bind(stage, { pause: () => (G.pausedMenu ? closePause() : openPause()) });
  $('.pauseb', scr).addEventListener('click', () => { A.play('ui_tap'); openPause(); });
  resetView(w);
  hud();
  if (!sc.timerVisible) { $('.htime', scr).classList.add('hidden'); $('.hbest', scr).classList.add('hidden'); }
  if (resume) toast(t('checkpoint'));
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    if (G === null || G.w !== w || G.over && G.doneDrawing) return;
    let dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!S.paused && !G.pausedMenu) {
      acc += dt;
      while (acc >= C.STEP_S) { acc -= C.STEP_S; tick(); if (G.over) break; }
    } else dt = 0;
    if (G.rHeld && !G.over && now - G.rHeld >= C.RESTART_HOLD_S * 1000) { restartNow(); return; }
    const rf = $('.rfill', scr); if (rf) rf.style.setProperty('--k', G.rHeld ? String(Math.min(1, (now - G.rHeld) / (C.RESTART_HOLD_S * 1000))) : '0');
    g.setTransform(G.scale, 0, 0, G.scale, 0, 0);
    draw(g, w, dt, { ghostAt: ghostAt() });
    hud();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
// v0.5a quick restart: hold R (or the round arrow button) for half a second; no "Are you sure?", no lives.
function bindRestart(scr, w) {
  const mine = () => G && G.w === w && !G.over;
  const kd = (e) => { if (!mine()) { removeEventListener('keydown', kd); removeEventListener('keyup', ku); return; } if (e.code === 'KeyR' && !e.repeat && !G.pausedMenu) { e.preventDefault(); G.rHeld = performance.now(); } };
  const ku = (e) => { if (!mine()) { removeEventListener('keydown', kd); removeEventListener('keyup', ku); return; } if (e.code === 'KeyR') G.rHeld = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const b = $('.restartb', scr);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!mine() || G.pausedMenu) return; try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } G.rHeld = performance.now(); b.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { if (G && G.w === w) G.rHeld = 0; b.classList.remove('on'); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
function bumpRestart() { const r = S.pd.progress.restarts || (S.pd.progress.restarts = {}); r[G.levelId] = (r[G.levelId] || 0) + 1; store.saveProgress(S.pd); }
function restartNow() {
  const { again } = G; A.play('restart'); bumpRestart();
  quit(); S.pd.run = null; store.saveRun(S.pd); again();
}
function ghostAt() {
  const D = G.ghostData; if (!D || !G.w.started) return null;
  const k = G.w.timer / 6, i = Math.floor(k), s = D.samples;
  if (i >= s.length - 1) return null;
  const a = s[i], b = s[i + 1], f = k - i;
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, face: a[2] & 1 ? -1 : 1, air: !!(a[2] & 2), moving: !!(a[2] & 4) };
}
function tick() {
  const w = G.w;
  SIM.step(w, input.bits(), G.ctx);
  if (w.timerOn && w.mode === 'play' && w.timer % 6 === 0 && G.samples.length * 6 <= w.timer) {
    const f = w.fox; G.samples.push([Math.round(f.x * 100) / 100, Math.round(f.y * 100) / 100, (f.face < 0 ? 1 : 0) | (f.ground ? 0 : 2) | (Math.abs(f.vx) > 0.3 ? 4 : 0)]);
  }
  const f = w.fox; if (f.ground && Math.abs(f.vx) > 3 && w.mode === 'play' && w.steps % 19 === 0) A.play('step');
  if (w.events.length) onEvents(w.events);
  if (w.mode === 'play' && w.steps % 6 === 0) moveTips(w);
}
function onEvents(evs) {
  const w = G.w;
  effects(w, evs);
  for (const e of evs) {
    if (SOUNDS[e.type]) A.play(SOUNDS[e.type]);
    if (e.type === 'right' || e.type === 'wrong') saveAnswer();
    if (e.type === 'right') {
      toast(e.first ? t('right') : t('great')); A.play('ding'); G.lastRight = e.q;
      if (e.spark) { A.play('spark', { when: 0.15 }); G.sparkPop = true; if (!w.boss && w.sparks === C.SPARKS_FOR_BADGE) setTimeout(() => { if (G && G.w === w) { toast(t('badge_got')); A.play('badge'); } }, 900); }
      if (!w.boss) setTimeout(() => A.play('curtain'), 150);
      // v0.5a short goals: 3 legs per level, a small cheer after bay 2 and bay 4
      if (!w.boss && (e.i === 1 || e.i === 3)) setTimeout(() => { if (G && G.w === w) { toast(t('leg_done', { n: (e.i + 1) / 2 })); A.play('leg'); } }, 700);
    }
    if (e.type === 'assist') setTimeout(() => { if (G && G.w === w) toast(t(e.two ? 'assist' : 'assist3')); }, 50); // v0.6: 2 platforms only in Calm mode
    if (e.type === 'penalty') toast(t('plus_s', { s: e.s }));
    if (e.type === 'card') showCard(e.card);
    if (e.type === 'card_wobble') { const b = $(`.fixb[data-k="${e.k}"]`, G.scr); if (b) { b.classList.remove('wob'); void b.offsetWidth; b.classList.add('wob'); } }
    if (e.type === 'card_right') { cardSolved(e.card); A.play('cheer', { gain: 0.5 }); }
    if (e.type === 'sign' && e.q && e.q.again) A.play('again');
    if (e.type === 'dodge') dodged();
    // v0.6b (D): Jump Help turns on quietly after 3 pit falls in a level (saved, no message); after 2 missed reaches a one-time tip
    if (e.type === 'help_on') { S.pd.progress.scroller.jumpHelp = true; store.saveProgress(S.pd); }
    if (e.type === 'reach_miss') { const tp0 = S.pd.progress.tips || (S.pd.progress.tips = {}); tp0.reach = (tp0.reach || 0) + 1;
      if (!tp0.hold && tp0.reach >= C.REACH_TIP_AFTER) { tp0.hold = 1; tip(t('tip_hold')); } store.saveProgress(S.pd); }
    if (e.type === 'card_close') hideCard();
    if (e.type === 'power') toast(t('pw_' + e.power));
    if (e.type === 'bubble_pop') toast(t('pop'));
    if (e.type === 'part') { // v0.5b2: a shuttle part, saved at once (missing parts never block anything)
      const wd = worldOf(levelIdOf()), isNew = addPart(S.pd, levelIdOf(), e.i); store.saveProgress(S.pd);
      const gold = isNew && worldGold(S.pd, wd);
      A.play(gold ? 'part_gold' : 'part'); toast(gold ? t('part_gold') : t('part_got', { n: partsFound(S.pd, wd), m: partsMax(wd) }));
    }
    if (e.type === 'bop') { toast(t('poof')); if (e.bad) A.badSound(e.bad); }
    if (e.type === 'checkpoint') { toast(t('checkpoint')); saveCheckpoint(); }
    if (e.type === 'attack_warn') toast(t('atk_' + e.look));
    if (e.type === 'attack') { if (!A.bossSound(e.look)) A.play('attack_' + e.kind); }
    if (e.type === 'sign' && e.boss && e.i === 0) { toast(t('boss_here_' + w.lvl.world)); if (w.lvl.world === 'rb') A.bossSound('roar'); }
    if (e.type === 'sign' && e.boss && w.lvl.parade && e.i === w.lvl.parade && (w.paradeWorlds || []).length) { toast(t('parade')); A.play('cheer'); }
    if (e.type === 'boss_win') { A.laugh(WORLDS[w.lvl.world].voice); if (w.lvl.world === 'x5') A.bossSound('moo'); toast(t('end_' + w.lvl.world)); }
    if (e.type === 'finish') { G.over = true; setTimeout(() => finish(), 1400); }
    if (e.type === 'boss_done') { G.over = true; setTimeout(() => bossWin(), 300); }
  }
}
// v0.6b (B5): first-use one-line tips for the double jump, the Tail Spin and the Slide (once per player, never in the first level)
function moveTips(w) {
  if (G.firstEver || w.boss) return;
  const tips = S.pd.progress.tips || (S.pd.progress.tips = {}), f = w.fox;
  const once = (k) => { if (tips[k]) return false; tips[k] = 1; store.saveProgress(S.pd); tip(t('tip_' + k)); return true; };
  if (!tips.slide && f.ground && SIM.solidsAt(w).some((s) => s.x0 > f.x + 1 && s.x0 < f.x + 6 && s.bot >= f.y + 0.7 && s.bot <= f.y + 1.2 && s.top - s.bot < 2)) return once('slide');
  if (!tips.dj && !f.ground && f.held && f.vy < 2 && f.vy > -1 && !f.dj && f.jy !== null) return once('dj');
  if (!tips.glide && !f.ground && f.vy < -9 && !f.glide && f.dj) return once('glide');
}
function tip(text) {
  const n = $('.htip', G.scr); if (!n) return;
  n.textContent = text; n.classList.remove('show'); void n.offsetWidth; n.classList.add('show'); A.play('focus', { gain: 0.6 }); clearTimeout(G.tipT); G.tipT = setTimeout(() => n.classList.remove('show'), 4300);
}
function saveAnswer() {
  const pd = S.pd, att = pd.attempts[pd.attempts.length - 1];
  if (att && !att._saved) { att._saved = true; store.saveGate(pd, { factIds: [att.factId], attempts: [{ ...att, _saved: undefined }], keepRun: true }); }
}
const levelIdOf = () => (G ? G.levelId : null);
function saveCheckpoint() {
  const w = G.w, pd = S.pd;
  pd.run = { kind: 'level', v4: true, levelId: G.levelId, playCount: G.rec.plays, timer: w.timer, penalty: w.penalty, acorns: w.acorns, answers: w.answers, parts: w.partsGot.slice(), done: w.bays.map((b, i) => (b.state === 'done' ? i : -1)).filter((i) => i >= 0), day: today() };
  store.saveRun(pd);
}
function hud() {
  const w = G.w, scr = G.scr;
  const b = w.bays.find((x) => x.state === 'ask') || (w.boss && w.boss.q ? w.boss : null);
  const q = b && b.q;
  // v0.5a: the sum stays on screen during the whole run (the last solved one with a tick between bays)
  const lr = G.lastRight, sum = q ? `${q.again ? t('again_tag') + ' ' : ''}${fx(q.a, q.b)} = ?` : lr ? `✓ ${fx(lr.a, lr.b)} = ${lr.c}` : '';
  const hs = $('.hsum', scr); if (hs.textContent !== sum) hs.textContent = sum;
  hs.classList.toggle('show', !!sum); hs.classList.toggle('solved', !q && !!lr);
  // question dots: 1 per question, filled when it is answered
  const nq = G.ctx.total ? G.ctx.total() : QUESTIONS[G.levelId] || 6, nd = w.answers.length, qd = $('.hqd', scr), key = `${nq}:${nd}:${q ? 1 : 0}`;
  if (!w.boss && qd.dataset.k !== key) { qd.dataset.k = key; qd.innerHTML = Array.from({ length: nq }, (_, i) => `<i class="${i < nd ? 'on' : i === nd && q ? 'now' : ''}"></i>`).join(''); }
  // v0.6 (A4): first-try sparks (a miss never takes one away)
  const ok = $('.hok b', scr), okt = String(w.sparks || 0); if (ok.textContent !== okt) ok.textContent = okt;
  if (G.sparkPop) { G.sparkPop = false; const h = $('.hok', scr); h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
  $('.hsum', scr).classList.toggle('again', !!(q && q.again));
  // v0.6 (A3): the assist shows split dots and a one-line strategy under the sum (all 3 platforms stay)
  const hh = $('.hhint', scr), hk = q && q.assist ? q.factId + ':' + q.i : '';
  if (hh.dataset.k !== hk) { hh.dataset.k = hk; hh.innerHTML = ''; hh.classList.toggle('hidden', !hk); if (hk) fillHint(hh, q); }
  if (w.mode === 'card') { const cl = $('.cardlayer', scr); const lk = w.modeT < C.CARD_MIN_S; if (cl.classList.contains('locked') !== lk) cl.classList.toggle('locked', lk); }
  if (!w.boss) {
    const tt = fmtTime(w.timer + w.penalty) + (w.penalty ? ` (${t('plus_s', { s: Math.round(w.penalty / 60) })})` : ''); const ht = $('.htime', scr); if (ht.textContent !== tt) ht.textContent = tt;
    const hb0 = w.hard ? G.rec.bestHard : G.rec.bestSteps, bt = hb0 ? t(w.hard ? 'best_hard_t' : 'best_t', { t: fmtTime(hb0) }) : ''; const hb = $('.hbest', scr); if (hb.textContent !== bt) hb.textContent = bt;
  }
  else { $('.htime', scr).classList.add('hidden'); $('.hbest', scr).classList.add('hidden'); qd.classList.add('hidden'); const bb = $('.hbops', scr), n = w.boss.bops + ':' + (G.ctx.left ? G.ctx.left() : 0); if (bb.dataset.n !== n) { bb.dataset.n = n; bb.innerHTML = Array.from({ length: Math.max(C.BOSS_BOPS, w.boss.bops + (G.ctx.left ? G.ctx.left() : 0) + (w.boss.q ? 1 : 0)) }, (_, i) => `<i class="${i < w.boss.bops ? 'on' : ''}"></i>`).join(''); } }
  const ac = $('.hacorn b', scr), an = String(w.acorns); if (ac.textContent !== an) ac.textContent = an;
  const hp = $('.hpow', scr);
  if (w.power) { if (hp.dataset.p !== w.power) { hp.dataset.p = w.power; hp.innerHTML = ''; hp.appendChild(iconCanvas(w.power, 34)); } hp.style.setProperty('--k', String(Math.max(0, w.powerT / C.POWER_S))); hp.classList.add('show'); }
  else if (hp.dataset.p) { hp.dataset.p = ''; hp.innerHTML = ''; hp.classList.remove('show'); }
}
function toast(text) {
  const n = $('.toast', G.scr); if (!n) return;
  n.textContent = text; n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
}
// ---- v0.6 Fix-it card (A1): the strategy with its last step blank, and 3 big shuffled buttons (locked for 2 s) ----
// Facts with no sub-step (x1, x10) ask "How many dots?". A wrong tap only wobbles; the right tap fills in the answer and closes it.
function showCard(card) {
  const q = card.q, layer = $('.cardlayer', G.scr);
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k);
  const plain = sc.kind === 'one' || sc.kind === 'ten';
  const lines = plain ? [t('card_dots')] : strategyLines({ ...sc, c: '?' });
  const node = el(`<div class="almost strategy fix"><h2>${t('fix_title')}</h2><p class="cf">${esc(t('card_fact', { a: tb, b: k, c: '?' }))}</p>
    <p class="strat">${lines.map(esc).join('<br>')}</p><div class="cdots ${plain ? 'plain' : 'split'}"></div>
    <div class="fixbtns">${card.opts.map((v, i) => `<button class="fixb" data-k="${i}" aria-label="${v}"><small>${i + 1}</small>${v}</button>`).join('')}</div>
    <p class="cgo">${t('card_pick')}</p></div>`);
  if (plain) $('.cdots', node).appendChild(dots(tb, k, { max: 200, maxH: 120 })); else splitDots($('.cdots', node), sc);
  layer.innerHTML = ''; layer.appendChild(node); layer.classList.add('show', 'locked');
}
function cardSolved(card) {
  const layer = $('.cardlayer', G.scr), q = card.q; if (!layer) return;
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k), plain = sc.kind === 'one' || sc.kind === 'ten';
  const cf = $('.cf', layer); if (cf) cf.textContent = t('card_fact', { a: tb, b: k, c: sc.c });
  const st = $('.strat', layer); if (st && !plain) st.innerHTML = strategyLines(sc).map(esc).join('<br>');
  const b = $(`.fixb[data-k="${card.right}"]`, layer); if (b) b.classList.add('ok');
  const g = $('.cgo', layer); if (g) g.textContent = t('card_yes');
  layer.classList.add('solved');
}
// v0.6 (A3) assist hint: split dots + one line, the answer left as '?'
function fillHint(box, q) {
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k);
  const lines = sc.kind === 'one' || sc.kind === 'ten' ? [t('card_dots')] : strategyLines({ ...sc, c: '?' });
  box.appendChild(el(`<p class="hl">${esc(lines[lines.length - 1])}</p>`));
  const d = el('<div class="cdots split mini"></div>'); box.appendChild(d); splitDots(d, sc, 54);
}
// v0.6 (B9): a dodged boss attack; the first one in each world gives the boss-friend sticker
function dodged() {
  const wd = worldOf(G.levelId), pd = S.pd, f = pd.progress.friends || (pd.progress.friends = []);
  if (G.w.boss && !f.includes(wd)) { f.push(wd); store.saveProgress(pd); G.friendNew = true; toast(t('friend_got')); A.play('friend', { when: 0.2 }); }
  else { toast(t('dodged')); A.play('dodge'); }
}
export function strategyLines(sc) {
  const { t: tb, k, c } = sc;
  if (sc.kind === 'one') return [t('st_one', { k: tb })];
  if (sc.kind === 'double') return [t('st_double', { k }), t('st_sum', { x: k, y: k, c })];
  if (sc.kind === 'ten') return [t('st_ten', { k, c })];
  if (sc.kind === 'half') return [t('st_half', { k, d: sc.d, c })];
  if (sc.kind === 'nine') return [t('st_nine', { k, d: sc.d, c })];
  if (sc.kind === 'split') return [t('st_split', { t: tb, k, p: sc.pq[0], q: sc.pq[1] }), t('st_sum', { x: sc.sum[0], y: sc.sum[1], c })];
  return [t('st_count', { seq: countSeq(tb, k), c })];
}
// Dot blocks side by side ("+" between them); for x9 the 10th row is faded (take away 1 group).
function splitDots(box, sc, maxH = 130) {
  const total = sc.parts.reduce((n, p) => n + p[0], 0);
  sc.parts.forEach(([r, cc], i) => {
    if (i) box.appendChild(el('<b class="plus">+</b>'));
    const blk = el(`<div class="blk"><span class="bl">${fx(r, cc)}</span></div>`);
    blk.prepend(dots(r, cc, { max: 200, maxH: Math.max(14, Math.round(maxH * r / total)), fade: sc.minus ? (row) => row >= r - sc.minus : null }));
    box.appendChild(blk);
  });
}
function hideCard() { const layer = $('.cardlayer', G.scr); layer.classList.remove('show'); layer.innerHTML = ''; }
// One short strategy line per table (simple English, numbers as digits).
export function strategyText({ t: tb, k, c }) {
  if (tb === 2) return t('mp_double', { n: k, c });
  if (tb === 10) return t('mp_ten', { n: k, c });
  if (tb === 5) return t('mp_five', { n: k, c, d: k * 10 });
  if (tb === 4) return t('mp_four', { n: k, d: 2 * k, c });
  if (tb === 9) return t('mp_nine', { n: k, d: 10 * k, c });
  return t('mp_count', { seq: countSeq(tb, k), c });
}
// ---- pause (S9) ----
function openPause() {
  if (!G || G.over) return;
  G.pausedMenu = true; input.clear();
  const sc = S.pd.progress.scroller, m = $('.menu', G.scr), rec = G.rec;
  const ghostOk = rec.medal >= 1 && S.pd.ghosts[G.levelId];
  m.innerHTML = `<div class="pmenu"><h2>${t('paused')}</h2><button class="btn go goon">${t('go_on')}</button><button class="btn alt again">${t('start_again')}</button>${G.w.checkpoint && !G.w.boss && S.pd.run && S.pd.run.levelId === G.levelId ? `<button class="btn alt fromflag">${t('from_flag')}</button>` : ''}
    ${ghostOk ? `<button class="btn alt tog gh">${t('ghost')} <b>${rec.ghostOn !== false ? t('on') : t('off')}</b></button>` : ''}
    ${G.w.boss ? '' : `<button class="btn alt tog tm">${t('timer')} <b>${sc.timerVisible ? t('show') : t('hide')}</b></button>`}
    <button class="btn alt tog snd">${t('sound')} <b>${S.settings.sound ? t('on') : t('off')}</b></button><button class="btn alt tog mus">${t('music')} <b>${S.settings.music ? t('on') : t('off')}</b></button>
    <button class="btn alt tog calmb">${t('calm')} <b>${sc.calm ? t('on') : t('off')}</b></button>
    <button class="btn alt tomap">${t('to_map')}</button><p class="small">${t('hold_r')}</p></div>`;
  m.classList.add('show');
  const tap = () => A.play('ui_tap');
  $('.goon', m).addEventListener('click', () => { tap(); closePause(); });
  const { again, exit } = G;
  $('.again', m).addEventListener('click', () => { tap(); bumpRestart(); quit(); S.pd.run = null; store.saveRun(S.pd); again(); });
  // v0.5a quick win 7: 'Try from flag' starts again at the flag (the checkpoint save), keeping the sums already done there
  const ff = $('.fromflag', m); if (ff) ff.addEventListener('click', () => { tap(); quit(); again(); });
  $('.tomap', m).addEventListener('click', () => { tap(); quit(); S.pd.run = null; store.saveRun(S.pd); exit(); });
  const gh = $('.gh', m); if (gh) gh.addEventListener('click', () => { tap(); rec.ghostOn = rec.ghostOn === false; G.ghostData = rec.ghostOn ? S.pd.ghosts[G.levelId] : null; store.saveLevel(S.pd, G.levelId); openPause(); });
  const tm = $('.tm', m); if (tm) tm.addEventListener('click', () => { tap(); sc.timerVisible = !sc.timerVisible; for (const s of ['.htime', '.hbest']) $(s, G.scr).classList.toggle('hidden', !sc.timerVisible); store.saveProgress(S.pd); openPause(); });
  $('.snd', m).addEventListener('click', () => { S.settings.sound = !S.settings.sound; A.setSound(S.settings.sound); store.saveSettings(S.settings); tap(); openPause(); });
  $('.mus', m).addEventListener('click', () => { S.settings.music = !S.settings.music; A.setMusic(S.settings.music); store.saveSettings(S.settings); tap(); openPause(); });
  $('.calmb', m).addEventListener('click', () => {
    tap(); setCalmAll(sc, !sc.calm); store.saveProgress(S.pd);
    const c = calmOf(sc); G.calm = c; setView({ shake: c.shake, fewFx: c.fewFx }); A.setCalm(c); G.w.slow = c.slow ? C.CALM_SLOW : 1;
    for (const s of ['.htime', '.hbest']) $(s, G.scr).classList.toggle('hidden', !sc.timerVisible);
    openPause();
  });
}
function closePause() { if (!G) return; G.pausedMenu = false; const m = $('.menu', G.scr); m.classList.remove('show'); m.innerHTML = ''; input.clear(); }
function quit() { if (!G) return; G.over = true; G.doneDrawing = true; input.unbind(); removeEventListener('resize', G.fit); G = null; }

// ---- results (S10) ----
function medalFor(levelId, steps, rec) {
  const T = targets(levelId), s = steps / 60; // targets come from the measured expert times (experts.js)
  let m = 1; if (s <= T.silver) m = 2; if (s <= T.gold) m = 3;
  const isBest = rec.bestSteps === null || steps < rec.bestSteps;
  if (m === 3 && rec.medal >= 3 && isBest && rec.bestSteps !== null) m = 4; // Fox Medal: gold already earned, then a new best inside gold
  return m;
}
async function finish() {
  const Gs = G, w = Gs.w, pd = S.pd, rec = Gs.rec, levelId = Gs.levelId, d = today();
  input.unbind(); removeEventListener('resize', Gs.fit); Gs.doneDrawing = true;
  const steps = w.timer + w.penalty, firstPlay = rec.plays === 0; // Hard mode: +5 s per miss (normal mode: penalty is always 0)
  // v0.6b (D): Hard-mode best times are kept apart (bestHard); the medal still follows the time with the extra seconds
  const hardRun = !!w.hard, bestKey = hardRun ? 'bestHard' : 'bestSteps', prevBest = rec[bestKey] ?? null;
  const m = medalFor(levelId, steps, { ...rec, bestSteps: prevBest });
  const isBest = prevBest === null || steps < prevBest;
  const oldBest = prevBest;
  // v0.6 (A4): sparks = first-try right answers of planned questions ('Again!' questions do not count); 6 sparks = the Brain badge
  const sparks = w.answers.filter((a) => a.first && !a.again).length, misses = w.answers.filter((a) => !a.first).length;
  const brain = sparks >= C.SPARKS_FOR_BADGE && !Gs.resume;
  // v0.5b2 score: right answers, parts found, seconds faster than the goal time (the silver line); v0.6: speed only with at most 1 miss, max 200
  const score = scoreFor({ right: sparks, parts: w.partsGot.length, steps, goalSteps: targets(levelId).silver * 60, misses });
  if (pd.progress.restarts) delete pd.progress.restarts[levelId];
  const oldScore = rec.bestScore || 0, newScore = score.total > oldScore && rec.plays > 0; rec.bestScore = Math.max(oldScore, score.total);
  rec.plays++; rec.medal = Math.max(rec.medal, m); rec.brainStar = rec.brainStar || brain; rec.finishedOn = d;
  if (isBest) rec[bestKey] = steps;
  const sc = pd.progress.scroller;
  sc.acornsTotal = (sc.acornsTotal || 0) + w.acorns;
  const earned = sc.unlocked.includes(levelId); // false only when TEST_UNLOCK_ALL let a locked level be played
  if (earned) delete rec.testOnly; else rec.testOnly = true; // unlocks are never removed, so not unlocked = never earned
  const nx = nextLevel(levelId); if (earned && nx && !sc.unlocked.includes(nx)) sc.unlocked.push(nx);
  recordLevel(sc, levelId, w.answers); // L1 misses come back in L2
  pd.run = null; store.saveRun(pd);
  let ghost = null;
  if (isBest && !Gs.resume && !hardRun) { ghost = { samples: Gs.samples, steps }; pd.ghosts[levelId] = ghost; }
  pd.history = [...(pd.history || []), { day: d, level: levelId, steps, medal: m, right: sparks, notYet: misses }].slice(-C.HISTORY_KEEP);
  await store.saveLevel(pd, levelId, { ghost });
  store.saveGate(pd, { keepRun: true, history: pd.history[pd.history.length - 1] });
  G = null;
  results({ hardRun, perfect: sparks >= C.SPARKS_FOR_BADGE && !misses && !Gs.resume, acornsBefore: (sc.acornsTotal || 0) - w.acorns, levelId, steps, penalty: w.penalty, m, isBest, oldBest, brain, acorns: w.acorns, score, newScore, bestScore: rec.bestScore, missed: [...Gs.ctx.missedHere], firstPlay, exit: Gs.exit, again: Gs.again, nx });
}
function results({ hardRun = false, perfect = false, acornsBefore = null, levelId, steps, penalty = 0, m, isBest, oldBest, brain, acorns, missed, firstPlay, exit, again, nx, score = null, newScore = false, bestScore = 0 }) {
  A.play(m >= 3 ? 'cheer' : 'medal');
  const T = targets(levelId);
  // v0.6b (C, founder call): after a perfect Level 1 (6 sparks, no miss) the boss of that world can be played next. Optional:
  // Level 2 stays open and stays the normal next step on the map.
  const jb = perfect && !isBoss(levelId) && levelNo(levelId) === 1 ? CHAIN.find((id) => isBoss(id) && worldOf(id) === worldOf(levelId)) : null;
  const names = ['', 'medal_bronze', 'medal_silver', 'medal_gold', 'medal_fox'];
  const nextT = m === 1 ? T.silver : m === 2 ? T.gold : null;
  const scr = show('results', `<div class="res"><div class="rleft"><div class="medal m${m}" aria-label="${t(names[m])}"><span></span></div><h1>${t(names[m])}</h1>
    ${brain ? `<p class="brain"><i class="bstar"></i>${t('brain_star')} <small>${t('brain_star_hint')}</small></p>` : ''}</div>
    <div class="rright"><p class="rt"><span>${t('time')}</span><b>${fmtTime(steps)}</b>${isBest && oldBest !== null ? `<em>${t('new_best')}</em>` : ''}</p>
    <p class="rt rbest"><span>${t(hardRun ? 'best_hard' : 'best')}</span><b>${fmtTime(isBest ? steps : oldBest)}</b></p>
    ${penalty ? `<p class="rt hardrow"><span>${t('hard_extra')}</span><b>${t('plus_s', { s: Math.round(penalty / 60) })}</b></p>` : ''}
    <p class="rt"><span>${t('acorns')}</span><b><i class="ac"></i>${acorns}</b></p><div class="fuelslot"></div>
    ${score ? `<div class="scoreb" aria-label="${t('score_total', { n: score.total })}"><p class="sl" data-v="${score.right}"><span>${t('score_right')}</span><b>0</b></p><p class="sl" data-v="${score.parts}"><span>${t('score_parts')}</span><b>0</b></p>${score.speedOn === false ? '' : `<p class="sl" data-v="${score.speed}"><span>${t('score_speed', { s: score.faster })}</span><b>0</b></p>`}<p class="sl tot" data-v="${score.total}"><span>${t('score')}</span><b>0</b></p>${newScore ? `<p class="newscore hidden">${t('new_best_score')}</p>` : ''}</div>` : ''}
    ${nextT && !firstPlay ? `<p class="small">${t('faster', { t: fmtTarget(nextT) })}</p>` : ''}
    ${m >= 1 && firstPlay ? `<p class="small">${t('ghost_hint')}</p>` : ''}
    ${missed.length ? `<div class="lookagain"><h3>${t('look_again')}</h3><div class="las"></div></div>` : ''}
    ${jb ? `<div class="jbox"><p class="small">${t('jump_boss_line')}</p><button class="btn alt jumpboss">${t('jump_boss')}</button></div>` : ''}
    <div class="row"><button class="btn alt again">${t('replay')}</button>${nx ? `<button class="btn go nextb">${t('next_level')}</button>` : ''}<button class="btn alt tomap">${t('to_map')}</button></div></div></div>`);
  if (score) countUp(scr, newScore || (isBest && oldBest !== null));
  // v0.6b (B8): the Squad fuel bar fills with this level's acorns; a newly opened look is named (and put on)
  const fresh = newLooks(S.pd); if (fresh.length) { store.saveProgress(S.pd); setView({ looks: wearing(S.pd) }); }
  $('.fuelslot', scr).appendChild(fuelNode(acornsBefore ?? fuelTotal(S.pd), fuelTotal(S.pd), fresh));
  const jbb = $('.jumpboss', scr);
  if (jbb) jbb.addEventListener('click', () => { A.play('ui_tap'); const sc = S.pd.progress.scroller;
    if (sc.unlocked.includes(levelId) && !sc.unlocked.includes(jb)) { sc.unlocked.push(jb); store.saveProgress(S.pd); }
    removeEventListener('keydown', key); exit(jb); });
  const las = $('.las', scr);
  if (las) for (const id of missed.slice(0, 3)) { const [a, b] = parseFact(id); const tb = tableFor(levelId, id); const [x, y] = a === tb ? [a, b] : [b, a]; const n = el(`<div class="la"><b>${t('fact', { a: x, b: y, c: x * y })}</b></div>`); n.appendChild(dots(x, y, { max: 140, maxH: 40 })); las.appendChild(n); }
  $('.again', scr).addEventListener('click', () => { A.play('ui_tap'); again(); });
  $('.tomap', scr).addEventListener('click', () => { A.play('ui_tap'); exit(); });
  const nb = $('.nextb', scr); if (nb) nb.addEventListener('click', () => { A.play('ui_tap'); exit(nx); });
  try { (nb || $('.again', scr)).focus({ preventScroll: true }); } catch { /* fine */ } // v0.5a: Next is already selected
  const key = (e) => { if (S.screen !== 'results') return removeEventListener('keydown', key); if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); removeEventListener('keydown', key); (nb || $('.again', scr)).click(); } };
  addEventListener('keydown', key);
}
// v0.5b2: the score lines count up one by one with a real "ching"; a new best score or time gets confetti
function countUp(scr, party) {
  const lines = $$('.scoreb .sl', scr); let i = 0; const fmt = (n) => n.toLocaleString(S.lang === 'de' ? 'de-CH' : 'en');
  const nextLine = () => {
    if (S.screen !== 'results') return; const L = lines[i++]; if (!L) { if (party) { const c = el('<div class="confetti"></div>'); scr.appendChild(c); const ns = $('.newscore', scr); if (ns) ns.classList.remove('hidden'); A.play('cheer'); } return; }
    const v = +L.dataset.v, b = $('b', L), t0 = performance.now();
    const step = () => { if (S.screen !== 'results') return; const k = Math.min(1, (performance.now() - t0) / 350); b.textContent = fmt(Math.round(v * k)); if (k < 1) requestAnimationFrame(step); else { L.classList.add('on'); A.play('score_line'); setTimeout(nextLine, 260); } };
    step();
  };
  setTimeout(nextLine, 500);
}
async function bossWin() {
  const Gs = G, pd = S.pd, rec = Gs.rec, d = today();
  input.unbind(); removeEventListener('resize', Gs.fit);
  rec.plays++; rec.medal = Math.max(rec.medal, 1); rec.finishedOn = d;
  if (pd.progress.restarts) delete pd.progress.restarts[Gs.levelId];
  const friendNew = !!Gs.friendNew;
  const sc = pd.progress.scroller, nx = nextLevel(Gs.levelId), earned = sc.unlocked.includes(Gs.levelId);
  if (earned) delete rec.testOnly; else rec.testOnly = true; // unlocks are never removed, so not unlocked = never earned
  if (earned && nx && !sc.unlocked.includes(nx)) sc.unlocked.push(nx);
  pd.run = null; store.saveRun(pd); store.saveProgress(pd);
  await store.saveLevel(pd, Gs.levelId);
  G = null;
  const wd = worldOf(Gs.levelId);
  if (wd === 'rb') return finale(Gs);
  A.play('cheer');
  const pa = art(['part', wd]), gold = worldGold(pd, wd), share = !!SHARE_TABLES[wd];
  const scr = show('bosswin', `<div class="bw"><h1>${t('boss_win')}</h1><div class="bwrow"><div class="bwfox"></div><div class="bwboss">${bossImg(wd, 'friendly', 'bwimg')}</div></div><p class="bwline">${t('end_' + wd)}</p>
    <p class="bwpart">${pa ? `<img class="bwpimg ${gold ? 'gold' : ''}" src="${pa.img.src}" alt="">` : ''}${t('part_added_' + wd)} ${gold ? t('part_is_gold') : t('parts_n', { n: partsFound(pd, wd), m: partsMax(wd) })}</p>
    ${friendNew ? `<p class="bwfriend">${t('friend_line')}</p>` : ''}
    <div class="row">${share ? `<button class="btn alt sharedoor">${t('share_door')}</button>` : ''}<button class="btn go tomap">${t('to_map')}</button></div></div>`);
  A.play(gold ? 'part_gold' : 'part', { when: 0.8 });
  if (share) $('.sharedoor', scr).addEventListener('click', () => { removeEventListener('keydown', key); A.play('ui_tap'); shareDoorScreen(wd, () => Gs.exit(null, { boss: true })); });
  $('.bwfox', scr).appendChild(foxCanvas('dance1', 200, 'joy'));
  $('.tomap', scr).addEventListener('click', () => { removeEventListener('keydown', key); A.play('ui_tap'); Gs.exit(null, { boss: true }); });
  // hotfix: keyboard players can leave the win screen with Enter or Space (it had no key before)
  const key = (e) => { if (S.screen !== 'bosswin') return removeEventListener('keydown', key); if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); $('.tomap', scr).click(); } };
  setTimeout(() => addEventListener('keydown', key), 600);
}
// v0.4.1 finale after the Rainbow Dragon: "You did it!" with the friend parade (all 10 bosses, friendly). Tap or any key skips it.
function finale(Gs) { return launch(Gs, () => finaleParade(Gs)); }
// v0.5b2 launch after the Rainbow boss: the shuttle on its pad, "3, 2, 1... Go!" (big text, real glockenspiel ticks), lift-off with a rainbow trail
function launch(Gs, then) {
  const sh = art(['shuttle', 'full']); A.stopMusic();
  const scr = show('launch', `<div class="launch" role="dialog" aria-label="${t('launch_title')}"><h1>${t('launch_title')}</h1><div class="lpad">${sh ? `<img class="ship" src="${sh.img.src}" alt="">` : ''}<div class="trail"></div></div><div class="lfriends">${['x2', 'x10', 'x5', 'x3', 'x4', 'x9', 'x6', 'x8', 'x7', 'rb'].map((wd) => bossImg(wd, 'friendly', 'lfimg')).join('')}</div><div class="count" aria-live="assertive"></div><p class="finskip">${t('fin_skip')}</p></div>`);
  const cnt = $('.count', scr), seq = ['3', '2', '1...', t('launch_go')]; let i = 0, done = false, tm = null;
  const go = () => { if (done) return; done = true; clearTimeout(tm); removeEventListener('keydown', key); then(); };
  const key = (e) => { e.preventDefault(); go(); };
  const tick = () => { if (done || S.screen !== 'launch') return; if (i < seq.length) { cnt.textContent = seq[i]; cnt.classList.remove('pop'); void cnt.offsetWidth; cnt.classList.add('pop'); A.play(i < 3 ? 'count' : 'rocket', i < 3 ? {} : {}); if (i === 3) { A.play('rumble'); scr.classList.add('liftoff'); } i++; tm = setTimeout(tick, i <= 3 ? 1000 : 3200); } else go(); };
  tm = setTimeout(tick, 900);
  setTimeout(() => { if (!done) { scr.addEventListener('click', go); addEventListener('keydown', key); } }, 400);
}
function finaleParade(Gs) {
  A.play('fanfare_win'); setTimeout(() => A.play('cheer'), 900);
  const friends = ['rb', 'x2', 'x10', 'x5', 'x3', 'x4', 'x9', 'x6', 'x8', 'x7'].map((wd, i) => `<span class="pf pf${i}">${bossImg(wd, 'friendly', 'pfimg')}</span>`).join('');
  const scr = show('finale', `<div class="fin" role="dialog" aria-label="${t('fin_title')}"><div class="confetti"></div><h1>${t('fin_title')}</h1><p class="finline">${t('end_rb')}</p>
    <div class="parade">${friends}</div><div class="finfox"></div><p class="finskip">${t('fin_skip')}</p></div>`);
  $('.finfox', scr).appendChild(foxCanvas('dance1', innerHeight < 520 ? 96 : 170, 'joy'));
  let done = false; const go = () => { if (done) return; done = true; clearTimeout(tm); removeEventListener('keydown', key); A.play('ui_tap'); Gs.exit(null, { boss: true }); };
  const key = (e) => { e.preventDefault(); go(); };
  setTimeout(() => { if (!done) { scr.addEventListener('click', go); addEventListener('keydown', key); } }, 400); // a short guard so the last jump press does not skip it
  const tm = setTimeout(go, 12000);
}
export function levelTitle(id) { return t('lv_' + id); }
export { fmtTarget };
export const live = () => G;
// v0.6b (B8) Squad fuel bar (also used on the map and the fuel screen): fills from 'from' acorns to 'to' acorns
export function fuelNode(from, to, fresh = [], { big = false } = {}) {
  const b1 = fuelBar(to), b0 = fuelBar(from), same = b0.next === b1.next;
  const n = el(`<div class="fuel ${big ? 'big' : ''}" role="img" aria-label="${t('fuel')}"><span class="fl">${t('fuel')}</span><span class="fbar"><i></i></span>
    <span class="fnext">${b1.next ? t('fuel_next', { n: b1.left, item: t('look_' + b1.next.id) }) : t('fuel_all')}</span>${fresh.map((id) => `<b class="fnew">${t('fuel_new', { item: t('look_' + id) })}</b>`).join('')}</div>`);
  const bar = $('.fbar', n); bar.style.setProperty('--k', String(same ? b0.k : 0));
  requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty('--k', String(b1.k))));
  if (fresh.length) setTimeout(() => A.play('part_gold'), 900);
  return n;
}

