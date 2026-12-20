// Playing one level (S6 to S10): fixed 60 Hz steps of the pure simulation, drawing, HUD, the "Almost!" card,
// pause, ghost, checkpoint save, and the results with medals.
import { CONFIG as C, targets, hardLimitS, medalForSparks, sparkBonus } from './config.js';
import { S, t, show, el, $, $$, today, dots, esc, fx, lang, qPrompt, qPromptHtml, qSolved, qSolvedHtml, layoutVoicePop } from './ui.js';
import { ICON } from './art.js';
import * as A from './audio.js';
import * as store from './store.js';
import * as input from './input.js';
import * as SIM from './sim.js';
import { draw, effects, resetView, setView, lastGhostAlpha, VW, VH, iconCanvas, foxCanvas, foxBox, warnBoxes, viewCam, slideTipKey, CITY_BAD, FAC_BAD } from './render.js';
import { equippedGear, ghostEnabled, setGhostEnabled } from './gear.js';
import { makeCtx, QUESTIONS, recordLevel, tableFor, strategyFor, strategyCard, cardTable, countSeq } from './questions.js';
import { trickCardLines } from './tricks.js';
import { calmOf, setCalm as setCalmAll, plainMoves } from './player.js';
import { nextLevel, isBoss, fileOf, worldOf, WORLDS, BOSSES, bossAttacks, BOSS_IDS, levelNo, CHAIN , tableOf } from './levels.js';
import { fuelBar, newLooks, wearing, total as fuelTotal } from './fuel.js';
import { bossImg, shareDoorScreen } from './screens.js';
import { art, preloadHero } from './artpack.js';
import { parseFact } from './facts.js';
import { layoutId, ghostFor, ghostKey, bestOf, setBest, setHardTime } from './layout.js';
import { addPart, partsFound, partsMax, worldGold, SHARE_TABLES, PART_WORLDS, worldBeaten } from './b2.js';
import { isInv, invLayoutId, recordDayPlayed, completeDailySlot } from './pedagogy.js';

