// Fox cut-out puppet (spec 10.1): flat painted parts on a skeleton, posed from art/fox-rig.json.
// The run cycle has 8 key poses; the phase follows the distance walked, so feet do not slide.
let RIG = null;
export async function loadRig() {
  try { const r = await fetch(new URL('../art/fox-rig.json', import.meta.url)); RIG = await r.json(); } catch { RIG = null; }
  return RIG;
}
const D = Math.PI / 180;
const lerp = (a, b, k) => a + (b - a) * k;
export const rigKeys = () => (RIG ? RIG.keys : []);
export function poseOf(name) { return RIG && RIG.poses[name]; }
export function blend(p, q, k) { return p.map((v, i) => lerp(v, q[i], k)); }
export function runPose(phase) { // phase 0..1
  const R = RIG.run, n = R.length, x = (((phase % 1) + 1) % 1) * n, i = Math.floor(x), k = x - i;
  const s = k * k * (3 - 2 * k);
  return blend(R[i], R[(i + 1) % n], s);
}
const P = (o) => Object.fromEntries(RIG.keys.map((k, i) => [k, o[i]]));
function limb(g, x, y, a1, l1, a2, l2, w, col, sock, out) {
  const x1 = x + Math.sin(a1 * D) * l1, y1 = y + Math.cos(a1 * D) * l1;
  const x2 = x1 + Math.sin((a1 - a2) * D) * l2, y2 = y1 + Math.cos((a1 - a2) * D) * l2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = out; g.lineWidth = w + 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = sock; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  return [x2, y2, a1 - a2];
}
// Draw Fox with feet at (0,0), facing right, 100 units tall. opts: { face: 'happy'|'oops'|'think'|'joy', blink, alpha, tint }
export function drawFox(g, pose, opts = {}) {
  if (!RIG) return;
  const p = P(pose), C = RIG.colours, tech = !opts.tint && (opts.outfit === 'x6' || opts.outfit === 'x8' || opts.outfit === 'x9' || opts.outfit === 'x2' || opts.outfit === 'x7' || opts.outfit === 'x4' || opts.outfit === 'x5' || opts.outfit === 'x10' || opts.outfit === 'x3' || opts.outfit === 'rb'), S0 = RIG.skeleton; SNOWFIT = tech && opts.outfit === 'x8'; CITYFIT = tech && opts.outfit === 'x9'; FACFIT = tech && opts.outfit === 'x7'; MEADFIT = tech && opts.outfit === 'x2'; CANFIT = tech && opts.outfit === 'x4'; MOONFIT = tech && opts.outfit === 'x5'; ISLFIT = tech && opts.outfit === 'x10'; CLDFIT = tech && opts.outfit === 'x3'; RBFIT = tech && opts.outfit === 'rb'; Object.assign(TECH, SNOWFIT ? TECH_X8 : CITYFIT ? TECH_X9 : FACFIT ? TECH_X7 : MEADFIT ? TECH_X2 : CANFIT ? TECH_X4 : MOONFIT ? TECH_X5 : ISLFIT ? TECH_X10 : CLDFIT ? TECH_X3 : RBFIT ? TECH_RB : TECH_X6); /* v0.9 W4a: x4 Red Canyon = the Tech Suit as light canyon gear (a red bandana, dust goggles pushed up) */ // v0.9 W2a: x2 Spring Meadow = the Tech Suit as light meadow gear (a soft field visor flipped up, lime seams, a zip clip) // v0.9 W7a: x7 Robot Factory = the Tech Suit as factory gear (hard hat with an amber visor, hazard stripes, gear badge) // v0.9 W9a: x9 Night City = the Tech Suit as a light-up city jacket (neon seams, headphones, skyline badge) // v0.9 W8a: x8 Snow Land = the Tech Suit as a heated arctic suit (orange heat seams, goggles, fur collar) // v0.9 S1: style B 'Tech Suit' Fox in Saturn (only with WORLD_MOVES: the game passes outfit then)
  const S = tech ? { ...S0, thigh: S0.thigh * TECH.LEG, shin: S0.shin * TECH.LEG, upperArm: S0.upperArm * 1.08, foreArm: S0.foreArm * 1.08, neck: [S0.neck[0] - TECH.NECK_X, S0.neck[1] - TECH.TORSO], shoulder: [S0.shoulder[0] - 2, S0.shoulder[1] - TECH.TORSO + 2] } : S0, /* v0.9 S1: a longer torso, the head sits on it (athletic, not chibi) */ out = opts.tint || (tech ? TECH.out : C.outline);
  const fur = opts.tint ? opts.tint : C.fur, dark = opts.tint ? opts.tint : C.furDark, cream = opts.tint ? '#dfeaff' : C.cream, sock = opts.tint ? opts.tint : C.sock;
  g.save();
  g.translate(0, -p.bob - (tech ? (S0.thigh + S0.shin) * (TECH.LEG - 1) * 0.92 : 0)); // v0.9 S1: longer legs, so the body sits higher (feet stay on the floor)
  // tail (behind)
  const L = opts.tint || tech ? [] : (opts.looks || []); // v0.9 S1: world gear always shows in its world: no look (party hat ...) over the Saturn gear
  const tail = () => { g.save(); g.translate(S.tailRoot[0] - (tech ? 4 : 0), S.tailRoot[1] + (tech ? 2 : 0)); g.rotate((tech ? -150 - p.tail * 0.5 : -70 - p.tail) * D); if (tech) g.scale(TECH.TAIL, TECH.TAIL * 1.15); // v0.9 W7b: the Tech Suit tail is big and sweeps out behind (left and up), outside the body: Fox's best-known shape
    g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(10, -16, 30, -14, S.tailLen, 0); g.bezierCurveTo(30, 14, 10, 16, 0, 6); g.closePath();
    if (L.includes('tail')) { const gr = g.createLinearGradient(0, 0, S.tailLen, 0); RAINBOW.forEach((c, i) => gr.addColorStop(i / (RAINBOW.length - 1), c)); g.fillStyle = gr; } else g.fillStyle = fur;
    g.strokeStyle = out; g.lineWidth = 4 / (tech ? TECH.TAIL : 1); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(S.tailLen - 11, -8); g.quadraticCurveTo(S.tailLen + 2, -4, S.tailLen, 0); g.quadraticCurveTo(S.tailLen + 2, 4, S.tailLen - 11, 8); g.quadraticCurveTo(S.tailLen - 15, 0, S.tailLen - 11, -8);
    g.fillStyle = cream; g.fill(); g.stroke();
    g.restore(); };
  if (!tech) tail();
  // back arm and back leg
  if (tech) { techPack(g, out, S, p); if (MEADFIT) meadClip(g, out, S, p); tail(); const h = limb(g, S.shoulder[0] - 3, S.shoulder[1], p.armB, S.upperArm, p.elbB, S.foreArm, 7, TECH.shade, TECH.shade, out); techGlove(g, h, out); }
  else limb(g, S.shoulder[0] - 3, S.shoulder[1], p.armB, S.upperArm, p.elbB, S.foreArm, 7, dark, sock, out);
  const fitB = opts.tint || tech ? null : outfitOn(opts.outfit, L);
  const footB = tech ? techLeg(g, S.hipB, p.hipB, S.thigh, p.kneeB, S.shin, TECH.shade, out) : limb(g, S.hipB[0], S.hipB[1], p.hipB, S.thigh, p.kneeB, S.shin, 9, dark, fitB && fitB.boots ? fitB.pal.boot : sock, out);
  if (fitB && fitB.boots) moonBoot(g, footB, out, fitB.pal);
  if (fitB && fitB.flops) flipFlop(g, footB, out, opts.t || 0, 1);
  // body
  g.save(); g.translate(S.hip[0], S.hip[1]); g.rotate(p.lean * D);
  if (fitB && fitB.hoop) hulaHoop(g, out, opts.t || 0, false); // v0.8 W7: the back half of the hoop, behind the body
  if (tech) techBody(g, out, opts.t || 0); else { // v0.9 S1
  g.beginPath(); g.ellipse(4, -10, 19, 14, -0.5, 0, Math.PI * 2); g.fillStyle = fur; g.strokeStyle = out; g.lineWidth = 4; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(11, -12, 8, 10, -0.6, 0, Math.PI * 2); g.fillStyle = cream; g.fill(); }
  if (fitB && fitB.suit) jupiterSuit(g, out); // v0.8 W2: the big puffy Jupiter suit with storm stripes
  if (fitB && fitB.jacket) snowJacket(g, out); // v0.8 W3: the puffy Snow Land jacket
  if (fitB && fitB.shirt) flowerShirt(g, out); // v0.8 W6
  if (fitB && fitB.space) spaceSuit(g, out, opts.t || 0); // v0.8 W7
  g.restore();
  // front leg
  const footF = tech ? techLeg(g, S.hipF, p.hipF, S.thigh, p.kneeF, S.shin, TECH.suit, out) : limb(g, S.hipF[0], S.hipF[1], p.hipF, S.thigh, p.kneeF, S.shin, 9, fur, fitB && fitB.boots ? fitB.pal.boot : sock, out);
  if (fitB && fitB.boots) moonBoot(g, footF, out, fitB.pal);
  if (fitB && fitB.flops) flipFlop(g, footF, out, opts.t || 0, 0);
  if (fitB && fitB.hoop) { g.save(); g.translate(S.hip[0], S.hip[1]); g.rotate(p.lean * D); hulaHoop(g, out, opts.t || 0, true); g.restore(); } // v0.8 W7: the front half of the hoop
  if (fitB && fitB.knitScarf) { g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1] + 6); knitScarf(g, out, opts.t || 0, Math.min(1, Math.abs(opts.vx || 0) / 7)); g.restore(); } // v0.8 W5
  if (fitB && fitB.bandana) { g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1] + 6); bandana(g, out, opts.t || 0, Math.min(1, Math.abs(opts.vx || 0) / 7)); g.restore(); } // v0.8 W8
  if (fitB && fitB.cloudScarf) { g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1] + 6); cloudScarf(g, out, opts.t || 0, opts.gust || 0); g.restore(); } // v0.8 W4
  // v0.6 Drop B Squad fuel look: a cozy scarf round the neck
  if (L.includes('scarf')) { g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1] + 6); g.lineWidth = 3; g.strokeStyle = out;
    g.beginPath(); g.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2); g.fillStyle = '#e8434b'; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-8, 2); g.lineTo(-14, 20); g.lineTo(-6, 20); g.lineTo(-2, 4); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.stroke(); g.restore(); }
  // head
  g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1]); g.rotate(p.head * D); if (tech) { g.translate(0, 3); g.scale(TECH.HEAD, TECH.HEAD); g.lineWidth = 4 / TECH.HEAD; } // v0.9 S1: a smaller head (about a third of Fox, athletic)
  const ET = tech ? -38 : -32; // v0.9 W7b: Tech Suit ears are taller and are drawn again over the world gear (they always stick out)
  const earTop = (x) => { g.beginPath(); g.moveTo(x - 8, -15); g.lineTo(x - 2, ET - 3); g.lineTo(x + 9, -15); g.closePath(); g.fillStyle = fur; g.fill(); g.stroke(); g.beginPath(); g.moveTo(x - 2.5, -19); g.lineTo(x - 2, ET + 8); g.lineTo(x + 2.5, -19); g.closePath(); g.fillStyle = cream; g.fill(); }; // the top of each ear, over the gear (the base stays under it)
  const ear = (x, s) => { g.beginPath(); g.moveTo(x - 7 * s, -10); g.lineTo(x - 2, ET); g.lineTo(x + 8 * s, -11); g.closePath(); g.fillStyle = fur; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - 3, -13); g.lineTo(x - 2, ET + 6); g.lineTo(x + 4, -13); g.closePath(); g.fillStyle = C.sock; if (!opts.tint) g.fill(); };
  g.strokeStyle = out; g.lineWidth = 4;
  ear(-6, 1); ear(7, 1);
  g.beginPath(); g.ellipse(0, -6, 16, 14, 0, 0, Math.PI * 2); g.fillStyle = fur; g.fill(); g.stroke();
  // snout
  g.beginPath(); g.moveTo(8, -12); g.quadraticCurveTo(26, -6, 29, -1); g.quadraticCurveTo(20, 6, 4, 6); g.closePath(); g.fillStyle = cream; g.fill(); g.stroke();
  g.beginPath(); g.arc(28, -2, 3.5, 0, Math.PI * 2); g.fillStyle = C.eye; g.fill();
  // face
  const face = opts.face || 'happy';
  g.fillStyle = C.eye; g.strokeStyle = C.eye; g.lineWidth = 2.5;
  if (opts.blink || face === 'joy') { g.beginPath(); g.arc(8, -9, 4, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  else {
    const r = face === 'oops' ? 5 : 4;
    g.beginPath(); g.ellipse(8, face === 'think' ? -11 : -9, r * 0.8, r, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(9.2, (face === 'think' ? -12.5 : -10.5), 1.4, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = C.eye; g.lineWidth = 2.5;
  if (face === 'oops') { g.beginPath(); g.arc(18, 3, 2.6, 0, Math.PI * 2); g.stroke(); }
  else { g.beginPath(); g.arc(17, 0, face === 'joy' ? 5 : 3.5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  if (L.length) looksOnHead(g, L, out);
  if (fitB && fitB.helmet) moonHelmet(g, out, fitB.pal);
  if (fitB && fitB.muffs) earmuffs(g, out);
  if (fitB && fitB.woolHat) woolHat(g, out, opts.t || 0); // v0.8 W5
  if (fitB && fitB.shades) shadesUp(g, out); // v0.8 W6
  if (fitB && fitB.cowboy) cowboyHat(g, out); // v0.8 W8
  if (fitB && fitB.antenna) antenna(g, out, opts.t || 0); // v0.8 W7
  if (tech) { if (FACFIT) { g.strokeStyle = out; g.lineWidth = 4; earTop(-6); earTop(7); facHat(g, out, opts.t || 0); facVisor(g, out); } else { (SNOWFIT ? snowGoggles : CITYFIT ? cityPhones : MEADFIT ? meadVisor : CANFIT ? canGear : MOONFIT ? moonGear : ISLFIT ? islGear : CLDFIT ? cldGear : RBFIT ? rbGear : techVisor)(g, out, opts.t || 0); g.strokeStyle = out; g.lineWidth = 4; earTop(-6); earTop(7); } } // v0.9 W7b: the ear tips always stick out (factory: through the hard hat) // v0.9 S1 Saturn gear: the clear bubble visor with a teal rim; v0.9 W8a Snow: goggles + fur collar
  if (fitB && fitB.prop) propHat(g, out, opts.spin || 0); // v0.8 W4: the propeller hat // v0.8 W3: earmuffs and ski goggles
  g.restore();
  // front arm
  if (tech) { const h = limb(g, S.shoulder[0], S.shoulder[1], p.armF, S.upperArm, p.elbF, S.foreArm, 7, TECH.suit, TECH.suit, out); techPad(g, S.shoulder, p.armF, S.upperArm, out); techGlove(g, h, out); techCuff(g, h, out, opts.blast, opts.t || 0); }
  else limb(g, S.shoulder[0], S.shoulder[1], p.armF, S.upperArm, p.elbF, S.foreArm, 7, fur, sock, out);
  g.restore();
}
// v0.9 S1 (T F: art style B 'Tech Suit', design-v9/style-b.png): Fox in a rounded white-and-graphite suit with glowing teal seams, knee and elbow pads, white boots; the Saturn
// world gear = the clear bubble visor, a small graphite backpack and the violet portal emblem on the chest (its seams pulse softly; no flashing). Drawn in code like every outfit.
let SNOWFIT = false, CITYFIT = false, FACFIT = false, MEADFIT = false, CANFIT = false, MOONFIT = false, ISLFIT = false, CLDFIT = false, RBFIT = false;
const TECH_X10 = { suit: '#f6f8f4', shade: '#cce2dc', graphite: '#1d3540', seam: '#00e5c8', violet: '#ff7b54', glass: 'rgba(255,210,80,0.65)' };
const TECH_X3 = { suit: '#f7fbff', shade: '#cce2f8', graphite: '#204574', seam: '#ffd644', violet: '#ff5a3c', glass: 'rgba(95,210,255,0.65)' };
const TECH_RB = { suit: '#fffdf7', shade: '#e8dcf7', graphite: '#2b2454', seam: '#ffd644', violet: '#ff4d94', glass: 'rgba(0,229,200,0.65)' }; // v0.9 RB1: celebratory Rainbow Tech Suit // v0.9 W3a: sky-white Cloud Land Tech Suit, azure trim, sunny gold seams // v0.9 W10a: pearl-white island Tech Suit, lagoon-teal trim, turquoise seams
const TECH_X5 = { suit: '#eef2fb', shade: '#c5cfe6', graphite: '#252b44', seam: '#60e6ff', violet: '#b99cff', glass: 'rgba(170,235,255,0.45)' }; // v0.9 W5a: lunar-white Tech Suit, deep space-indigo trim, ice-cyan seams
const TECH_X4 = { suit: '#f3ede4', shade: '#d4c4ae', graphite: '#3a2a24', seam: '#2ee6d0', violet: '#ffd23f', glass: 'rgba(255,190,90,0.6)' }; // v0.9 W4a: a sand-white canyon suit, dark brown trim, turquoise seams (they pop on red rock)
const SUIT0 = { suit: '#eef1f6', shade: '#c9d1de', graphite: '#3b4252' };
const TECH_X6 = { ...SUIT0, seam: '#37e6ff', violet: '#9b6bff', glass: 'rgba(170,236,255,0.2)' }, TECH_X8 = { ...SUIT0, seam: '#ff8a3d', violet: '#7fd3ff', glass: 'rgba(170,236,255,0.2)' };
const TECH_X9 = { suit: '#39405a', shade: '#2b3146', graphite: '#171b27', seam: '#ff4fd8', violet: '#37e6ff', glass: 'rgba(170,236,255,0.2)' }; // v0.9 W9a: a dark city jacket with magenta light strips and cyan accents // v0.9 W8a: the heated arctic suit glows warm orange
const TECH_X7 = { suit: '#7a8499', shade: '#566074', /* v0.9 W7b: a lighter steel-grey suit, so Fox stands out from the dark hall */ graphite: '#1c2130', seam: '#ff8a1f', violet: '#ffd23f', glass: 'rgba(255,190,80,0.32)' }; // v0.9 W7a: a graphite work suit, safety-orange seams, yellow hazard accents
const TECH_X2 = { suit: '#f2f6ec', shade: '#c5d4b8', graphite: '#2f4a3a', seam: '#a6ff4d', violet: '#ffd23f', glass: 'rgba(190,255,150,0.45)' }; // v0.9 W2a: an off-white meadow suit, forest-green trim, lime seams
const TECH = { LEG: 1.22, HEAD: 0.95, TAIL: 1.15, /* v0.9 W7b: a bigger head (the fox face reads at game size) and a big tail */ TORSO: 10, NECK_X: 4, suit: '#eef1f6', shade: '#c9d1de', graphite: '#3b4252', seam: '#37e6ff', violet: '#9b6bff', out: '#1d2433', glass: 'rgba(170,236,255,0.2)' };
function techLeg(g, hip, a1, l1, a2, l2, col, out) {
  const foot = limb(g, hip[0], hip[1], a1, l1, a2, l2, 9.5, col, col, out);
  techPad(g, hip, a1, l1, out); techBoot(g, foot, out); return foot;
}
function techPad(g, at, a1, l1, out) { const x = at[0] + Math.sin(a1 * D) * l1, y = at[1] + Math.cos(a1 * D) * l1; g.save(); g.beginPath(); g.arc(x, y, 4.6, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.strokeStyle = out; g.lineWidth = 2; g.fill(); g.stroke(); g.restore(); }
function techGlove(g, [x, y], out) { g.save(); g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fillStyle = TECH.suit; g.strokeStyle = out; g.lineWidth = 2.5; g.fill(); g.stroke(); g.restore(); }
// v0.9 S2 the WRIST BLASTER: a graphite cuff on the front forearm with a round teal lens (no barrel, no grip, no gun shape). opts.blast: null = off (Plain moves),
// 0 = a dim lens, 1-3 = the lens glows (brighter with more charge)
function techCuff(g, [x, y, a], out, blast, t) {
  const dx = Math.sin(a * D), dy = Math.cos(a * D), cx = x - dx * 6, cy = y - dy * 6; g.save(); g.translate(cx, cy); g.rotate(-a * D);
  g.beginPath(); g.roundRect(-6.5, -4.5, 13, 9, 3.5); g.fillStyle = TECH.graphite; g.strokeStyle = out; g.lineWidth = 2; g.fill(); g.stroke();
  const on = blast > 0, k = on ? 0.75 + 0.25 * Math.sin(t * 6) : 0; g.beginPath(); g.arc(4.5, 0, 3.2, 0, Math.PI * 2);
  if (on) { g.shadowColor = '#9bffea'; g.shadowBlur = blast >= 3 ? 14 : 5 + 3 * blast * k; } // 3 = a quiet full glow (a 4th charge just keeps it) g.fillStyle = on ? TECH.seam : blast === 0 ? '#2f7f8c' : '#6b7383'; g.fill(); g.shadowBlur = 0; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = TECH.seam; g.fillRect(-4.5, -1, 4, 2); g.restore(); }
function techBoot(g, [x, y], out) {
  g.save(); g.translate(x, y); g.lineWidth = 2.5; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-6, -8); g.lineTo(-7, 3); g.quadraticCurveTo(-7, 7, -2, 7); g.lineTo(12, 7); g.quadraticCurveTo(15, 7, 14, 2); g.quadraticCurveTo(12, -2, 6, -3); g.lineTo(6, -8); g.closePath();
  g.fillStyle = TECH.suit; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-7, 4); g.lineTo(14, 4); g.strokeStyle = TECH.graphite; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(-5, -3); g.lineTo(5, -3); g.strokeStyle = TECH.seam; g.lineWidth = 1.6; g.stroke();
  g.restore();
}
function techBody(g, out, t) { // hip coordinates (rotated with the lean)
  g.save(); g.strokeStyle = out; g.lineWidth = 3.5;
  g.beginPath(); g.ellipse(4, -15, 14, 22, -0.22, 0, Math.PI * 2); g.fillStyle = TECH.suit; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(4, -15, 14, 22, -0.22, 0, Math.PI * 2); g.save(); g.clip();
  g.fillStyle = TECH.graphite; g.fillRect(-14, -3, 36, 6); // the belt
  g.strokeStyle = TECH.seam; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-5, -34); g.quadraticCurveTo(2, -16, -2, -3); g.stroke(); g.beginPath(); g.moveTo(15, -32); g.quadraticCurveTo(18, -14, 13, -3); g.stroke();
  g.fillStyle = TECH.seam; g.fillRect(6, -2, 6, 2);
  g.restore();
  if (CITYFIT) { // v0.9 W9a: the light-up jacket: glowing magenta strips on the front, a cyan zip line, a collar, and the skyline badge (soft pulse; still with reduced motion)
    const k = 0.6 + 0.4 * Math.sin(t * 2.2); g.save(); g.beginPath(); g.ellipse(4, -15, 14, 22, -0.22, 0, Math.PI * 2); g.clip();
    g.shadowColor = TECH.seam; g.shadowBlur = 6 + 4 * k; g.strokeStyle = TECH.seam; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-5, -34); g.quadraticCurveTo(2, -16, -2, -3); g.stroke(); g.beginPath(); g.moveTo(15, -32); g.quadraticCurveTo(18, -14, 13, -3); g.stroke();
    g.shadowColor = TECH.violet; g.strokeStyle = TECH.violet; g.lineWidth = 1.8; g.beginPath(); g.moveTo(5, -36); g.lineTo(4, -4); g.stroke(); g.shadowBlur = 0; g.restore();
    g.save(); g.translate(8, -22); g.beginPath(); g.roundRect(-6.5, -6, 13, 12, 3); g.fillStyle = TECH.graphite; g.fill(); g.lineWidth = 2; g.strokeStyle = out; g.stroke();
    g.fillStyle = TECH.violet; g.fillRect(-4.5, -1, 2.6, 5); g.fillRect(-1.2, -4, 2.6, 8); g.fillRect(2.1, -2, 2.6, 6); g.fillStyle = '#ffd23f'; g.fillRect(-0.6, -2.6, 1.4, 1.4); g.restore(); // the skyline badge
    g.restore(); return; }
  if (FACFIT) { // v0.9 W7a: hazard stripes across the waist, orange seams, and the gear badge on the chest (slow turn; still with reduced motion)
    g.save(); g.beginPath(); g.ellipse(4, -15, 14, 22, -0.22, 0, Math.PI * 2); g.clip(); g.fillStyle = '#ffd23f'; g.fillRect(-14, -9, 36, 6); g.fillStyle = '#1c2130'; for (let x = -14; x < 22; x += 6) { g.beginPath(); g.moveTo(x, -3); g.lineTo(x + 3, -3); g.lineTo(x + 6, -9); g.lineTo(x + 3, -9); g.closePath(); g.fill(); } g.restore();
    g.save(); g.translate(8, -23); g.rotate(t * 0.8); g.fillStyle = '#ff8a1f'; g.strokeStyle = out; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 4.6 : 6.6, a = (i / 16) * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 2, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.restore(); g.restore(); return; }
  if (SNOWFIT) { g.save(); g.translate(8, -21); g.beginPath(); g.arc(0, 0, 5.4, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.lineWidth = 2; g.strokeStyle = out; g.stroke(); g.strokeStyle = '#bfe9ff'; g.lineWidth = 1.6; for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-3.6, 0); g.lineTo(3.6, 0); g.stroke(); } g.restore(); g.restore(); return; } // v0.9 W8a: a snowflake emblem
  const k = 0.5 + 0.5 * Math.sin(t * 2.4); // the Saturn emblem: a violet ring with a teal core (slow, soft pulse)
  g.beginPath(); g.arc(8, -21, 5.2, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.lineWidth = 2; g.strokeStyle = out; g.stroke();
  g.beginPath(); g.ellipse(8, -21, 7.5, 2.4, -0.4, 0, Math.PI * 2); g.strokeStyle = TECH.violet; g.lineWidth = 1.8; g.stroke();
  g.beginPath(); g.arc(8, -21, 2.4, 0, Math.PI * 2); g.fillStyle = `rgba(55,230,255,${0.55 + 0.45 * k})`; g.fill();
  g.restore();
}
function techPack(g, out, S, p) { g.save(); g.translate(S.hip[0], S.hip[1]); g.rotate(p.lean * D); g.lineWidth = 3; g.strokeStyle = out; g.fillStyle = TECH.graphite;
  g.beginPath(); g.roundRect(-17, -36, 12, 24, 4); g.fill(); g.stroke(); g.fillStyle = TECH.seam; g.fillRect(-14, -30, 6, 2); g.fillRect(-14, -24, 6, 2); g.restore(); }
function snowGoggles(g, out, t) { // head coordinates (scaled): a white fur collar and big orange-mirror ski goggles pushed up on the forehead (the face stays clear)
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 22, 19, 6.5, 0, 0, Math.PI * 2); g.fillStyle = '#f4f7fb'; g.fill(); g.stroke();
  g.strokeStyle = '#c9d6e6'; g.lineWidth = 2; for (let x = -10; x <= 20; x += 6) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 2, 25); g.stroke(); }
  g.beginPath(); g.moveTo(-22, -20); g.quadraticCurveTo(7, -30, 34, -22); g.strokeStyle = TECH.graphite; g.lineWidth = 6; g.stroke(); g.strokeStyle = out; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.ellipse(9, -25, 15, 8.5, -0.08, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.strokeStyle = out; g.lineWidth = 3; g.stroke();
  const gr = g.createLinearGradient(0, -32, 16, -18); gr.addColorStop(0, '#ffd23f'); gr.addColorStop(0.55, '#ff7a2e'); gr.addColorStop(1, '#c2410c');
  g.beginPath(); g.ellipse(9, -25, 11.5, 5.8, -0.08, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(2, -27); g.lineTo(7, -29.5); g.stroke();
  g.restore();
}
function cityPhones(g, out, t) { // head coordinates (scaled): the jacket collar and big headphones resting round the neck, magenta rim lights (the face stays clear)
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 22, 18, 5.5, 0, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-9, 16); g.quadraticCurveTo(5, 34, 21, 16); g.strokeStyle = TECH.graphite; g.lineWidth = 5; g.stroke(); g.strokeStyle = out; g.lineWidth = 1.5; g.stroke();
  for (const [x, r] of [[-9, -0.3], [21, 0.3]]) { g.save(); g.translate(x, 17); g.rotate(r); g.beginPath(); g.ellipse(0, 0, 6, 7.5, 0, 0, Math.PI * 2); g.fillStyle = TECH.suit; g.fill(); g.lineWidth = 2.5; g.strokeStyle = out; g.stroke();
    g.beginPath(); g.ellipse(0, 0, 3.6, 5, 0, 0, Math.PI * 2); g.strokeStyle = TECH.seam; g.lineWidth = 2; g.shadowColor = TECH.seam; g.shadowBlur = 6; g.stroke(); g.restore(); }
  g.restore();
}
function facHat(g, out, t) { // v0.9 W7b, head coordinates (scaled): a SMALL safety-yellow hard hat on the crown, between the ears (the ears stick out over it, the face stays clear), a collar
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 22, 18, 5.5, 0, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-12, 21); g.lineTo(22, 21); g.strokeStyle = TECH.seam; g.lineWidth = 2; g.stroke(); g.strokeStyle = out; g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(-15, -16); g.bezierCurveTo(-14, -30, 20, -30, 21, -16); g.closePath(); g.fillStyle = '#ffc42e'; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(3, -28); g.lineTo(3, -17); g.strokeStyle = '#e09a12'; g.lineWidth = 3.5; g.stroke();
  g.beginPath(); g.roundRect(-18, -18, 43, 5, 2.5); g.fillStyle = '#ffb000'; g.fill(); g.strokeStyle = out; g.lineWidth = 2.5; g.stroke();
  g.restore();
}
function facVisor(g, out) { // v0.9 W7b: a small amber visor flipped UP on the hat brim (above the eye, never over the face)
  g.save(); g.beginPath(); g.roundRect(16, -23, 14, 6, 3); g.fillStyle = TECH.glass; g.fill(); g.strokeStyle = out; g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(19, -21); g.lineTo(24, -21); g.stroke(); g.restore();
}
function techVisor(g, out, t) { // v0.9 W7b, head coordinates: Saturn gear = a graphite collar with a teal rim and a small CLEAR face shield in front of the snout (open at the top: the ears and the face show)
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 22, 18, 5.5, 0, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-12, 21); g.lineTo(22, 21); g.strokeStyle = TECH.seam; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(4, -19); g.quadraticCurveTo(40, -16, 34, 10); g.lineTo(14, 14); g.quadraticCurveTo(24, -2, 4, -19); g.closePath(); g.fillStyle = TECH.glass; g.fill(); g.strokeStyle = 'rgba(55,230,255,0.9)'; g.lineWidth = 2.5; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(22, -14); g.quadraticCurveTo(31, -10, 31, -2); g.stroke();
  g.restore();
}
function meadVisor(g, out) { // v0.9 W2a, head coordinates: Spring Meadow gear = a forest-green collar with a lime seam and a leaf badge, a SOFT FIELD VISOR flipped up on the forehead (a thin strap, a small lime brim above the eye: the face and the ears stay clear)
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 22, 18, 5.5, 0, 0, Math.PI * 2); g.fillStyle = TECH.graphite; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-12, 21); g.lineTo(22, 21); g.strokeStyle = TECH.seam; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.ellipse(15, 21, 4.5, 2.4, -0.5, 0, Math.PI * 2); g.fillStyle = TECH.seam; g.fill(); g.strokeStyle = out; g.lineWidth = 1.2; g.stroke();
  const band = () => { g.beginPath(); g.moveTo(-12, -13); g.quadraticCurveTo(3, -20, 17, -17); };
  band(); g.strokeStyle = out; g.lineWidth = 8; g.lineCap = 'round'; g.stroke(); band(); g.strokeStyle = TECH.graphite; g.lineWidth = 5; g.stroke(); // the headband sits on the forehead, between and under the ears
  g.beginPath(); g.moveTo(-8, -15.5); g.quadraticCurveTo(3, -20.5, 14, -18.5); g.strokeStyle = TECH.seam; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.roundRect(12, -22, 15, 6, 3); g.fillStyle = TECH.glass; g.fill(); g.strokeStyle = out; g.lineWidth = 2.2; g.stroke(); // the flipped-up visor, joined to the band
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(15, -20); g.lineTo(20, -20); g.stroke();
  g.restore();
}
function meadClip(g, out, S, p) { // v0.9 W2a, hip coordinates: the zip clip on the harness: a small orange carabiner and a lime rope loop by the pack
  g.save(); g.translate(S.hip[0], S.hip[1]); g.rotate(p.lean * D); g.lineWidth = 2.2; g.strokeStyle = out;
  g.beginPath(); g.ellipse(-4, -6, 3.6, 5.5, 0.3, 0, Math.PI * 2); g.strokeStyle = out; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#ff8a1f'; g.lineWidth = 2.2; g.stroke();
  g.beginPath(); g.arc(-12, -8, 4.5, 0.4, Math.PI * 1.9); g.strokeStyle = TECH.seam; g.lineWidth = 2; g.stroke();
  g.restore();
}
function canGear(g, out) { // v0.9 W4a, head coordinates: Red Canyon gear = a classic red bandana round the neck (white dots, a knot tip in front) and DUST GOGGLES pushed up on the brow (2 round amber lenses with brass rims on a brown strap, in front of the ears and above the eye: the face and the ears stay clear)
  g.save(); g.lineWidth = 3.5; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 21, 18, 6, 0, 0, Math.PI * 2); g.fillStyle = '#d7263d'; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-1, 23); g.lineTo(15, 23); g.lineTo(7, 36); g.closePath(); g.fillStyle = '#d7263d'; g.fill(); g.lineWidth = 2.5; g.stroke(); // the knot tip
  g.fillStyle = '#ffffff'; for (const [x, y] of [[-8, 21], [0, 19], [10, 19], [18, 21], [7, 28]]) { g.beginPath(); g.arc(x, y, 1.7, 0, Math.PI * 2); g.fill(); }
  g.beginPath(); g.moveTo(-14, -9); g.quadraticCurveTo(2, -20, 14, -17); g.strokeStyle = out; g.lineWidth = 6.5; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#7a4a2a'; g.lineWidth = 4; g.stroke(); // the strap (behind the ears)
  for (const [x, y] of [[14, -16], [25, -12.5]]) { g.beginPath(); g.arc(x, y, 5.6, 0, Math.PI * 2); g.fillStyle = '#c9a24a'; g.fill(); g.strokeStyle = out; g.lineWidth = 2.2; g.stroke();
    g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fillStyle = '#ffb347'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 2, y - 1.5); g.lineTo(x, y - 2.8); g.stroke(); }
  g.beginPath(); g.moveTo(19.4, -14.6); g.lineTo(19.8, -14); g.strokeStyle = out; g.lineWidth = 2.5; g.stroke(); // the bridge between the lenses
  g.restore();
}
function moonGear(g, out) { // v0.9 W5a, head coordinates: light Moon gear = silver-indigo collar ring with a mini crescent badge + open/flipped-up clear lunar visor on the brow (in front of the ears, above the eye: face, ears, tail stay 100% clear)
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(4, 21, 17, 5.5, 0, 0, Math.PI * 2); g.fillStyle = '#384366'; g.fill(); g.stroke();
  g.beginPath(); g.arc(10, 21, 3.2, 0.4, Math.PI * 1.7); g.fillStyle = '#ffd966'; g.fill();
  g.beginPath(); g.moveTo(-12, -11); g.quadraticCurveTo(6, -24, 24, -15); g.strokeStyle = out; g.lineWidth = 5.5; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#60e6ff'; g.lineWidth = 2.8; g.stroke();
  g.beginPath(); g.moveTo(6, -21); g.quadraticCurveTo(18, -24, 27, -14); g.quadraticCurveTo(16, -15, 6, -17); g.closePath(); g.fillStyle = TECH.glass; g.fill(); g.strokeStyle = out; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(11, -19.5); g.lineTo(20, -17.5); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.6; g.stroke();
  g.restore();
}
function rbGear(g, out, t = 0) { // v0.9 RB1, head coordinates: celebratory rainbow prism headband + star crest on brow (face, orange ears & white-tipped tail stay 100% clear)
  const cols = ['#ff4d6d', '#ff9f1c', '#ffd644', '#2ec4b6', '#3b9eff', '#9b5de5'];
  for (let i = 0; i < cols.length; i++) { g.strokeStyle = cols[i]; g.lineWidth = 3.2; g.beginPath(); g.arc(1, -13, 14, Math.PI + i * 0.42 + 0.3, Math.PI + (i + 1) * 0.42 + 0.35); g.stroke(); }
  const s = 1 + Math.sin(t * 7) * 0.08; g.save(); g.translate(1, -24); g.scale(s, s); g.fillStyle = '#ffd644'; g.strokeStyle = out; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 3 : 6.8, a = i * Math.PI / 5 - Math.PI / 2; if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke(); g.restore();
}
function cldGear(g, out, t = 0) { // v0.9 W3a, head coordinates: light Cloud Land gear = fluttering aviator scarf at collar + sky goggles pushed up on brow (face, orange ears & white-tipped tail stay 100% clear)
  const w = Math.sin(t * 9) * 3;
  g.strokeStyle = out; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4, 15); g.quadraticCurveTo(-18, 15 + w, -29, 18 - w * 0.6); g.stroke();
  g.strokeStyle = '#ff5a3c'; g.lineWidth = 4.2; g.stroke();
  g.strokeStyle = '#ffd644'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-5, 15); g.quadraticCurveTo(-17, 15 + w, -27, 17.5 - w * 0.6); g.stroke();
  g.fillStyle = '#ff5a3c'; g.strokeStyle = out; g.lineWidth = 2.4; g.beginPath(); g.ellipse(1, 15, 11, 3.6, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = '#204574'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(-14, -14); g.quadraticCurveTo(1, -18, 15, -14); g.stroke();
  for (const dx of [-4, 6]) { g.fillStyle = '#3b9eff'; g.strokeStyle = out; g.lineWidth = 2.2; g.beginPath(); g.ellipse(dx, -15, 5.2, 3.8, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.78)'; g.beginPath(); g.ellipse(dx - 1.3, -16, 1.8, 1, -0.3, 0, Math.PI * 2); g.fill(); }
}
function islGear(g, out) { // v0.9 W10a, head coordinates: light tropical island gear = colorful flower lei at the collar + island shades pushed up on the brow (in front of ears, above eyes: face, ears, tail stay 100% clear)
  g.save(); g.lineWidth = 2.8; g.strokeStyle = out;
  for (const [x, y, c] of [[-11, 21, '#ff6b6b'], [-3, 23, '#ffd93d'], [6, 23, '#ff7b54'], [14, 21, '#00e5c8'], [20, 19, '#ffd93d']]) { g.beginPath(); g.arc(x, y, 4.6, 0, Math.PI * 2); g.fillStyle = c; g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(-12, -10); g.quadraticCurveTo(4, -22, 16, -17); g.strokeStyle = out; g.lineWidth = 5.5; g.lineCap = 'round'; g.stroke(); g.strokeStyle = '#00e5c8'; g.lineWidth = 2.8; g.stroke();
  for (const [x, y] of [[13, -16], [24, -12.5]]) { g.beginPath(); g.ellipse(x, y, 5.8, 4.2, 0.25, 0, Math.PI * 2); g.fillStyle = '#1d3540'; g.fill(); g.strokeStyle = out; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.ellipse(x, y, 3.8, 2.5, 0.25, 0, Math.PI * 2); g.fillStyle = '#ff9f43'; g.fill(); }
  g.restore();
}
export const rigReady = () => !!RIG;
// v0.8 W1 world outfit (world-identity-proposal P4), drawn in code. outfit = the world id ('x5' Moon) or null.
// The child's own head looks (hat, crown, glasses) keep the head: then the helmet stays off and only the boots show.
export function outfitOn(outfit, looks = []) {
  const pal = outfit === 'x5' ? MOON : outfit === 'x7' ? JUP : outfit === 'x8' ? SNOW : outfit === 'x3' ? CLOUD : outfit === 'x9' ? ALPS : outfit === 'x10' ? ISLE : outfit === 'x6' ? SAT : outfit === 'x4' ? CANYON : null; // v0.8 W2: x7 Jupiter = a big bubble suit with a storm swirl
  if (!pal) return null;
  const head = !['hat', 'crown', 'glasses'].some((l) => looks.includes(l));
  if (outfit === 'x3') return { boots: false, helmet: false, suit: false, prop: head, cloudScarf: !looks.includes('scarf'), pal }; // v0.8 W4: x3 Cloud Land = a propeller hat (spins in a gust and in Tail Spin) and a fluffy cloud scarf
  if (outfit === 'x9') return { boots: true, helmet: false, suit: false, woolHat: head, knitScarf: !looks.includes('scarf'), pal }; // v0.8 W5: x9 Autumn Alps = a wool hat with a pom-pom, a red knit scarf that flaps, little hiking boots
  if (outfit === 'x10') return { boots: false, helmet: false, suit: false, shirt: true, shades: head, flops: true, pal }; // v0.8 W6: x10 Tropical Island = a flower shirt, sunglasses up on the forehead, flip-flops
  if (outfit === 'x6') return { boots: true, helmet: false, suit: false, space: true, hoop: true, antenna: head, pal }; // v0.8 W7: x6 Saturn = a space suit with glow stripes, a hula hoop that spins at the waist like Saturn's ring, an antenna, space boots
  if (outfit === 'x4') return { boots: true, helmet: false, suit: false, cowboy: head, bandana: !looks.includes('scarf'), pal }; // v0.8 W8: x4 Red Canyon = a cowboy-style hat, a bandana, boots with a little bell
  if (outfit === 'x8') return { boots: true, helmet: false, suit: false, jacket: true, muffs: head, pal }; // v0.8 W3: x8 Snow Land = a puffy jacket, earmuffs and ski goggles, snow boots
  return { boots: true, helmet: head, suit: outfit === 'x7', pal };
}
const CANYON = { boot: '#8a4b2a', band: '#ffd23f', hat: '#c98b4a', hat2: '#7a4a2a', hatband: '#e8434b', bandana: '#e8434b', dot: '#ffffff' };
const MOON = { boot: '#e9edf3', band: '#4f9dff', glass: 'rgba(190,228,255,0.22)', rim: '#cfd6e0' };
const JUP = { boot: '#a8582e', band: '#f2d2a2', glass: 'rgba(255,214,170,0.24)', rim: '#e0915a', swirl: '#d9542c' };
const CLOUD = { cap: '#5aa9ff', cap2: '#ffd23f', cap3: '#e8434b', blade: '#ff8fc8', puff: '#ffffff', puffLine: '#9fb7d9' };
const SAT = { boot: '#e9e4ff', band: '#45e0ff', suit: '#ece8ff', glow: '#45e0ff', glow2: '#ff8fc8', hoop: '#ffd23f', hoop2: '#b07cff', ball: '#ff8fc8' };
const ISLE = { shirt: '#2fb3c9', flower: '#ffd23f', flower2: '#ff6fa8', leaf: '#2f9d5b', lens: '#2a2f45', frame: '#e8434b', flop: '#ff8a3d', strap: '#2fb3c9' };
const ALPS = { boot: '#7a4a2a', band: '#e8434b', hat: '#2f7d5b', hat2: '#f2e2c4', pom: '#e8434b', scarf: '#d9342b', scarf2: '#f2b33d' };
function cowboyHat(g, out) { // head coordinates: a wide-brim cowboy-style hat with a red band (sits over the ears)
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(1, -17, 27, 6, -0.08, 0, Math.PI * 2); g.fillStyle = CANYON.hat2; g.fill(); g.stroke(); // brim
  g.beginPath(); g.moveTo(-13, -18); g.quadraticCurveTo(-14, -38, -4, -37); g.quadraticCurveTo(1, -33, 6, -37); g.quadraticCurveTo(16, -38, 15, -18); g.closePath(); g.fillStyle = CANYON.hat; g.fill(); g.stroke(); // crown with a dent
  g.beginPath(); g.moveTo(-13.5, -21); g.lineTo(15, -21); g.lineTo(15, -25); g.lineTo(-13.5, -25); g.closePath(); g.fillStyle = CANYON.hatband; g.fill(); g.stroke();
  g.restore();
}
function bandana(g, out, t = 0, run = 0) { // neck coordinates: a red bandana with white dots, the knot's tip flaps a little when running
  g.save(); g.lineWidth = 3; g.strokeStyle = out; const fl = Math.sin(t * (4 + run * 8)) * (1 + run * 2);
  g.beginPath(); g.moveTo(-14, -2); g.quadraticCurveTo(0, 4, 15, -2); g.lineTo(6, 14 + fl * 0.3); g.closePath(); g.fillStyle = CANYON.bandana; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-12, -1); g.lineTo(-24 - run * 4, 4 + fl); g.lineTo(-20 - run * 4, 9 + fl); g.closePath(); g.fill(); g.stroke(); // the knot's ends behind
  g.fillStyle = CANYON.dot; for (const [x, y] of [[-5, 2], [3, 3], [8, 7], [0, 8], [-9, 0]]) { g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
function knitScarf(g, out, t = 0, run = 0) { // neck coordinates: a red knit scarf round the neck with two ends that flap behind (a sine wave, more when running)
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  for (const k of [0, 1]) { g.beginPath(); const len = 26 + k * 6; g.moveTo(-6, 4 + k * 3);
    for (let i = 1; i <= 6; i++) { const q = i / 6; g.lineTo(-6 - q * len, 4 + k * 3 + q * (10 - run * 8) + Math.sin(t * (5 + run * 7) + q * 4 + k) * (1 + q * (3 + run * 3))); } g.lineWidth = 9; g.strokeStyle = out; g.stroke(); g.lineWidth = 5.5; g.strokeStyle = k ? ALPS.scarf2 : ALPS.scarf; g.stroke(); }
  g.lineWidth = 3; g.strokeStyle = out; g.beginPath(); g.ellipse(0, 0, 15, 6.5, 0, 0, Math.PI * 2); g.fillStyle = ALPS.scarf; g.fill(); g.stroke();
  g.strokeStyle = ALPS.scarf2; g.lineWidth = 2; for (const x of [-8, -2, 4, 10]) { g.beginPath(); g.moveTo(x, -5); g.lineTo(x - 2, 5); g.stroke(); } // knit stripes
  g.restore();
}
function woolHat(g, out, t = 0) { // head coordinates: a green wool hat with a cream band and a red pom-pom that wobbles a little
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-16, -14); g.quadraticCurveTo(-14, -34, 2, -34); g.quadraticCurveTo(17, -34, 17, -15); g.closePath(); g.fillStyle = ALPS.hat; g.fill(); g.stroke();
  g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; for (const x of [-9, -3, 3, 9]) { g.beginPath(); g.moveTo(x, -16); g.lineTo(x + 1, -34); g.stroke(); } g.restore();
  g.beginPath(); g.moveTo(-17, -13); g.quadraticCurveTo(1, -9, 18, -14); g.lineTo(18, -19); g.quadraticCurveTo(1, -14, -17, -18); g.closePath(); g.fillStyle = ALPS.hat2; g.fill(); g.stroke();
  const wob = Math.sin(t * 6) * 1.5; g.beginPath(); g.arc(2 + wob, -38, 6.5, 0, Math.PI * 2); g.fillStyle = ALPS.pom; g.fill(); g.stroke();
  g.restore();
}
function cloudScarf(g, out, t = 0, gust = 0) { // neck coordinates: fluffy cloud puffs round the neck and a puffy tail that streams and waves (more in a gust)
  g.save(); g.scale(1.35, 1.35); g.lineWidth = 2.5; g.strokeStyle = out;
  const tail = [[-14, 6], [-24, 9], [-33, 11]].map(([x, y], i) => [x - gust * (3 + i * 3), y + Math.sin(t * (6 + gust * 8) + i * 1.3) * (1.5 + gust * 2.5) - gust * i * 1.5]);
  for (const [x, y] of tail.reverse()) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fillStyle = CLOUD.puff; g.fill(); g.stroke(); }
  for (const [x, y, r] of [[-9, 2, 7], [0, 4, 8], [9, 2, 7]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = CLOUD.puff; g.fill(); g.stroke(); }
  g.beginPath(); g.ellipse(0, 3, 13, 4, 0, 0, Math.PI * 2); g.fillStyle = CLOUD.puff; g.fill();
  g.restore();
}
function propHat(g, out, spin = 0) { // head coordinates: a striped cap with a little propeller on a stick
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-15, -14); g.quadraticCurveTo(-14, -30, 1, -30); g.quadraticCurveTo(15, -30, 16, -15); g.closePath(); g.fillStyle = CLOUD.cap; g.fill(); g.stroke();
  g.save(); g.clip(); g.fillStyle = CLOUD.cap2; g.fillRect(-6, -32, 6, 20); g.fillStyle = CLOUD.cap3; g.fillRect(6, -32, 6, 20); g.restore();
  g.beginPath(); g.moveTo(-15, -14); g.quadraticCurveTo(1, -10, 16, -15); g.stroke();
  g.beginPath(); g.moveTo(1, -30); g.lineTo(1, -38); g.stroke();
  const c = Math.cos(spin), wB = 13 * Math.abs(c) + 2;
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(1 + s * wB * 0.55 * Math.sign(c || 1), -39, wB * 0.55, 3, 0, 0, Math.PI * 2); g.fillStyle = s > 0 ? CLOUD.blade : CLOUD.cap2; g.fill(); g.stroke(); }
  g.beginPath(); g.arc(1, -39, 2.5, 0, Math.PI * 2); g.fillStyle = out; g.fill();
  g.restore();
}
const SNOW = { boot: '#5b6b8c', band: '#ffffff', jacket: '#e8434b', quilt: '#b02a33', fur: '#ffffff', muff: '#ffffff', muffIn: '#7cc4ff', strap: '#2f4a7a', lens: '#ffb02e' };
// v0.8 W6 Tropical Island outfit (proposal row x10): a flower shirt, sunglasses pushed up on the forehead, flip-flops (a sole that lags the foot a little)
function spaceSuit(g, out, t = 0) { // hip coordinates: a space suit over the body with 2 glowing stripes that pulse
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(4, -10, 21, 15.5, -0.5, 0, Math.PI * 2); g.fillStyle = SAT.suit; g.fill(); g.stroke();
  g.save(); g.clip(); const a = 0.65 + 0.35 * Math.sin(t * 5);
  g.globalAlpha = a; g.lineWidth = 4.5; for (const [d, c] of [[-6, SAT.glow], [6, SAT.glow2]]) { g.strokeStyle = c; g.beginPath(); g.moveTo(-20, -18 + d); g.lineTo(28, -2 + d); g.stroke(); }
  g.globalAlpha = 1; g.restore();
  g.beginPath(); g.arc(12, -14, 4, 0, Math.PI * 2); g.fillStyle = SAT.glow; g.fill(); g.lineWidth = 2; g.stroke(); // a chest light
  g.restore();
}
function hulaHoop(g, out, t = 0, front = true) { // hip coordinates: a hoop round the waist, tilted, spinning (the stripes travel); back half behind Fox, front half in front
  g.save(); g.translate(4, -4); g.rotate(-0.12 + 0.1 * Math.sin(t * 7)); const a0 = front ? 0 : Math.PI, a1 = front ? Math.PI : Math.PI * 2;
  g.lineWidth = 8; g.strokeStyle = out; g.beginPath(); g.ellipse(0, 0, 31, 8, 0, a0, a1); g.stroke();
  g.lineWidth = 5; g.strokeStyle = SAT.hoop; g.beginPath(); g.ellipse(0, 0, 31, 8, 0, a0, a1); g.stroke();
  g.setLineDash([7, 9]); g.lineDashOffset = -t * 60; g.strokeStyle = SAT.hoop2; g.beginPath(); g.ellipse(0, 0, 31, 8, 0, a0, a1); g.stroke(); g.setLineDash([]);
  g.restore();
}
function antenna(g, out, t = 0) { // head coordinates: a little antenna with a glowing ball that bobs
  g.save(); g.strokeStyle = out; g.lineWidth = 3; const bob = Math.sin(t * 4) * 2;
  g.beginPath(); g.moveTo(-2, -19); g.quadraticCurveTo(-6, -30, -3, -38 + bob); g.stroke();
  g.beginPath(); g.arc(-3, -40 + bob, 5, 0, Math.PI * 2); g.fillStyle = SAT.ball; g.fill(); g.stroke();
  g.restore();
}
function flowerShirt(g, out) { // hip coordinates: a short-sleeve shirt over the body with big flowers and an open collar
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(4, -10, 21, 15.5, -0.5, 0, Math.PI * 2); g.fillStyle = ISLE.shirt; g.fill(); g.stroke();
  g.save(); g.clip();
  for (const [x, y, c] of [[-8, -4, ISLE.flower], [8, -20, ISLE.flower2], [12, 0, ISLE.flower], [-2, -18, ISLE.flower2], [20, -12, ISLE.flower]]) {
    g.fillStyle = ISLE.leaf; g.beginPath(); g.ellipse(x + 5, y + 3, 4, 2, 0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; g.beginPath(); g.arc(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2, 2.6, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
  g.restore();
  g.beginPath(); g.moveTo(10, -26); g.lineTo(16, -14); g.lineTo(20, -24); g.fillStyle = '#fff6d6'; g.fill(); g.stroke(); // the open collar
  g.restore();
}
function shadesUp(g, out) { // head coordinates: two round dark lenses up on the forehead, a red frame
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  for (const x of [-3, 11]) { g.beginPath(); g.ellipse(x, -19, 6.5, 5, 0, 0, Math.PI * 2); g.fillStyle = ISLE.lens; g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x - 2, -21, 2, 1.2, -0.4, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill(); }
  g.beginPath(); g.moveTo(3.5, -19); g.lineTo(4.5, -19); g.strokeStyle = ISLE.frame; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(-9.5, -19); g.lineTo(-15, -16); g.stroke();
  g.restore();
}
function flipFlop(g, [x, y], out, t, back) { // a flat sole under the foot (it flaps down a little as the foot lifts) and a Y strap
  const flap = Math.max(0, Math.sin(t * 14 + back * Math.PI)) * 3;
  g.save(); g.translate(x, y); g.lineWidth = 2.5; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-8, 5 + flap); g.quadraticCurveTo(-9, 9 + flap, -4, 9 + flap); g.lineTo(13, 8); g.quadraticCurveTo(16, 7, 14, 4); g.closePath(); g.fillStyle = ISLE.flop; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-5, 4); g.lineTo(5, -2); g.lineTo(11, 4); g.strokeStyle = ISLE.strap; g.lineWidth = 3; g.stroke();
  g.restore();
}
function snowJacket(g, out) { // a puffy red jacket over the body (hip coordinates): quilted rings, a zip and a white fur collar
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(4, -10, 22, 16.5, -0.5, 0, Math.PI * 2); g.fillStyle = SNOW.jacket; g.fill(); g.stroke();
  g.save(); g.clip(); g.strokeStyle = SNOW.quilt; g.lineWidth = 2.5;
  for (const d of [-9, 0, 9]) { g.beginPath(); g.moveTo(-20 + d, 14 + d * 0.2); g.quadraticCurveTo(-2 + d, -6, 18 + d, -30); g.stroke(); }
  g.strokeStyle = '#ffd23f'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 2); g.lineTo(20, -22); g.stroke(); g.restore();
  g.beginPath(); g.ellipse(17, -24, 9, 5, -0.5, 0, Math.PI * 2); g.fillStyle = SNOW.fur; g.fill(); g.stroke();
  g.restore();
}
function earmuffs(g, out) { // head coordinates: a band over the head, a fluffy white muff, ski goggles pushed up on the forehead
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-15, -4); g.quadraticCurveTo(-8, -26, 6, -22); g.lineWidth = 4; g.strokeStyle = SNOW.strap; g.stroke();
  g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 8.5 : 11; g.lineTo(-11 + Math.cos(a) * r, -3 + Math.sin(a) * r); } g.closePath(); g.fillStyle = SNOW.muff; g.fill(); g.stroke();
  g.beginPath(); g.arc(-11, -3, 5, 0, Math.PI * 2); g.fillStyle = SNOW.muffIn; g.fill();
  g.beginPath(); g.moveTo(-16, -16); g.lineTo(4, -21); g.lineWidth = 4; g.strokeStyle = SNOW.strap; g.stroke();
  g.lineWidth = 3; g.strokeStyle = out; g.beginPath(); g.ellipse(9, -21, 8, 5, -0.2, 0, Math.PI * 2); g.fillStyle = SNOW.lens; g.fill(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(5, -22); g.lineTo(8, -24); g.stroke();
  g.restore();
}
function jupiterSuit(g, out) { // a puffy round suit over the body (hip coordinates) with two storm stripes and the red spot
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(4, -10, 23, 18, -0.5, 0, Math.PI * 2); g.fillStyle = '#f0c49a'; g.fill(); g.stroke();
  g.clip(); g.strokeStyle = '#c97a44'; g.lineWidth = 4;
  for (const y of [-18, -6]) { g.beginPath(); g.moveTo(-22, y + 8); g.quadraticCurveTo(4, y - 4, 30, y - 12); g.stroke(); }
  g.beginPath(); g.ellipse(12, -8, 5, 3.5, -0.5, 0, Math.PI * 2); g.fillStyle = JUP.swirl; g.fill();
  g.restore();
}
function moonBoot(g, [x, y], out, pal = MOON) { // a big round moon boot at the foot
  g.save(); g.translate(x, y); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.moveTo(-7, -9); g.lineTo(-8, 3); g.quadraticCurveTo(-8, 8, -3, 8); g.lineTo(11, 8); g.quadraticCurveTo(15, 8, 14, 3); g.quadraticCurveTo(12, -2, 6, -3); g.lineTo(6, -9); g.closePath();
  g.fillStyle = pal.boot; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-8, 3); g.lineTo(14, 3); g.strokeStyle = pal.band; g.lineWidth = 3; g.stroke();
  g.restore();
}
function moonHelmet(g, out, pal = MOON) { // a see-through round helmet over the head (head coordinates)
  g.save(); g.lineWidth = 3; g.strokeStyle = out;
  g.beginPath(); g.ellipse(5, 21, 17, 5, 0, 0, Math.PI * 2); g.fillStyle = pal.rim; g.fill(); g.stroke();
  g.beginPath(); g.arc(7, -7, 31, 0, Math.PI * 2); g.fillStyle = pal.glass; g.fill(); g.stroke();
  if (pal.swirl) { g.strokeStyle = pal.swirl; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i * 0.45, r = 3 + i * 0.6; g.lineTo(-12 + Math.cos(a) * r, -22 + Math.sin(a) * r * 0.7); } g.stroke(); g.strokeStyle = out; } // v0.8 W2: a little storm swirl on the Jupiter helmet
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4; g.beginPath(); g.arc(7, -7, 25, -2.6, -1.9); g.stroke();
  g.beginPath(); g.arc(7, -7, 25, -1.7, -1.5); g.stroke();
  g.restore();
}
// v0.6 Drop B (B8) Squad fuel looks, drawn in the head's own coordinates (fixed shapes, no art files needed)
const RAINBOW = ['#e8434b', '#ff9b2e', '#ffd23f', '#5ccf5c', '#4f9dff', '#9b6bff'];
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function looksOnHead(g, L, out) {
  g.lineWidth = 3; g.strokeStyle = out;
  if (L.includes('glasses')) { star(g, 9, -9, 9); g.fillStyle = 'rgba(255,210,63,0.55)'; g.fill(); g.stroke(); g.beginPath(); g.moveTo(0, -10); g.lineTo(-14, -12); g.stroke(); }
  if (L.includes('crown')) { // the little crown sits where a hat would (it wins over the hat)
    g.beginPath(); g.moveTo(-11, -16); g.lineTo(-13, -32); g.lineTo(-6, -24); g.lineTo(0, -36); g.lineTo(6, -24); g.lineTo(13, -32); g.lineTo(11, -16); g.closePath();
    g.fillStyle = '#ffd23f'; g.fill(); g.stroke(); g.beginPath(); g.arc(0, -21, 2.5, 0, Math.PI * 2); g.fillStyle = '#e8434b'; g.fill();
  } else if (L.includes('hat')) {
    g.beginPath(); g.moveTo(-10, -17); g.lineTo(1, -48); g.lineTo(12, -17); g.closePath(); g.fillStyle = '#4f9dff'; g.fill(); g.stroke();
    g.save(); g.clip(); g.strokeStyle = '#ffd23f'; g.lineWidth = 4; for (const y of [-24, -33, -42]) { g.beginPath(); g.moveTo(-14, y + 4); g.lineTo(16, y - 3); g.stroke(); } g.restore();
    g.beginPath(); g.moveTo(-10, -17); g.lineTo(1, -48); g.lineTo(12, -17); g.closePath(); g.strokeStyle = out; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(1, -49, 4.5, 0, Math.PI * 2); g.fillStyle = '#e8434b'; g.fill(); g.stroke();
  }
}
