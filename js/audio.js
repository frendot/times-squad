// Sound: real recordings only (spec 12, 13.2). Web Audio with pre-decoded buffers, one gain for effects and one for music.
// No oscillators, no generated audio, no text-to-speech. If a file fails to load, that sound simply does not play.
// The iPhone silent switch is respected: we do not change navigator.audioSession (Chief of Staff call).
let ctx = null, sfx = null, mus = null, musicSrc = null;
const buffers = {};
const stats = { total: 0, loaded: 0, failed: 0, played: 0 };
self.__tsAudio = stats;
let soundOn = true, musicOn = false, wantMusic = false, loading = null, soft = 1, noMusic = false; // v0.5a Calm: softer sounds, music off
const FILES = ['tap', 'pop', 'feet', 'glock', 'chimes', 'cheer', 'woo', 'boing', 'shuffle', 'clap', 'squeak', 'splat', 'splosh', 'giggle',
  'laugh', 'munch', 'stomp', 'swish', 'fabric', 'uke', 'fanfare', 'ting', 'hmph', 'music', 'leafstep', 'rustle', 'sneeze', 'wind', 'spring',
  'toybop', 'duck', 'moo', 'goat', 'cowbell', 'hiccup', 'rain', 'snowstep', 'bubbles', 'blow', 'hey', 'roar', // v0.4.1 boss sounds
  'towel', 'slidewood', 'carrot', 'bzz', 'claws', 'mouse', 'drip', 'snore', 'wheel', 'woodtap', 'coinspin', 'squelch', 'ball', 'sponge', 'jingle', 'rocket', 'vacuum', 'ching', 'door']; // v0.5 B2