const levels = {};
export async function loadLevel(id) {
  if (!levels[id]) { const r = await fetch(new URL(`../levels/${fileOf(id)}.json`, import.meta.url)); const wd = worldOf(id), B = isBoss(id) ? BOSSES[wd] : null; levels[id] = { ...(await r.json()), world: wd, ...(B ? { attacks: bossAttacks(wd, C.WORLD_MOVES), parade: B.parade || 0 } : {}) }; }
  return levels[id];
}
export const fmtTime = (steps) => { const s = steps / 60; const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
const fmtTarget = (secs) => `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
const HERO_VO = { fox: 'fox', panda: 'pan', frog: 'frg', owl: 'owl' };
const voLang = () => (S.settings && S.settings.lang) || 'en';
const vo = (id) => A.playVoice(id, voLang());
let G = null; // the running game
export const isRunning = () => !!(G && !G.over);
export function pauseGame() { if (G && !G.over && !G.pausedMenu) openPause(); }
self.__tsGame = () => (G ? { level: G.levelId, mode: G.w.mode, timer: G.w.timer, penalty: G.w.penalty, hard: G.w.hard, slow: G.w.slow, right: G.w.rightCount, gone: G.w.bays.map((b) => b.gone.slice()), assist: G.w.bays.map((b) => !!(b.q && b.q.assist)), review: G.w.bays.map((b) => !!(b.q && b.q.review)), fox: { x: G.w.fox.x, y: G.w.fox.y, vx: G.w.fox.vx, pend: !!G.w.fox.pend, push: G.w.fox.push, wobble: G.w.fox.wobble, vy: G.w.fox.vy, ground: G.w.fox.ground, slide: G.w.fox.slide, glide: G.w.fox.glide, dj: G.w.fox.dj }, parts: G.w.partsGot.slice(), finished: G.w.finished, qi: G.w.qi, card: !!G.w.card, power: G.w.power, shards: (G.w.shards || []).length, shardsTotal: G.shardsTotal || 0, ghostAlpha: lastGhostAlpha(), calmThink: !!(G.ctx && G.ctx.calmThink), form: G.w.bays[G.w.qi] && G.w.bays[G.w.qi].q ? G.w.bays[G.w.qi].q.form : null, boss: G.w.boss && { bops: G.w.boss.bops, phase: G.w.boss.phase } } : null);

const SOUNDS = { jump: 'jump', jump_big: 'jump_big', land: 'land', mushroom: 'mushroom', pit: 'pit', pit_back: 'pit_back', sign: 'sign', acorn: 'acorn', flower: 'flower', trick: 'flower',
  power: 'power', power_end: 'power_end', bop: 'bop', bump: 'bump', bubble_pop: 'bubble_pop', right: 'right', wrong: 'wrong', checkpoint: 'checkpoint', finish: 'finish',
  attack_warn: 'attack_warn', boss_bop: 'boss_bop', bubble: 'bubble_in', penalty: 'penalty', jump2: 'jump2', glide: 'glide', slide: 'slide' }; // v0.5 B2 moves
SOUNDS.sign = 'focus'; // v0.5a focus moment: a soft glockenspiel note (real recording) when a sum sign appears

// v0.7b (B2): ready = today's Ready Today list ({ ids }): the run plays on levelId's layout, with no medal, no best time, no ghost,
// no shuttle parts, no Hard extras, and no level record (the level's own medal, best and unlocks are never touched).
export async function playLevel(levelId, { exit, again, ready = null, inv = false, knack = null, mf = false, missionSlot = null }) {
  const isInvRun = !!(inv || isInv(levelId)), isKnackRun = !!knack;
  const layoutIdLoad = isInvRun ? invLayoutId(levelId) : levelId;
  const lvl0 = SIM.ringLevel(await loadLevel(layoutIdLoad));
  const lvl = (ready || isInvRun || isKnackRun) ? { ...lvl0, parts: [], shards: [] } : lvl0;
  const pd = S.pd, d = today();
  const rec = ready ? { bestSteps: null, medal: 0, brainStar: false, plays: (pd.progress.readyPlays || 0), ghostOn: false, ready: true }
    : isKnackRun ? { bestSteps: null, medal: 0, brainStar: false, plays: (pd.progress.knackPlays || 0), ghostOn: false, knack: true }
    : pd.levels[levelId] || (pd.levels[levelId] = { bestSteps: null, medal: 0, brainStar: false, plays: 0, ghostOn: !isInvRun, finishedOn: null, v4: true });
  const resume0 = !ready && !isInvRun && !isKnackRun && pd.run && pd.run.kind === 'level' && pd.run.levelId === levelId && pd.run.playCount === rec.plays ? pd.run : null;
  const sc = pd.progress.scroller;
  const restarts = ((pd.progress.restarts || {})[ready ? 'ready' : isKnackRun ? 'knack' : levelId]) || 0;
  const allowHard = !ready && !isInvRun && !isKnackRun && missionSlot === null && !!sc.hardMode;
  const ctx = makeCtx(pd, levelId, d, rec.plays, { restarts, calm: !!sc.calm, hard: allowHard, ...(ready ? { ready: true, plan: ready.ids } : {}), ...(isInvRun ? { inv: true } : {}), ...(isKnackRun ? { knack: true, knackItems: knack.items } : {}), ...(mf ? { mf: true } : {}) });
  const calm = calmOf(sc);
  const movesOk = !!(C.WORLD_MOVES && !ready && !isKnackRun && !isBoss(levelId) && C.PHYS[lvl.world]);
  const opts = { moves: movesOk && calm.world, inv: isInvRun, knack: isKnackRun, maxBays: isKnackRun ? 4 : 0, clouds: movesOk, /* v0.8 W4b: Cloud Land clouds stay with Plain moves (as plain platforms) */ leaves: movesOk, craters: movesOk, /* v0.8 W13: Moon craters stay with Plain moves (a low step, no bounce) */ /* v0.8 W5: leaf piles too (a low soft step, no bounce) */ rafts: movesOk, /* v0.8 W6: Island rafts too (a still raft) */ portals: movesOk, /* v0.9 S1: Saturn portals stay with Plain moves (grey rings + a bridge; answer portals stay) */ rings: movesOk, /* v0.8 W7: Saturn ring pads too (plain floor rings) */ carts: movesOk, /* v0.8 W8: Red Canyon carts too (parked, Fox runs past) */ lifts: movesOk, /* v0.8 W9: Jupiter lift tubes too (a still tube, Fox runs under the path) */ cannons: movesOk, /* v0.8 W10: Island cannons too (a prop, Fox runs past) */ skis: movesOk, snow: movesOk, city: movesOk, /* v0.9 W9a: the Night City layout keeps its answer portals with Plain moves (footbridge over the gap) */ /* v0.9 W8a: the Snow Land run layout keeps its answer portals with Plain moves */ /* v0.8 W11: Snow Land skis too (they stay in the rack, Fox walks) */ cars: movesOk, /* v0.8 W12: Alps cable cars too (the cabin waits, Fox walks under) */ jumpHelp: !!sc.jumpHelp, autoHelp: true, calm: calm.slow, hard: allowHard, hadParts: ((pd.progress.parts || {})[levelId] || []).slice(), hadShards: ((pd.progress.shards || {})[levelId] || []).slice() };
  // v0.8 W8 (T F): the layout id keys best times, the Hard bolt, ghosts and the checkpoint run ('' = release layout; see layout.js)
  const lid = ready ? '' : layoutId(lvl, { movesOk, moves: opts.moves }), resume = resume0 && (resume0.lid || '') === lid ? resume0 : null;
  setView({ shake: calm.shake, fewFx: calm.fewFx, levelId: ready ? '' : levelId, outfit: C.WORLD_MOVES && !ready ? lvl.world || null : null, hero: S.pid || 'fox', gear: equippedGear(pd) }); // v0.7d: the trick props explain with the level's table (Ready: each fact's own) A.setCalm(calm);
  if (resume) opts.resume = (w) => {
    const done = new Set(resume.done || []);
    w.bays.forEach((b, i) => { if (done.has(i)) { b.state = 'done'; b.open = 1; } });
    const x = lvl.checkpoint + 0.5;
    return { timer: resume.timer, penalty: resume.penalty || 0, rightCount: (resume.answers || []).length, timerOn: true, started: true, restoreHold: true, checkpoint: true, acorns: resume.acorns || 0, answers: resume.answers || [], partsGot: (resume.parts || []).slice(),
      fox: { ...w.fox, x, safe: { x, y: 0 } } };
  };
  const w = SIM.newWorld(lvl, opts);
  if (ready) w.bays.forEach((b, i) => { if (i >= ctx.nQ) { b.state = 'done'; b.open = 1; } }); // fewer than 6 facts: the last bays stand open
  if (lvl.parade) w.paradeWorlds = BOSS_IDS.filter((b) => b !== levelId && sc.unlocked.includes(nextLevel(b))).map(worldOf); // bosses already beaten
  const ghostData = !ready && ghostEnabled(pd, rec) ? ghostFor(pd.ghosts, levelId, lid, !!opts.hard) : null; // v0.8 W8: only this layout's ghost
  A.setOverdrive(false); A.setTrack(A.trackForWorld(lvl.world, !!w.boss));
  if (isKnackRun) setTimeout(() => vo('vo_code_start'), 350);
  const scr = show('play', `<div class="stage"><canvas class="cv"></canvas>
    <div class="hud"><div class="hleft"><div class="hsum" aria-live="polite"></div><div class="hqd" aria-hidden="true"></div><div class="hhint hidden"></div></div><div class="hright"><span class="hmode hidden"></span><span class="hok" aria-label="${t('sparks')}"><i class="spk"></i><b>0</b></span><span class="htime"></span><span class="hbest"></span><span class="hhard hidden">${t('hard')}</span><span class="hshard hidden" aria-label="${t('shards')}"><i class="shg"></i><b>0/0</b></span><span class="hacorn hidden"><i class="ac"></i><b>0</b></span><span class="hblast hidden" role="img"><i></i><i></i><i></i></span><span class="hpow"></span><span class="hbops"></span>
    <button class="icon pauseb" aria-label="${t('pause')}">${ICON.pause}</button></div></div>
    <div class="pad"><div class="rocker-zone" data-rocker role="group" aria-label="${t('left')} / ${t('right_btn')}"><div class="rocker"><span class="rk-l">${ICON.left}</span><span class="rk-thumb" aria-hidden="true"></span><span class="rk-r">${ICON.right}</span></div></div>
    <button class="tb tj" data-btn="jump" aria-label="${t('jump')}">${ICON.jump}</button></div>
    <button type="button" class="zapb hidden" data-btn="zap" aria-label="ZAP">ZAP</button>
    <button class="icon restartb" aria-label="${t('restart')}"><i class="rfill"></i>${ICON.restart}</button>
    <div class="cardlayer"></div><div class="padlayer"></div><div class="toast"></div><div class="htip" aria-live="polite"></div><div class="menu"></div></div>`);
  const stage = $('.stage', scr), cv = $('.cv', scr), g = cv.getContext('2d');
  const firstEver = !Object.values(pd.levels).some((r) => r && r.plays > 0); // v0.6b (B5): the very first level keeps to 1 how-to card, no move tips
  const shardsTotal = (w.pickups || []).filter((p) => p.kind === 'shard').length;
  G = { movesOk, lid, moves0: !!w.moves, ready, inv: isInvRun, knack: isKnackRun, mf: !!mf, missionSlot, firstEver, levelId, lvl, w, ctx, scr, stage, over: false, pausedMenu: false, samples: [], ghostData, shardsTotal, exit, again, rec, resume, lastSave: 0, calm, rHeld: 0, lastRight: null };
  if (w.hard && !w.boss) $('.hhard', scr).classList.remove('hidden');
  bindRestart(scr, w);
  // v0.6 Fix-it card: only its 3 buttons answer it (a tap = a short press of key 1-3, so the simulation stays replayable)
  $('.cardlayer', scr).addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('.fixb'); if (!b || !G || G.w !== w || w.mode !== 'card') return; e.preventDefault(); input.tapPick(+b.dataset.k); });
  // v0.7c (C2) number pad: a tap on a key = a short press of that pad code (so the simulation stays replayable)
  $('.padlayer', scr).addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('.pk'); if (!b || !G || G.w !== w || w.mode !== 'pad') return; e.preventDefault(); input.tapPad(+b.dataset.c); });
  input.setPadCheck(() => !!(G && G.w === w && (w.mode === 'pad' || w.mode === 'padshake')));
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
  if (!sc.timerVisible || isKnackRun || w.noTimer) { $('.htime', scr).classList.add('hidden'); $('.hbest', scr).classList.add('hidden'); }
  if (resume) toast(t('checkpoint'));
  let last = performance.now(), acc = 0;
  const frame = (now) => {
    if (G === null || G.w !== w || G.over && G.doneDrawing) return;
    let dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!S.paused && !G.pausedMenu) {
      acc += dt;
      while (acc >= C.STEP_S) { acc -= C.STEP_S; tick(); if (G.over) break; }
    } else dt = 0;
    if (G.rHeld && cardOpen(w)) G.rHeld = 0; // v0.7a: no restart while the Fix-it card (or the sink before it) is open
    if (G.rHeld && !G.over && now - G.rHeld >= C.RESTART_HOLD_S * 1000) { restartNow(); return; }
    const rf = $('.rfill', scr); if (rf) rf.style.setProperty('--k', G.rHeld ? String(Math.min(1, (now - G.rHeld) / (C.RESTART_HOLD_S * 1000))) : '0');
    g.setTransform(G.scale, 0, 0, G.scale, 0, 0);
    draw(g, w, dt, { ghostAt: ghostAt() });
    hud();
    
  // v1.2.0-c Flip Portal first-play worked example (2-step dot-row visual, skippable)
  if (isInvRun) {
    pd.progress.invExampleSeen = pd.progress.invExampleSeen || {};
    if (!pd.progress.invExampleSeen[levelId]) {
      pd.progress.invExampleSeen[levelId] = true;
      store.saveProgress(pd);
      G.pausedMenu = true;
      const exLayer = $('.cardlayer', scr);
      const exNode = el(`<div class="almost strategy fix flipex"><h2>${t('flip_ex_title')}</h2>
        <p class="exstep">${esc(t('flip_ex_step1'))}</p>
        <div class="cdots divrows"></div>
        <p class="exstep ex2">${esc(t('flip_ex_step2'))}</p>
        <p class="exwhy">${esc(t('flip_ex_why'))}</p>
        <button class="btn go exgo">${t('flip_ex_go')}</button></div>`);
      const dr = $('.divrows', exNode);
      for (let r = 1; r <= 4; r++) {
        const row = el(`<div class="drow"><span class="drn">${r}</span><span class="rdots">${'<i></i>'.repeat(3)}</span></div>`);
        dr.appendChild(row);
      }
      exLayer.innerHTML = ''; exLayer.appendChild(exNode); exLayer.classList.add('show');
      $('.exgo', exNode).addEventListener('click', () => { A.play('ui_tap'); exLayer.classList.remove('show'); exLayer.innerHTML = ''; if (G) G.pausedMenu = false; });
    }
  }

  requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
// v0.7a: a wrong landing runs sink -> Fix-it card -> right tap -> close. Holding R (or the restart button) in that time does nothing,
// so the card is never a way out of the level (QA report 3).
const cardOpen = (w) => w.mode === 'sink' || w.mode === 'card' || w.mode === 'cardok' || w.mode === 'pad' || w.mode === 'padshake'; // v0.7c: the pad too
// v0.5a quick restart: hold R (or the round arrow button) for half a second; no "Are you sure?", no lives.
function bindRestart(scr, w) {
  const mine = () => G && G.w === w && !G.over;
  const kd = (e) => { if (!mine()) { removeEventListener('keydown', kd); removeEventListener('keyup', ku); return; } if (e.code === 'KeyR' && !e.repeat && !G.pausedMenu) { e.preventDefault(); if (!cardOpen(w)) G.rHeld = performance.now(); } };
  const ku = (e) => { if (!mine()) { removeEventListener('keydown', kd); removeEventListener('keyup', ku); return; } if (e.code === 'KeyR') G.rHeld = 0; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
  const b = $('.restartb', scr);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!mine() || G.pausedMenu || cardOpen(w)) return; try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } G.rHeld = performance.now(); b.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { if (G && G.w === w) G.rHeld = 0; b.classList.remove('on'); });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
function bumpRestart() { const r = S.pd.progress.restarts || (S.pd.progress.restarts = {}); const k = G.ready ? 'ready' : G.levelId; r[k] = (r[k] || 0) + 1; store.saveProgress(S.pd); }
function restartNow() {
  const { again } = G; A.play('restart'); bumpRestart();
  quit(); S.pd.run = null; store.saveRun(S.pd); again();
}
function ghostAt() {
  const D = G.ghostData; if (!D || !G.w.started) return null;
  const k = G.w.timer / 6, i = Math.floor(k), s = D.samples;
  if (i >= s.length - 1) return null;
  const a = s[i], b = s[i + 1], f = k - i;
  const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
  const trail = [];
  for (let j = Math.max(0, i - 6); j <= i; j++) trail.push([s[j][0], s[j][1]]);
  trail.push([x, y]);
  return { x, y, face: a[2] & 1 ? -1 : 1, air: !!(a[2] & 2), moving: !!(a[2] & 4), hero: D.hero || S.pid || 'fox', trail };
}
function tick() {
  const w = G.w;
  let b = input.bits();
  if (S.settings.autoRun && w.mode === 'play' && (!w.boss || w.boss.phase !== 'intro') && !(b & 1)) b |= 2;
  SIM.step(w, b, G.ctx);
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
    if (e.type === 'gust' && e.wind) A.play('gust');
    if (e.type === 'cloud_bounce') { A.play('cloudboing'); A.play('cloudspring'); } // v0.8 W4b: a bounce cloud (real ukulele-string boing + real spring release)
    if (e.type === 'leaf_bounce') { A.play('cloudboing'); if (!e.n) A.play('cloudspring'); } /* v0.9 W9a: x9 is Night City, the piles are bounce cushions: no leaf rustle */ // v0.8 W5: a leaf pile (real dry-leaf rustle + a soft real boing on the first bounce)
    if (e.type === 'city_assist') A.play('cloudboost'); if (e.type === 'sign_up') A.play('carend'); if (e.type === 'zap' && w.cityL && w.cityL.mead) A.play(e.kind === 'brake' ? 'pulley' : 'beebuzz'); else if (e.type === 'zap' && e.kind === 'brake' && !(w.cityL && (w.cityL.canyon || w.cityL.moon || w.cityL.island || w.cityL.cloud || w.cityL.rainbow))) A.play('cargo'); /* v0.9 W2a: the zip pulley (wood) / the beehive (real buzz) */ if (e.type === 'press_slam') A.play('bigthud'); if (e.type === 'hook_grab') A.play('ringland'); if (!(w.cityL && (w.cityL.canyon || w.cityL.moon || w.cityL.island || w.cityL.cloud || w.cityL.rainbow))) { if (e.type === 'zip_grab') { A.play('zipgrab'); A.play('ziprun'); } if (e.type === 'zip_off') A.play('zipoff'); if (e.type === 'cap_bounce') { if (e.boost) A.play('capboost'); else { A.play('capboing'); A.play('capspring'); } } } /* v0.9 W2a meadow */ if (e.type === 'hook_jump') { A.play('ringlaunch'); A.play('ringwhoosh'); } if (e.type === 'crate_warn') A.play('again'); if (e.type === 'crate_land') A.play('cartbump'); if (e.type === 'crate_bump') A.play('cartbump'); /* v0.9 W7b: rings + falling pile (existing real recordings re-used; see SOUNDS.md) */ if (e.type === 'zap' && (e.kind === 'walk' || e.kind === 'gate') && worldOf(levelIdOf()) === 'x7') A.play('carend'); /* v0.9 W7a Robot Factory: a press slams (real stomp), a belt switch / jammed gate lets go (real recordings; 'To record later') */ // v0.9 W9a Night City: grace hop, a sign swings up, the gondola brake lets go (real recordings; 'To record later')
    if (e.type === 'portal_in') { A.play('portalin'); A.play('portalhum'); } if (e.type === 'portal_out') A.play('portalout'); if (e.type === 'zap') { A.play('zap'); A.play('zapcrack'); if (e.mon) toast(t('poof')); } if (e.type === 'pike_bounce') { A.play('capboing'); A.play('riversplash'); } if (e.type === 'charge') { A.play('blastcharge'); G.blastPop = true; blastTip(); } if (e.type === 'zap_empty' || e.type === 'zap_fizzle') A.play('blastempty'); if (e.type === 'zap' || e.type === 'zap_empty' || e.type === 'zap_fizzle' || e.type === 'zap_miss') { const zb = $('.zapb', G.scr); if (zb) { zb.classList.remove('fired'); void zb.offsetWidth; zb.classList.add('fired'); } } // v0.9 S4: ZAP button press ring; miss plays nothing // v0.9 S2 wrist blaster // v0.9 S1: a Saturn warp (real recordings; 'To record later')
    if (e.type === 'pit' && e.city && w.cityL && w.cityL.mead) A.play(SIM.lineK(w.cityL.lines[e.line]) === 'zip' ? 'riversplash' : 'bramble'); // v0.9 W2a: into the river (a splash) / the brambles (a rustle)
    if (w.cityL && w.cityL.canyon) { const cy = (n) => A.play(n); /* v0.9 W4a Red Canyon: cart, crumbling rock, geysers, lever + mine gate, the drop / the mud (real recordings re-used; see SOUNDS.md) */
      if (e.type === 'zip_grab' && e.cart) { cy('cartgo'); cy('cartrun'); } if (e.type === 'cart_hop') cy('carthop'); if (e.type === 'cart_jump') { cy('carthop'); cy('cartclack'); } if (e.type === 'cart_land') cy('railclang'); if (e.type === 'zip_off' && e.cart) cy('cartstop');
      if (e.type === 'slab_crack') cy('slabcrack'); if (e.type === 'slab_fall') cy('slabfall'); if (e.type === 'cap_bounce') cy(e.boost ? 'geyboost' : 'geyhiss');
      if (e.type === 'zap') cy(e.kind === 'brake' ? 'lever' : 'minegate'); if (e.type === 'pit' && e.city) cy(SIM.lineK(w.cityL.lines[e.line]) === 'geyser' ? 'mudblop' : 'canyondrop'); }
    if (w.cityL && w.cityL.moon) { const mn = (n) => A.play(n); /* v0.9 W5a Moon: rover, asteroid slabs, lunar vents, relay + meteor gate, chasm / moon-lava (real recordings re-used; see SOUNDS.md) */
      if (e.type === 'zip_grab' && e.cart) { mn('cartgo'); mn('roverrun'); } if (e.type === 'cart_hop') mn('roverhop'); if (e.type === 'cart_jump') { mn('roverhop'); mn('ringwhoosh'); } if (e.type === 'cart_land') mn('railclang'); if (e.type === 'zip_off' && e.cart) mn('cartstop');
      if (e.type === 'slab_crack') mn('mooncrack'); if (e.type === 'slab_fall') mn('moonfall'); if (e.type === 'cap_bounce') mn(e.boost ? 'ventboost' : 'ventwhoosh');
      if (e.type === 'zap') mn(e.kind === 'brake' ? 'relay' : 'meteorgate'); if (e.type === 'pit' && e.city) mn(SIM.lineK(w.cityL.lines[e.line]) === 'vent' ? 'lavahiss' : 'moondrop'); }
    if (w.cityL && w.cityL.island) { const il = (n) => A.play(n); /* v0.9 W10a Tropical Island: skiff, bamboo dock, blowholes, dock switch + tiki gate, shark lagoon / tide pool */
      if (e.type === 'zip_grab' && e.cart) { il('cartgo'); il('skiffrun'); } if (e.type === 'cart_hop') il('skiffhop'); if (e.type === 'cart_jump') { il('skiffhop'); il('ringwhoosh'); } if (e.type === 'cart_land') il('railclang'); if (e.type === 'zip_off' && e.cart) il('cartstop');
      if (e.type === 'slab_crack') il('dockcrack'); if (e.type === 'slab_fall') il('dockfall'); if (e.type === 'cap_bounce') il(e.boost ? 'blowboost' : 'blowhiss');
      if (e.type === 'zap') il(e.kind === 'brake' ? 'docksw' : 'tikigate'); if (e.type === 'pit' && e.city) il(SIM.lineK(w.cityL.lines[e.line]) === 'blowhole' ? 'tideblop' : 'lagoonsplash'); }
    if (w.cityL && w.cityL.cloud) { const cl = (n) => A.play(n); /* v0.9 W3a Cloud Land: sky glider, wisp clouds, warm updrafts, wind-vane switch + storm-cloud gate, storm abyss */
      if (e.type === 'zip_grab' && e.cart) { cl('cartgo'); cl('gliderrun'); } if (e.type === 'cart_hop') cl('gliderhop'); if (e.type === 'cart_jump') { cl('gliderhop'); cl('ringwhoosh'); } if (e.type === 'cart_land') cl('railclang'); if (e.type === 'zip_off' && e.cart) cl('cartstop');
      if (e.type === 'slab_crack') cl('wispcrack'); if (e.type === 'slab_fall') cl('wispfall'); if (e.type === 'cap_bounce') cl(e.boost ? 'updraftboost' : 'updraft');
      if (e.type === 'zap') cl(e.kind === 'brake' ? 'windvane' : 'stormgate'); if (e.type === 'pit' && e.city) cl(SIM.lineK(w.cityL.lines[e.line]) === 'updraft' ? 'stormzap' : 'stormdrop'); }
    if (w.cityL && w.cityL.rainbow) { const rb = (n) => A.play(n); /* v0.9 RB1 Rainbow Finale: mixed world moves + prism zaps */
      if (e.type === 'zip_grab' && e.cart) { rb('cartgo'); rb('gliderrun'); } if (e.type === 'cart_hop') rb('gliderhop'); if (e.type === 'cart_jump') { rb('gliderhop'); rb('ringwhoosh'); } if (e.type === 'cart_land') rb('railclang'); if (e.type === 'zip_off' && e.cart) rb('cartstop');
      if (e.type === 'slab_crack') rb('wispcrack'); if (e.type === 'slab_fall') rb('wispfall'); if (e.type === 'cap_bounce') rb(e.boost ? 'updraftboost' : 'updraft');
      if (e.type === 'zap') rb(e.kind === 'brake' ? 'rbswitch' : 'rbgate'); if (e.type === 'pit' && e.city) rb('rbdrop'); }
    if (e.type === 'pit' && e.lava) A.play('lavafizz'); // v0.9 S1: lava (a real blow recording, low) on top of the pit sound
    if (e.type === 'shard') { A.play('shard'); toast(t('shard_got')); vo('vo_shard'); } // v0.9 S1: the Dare Shard (kept with silver or gold)
    if (e.type === 'portal_hint') portalHint(); // v0.9 S1: 2 falls in a trap field: the portal tip, once
    if (e.type === 'ring_launch') { A.play('ringlaunch'); A.play('ringwhoosh'); } if (e.type === 'ring_land') A.play('ringland');
    if (e.type === 'cannon_load') A.play('cannonload'); if (e.type === 'cannon_fire') { A.play('cannonfire'); A.play('cannonwhoosh'); } if (e.type === 'cannon_land') A.play('cannonland');
    if (e.type === 'ski_kick') { A.play('skijump'); A.play('skiwhoosh'); } if (e.type === 'ski_brake' || e.type === 'ski_carve') A.play('iceslip'); if (e.type === 'ski_stop') A.play('skibump'); // v0.9 W8a: the Snow Land run (the real W11 snow / spring / wind / scrape recordings; new ones on SOUNDS.md 'To record later')
    if (e.type === 'ski_on') { A.play('skion'); A.play('skigo'); } if (e.type === 'ski_swish') A.play('skiswish'); if (e.type === 'ski_bump') A.play('skibump'); if (e.type === 'ski_jump') { A.play('skijump'); A.play('skiwhoosh'); } if (e.type === 'ski_land') A.play('skiland');
    if (e.type === 'car_in') A.play('carin'); if (e.type === 'car_go') { A.play('cargo'); A.play('carhum'); } if (e.type === 'car_end') A.play('carend'); if (e.type === 'car_drop') A.play('cardrop'); // v0.8 W12: the cable car (real door / cowbell / wheel / leaf step recordings) // v0.8 W11: the ski slope (real snow step / swish / spring / wind recordings) // v0.8 W10: the coconut cannon (real ball / pop / swish / sponge recordings)
    if (e.type === 'lift_in') { A.play('liftin'); A.play('liftwhoosh'); } if (e.type === 'lift_top') A.play('lifttop'); // v0.8 W9: a storm tube (real vacuum + real wind recordings), a real pop at the top
    if (e.type === 'cart_board') { A.play('cartboard'); A.play('cartgo'); } if (e.type === 'cart_clack') A.play('cartclack'); if (e.type === 'cart_bump') A.play('cartbump'); if (e.type === 'cart_end') A.play('cartstop'); // v0.8 W8: the mine cart (real wood tap, wheel, stomp, spring recordings) // v0.8 W7: a ring pad fires Fox (real spring + real swish), a soft real ting on the landing
    if (e.type === 'raft_splash') { A.play('raftsplash', { gain: Math.min(1, 0.6 + e.v / 25) }); A.play('raftknock'); } // v0.8 W6: a raft goes under (real water splosh + a real wood knock)
    if (e.type === 'leaf_boost') A.play('leafboost'); if (e.type === 'leaf_kick' || e.type === 'leaf_rest') A.play('cannonland'); /* v0.9 W9a: cushion squash (sponge) */
    if (e.type === 'crater_bounce') { A.play('craterbounce'); if (!e.boost) A.play('moonhop', { gain: 0.3 }); } if (e.type === 'crater_boost') A.play('craterboost'); // v0.8 W13: a Moon crater (the real spring, low and slow + the real boing on the boost)
    if (e.type === 'cloud_boost') A.play('cloudboost'); // v0.8 W4: a gust starts in x3 (the real wind recording)
    if (e.type === 'skid' && e.ice) A.play('iceslip'); // v0.8 W3: a slide on the x8 ice (the real scrape recording, pitched up)
    if (e.type === 'land' && e.heavy) A.play('bigthud'); // v0.8 W2: Jupiter THUD (the real stomp recording, slow)
    if (e.type === 'jump' && e.moon) A.play('moonhop'); // v0.8 W1: a floaty Moon jump (the real spring recording, slow)
    else if (SOUNDS[e.type]) A.play(SOUNDS[e.type]);
    if (e.type === 'right' || e.type === 'wrong') saveAnswer(e.type === 'wrong');
    if (e.type === 'right') { if (e.first && !e.q?.again) { G.streak = (G.streak || 0) + 1; if (G.streak === 3) vo('vo_' + (HERO_VO[S.pid] || 'fox') + '_stk'); } else if (!e.first) { G.streak = 0; vo((w.rightCount || 0) % 2 ? 'vo_fixed_1' : 'vo_fixed_2'); }
      // v0.7a (A8) / v0.7f: 'Fixed it!' (small text; a voice line only once a real recording is dropped in, see VOICE.md): right on the bay after its Fix-it card, or an 'Again!' question
      // right first try; at most once per bay; no spark. The 2 lines rotate by the question (a function of the seeded plan).
      const fk = (w.boss ? 'b' : '') + e.i + ':' + e.q.factId, fixed = (!e.first && !e.q.again) || (e.first && e.q.again);
      G.fixedBays = G.fixedBays || new Set();
      if (fixed && !G.fixedBays.has(fk)) { G.fixedBays.add(fk); toast(t('fixed_' + (1 + ((e.q.a + e.q.b + e.i) % 2)))); A.voice('fixed', lang(), (e.q.a + e.q.b + e.i) % 2); } // v0.7f: plays only a real recorded voice line (none yet: text only)
      else if (e.first && e.res && e.res.crackState) toast(t(e.res.crackState === 'graduated' ? 'code_grad' : 'code_half'));
      else toast(e.first ? t(e.typed ? 'pad_right' : 'right') : t('great'));
      A.play('ding'); G.lastRight = e.q;
      if (e.spark) { A.play('spark', { when: 0.15 }); G.sparkPop = true; if (!w.boss && w.sparks === C.SPARKS_FOR_BADGE) setTimeout(() => { if (G && G.w === w) { toast(t('badge_got')); A.play('badge'); } }, 900); }
      if (!w.boss) setTimeout(() => A.play('curtain'), 150);
      // v0.5a short goals: 3 legs per level, a small cheer after bay 2 and bay 4
      if (!w.boss && (e.i === 1 || e.i === 3)) setTimeout(() => { if (G && G.w === w) { toast(t('leg_done', { n: (e.i + 1) / 2 })); A.play('leg'); } }, 700);
    }
    // v0.7a (A7): no toast for the assist; 'Look at the dots!' is the first line of the hint box (.hhint)
    if (e.type === 'penalty') toast(t('plus_s', { s: e.s }));
    if (e.type === 'card') { hidePad(); showCard(e.card); }
    if (e.type === 'pad_open') showPad(e.q, e.again);
    if (e.type === 'pad_help') padHelp(e.q);
    if (e.type === 'pad_wrong') { const b = $('.padlayer .ptyped', G.scr); if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }
    if (e.type === 'pad_right') hidePad();
    if (e.type === 'card_wobble') { const b = $(`.fixb[data-k="${e.k}"]`, G.scr); if (b) { b.classList.remove('wob'); void b.offsetWidth; b.classList.add('wob', 'off'); b.setAttribute('aria-disabled', 'true'); } const cd = $('.cardlayer .cdots', G.scr); if (cd) { cd.classList.remove('pulse'); void cd.offsetWidth; cd.classList.add('pulse'); } } // v0.7a: wobble, then grey out
    if (e.type === 'card_right') {
      cardSolved(e.card); A.play('cheer', { gain: 0.5 });
      const pd = S.pd, att = [...pd.attempts].reverse().find((a) => a._pending && a.factId === e.card.q.factId);
      if (att) { att.cardWrong = e.card.wrongTaps || 0; att._pending = false; att._saved = true; store.saveGate(pd, { attempts: [{ ...att, _saved: undefined, _pending: undefined }], keepRun: true }); }
    }
    if (e.type === 'sign' && e.q && e.q.again) A.play('again');
    if (e.type === 'dodge') dodged();
    // v0.6b (D): Jump Help turns on quietly after 3 pit falls in a level (saved, no message); after 2 missed reaches a one-time tip
    if (e.type === 'help_on') { S.pd.progress.scroller.jumpHelp = true; store.saveProgress(S.pd); }
    if (e.type === 'reach_miss') { const tp0 = S.pd.progress.tips || (S.pd.progress.tips = {}); tp0.reach = (tp0.reach || 0) + 1;
      if (!tp0.hold && tp0.reach >= C.REACH_TIP_AFTER) { tp0.hold = 1; tip(t('tip_hold')); } store.saveProgress(S.pd); }
    if (e.type === 'card_close') { hideCard(); A.duckMusic(false); }
    if (e.type === 'power') toast(t('pw_' + e.power));
    if (e.type === 'bubble_pop') toast(t('pop'));
    if (e.type === 'part' && !G.ready) { // v0.5b2: a shuttle part, saved at once (missing parts never block anything); v0.7b: none in Ready Today
      const wd = worldOf(levelIdOf()), isNew = addPart(S.pd, levelIdOf(), e.i); store.saveProgress(S.pd);
      const gold = isNew && worldGold(S.pd, wd);
      A.play(gold ? 'part_gold' : 'part'); toast(gold ? t('part_gold') : t('part_got', { n: partsFound(S.pd, wd), m: partsMax(wd) }));
    }
    if (e.type === 'bop') { toast(t('poof')); if (e.bad) A.badSound((worldOf(levelIdOf()) === 'x9' && CITY_BAD[e.bad]) || (worldOf(levelIdOf()) === 'x7' && FAC_BAD[e.bad]) || e.bad); } // v0.9 W7a: factory reskin sound // v0.9 W9a: city reskin sound
    if (e.type === 'checkpoint') { toast(t('checkpoint')); saveCheckpoint(); }
    if (e.type === 'attack_warn') toast(t('atk_' + e.look));
    if (e.type === 'attack') { if (!A.bossSound(e.look)) A.play('attack_' + e.kind); }
    if (e.type === 'sign' && e.boss && e.i === 0) { const wd0 = w.lvl.world; toast(t(C.WORLD_MOVES && wd0 === 'x7' ? 'boss_here_x7_w' : 'boss_here_' + wd0)); vo('vo_b_' + wd0 + '_in'); if (wd0 === 'rb') A.bossSound(C.WORLD_MOVES ? 'roar_w' : 'roar'); }
    if (e.type === 'boss_overdrive') { const wd0 = e.world || w.lvl.world; A.setOverdrive(true); A.play('power'); vo('vo_b_' + wd0 + '_p2'); }
    if (e.type === 'zap' && e.wallSwitch) { A.play('power'); }
    if (e.type === 'sign' && e.boss && w.lvl.parade && e.i === w.lvl.parade && (w.paradeWorlds || []).length) { toast(t('parade')); A.play('cheer'); }
    if (e.type === 'boss_win') { const wd0 = w.lvl.world; A.setOverdrive(false); vo('vo_b_' + wd0 + '_ko'); if (C.WORLD_MOVES) A.bossSound('dizzy'); else A.laugh(WORLDS[wd0].voice); if (wd0 === 'x5') A.bossSound('moo'); toast(t(C.WORLD_MOVES ? 'end_' + wd0 + '_w' : 'end_' + wd0)); }
    if (e.type === 'finish') { G.over = true; setTimeout(() => finish(), 1400); }
    if (e.type === 'boss_done') { G.over = true; setTimeout(() => bossWin(), 300); }
  }
}
// v0.6b (B5): first-use one-line tips for the double jump, the Tail Spin and the Slide (once per player, never in the first level)
function moveTips(w) {
  if (G.firstEver || w.boss) return;
  const tips = S.pd.progress.tips || (S.pd.progress.tips = {}), f = w.fox;
  const hh = $('.hhint', G.scr), hintOpen = !!(hh && !hh.classList.contains('hidden')); // v0.7e: no move tip while the hint box is open (it waits, it is not marked seen)
  const once = (k, key = k) => { if (tips[k] || hintOpen) return false; tips[k] = 1; store.saveProgress(S.pd); G.tipNextKey = key; tip(t('tip_' + k)); return true; };
  // v0.8 W1 'try it': once, the first time Fox stands where the world's own moves work
  const wk = SIM.worldKind(w), tk = wk === 'heavy' ? 'heavy' : wk === 'leaf' && w.lvl.world === 'x9' ? 'cushion' : wk === 'meadow' || wk === 'canyon' || wk === 'island' || wk === 'rainbow' ? null : wk; // v0.9 W2a: the meadow has only its section tips (zip, caps, vines) // v0.9 W9a: Night City: the leaf piles are striped bounce cushions (own tip) // v0.8 W2: one 'try it' tip per world move (moon, heavy)
  // v0.8 W9: a 2nd move (x7 lift tubes) has its own tip: first, when a live tube is 0-22 T ahead; the world's own tip then waits until 4 s after it (no overlap)
  // v0.8 W10: the same for the x10 coconut cannon (key 'cannon'); one helper for both 2nd moves
  const sm = w.cityL && SIM.cityLive(w) ? facTipOf(w, f) /* v0.9 W7a: the factory crane tip; W7b: one tip per section kind (crane, rings, pile) */ : w.lifts && SIM.liftLive(w) ? { k: 'lift', xs: w.lifts.map((l) => l.x) } : w.cannons && SIM.cannonLive(w) ? { k: 'cannon', xs: w.cannons.map((c) => c.x) } : w.skis && SIM.skiLive(w) ? { k: 'ski', xs: w.skis.filter((s) => s.state === 'park').map((s) => s.x0) } : w.cars && SIM.carLive(w) ? { k: 'car', xs: w.cars.filter((c) => c.state === 'wait').map((c) => c.x) } : w.craters && !w.movesOff && w.moves ? { k: 'crater', xs: (w.lvl.craters.pads || []) } : null; // v0.8 W13: + the x5 Moon craters (key 'crater') // v0.8 W12: + the x9 cable car (key 'car') // v0.8 W11: + the x8 ski slope (key 'ski')
  if (sm && !tips[sm.k] && w.ph && w.ph.k > 0.95 && (f.ground || (sm.k === 'pile' && sm.early)) && !f.inCannon && !f.inCar && sm.xs.some((x) => x > f.x && x < f.x + (sm.ahead || 22))) { if (once(sm.k)) G.liftTipT = w.timer; return; }
  if (sm && tk && !tips[tk] && (!tips[sm.k] || (G.liftTipT != null && w.timer - G.liftTipT < 240) || sm.xs.some((x) => x > f.x - 2 && x < f.x + 22) || f.launch || f.inCannon || f.ski || f.inCar || !f.ground || (f.on && f.on.lift))) return;
  if (tk && !tips[tk] && !w.movesOff && w.ph && w.ph.k > 0.95 && f.ground && (w.timer > 30 || wk === 'leaf' || wk === 'raft' || wk === 'ring' || wk === 'portal' || wk === 'cart') && (wk !== 'ice' || f.ice > 0.95) && (wk !== 'wind' || f.wind > 1) && (wk !== 'ring' || (w.rings && w.rings.some((s) => s.pads[0][0] > f.x && s.pads[0][0] < f.x + 22))) && (wk !== 'portal' || (w.portals && SIM.portalLive(w) && w.portals.some((s) => s.ring > f.x && s.ring < f.x + 22))) && (wk !== 'cart' || (w.carts && w.carts.some((c) => c.state === 'park' && c.x > f.x && c.x < f.x + 22))) && (wk !== 'raft' || (w.rafts && w.rafts.some((r) => r.x0 > f.x && r.x0 < f.x + 22))) && (wk !== 'leaf' || (w.leaves && (w.lvl.leaves.piles || []).some((x) => x > f.x - 1 && x < f.x + 6)))) return once(tk); // v0.8 W5: the leaf tip just before a pile // v0.8 W3: the ice tip only while Fox stands on ice; W4: the wind tip in a gust
  if (w.snowL && !tips.snowski && SIM.snowLive(w) && f.sk && f.ground) return once('snowski'); // v0.9 W8a: the ski run, once
  if (w.pbays && !tips.pbay && f.ground && w.bays.some((b) => b.portal && SIM.portalBay(w, b) && b.state === 'ask' && f.x > b.sign && f.x < b.plats[0] - 1)) return once('pbay'); // v0.9 S1: answer portals, once
  if (!tips.slide && f.ground && SIM.solidsAt(w).some((s) => s.x0 > f.x + 1 && s.x0 < f.x + 6 && s.bot >= f.y + 0.7 && s.bot <= f.y + 1.2 && s.top - s.bot < 2)) { if (hintOpen) return false; tips.slide = 1; store.saveProgress(S.pd); tip(t('tip_' + slideTipKey(w.lvl.world))); return true; } // v0.9 S3: per-world slide wording; the seen flag stays tips.slide (safe save)
  if (!tips.dj && !f.ground && f.held && f.vy < 2 && f.vy > -1 && !f.dj && f.jy !== null) return once('dj');
  if (!tips.glide && !f.ground && f.vy < -9 && !f.glide && f.dj) return once('glide');
}
// v0.9 S2: the first blaster charge: 'Blaster! Right answers charge it. Zap the rocks!' (once per player)
// v0.9 W7b: the next factory section ahead picks the tip key ('crane', 'rings', 'pile'; a press corridor uses the slide tip); Night City keeps 'gondola'
const FAC_TIP = { crane: 'crane', rings: 'rings', pile: 'pile', zip: 'zip', caps: 'caps', cart: 'railcart', crumble: 'crumble', geyser: 'geyser', rover: 'lunarrover', pads: 'moonpads', vent: 'moonvent', skiff: 'surfskiff', dock: 'bamboodock', blowhole: 'blowhole', glider: 'skyglider', wisp: 'wispcloud', updraft: 'updraft' }; /* v0.9 W4a: + the Red Canyon cart (own key: the W8 cart tip was about rocks), crumbling bridge and geysers */ // v0.9 W2a: + the meadow zip-line and mushroom caps (meadow rings = 'vines')
const facTipK = (w, l) => (w.cityL.mead && SIM.lineK(l) === 'rings' ? 'vines' : FAC_TIP[SIM.lineK(l)]);
function facTipOf(w, f) {
  const ls = w.cityL.lines; if (!w.cityL.fac) return { k: 'gondola', xs: ls.map((l) => l.g0) };
  const nx = ls.find((l) => l.b > f.x), k = nx && facTipK(w, nx); if (!k) return null;
  // W7b fix 2: the pile tip comes early, before the pile's drop zone (from the conveyor's left end, g0 - 3) is on screen, even while the section before is still on
  const piles = ls.filter((l) => SIM.lineK(l) === 'pile' && l.b > f.x && pileZoneOffScreen(l));
  if (piles.length && k !== 'pile' && (S.pd.progress.tips || {})[k]) return { k: 'pile', xs: piles.map((l) => l.g0 - 3), ahead: 40, early: true }; // (only once the tip of the section before is seen)
  return { k, xs: ls.filter((l) => facTipK(w, l) === k).map((l) => (SIM.lineK(l) === 'pile' ? l.a + 2 : l.g0)) };
}
// W7b fix 2: true while no part of the pile's drop zone (the overhead conveyor from g0 - 3) is inside the view (view = 20 T from the camera)
function pileZoneOffScreen(l) { const c = viewCam(); return l.g0 - 3 >= c.x + VW / 48 - 0.2 || Math.max(l.g1 + 1.2, l.cols[2] + 1.5) <= c.x + 0.2; } // (conveyor drawn from g0 - 3 to g1 + 1.2)
function pileZoneVisible() { // W7b fix 2: a factory pile's drop zone (conveyor from g0 - 3, lamps, crates) is inside the view
  const w = G && G.w; return !!(w && w.cityL && w.cityL.fac && SIM.cityLive(w) && w.cityL.lines.some((l) => SIM.lineK(l) === 'pile' && !pileZoneOffScreen(l))); }
const TIP_MIN_READ = 2000; // ms: a tip cut by the pile after less than this comes back once the pile is off screen
function pileTipGuard() { // W7b fix 2: no tip box (pile tip, magnet boots tip, ...) stays while a pile drop zone is on screen, so no tip covers the crates or their red warning lights;
  // a tip that wanted to show then waits (G.tipHold) and shows once the pile is off screen again (the pile tip itself is not repeated: it had its early window before the pile)
  const n = G && G.scr && $('.htip', G.scr); if (!n || !G.w || !G.w.cityL) return;
  if (G.w.cityL.mead || G.w.cityL.canyon || G.w.cityL.moon || G.w.cityL.island || G.w.cityL.cloud || G.w.cityL.rainbow) { // v0.9 W2a (the pile guard idea; W4a: the canyon too): a tip with no place clear of Fox and every warning is hidden and waits (G.tipHold); it comes back once a clear place exists
    if (n.classList.contains('show')) { if (G.tipBlocked) { n.classList.remove('show'); clearTimeout(G.tipT); if (performance.now() - (G.tipShownAt || 0) < TIP_MIN_READ) G.tipHold = { text: n.textContent, key: G.tipKey }; } return; }
    if (G.tipHold && G.w.mode === 'play') { const d = G.tipHold; n.textContent = d.text; tipDodge(G.scr, true); if (!G.tipBlocked) { G.tipHold = null; G.tipNextKey = d.key; tip(d.text); } }
    return; }
  if (pileZoneVisible()) {
    if (n.classList.contains('show')) { n.classList.remove('show'); clearTimeout(G.tipT);
      if (G.tipKey !== 'pile' && performance.now() - (G.tipShownAt || 0) < TIP_MIN_READ) G.tipHold = { text: n.textContent, key: G.tipKey }; }
    return; }
  if (G.tipHold && !n.classList.contains('show') && G.w.mode === 'play') { const d = G.tipHold; G.tipHold = null; G.tipNextKey = d.key; tip(d.text); } }

function blastTip() { const tips = S.pd.progress.tips || (S.pd.progress.tips = {}); if (G && G.w && G.w.boss) { if (tips.blasterBoss) return; tips.blasterBoss = 1; store.saveProgress(S.pd); tip(t('tip_blaster_boss')); return; } if (tips.blaster) return; tips.blaster = 1; store.saveProgress(S.pd); tip(t(G && G.w && G.w.snowL ? 'tip_blaster_snow' : G && G.w && G.w.cityL ? (G.w.cityL.rainbow ? 'tip_blaster_rainbow' : G.w.cityL.cloud ? 'tip_blaster_cloud' : G.w.cityL.island ? 'tip_blaster_island' : G.w.cityL.moon ? 'tip_blaster_moon' : G.w.cityL.canyon ? 'tip_blaster_canyon' : G.w.cityL.mead ? 'tip_blaster_meadow' : G.w.cityL.fac ? 'tip_blaster_factory' : 'tip_blaster_city') : 'tip_blaster')); /* v0.9 W7a: factory wording */ } // v0.9 W8a: Snow Land wording (the seen flag stays tips.blaster)
// v0.9 S1: after 2 falls in one trap field: 'Portal's open. Take it.' (once per player)
function portalHint() { const tips = S.pd.progress.tips || (S.pd.progress.tips = {}); if (tips.portal2) return; tips.portal2 = 1; store.saveProgress(S.pd); tip(t('tip_portal2')); }
function tip(text) {
  const n = $('.htip', G.scr); if (!n) return;
  if (pileZoneVisible()) { G.tipHold = { text, key: G.tipNextKey || null }; G.tipNextKey = null; return; } // W7b fix 2: waits until the pile drop zone is off screen
  G.tipShownAt = performance.now();
  G.tipKey = G.tipNextKey || null; G.tipNextKey = null; n.textContent = text; tipFit(G.scr);
  if (G.tipBlocked && G.w && G.w.cityL && (G.w.cityL.mead || G.w.cityL.canyon || G.w.cityL.moon || G.w.cityL.island || G.w.cityL.cloud || G.w.cityL.rainbow)) { n.classList.remove('show'); G.tipHold = { text, key: G.tipKey }; return; } // v0.9 W2a: it would cover a warning or Fox: it waits
  n.style.removeProperty('--htip-top'); n.classList.remove('show'); void n.offsetWidth; n.classList.add('show'); if (G.stage && G.stage.querySelector('.vpop.on')) layoutVoicePop(G.stage); A.play('focus', { gain: 0.6 }); clearTimeout(G.tipT); G.tipT = setTimeout(() => { n.classList.remove('show'); n.style.removeProperty('--htip-top'); }, 4300);
}
// v0.7a (A2): a miss saves the fact at once, but its attempt row waits until the Fix-it card is solved, so it can carry cardWrong (0 or 1 wrong taps on the card)
function saveAnswer(wrong = false) {
  const pd = S.pd, att = pd.attempts[pd.attempts.length - 1];
  if (att && !att._saved && !att._pending && wrong && !att.right) { att._pending = true; store.saveGate(pd, { factIds: [att.factId], attempts: [], keepRun: true }); return; }
  if (att && !att._saved && !att._pending) { att._saved = true; store.saveGate(pd, { factIds: [att.factId], attempts: [{ ...att, _saved: undefined }], keepRun: true }); }
}
const levelIdOf = () => (G ? G.levelId : null);
function saveCheckpoint() {
  if (G.ready) return; // v0.7b: a Ready Today run has no resume point (leaving and starting again is fine)
  const w = G.w, pd = S.pd;
  pd.run = { kind: 'level', v4: true, lid: G.lid, levelId: G.levelId, playCount: G.rec.plays, timer: w.timer, penalty: w.penalty, acorns: w.acorns, answers: w.answers, parts: w.partsGot.slice(), done: w.bays.map((b, i) => (b.state === 'done' ? i : -1)).filter((i) => i >= 0), day: today() };
  store.saveRun(pd);
}
// v0.7d: on small screens (844 x 390) a wide sum pill ran under the spark / time / Best pills on the right. Every 10 frames the sum
// column moves left (not past the Restart button) until it is clear; if there is still not room, the sum gets a smaller font.
// v0.7e: the hint bubble sits under the left HUD column (progress dots, assist hint) and the sum pill, never over them
function tipFit(scr) {
  const n = $('.htip', scr); if (!n) return;
  const box = (n.offsetParent || scr).getBoundingClientRect(); let low = 0; // top is relative to the play stage (letterboxed upright)
  for (const s of ['.hud .hleft', '.hud .hsum', '.vpop.on']) { const e = $(s, scr); if (!e) continue; const r = e.getBoundingClientRect(); if (r.height) low = Math.max(low, r.bottom - box.top); }
  G.tipBase = Math.round(Math.max(0.17 * box.height, low + 8)); tipDodge(scr, true);
}
// v0.8 W6: the tip bubble never covers Fox (phones: a leaf-pile boost carried him up into it). Every frame while it shows, Fox's box (render.foxBox,
// game px -> page px) is checked against the bubble: at its normal place if clear, else just under Fox, else just over him, else beside him (to the
// right, narrower), all inside the play stage (it clips). The bubble keeps its own pop-in animation (left 50% + translateX(-50%)).
function tipDodge(scr, force = false) {
  const n = $('.htip', scr); if (!n || G.tipBase === undefined || (!force && !n.classList.contains('show'))) return;
  const fb = foxBox(), cv = $('.cv', scr); let top = G.tipBase, left = '', mw = '';
  if (fb && cv) {
    const cr = cv.getBoundingClientRect(), box = (n.offsetParent || scr).getBoundingClientRect(), k = cr.width / VW, m = 8 + 10 * Math.max(0, 1 - k); // W7b fix 2: the 10 px pop-in drop is in page px, so on small stages (phone) it is more game px
    const fx0 = cr.left - box.left + fb.x0 * k, fx1 = cr.left - box.left + fb.x1 * k, fy0 = cr.top - box.top + fb.y0 * k, fy1 = cr.top - box.top + fb.y1 * k;
    const wb = warnBoxes().map((b) => [cr.left - box.left + b.x0 * k, cr.left - box.left + b.x1 * k, cr.top - box.top + b.y0 * k, cr.top - box.top + b.y1 * k]); // v0.9 W2a: the meadow warnings (danger signs, a pike about to snap, the green ring) are kept clear too
    const fit = (t, l, w) => { n.style.left = l; n.style.maxWidth = w; const h = n.offsetHeight, wd = n.offsetWidth, cx = l ? parseFloat(l) : box.width / 2, x0 = cx - wd / 2, x1 = cx + wd / 2;
      return t >= 0 && t + h <= box.height && !(fx1 > x0 - m && fx0 < x1 + m && fy1 > t - m - 10 && fy0 < t + h + m) && !wb.some(([a, b, c, d]) => b > x0 - m && a < x1 + m && d > t - m - 10 && c < t + h + m); }; // 10: the bubble floats up from 10 px lower as it appears
    const h0 = (n.style.left = '', n.style.maxWidth = '', n.offsetHeight), room = box.width - fx1 - 2 * m;
    const cands = [[G.tipBase, '', ''], [Math.round(fy1 + m + 10), '', ''], [Math.round(fy0 - m - h0), '', '']];
    if (room > box.width * 0.3) cands.push([G.tipBase, Math.round(fx1 + m + room / 2) + 'px', Math.floor(room) + 'px'], [Math.max(4, Math.round(G.tipBase * 0.5)), Math.round(fx1 + m + room / 2) + 'px', Math.floor(room) + 'px']);
    const c0 = cands.find((q) => fit(...q)); G.tipBlocked = !c0 && wb.length > 0; const c = c0 || cands[0]; [top, left, mw] = c; // v0.9 W2a: no clear place while a warning is in the way: the guard hides the tip (it waits)
  }
  if (n.style.left !== left) n.style.left = left; if (n.style.maxWidth !== mw) n.style.maxWidth = mw;
  const vp = $('.vpop.on', scr); if (vp) { const vr = vp.getBoundingClientRect(), br = (n.offsetParent || scr).getBoundingClientRect(); if (vr.height) top = Math.max(top, Math.ceil(vr.bottom - br.top) + 10); } if (G.tipTop !== top) { n.style.top = top + 'px'; G.tipTop = top; }
}
export const __tip = (k) => tip(t('tip_' + k)); // test-only (tools/e2e-tipfox.mjs): show a world's tip the way the game does
// v0.7e: every toast (Great!, Shuttle part!, Bubble!, Spring Boots!, Leg 2 done!, Poof! ...) sits under the hint box (and under a tip bubble), never on it
function toastFit(scr) {
  const n = $('.toast', scr); if (!n) return;
  const hh = $('.hhint', scr), tp = $('.htip', scr), box = (n.offsetParent || scr).getBoundingClientRect(); let low = 0;
  if (hh && !hh.classList.contains('hidden')) low = hh.getBoundingClientRect().bottom - box.top;
  if (low && tp && tp.classList.contains('show')) low = Math.max(low, tp.getBoundingClientRect().bottom - box.top);
  const top = low ? Math.round(low + 18) + 'px' : ''; // 18 px: the toast floats up 14 px as it fades
  if (n.style.top !== top) n.style.top = top;
}
export const __toast = (text) => toast(text); // test-only (tools/e2e7e.mjs): show a toast the way the game does
function hudFit(scr) {
  tipFit(scr); toastFit(scr); if (G.w && G.w.pad) padFit($('.padlayer.show .padcard', scr)); // v0.7f: re-fit the pad title after a resize
  const hl = $('.hleft', scr), hs = $('.hsum', scr), hr = $('.hright', scr), rb = $('.restartb', scr); if (!hl || !hs || !hr) return;
  const was = G.hudShift || 0, tightWas = !!G.hudTight;
  const r = hr.getBoundingClientRect(); if (!r.width) return;
  // v1.1.0-b QA P0-1: the progress dots (.hqd) and hint sit under the sum and can be wider than it (or the sum can be empty at the start),
  // so fit against the widest visible part of .hleft, not only the sum pill.
  const parts = [hs, ...hl.querySelectorAll('.hqd, .hhint')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
  if (!parts.length) return;
  const a = { left: Math.min(...parts.map((b) => b.left)), right: Math.max(...parts.map((b) => b.right)) };
  const left0 = a.left + was, right0 = a.right + was; // where the pill would be with no shift
  const need = Math.max(0, right0 + 10 - r.left), room = Math.max(0, left0 - ((rb && rb.getBoundingClientRect().right) || 0) - 10);
  const shift = Math.min(need, room), tight = need > room + 0.5 || (tightWas && G.hudTightTxt === hs.textContent); // stays small for this sum (no flicker)
  if (Math.abs(shift - was) > 0.5) { hl.style.transform = shift ? `translateX(${-Math.round(shift)}px)` : ''; G.hudShift = shift; }
  if (tight !== tightWas) { hs.classList.toggle('tight', tight); G.hudTight = tight; } if (tight) G.hudTightTxt = hs.textContent;
}
function hud() {
  const w = G.w, scr = G.scr;
  G.hudN = (G.hudN || 0) + 1; if (G.hudN % 10 === 1) { hudFit(scr); tipDodge(scr); } else tipDodge(scr); pileTipGuard(); // W7b fix 2: the tip also dodges Fox on hudFit frames (1 frame of overlap on the phone) // v0.8 W6: the tip bubble moves off Fox every frame; W7b fix 2: the pile tip goes before its drop zone is on screen
  if (w.pad) { // v0.7e: with the pad help on, the answer shows in faint digits and the child types over them
    const pt = $('.padlayer .ptyped', scr), P = w.pad, ans = String(P.q.ans ?? P.q.c), gh = P.help && ans.startsWith(P.txt) ? ans.slice(P.txt.length) : '', key = P.txt + '|' + gh;
    if (pt && pt.dataset.k !== key) { pt.dataset.k = key; pt.innerHTML = esc(P.txt) + (gh ? `<span class="pghost" aria-hidden="true">${esc(gh)}</span>` : ''); }
  }
  const b = w.bays.find((x) => x.state === 'ask') || (w.boss && w.boss.q ? w.boss : null);
  const q = b && b.q;
  // v0.5a: the sum stays on screen during the whole run (the last solved one with a tick between bays)
  const lr = G.lastRight;
  const tagTxt = q ? (q.again ? t('again_tag') + ' ' : q.isKnack ? t('code_before') + ' ' : '') : '';
  const sum = q ? tagTxt + qPrompt(q) : lr ? '✓ ' + qSolved(lr) : '';
  const sumHtml = q ? (tagTxt ? `<span class="htag">${esc(tagTxt.trim())}</span> ` : '') + qPromptHtml(q) : lr ? `✓ ${esc(qSolved(lr))}` : '';
  const hs = $('.hsum', scr); if (hs.dataset.k !== sum) { hs.dataset.k = sum; hs.innerHTML = sumHtml; hs.setAttribute('aria-label', sum + (q && q.typed ? ' ' + t('pad_stone') : '')); }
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
  if (hh.dataset.k !== hk) { hh.dataset.k = hk; hh.innerHTML = ''; hh.classList.toggle('hidden', !hk); if (hk) fillHint(hh, q); G.toastFitNow = true; }
  // v0.7f: the hint box can open, fill or grow AFTER a toast was placed (hudFit only runs every 10 frames), so while a toast shows it is re-placed every frame
  if (G.toastFitNow || (G.toastUntil && performance.now() < G.toastUntil)) { G.toastFitNow = false; toastFit(scr); }
  { const off = cardOpen(w); for (const bn of [$('.restartb', scr), $('.pauseb', scr)]) if (bn && bn.classList.contains('off') !== off) { bn.classList.toggle('off', off); bn.setAttribute('aria-disabled', String(off)); } } // v0.7a (A1); v0.7e: pause too
  if (w.mode === 'card') { const cl = $('.cardlayer', scr); const lk = w.modeT < Math.max(C.CARD_MIN_S, w.card.lockUntil || 0); if (cl.classList.contains('locked') !== lk) cl.classList.toggle('locked', lk); }
  if (!w.boss) {
    const tt = fmtTime(w.timer + w.penalty) + (w.penalty ? ` (${t('plus_s', { s: Math.round(w.penalty / 60) })})` : ''); const ht = $('.htime', scr); if (ht.textContent !== tt) ht.textContent = tt;
    const hb0 = bestOf(G.rec, G.lid, !!w.hard), bt = hb0 ? t(w.hard ? 'best_hard_t' : 'best_t', { t: fmtTime(hb0) }) : ''; const hb = $('.hbest', scr); if (hb.textContent !== bt) hb.textContent = bt;
  }
  else { $('.htime', scr).classList.add('hidden'); $('.hbest', scr).classList.add('hidden'); qd.classList.add('hidden'); const bb = $('.hbops', scr), n = w.boss.bops + ':' + (G.ctx.left ? G.ctx.left() : 0); if (bb.dataset.n !== n) { bb.dataset.n = n; bb.innerHTML = Array.from({ length: Math.max(C.BOSS_BOPS, w.boss.bops + (G.ctx.left ? G.ctx.left() : 0) + (w.boss.q ? 1 : 0)) }, (_, i) => `<i class="${i < w.boss.bops ? 'on' : ''}"></i>`).join(''); } }
  const ac = $('.hacorn b', scr), an = String(w.acorns); if (ac.textContent !== an) ac.textContent = an;
  const hsh = $('.hshard', scr);
  if (hsh) {
    const showSh = !G.ready && G.shardsTotal > 0;
    hsh.classList.toggle('hidden', !showSh);
    if (showSh) {
      const st = ((w.shards && w.shards.length) || 0) + '/' + G.shardsTotal;
      const hb = $('b', hsh); if (hb.textContent !== st) hb.textContent = st;
      hsh.classList.toggle('got', (w.shards && w.shards.length) > 0);
    }
  }
  { const hz = $('.hblast', scr), bn = SIM.blasterLive(w) ? String(w.blast || 0) : ''; if (hz && hz.dataset.n !== bn) { hz.dataset.n = bn; hz.classList.toggle('hidden', !bn); [...hz.children].forEach((e, i) => e.classList.toggle('on', i < +bn)); hz.classList.toggle('full', +bn >= C.PORTAL.BLAST.MAX); hz.setAttribute('aria-label', `${t('blaster')} ${bn || 0}/${C.PORTAL.BLAST.MAX}`); } if (hz && G.blastPop) { G.blastPop = false; hz.classList.remove('pop'); void hz.offsetWidth; hz.classList.add('pop'); } } // v0.9 S2: the blaster charge (3 teal pips)
  { const zb = $('.zapb', scr); if (zb) { const live = SIM.blasterLive(w); zb.classList.toggle('hidden', !live); if (live) { const canGlow = (w.blast > 0 && !SIM.blastBayBlocked(w, w.fox.x)) || SIM.blastGlow(w); zb.classList.toggle('glow', canGlow); zb.classList.toggle('dim', SIM.blastDim(w)); zb.classList.toggle('on', !!(input.bits() & SIM.BITS.zap)); } } }
  { const hm = $('.hmode', scr); if (hm) { const isDivL2 = !G.ready && !G.knack && !w.boss && !!tableOf(G.levelId) && levelNo(G.levelId) === 2 && !G.ctx.mfActive; const isMixBoss = !G.ready && !G.knack && !!w.boss && !!tableOf(G.levelId); const txt = isDivL2 ? ': ' + t('div_badge') : isMixBoss ? '· / :' : ''; if (hm.dataset.k !== txt) { hm.dataset.k = txt; hm.textContent = txt; hm.classList.toggle('hidden', !txt); hm.classList.toggle('mix', isMixBoss); } } } // v0.9 S4: ZAP button (world moves only): glow = charge + target in range; dim = 0 charges or bay rule
  const hp = $('.hpow', scr);
  if (w.power) { if (hp.dataset.p !== w.power) { hp.dataset.p = w.power; hp.innerHTML = ''; hp.appendChild(iconCanvas(w.power, 34)); } hp.style.setProperty('--k', String(Math.max(0, w.powerT / C.POWER_S))); hp.classList.add('show'); }
  else if (hp.dataset.p) { hp.dataset.p = ''; hp.innerHTML = ''; hp.classList.remove('show'); }
}
// v0.7a (5): a toast never sits on the Fix-it card, and the 'Look at the dots!' one (low = true) sits low, under the dots card
function toast(text) {
  const n = $('.toast', G.scr); if (!n) return;
  const cl = $('.cardlayer', G.scr); if (cl && cl.classList.contains('show')) return;
  n.textContent = text; toastFit(G.scr); n.classList.remove('show'); void n.offsetWidth; n.classList.add('show'); G.toastUntil = performance.now() + 1300; // v0.7f: hud() re-places it every frame while it shows
}
// ---- v0.6 Fix-it card (A1): the strategy with its last step blank, and 3 big shuffled buttons (locked for 2 s) ----
// Facts with no sub-step (x1, x10) ask "How many dots?". A wrong tap only wobbles; the right tap fills in the answer and closes it.
function showCard(card) {
  const q = card.q, layer = $('.cardlayer', G.scr);
  const tn = $('.toast', G.scr); if (tn) tn.classList.remove('show');
  if (q.form === 'div') {
    const rows = q.ans, cols = q.divisor;
    const node = el(`<div class="almost strategy fix divfix"><h2>${esc(t('flip_miss_title', { c: q.dividend, b: q.divisor, k: q.ans }))}</h2>
      <p class="cf mf-eq">${qSolvedHtml(q)}</p>
      <div class="cdots divrows"></div>
      <p class="strat">${esc(t('flip_rows', { k: q.ans, b: q.divisor }))}<br><b>${esc(t('flip_check', { k: q.ans, b: q.divisor, c: q.dividend }))}</b><br>${esc(t('flip_family', { a: q.divisor, b: q.ans, c: q.dividend }))}</p>
      <div class="fixbtns">${card.opts.map((v, i) => `<button class="fixb" data-k="${i}" aria-label="${v}"><small>${i + 1}</small>${v}</button>`).join('')}</div>
      <p class="cgo">${t('card_pick')}</p></div>`);
    const dr = $('.divrows', node);
    for (let r = 1; r <= rows; r++) { const row = el(`<div class="drow"><span class="drn">${r}</span><span class="rdots">${'<i></i>'.repeat(cols)}</span></div>`); row.style.setProperty('--ri', String(r)); dr.appendChild(row); }
    // v1.2.0-c QA P0-1: more than 5 dot rows -> 2 columns (5 + rest), so k = 10 never pushes the answer buttons off the card
    if (rows > 5) { dr.classList.add('two-col'); dr.style.setProperty('--rc', String(Math.ceil(rows / 2))); }
    layer.innerHTML = ''; layer.appendChild(node); layer.classList.add('show', 'locked');
    return;
  }
  if (q.form === 'mr' || q.form === 'ml') {
    const node = el(`<div class="almost strategy fix mffix"><h2>${esc(t('mf_miss_title', { k: q.ans }))}</h2>
      <p class="cf mf-eq">${qSolvedHtml(q)}</p>
      <div class="cdots plain"></div>
      <p class="strat">${esc(t('mf_cols', { a: q.a, b: q.b }))}<br>${esc(t('mf_family', { a: q.a, b: q.b, c: q.prod }))}</p>
      <div class="fixbtns">${card.opts.map((v, i) => `<button class="fixb" data-k="${i}" aria-label="${v}"><small>${i + 1}</small>${v}</button>`).join('')}</div>
      <p class="cgo">${t('card_pick')}</p></div>`);
    $('.cdots', node).appendChild(dots(q.a, q.b, { max: 200, maxH: 110 }));
    layer.innerHTML = ''; layer.appendChild(node); layer.classList.add('show', 'locked');
    return;
  }
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k);
  const plain = sc.kind === 'one' || sc.kind === 'ten';
  const lines = sc.kind === 'one' ? [t('card_dots')] : strategyLines({ ...sc, c: '?' }, q);
  const node = el(`<div class="almost strategy fix"><h2>${t(card.typed ? 'pad_wrong' : 'fix_title')}</h2><p class="cf">${esc(t('fact', { a: tb, b: k, c: tb * k }))}</p>
    <p class="strat">${lines.map(esc).join('<br>')}</p><div class="cdots ${plain ? 'plain' : 'split'}"></div>
    <div class="fixbtns">${card.opts.map((v, i) => `<button class="fixb" data-k="${i}" aria-label="${v}"><small>${i + 1}</small>${v}</button>`).join('')}</div>
    <p class="cgo">${t('card_pick')}</p></div>`);
  if (plain) $('.cdots', node).appendChild(dots(tb, k, { max: 200, maxH: 120 })); else splitDots($('.cdots', node), sc);
  layer.innerHTML = ''; layer.appendChild(node); layer.classList.add('show', 'locked');
}
function cardSolved(card) {
  const layer = $('.cardlayer', G.scr), q = card.q; if (!layer) return;
  if (q.form === 'div' || q.form === 'mr' || q.form === 'ml') {
    const b = $(`.fixb[data-k="${card.right}"]`, layer); if (b) b.classList.add('ok');
    const g = $('.cgo', layer); if (g) g.textContent = t('card_yes');
    layer.classList.add('solved');
    return;
  }
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k);
  const cf = $('.cf', layer); if (cf) cf.textContent = t('card_fact', { a: tb, b: k, c: sc.c });
  const st = $('.strat', layer); if (st && sc.kind !== 'one') st.innerHTML = strategyLines(sc, q).map(esc).join('<br>');
  const b = $(`.fixb[data-k="${card.right}"]`, layer); if (b) b.classList.add('ok');
  const g = $('.cgo', layer); if (g) g.textContent = t('card_yes');
  layer.classList.add('solved');
}
// v0.6 (A3) assist hint: split dots + one line, the answer left as '?'
function fillHint(box, q) {
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k);
  const lines = sc.kind === 'one' ? [t('card_dots')] : strategyLines({ ...sc, c: '?' });
  box.appendChild(el(`<p class="hl0">${esc(t(q.assistTwo ? 'assist' : 'assist3'))}</p>`)); // v0.7a (A7): the old toast text, now the first line of the box
  box.appendChild(el(`<p class="hl">${esc(lines[lines.length - 1])}</p>`));
  const d = el('<div class="cdots split mini"></div>'); box.appendChild(d); splitDots(d, sc, 54);
}
// v0.6 (B9): a dodged boss attack; the first one in each world gives the boss-friend sticker
function dodged() {
  const wd = worldOf(G.levelId), pd = S.pd, f = pd.progress.friends || (pd.progress.friends = []);
  if (G.w.boss && !f.includes(wd)) { f.push(wd); store.saveProgress(pd); G.friendNew = true; toast(t('friend_got')); A.play('friend', { when: 0.2 }); }
  else { toast(t('dodged')); A.play('dodge'); }
}
// v0.7d (Drop D): the card text is the world's trick (plan table, EN / DE); the same trick the props on the way show.
// q (optional): in Rainbow levels a sum asked in the other order first gets 'a x b is the same as b x a. Use the easy one!'
export function strategyLines(sc, q = null) {
  const { t: tb, k, c } = sc;
  const turn = q && worldOf(G ? G.levelId || '' : '') === 'rb' && q.a !== tb ? [t('st_turn2', { a: q.a, b: q.b })] : [];
  return [...turn, ...trickLines(sc)];
}
const trickLines = (sc) => trickCardLines(sc, t, countSeq); // v0.7e: moved to tricks.js (pure, tested for every k)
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
// v0.7c (C2): the number pad over the world: the sum, the typed number (max 3 digits), keys 1-9, delete, 0, OK.
function showPad(q, again) {
  const layer = $('.padlayer', G.scr); if (!layer) return;
  const tn = $('.toast', G.scr); if (tn) tn.classList.remove('show');
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => `<button class="k pk" data-c="${v + 1}">${v}</button>`).join('') +
    `<button class="k pk" data-c="11" aria-label="${t('pad_del')}">${ICON.back}</button><button class="k pk" data-c="1">0</button><button class="k pk ok" data-c="12">${t('pad_ok')}</button>`;
  layer.innerHTML = `<div class="padcard" role="dialog" aria-label="${esc(t('pad_title'))}"><p class="ptitle">${t(again ? 'pad_again' : 'pad_title')}</p>
    <p class="psum">${qPromptHtml(q)}</p><p class="ptyped" aria-live="polite"></p><div class="gatepad wupad tpad">${keys}</div></div>`;
  layer.classList.add('show'); padFit($('.padcard', layer));
}
// v0.7f: the pad title shows on short screens too (844 x 390) when the whole card, with all 12 keys, still fits; else it is hidden
function padFit(card) {
  if (!card) return; card.classList.remove('notitle');
  const r = card.getBoundingClientRect(), H = card.parentElement ? card.parentElement.getBoundingClientRect() : { top: 0, bottom: innerHeight };
  if (r.top < H.top + 2 || r.bottom > H.bottom - 2) card.classList.add('notitle');
}
// v0.7e: the pad help (after the 2nd wrong re-type): the trick line with the answer and small split dots, above the typed number
function padHelp(q) {
  const card = $('.padlayer .padcard', G.scr); if (!card || $('.phelp', card)) return;
  const tb = cardTable(G.levelId, q.factId), k = q.a === tb ? q.b : q.a, sc = strategyCard(tb, k), lines = trickLines(sc);
  const ti = $('.ptitle', card); if (ti) ti.textContent = t('pad_help');
  const box = el(`<div class="phelp"><p class="hl">${esc(lines[lines.length - 1])}</p><div class="cdots split mini"></div></div>`);
  splitDots($('.cdots', box), sc, 40);
  card.insertBefore(box, $('.ptyped', card));
  padFit(card);
}
function hidePad() { const layer = $('.padlayer', G.scr); if (layer) { layer.classList.remove('show'); layer.innerHTML = ''; } }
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
  if (!G || G.over || cardOpen(G.w)) return; // v0.7e: no pause (Esc, P, the button, leaving the tab) while the Fix-it card or the pad is open: it cannot be skipped
  G.pausedMenu = true; input.clear();
  const sc = S.pd.progress.scroller, m = $('.menu', G.scr), rec = G.rec;
  const ghostOk = !G.ready && !!ghostFor(S.pd.ghosts, G.levelId, G.lid, !!G.w.hard);
  m.innerHTML = `<div class="pmenu"><h2>${t('paused')}</h2><button class="btn go goon">${t('go_on')}</button><button class="btn alt again">${t('start_again')}</button>${G.w.checkpoint && !G.w.boss && S.pd.run && S.pd.run.levelId === G.levelId ? `<button class="btn alt fromflag">${t('from_flag')}</button>` : ''}
    ${ghostOk ? `<button class="btn alt tog gh">${t('ghost')} <b>${ghostEnabled(S.pd, rec) ? t('on') : t('off')}</b></button>` : ''}
    <button class="btn alt tog snd">${t('sound')} <b>${S.settings.sound ? t('on') : t('off')}</b></button><button class="btn alt tog mus">${t('music')} <b>${S.settings.music ? t('on') : t('off')}</b></button><button class="btn alt tog arun">${t('auto_run')} <b>${S.settings.autoRun ? t('on') : t('off')}</b></button>
    <button class="btn alt tog calmb">${t('calm')} <b>${sc.calm ? t('on') : t('off')}</b></button>${G.movesOk ? `<button class="btn alt tog plainb">${t('plain_moves')} <b>${plainMoves(sc) ? t('on') : t('off')}</b></button>` : ''}
    <button class="btn alt tomap">${t('to_map')}</button><p class="small">${t('hold_r')}</p></div>`;
  m.classList.add('show');
  const tap = () => A.play('ui_tap');
  $('.goon', m).addEventListener('click', () => { tap(); closePause(); });
  const { again, exit } = G;
  $('.again', m).addEventListener('click', () => { tap(); bumpRestart(); quit(); S.pd.run = null; store.saveRun(S.pd); again(); });
  // v0.5a quick win 7: 'Try from flag' starts again at the flag (the checkpoint save), keeping the sums already done there
  const ff = $('.fromflag', m); if (ff) ff.addEventListener('click', () => { tap(); quit(); again(); });
  $('.tomap', m).addEventListener('click', () => { tap(); quit(); S.pd.run = null; store.saveRun(S.pd); exit(); });
  const gh = $('.gh', m); if (gh) gh.addEventListener('click', () => { tap(); const on = !ghostEnabled(S.pd, rec); setGhostEnabled(S.pd, on); rec.ghostOn = on; G.ghostData = on ? ghostFor(S.pd.ghosts, G.levelId, G.lid, !!G.w.hard) : null; store.saveProgress(S.pd); store.saveLevel(S.pd, G.levelId); openPause(); });
  $('.snd', m).addEventListener('click', () => { S.settings.sound = !S.settings.sound; A.setSound(S.settings.sound); store.saveSettings(S.settings); tap(); openPause(); });
  $('.mus', m).addEventListener('click', () => { S.settings.music = !S.settings.music; A.setMusic(S.settings.music); store.saveSettings(S.settings); tap(); openPause(); });
  const ar = $('.arun', m); if (ar) ar.addEventListener('click', () => { tap(); S.settings.autoRun = !S.settings.autoRun; store.saveSettings(S.settings); openPause(); });
  $('.calmb', m).addEventListener('click', () => {
    tap(); setCalmAll(sc, !sc.calm); store.saveProgress(S.pd);
    const c = calmOf(sc); G.calm = c; setView({ shake: c.shake, fewFx: c.fewFx }); A.setCalm(c); G.w.slow = c.slow ? C.CALM_SLOW : 1; G.w.moves = G.movesOk && c.world;
    openPause();
  });
  // v0.8 W1 Plain moves (only shown where the world has its own moves): same switch as on the parent page
  const pb = $('.plainb', m); if (pb) pb.addEventListener('click', () => { tap(); sc.calmNoWorld = !plainMoves(sc); store.saveProgress(S.pd); G.calm = calmOf(sc); G.w.moves = G.movesOk && G.calm.world; openPause(); });
}
function closePause() { if (!G) return; G.pausedMenu = false; const m = $('.menu', G.scr); m.classList.remove('show'); m.innerHTML = ''; input.clear(); }
function quit() { if (!G) return; G.over = true; G.doneDrawing = true; input.unbind(); removeEventListener('resize', G.fit); G = null; }

// ---- results (S10) ----
// v0.7a (A4): the medal follows the first-try sparks, not the time (Normal, Calm and Hard alike): gold = all but 1, silver = all but 2, else bronze.
// N = planned questions in the level (6). A pure guesser gets gold 1.8 % of the time. Old time-based medals stay (finish() keeps the higher one).
export const medalFor = medalForSparks;
async function finish() {
  if (G.knack) return finishKnack();
  if (G.ready) return finishReady();
  const Gs = G, w = Gs.w, pd = S.pd, rec = Gs.rec, levelId = Gs.levelId, d = today();
  input.unbind(); removeEventListener('resize', Gs.fit); Gs.doneDrawing = true;
  const steps = w.timer + w.penalty, firstPlay = rec.plays === 0; // Hard mode: +5 s per miss (normal mode: penalty is always 0)
  // v0.6b (D): Hard-mode best times are kept apart (bestHard); the medal still follows the time with the extra seconds
  const hardRun = !!w.hard, prevBest = bestOf(rec, Gs.lid, hardRun);
  // v0.8 W8: a run where Plain moves was switched mid-run played two layouts: it keeps its medal but sets no best time, bolt or ghost
  const mixed = !!w.moves !== Gs.moves0;
  const isBest = !mixed && (prevBest === null || steps < prevBest);
  const oldBest = prevBest;
  // v0.6 (A4): sparks = first-try right answers of planned questions ('Again!' questions do not count); 6 sparks = the Brain badge
  const sparks = w.answers.filter((a) => a.first && !a.again).length, misses = w.answers.filter((a) => !a.first).length;
  const brain = sparks >= C.SPARKS_FOR_BADGE && !Gs.resume;
  const m = medalFor(sparks, QUESTIONS[levelId], hardRun); // v0.7d: Hard gold = all first try
  // v0.7a (A4): Hard mode: the same spark medal, plus the Hard-time mark when the run (with its extra seconds) is quick enough (not a medal tier)
  const hardTime = !mixed && hardRun && steps / 60 <= hardLimitS(levelId, Gs.lvl);
  // v0.7a (A4) / v0.7b: bonus acorns for the Squad fuel: SPARK_ACORNS (7) per spark, 2 x that (14) more for 6 of 6 (the acorns picked up in the level stay as they are)
  const bonus = sparkBonus(sparks, brain), gained = w.acorns + bonus;
  if (pd.progress.restarts) delete pd.progress.restarts[levelId];
  rec.plays++; rec.medal = Math.max(rec.medal, m); rec.brainStar = rec.brainStar || brain; rec.finishedOn = d; if (hardTime) setHardTime(rec, Gs.lid);
  if (hardRun && m >= 3) rec.proGold = true;
  if (isBest) setBest(rec, Gs.lid, hardRun, steps);
  if (Gs.lid) rec.lastLid = Gs.lid; else delete rec.lastLid;
  const sc = pd.progress.scroller;
  sc.acornsTotal = (sc.acornsTotal || 0) + gained;
  const earned = Gs.inv ? true : sc.unlocked.includes(levelId);
  if (earned) delete rec.testOnly; else rec.testOnly = true;
  const nx = Gs.inv ? null : nextLevel(levelId);
  if (!Gs.inv && earned && nx && !sc.unlocked.includes(nx)) sc.unlocked.push(nx);
  if (!Gs.inv) recordLevel(sc, levelId, w.answers);
  recordDayPlayed(pd, d);
  if (Gs.missionSlot !== null && Gs.missionSlot !== undefined) completeDailySlot(pd, d, Gs.missionSlot);
  const shardsGot = (w.shards && w.shards.length) || 0;
  let shardsBanked = 0;
  if (shardsGot && m >= 2) {
    const sh = pd.progress.shards || (pd.progress.shards = {});
    const prev = new Set(sh[levelId] || []);
    for (const idx of w.shards) if (!prev.has(idx)) shardsBanked++;
    sh[levelId] = [...new Set([...(sh[levelId] || []), ...w.shards])].sort((a, b) => a - b);
  }
  pd.run = null; store.saveRun(pd);
  const gKey = ghostKey(levelId, Gs.lid, hardRun);
  let ghost = null;
  if (isBest && m >= 2 && !Gs.resume && !mixed) {
    ghost = { samples: Gs.samples, steps, lay: Gs.lid, hard: hardRun, hero: S.pid || 'fox' };
    pd.ghosts[gKey] = ghost;
  }
  pd.history = [...(pd.history || []), { day: d, level: levelId, steps, medal: m, right: sparks, notYet: misses }].slice(-C.HISTORY_KEEP);
  await store.saveLevel(pd, levelId, { ghost, ghostId: gKey });
  store.saveGate(pd, { cardIds: [...Gs.ctx.touchedCards], keepRun: true, history: pd.history[pd.history.length - 1] });
  G = null;
  results({ hardRun, inv: Gs.inv, perfect: sparks >= C.SPARKS_FOR_BADGE && !misses && !Gs.resume, acornsBefore: (sc.acornsTotal || 0) - gained, levelId, steps, penalty: w.penalty, m, isBest: Gs.inv ? false : isBest, oldBest, brain, sparks, hardTime, gained, shardsGot, shardsBanked, missed: [...Gs.ctx.missedHere], firstPlay, exit: Gs.exit, again: Gs.again, nx });
}
// v0.7a (A5): the results show 7 blocks and nothing else: 1 the sparks (6 stars + 'n of 6 first try!'), 2 the medal, 3 time and best (Hard: +s and the bolt),
// 4 the Squad fuel bar with '+N', 5 'Let's look again' (at most 3), 6 'Jump to the boss' (after a perfect Level 1), 7 Play again / Next / Map.
function results({ hardRun = false, inv = false, perfect = false, acornsBefore = null, levelId, steps, penalty = 0, m, isBest, oldBest, brain, sparks = 0, hardTime = false, gained = 0, shardsGot = 0, shardsBanked = 0, missed, firstPlay, exit, again, nx }) {
  A.play(m >= 3 ? 'cheer' : 'medal');
  const N = QUESTIONS[levelId];
  // v0.6b (C, founder call): after a perfect Level 1 (6 sparks, no miss) the boss of that world can be played next. Optional:
  // Level 2 stays open and stays the normal next step on the map.
  const jb = perfect && !isBoss(levelId) && levelNo(levelId) === 1 ? CHAIN.find((id) => isBoss(id) && worldOf(id) === worldOf(levelId)) : null;
  const names = ['', 'medal_bronze', 'medal_silver', 'medal_gold'];
  const sline = brain ? t('sparks_all', { m: N }) : t('sparks_line', { n: sparks, m: N });
    if (hardRun && m === 3) vo('vo_pro_gold'); else if (inv && m >= 2) vo('vo_portal_win'); else if (perfect) vo('vo_brain'); else if (m === 3) vo('vo_gold'); else vo('vo_' + (HERO_VO[S.pid] || 'fox') + '_win');
  const scr = show('results', `<div class="res"><div class="rleft"><div class="sparkrow" aria-label="${esc(sline)}">${Array.from({ length: N }, (_, i) => `<i class="spk ${i < sparks ? 'on' : ''}"></i>`).join('')}</div>
    <p class="sparkline ${brain ? 'brain' : ''}">${esc(sline)}</p>
    <div class="medalrow"><div class="medal m${m}" aria-label="${t(names[m])}"><span></span></div><h1>${t(names[m])}</h1></div>
    <div class="reshero"></div>
    ${shardsGot ? `<p class="shardres ${m >= 2 ? 'kept' : 'lost'}"><i class="shg"></i>${m >= 2 ? t('shard_kept', { n: shardsGot }) : t('shard_lost', { n: shardsGot })}</p>` : ''}
    ${hardTime ? `<p class="hardmark"><i class="bolt"></i>${t('hard_time')}</p>` : ''}</div>
    <div class="rright"><p class="rt"><span>${t('time')}</span><b>${fmtTime(steps)}</b>${isBest && oldBest !== null ? `<em>${t('new_best')}</em>` : ''}</p>
    <p class="rt rbest"><span>${t(hardRun ? 'best_hard' : 'best')}</span><b>${fmtTime(isBest ? steps : oldBest)}</b></p>
    ${penalty ? `<p class="rt hardrow"><span>${t('hard_extra')}</span><b>${t('plus_s', { s: Math.round(penalty / 60) })}</b></p>` : ''}
    <div class="fuelslot"></div>
    ${missed.length ? `<div class="lookagain"><h3>${t('look_again')}</h3><div class="las"></div></div>` : ''}
    ${jb ? `<div class="jbox"><p class="small">${t('jump_boss_line')}</p><button class="btn alt jumpboss">${t('jump_boss')}</button></div>` : ''}
    <div class="row res-actions">${nx ? `<button class="btn go nextb">${t('next_level')}</button>` : `<button class="btn go again">${t('replay')}</button>`}<button class="btn alt tomap">${t('to_map')}</button></div></div></div>`);
  const rh = $('.reshero', scr);
  if (rh) rh.appendChild(foxCanvas(m >= 2 ? 'dance1' : 'idle', innerHeight < 520 ? 74 : 104, m >= 2 ? 'joy' : 'happy', undefined, S.pid || 'fox', { gear: equippedGear(S.pd) }));
  if (isBest && oldBest !== null) { const c = el('<div class="confetti"></div>'); scr.appendChild(c); }
  // v0.6b (B8): the Squad fuel bar fills with this level's acorns and sparks; a newly opened look is named (and put on)
  const fresh = newLooks(S.pd); if (fresh.length) { store.saveProgress(S.pd); setView({ looks: wearing(S.pd) }); }
  $('.fuelslot', scr).appendChild(fuelNode(acornsBefore ?? fuelTotal(S.pd), fuelTotal(S.pd), fresh, { plus: gained }));
  const jbb = $('.jumpboss', scr);
  if (jbb) jbb.addEventListener('click', () => { A.play('ui_tap'); const sc = S.pd.progress.scroller;
    if (sc.unlocked.includes(levelId) && !sc.unlocked.includes(jb)) { sc.unlocked.push(jb); store.saveProgress(S.pd); }
    removeEventListener('keydown', key); exit(jb); });
  const las = $('.las', scr);
  if (las) for (const id of missed.slice(0, 3)) { const fam = id.includes(':') ? (id.startsWith('d:') ? (() => { const [, c, b] = id.split(':'); const k = +c / +b; return +b <= k ? `${+b}x${k}` : `${k}x${+b}`; })() : id.slice(3)) : id; const [a, b] = parseFact(fam); const tb = tableFor(levelId, id); const [x, y] = a === tb ? [a, b] : [b, a]; const n = el(`<div class="la"><b>${t('fact', { a: x, b: y, c: x * y })}</b></div>`); n.appendChild(dots(x, y, { max: 140, maxH: 40 })); las.appendChild(n); }
  const agb = $('.again', scr); if (agb) agb.addEventListener('click', () => { A.play('ui_tap'); again(); });
  $('.tomap', scr).addEventListener('click', () => { A.play('ui_tap'); exit(); });
  const nb = $('.nextb', scr); if (nb) nb.addEventListener('click', () => { A.play('ui_tap'); exit(nx); });
  try { (nb || $('.again', scr)).focus({ preventScroll: true }); } catch { /* fine */ } // v0.5a: Next is already selected
  const key = (e) => { if (S.screen !== 'results') return removeEventListener('keydown', key); if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); removeEventListener('keydown', key); (nb || $('.again', scr)).click(); } };
  addEventListener('keydown', key);
}
// v0.7b (B3): the end of a Ready Today run. Spark acorns are given (A4); no medal, no best time, no ghost, no unlocks, no level record.
// Once finished, Ready Today is gone until the date changes (progress.readyDoneOn). No streaks, no days, no "come back".

// v1.2.0-c Codebreaker / Code-Knacker results: NO Gold/Silver/Bronze medal; awards Brain Star on 4/4 first try + sticker per crack.
async function finishKnack() {
  const Gs = G, w = Gs.w, pd = S.pd, d = today(), N = Gs.ctx.nQ;
  input.unbind(); removeEventListener('resize', Gs.fit); Gs.doneDrawing = true;
  const sparks = w.answers.filter((a) => a.first && !a.again).length;
  const brain = sparks >= N;
  const cracks = Gs.ctx.cracks || [];
  pd.progress.knackPlays = (pd.progress.knackPlays || 0) + 1;
  pd.progress.stickers = Array.isArray(pd.progress.stickers) ? pd.progress.stickers : [];
  let newStickers = 0;
  for (const cr of cracks) {
    const sid = `knack:${cr.cardId}`;
    if (!pd.progress.stickers.includes(sid)) { pd.progress.stickers.push(sid); newStickers++; }
  }
  recordDayPlayed(pd, d);
  if (Gs.missionSlot !== null && Gs.missionSlot !== undefined) completeDailySlot(pd, d, Gs.missionSlot);
  const gained = w.acorns + sparkBonus(sparks, brain);
  pd.progress.scroller.acornsTotal = (pd.progress.scroller.acornsTotal || 0) + gained;
  await store.saveGate(pd, { factIds: Object.keys(pd.facts || {}), cardIds: [...Gs.ctx.touchedCards], keepRun: true });
  G = null;
  A.play(brain ? 'cheer' : 'medal');
  if (brain) vo('vo_brain'); else if (cracks.some((c) => c.graduated)) vo('vo_code_done'); else if (cracks.length) vo('vo_code_half');
  const scr = show('results', `<div class="card res knackres"><h1>${t('code_end')}</h1>
    <div class="rfox"></div>
    <p class="sparks">${Array.from({ length: N }, (_, i) => `<i class="sp ${i < sparks ? 'on' : ''}">★</i>`).join('')}</p>
    <p class="rsub">${brain ? t('sparks_all', { m: N }) : t('sparks_line', { n: sparks, m: N })}</p>
    ${brain ? `<p class="rbrain"><i class="bs"></i> ${esc(t('code_brain').replace(/\s*(Brain Star|Denk-Stern)!?$/, ''))}</p>` : `<p class="rnote">${esc(t('code_no_medal'))}</p>`}
    ${cracks.length ? `<p class="rstick">${esc(t('code_sticker'))} (+${cracks.length})</p>` : ''}
    <div class="rbtns"><button class="btn go tomap">${t('back')}</button></div></div>`);
  $('.rfox', scr).appendChild(foxCanvas(brain ? 'dance1' : 'happy', 150, 'joy', undefined, S.pid || 'fox', { gear: equippedGear(pd) }));
  $('.tomap', scr).addEventListener('click', () => { A.play('ui_tap'); Gs.exit(); });
}

async function finishReady() {
  const Gs = G, w = Gs.w, pd = S.pd, d = today(), N = Gs.ctx.nQ;
  recordDayPlayed(pd, d);
  if (Gs.missionSlot !== null && Gs.missionSlot !== undefined) completeDailySlot(pd, d, Gs.missionSlot);
  input.unbind(); removeEventListener('resize', Gs.fit); Gs.doneDrawing = true;
  const sparks = w.answers.filter((a) => a.first && !a.again).length;
  const brain = sparks >= N; // all first try
  const gained = w.acorns + sparkBonus(sparks, brain);
  const p = pd.progress, sc = p.scroller, before = sc.acornsTotal || 0;
  if (p.restarts) delete p.restarts.ready;
  p.readyDoneOn = d; p.readyPlays = (p.readyPlays || 0) + 1; delete p.readyPlan;
  sc.acornsTotal = before + gained;
  pd.run = null; store.saveRun(pd);
  await store.saveProgress(pd);
  G = null;
  readyResults({ N, sparks, brain, before, gained, missed: [...Gs.ctx.missedHere], exit: Gs.exit });
}
function readyResults({ N, sparks, brain, before, gained, missed, exit }) {
  A.play(brain ? 'cheer' : 'medal');
  const sline = brain ? t('sparks_all', { m: N }) : t('sparks_line', { n: sparks, m: N });
  const scr = show('results', `<div class="res ready"><div class="rleft"><p class="small rtag">${t('ready_title')}</p><div class="sparkrow" aria-label="${esc(sline)}">${Array.from({ length: N }, (_, i) => `<i class="spk ${i < sparks ? 'on' : ''}"></i>`).join('')}</div>
    <p class="sparkline ${brain ? 'brain' : ''}">${esc(sline)}</p><p class="alldone">${t('ready_done')}</p></div>
    <div class="rright"><div class="fuelslot"></div>
    ${missed.length ? `<div class="lookagain"><h3>${t('look_again')}</h3><div class="las"></div></div>` : ''}
    <div class="row"><button class="btn go tomap">${t('to_map')}</button></div></div></div>`);
  const fresh = newLooks(S.pd); if (fresh.length) { store.saveProgress(S.pd); setView({ looks: wearing(S.pd) }); }
  $('.fuelslot', scr).appendChild(fuelNode(before, fuelTotal(S.pd), fresh, { plus: gained }));
  const las = $('.las', scr);
  if (las) for (const id of missed.slice(0, 3)) { const [a, b] = parseFact(id); const tb = cardTable('', id); const [x, y] = a === tb ? [a, b] : [b, a]; const n = el(`<div class="la"><b>${t('fact', { a: x, b: y, c: x * y })}</b></div>`); n.appendChild(dots(x, y, { max: 140, maxH: 40 })); las.appendChild(n); }
  const mb = $('.tomap', scr), go = () => { removeEventListener('keydown', key); A.play('ui_tap'); exit(); };
  mb.addEventListener('click', go, { once: true });
  try { mb.focus({ preventScroll: true }); } catch { /* fine */ }
  const key = (e) => { if (S.screen !== 'results') return removeEventListener('keydown', key); if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); go(); } };
  addEventListener('keydown', key);
}
async function bossWin() {
  const Gs = G, pd = S.pd, rec = Gs.rec, d = today();
  input.unbind(); removeEventListener('resize', Gs.fit);
  rec.plays++; rec.medal = Math.max(rec.medal, 1); rec.finishedOn = d;
  if (pd.progress.restarts) delete pd.progress.restarts[Gs.levelId];
  const friendNew = !!Gs.friendNew;
  const sc0 = pd.progress.scroller; sc0.acornsTotal = (sc0.acornsTotal || 0) + (Gs.w.acorns || 0); // v0.7e: the acorns picked up in the arena go to the Squad fuel (they were lost before)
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
  const scr = show('bosswin', `<div class="bw"><h1>${t('boss_ko')}</h1><div class="bwrow"><div class="bwfox"></div><div class="bwboss">${C.WORLD_MOVES ? '<span class="dizzy-stars" aria-hidden="true">★ ★ ★</span>' : ''}${bossImg(wd, 'friendly', 'bwimg')}</div></div><p class="bwline">${t(C.WORLD_MOVES ? 'end_' + wd + '_w' : 'end_' + wd)}</p>
    <p class="bwpart">${pa ? `<img class="bwpimg ${gold ? 'gold' : ''}" src="${pa.img.src}" alt="">` : ''}${t('part_added_' + wd)} ${gold ? t('part_is_gold') : t('parts_n', { n: partsFound(pd, wd), m: partsMax(wd) })}</p>
    ${friendNew ? `<p class="bwfriend">${t('friend_line')}</p>` : ''}
    <div class="row">${share ? `<button class="btn alt sharedoor">${t('share_door')}</button>` : ''}<button class="btn go tomap">${t('to_map')}</button></div></div>`);
  A.play(gold ? 'part_gold' : 'part', { when: 0.8 });
  if (share) $('.sharedoor', scr).addEventListener('click', () => { removeEventListener('keydown', key); A.play('ui_tap'); shareDoorScreen(wd, () => Gs.exit(null, { boss: true })); });
  $('.bwfox', scr).appendChild(foxCanvas('dance1', 200, 'joy', undefined, (S.pid || (S.settings && S.settings.lastPlayer) || 'fox'), { gear: equippedGear(S.pd) })); // v1.1.0-b: Boss Win shows the equipped cosmetics + victory emote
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
  A.setTrack('mus_rb');
  A.play('fanfare_win'); setTimeout(() => A.play('cheer'), 900);
  const friends = ['rb', 'x2', 'x10', 'x5', 'x3', 'x4', 'x9', 'x6', 'x8', 'x7'].map((wd, i) => `<span class="pf pf${i}">${bossImg(wd, 'friendly', 'pfimg')}</span>`).join('');
  const scr = show('finale', `<div class="fin" role="dialog" aria-label="${t('fin_title')}"><div class="confetti"></div><h1>${t('fin_title')}</h1><p class="finline">${t(C.WORLD_MOVES ? 'end_rb_w' : 'end_rb')}</p>${C.WORLD_MOVES ? `<p class="fincred">${t('fin_credits')}</p>` : ''}
    <div class="parade">${friends}</div><div class="finfox finheroes" aria-label="Times Squad"></div><p class="finskip">${t('fin_skip')}</p></div>`);
  const activeHero = S.pid || (S.settings && S.settings.lastPlayer) || 'fox';
  const squad = [activeHero, ...['fox', 'panda', 'frog', 'owl'].filter((h) => h !== activeHero)];
  const hSz = innerHeight < 520 ? 86 : 132;
  const gEq = equippedGear(S.pd);
  const renderSquad = () => {
    const box = $('.finfox', scr); if (!box) return; box.innerHTML = '';
    for (const hid of squad) {
      const slot = document.createElement('span');
      slot.className = 'finh' + (hid === activeHero ? ' active' : '');
      slot.dataset.hero = hid;
      slot.appendChild(foxCanvas('dance1', hid === activeHero ? Math.round(hSz * 1.12) : hSz, 'joy', undefined, hid, { gear: gEq }));
      box.appendChild(slot);
    }
  };
  renderSquad();
  Promise.all(squad.map((h) => preloadHero(h))).then(() => { if (S.screen === 'finale') renderSquad(); }).catch(() => {});
  let done = false; const go = () => { if (done) return; done = true; clearTimeout(tm); removeEventListener('keydown', key); A.play('ui_tap'); Gs.exit(null, { boss: true, finale: true }); };
  const key = (e) => { e.preventDefault(); go(); };
  setTimeout(() => { if (!done) { scr.addEventListener('click', go); addEventListener('keydown', key); } }, 400); // a short guard so the last jump press does not skip it
  const tm = setTimeout(go, 12000);
}
export function levelTitle(id) { if (C.WORLD_MOVES && id === 'rb-L1') return t('lv_rb_tour'); if (C.WORLD_MOVES && id === 'rb-L2') return t('lv_rb_mix'); if (C.WORLD_MOVES && id === 'rb-L3') return t('lv_rb_centre'); return t('lv_' + id); }
export { fmtTarget };
export const live = () => G;
// v0.6b (B8) Squad fuel bar (also used on the map and the fuel screen): fills from 'from' acorns to 'to' acorns
export function fuelNode(from, to, fresh = [], { big = false, plus = 0 } = {}) {
  const b1 = fuelBar(to, S.pd), b0 = fuelBar(from, S.pd), same = b0.next === b1.next;
  const n = el(`<div class="fuel ${big ? 'big' : ''}" role="img" aria-label="${t('fuel')}"><span class="fl">${t('fuel')}${plus ? ` <b class="fplus">${t('fuel_plus', { n: plus })}</b>` : ''}</span><span class="fbar"><i></i></span>
    <span class="fnext">${b1.next ? t('fuel_next', { n: b1.left, item: t('look_' + b1.next.id) }) : t('fuel_all')}</span>${fresh.map((id) => `<b class="fnew">${t('fuel_new', { item: t('look_' + id) })}</b>`).join('')}</div>`);
  const bar = $('.fbar', n); bar.style.setProperty('--k', String(same ? b0.k : 0));
  requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty('--k', String(b1.k))));
  if (fresh.length) setTimeout(() => A.play('part_gold'), 900);
  return n;
}

