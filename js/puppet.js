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
  const p = P(pose), C = RIG.colours, S = RIG.skeleton, out = opts.tint || C.outline;
  const fur = opts.tint ? opts.tint : C.fur, dark = opts.tint ? opts.tint : C.furDark, cream = opts.tint ? '#dfeaff' : C.cream, sock = opts.tint ? opts.tint : C.sock;
  g.save();
  g.translate(0, -p.bob);
  // tail (behind)
  g.save(); g.translate(S.tailRoot[0], S.tailRoot[1]); g.rotate((-70 - p.tail) * D);
  g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(10, -16, 30, -14, S.tailLen, 0); g.bezierCurveTo(30, 14, 10, 16, 0, 6); g.closePath();
  const L = opts.tint ? [] : (opts.looks || []);
  if (L.includes('tail')) { const gr = g.createLinearGradient(0, 0, S.tailLen, 0); RAINBOW.forEach((c, i) => gr.addColorStop(i / (RAINBOW.length - 1), c)); g.fillStyle = gr; } else g.fillStyle = fur;
  g.strokeStyle = out; g.lineWidth = 4; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(S.tailLen - 11, -8); g.quadraticCurveTo(S.tailLen + 2, -4, S.tailLen, 0); g.quadraticCurveTo(S.tailLen + 2, 4, S.tailLen - 11, 8); g.quadraticCurveTo(S.tailLen - 15, 0, S.tailLen - 11, -8);
  g.fillStyle = cream; g.fill(); g.stroke();
  g.restore();
  // back arm and back leg
  limb(g, S.shoulder[0] - 3, S.shoulder[1], p.armB, S.upperArm, p.elbB, S.foreArm, 7, dark, sock, out);
  const fitB = opts.tint ? null : outfitOn(opts.outfit, L);
  const footB = limb(g, S.hipB[0], S.hipB[1], p.hipB, S.thigh, p.kneeB, S.shin, 9, dark, fitB && fitB.boots ? fitB.pal.boot : sock, out);
  if (fitB && fitB.boots) moonBoot(g, footB, out, fitB.pal);
  if (fitB && fitB.flops) flipFlop(g, footB, out, opts.t || 0, 1);
  // body
  g.save(); g.translate(S.hip[0], S.hip[1]); g.rotate(p.lean * D);
  if (fitB && fitB.hoop) hulaHoop(g, out, opts.t || 0, false); // v0.8 W7: the back half of the hoop, behind the body
  g.beginPath(); g.ellipse(4, -10, 19, 14, -0.5, 0, Math.PI * 2); g.fillStyle = fur; g.strokeStyle = out; g.lineWidth = 4; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(11, -12, 8, 10, -0.6, 0, Math.PI * 2); g.fillStyle = cream; g.fill();
  if (fitB && fitB.suit) jupiterSuit(g, out); // v0.8 W2: the big puffy Jupiter suit with storm stripes
  if (fitB && fitB.jacket) snowJacket(g, out); // v0.8 W3: the puffy Snow Land jacket
  if (fitB && fitB.shirt) flowerShirt(g, out); // v0.8 W6
  if (fitB && fitB.space) spaceSuit(g, out, opts.t || 0); // v0.8 W7
  g.restore();
  // front leg
  const footF = limb(g, S.hipF[0], S.hipF[1], p.hipF, S.thigh, p.kneeF, S.shin, 9, fur, fitB && fitB.boots ? fitB.pal.boot : sock, out);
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
  g.save(); g.translate(S.neck[0] + p.lean * 0.3, S.neck[1]); g.rotate(p.head * D);
  const ear = (x, s) => { g.beginPath(); g.moveTo(x - 7 * s, -10); g.lineTo(x - 2, -32); g.lineTo(x + 8 * s, -11); g.closePath(); g.fillStyle = fur; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x - 3, -13); g.lineTo(x - 2, -26); g.lineTo(x + 4, -13); g.closePath(); g.fillStyle = C.sock; if (!opts.tint) g.fill(); };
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
  if (fitB && fitB.prop) propHat(g, out, opts.spin || 0); // v0.8 W4: the propeller hat // v0.8 W3: earmuffs and ski goggles
  g.restore();
  // front arm
  limb(g, S.shoulder[0], S.shoulder[1], p.armF, S.upperArm, p.elbF, S.foreArm, 7, fur, sock, out);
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
