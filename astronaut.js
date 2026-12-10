/* The floating astronaut beside Experience. It starts in Celestial Journey's Act IV float pose, turned to the reader and
   waving, and as Experience scrolls by it settles into a seated pose working on a laptop. Scrolling back reverses it.
   Loaded on demand by main.js, on wide screens only. three.js comes from vendor/ through the import map in index.html.
   Poses, camera and crop come from assets/models/astronaut-pose.json, the wave from astronaut-wave.json (Celestial Journey's
   own clip). With ?pose=1, astro-tuner.js adds a pose panel. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODEL = 'assets/models/astronaut.glb';
const POSE = 'assets/models/astronaut-pose.json';
const WAVE = 'assets/models/astronaut-wave.json'; // Celestial Journey's own wave clip (right arm), fetched with the model
const JOURNEY = 'https://nc-celestial-journey.vercel.app';
const W_MAX = 340, ASPECT = 340 / 460;   // canvas size and shape
const MIN_ROOM = 320;                     // below this much free space to the right of the text, it is not shown
const RAIL_LIFT = 0.32;                   // the rail starts this many canvas heights above the timeline: the helmet's top
                                          // then lines up with the top of the "Experience" heading at p = 0
const DPR_MAX = 1.25;
const FAR_MS = 30000;                     // dispose after this long away from the section
const FULL_W = 1600, FULL_H = 1000;       // Celestial Journey's frame (aspect 1.6), cropped down to the astronaut

// Nothing is shown until the whole drawn body (pose.boxes, helmet top to boots) is inside the viewport with EDGE px to spare.
// Scroll progress p then restarts: 0 at the moment it became fully visible, 1 a further 70% of the viewport later.
const EDGE = 16;
const P_SPAN = 0.7, P_EASE = 0.12;
// Timeline along p: the greeting wave alone to 0.25, the wave fading out and the arm coming down 0.25-0.45, the blend into
// the relaxed seated pose 0.35-0.92, the laptop fading in 0.7-0.95.
const P_WAVE = [0.25, 0.45], P_SEAT = [0.35, 0.92], P_LAP = [0.7, 0.95];
const TYPE_DEG = 2;                       // forearm typing, once seated
const BREATH_DEG = 0.5, BREATH_S = 4;     // chest: 1 deg in all, over 4 s
const LIFT_S = 1.5;                       // idle head lift (8 deg toward the reader, pose.seated.headUp), ease in-out
const HOVER_EASE = 0.12;                  // hover: head lifts and turns toward the reader (headHover) and holds; typing pauses
const CAP_GAP = 16;                       // caption: this far below the seated astronaut's lowest point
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
const ASTRO_YAW = -64.1 * Math.PI / 180;
const HEAD_LOOK = 0.5; // float pose: turn the head this fraction of the way from where it points toward the camera

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const Y_AXIS = new THREE.Vector3(0, 1, 0);

export function mountAstronaut({ section, timeline, room, reduce }) {
  let near = false, fits = false, st = null, building = 0, farTimer = 0;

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
    const active = near && fits;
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
    if (s.w !== g.w) {
      s.w = g.w;
      s.renderer.setPixelRatio(Math.min(DPR_MAX, window.devicePixelRatio || 1));
      s.renderer.setSize(g.w, g.h, false);
      s.bobAmp = BOB_PX * s.worldPerFramePx * s.frameH / g.h; // px on screen to world units at the astronaut
      s.dirty = true; s.scrollDirty = true;
      kick(s);
    }
  }

  async function build() {
    const id = ++building;
    const g = geom();
    if (!g) { building = 0; return; }
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, stencil: false, depth: true, powerPreference: 'low-power' });
    if (!gl) { building = 0; return; }
    let s = null;
    try {
      if (MeshoptDecoder.useWorkers) MeshoptDecoder.useWorkers(1); // decode the geometry off the main thread
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(u))));
      const [pose, wave, gltf] = await Promise.all([json(POSE), json(WAVE), loader.loadAsync(MODEL)]);
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      await idle();
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      s = makeScene(canvas, gl, pose, wave, gltf);
      st = s;
      s.rail.hidden = true;
      timeline.appendChild(s.rail);
      place(g);
      // Get everything onto the GPU before the first frame, in small idle-time pieces: textures one at a time, then the
      // shaders compiled in parallel (KHR_parallel_shader_compile). A first render() with nothing compiled stalls for 0.5 s.
      // The laptop is briefly made visible so its shaders are compiled too.
      for (const tex of s.textures) { await idle(); if (st !== s) return; s.renderer.initTexture(tex); }
      await idle();
      s.laptop.visible = true;
      await s.renderer.compileAsync(s.scene, s.camera).catch(() => {});
      if (st !== s) return;
      s.rail.hidden = false;      // still at opacity 0: the first frame is drawn before it fades in
      readProgress(s); s.p = s.pt;
      draw(s, 0);
      await frame();
      if (st !== s) return;
      watch(s); // the loop fades it in (is-in) once the whole body is on screen
      s.scrollDirty = true; kick(s);
      if (DEV) {
        window.__astro = { s, THREE, draw: (t) => draw(s, t) };
        import('./astro-tuner.js').then((m) => m.default({ s, THREE, pose, setYaw: (r) => setYaw(s, r), setHeadLook: (f) => setHeadLook(s, f), kick: () => { s.dirty = true; kick(s); } }));
      }
    } catch (e) {
      // WebGL or the model failed: show nothing, log nothing.
      if (s) { if (st === s) st = null; destroy(s); } else loseContext(gl);
    } finally {
      if (id === building) building = 0;
    }
  }

  function makeScene(canvas, gl, pose, wave, gltf) {
    THREE.ColorManagement.enabled = false;  // Celestial Journey (r128) treats colours as linear
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false, powerPreference: 'low-power' });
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
        seat: SE.bones[name] ? new THREE.Quaternion().fromArray(SE.bones[name]) : null,
        typeAxis: SE.typingAxes[name] ? new THREE.Vector3().fromArray(SE.typingAxes[name]).normalize() : null };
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

    // Laptop: boxes on the hip bone, resting on the thighs, so it moves with the body. Screen hinged open 110 deg, its glowing
    // face toward the astronaut and its back to the reader. Fades and scales in near the end of the scroll.
    const LP = SE.laptop, grey = new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.55, metalness: 0.3, transparent: true, opacity: 0 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, emissive: 0xf2b866, emissiveIntensity: 0.35, transparent: true, opacity: 0 });
    const laptop = new THREE.Group(), hinge = new THREE.Group();
    const TH = LP.baseThickness || 0.035;
    const lapBase = new THREE.Mesh(new THREE.BoxGeometry(1, TH, 0.68), grey);
    const lapScreen = new THREE.Mesh(new THREE.BoxGeometry(1, 0.64, 0.025), [grey, grey, grey, grey, grey, glow]); // -z face glows
    hinge.position.set(0, TH / 2, 0.34); hinge.rotation.x = 20 * Math.PI / 180; // 90 + 20 = 110 deg open, leaning away
    lapScreen.position.y = 0.32; hinge.add(lapScreen); laptop.add(lapBase, hinge);
    laptop.position.fromArray(LP.position); laptop.quaternion.fromArray(LP.quaternion);
    laptop.visible = false;
    if (bones[LP.parent]) bones[LP.parent].add(laptop);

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
    link.append(canvas, cap); rail.appendChild(link);

    const chest = bones.Spine_38 || null;
    const s = { bones, head, headE, headLook: new THREE.Quaternion(), headUp: new THREE.Quaternion().fromArray(SE.headUp),
      headHover: new THREE.Quaternion().fromArray(SE.headHover || SE.headUp), chest, chestRest: chest ? chest.quaternion.clone() : null,
      breathAxis: new THREE.Vector3().fromArray(SE.breathAxis || [1, 0, 0]).normalize(), boxes: pose.boxes, renderer, scene, camera,
      astro, astroPos: astro.position.clone(), shift: new THREE.Vector3().fromArray(SE.rootShift).multiplyScalar(0.5), tilt, tumble, model,
      posed, byName, waveTracks, waveFps: wave.fps, waveDur: wave.duration_s, laptop, lapScale: LP.scale, lapMats: [grey, glow],
      sun, sunDir: tvOff.clone().normalize(), yaw: 0, worldPerFramePx, frameH: fr[3], bobAmp: 0,
      rail, link, canvas, gl, t0: performance.now(), w: 0, visible: false, raf: 0, io: null, listeners: [],
      p: 0, pt: 0, pOverride: null, scrollDirty: true, shown: false, classIn: false, anchor: 0, above: false, restart: true, waveT0: 0,
      hovering: false, hw: 0, lift: -1, nextLift: 9 + Math.random() * 3,
      tx: 0, ty: 0, cx: 0, cy: 0, px: 0, py: 0, pMoved: false, textures: [...textures], dirty: true, last: 0, loop: null };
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
    if (DEV) {
      const B = s.bones, flat = (v) => v.setY(0).normalize(), wp = (o) => o.getWorldPosition(new THREE.Vector3());
      const chest = wp(B.Spine_38), fwd = flat(chest.clone().sub(wp(B.bagPack76))), tc = flat(s.camera.position.clone().sub(chest));
      console.log('[astro] facing (yaw ' + (s.yaw * 180 / Math.PI).toFixed(1) + ' deg): body', fwd.toArray().map((x) => x.toFixed(3)).join(','),
        ' to camera', tc.toArray().map((x) => x.toFixed(3)).join(','), ' angle', (Math.atan2(fwd.clone().cross(tc).y, fwd.dot(tc)) * 180 / Math.PI).toFixed(1) + ' deg',
        ' head to camera before look', (hf.angleTo(toCam) * 180 / Math.PI).toFixed(1) + ' deg');
    }
    s.dirty = true;
  }

  // One layout read per frame at most, and only after a scroll or resize. Shown only while the whole body is on screen
  // (EDGE px margin). Appearing from below (scrolling down) restarts p at 0, so the greeting plays from the start; appearing
  // from above (scrolling back up from further down the page) comes in at p = 1, so the way back up plays it in reverse.
  // Scrolling back up until the boots leave the bottom edge hides it again, and the greeting replays next time.
  function readProgress(s) {
    const vh = window.innerHeight || 1, y = window.scrollY, r = s.canvas.getBoundingClientRect();
    const b = s.boxes[s.shown && s.p >= 0.5 ? 'seated' : 'float'];
    const top = r.top + b[1] * r.height, bottom = r.top + b[3] * r.height;
    const above = top < EDGE, below = bottom > vh - EDGE;
    if (!s.shown) {
      if (above || below || r.width === 0) { s.above = above; return; }
      s.shown = true; s.restart = true;
      const p0 = reduce || s.above ? 1 : 0;
      s.anchor = y - p0 * vh * P_SPAN; s.p = s.pt = p0;
    } else if (below && y < s.anchor + 1) { s.shown = false; s.above = false; return; }
    s.pt = reduce ? 1 : clamp01((y - s.anchor) / (vh * P_SPAN));
  }

  const _e = new THREE.Euler(0, 0, 0, 'XYZ'), _q = new THREE.Quaternion(), _qk = [0, 0, 0, 1];
  const TAU = Math.PI * 2, D2R = Math.PI / 180;

  // Pose for time t (seconds since load) and the smoothed progress s.p. Everything is a function of p (and t for the idle
  // motions), so scrolling back up plays it all in reverse, the wave included. Reduced motion: seated, still.
  function draw(s, t) {
    const p = s.pOverride != null ? s.pOverride : reduce ? 1 : s.p;
    const k = reduce ? 0 : smooth(0, 2.5, t);       // idle eases in from the exact pose
    const e = smooth(P_SEAT[0], P_SEAT[1], p);      // float -> relaxed seated, ease in-out
    const settled = reduce ? 0 : smooth(0.9, 1, p); // seated idle: typing, breathing, head lifts
    const drift = k * (1 - 0.85 * e);

    // The greeting: Celestial Journey's wave clip from the moment it appeared, fading out (the arm coming down) over P_WAVE.
    const WD = s.waveDur;
    const waveW = reduce ? 0 : 1 - smooth(P_WAVE[0], P_WAVE[1], p);
    const waveT = ((t - s.waveT0) % WD + WD) % WD;

    // Hover, once seated: the head lifts and turns toward the reader and holds; typing pauses.
    const hoverOn = s.hovering && p >= 0.98 && !reduce ? 1 : 0;
    s.hw += (hoverOn - s.hw) * HOVER_EASE; if (Math.abs(hoverOn - s.hw) < 0.002) s.hw = hoverOn;
    s.hwBusy = s.hw !== hoverOn;
    const hw = s.hw * settled, typing = settled * (1 - s.hw);

    // Head lift toward the reader every 8-12 s, ease in-out over LIFT_S, once seated (not while hovering).
    let liftW = 0;
    if (settled > 0 && !s.hovering) {
      if (s.lift < 0 && t >= s.nextLift) s.lift = t;
      if (s.lift >= 0) {
        const lt = t - s.lift;
        if (lt > LIFT_S) { s.lift = -1; s.nextLift = t + 8 + Math.random() * 4; } else liftW = 0.5 - 0.5 * Math.cos(TAU * lt / LIFT_S);
      }
    } else { s.lift = -1; if (s.nextLift < t + 3) s.nextLift = t + 3 + Math.random() * 4; }

    for (let i = 0; i < s.posed.length; i++) {
      const b = s.posed[i], q = b.bone.quaternion;
      if (drift) {
        const d = Math.sin(t * b.f + b.ph) * b.amp * drift;
        _e.set(b.off[0] + 0.4 * d, b.off[1] + 0.6 * d, b.off[2] + d);
        q.copy(b.rest).multiply(_q.setFromEuler(_e));
      } else q.copy(b.q);
      if (b === s.headE) q.premultiply(s.headLook);
      if (b.seat && e > 0) q.slerp(b.seat, e);
      if (b.typeAxis && typing > 0) q.premultiply(_q.setFromAxisAngle(b.typeAxis, TYPE_DEG * D2R * typing * Math.sin(t * (b.name[0] === 'L' ? 10.7 : 13.1) + (b.name[0] === 'L' ? 0 : 1.9))));
      if (b === s.headE && liftW > 0) q.slerp(s.headUp, liftW * settled);
      if (b === s.headE && hw > 0) q.slerp(s.headHover, hw);
    }
    // Breathing: the chest rocks 1 deg over 4 s, once seated.
    if (s.chest) {
      s.chest.quaternion.copy(s.chestRest);
      if (settled > 0 && k > 0) s.chest.quaternion.premultiply(_q.setFromAxisAngle(s.breathAxis, BREATH_DEG * D2R * settled * k * Math.sin(TAU * t / BREATH_S)));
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

    // Laptop
    const lw = reduce ? 1 : smooth(P_LAP[0], P_LAP[1], p);
    s.laptop.visible = lw > 0.001;
    if (s.laptop.visible) {
      s.laptop.scale.setScalar(s.lapScale * (0.6 + 0.4 * lw));
      s.lapMats[0].opacity = s.lapMats[1].opacity = lw;
    }

    // Root: a small shift to keep the seated figure centred, the bob and the sway.
    s.astro.position.copy(s.astroPos).addScaledVector(s.shift, e);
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
    s.renderer.render(s.scene, s.camera);
    s.waving = waveW > 0.001;
  }

  const idle = () => new Promise((r) => (window.requestIdleCallback ? window.requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 16)));
  const frame = () => new Promise((r) => requestAnimationFrame(r));

  // Render on demand. While anything is changing (scroll progress catching up, a wave, a head lift, the idle easing in, the
  // cursor tilt) every frame is drawn; once settled only slow motions are left (bob, drift, typing), so it drops to 30 fps.
  // Off screen or in a hidden tab the loop stops entirely. Under reduced motion: one frame per change.
  function kick(s) {
    if (s.raf || !s.visible || document.hidden || st !== s) return;
    if (!s.loop) s.loop = (now) => {
      s.raf = 0;
      if (st !== s || !s.visible || document.hidden) return;
      if (s.scrollDirty) { s.scrollDirty = false; readProgress(s); }
      // Hidden (not fully on screen): nothing runs; the last frame stays on the canvas while it fades out.
      if (!s.shown && s.pOverride == null) { showClass(s, false); return; } // (the dev tuner's scrub still draws)
      const t = (now - s.t0) / 1000;
      if (s.restart) { s.restart = false; s.waveT0 = t; s.dirty = true; }
      if (reduce) { if (s.dirty) { s.dirty = false; draw(s, 0); } showClass(s, true); return; }
      const moving = Math.abs(s.pt - s.p) > 0.0005;
      s.p = moving ? s.p + (s.pt - s.p) * P_EASE : s.pt;
      const busy = moving || s.dirty || s.pMoved || s.waving || s.lift >= 0 || s.hwBusy || t < 2.6 || Math.abs(s.tx - s.cx) + Math.abs(s.ty - s.cy) > 0.002;
      if (busy || now - s.last >= 30) { s.last = now; s.dirty = false; draw(s, t); }
      showClass(s, true); // after the first frame at the new p is on the canvas
      s.raf = requestAnimationFrame(s.loop);
    };
    s.raf = requestAnimationFrame(s.loop);
  }

  function showClass(s, on) { if (s.classIn !== on) { s.classIn = on; s.link.classList.toggle('is-in', on); } }

  function watch(s) {
    // Render only while the canvas is on screen.
    s.io = new IntersectionObserver((es) => {
      s.visible = es[es.length - 1].isIntersecting;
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
    on(document, 'visibilitychange', () => {
      if (document.hidden) { if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0; } else kick(s);
    });
  }

  function disposeScene(root) {
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();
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
    disposeScene(s.scene);
    s.renderer.dispose();
    try { s.renderer.forceContextLoss(); } catch (e) { /* ignore */ }
    s.rail.remove();
  }

  function teardown() {
    building = 0; // a load still in flight is dropped when it lands
    if (st) { const s = st; st = null; destroy(s); }
  }

  new IntersectionObserver((es) => { near = es[es.length - 1].isIntersecting; update(); }, { rootMargin: '800px 0px' }).observe(section);
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(update, 150); });
  update();
}