// Event -> [file, playback rate, gain]. Pitch steps use the playback rate of the same real recording.
const EVENTS = {
  ui_tap: ['tap', 1, 0.8], start_jingle: ['fanfare', 1, 0.9],
  jump: ['fabric', 1.25, 0.55], moonhop: ['spring', 0.7, 0.5], bigthud: ['stomp', 0.62, 0.8], iceslip: ['slidewood', 1.5, 0.5], gust: ['wind', 1.1, 0.5], raftsplash: ['splosh', 1.3, 0.7], raftknock: ['woodtap', 0.8, 0.45], cannonload: ['ball', 0.8, 0.6], cannonfire: ['pop', 0.55, 0.95], cannonwhoosh: ['swish', 0.7, 0.6], cannonland: ['sponge', 1.0, 0.55], skion: ['snowstep', 1.3, 0.7], skigo: ['swish', 1.2, 0.5], skiswish: ['swish', 1.6, 0.22], skibump: ['snowstep', 0.8, 0.55], skijump: ['spring', 0.8, 0.6], skiwhoosh: ['wind', 1.3, 0.55], skiland: ['snowstep', 0.7, 0.85], craterbounce: ['spring', 0.62, 0.8], craterboost: ['boing', 0.7, 0.5], carin: ['door', 1.1, 0.55], cargo: ['cowbell', 0.9, 0.45], carhum: ['wheel', 0.55, 0.3], carend: ['door', 1.25, 0.5], cardrop: ['leafstep', 0.9, 0.6], /* v0.8 W10 Island coconut cannon (real ball / pop / swish / sponge recordings; SOUNDS.md) */ liftin: ['vacuum', 0.7, 0.45], liftwhoosh: ['wind', 1.4, 0.6], lifttop: ['pop', 1.1, 0.5], /* v0.8 W9 Jupiter lift tubes (real vacuum / wind / pop recordings; SOUNDS.md) */ cartboard: ['woodtap', 0.7, 0.7], cartgo: ['wheel', 0.8, 0.6], cartclack: ['wheel', 1.5, 0.25], cartbump: ['stomp', 1.3, 0.55], cartstop: ['spring', 1.1, 0.6], ringlaunch: ['spring', 1.35, 0.7], ringwhoosh: ['swish', 0.85, 0.6], ringland: ['ting', 1.0, 0.5], /* v0.8 W7 Saturn ring launchers (real spring / swish / ting recordings; SOUNDS.md) */ cloudboing: ['boing', 0.75, 0.6], cloudspring: ['spring', 0.9, 0.45], leafbounce: ['rustle', 1.15, 0.75], leafboing: ['boing', 1.35, 0.35], leafboost: ['spring', 1.15, 0.55], leafkick: ['leafstep', 1.1, 0.6], leafrest: ['rustle', 0.85, 0.4], /* v0.8 W5 Autumn Alps leaf piles (real leaf / boing / spring recordings) */ cloudboost: ['spring', 1.25, 0.6], /* v0.8 W4b: bounce clouds (real recordings; SOUNDS.md) */ /* v0.8 W4: a gust in x3 Cloud Land (the real wind recording; SOUNDS.md) */ /* v0.8 W3: a slide on the x8 ice (real scrape recording, pitched up; SOUNDS.md) */ /* v0.8 W2: Jupiter heavy landing = the real stomp recording (hand on a mattress), slow */ /* v0.8 W1: Moon jump = the real spring recording, slow and soft */ jump_big: ['spring', 1, 0.8], land: ['leafstep', 1, 0.45], step: ['leafstep', 1.15, 0.22], mushroom: ['spring', 1.2, 0.8],
  pit: ['splosh', 1.1, 0.7], pit_back: ['boing', 1.3, 0.6], sign: ['ting', 1, 0.55], acorn: ['ting', 1.6, 0.35], flower: ['chimes', 1.2, 0.5],
  power: ['fanfare', 1.26, 0.8], power_end: ['glock', 0.8, 0.5], bubble_in: ['pop', 1.3, 0.6], bubble_pop: ['pop', 0.8, 0.9],
  bop: ['pop', 0.7, 1], bump: ['hmph', 1.2, 0.6], right: ['chimes', 1, 0.7], wrong: ['squeak', 1, 0.5], curtain: ['rustle', 0.9, 0.7],
  checkpoint: ['glock', 1.26, 0.6], finish: ['fanfare', 1, 0.9], medal: ['clap', 1, 0.7], cheer: ['cheer', 1, 0.7],
  attack_warn: ['hmph', 0.85, 0.9], attack_spin: ['wind', 1, 0.9], attack_stomp: ['stomp', 1, 0.9], attack_sneeze: ['sneeze', 1, 1], boss_bop: ['toybop', 1, 1], boss_win: ['laugh', 1, 1], fanfare_win: ['fanfare', 1, 1],
  portalin: ['swish', 0.6, 0.9], portalhum: ['wind', 0.7, 0.45], portalout: ['pop', 0.8, 0.8], lavafizz: ['blow', 0.75, 0.7], shard: ['ting', 2, 0.6], zap: ['spring', 1.6, 0.6], zapcrack: ['pop', 0.65, 0.7], blastcharge: ['ting', 1.4, 0.4], blastempty: ['tap', 1.3, 0.3], /* v0.9 S2 wrist blaster: the real spring snap (high) + the real pop (low = the object cracks / freezes / clicks on), a real ting for a charge, a soft real tap at 0 charges or in the Bay Rule zone; 'zap' + 'empty click' are on 'To record later' */ // v0.9 S1 Saturn portals: real recordings re-pitched (new ones on 'To record later')
  zipgrab: ['woodtap', 1.25, 0.6], ziprun: ['wheel', 1.4, 0.4], zipoff: ['swish', 1.1, 0.55], capboing: ['boing', 0.9, 0.65], capspring: ['spring', 1.0, 0.4], capboost: ['spring', 1.3, 0.6], beebuzz: ['bzz', 1.1, 0.5], pulley: ['woodtap', 0.9, 0.55], riversplash: ['splosh', 0.9, 0.8], bramble: ['rustle', 1.2, 0.7], cartrun: ['wheel', 0.8, 0.45], carthop: ['spring', 0.8, 0.5], railclang: ['ting', 0.7, 0.55], slabcrack: ['woodtap', 0.6, 0.6], slabfall: ['stomp', 0.55, 0.7], geyhiss: ['blow', 0.9, 0.6], geyboost: ['blow', 1.25, 0.7], lever: ['door', 1.3, 0.6], minegate: ['door', 0.8, 0.7], canyondrop: ['wind', 0.8, 0.6], mudblop: ['squelch', 0.7, 0.8], roverrun: ['wheel', 1.15, 0.4], roverhop: ['spring', 1.1, 0.5], mooncrack: ['woodtap', 0.8, 0.55], moonfall: ['stomp', 0.45, 0.65], ventwhoosh: ['blow', 1.15, 0.6], ventboost: ['blow', 1.45, 0.7], relay: ['ting', 1.25, 0.6], meteorgate: ['door', 1.0, 0.7], moondrop: ['wind', 0.65, 0.6], lavahiss: ['blow', 0.6, 0.75], skiffrun: ['wheel', 1.25, 0.4], skiffhop: ['spring', 1.15, 0.5], dockcrack: ['woodtap', 1.0, 0.6], dockfall: ['splosh', 0.9, 0.7], blowhiss: ['blow', 1.05, 0.65], blowboost: ['blow', 1.35, 0.75], docksw: ['woodtap', 1.2, 0.6], tikigate: ['door', 0.9, 0.7], lagoonsplash: ['splosh', 0.85, 0.8], tideblop: ['squelch', 0.9, 0.75], gliderrun: ['blow', 1.3, 0.35], gliderhop: ['spring', 1.25, 0.5], wispcrack: ['woodtap', 1.25, 0.55], wispfall: ['blow', 0.8, 0.55], updraft: ['blow', 1.15, 0.65], updraftboost: ['blow', 1.45, 0.75], windvane: ['tap', 1.1, 0.65], stormgate: ['door', 1.05, 0.7], stormzap: ['stomp', 0.8, 0.7], stormdrop: ['blow', 0.65, 0.7], rbswitch: ['chimes', 1.2, 0.65], rbgate: ['chimes', 0.95, 0.7], rbdrop: ['splosh', 1.0, 0.7], /* v0.9 RB1 Rainbow Finale: existing real recordings re-used (SOUNDS.md 'To record later') */ /* v0.9 W3a Cloud Land: existing real recordings re-used (SOUNDS.md 'To record later') */ /* v0.9 W10a Tropical Island: existing real recordings re-used (SOUNDS.md 'To record later') */ /* v0.9 W5a Moon: existing real recordings re-used (better takes: SOUNDS.md 'To record later') */ /* v0.9 W4a Red Canyon: existing real recordings re-used (better takes: SOUNDS.md 'To record later') */ // v0.9 W2a Spring Meadow: existing real recordings re-used (better ones on SOUNDS.md 'To record later')
  focus: ['glock', 1.5, 0.3], ding: ['ting', 1.2, 0.6], leg: ['chimes', 1.35, 0.55], penalty: ['tap', 0.7, 0.5], restart: ['swish', 1.2, 0.5],
  squeak: ['squeak', 1.3, 0.5], giggle: ['giggle', 1, 0.6], woo: ['woo', 1, 0.8],
  // v0.5 B2: moves, parts, score, Share Door, launch (all real recordings, SOUNDS.md)
  jump2: ['fabric', 1.5, 0.55], glide: ['towel', 1, 0.6], slide: ['slidewood', 1, 0.7], part: ['chimes', 1.5, 0.6], part_gold: ['glock', 1.68, 0.6],
  // v0.6 Drop A: Fix-it card, sparks, Brain badge, Again!, dodge sticker (re-used real recordings, SOUNDS.md)
  spark: ['jingle', 1.25, 0.55], card_wobble: ['boing', 1.4, 0.35], card_right: ['chimes', 1.12, 0.75], badge: ['glock', 1.33, 0.6], again: ['ting', 0.9, 0.5], dodge: ['swish', 1.05, 0.6], friend: ['pop', 1.2, 0.8],
  score_line: ['ching', 1, 0.7], /* v0.7f: the 'Fixed it!' placeholder sound is gone (text only; voice() below is the hook) */ share_door: ['door', 1, 0.8], sticker: ['pop', 1.2, 0.8], count: ['glock', 1.12, 0.8], rocket: ['rocket', 0.8, 1], rumble: ['vacuum', 1, 0.8],
};
// v0.4.1 boss moves: look -> layers of [file, rate, gain, delay s]. All real recordings (see SOUNDS.md for the stand-ins).
const BOSS_SFX = {
  leafspin: [['wind', 1, 0.9], ['rustle', 1, 0.6, 0.1]], babies: [['boing', 1.3, 0.7], ['boing', 1.5, 0.6, 0.25], ['boing', 1.7, 0.5, 0.5]],
  stomp: [['stomp', 1, 1]], sneeze: [['sneeze', 1.15, 1]],
  coconut: [['shuffle', 0.7, 0.9], ['tap', 0.6, 0.6, 0.3]], hula: [['fabric', 0.8, 0.9], ['fabric', 0.9, 0.7, 0.35], ['wind', 1.1, 0.5]], juice: [['splosh', 1, 1]],
  moonjump: [['spring', 0.7, 0.9], ['stomp', 0.8, 0.7, 0.6]], bubbles: [['bubbles', 1, 1]], moo: [['moo', 1, 1]],
  rain: [['rain', 1, 0.9]], puffs: [['stomp', 1.4, 0.7], ['fabric', 1, 0.6, 0.15]], thunder: [['stomp', 0.6, 1], ['hmph', 0.6, 0.5, 0.1]],
  hiccup: [['hiccup', 1, 1]], tumble: [['rustle', 0.8, 0.9], ['rustle', 0.9, 0.7, 0.4]], sand: [['wind', 1.2, 0.8], ['rustle', 1.4, 0.4]],
  bell: [['cowbell', 1, 1], ['goat', 1, 0.8, 0.35]], leaves: [['rustle', 1, 0.9], ['leafstep', 1, 0.6, 0.3]], hey: [['hey', 1, 1]],
  ring: [['swish', 0.8, 1]], spinwind: [['fabric', 0.75, 0.9], ['wind', 1, 0.6]], juggle: [['stomp', 1.7, 0.7], ['stomp', 1.8, 0.7, 0.3], ['stomp', 1.6, 0.7, 0.6]],
  snowball: [['snowstep', 0.8, 1], ['snowstep', 0.9, 0.8, 0.3]], ice: [['snowstep', 1.5, 0.8], ['swish', 0.6, 0.6, 0.1]], nose: [['blow', 1, 0.9], ['fabric', 1.3, 0.6, 0.2]],
  belly: [['boing', 0.6, 0.9], ['stomp', 0.7, 0.9, 0.05]], storm: [['wind', 0.9, 1]], moons: [['blow', 0.9, 0.9], ['tap', 1.4, 0.5, 0.3], ['tap', 1.6, 0.5, 0.5]],
  colorsneeze: [['sneeze', 1.2, 1], ['pop', 1, 0.8, 0.35]], tail: [['swish', 0.7, 1], ['fabric', 0.8, 0.6, 0.1]],
  roar: [['roar', 1, 1], ['duck', 0.8, 0.5, 0.1], ['duck', 0.7, 0.4, 0.5]],
  roar_w: [['roar', 1, 1]],
  dizzy: [['chimes', 1.35, 0.8]],
  vinezip: [['swish', 0.9, 1], ['leaf', 1.0, 0.8, 0.1]],
  cocoshots: [['stomp', 0.9, 0.9], ['splosh', 1.0, 0.8, 0.25]],
  floatstomp: [['boing', 0.65, 0.9], ['stomp', 0.7, 0.9, 0.2]],
  gustburst: [['wind', 1.15, 1]],
  cartroll: [['stomp', 1.2, 0.8], ['tap', 0.9, 0.7, 0.15]],
  gondola: [['bell', 1.1, 0.85], ['swish', 0.85, 0.8, 0.15]],
  ringpop: [['chimes', 1.2, 0.9], ['pop', 0.9, 0.8, 0.15]],
  skislide: [['snowstep', 1.3, 0.9], ['swish', 0.9, 0.8, 0.1]],
  presslift: [['stomp', 0.75, 1], ['blow', 1.1, 0.8, 0.2]],
  remix: [['roar', 1.0, 0.9], ['chimes', 1.1, 0.75, 0.2]],
};
export function bossSound(look) {
  const L = BOSS_SFX[look]; if (!L) return false;
  let any = false; for (const [f, r, g, d] of L) any = playBuf(f, r, g, d || 0) || any; return any || !!ctx;
}
// v0.5b2: each bad guy's own sound when bopped (layered on the shared pop). All real recordings (SOUNDS.md).
const BAD_SFX = { bee: ['bzz', 1.1, 0.7], carrot: ['carrot', 1, 0.8], crab: ['claws', 1, 0.8], starfish: ['giggle', 1.3, 0.6], ufo: ['bubbles', 1.3, 0.6],
  mouse: ['mouse', 1, 0.7], cloud: ['blow', 1.2, 0.7], raindrop: ['drip', 1, 0.8], tumbleweed: ['rustle', 1.2, 0.8], lizard: ['snore', 1, 0.7],
  cheese: ['wheel', 1, 0.8], pinecone: ['woodtap', 1, 0.8], ringrock: ['coinspin', 1, 0.7], jelly: ['squelch', 1, 0.8], snowball: ['snowstep', 1.2, 0.9],
  penguin: ['slidewood', 1.4, 0.7], storm: ['wind', 1.3, 0.7], moon: ['ball', 1, 0.8], sparklestar: ['jingle', 1, 0.7], paintblob: ['sponge', 1, 0.8],
  cone: ['ball', 1.2, 0.8], tire: ['wheel', 0.9, 0.8], drone: ['wind', 1.5, 0.7], nut: ['tap', 0.8, 0.9] }; // v0.9 W7a Robot Factory (existing recordings) // v0.9 W9a Night City (existing recordings)
