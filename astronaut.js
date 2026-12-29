/* The floating astronaut beside Experience. Once the top of Experience is near the top of the screen it fades in, in
   Celestial Journey's Act IV float pose, waves, catches a laptop that drifts in, sits and works on it: a timed sequence
   (not tied to scroll). Scrolling back up above the trigger fades it out and resets it, so it replays next time.
   Loaded on demand by main.js, on wide screens only. three.js comes from vendor/ through the import map in index.html.
   Poses, camera and crop come from assets/models/astronaut-pose.json, the wave from astronaut-wave.json (Celestial Journey's
   own clip). With ?pose=1, astro-tuner.js adds a pose panel. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODEL = 'assets/models/astronaut.glb';
const POSE = 'assets/models/astronaut-pose.json';
const SKY_IMG = ['assets/astro-sky-1x.webp', 'assets/astro-sky.webp']; // the star patch, baked (styles.css), at 1x and 2x
const SKY_RAMP = 70;                      // px: the patch fades in over this far, right of the text clearance (place())
// the twinkling stars: x, y (% of the patch), the old mask's value there, period and phase (s)
const SKY_TW = [[73.81, 33.59, 0.6086, 3.4, -1.1], [79.17, 19.6, 0.2278, 4.6, -3.7], [50.32, 9.3, 0.2692, 4.9, -2.6]];
const WAVE = 'assets/models/astronaut-wave.json'; // Celestial Journey's own wave clip (right arm), fetched with the model
const JOURNEY = 'https://nc-celestial-journey.vercel.app';
const W_MAX = 340, ASPECT = 340 / 460;   // canvas size and shape
const MIN_ROOM = 320;                     // below this much free space to the right of the text, it is not shown
const RAIL_LIFT = 0.32;                   // the rail starts this many canvas heights above the timeline: the helmet's top
                                          // then lines up with the top of the "Experience" heading at p = 0
const DPR_MAX = 1.25;
const INK = 0x06070b, OUTLINE_PX = 2;    // comic mode: the ink outline's colour and width on screen
const FAR_MS = 30000;                     // dispose after this long scrolled far past the section (see update())
const WAVE_DELAY = 0.1;                   // s: the fade starts first, the sequence (the wave) this long after
const SLOW_MS = 20, SLOW_N = 30;          // a weak GPU: SLOW_N drawn frames in a row over SLOW_MS each drops the pixel ratio to 1
const FULL_W = 1600, FULL_H = 1000;       // Celestial Journey's frame (aspect 1.6), cropped down to the astronaut

// Trigger: the top of Experience within TRIGGER x the viewport height of the viewport's top. Nothing is drawn before that.
// Scrolling back up so it is below that line again (plus a few px) fades it out and resets the sequence.
const TRIGGER = 0.15, UNTRIGGER_PX = 8;
const TRIGGER_HEAD = 160;                // px above the Experience heading that the trigger line is measured from
// The sequence, in seconds since the trigger (its clock only runs while it is being drawn, so off screen it waits). One
// thing after another; nothing overlaps the wave:
//   0-0.4 fade in (CSS), float pose, facing the reader. 0.4-3.0 Celestial Journey's wave on twos, 1.5 cycles, to the end; the rest
//   of the body holds the float pose (its drift and the bob only). 3.0-3.6 the arm comes down to the side.
//   3.6-5.6 the whole body settles, lean back and float up: 3.6-3.9 a small dip (root down 1.5 cm, torso curling 3 deg
//   forward, knees giving a little); 3.9-4.7 the torso leans back 12 deg, the hips flex and the legs swing up into the seat
//   (knees 0.15 s behind the hips, ankles 0.3 s), the root floats up 4 cm, the arms drift out 10 deg, the head tips back
//   6 deg; 4.7-5.6 the root comes down to its seated height (a 1 cm overshoot, damped), the torso eases forward to its
//   seated lean, the arms come in, the head comes forward to look down where the laptop will arrive.
//   5.2-6.2 a closed laptop drifts in from the right edge and is lowered onto the settled thighs (they give 2-3 deg as it
//   lands). 5.9-6.5 both hands take it, palm down on its front half, about a hand-width apart. 6.7-7.8 the far (right)
//   hand steadies the base from its side while the near (left) hand goes to the middle of the lid's front edge and lifts
//   it, following the edge round its arc, 0-100 deg, ease-out with a 2 deg settle; the screen lights up past 45 deg; the
//   head follows the lid up and settles on the screen. 7.9-8.4 both hands go onto the keys; from 8.5 typing and the
//   settled idle (bursts of typing, breathing, a slow noise sway, the occasional head lift).
// Every hand on the laptop: palm down, fingers forward (toward the hinge), thumb toward the middle, the arm by IK, the
// wrist within its limits (see limitWrist()).
// Every chain runs through a spring (see spring()): the sequence sets targets, the springs make the motion.
const T_WAVE_IN = [0.4, 1.0], T_WAVE_OUT = [3.0, 3.6], WAVE_CYCLES = 1.5, T_WAVE_FULL = [0.4, 3.0];
const WAVE_STEP_FPS = 12;                 // the wave plays on twos
const T_DRIFT = [5.2, 5.9], T_TYPE = [8.5, 9.1], T_SETTLED = [8.4, 8.9], T_CHECK = 8.9; // T_CHECK: ?pose=1 checks from here
const T_END = 9.5;                        // everything after this is the idle loop
const HAND_WARN_CM = 3;                   // ?pose=1: warn when a hand is further than this from its keyboard target
// ?pose=1: arm against torso. The torso is a capsule from the pelvis (Hip81) to the chest bone (Spine_38), radius TORSO_R (the
// suit's front and sides, measured from the mesh; the backpack left out); the sleeve radius is taken off each arm sample.
const TORSO_R = 0.27, SLEEVE_R = [0.1, 0.09], ARM_WARN_CM = 2; // sleeve: upper arm, forearm (world units; 1 cm is about 1/75)
const LID_DEG = 100, DRIFT_TURN = 30;     // lid fully open; the laptop's turn over the drift (deg)
const GRIP_CLEAR = 0.006;                 // fingertips this far outside the laptop's sides while holding it (world units)
const TYPE_DEG = 2;                       // forearm typing fallback (pose.seated.typing gives the measured range)
const BREATH_DEG = 0.5, BREATH_S = 4;     // chest: 1 deg in all, over 4 s
const LIFT_S = 1.5;                       // idle head lift (8 deg toward the reader, pose.seated.headUp), ease in-out
const HOVER_EASE = 0.12;                  // hover: head lifts and turns toward the reader (headHover) and holds; typing pauses
const CAP_GAP = 16;                       // caption: this far below the seated astronaut's lowest point
const SKY = 1.3, SKY_CLEAR = 60, SKY_PAR = 0.1, SKY_TRAVEL = 20; // star patch: size (x canvas), gone this far before the text,
                                          // parallax (x the scroll), at most this many px either side (40 px in all)
const BOB_PX = 2.5, BOB_S = 4;            // 5 px up and down over 4 s
const SWAY = [0.012, 6.3, 0.02, 7.7];     // tiny sway: z amplitude (rad), period (s); y amplitude, period

// The lights that reach the astronaut in Celestial Journey's Act IV, read live from the site (three r128, legacy light units).
// Its orange sun and hemisphere light are hidden in that act, so they are left out. Legacy lighting is pi times brighter than
// current three.js for the same number, hence the * PI below. To stay at two lights, key and travel are folded into one
// directional light with their combined strength and colour, aimed along the travel light (68% of the total), and the
// origin light (about 1.6% of the key) is dropped. The key light's visor highlight is put back as a glint on the head.
const LIGHTS = {
  ambient: [0x2a2740, 0.96],
  key: [0xdfe6ff, 0.55, [-6, 8, 10]],                   // direction the light comes from
  travel: [0x9fb4ff, 1.588, [2, 3, 4], 40]              // point light that follows the astronaut
};

const DEV = /[?&]pose=1\b/.test(location.search); // dev only: loads the pose tuner and exposes the scene

// Facing. In Celestial Journey's Act IV the astronaut sits off to the side of the camera's wide frame (cropped down to it
// here), so its chest, which points along world +Z, is 29.1 deg away from the direction to the camera: it reads as turned
// to screen right, backpack showing. ASTRO_YAW turns the whole root about world Y: -29.1 deg to face the camera, then
// another -35 deg toward screen left (the text column), so it is seen more from the side and looks less posed at the camera.
// Measured with ?pose=1, which logs it again.
const ASTRO_YAW = -57.1 * Math.PI / 180;
const HEAD_LOOK = 0.5; // float pose: turn the head this fraction of the way from where it points toward the camera

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Springs. Each chain's target is a ramp from 0 to 1 the sequence sets (smoothstep over [a, b] s, or its own target shape);
// the motion is that target run through a damped spring: smoothing time st s (about how far it lags), damping z (1:
// critically damped; below 1 it overshoots a little and settles). Computed as the target convolved with the spring's impulse
// response, sampled once (KN taps), so the pose is still a function of the sequence time alone: scrubbing (?pose=1), reduced
// motion (straight to T_END) and the pause off screen stay exact.
const KN = 40;
function kernel(st, z) {
  const w = 2 / st, wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z)), len = z >= 1 ? 3.5 * st : 6 / (z * w), dt = len / KN;
  const tau = new Float32Array(KN), wt = new Float32Array(KN); let sum = 0;
  for (let i = 0; i < KN; i++) { const t = (i + 0.5) * dt; tau[i] = t; wt[i] = z >= 1 ? t * Math.exp(-w * t) : Math.exp(-z * w * t) * Math.sin(wd * t); sum += wt[i]; }
  for (let i = 0; i < KN; i++) wt[i] /= sum;
  return { tau, wt, len };
}
const ch = (a, b, st, z = 1, f = null) => ({ a, b, k: kernel(st, z), f, fin: 1 });
// a chain whose target is a curve through keys [[s, value], ...] (smoothstep between keys, from 0 and back to its last value)
const keysF = (K) => (u) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * smooth(K[i - 1][0], K[i][0], u); return K[K.length - 1][1]; };
const chk = (K, st) => ({ a: K[0][0], b: K[K.length - 1][0], k: kernel(st, 1), f: keysF(K), fin: K[K.length - 1][1] });
// spring(c, q, d): chain c at sequence time q, started d s late. 0 before its start, exactly 1 once it has settled.
function spring(c, q, d = 0) {
  q -= d;
  if (q <= c.a) return 0;
  if (q - c.b >= c.k.len || q + d >= T_END) return c.fin;
  let x = 0;
  for (let i = 0; i < KN; i++) { const u = q - c.k.tau[i]; x += c.k.wt[i] * (c.f ? c.f(u) : smooth(c.a, c.b, u)); }
  return x;
}
// a damped bump (peak 1, settled in about 0.5 s) for the thighs' give on landing
const landBump = (t) => t > 0 && t < 1.2 ? Math.exp(-CATCH_Z * CATCH_W * t) * Math.sin(CATCH_WD * t) / CATCH_WD / CATCH_PEAK : 0;
const easeOut = (a, b) => (x) => { const u = clamp01((x - a) / (b - a)); return 1 - (1 - u) * (1 - u); };
const HEAD_Z = 0.5, LID_Z = 0.74; // head: 2-3 deg past the screen and back; lid: 2 deg past open and back
const CH = {
  // the settle (3.6-5.6). Legs: the hips swing up 3.9-4.5, the knees 0.15 s later (after giving a little in the dip), the
  // ankles 0.3 s later; the right leg 0.05 s after the left
  L_Thigh82: ch(3.9, 4.5, 0.3), R_Thigh88: ch(3.95, 4.55, 0.3),
  L_Knee83: ch(3.6, 4.65, 0.3, 1, (u) => 0.1 * smooth(3.6, 3.85, u) + 0.9 * smooth(4.05, 4.65, u)),
  R_Knee89: ch(3.6, 4.7, 0.3, 1, (u) => 0.1 * smooth(3.6, 3.85, u) + 0.9 * smooth(4.1, 4.7, u)),
  L_Ankle84: ch(4.2, 4.8, 0.3), R_Ankle90: ch(4.25, 4.85, 0.3),
  // torso and clavicles into the seated pose (slower than the limbs); the arms' own seated pose (under the hands' IK, which
  // takes over from the reach on)
  Spine_16: ch(3.7, 5.4, 0.6), L_Clevicle9: ch(3.8, 5.3, 0.5), R_Clevicle43: ch(3.75, 5.25, 0.5),
  L_Arm10: ch(6.9, 7.5, 0.45), L_Elbow11: ch(7.0, 7.6, 0.45), L_Wrist12: ch(7.05, 7.65, 0.45),
  R_Arm44: ch(6.85, 7.45, 0.45), R_Elbow45: ch(6.95, 7.55, 0.45), R_Wrist46: ch(7.0, 7.6, 0.45),
  root: ch(3.7, 5.4, 0.6),                                           // the small shift that keeps the seated figure centred
  // the settle's motion on top (deg, cm; back to 0): torso pitch (+ back), root height, arms out, head back. The keys lead
  // and overshoot what is wanted a little: the springs lag them (about 0.15 s) and round off the peaks (measured: dip
  // -1.5 cm, hop +4 cm, overshoot -1 cm; torso -3 / +12 deg, arms 10, head 6)
  lean: chk([[3.6, 0], [3.76, -6.8], [4.38, 14.8], [5.2, 0]], 0.3),
  hop: chk([[3.6, 0], [3.76, -2.6], [4.42, 5.1], [4.88, -2.2], [5.15, 0.35], [5.5, 0]], 0.2),
  armsOut: chk([[3.85, 0], [4.32, 11], [5.2, 0]], 0.2),
  headBack: chk([[3.85, 0], [4.3, 7.3], [4.8, 0]], 0.2),
  // head: down where the laptop will arrive, then up with the lid onto the screen, overshooting a little
  headDown: ch(4.8, 5.6, 0.5), headUp: ch(6.85, 7.6, 0.3, HEAD_Z, easeOut(6.85, 7.6)),
  reachR: ch(5.7, 6.0, 0.35), reachL: ch(5.75, 6.05, 0.35),            // the hands to the laptop (shoulder; elbow, wrist later)
  lower: ch(5.9, 6.2, 0.3),                                          // the laptop from where it arrives onto the thighs
  toLid: ch(6.45, 6.65, 0.3),                                          // near hand to the lid's front edge, far hand to the base's side
  lid: ch(6.8, 7.55, 0.4, LID_Z, easeOut(6.8, 7.55)),                 // the lid, 0 -> LID_DEG, ease-out
  settle: ch(7.9, 8.15, 0.3)                                         // both hands onto the keys
};
const T_LAND = 6.25, LAND_DEG = 2.5;      // the thighs give LAND_DEG as the laptop lands, and spring back
const HEAD_LAP_DEG = 30;                  // looking at the closed laptop: pitched this much further down than on the screen (about 14 deg in the world)
// grips, laptop units. Taking it: both hands palm down on the front half of the closed laptop, either side of the middle
// (GRIP_X: near hand +x, far hand -x, about a hand-width apart), fingertips GRIP_Z from the middle toward the front. While
// the lid opens the far hand rests palm down beside the base, its thumb against the base's side SIDE_Z from the middle:
// anywhere on top is under the lid, and a hand at the front face would be in the chest's way (it leans over the front edge).
const GRIP_X = { L: 0.2, R: -0.2 }, GRIP_Z = -0.05, SIDE_Z = -0.15, GRIP_OUT = 0.012;
// wrist limits from the rig's bind pose (palms down, wrist straight), deg: flex/extend, side to side, and the hand's whole
// twist on the upper arm (shared half and half by the forearm and the wrist); ?pose=1 warns when a palm on the laptop is
// more than PALM_WARN_DEG off facing straight down
const WRIST_FLEX = 60, WRIST_SIDE = 25, TWIST_MAX = 80, PALM_WARN_DEG = 40;
// on the keys: the hands rolled KEY_ROLL deg (pinky side down, so the thumb clears the keys), every fingertip KEY_CLEAR
// (world units) or more above the keys
const KEY_ROLL = 20, KEY_CLEAR = 0.005;
// the near hand on the lid while it is low: fingers turned LID_YAW deg in toward the middle (the hand along the front edge,
// from its own side) and LID_PITCH deg down; a forward-pointing hand there would have its wrist in the belly (the laptop's
// front edge is about 4 cm from it). They come round to forward as the lid rises past 30-70 deg.
const LID_YAW = 85, LID_PITCH = 10;
const REACH_LAG = [0, 0.15, 0.25], REACH_HIGH = 1.0, REACH_OFF = 0.08;  // shoulder, elbow, wrist; the reach's curve: control point this high (laptop units)                                   // shoulder, elbow, wrist
// The catch: the laptop arrives with a little speed and carries on CATCH_CM past the hands, a damped spring (CATCH_Z,
// CATCH_W rad/s: settled in about 0.5 s) pulling it back. CATCH_PEAK: the largest of e^(-z w t) sin(wd t) / wd.
const CATCH_CM = 1.5, CATCH_Z = 0.5, CATCH_W = 12, CATCH_WD = CATCH_W * Math.sqrt(1 - CATCH_Z * CATCH_Z), CATCH_PEAK = 0.0455;
// Idle noise: smooth 1D value noise in -1..1 (quintic between hashed knots), for the sway and the typing bursts.
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1; };
const SWAY_DEG = [1.6, 1.2], SWAY_KNOT = 3.2;      // spine: two axes, deg; knots this many s apart (features over 5-8 s)
const HEAD_SWAY_DEG = [1.4, 1.1];                  // head, on top


export function mountAstronaut({ section, timeline, room, reduce }) {
  // Built as soon as it is mounted (main.js mounts it early, when About comes into view) and kept while the reader is above
  // or near the section. Disposed only after FAR_MS scrolled well past it (more than 3 screens below), and rebuilt when the
  // reader comes back within 3 screens.
  let farPast = false, fits = false, st = null, building = 0, farTimer = 0;

  const geom = () => {
    const r = room();
    if (r < MIN_ROOM) return null;
    const w = Math.round(Math.min(W_MAX, r - 24)), h = Math.round(w / ASPECT);
    const roles = Array.from(timeline.querySelectorAll('.role'));
    const right = Math.max(...roles.map((el) => el.getBoundingClientRect().right));
    const left = right - timeline.getBoundingClientRect().left + Math.round((r - w) / 2);
    return { w, h, left };
  };

  function update() {
    const g = geom();
    fits = !!g;
    if (st) {
      st.rail.hidden = !fits;
      if (fits) place(g);
    }
    const active = fits && !farPast;
    if (active) {
      clearTimeout(farTimer); farTimer = 0;
      if (!st && !building) build();
    } else if ((st || building) && !farTimer) {
      farTimer = setTimeout(() => { farTimer = 0; teardown(); }, FAR_MS);
    }
  }

  function place(g) {
    const s = st;
    s.rail.style.left = g.left + 'px';
    s.rail.style.width = g.w + 'px';
    // Start beside the "Experience" heading (its right side is empty) rather than at the first role, so the astronaut is
    // fully on screen while it waves at p = 0.
    s.rail.style.top = -Math.round(g.h * RAIL_LIFT) + 'px';
    s.link.style.setProperty('--astro-w', g.w + 'px');
    s.link.style.setProperty('--astro-h', g.h + 'px');
    const sb = s.boxes.seated; // caption centred CAP_GAP px under the seated astronaut's lowest point
    s.link.style.setProperty('--cap-x', Math.round((sb[0] + sb[2]) / 2 * g.w) + 'px');
    s.link.style.setProperty('--cap-y', Math.round(sb[3] * g.h + CAP_GAP) + 'px');
    // Star patch: SKY x the canvas, centred on the astronaut; the mask is fully clear up to SKY_CLEAR px right of the text.
    // Parallax travel: SKY_PAR x the scroll over the section's view timeline (section height + viewport), split either side,
    // capped at SKY_TRAVEL so the fade (baked into the patch) stays centred on the astronaut.
    const fb = s.boxes.float, sw = Math.round(g.w * SKY), sh = Math.round(g.h * SKY);
    const sx = Math.round((fb[0] + fb[2]) / 2 * g.w - sw / 2), sy = Math.round((fb[1] + fb[3]) / 2 * g.h - sh / 2);
    const tl = timeline.getBoundingClientRect().left;
    let textRight = -Infinity;
    for (const el of [section.querySelector('h2'), timeline]) {
      if (!el) continue;
      const it = document.createNodeIterator(el, NodeFilter.SHOW_TEXT);
      for (let n; (n = it.nextNode());) {
        if (!n.textContent.trim() || (n.parentElement && n.parentElement.closest('.astro'))) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const q of rg.getClientRects()) if (q.width) textRight = Math.max(textRight, q.right);
      }
    }
    const clear = Math.max(0, Math.ceil(textRight - tl + SKY_CLEAR - (g.left + sx)));
    const travel = Math.min(SKY_TRAVEL, Math.round(SKY_PAR * (section.offsetHeight + window.innerHeight) / 2));
    for (const [k, v] of [['--sky-x', sx], ['--sky-y', sy], ['--sky-w', sw], ['--sky-h', sh], ['--sky-t', travel]]) s.link.style.setProperty(k, v + 'px');
    drawSky(s, sw, sh, clear);
    if (s.w !== g.w) {
      s.w = g.w;
      s.renderer.setPixelRatio(s.lowDpr ? 1 : Math.min(DPR_MAX, window.devicePixelRatio || 1));
      s.renderer.setSize(g.w, g.h, false);
      s.bobAmp = BOB_PX * s.worldPerFramePx * s.frameH / g.h; // px on screen to world units at the astronaut
      s.dirty = true; s.scrollDirty = true;
      kick(s);
    }
  }

  // The baked star patch into its canvas at the patch's size, with everything left of the text clearance erased and a SKY_RAMP px
  // fade-in after it (as the old mask did: across, so the vertical parallax doesn't change it). Only when those change.
  function drawSky(s, sw, sh, clear) {
    const im = s.skyImg, k = s.skyK, key = [sw, sh, clear, k].join();
    if (!im || key === s.skyKey) return;
    s.skyKey = key;
    const c = s.skyCanvas;
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0, c.width, c.height);
    // the twinkling stars: each span on whole pixels, its dot's centre at the exact (fractional) point, as before
    c.parentNode.querySelectorAll('.astro-tw').forEach((el, i) => {
      const cx = SKY_TW[i][0] / 100 * sw, cy = SKY_TW[i][1] / 100 * sh, l = Math.floor(cx) - 2, t = Math.floor(cy) - 2;
      for (const [k, v] of [['left', l], ['top', t], ['--gx', cx - l], ['--gy', cy - t]]) el.style.setProperty(k, v + 'px');
    });
    if (clear > 0) {
      const gr = x.createLinearGradient(clear * k, 0, (clear + SKY_RAMP) * k, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000');
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
    }
  }

  async function build() {
    const id = ++building;
    const g = geom();
    if (!g) { building = 0; return; }
    // Each piece of the start in its own idle slot: the context, the decoder's worker, then the downloads and parse.
    await idle(); if (id !== building) return;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, stencil: false, depth: true, powerPreference: 'low-power' });
    if (!gl) { building = 0; return; }
    let s = null;
    try {
      await idle(); if (id !== building) { loseContext(gl); return; }
      if (MeshoptDecoder.useWorkers) MeshoptDecoder.useWorkers(1); // decode the geometry off the main thread
      await idle(); if (id !== building) { loseContext(gl); return; }
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
      const skyK = (window.devicePixelRatio || 1) >= 1.5 ? 2 : 1, sky = new Image();
      sky.src = SKY_IMG[skyK - 1];
      const [pose, wave, gltf, skyImg] = await Promise.all([json(POSE), json(WAVE), loader.loadAsync(MODEL), sky.decode().then(() => sky, () => null)]);
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      await idle();
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      THREE.ColorManagement.enabled = false;  // (as makeScene() sets it: before the renderer exists, as it always was)
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false, powerPreference: 'low-power' });
      await idle(); // (the renderer's start-up, then the scene, each in its own idle slot)
      if (id !== building) { disposeScene(gltf.scene); renderer.dispose(); loseContext(gl); return; }
      s = makeScene(canvas, gl, pose, wave, gltf, renderer);
      st = s;
      s.skyImg = skyImg; s.skyK = skyK;
      s.rail.hidden = true;
      timeline.appendChild(s.rail);
      place(g);
      // Get everything ready long before it appears, in small idle-time pieces, so appearing only fades the canvas in and
      // starts the clock: textures uploaded one at a time; the shaders compiled in parallel (KHR_parallel_shader_compile),
      // with the laptop in, then the dimension shift's toon materials and ink hulls too; the skinned meshes' bounding
      // spheres (which three.js otherwise works out on the first render, every vertex through its bones: a 40 ms task at
      // 4x CPU) one mesh at a time; then a frame drawn at the final size with the laptop open, the same in toon, and the
      // first frame of the sequence, all while the canvas is still at opacity 0.
      for (const tex of s.textures) { await idle(); if (st !== s) return; s.renderer.initTexture(tex); }
      await idle(); if (st !== s) return;
      s.laptop.visible = true;
      await s.renderer.compileAsync(s.scene, s.camera).catch(() => {});
      if (st !== s) return;
      await idle(); if (st !== s) return;
      if (!s.toon) s.toon = buildToon(s);
      applyToon(s, true); s.laptop.visible = true;
      await s.renderer.compileAsync(s.scene, s.camera).catch(() => {});
      applyToon(s, false);
      if (st !== s) return;
      await idle(); if (st !== s) return;
      draw(s, 0, true); s.scene.updateMatrixWorld(true); // the first frame's pose, for the bounding spheres
      const skinned = []; s.model.traverse((o) => { if (o.isSkinnedMesh && !o.userData.hull) skinned.push(o); });
      for (const o of skinned) { await idle(); if (st !== s) return; if (!o.boundingSphere) o.computeBoundingSphere(); }
      for (const x of s.toon.inks) if (x.o.isSkinnedMesh && x.o.boundingSphere) x.hull.boundingSphere = x.o.boundingSphere.clone(); // same geometry and skeleton
      s.rail.hidden = false;      // laid out (star patch included) at opacity 0
      await idle(); if (st !== s) return;
      s.pOverride = 1; draw(s, 0);                                   // settled, laptop open
      await idle(); if (st !== s) return;
      applyToon(s, true); draw(s, 0); applyToon(s, false);           // the same in toon
      s.pOverride = null;
      await idle(); if (st !== s) return;
      readProgress(s);
      draw(s, 0);                                                    // the sequence's first frame
      await frame();
      if (st !== s) return;
      watch(s); // the loop fades it in (is-in) once the whole body is on screen
      s.scrollDirty = true; kick(s);
      if (DEV) {
        window.__astro = { s, THREE, draw: (t) => draw(s, t), spring, CH };
        const glove = s.hands.reduce((m, h) => m + tip(h.tips[2][0], h.tips[2][1], _v).distanceTo(_v2.setFromMatrixPosition(h.wr.matrixWorld)), 0) / 2;
        const lw = s.hip.getWorldScale(_v).x * s.lap.sc; // the base is 1 laptop unit wide
        console.log('[astro] laptop base width ' + lw.toFixed(4) + ' (' + (lw * 75).toFixed(1) + ' cm) vs glove, wrist to middle fingertip, ' +
          glove.toFixed(4) + ' (' + (glove * 75).toFixed(1) + ' cm): ' + (lw / glove).toFixed(2) + ' x');
        import('./astro-tuner.js').then((m) => m.default({ s, THREE, pose, T_END, setYaw: (r) => setYaw(s, r), setHeadLook: (f) => setHeadLook(s, f), kick: () => { s.dirty = true; kick(s); } }));
      }
    } catch (e) {
      // WebGL or the model failed: show nothing, log nothing.
      if (s) { if (st === s) st = null; destroy(s); } else loseContext(gl);
    } finally {
      if (id === building) building = 0;
    }
  }

  function makeScene(canvas, gl, pose, wave, gltf, renderer) {
    THREE.ColorManagement.enabled = false;  // Celestial Journey (r128) treats colours as linear
    renderer.debug.checkShaderErrors = false; // no synchronous getProgramInfoLog round trips
    renderer.shadowMap.enabled = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // r128's default output, no tone mapping
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();

    // Root chain, as in Celestial Journey: astro > tumble > holder > gltf.scene. "tilt" (cursor) is ours, identity at rest.
    const M = pose.model, N = M.normalisation;
    const astro = new THREE.Group();
    astro.position.fromArray(M.position); astro.scale.fromArray(M.scale);
    const tilt = new THREE.Group(), tumble = new THREE.Group(), holder = new THREE.Group();
    holder.rotation.y = N.frontYaw;
    const model = gltf.scene;
    model.position.fromArray(N.gltfScenePosition); model.scale.setScalar(N.gltfSceneScale);
    scene.add(astro); astro.add(tilt); tilt.add(tumble); tumble.add(holder); holder.add(model);

    // The model was converted from spec-gloss to metal-rough + KHR_materials_specular (current three.js has no spec-gloss).
    // Spec-gloss (as Celestial Journey's r128 renders it) dims the diffuse by the specular strength; put that one factor back.
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || !m.isMeshPhysicalMaterial) continue;
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' +
            '#if defined( IOR ) && defined( USE_SPECULAR )\n' +
            'material.diffuseContribution *= 1.0 - max( specularColorFactor.r, max( specularColorFactor.g, specularColorFactor.b ) );\n' +
            '#endif');
        };
        m.customProgramCacheKey = () => 'specgloss-diffuse';
      }
    });
    const bones = {}, textures = new Set();
    model.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k in m) if (m[k] && m[k].isTexture) textures.add(m[k]);
    });

    // Posed bones. Float: rest x offset (Euler XYZ), plus a slow drift. Seated and typing data hang off the same entries.
    const FL = pose.float, SE = pose.seated;
    const posed = [], byName = {};
    for (const [name, b] of Object.entries(FL.bones)) {
      const bone = bones[name];
      if (!bone) continue;
      const d = FL.drift.bones[name];
      const e = { name, bone, rest: new THREE.Quaternion().fromArray(b.restQuaternion), off: b.offsetEulerXYZ.slice(),
        q: new THREE.Quaternion().fromArray(b.quaternion), amp: d ? d.amplitude : 0, f: d ? d.frequency_rad_s : 0, ph: d ? d.phase_rad : 0,
        seat: SE.bones[name] ? new THREE.Quaternion().fromArray(SE.bones[name]).normalize() : null,
        typeAxis: SE.typingAxes[name] ? new THREE.Vector3().fromArray(SE.typingAxes[name]).normalize() : null,
        typeDeg: SE.typing && SE.typing[name] != null ? SE.typing[name] : TYPE_DEG, ch: CH[name] || null, dip: 0 };
      // the thighs' give when the laptop lands: LAND_DEG back toward the float pose, as a fraction of their whole move
      if (e.seat && /Thigh/.test(name)) e.dip = LAND_DEG * Math.PI / 180 / Math.max(0.05, e.q.angleTo(e.seat));
      posed.push(e); byName[name] = e;
      bone.quaternion.copy(e.q);
    }

    // Wave: Celestial Journey's clip, absolute local rotations for the right-arm chain, laid over whatever pose the arm is in
    // (float, the blend, or seated) by weight. Bones it does not pose (fingers, twist segments) hold their rest rotation.
    const waveTracks = [];
    for (const [name, keys] of Object.entries(wave.bones)) {
      const bone = bones[name];
      if (bone) waveTracks.push({ bone, e: byName[name] || null, rest: bone.quaternion.clone(), keys: Float32Array.from(keys), n: keys.length / 4 });
    }
    const head = bones.head42;
    const headE = byName.head42 || null;

    // Visor glint: the key light's highlight on the visor, which the single light no longer makes. One additive point in head
    // space (one tiny draw call, no lighting), placed by raycasting the original highlight pixel onto the visor.
    if (head) {
      const dot = document.createElement('canvas'); dot.width = dot.height = 32;
      const dc = dot.getContext('2d'), gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
      const glintTex = new THREE.CanvasTexture(dot); // a few pixels wide: no mipmaps, or it blurs to grey
      glintTex.generateMipmaps = false; glintTex.minFilter = THREE.LinearFilter;
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute([-2.51, 18.43, 22.16], 3)); // head-local, re-placed after the turn
      gg.setAttribute('color', new THREE.Float32BufferAttribute([1, 0.93, 0.85], 3));
      const glints = new THREE.Points(gg, new THREE.PointsMaterial({ size: 3.5, sizeAttenuation: false, map: glintTex, vertexColors: true,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      glints.frustumCulled = false; glints.renderOrder = 1;
      head.add(glints);
    }

    // Laptop: boxes on the hip bone, resting on the thighs, so it moves with the body. Screen hinged open LID_DEG, its glowing
    // face toward the astronaut and its back to the reader. Drifts in during the sequence (see T_DRIFT).
    // It starts in the scene (drifting in, closed) and joins the hip bone when caught. Laptop units: 1 = its width.
    // Space grey: base and lid back one grey, a touch of metalness only (with no environment map a metallic surface has
    // nothing to reflect and goes near-black), a slightly lighter edge along the lid's top and sides, the hinge and the base's
    // front lip so the shape reads against the dark page, and a darker keyboard area so the keys read as recessed. The
    // screen stays near-black with its warm glow.
    const LP = SE.laptop, base = new THREE.MeshStandardMaterial({ color: 0x62656c, roughness: 0.45, metalness: 0.15 });
    const lidM = base;
    const edge = new THREE.MeshStandardMaterial({ color: 0x8a8d94, roughness: 0.45, metalness: 0.15 });
    const keysM = new THREE.MeshStandardMaterial({ color: 0x2e3036, roughness: 0.6, metalness: 0 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, emissive: 0xf2b866, emissiveIntensity: 0 });
    const laptop = new THREE.Group(), hinge = new THREE.Group();
    // proportions (laptop units, 1 = its width, which pose.seated.laptop.scale sets to 2.0 glove lengths): depth, thickness, lid height
    const TH = LP.baseThickness || 0.035, LT = 0.025, DEP = LP.depth || 0.68, LH = LP.lidHeight || 0.64;
    const lapBase = new THREE.Mesh(new THREE.BoxGeometry(1, TH, DEP), base);
    const lapScreen = new THREE.Mesh(new THREE.BoxGeometry(1, LH, LT), [lidM, lidM, lidM, lidM, lidM, glow]); // -z face glows
    hinge.position.set(0, TH / 2 + LT / 2, DEP / 2); hinge.rotation.x = (LID_DEG - 90) * Math.PI / 180; // closed at -90
    lapScreen.position.y = LH / 2; hinge.add(lapScreen); laptop.add(lapBase, hinge);
    const lidEdge = new THREE.Mesh(new THREE.BoxGeometry(1.004, 0.014, LT + 0.004), edge); lidEdge.position.y = LH / 2 - 0.006; lapScreen.add(lidEdge);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.014, LH, LT + 0.004), edge); e.position.x = sx * 0.495; lapScreen.add(e); }
    const hingeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.02), edge); hingeEdge.position.set(0, TH / 2 + 0.002, DEP / 2 - 0.005); laptop.add(hingeEdge);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.004, TH + 0.002, 0.012), edge); lip.position.z = -DEP / 2 + 0.004; laptop.add(lip); // base's front lip
    // keyboard area: nearly flush with the base's top, from a little behind the middle to just short of the hinge
    const keys = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.0016, DEP * 0.55), keysM); keys.position.set(0, TH / 2, DEP * 0.16); laptop.add(keys);
    laptop.visible = false;
    scene.add(laptop);
    const lapQ = new THREE.Quaternion().fromArray(LP.quaternion), lapPos = new THREE.Vector3().fromArray(LP.position);
    const lap = { TH, LT, HD: DEP / 2, LH, sc: LP.scale, lapPos, lapQ, // on the lap (hip space), and where it is caught: higher and a little further out
      catchPos: lapPos.clone().add(new THREE.Vector3(0, 0.42, 0.12).applyQuaternion(lapQ).multiplyScalar(LP.scale)), catchQ: lapQ.clone() };
    const hand = (side, sd, x) => ({ side, sd, arm: bones[x[0]], el: bones[x[1]], wr: bones[x[2]], mid: bones[x[3]], idx: bones[x[4]], pin: bones[x[5]],
      tips: ['thumb', 'index', 'middle', 'ring', 'pinky'].map((f, i) => { const n = (side === 'L' ? 113 : 147) + 3 * i;
        return [bones[side + '_' + f + '_2' + String(n + 1).slice(-2)], bones[side + '_' + f + '_3' + String(n + 2).slice(-2)]]; }),
      w: [0, 0, 0], fk: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], ik: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] });
    const hands = [hand('L', 1, ['L_Arm10', 'L_Elbow11', 'L_Wrist12', 'L_middle_119', 'L_index_116', 'L_pinky_125']),
      hand('R', -1, ['R_Arm44', 'R_Elbow45', 'R_Wrist46', 'R_middle_153', 'R_index_150', 'R_pinky_159'])];
    // the wrist limits' reference, from the skeleton's bind pose: the forearm's and the wrist's bind rotations (elbow in the
    // upper arm, wrist in the forearm), the forearm's axis (elbow -> wrist) and the hand's across (index -> pinky) and palm
    // axes, in the forearm's space
    let skel = null; model.traverse((o) => { if (!skel && o.isSkinnedMesh && o.skeleton.bones.includes(hands[0].wr)) skel = o.skeleton; });
    if (skel) for (const h of hands) {
      const M = (b) => skel.boneInverses[skel.bones.indexOf(b)].clone().invert(), P = (b) => new THREE.Vector3().setFromMatrixPosition(M(b));
      const rot = (m) => { const o = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), o, new THREE.Vector3()); return o; };
      if ([h.arm, h.el, h.wr, h.mid, h.idx, h.pin].some((b) => !skel.bones.includes(b))) continue;
      const Me = M(h.el), toE = rot(Me).invert();
      const a0 = P(h.mid).sub(P(h.wr)).applyQuaternion(toE).normalize(), x0 = P(h.pin).sub(P(h.idx)).applyQuaternion(toE);
      x0.addScaledVector(a0, -x0.dot(a0)).normalize();
      h.lim = { qe0: rot(M(h.arm).invert().multiply(Me)), qw0: rot(Me.clone().invert().multiply(M(h.wr))), f: h.wr.position.clone().normalize(), x0,
        n0: new THREE.Vector3().crossVectors(a0, x0) };
    }

    // Lights: ambient + one directional (see LIGHTS).
    const L = LIGHTS, PI = Math.PI;
    scene.add(new THREE.AmbientLight(L.ambient[0], L.ambient[1] * PI));
    // r128 legacy point falloff is (1 - d/range)^2, nearly flat across the figure, so the travel light acts as a direction.
    const tv = L.travel, tvOff = new THREE.Vector3().fromArray(tv[2]);
    const iKey = L.key[1], iTv = tv[1] * Math.pow(1 - tvOff.length() / tv[3], 2);
    const dir = new THREE.Vector3().fromArray(L.key[2]).normalize().multiplyScalar(iKey).addScaledVector(tvOff.clone().normalize(), iTv); // for strength
    const col = new THREE.Color(L.key[0]).multiplyScalar(iKey).add(new THREE.Color(tv[0]).multiplyScalar(iTv)).multiplyScalar(1 / (iKey + iTv));
    const sun = new THREE.DirectionalLight(col, dir.length() * PI);
    sun.target = astro;
    scene.add(sun);

    // Camera: Celestial Journey's Act IV camera exactly, with the frame cropped (setViewOffset) to the astronaut. The crop
    // (pose.frame) covers the float pose with the wave, and the seated pose with the laptop.
    const C = pose.camera;
    const camera = new THREE.PerspectiveCamera(C.fov_deg, FULL_W / FULL_H, C.near, C.far);
    camera.position.fromArray(C.positionWorld); camera.up.fromArray(C.up); camera.lookAt(new THREE.Vector3().fromArray(C.targetWorld));
    camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
    const fr = pose.frame;
    camera.setViewOffset(FULL_W, FULL_H, fr[0], fr[1], fr[2], fr[3]);
    const worldPerFramePx = 2 * camera.position.distanceTo(astro.position) * Math.tan(C.fov_deg * PI / 360) / FULL_H;

    const rail = document.createElement('div');
    rail.className = 'astro-rail';
    const link = document.createElement('a');
    link.className = 'astro';
    link.href = JOURNEY; link.target = '_blank'; link.rel = 'noopener';
    link.setAttribute('aria-label', 'Open Celestial Journey, the 3D version of this portfolio');
    const cap = document.createElement('span');
    cap.className = 'link astro-cap'; cap.setAttribute('aria-hidden', 'true');
    cap.innerHTML = 'Take the long way<span class="arr">↗</span>';
    const sky = document.createElement('div'); // faint star patch behind it (styles.css)
    sky.className = 'astro-sky'; sky.setAttribute('aria-hidden', 'true');
    const skyCanvas = document.createElement('canvas'); // the baked stars, drawn in place()
    sky.appendChild(skyCanvas);
    for (const [x, y, m, d, dl] of SKY_TW) {
      const tw = document.createElement('span');
      tw.className = 'astro-tw';
      for (const [k, v] of [['--m', m], ['--d', d + 's'], ['--dl', dl + 's']]) tw.style.setProperty(k, v);
      sky.appendChild(tw);
    }
    link.append(sky, canvas, cap); rail.appendChild(link);

    const chest = bones.Spine_38 || null;
    // the head looking at the closed laptop on the lap: the seated head (on the screen) pitched HEAD_LAP_DEG further down
    const headLap = headE && headE.seat ? headE.seat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), HEAD_LAP_DEG * Math.PI / 180)) : null;
    const s = { bones, head, headE, headLap, headLook: new THREE.Quaternion(), headUp: new THREE.Quaternion().fromArray(SE.headUp),
      headHover: new THREE.Quaternion().fromArray(SE.headHover || SE.headUp), chest, chestRest: chest ? chest.quaternion.clone() : null,
      breathAxis: new THREE.Vector3().fromArray(SE.breathAxis || [1, 0, 0]).normalize(), boxes: pose.boxes, renderer, scene, camera,
      hip: bones.Hip81, neck: bones.neck41, spine: bones.Spine_16, leanAxis: null, pack: bones.bagPack76, clav: [bones.L_Clevicle9, bones.R_Clevicle43], lap, hands, hinge, lapScreen, glow,
      tipWarn: 0, tipMin: Infinity, lidTipMin: Infinity, keyTargets: SE.keyTargets || null,
      astro, astroPos: astro.position.clone(), shift: new THREE.Vector3().fromArray(SE.rootShift).multiplyScalar(0.5), tilt, tumble, model,
      posed, byName, waveTracks, waveFps: wave.fps, waveDur: wave.duration_s, laptop,
      sun, sunDir: tvOff.clone().normalize(), yaw: 0, worldPerFramePx, frameH: fr[3], bobAmp: 0,
      rail, link, canvas, gl, skyCanvas, skyImg: null, skyK: 1, skyKey: '', t0: performance.now(), w: 0, visible: false, raf: 0, io: null, listeners: [],
      seq: 0, lastNow: 0, pOverride: null, scrollDirty: true, shown: false, classIn: false, handMax: { L: 0, R: 0 }, handLog: 0,
      hovering: false, hw: 0, lift: -1, nextLift: 9 + Math.random() * 3,
      tx: 0, ty: 0, cx: 0, cy: 0, px: 0, py: 0, pMoved: false, textures: [...textures], dirty: true, last: 0, loop: null };
    // breathing and the sway turn the chest; the clavicles are turned and moved back to where they were, so the arms (and the hands on the keys) stay put
    s.clavPos = s.clav.map((c) => (c ? c.position.clone() : null));
    // the sway's second axis: across the breathing axis (chest's parent space)
    s.swayAxis = new THREE.Vector3().crossVectors(s.breathAxis, Math.abs(s.breathAxis.y) < 0.9 ? Y_AXIS : new THREE.Vector3(1, 0, 0)).normalize();
    setYaw(s, ASTRO_YAW, M.quaternion);
    canvas.addEventListener('webglcontextlost', s.onLost = (e) => { e.preventDefault(); if (st === s) { st = null; destroy(s); } });
    return s;
  }

  // Facing: the root turns by yaw about world Y, and the light turns with it (same height and strength), so the front of the
  // suit is lit as it was before the turn. The head's look toward the camera depends on the facing, so it is redone too.
  function setYaw(s, yaw, baseQuat) {
    s.yaw = yaw;
    if (baseQuat) s.baseQuat = new THREE.Quaternion().fromArray(baseQuat);
    s.astro.quaternion.setFromAxisAngle(Y_AXIS, yaw).multiply(s.baseQuat);
    s.sun.position.copy(s.astroPos).add(s.sunDir.clone().applyAxisAngle(Y_AXIS, yaw).multiplyScalar(10));
    setHeadLook(s, s.headLookFrac == null ? HEAD_LOOK : s.headLookFrac);
  }

  // Float pose: turn the visor part of the way toward the camera. Worked out once as a world rotation from the exact float
  // pose, then turned into a local one (neck space) that draw() puts on top of the posed head.
  function setHeadLook(s, frac) {
    s.headLookFrac = frac;
    const head = s.head;
    if (!head || !head.parent) return;
    for (const e of s.posed) e.bone.quaternion.copy(e.q);
    s.tumble.rotation.set(0, 0, 0); s.tilt.rotation.set(0, 0, 0); s.astro.position.copy(s.astroPos);
    s.scene.updateMatrixWorld(true);
    const hq = head.getWorldQuaternion(new THREE.Quaternion()), hp = head.getWorldPosition(new THREE.Vector3());
    const hf = new THREE.Vector3(0, 0, 1).applyQuaternion(hq);           // head-local +Z points out of the visor
    const toCam = s.camera.position.clone().sub(hp).normalize();
    const Q = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(hf, toCam), frac);
    const pq = head.parent.getWorldQuaternion(new THREE.Quaternion());
    s.headLook.copy(pq).invert().multiply(Q).multiply(pq);
    // the torso's lean axis: the body's side axis in the spine's parent space, signed so + leans back (the chest toward the
    // backpack). Body frame: up hip -> neck, forward backpack -> chest, side = up x forward (a + turn about it tips up forward).
    if (s.spine && s.chest && s.pack) {
      bodyFrame(s);
      s.leanAxis = _S.clone().negate().applyQuaternion(s.spine.parent.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
    }
    if (DEV) {
      const B = s.bones, flat = (v) => v.setY(0).normalize(), wp = (o) => o.getWorldPosition(new THREE.Vector3());
      const chest = wp(B.Spine_38), fwd = flat(chest.clone().sub(wp(B.bagPack76))), tc = flat(s.camera.position.clone().sub(chest));
      console.log('[astro] facing (yaw ' + (s.yaw * 180 / Math.PI).toFixed(1) + ' deg): body', fwd.toArray().map((x) => x.toFixed(3)).join(','),
        ' to camera', tc.toArray().map((x) => x.toFixed(3)).join(','), ' angle', (Math.atan2(fwd.clone().cross(tc).y, fwd.dot(tc)) * 180 / Math.PI).toFixed(1) + ' deg',
        ' head to camera before look', (hf.angleTo(toCam) * 180 / Math.PI).toFixed(1) + ' deg');
    }
    s.dirty = true;
  }

  // One layout read per frame at most, and only after a scroll or resize. Triggered once the top of Experience is within
  // TRIGGER of the viewport's top: the sequence starts from 0. Scrolled back up below that line: hidden and reset.
  // Scrolling on past Experience changes nothing (the sequence finishes while it is on screen).
  function readProgress(s) {
    // Measured from the Experience heading (TRIGGER_HEAD px above it, where the section's top was when the trigger was tuned),
    // so changes to the spacing between sections don't move it.
    const vh = window.innerHeight || 1, hd = section.querySelector('h2');
    const top = hd ? hd.getBoundingClientRect().top - TRIGGER_HEAD : section.getBoundingClientRect().top;
    if (!s.shown) { if (top <= TRIGGER * vh && s.canvas.getBoundingClientRect().width) { s.shown = true; s.seq = 0; s.seqWait = WAVE_DELAY; s.dirty = true; } }
    else if (top > TRIGGER * vh + UNTRIGGER_PX) s.shown = false;
  }

  const _e = new THREE.Euler(0, 0, 0, 'XYZ'), _q = new THREE.Quaternion(), _qk = [0, 0, 0, 1], _qs = new THREE.Quaternion(), _qs2 = new THREE.Quaternion();
  const _X_AX = new THREE.Vector3(1, 0, 0);
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const _burst = [0, 0], _tapPh = [0, 0];

  // Pose for time t (seconds since load, for the idle motions) and sequence time q (seconds since the trigger).
  // Reduced motion: straight to the settled pose, laptop open, still.
  function draw(s, t, poseOnly) {
    const q = s.pOverride != null ? s.pOverride * T_END : reduce ? T_END : s.seq, sq = q;
    const k = reduce ? 0 : smooth(0, 2.5, t);       // idle eases in from the exact pose
    const eT = spring(CH.Spine_16, q);              // the torso's progress (bones with no seated pose follow it)
    const settled = reduce ? 0 : smooth(T_SETTLED[0], T_SETTLED[1], q); // seated idle: typing, breathing, sway, head lifts

    // The greeting: Celestial Journey's wave clip from its start at 0.4 s, sped up a little so 0.4-3.0 s holds 1.5 cycles,
    // easing in, then out (the arm coming down).
    const WD = s.waveDur, rate = WAVE_CYCLES * WD / (T_WAVE_FULL[1] - T_WAVE_FULL[0]);
    // Played on twos: the clip's time (and its blend in and out) steps at 12 fps; everything else stays smooth.
    const qw = Math.floor(q * WAVE_STEP_FPS) / WAVE_STEP_FPS;
    const waveW = reduce ? 0 : smooth(T_WAVE_IN[0], T_WAVE_IN[1], qw) * (1 - smooth(T_WAVE_OUT[0], T_WAVE_OUT[1], qw));
    const waveT = ((Math.max(0, qw - T_WAVE_FULL[0]) * rate) % WD + WD) % WD;

    // Hover, once settled: the head lifts and turns toward the reader and holds; typing pauses. No wave.
    const hoverOn = s.hovering && q >= T_CHECK && !reduce ? 1 : 0;
    s.hw += (hoverOn - s.hw) * HOVER_EASE; if (Math.abs(hoverOn - s.hw) < 0.002) s.hw = hoverOn;
    s.hwBusy = s.hw !== hoverOn;
    const hw = s.hw * settled, typing = (reduce ? 0 : smooth(T_TYPE[0], T_TYPE[1], q)) * (1 - s.hw);

    // Head lift toward the reader every 8-12 s, ease in-out over LIFT_S, once seated (not while hovering).
    let liftW = 0;
    if (settled > 0 && !s.hovering) {
      if (s.lift < 0 && t >= s.nextLift) s.lift = t;
      if (s.lift >= 0) {
        const lt = t - s.lift;
        if (lt > LIFT_S) { s.lift = -1; s.nextLift = t + 8 + Math.random() * 4; } else liftW = 0.5 - 0.5 * Math.cos(TAU * lt / LIFT_S);
      }
    } else { s.lift = -1; if (s.nextLift < t + 3) s.nextLift = t + 3 + Math.random() * 4; }

    // Typing in bursts: a slow noise opens and closes each hand's typing (short pauses between), and the key rhythm wanders.
    const burst = _burst, tapPh = _tapPh; // (reused: nothing allocated per frame)
    burst[0] = smooth(-0.15, 0.3, noise(t * 0.55 + 3.1)); burst[1] = smooth(-0.15, 0.3, noise(t * 0.55 + 17.7));
    tapPh[0] = t * 10.7 + 2.2 * noise(t * 0.8 + 5.3); tapPh[1] = t * 13.1 + 1.9 + 2.2 * noise(t * 0.8 + 41.9);
    for (let i = 0; i < s.posed.length; i++) {
      const b = s.posed[i], q = b.bone.quaternion;
      // each bone eases float -> seated through its own chain's spring (the head's overshoots a little: w goes past 1)
      let w = b.ch ? spring(b.ch, sq) : eT;
      if (b.dip && sq > T_LAND) w -= b.dip * landBump(sq - T_LAND);
      const wc = Math.min(1, w);
      // the float drift fades as it sits (bones with no seated rotation, the hip and neck, lose it all: the laptop rides on the hip)
      const dr = k * (1 - 0.85 * wc) * (b.seat ? 1 : 1 - wc);
      if (dr) {
        const d = Math.sin(t * b.f + b.ph) * b.amp * dr;
        _e.set(b.off[0] + 0.4 * d, b.off[1] + 0.6 * d, b.off[2] + d);
        q.copy(b.rest).multiply(_q.setFromEuler(_e));
      } else q.copy(b.q);
      if (b === s.headE) q.premultiply(s.headLook);
      if (b === s.headE && s.headLap) { // the head: down at the laptop, then up with the lid onto the screen
        const wd = spring(CH.headDown, sq), wu = spring(CH.headUp, sq);
        if (wd > 0) q.slerp(s.headLap, wd);
        if (wu > 0) q.slerp(b.seat, wu); // (past 1 for a moment: a little beyond the screen, and back)
        const hb = spring(CH.headBack, sq); if (hb) q.multiply(_q.setFromAxisAngle(_X_AX, -hb * D2R)); // tips back in the settle
      } else if (b.seat && w > 0) q.slerp(b.seat, w);
      // the torso: curls forward in the dip, leans back, eases forward into its seated lean (about the body's side axis)
      if (b.bone === s.spine && s.leanAxis) { const a = spring(CH.lean, sq); if (a) q.premultiply(_q.setFromAxisAngle(s.leanAxis, a * D2R)); }
      // typing: from the rest height (fingertips 1.5 cm above the keys) down to just touching, never below
      if (b.typeAxis) { const h = b.name[0] === 'L' ? 0 : 1; b.tap = typing > 0 ? b.typeDeg * D2R * typing * burst[h] * (0.5 - 0.5 * Math.cos(tapPh[h])) : 0; } // applied after the hands' IK
      if (b === s.headE && liftW > 0) q.slerp(s.headUp, liftW * settled);
      if (b === s.headE && hw > 0) q.slerp(s.headHover, hw);
      // head: its own slow noise sway on top, once settled
      if (b === s.headE && settled > 0 && k > 0) {
        const f = settled * k * D2R;
        q.premultiply(_q.setFromAxisAngle(_X_AX, HEAD_SWAY_DEG[0] * f * noise(t / SWAY_KNOT + 61.3)));
        q.premultiply(_q.setFromAxisAngle(Y_AXIS, HEAD_SWAY_DEG[1] * f * noise(t / SWAY_KNOT + 87.9)));
      }
    }
    // Breathing (the chest rocks 1 deg over 4 s) and a slow noise sway of the spine (1-2 deg, two axes), once seated. The
    // clavicles turn back by the same amount, so the arms (and the hands on the keys) stay put.
    if (s.chest) {
      s.chest.quaternion.copy(s.chestRest);
      for (let i = 0; i < 2; i++) if (s.clav[i]) s.clav[i].position.copy(s.clavPos[i]);
      if (settled > 0 && k > 0) {
        const f = settled * k * D2R;
        _qs.setFromAxisAngle(s.breathAxis, BREATH_DEG * f * Math.sin(TAU * t / BREATH_S) + SWAY_DEG[0] * f * noise(t / SWAY_KNOT + 7.1));
        _qs.premultiply(_q.setFromAxisAngle(s.swayAxis, SWAY_DEG[1] * f * noise(t / SWAY_KNOT + 23.4)));
        s.chest.quaternion.premultiply(_qs);
        // the same turn seen from the chest (where the clavicles hang), undone: rest^-1 R^-1 rest
        _qs2.copy(s.chestRest).invert().multiply(_qs.invert()).multiply(s.chestRest);
        // (both where they hang and how they turn, so the shoulders do not move with the chest)
        for (let i = 0; i < 2; i++) if (s.clav[i]) { s.clav[i].quaternion.premultiply(_qs2); s.clav[i].position.applyQuaternion(_qs2); }
      }
    }
    // Wave on top, slerped from the pose by weight (at weight 0 the arm is exactly the pose, and the rest of the chain at rest).
    const fi = waveT * s.waveFps, i0 = Math.floor(fi), fr = fi - i0;
    for (let i = 0; i < s.waveTracks.length; i++) {
      const w = s.waveTracks[i], q = w.bone.quaternion;
      if (!w.e) q.copy(w.rest);
      if (waveW <= 0) continue;
      if (w.n === 1) _q.fromArray(w.keys);
      else {
        const a = Math.min(i0, w.n - 1), b = Math.min(i0 + 1, w.n - 1);
        THREE.Quaternion.slerpFlat(_qk, 0, w.keys, a * 4, w.keys, b * 4, fr);
        _q.fromArray(_qk);
      }
      q.slerp(_q, waveW);
    }

    // Root: a small shift to keep the seated figure centred, the bob and the sway.
    s.astro.position.copy(s.astroPos).addScaledVector(s.shift, spring(CH.root, q));
    s.astro.position.y += spring(CH.hop, q) / 75; // the settle: a small dip, the float up, down with a little overshoot
    if (k) {
      s.astro.position.y += Math.sin(TAU * t / BOB_S) * s.bobAmp * k;
      s.tumble.rotation.set(0, Math.sin(TAU * t / SWAY[3] + 1.3) * SWAY[2] * k, Math.sin(TAU * t / SWAY[1]) * SWAY[0] * k);
    } else s.tumble.rotation.set(0, 0, 0);

    // cursor tilt (pointer position turned into -1..1 here, so at most one layout read per frame)
    if (!reduce) {
      if (s.pMoved) {
        s.pMoved = false;
        const r = s.canvas.getBoundingClientRect();
        s.tx = Math.max(-1, Math.min(1, (s.px - (r.left + r.width / 2)) / (window.innerWidth / 2)));
        s.ty = Math.max(-1, Math.min(1, (s.py - (r.top + r.height / 2)) / (window.innerHeight / 2)));
      }
      s.cx += (s.tx - s.cx) * 0.05; s.cy += (s.ty - s.cy) * 0.05;
      s.tilt.rotation.set(s.cy * 0.06, s.cx * 0.12, 0);
    }
    // the settle: both arms drift out from the body for balance and come back in (each upper arm about the body's forward axis)
    const ao = spring(CH.armsOut, q);
    if (ao) {
      s.scene.updateMatrixWorld(); bodyFrame(s);
      for (const h of s.hands) { const sg = Math.sign(_v.setFromMatrixPosition(h.arm.matrixWorld).sub(_v2.setFromMatrixPosition(s.chest.matrixWorld)).dot(_S)); rotWorld(h.arm, _qx.setFromAxisAngle(_F, sg * ao * D2R)); }
    }
    laptopAndHands(s, q, t);
    if (poseOnly) return;
    s.renderer.render(s.scene, s.camera);
    if (DEV && s.laptop.visible) { checkTips(s, q); checkPalms(s, q); if (q >= T_CHECK) { checkHands(s, q); checkArms(s, q); } }
  }

  // Laptop and hands, after the body is posed and the root placed. A function of sequence time q (the drift's bob also of
  // t, fading to nothing at the catch).
  const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _cp = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cs = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  const _U = new THREE.Vector3(), _F = new THREE.Vector3(), _S = new THREE.Vector3(), _pole = new THREE.Vector3(), _T = new THREE.Vector3();
  const _Pf = new THREE.Vector3(), _Pg = new THREE.Vector3(), _Qf = new THREE.Quaternion(), _Qg = new THREE.Quaternion();
  const _dP = new THREE.Vector3();
  const _A3 = new THREE.Vector3(), _C = new THREE.Vector3(), _q4 = new THREE.Quaternion(), _qx = new THREE.Quaternion();
  const _D = new THREE.Vector3(), _X = new THREE.Vector3(), _O = new THREE.Vector3(), _A = new THREE.Vector3(), _D2 = new THREE.Vector3(), _X2 = new THREE.Vector3(), _O2 = new THREE.Vector3(), _A2 = new THREE.Vector3();
  function laptopAndHands(s, q, t) {
    const lap = s.laptop, L = s.lap;
    lap.visible = q >= T_DRIFT[0];
    if (!lap.visible) { if (lap.parent !== s.scene) s.scene.attach(lap); return; }
    const lid = LID_DEG * spring(CH.lid, q); // ease-out, a little past open and back
    s.hinge.rotation.x = (lid - 90) * D2R;
    s.glow.emissiveIntensity = 0.35 * smooth(45, 62, lid); // the screen lights up once the lid passes 45 deg
    // The drift, in the scene: from just past the canvas's right edge to where it is caught (which follows the body), arcing
    // toward the camera so it passes in front of the body. Its progress eases in and arrives with a little speed (kv) left.
    s.scene.updateMatrixWorld();
    _m.compose(L.catchPos, L.catchQ, _cs.setScalar(L.sc)).premultiply(s.hip.matrixWorld).decompose(_cp, _cq, _cs);
    const w = _cs.x, dur = T_DRIFT[1] - T_DRIFT[0];
    _v.copy(_cp).project(s.camera); _v.x = 1; _v.y += 0.1; _v.unproject(s.camera);
    _v.add(_v2.setFromMatrixColumn(s.camera.matrixWorld, 0).multiplyScalar(0.62 * w));   // start
    _v3.copy(s.camera.position).sub(_cp).normalize();                                     // toward the camera (the arc)
    // the path's direction at its end (d/du), and the arrival speed that carries it CATCH_CM past the hands
    _dP.copy(_cp).sub(_v).addScaledVector(_v3, -Math.PI * 1.8 * w);
    const v0 = CATCH_CM / 75 / CATCH_PEAK, kv = Math.min(0.6, v0 * dur / _dP.length());
    if (q >= T_DRIFT[1]) {
      // caught: part of the body from here on. Lowered from the catch onto the lap, plus the carry-on past the hands (in the
      // direction it was moving) springing back.
      if (lap.parent !== s.hip) s.hip.attach(lap);
      const u = spring(CH.lower, q), tc = q - T_DRIFT[1];
      lap.position.lerpVectors(L.catchPos, L.lapPos, u); lap.quaternion.slerpQuaternions(L.catchQ, L.lapQ, u); lap.scale.setScalar(L.sc);
      const x = v0 * Math.exp(-CATCH_Z * CATCH_W * tc) * Math.sin(CATCH_WD * tc) / CATCH_WD; // world units along the arrival direction
      if (x) { // into hip space: the offset between two world points carried through the hip's inverse
        _mi.copy(s.hip.matrixWorld).invert();
        _v2.copy(lap.position).applyMatrix4(s.hip.matrixWorld);
        lap.position.add(_v.copy(_v2).addScaledVector(_dP.normalize(), x).applyMatrix4(_mi).sub(_v2.applyMatrix4(_mi)));
      }
    } else {
      if (lap.parent !== s.scene) s.scene.attach(lap);
      const sN = smooth(T_DRIFT[0], T_DRIFT[1], q), sl = clamp01((q - T_DRIFT[0]) / dur);
      const u = sN + kv * (sl * sl * sl - sl * sl); // smoothstep, plus a term with slope kv at the end (zero at both ends)
      lap.position.lerpVectors(_v, _cp, u).addScaledVector(_v3, Math.sin(Math.PI * u) * 1.8 * w);
      const fade = 1 - smooth(0.7, 1, u);
      lap.position.y += Math.sin(TAU * t / 3.4) * 0.035 * w * fade;
      _q2.setFromAxisAngle(_v2.set(0, 1, 0).applyQuaternion(_cq), DRIFT_TURN * D2R * (1 - u));       // turns 30 deg on the way in
      _q3.setFromAxisAngle(_v2.set(1, 0, 0).applyQuaternion(_cq), 0.05 * Math.sin(TAU * t / 4.1 + 1) * fade); // gentle rock
      lap.quaternion.copy(_cq).premultiply(_q2).premultiply(_q3); lap.scale.copy(_cs);
    }
    // the hands: reach (shoulder first, then elbow and wrist), hold, settle onto the keys; each hand on its own springs
    const settle = spring(CH.settle, q);
    if (q > CH.reachR.a) {
      s.scene.updateMatrixWorld();
      const toLid = spring(CH.toLid, q);
      for (const h of s.hands) {
        const c = h.side === 'L' ? CH.reachL : CH.reachR;
        for (let j = 0; j < 3; j++) h.w[j] = spring(c, q, REACH_LAG[j]);
        if (h.w[0] > 0) grip(s, h, h.w, toLid, settle); // the near hand to the lid to lift it, the far hand to the base's side
        // typing: the forearm's small tap on top of the IK (see draw)
        const e = s.byName[h.el.name];
        if (e && e.tap) { h.el.quaternion.premultiply(_q4.setFromAxisAngle(e.typeAxis, e.tap)); h.el.updateMatrixWorld(true); }
      }
    }
  }

  // A hand on the laptop: palm down, fingers forward (toward the hinge), pinky out (thumb toward the middle), wherever it is:
  // taking it (on top of the closed laptop), then (toLid 0-1) the near hand at the middle of the lid's front edge, carried
  // round with the lid as it opens, and the far hand beside the base, then (settle 0-1) both on the keys. Two-bone IK for the
  // arm (elbow out to the side), the wrist aimed and rolled to that orientation, then held within its limits (limitWrist),
  // then the target nudged so the fingertips clear what they hold (or, on the keys, so they sit on their targets); blended
  // over the posed arm by the reach's springs (shoulder, then elbow, then wrist).
  function grip(s, h, ws, toLid, settle) {
    const w = ws[2]; // the hand's path goes with the wrist (the last to arrive); the shoulder and the elbow lead (ws[0], ws[1])
    const sd = h.sd, near = h.side === 'L';
    h.fk[0].copy(h.arm.quaternion); h.fk[1].copy(h.el.quaternion); h.fk[2].copy(h.wr.quaternion);
    _Pf.setFromMatrixPosition(h.wr.matrixWorld); h.wr.getWorldQuaternion(_Qf); // the posed wrist: where the reach starts
    const lm = s.laptop.matrixWorld, L = s.lap, unit = _v.setFromMatrixColumn(lm, 0).length();
    // anchor A (the fingertips at it), outward O (they stay GRIP_CLEAR out from A along it); fingers D, across X
    _D.set(0, 0, 1).transformDirection(lm); _X.set(sd, 0, 0).transformDirection(lm);
    _A.set(GRIP_X[h.side], L.TH / 2 + L.LT, GRIP_Z).applyMatrix4(lm); _O.set(0, 1, 0).transformDirection(lm);
    if (toLid > 0) {
      if (near) { // the lid's front edge, middle: the fingertips just past it, turning under it (screen side) as it opens
        const sm = s.lapScreen.matrixWorld, ph = (20 + 40 * smooth(0, 30, s.hinge.rotation.x / D2R + 90)) * D2R;
        _A2.set(0, L.LH / 2, -L.LT / 2).applyMatrix4(sm); _O2.set(0, Math.cos(ph), -Math.sin(ph)).transformDirection(sm);
        const low = 1 - smooth(30, 70, s.hinge.rotation.x / D2R + 90), ya = LID_YAW * low * D2R, pi = LID_PITCH * low * D2R;
        _v.set(-sd * Math.sin(ya) * Math.cos(pi), -Math.sin(pi), Math.cos(ya) * Math.cos(pi)).transformDirection(lm); _D.lerp(_v, toLid).normalize();
        _v.set(sd * Math.cos(ya), 0, Math.sin(ya)).transformDirection(lm); _X.lerp(_v, toLid).normalize();
      } else { // beside the base, thumb against its side
        _A2.set(-0.5, L.TH / 2, SIDE_Z).applyMatrix4(lm); _O2.set(-1, 0, 0).transformDirection(lm);
      }
      _A.lerp(_A2, toLid); _O.lerp(_O2, toLid).normalize();
      // on the way: out in front of the front edge (near hand) or out past the side (far hand), and up
      _A.addScaledVector(_v2.set(near ? 0 : -1, 0.6, near ? -1 : 0).normalize().transformDirection(lm), 0.15 * unit * Math.sin(Math.PI * toLid));
    }
    if (settle > 0 && s.keyTargets) { // onto the keys: along an arc that lifts up and back toward the astronaut
      const arc = Math.sin(Math.PI * settle) * unit;
      _A3.fromArray(s.keyTargets[h.side]).applyMatrix4(lm);
      _A.lerp(_A3, smooth(0.2, 1, settle)).addScaledVector(_v2.set(0, 1, 0).transformDirection(lm), 0.32 * arc).addScaledVector(_v2.set(0, 0, -1).transformDirection(lm), 0.15 * arc);
      _O.lerp(_v2.set(0, 1, 0).transformDirection(lm), settle).normalize();
      _X.lerp(_v2.set(sd * Math.cos(KEY_ROLL * D2R), -Math.sin(KEY_ROLL * D2R), 0).transformDirection(lm), settle).normalize();
    }
    bodyFrame(s); // elbow: down, back and out
    _pole.copy(_F).multiplyScalar(-0.3).addScaledVector(_U, -0.7).addScaledVector(_S, 1.8 * sd);
    const reach = h.reach || (h.reach = handLen(h));
    _T.copy(_A).addScaledVector(_D, -reach).addScaledVector(_O, GRIP_OUT);
    const kw = smooth(0.5, 1, settle); // on the keys: the four fingertips' centre on the target, instead of the clearance
    for (let it = 0; it < 3; it++) {
      solveHand(h, _T, _pole);
      let m = Infinity;
      for (let i = toLid > 0.5 || settle > 0 ? 1 : 0; i < 5; i++) { tip(h.tips[i][0], h.tips[i][1], _v); m = Math.min(m, _v.sub(_A).dot(_O)); } // taking it, the thumb too; then the four fingers
      _C.set(0, 0, 0); for (let i = 1; i < 5; i++) _C.add(tip(h.tips[i][0], h.tips[i][1], _v)); _C.multiplyScalar(0.25);
      _T.addScaledVector(_O, (GRIP_CLEAR - m) * (1 - kw)).addScaledVector(_v.copy(_A).sub(_C), kw);
      if (kw > 0) { // and no fingertip (the thumb either) into the keys
        _v2.set(0, 1, 0).transformDirection(lm); _A2.set(0, L.TH / 2, 0).applyMatrix4(lm); let mk = Infinity;
        for (let i = 0; i < 5; i++) mk = Math.min(mk, tip(h.tips[i][0], h.tips[i][1], _v).sub(_A2).dot(_v2));
        if (mk < KEY_CLEAR) _T.addScaledVector(_v2, (KEY_CLEAR - mk) * kw);
      }
    }
    solveHand(h, _T, _pole);
    if (w < 1) {
      // reaching for it: from the posed wrist to the grip along an arc that comes in from above
      _Pg.setFromMatrixPosition(h.wr.matrixWorld); h.wr.getWorldQuaternion(_Qg);
      // a quadratic curve whose control point is above the grip: it ends coming straight down onto the laptop, never through it
      _v2.copy(_Pg).addScaledVector(_v.set(0, 1, 0).transformDirection(lm), REACH_HIGH * unit);
      _T.copy(_Pf).multiplyScalar((1 - w) * (1 - w)).addScaledVector(_v2, 2 * w * (1 - w)).addScaledVector(_Pg, w * w)
        .addScaledVector(_O, REACH_OFF * unit * (1 - smooth(0.8, 1, w))); // a little out from it until the very end
      twoBone(h.arm, h.el, h.wr, _T, _pole);
      h.wr.parent.getWorldQuaternion(_qc).invert(); h.wr.quaternion.copy(_qc.multiply(_Qf.slerp(_Qg, smooth(0.3, 0.8, w)))); h.wr.updateMatrixWorld(true); // turned (palm down) before it comes down
      h.ik[0].copy(h.arm.quaternion); h.ik[1].copy(h.el.quaternion); h.ik[2].copy(h.wr.quaternion);
      // out of the posed arm: shoulder first, the elbow and the wrist a little later (overlap)
      const fin = smooth(0.6, 0.95, w); // (all three fully on the path by the end, so the hand lands exactly)
      h.arm.quaternion.slerpQuaternions(h.fk[0], h.ik[0], Math.max(ws[0], fin)); h.el.quaternion.slerpQuaternions(h.fk[1], h.ik[1], Math.max(ws[1], fin)); h.wr.quaternion.slerpQuaternions(h.fk[2], h.ik[2], Math.max(ws[2], fin));
      h.arm.updateMatrixWorld(true);
      limitWrist(h); // (the blend too stays within the wrist's limits)
    }
    h.arm.updateMatrixWorld(true);
  }
  function solveHand(h, T, pole) { twoBone(h.arm, h.el, h.wr, T, pole); aimBone(h.wr, h.mid, _D); rollBone(h.wr, _D, h.idx, h.pin, _X); limitWrist(h); }
  // body frame: up U (hip -> neck), forward F (backpack -> chest, square to U), side S = U x F
  function bodyFrame(s) {
    _U.setFromMatrixPosition(s.neck.matrixWorld).sub(_v3.setFromMatrixPosition(s.hip.matrixWorld)).normalize();
    _F.setFromMatrixPosition(s.chest.matrixWorld).sub(_v3.setFromMatrixPosition(s.pack.matrixWorld)); _F.addScaledVector(_U, -_F.dot(_U)).normalize();
    _S.crossVectors(_U, _F);
  }
  // Wrist limits, after the IK. The hand's twist on the upper arm (forearm twist plus the hand's twist on the forearm, from
  // the bind pose) is held within TWIST_MAX and shared half and half by the forearm and the wrist (turning the forearm about
  // its own axis moves nothing else, the wrist turns back by the same: the hand stays where the IK put it, the forearm is not
  // wrung); then the hand's bend on the forearm within WRIST_FLEX (flex/extend) and WRIST_SIDE (side to side), an ellipse.
  const _lq = new THREE.Quaternion(), _lq2 = new THREE.Quaternion(), _lt = new THREE.Quaternion(), _lv = new THREE.Vector3(), _lx = new THREE.Vector3(), _ln = new THREE.Vector3(), _lr = new THREE.Vector3();
  const twistAng = (q, ax) => { let a = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w); if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; return a; };
  function limitWrist(h) {
    const B = h.lim; if (!B) return;
    const TM = TWIST_MAX * D2R;
    _lv.copy(B.f).applyQuaternion(B.qe0); // the forearm's axis in the upper arm (bind)
    const te = twistAng(_lq.copy(h.el.quaternion).multiply(_lq2.copy(B.qe0).invert()), _lv);
    const tw = twistAng(_lq.copy(h.wr.quaternion).multiply(_lq2.copy(B.qw0).invert()), B.f);
    const half = Math.max(-TM, Math.min(TM, te + tw)) / 2, d = half - te;
    h.el.quaternion.multiply(_lq.setFromAxisAngle(B.f, d));
    h.wr.quaternion.premultiply(_lq.setFromAxisAngle(B.f, -d));
    // the hand on the forearm: twist (within what is left of TWIST_MAX), then the bend
    const Dq = _lq.copy(h.wr.quaternion).multiply(_lq2.copy(B.qw0).invert());
    const t0 = twistAng(Dq, B.f), t1 = Math.max(-TM - half, Math.min(TM - half, t0));
    _lt.setFromAxisAngle(B.f, t0);
    const sw = _lq2.copy(Dq).multiply(_lt.invert()); if (sw.w < 0) { sw.x = -sw.x; sw.y = -sw.y; sw.z = -sw.z; sw.w = -sw.w; }
    const sl = Math.hypot(sw.x, sw.y, sw.z), ang = 2 * Math.atan2(sl, sw.w);
    _lr.set(sw.x, sw.y, sw.z); if (sl > 1e-9) _lr.multiplyScalar(ang / sl); // the bend as a rotation vector (square to the forearm)
    _lt.setFromAxisAngle(B.f, t0);
    _lx.copy(B.x0).applyQuaternion(_lt); _lx.addScaledVector(B.f, -_lx.dot(B.f)).normalize(); _ln.crossVectors(B.f, _lx);
    let fl = _lr.dot(_lx), sd = _lr.dot(_ln); const e = (fl / (WRIST_FLEX * D2R)) ** 2 + (sd / (WRIST_SIDE * D2R)) ** 2;
    if (e > 1) { const k = 1 / Math.sqrt(e); fl *= k; sd *= k; }
    _lr.copy(_lx).multiplyScalar(fl).addScaledVector(_ln, sd); const ra = _lr.length();
    if (ra > 1e-9) _lq.setFromAxisAngle(_lr.multiplyScalar(1 / ra), ra); else _lq.identity();
    h.wr.quaternion.copy(_lq.multiply(_lt.setFromAxisAngle(B.f, t1)).multiply(B.qw0));
    h.el.updateMatrixWorld(true);
  }
  // fingertip: the last finger bone's end, taken as as long as that bone
  function tip(b2, b3, out) { out.setFromMatrixPosition(b3.matrixWorld); return out.multiplyScalar(2).sub(_v3.setFromMatrixPosition(b2.matrixWorld)); }
  function handLen(h) { let m = 0; const wp = _v2.setFromMatrixPosition(h.wr.matrixWorld).clone(); for (const [b2, b3] of h.tips) m = Math.max(m, tip(b2, b3, _v).distanceTo(wp)); return m * 0.85; }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
  function rotWorld(bone, R) {
    bone.getWorldQuaternion(_qb).premultiply(R);
    bone.parent.getWorldQuaternion(_qc).invert();
    bone.quaternion.copy(_qc.multiply(_qb));
    bone.updateMatrixWorld(true);
  }
  function aimBone(bone, child, dir) {
    _a.setFromMatrixPosition(child.matrixWorld).sub(_b.setFromMatrixPosition(bone.matrixWorld)).normalize();
    rotWorld(bone, _qa.setFromUnitVectors(_a, _b.copy(dir).normalize()));
  }
  function rollBone(bone, axis, a, b, want) {
    _a.setFromMatrixPosition(b.matrixWorld).sub(_b.setFromMatrixPosition(a.matrixWorld)); _a.addScaledVector(axis, -_a.dot(axis)).normalize();
    _b.copy(want).addScaledVector(axis, -want.dot(axis)).normalize();
    const ang = Math.atan2(axis.dot(_v3.crossVectors(_a, _b)), _a.dot(_b));
    rotWorld(bone, _qa.setFromAxisAngle(axis, ang));
  }
  const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _dn = new THREE.Vector3(), _pl = new THREE.Vector3();
  function twoBone(arm, el, wr, T, pole) {
    _p0.setFromMatrixPosition(arm.matrixWorld);
    const l1 = _p1.setFromMatrixPosition(el.matrixWorld).distanceTo(_p0), l2 = _v2.setFromMatrixPosition(wr.matrixWorld).distanceTo(_p1);
    _dn.copy(T).sub(_p0); const dist = Math.min(_dn.length(), (l1 + l2) * 0.985); _dn.normalize();
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _pl.copy(pole).addScaledVector(_dn, -pole.dot(_dn)).normalize();
    aimBone(arm, el, _v2.copy(_dn).multiplyScalar(a).addScaledVector(_pl, hh));
    _p1.setFromMatrixPosition(el.matrixWorld);
    aimBone(el, wr, _v2.copy(_p0).addScaledVector(_dn, dist).sub(_p1));
  }

  // Dev (?pose=1): every fingertip against the keyboard plane (where it is over the keyboard) and the lid; warns below 0.
  function checkTips(s, p) { // (p: sequence time, s)
    const L = s.lap; _mi.copy(s.laptop.matrixWorld).invert(); _m.copy(s.lapScreen.matrixWorld).invert();
    const sc = s.laptop.getWorldScale(_cs).x;
    for (const h of s.hands) for (let i = 0; i < 5; i++) {
      const [b2, b3] = h.tips[i];
      tip(b2, b3, _v); _v2.copy(_v).applyMatrix4(_mi);
      // over the keyboard: at or below the keys and inside the base (a hand under the laptop is not touching the keys)
      if (Math.abs(_v2.x) <= 0.5 && Math.abs(_v2.z) <= L.HD && _v2.y > -L.TH / 2) {
        const d = (_v2.y - L.TH / 2) * sc;
        if (d < s.tipMin) s.tipMin = d;
        if (d < 0) { s.tipWarn++; console.warn('[astro] fingertip below the keyboard: ' + h.side + i + ' ' + (d * 75).toFixed(2) + ' cm at ' + p.toFixed(3) + ' s'); }
      }
      _v2.copy(_v).applyMatrix4(_m);
      if (Math.abs(_v2.x) <= 0.5 && Math.abs(_v2.y) <= L.LH / 2) {
        const d = (Math.abs(_v2.z) - L.LT / 2) * sc;
        if (d < s.lidTipMin) s.lidTipMin = d;
        if (d < 0) { s.tipWarn++; console.warn('[astro] fingertip inside the lid: ' + h.side + i + ' ' + (d * 75).toFixed(2) + ' cm at ' + p.toFixed(3) + ' s' + ', lid ' + (s.hinge.rotation.x / D2R + 90).toFixed(0) + ' deg'); }
      }
    }
  }

  // Dev (?pose=1): while a hand is on the laptop (its reach done), the angle between its palm normal and the laptop's down;
  // a warning past PALM_WARN_DEG. Worst per hand logged every 2 s.
  const _pa2 = new THREE.Vector3(), _pn = new THREE.Vector3(), _dn2 = new THREE.Vector3();
  function palmAngle(s, h) {
    _pa2.setFromMatrixPosition(h.mid.matrixWorld).sub(_v3.setFromMatrixPosition(h.wr.matrixWorld));
    _pn.setFromMatrixPosition(h.pin.matrixWorld).sub(_v3.setFromMatrixPosition(h.idx.matrixWorld));
    _pn.crossVectors(_pa2, _pn).normalize().multiplyScalar(-h.sd); // palm side (the bind pose's palms face down)
    return _pn.angleTo(_dn2.set(0, -1, 0).transformDirection(s.laptop.matrixWorld)) / D2R;
  }
  function checkPalms(s, q) {
    s.palmMax = s.palmMax || { L: 0, R: 0 }; const out = [];
    for (const h of s.hands) {
      if (!(q > CH.reachR.a && h.w[2] >= 0.95)) continue; // (fully on the IK from here: see grip)
      const a = palmAngle(s, h); s.palmMax[h.side] = Math.max(s.palmMax[h.side], a); out.push(h.side + ' ' + a.toFixed(1) + ' deg');
      if (a > PALM_WARN_DEG) { s.palmWarn = (s.palmWarn || 0) + 1; console.warn('[astro] palm not facing down: ' + h.side + ' ' + a.toFixed(1) + ' deg at ' + q.toFixed(2) + ' s'); }
    }
    const now = performance.now();
    if (out.length && now - (s.palmLog || 0) > 2000) { s.palmLog = now; console.log('[astro] palms to the keyboard\'s down: ' + out.join(', ')); }
  }

  // Dev (?pose=1), once settled: each hand's distance from its keyboard target (the four fingertips' centre against
  // pose.seated.keyTargets, laptop space). Logged every 2 s; a warning when a hand is more than HAND_WARN_CM off.
  const _kt = new THREE.Vector3(), _hc = new THREE.Vector3();
  function checkHands(s, q) {
    const out = [];
    for (const h of s.hands) {
      const kt = s.keyTargets && s.keyTargets[h.side]; if (!kt) continue;
      _hc.set(0, 0, 0); for (let i = 1; i < 5; i++) _hc.add(tip(h.tips[i][0], h.tips[i][1], _v)); _hc.multiplyScalar(0.25);
      const cm = _hc.distanceTo(_kt.fromArray(kt).applyMatrix4(s.laptop.matrixWorld)) * 75;
      s.handMax[h.side] = Math.max(s.handMax[h.side], cm); out.push(h.side + ' ' + cm.toFixed(2) + ' cm');
      if (cm > HAND_WARN_CM) console.warn('[astro] hand off its keyboard target: ' + h.side + ' ' + cm.toFixed(2) + ' cm at ' + q.toFixed(2) + ' s');
    }
    const now = performance.now();
    if (now - s.handLog > 2000) { s.handLog = now; console.log('[astro] hands to keyboard targets: ' + out.join(', ')); }
  }

  // Dev (?pose=1), once settled: six points along each upper arm (from halfway down, below the shoulder joint, where sleeve
  // and suit are one surface, to the elbow) and six along each forearm (elbow to wrist), against the torso capsule (TORSO_R,
  // SLEEVE_R); a warning when a sleeve comes within ARM_WARN_CM of the torso. Closest per arm logged every 2 s.
  const _h0 = new THREE.Vector3(), _c0 = new THREE.Vector3(), _ab = new THREE.Vector3(), _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pp = new THREE.Vector3();
  function torsoDist(p) {
    _ab.copy(_c0).sub(_h0); const u = clamp01(_v3.copy(p).sub(_h0).dot(_ab) / _ab.lengthSq());
    return p.distanceTo(_v3.copy(_h0).addScaledVector(_ab, u)) - TORSO_R;
  }
  function checkArms(s, q) {
    _h0.setFromMatrixPosition(s.hip.matrixWorld); _c0.setFromMatrixPosition(s.chest.matrixWorld);
    const out = [];
    for (const h of s.hands) {
      let m = Infinity;
      for (const [seg, a, b, t0] of [[0, h.arm, h.el, 0.5], [1, h.el, h.wr, 0]]) {
        _pa.setFromMatrixPosition(a.matrixWorld); _pb.setFromMatrixPosition(b.matrixWorld);
        for (let j = 0; j < 6; j++) {
          const cm = (torsoDist(_pp.lerpVectors(_pa, _pb, t0 + j * (1 - t0) / 5)) - SLEEVE_R[seg]) * 75;
          m = Math.min(m, cm);
          if (cm < ARM_WARN_CM) { s.armWarn = (s.armWarn || 0) + 1; console.warn('[astro] arm too close to the torso: ' + h.side + (seg ? ' forearm ' : ' upper arm ') + j + ' ' + cm.toFixed(2) + ' cm at ' + q.toFixed(2) + ' s'); }
        }
      }
      s.armMin = s.armMin || {}; s.armMin[h.side] = Math.min(s.armMin[h.side] ?? Infinity, m); out.push(h.side + ' ' + m.toFixed(2) + ' cm');
    }
    const now = performance.now();
    if (now - (s.armLog || 0) > 2000) { s.armLog = now; console.log('[astro] arms, closest to the torso: ' + out.join(', ')); }
  }

  const idle = () => new Promise((r) => (window.requestIdleCallback ? window.requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 16)));
  const frame = () => new Promise((r) => requestAnimationFrame(r));

  // Render on demand. While anything is changing (the sequence playing, a head lift, the idle easing in, the
  // cursor tilt) every frame is drawn; once settled only slow motions are left (bob, drift, typing), so it drops to 30 fps.
  // Off screen or in a hidden tab the loop stops entirely. Under reduced motion: one frame per change.
  function kick(s) {
    if (s.raf || s.paused || !s.visible || document.hidden || st !== s) return;
    s.lastNow = 0; // the sequence clock does not count the time it was stopped
    if (!s.loop) s.loop = (now) => {
      s.raf = 0;
      if (st !== s || !s.visible || document.hidden) return;
      if (s.paused) { s.lastNow = 0; return; } // the dimension shift is running: hold the last frame (kick() resumes)
      if (s.scrollDirty) { s.scrollDirty = false; readProgress(s); }
      // Not triggered (or reset): nothing runs; the last frame stays on the canvas while it fades out.
      if (!s.shown && s.pOverride == null) { showClass(s, false); s.lastNow = 0; return; } // (the dev tuner's scrub still draws)
      if (s.hold) { s.lastNow = 0; s.raf = requestAnimationFrame(s.loop); return; } // toon shaders compiling: keep the last frame
      const t = (now - s.t0) / 1000;
      if (reduce) { if (s.dirty) { s.dirty = false; draw(s, 0); } showClass(s, true); return; }
      // the sequence clock: only while frames are drawn (a stalled frame counts as at most 50 ms). It starts WAVE_DELAY after
      // the fade, so the fade's first frames carry nothing else.
      const dtf = s.lastNow ? now - s.lastNow : 0;
      if (s.shown) { const d = Math.min(0.05, dtf / 1000); if (s.seqWait > 0) s.seqWait -= d; else s.seq += d; }
      s.lastNow = now;
      // a weak GPU: SLOW_N frames in a row (drawn back to back) each over SLOW_MS: down to a pixel ratio of 1, once
      if (!s.lowDpr && s.classIn && dtf) {
        s.slowN = dtf > SLOW_MS ? (s.slowN || 0) + 1 : 0;
        if (s.slowN >= SLOW_N && s.renderer.getPixelRatio() > 1) { s.lowDpr = true; s.renderer.setPixelRatio(1); s.renderer.setSize(s.w, Math.round(s.w / ASPECT), false); s.dirty = true; }
      }
      const busy = s.seq < T_END || s.dirty || s.pMoved || s.lift >= 0 || s.hwBusy || t < 2.6 || Math.abs(s.tx - s.cx) + Math.abs(s.ty - s.cy) > 0.002;
      if (busy || now - s.last >= 30) { s.last = now; s.dirty = false; draw(s, t); }
      showClass(s, true); // after the first frame at the new p is on the canvas
      s.raf = requestAnimationFrame(s.loop);
    };
    s.raf = requestAnimationFrame(s.loop);
  }

  // Dimension shift (main.js toggles html.comic): cartoon shading. Every mesh of the figure and the laptop swaps to a
  // MeshToonMaterial (3 flat tones, same colours and maps) and gets an ink outline: an inverted hull, the same geometry
  // (and skeleton) drawn back faces only, pushed out along its normals before skinning, OUTLINE_PX on screen. Built on
  // the first switch; its shaders are compiled (in parallel, off the main thread where supported) while the last frame
  // stays on the canvas, so the switch never stalls a frame. Switching back restores the original materials.
  function buildToon(s) {
    const grad = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
    grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true;
    const toToon = (m) => {
      if (m === s.glow) return m; // the screen keeps its glow
      const t = new THREE.MeshToonMaterial({ color: m.color ? m.color.clone() : new THREE.Color(0xffffff), map: m.map || null, gradientMap: grad,
        normalMap: m.normalMap || null, emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveMap: m.emissiveMap || null,
        emissiveIntensity: m.emissiveIntensity ?? 1, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side });
      t.vertexColors = m.vertexColors;
      return t;
    };
    const meshes = [];
    s.model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    s.laptop.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const toon = { grad, swaps: [], inks: [] };
    for (const o of meshes) {
      const orig = o.material, list = Array.isArray(orig) ? orig : [orig], tm = list.map(toToon);
      toon.swaps.push({ o, orig, toon: Array.isArray(orig) ? tm : tm[0] });
      const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
      const w = { value: 0 };
      ink.onBeforeCompile = (sh) => {
        sh.uniforms.uInk = w;
        sh.vertexShader = 'uniform float uInk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize( normal ) * uInk;');
      };
      ink.customProgramCacheKey = () => 'ink-hull';
      let hull;
      if (o.isSkinnedMesh) { hull = new THREE.SkinnedMesh(o.geometry, ink); hull.bindMode = o.bindMode; hull.bind(o.skeleton, o.bindMatrix); }
      else hull = new THREE.Mesh(o.geometry, ink);
      hull.frustumCulled = false; hull.visible = false; hull.userData.hull = true;
      o.add(hull); // a child at identity: the same transform as the mesh
      toon.inks.push({ hull, ink, w, o });
    }
    return toon;
  }
  function applyToon(s, on) {
    const T = s.toon;
    for (const x of T.swaps) x.o.material = on ? x.toon : x.orig;
    // outline width: OUTLINE_PX on screen, in each mesh's own units (s.bobAmp / BOB_PX is world units per screen px)
    s.scene.updateMatrixWorld();
    const wpp = s.bobAmp > 0 ? s.bobAmp / BOB_PX : s.worldPerFramePx;
    for (const x of T.inks) {
      x.hull.visible = on;
      if (!on) continue;
      // geometry units to world. A skinned vertex reaches the world through bone.matrixWorld * boneInverse * bindMatrix
      // (attached mode), so its scale is theirs, not the mesh's.
      const o = x.o, sk = o.isSkinnedMesh && o.skeleton;
      const k = sk && sk.bones.length ? sk.bones[0].matrixWorld.getMaxScaleOnAxis() * sk.boneInverses[0].getMaxScaleOnAxis() * o.bindMatrix.getMaxScaleOnAxis()
        : o.matrixWorld.getMaxScaleOnAxis();
      x.w.value = OUTLINE_PX * wpp / Math.max(1e-9, k);
    }
  }
  async function setComic(s, on) {
    if (s.comic === on) return;
    s.comic = on;
    if (on && !s.toon) {
      s.toon = buildToon(s);
      applyToon(s, true);
      const lv = s.laptop.visible; s.laptop.visible = true; s.hold = true; // compile with the laptop in, nothing drawn meanwhile
      await s.renderer.compileAsync(s.scene, s.camera).catch(() => {});
      s.laptop.visible = lv; s.hold = false;
      if (st !== s) return;
      if (!s.comic) applyToon(s, false); // switched back while compiling
    } else if (s.toon) applyToon(s, on);
    s.dirty = true; kick(s);
  }

  function showClass(s, on) { if (s.classIn !== on) { s.classIn = on; s.link.classList.toggle('is-in', on); } }

  function watch(s) {
    // Render only while the canvas is on screen.
    s.io = new IntersectionObserver((es) => {
      s.visible = es[es.length - 1].isIntersecting;
      s.link.classList.toggle('is-off', !s.visible); // pauses the star twinkle
      if (s.visible) { s.scrollDirty = true; kick(s); }
    });
    s.io.observe(s.link);
    const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); s.listeners.push([el, ev, fn, o]); };
    on(window, 'scroll', () => { s.scrollDirty = true; kick(s); }, { passive: true });
    on(window, 'resize', () => { s.scrollDirty = true; kick(s); }, { passive: true });
    // Hover, once seated: no wave; the head lifts and turns toward the reader and holds while the pointer is over it.
    on(s.link, 'pointerenter', () => { s.hovering = true; kick(s); });
    on(s.link, 'pointerleave', () => { s.hovering = false; kick(s); });
    if (!reduce) on(window, 'pointermove', (e) => { s.px = e.clientX; s.py = e.clientY; s.pMoved = true; }, { passive: true });
    on(document, 'comicchange', (e) => setComic(s, e.detail.on));
    // The dimension shift's 0.6 s transition (main.js): no frames meanwhile; the comic swap shows when it ends.
    on(document, 'dimshift', (e) => { s.paused = e.detail.active; if (!s.paused) { s.dirty = true; kick(s); } });
    if (document.documentElement.classList.contains('comic')) setComic(s, true); // switched before it loaded
    on(document, 'visibilitychange', () => {
      if (document.hidden) { if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; } else kick(s);
    });
  }

  function disposeScene(root) {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSkinnedMesh && o.skeleton && !o.userData.hull) o.skeleton.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        for (const key of Object.keys(m)) { const val = m[key]; if (val && val.isTexture) val.dispose(); }
        m.dispose();
      }
    });
  }
  function loseContext(gl) { try { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* ignore */ } }

  function destroy(s) {
    if (s.raf) cancelAnimationFrame(s.raf);
    if (s.io) s.io.disconnect();
    for (const [el, ev, fn, o] of s.listeners) el.removeEventListener(ev, fn, o);
    s.canvas.removeEventListener('webglcontextlost', s.onLost);
    if (s.toon) { // whichever set is not in the scene, and the hulls' materials
      for (const x of s.toon.swaps) for (const m of [].concat(x.o.material === x.toon ? x.orig : x.toon)) if (m !== s.glow) m.dispose();
      s.toon.grad.dispose();
    }
    disposeScene(s.scene);
    s.renderer.dispose();
    try { s.renderer.forceContextLoss(); } catch (e) { /* ignore */ }
    s.rail.remove();
  }

  function teardown() {
    building = 0; // a load still in flight is dropped when it lands
    if (st) { const s = st; st = null; destroy(s); }
  }

  new IntersectionObserver((es) => { const e = es[es.length - 1]; farPast = !e.isIntersecting && e.boundingClientRect.bottom < 0; update(); }, { rootMargin: '300% 0px' }).observe(section);
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(update, 150); });
  update();
}