export function badSound(name) { const b = BAD_SFX[name]; return b ? playBuf(b[0], b[1], b[2], 0.06) : false; }
export const BAD_NAMES = Object.keys(BAD_SFX);
// The shared laugh, pitched per boss (the same recording at a different playback rate).
export const laugh = (rate = 1) => playBuf('laugh', rate, 1);
export const BOSS_LOOKS = Object.keys(BOSS_SFX);
const STEP = (n) => Math.pow(2, n / 12);
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];
export function unlock() {
  try {
    if (!ctx) {
      const AC = self.AudioContext || self.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      sfx = ctx.createGain(); sfx.gain.value = soundOn ? soft : 0; sfx.connect(ctx.destination);
      mus = ctx.createGain(); mus.gain.value = musicOn && !noMusic ? 0.35 : 0; mus.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { ctx = null; }
  if (!loading) loading = loadAll();
}
async function loadOne(id) {
  try {
    const r = await fetch(new URL('../audio/' + id + '.m4a', import.meta.url));
    if (!r.ok) throw new Error('missing');
    const ab = await r.arrayBuffer();
    buffers[id] = await new Promise((ok, bad) => { const p = ctx.decodeAudioData(ab, ok, bad); if (p && p.catch) p.catch(bad); });
    stats.loaded++;
  } catch { stats.failed++; }
}
async function loadAll() {
  if (!ctx) return;
  stats.total = FILES.length;
  for (const id of FILES) await loadOne(id); // background, one by one; the game never waits for it
  await loadVoices();
  if (wantMusic) startMusic();
}
// v0.7f voice hook (T F: v0.7 ships the 'Fixed it!' lines as text only). To add a real recording later, with no code change:
// put the .m4a in src/audio/ and add an entry to "voices" in src/audio/manifest.json with id, lang, event, file, recordedBy and consent: true
// (see VOICE.md). Only such entries load. An event or language with no clip plays nothing (no error, no stand-in sound).
const VO = {}; // event -> lang -> [buffer ids]
export const voiceStats = () => JSON.parse(JSON.stringify(VO));
self.__tsVoices = voiceStats;
async function loadVoices() {
  let m = null;
  try { const r = await fetch(new URL('../audio/manifest.json', import.meta.url)); if (r.ok) m = await r.json(); } catch { m = null; }
  for (const v of (m && m.voices) || []) {
    if (!v || !v.file || !v.event || !v.lang || !v.recordedBy || v.consent !== true || v.placeholder) continue;
    const id = String(v.file).replace(/\.m4a$/, ''); await loadOne(id);
    if (buffers[id]) ((VO[v.event] = VO[v.event] || {})[v.lang] = VO[v.event][v.lang] || []).push(id);
  }
}
export function voice(event, lang, n = 0) {
  const L = VO[event] && VO[event][lang];
  return L && L.length ? playBuf(L[((n % L.length) + L.length) % L.length], 1, 1) : false;
}
function playBuf(id, rate = 1, gain = 1, when = 0) {
  if (!ctx || !soundOn || !buffers[id]) return false;
  try {
    const s = ctx.createBufferSource(); s.buffer = buffers[id]; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(sfx);
    s.start(ctx.currentTime + when); stats.played++; return true;
  } catch { return false; }
}
export function play(event, opts = {}) {
  const e = EVENTS[event]; if (!e) return false;
  return playBuf(e[0], e[1] * (opts.rate || 1), e[2] * (opts.gain || 1), opts.when || 0);
}
// Rising notes on the same glockenspiel recording (power meter).
export const step = (event, n) => play(event, { rate: STEP(SCALE[Math.max(0, Math.min(SCALE.length - 1, n))]) });
export function setSound(on) { soundOn = on; if (sfx) sfx.gain.value = on ? soft : 0; }
export function setCalm({ soft: sf = false, music: nm = false } = {}) { soft = sf ? 0.55 : 1; noMusic = !!nm; if (sfx) sfx.gain.value = soundOn ? soft : 0; if (mus) mus.gain.value = musicOn && !noMusic ? 0.35 : 0; if (noMusic) stopMusic(); }
export function setMusic(on) { musicOn = on; if (mus) mus.gain.value = on ? 0.35 : 0; if (on) startMusic(); else stopMusic(); }
export function startMusic() {
  wantMusic = true;
  if (!ctx || !musicOn || noMusic || musicSrc || !buffers.music) return;
  try { musicSrc = ctx.createBufferSource(); musicSrc.buffer = buffers.music; musicSrc.loop = true; musicSrc.connect(mus); musicSrc.start(); stats.played++; } catch { musicSrc = null; }
}
export function stopMusic() { wantMusic = musicOn && wantMusic; if (musicSrc) { try { musicSrc.stop(); } catch { /* already stopped */ } musicSrc = null; } }
export function suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
export function resume() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
export const ready = () => loading || Promise.resolve();
export const SOUND_FILES = FILES;
