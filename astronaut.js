/* The floating astronaut beside Experience: the Act IV pose from Celestial Journey.
   Loaded on demand by main.js, on wide screens only. three.js comes from vendor/ through the import map in index.html.
   Pose, idle motion, camera and wave all come from assets/models/astronaut-pose.json (see the notes in that file's "about"). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODEL = 'assets/models/astronaut.glb';
const POSE = 'assets/models/astronaut-pose.json';
const JOURNEY = 'https://nc-celestial-journey.vercel.app';
const W_MAX = 340, ASPECT = 340 / 460;   // canvas size and shape
const MIN_ROOM = 320;                     // below this much free space to the right of the text, it is not shown
const DPR_MAX = 1.25;
const FAR_MS = 30000;                     // dispose after this long away from the section
const HOVER_GAP = 6000;                   // at most one hover wave per 6 s
const FULL_W = 1600, FULL_H = 1000;       // Celestial Journey's frame (aspect 1.6), cropped down to the astronaut

// The lights that reach the astronaut in Celestial Journey's Act IV, read live from the site (three r128, legacy light units).
// Its orange sun and hemisphere light are hidden in that act, so they are left out. Legacy lighting is pi times brighter than
// current three.js for the same number, hence the * PI below. To stay at two lights, key and travel are folded into one
// directional light with their combined strength and colour, aimed along the travel light (68% of the total), and the
// origin light (about 1.6% of the key) is dropped. The key light's visor highlight is put back as a glint on the head.
const LIGHTS = {
  ambient: [0x2a2740, 0.96],
  key: [0xdfe6ff, 0.55, [-6, 8, 10]],                   // direction the light comes from
  origin: [0xffb347, 1.375 * 0.0114, [-122, -6.5, 55]], // far point light at the origin: its legacy falloff there, as a direction
  travel: [0x9fb4ff, 1.588, [2, 3, 4], 40]              // point light that follows the astronaut
};

const DEV = /[?&]pose=1\b/.test(location.search); // dev only: exposes the scene for the pose tuner and measurements

// Facing. In Celestial Journey's Act IV the astronaut sits off to the side of the camera's wide frame (cropped down to it
// here), so its chest, which points along world +Z, is 29.1 deg away from the direction to the camera: it reads as turned
// to screen right, backpack showing. ASTRO_YAW turns the whole root about world Y: -29.1 deg to face the camera, then
// another -20 deg toward screen left (the text column). Measured with ?pose=1, which logs it again.
const ASTRO_YAW = -49.1 * Math.PI / 180;
const HEAD_LOOK = 0.5; // turn the head this fraction of the way from where it points toward the camera

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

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
    s.link.style.setProperty('--astro-w', g.w + 'px');
    s.link.style.setProperty('--astro-h', g.h + 'px');
    if (s.w !== g.w) {
      s.w = g.w;
      s.renderer.setPixelRatio(Math.min(DPR_MAX, window.devicePixelRatio || 1));
      s.renderer.setSize(g.w, g.h, false);
      s.dirty = true;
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
      const [pose, gltf] = await Promise.all([
        fetch(POSE).then((r) => (r.ok ? r.json() : Promise.reject(new Error('pose')))),
        loader.loadAsync(MODEL)
      ]);
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      await idle();
      if (id !== building) { disposeScene(gltf.scene); loseContext(gl); return; }
      s = makeScene(canvas, gl, pose, gltf);
      st = s;
      s.rail.hidden = true;
      timeline.appendChild(s.rail);
      place(g);
      // Get everything onto the GPU before the first frame, in small idle-time pieces: textures one at a time, then the
      // shaders compiled in parallel (KHR_parallel_shader_compile). A first render() with nothing compiled stalls for 0.5 s.
      for (const tex of s.textures) { await idle(); if (st !== s) return; s.renderer.initTexture(tex); }
      await idle();
      await s.renderer.compileAsync(s.scene, s.camera).catch(() => {});
      if (st !== s) return;
      s.rail.hidden = false;      // still at opacity 0: the first frame is drawn before it fades in
      draw(s, 0);
      await frame();
      if (st !== s) return;
      s.link.classList.add('is-in');
      watch(s);
      if (DEV) window.__astro = { s, THREE, draw: (t) => draw(s, t) };
    } catch (e) {
      // WebGL or the model failed: show nothing, log nothing.
      if (s) { if (st === s) st = null; destroy(s); } else loseContext(gl);
    } finally {
      if (id === building) building = 0;
    }
  }

  function makeScene(canvas, gl, pose, gltf) {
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
    astro.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ASTRO_YAW).multiply(new THREE.Quaternion().fromArray(M.quaternion));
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

    // The 18 posed bones: posed = rest x offset (Euler XYZ), relative to rest. The JSON's quaternion is that product, no drift.
    const posed = [];
    for (const [name, b] of Object.entries(pose.bones)) {
      const bone = bones[name];
      if (!bone) continue;
      const d = pose.idle.perBoneDrift.bones[name];
      posed.push({ bone, rest: new THREE.Quaternion().fromArray(b.restQuaternion), off: b.offsetEulerXYZ.slice(),
        q: new THREE.Quaternion().fromArray(b.quaternion), amp: d ? d.amplitude : 0, f: d ? d.frequency_rad_s : 0, ph: d ? d.phase_rad : 0 });
      bone.quaternion.fromArray(b.quaternion);
    }
    const posedByBone = new Map(posed.map((p) => [p.bone, p]));

    // Wave: the GLB's own "wave" clip (absolute local rotations), applied to the right arm only and blended in and out over
    // the posed arm, so the floating pose stays and the arm returns exactly to its posed rotation.
    const W = pose.wave, waveBones = [];
    const shoulder = bones.R_Clevicle43;
    if (W && W.quaternionTracks && shoulder) {
      shoulder.traverse((o) => {
        const tr = W.quaternionTracks[o.name];
        if (!o.isBone || !tr) return;
        waveBones.push({ bone: o, tr, rest: o.quaternion.clone(), p: posedByBone.get(o) || null });
      });
    }

    // Visor glint: the key light's highlight on the visor, which the single light no longer makes. One additive point in head
    // space (one tiny draw call, no lighting), placed by raycasting the original highlight pixel onto the visor.
    const head = bones.head42;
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

    // Lights: ambient + one directional (see LIGHTS).
    const L = LIGHTS, PI = Math.PI;
    scene.add(new THREE.AmbientLight(L.ambient[0], L.ambient[1] * PI));
    // r128 legacy point falloff is (1 - d/range)^2, nearly flat across the figure, so the travel light acts as a direction.
    const tv = L.travel, tvOff = new THREE.Vector3().fromArray(tv[2]);
    const iKey = L.key[1], iTv = tv[1] * Math.pow(1 - tvOff.length() / tv[3], 2);
    const dir = new THREE.Vector3().fromArray(L.key[2]).normalize().multiplyScalar(iKey).addScaledVector(tvOff.clone().normalize(), iTv); // for strength
    const col = new THREE.Color(L.key[0]).multiplyScalar(iKey).add(new THREE.Color(tv[0]).multiplyScalar(iTv)).multiplyScalar(1 / (iKey + iTv));
    const sun = new THREE.DirectionalLight(col, dir.length() * PI);
    // Aimed like the travel light, so its visor highlight lands where that light's did (the key light's is the glint above),
    // and turned with the body by ASTRO_YAW about the vertical, same height and strength, so the front is lit as before.
    sun.position.copy(astro.position).add(tvOff.clone().normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), ASTRO_YAW).multiplyScalar(10));
    sun.target = astro;
    scene.add(sun);

    // Camera: Celestial Journey's Act IV camera exactly, with the frame cropped (setViewOffset) to the astronaut.
    const C = pose.camera;
    const camera = new THREE.PerspectiveCamera(C.fov_deg, FULL_W / FULL_H, C.near, C.far);
    camera.position.fromArray(C.positionWorld); camera.up.fromArray(C.up); camera.lookAt(new THREE.Vector3().fromArray(C.targetWorld));
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true); camera.updateProjectionMatrix();

    // Head: in the float pose, turn the visor part of the way toward the camera. Worked out once as a world rotation, then
    // turned into a local one (neck space) that draw() puts on top of the posed head every frame.
    const headLook = new THREE.Quaternion();
    if (head && head.parent) {
      const hq = head.getWorldQuaternion(new THREE.Quaternion()), hp = head.getWorldPosition(new THREE.Vector3());
      const hf = new THREE.Vector3(0, 0, 1).applyQuaternion(hq);           // head-local +Z points out of the visor
      const toCam = camera.position.clone().sub(hp).normalize();
      const full = new THREE.Quaternion().setFromUnitVectors(hf, toCam);
      const Q = new THREE.Quaternion().slerp(full, HEAD_LOOK);
      const pq = head.parent.getWorldQuaternion(new THREE.Quaternion());
      headLook.copy(pq).invert().multiply(Q).multiply(pq);
      if (DEV) {
        const B = bones, flat = (v) => v.setY(0).normalize(), wp = (o) => o.getWorldPosition(new THREE.Vector3());
        const chest = wp(B.Spine_38), fwd = flat(chest.clone().sub(wp(B.bagPack76))), tc = flat(camera.position.clone().sub(chest));
        console.log('[astro] facing (with ASTRO_YAW ' + (ASTRO_YAW * 180 / Math.PI).toFixed(1) + ' deg): body', fwd.toArray().map((x) => x.toFixed(3)).join(','),
          ' to camera', tc.toArray().map((x) => x.toFixed(3)).join(','), ' angle', (Math.atan2(fwd.clone().cross(tc).y, fwd.dot(tc)) * 180 / Math.PI).toFixed(1) + ' deg',
          ' head to camera before look', (hf.angleTo(toCam) * 180 / Math.PI).toFixed(1) + ' deg');
      }
    }
    const v = new THREE.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      o.skeleton.update();
      const n = o.geometry.attributes.position.count;
      for (let i = 0; i < n; i += 3) {
        o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).project(camera);
        const x = (v.x + 1) / 2 * FULL_W, y = (1 - v.y) / 2 * FULL_H;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    });
    // Room around the posed figure for the tumble, the cursor tilt and the raised arm of the wave.
    const ch = Math.max((y1 - y0) * 1.38, (x1 - x0) * 1.38 / ASPECT), cw = ch * ASPECT;
    camera.setViewOffset(FULL_W, FULL_H, (x0 + x1) / 2 - cw / 2, (y0 + y1) / 2 - ch * 0.47, cw, ch);

    const rail = document.createElement('div');
    rail.className = 'astro-rail';
    const link = document.createElement('a');
    link.className = 'astro';
    link.href = JOURNEY; link.target = '_blank'; link.rel = 'noopener';
    link.setAttribute('aria-label', 'Open Celestial Journey, the 3D version of this portfolio');
    const cap = document.createElement('span');
    cap.className = 'link astro-cap'; cap.setAttribute('aria-hidden', 'true');
    cap.innerHTML = 'Take the long way<span class="arr">\u2197</span>';
    link.append(canvas, cap); rail.appendChild(link);

    const s = { bones, head, headLook, renderer, scene, camera, astro, astroY: M.position[1], tilt, tumble, model, posed, waveBones, rail, link, canvas, gl,
      idle: pose.idle, t0: performance.now(), w: 0, visible: false, raf: 0, io: null, wave: -1, lastWave: -Infinity, waveDue: false, seen: false,
      tx: 0, ty: 0, cx: 0, cy: 0, px: 0, py: 0, pMoved: false, waveDur: W && W.duration_s ? W.duration_s : 0, listeners: [],
      textures: [...textures], dirty: true, last: 0, loop: null };
    canvas.addEventListener('webglcontextlost', s.onLost = (e) => { e.preventDefault(); if (st === s) { st = null; destroy(s); } });
    return s;
  }

  const _e = new THREE.Euler(0, 0, 0, 'XYZ'), _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
  function sample(tr, t, out) {
    const ts = tr.times, qs = tr.quaternions, n = ts.length;
    if (t <= ts[0]) return out.fromArray(qs[0]);
    if (t >= ts[n - 1]) return out.fromArray(qs[n - 1]);
    let i = 1;
    while (ts[i] < t) i++;
    _qa.fromArray(qs[i - 1]); _qb.fromArray(qs[i]);
    return out.slerpQuaternions(_qa, _qb, (t - ts[i - 1]) / (ts[i] - ts[i - 1]));
  }

  // Pose for time t (seconds since load). Under reduced motion t stays 0 and nothing moves: the exact JSON pose.
  function draw(s, t) {
    const I = s.idle;
    const k = reduce ? 0 : smooth(0, 2.5, t); // idle eases in from the exact pose
    for (let i = 0; i < s.posed.length; i++) {
      const p = s.posed[i];
      if (!k) { p.bone.quaternion.copy(p.q); continue; }
      const d = Math.sin(t * p.f + p.ph) * p.amp * k;
      _e.set(p.off[0] + 0.4 * d, p.off[1] + 0.6 * d, p.off[2] + d);
      p.bone.quaternion.copy(p.rest).multiply(_q.setFromEuler(_e));
    }
    if (s.head) s.head.quaternion.premultiply(s.headLook);
    const R = I.rootTumble.axes;
    s.tumble.rotation.set(
      Math.sin(t * R.x.frequency_rad_s + R.x.phase_rad) * R.x.amplitude_rad * k,
      Math.sin(t * R.y.frequency_rad_s + R.y.phase_rad) * R.y.amplitude_rad * k,
      Math.sin(t * R.z.frequency_rad_s + R.z.phase_rad) * R.z.amplitude_rad * k);
    const B = I.rootBob;
    s.astro.position.y = s.astroY + Math.sin(t * B.frequency_rad_s + B.phase_rad) * B.amplitude * k;
    // cursor tilt (pointer position turned into -1..1 here, so at most one layout read per frame)
    if (!reduce) {
      if (s.pMoved) {
        s.pMoved = false;
        const r = s.canvas.getBoundingClientRect();
        s.tx = Math.max(-1, Math.min(1, (s.px - (r.left + r.width / 2)) / (window.innerWidth / 2)));
        s.ty = Math.max(-1, Math.min(1, (s.py - (r.top + r.height / 2)) / (window.innerHeight / 2)));
      }
      s.cx += (s.tx - s.cx) * 0.05; s.cy += (s.ty - s.cy) * 0.05;
      s.tilt.rotation.set(s.cy * 0.08, s.cx * 0.16, 0);
    }
    // wave
    if (s.wave >= 0) {
      const wt = t - s.wave, D = s.waveDur;
      if (wt >= D) {
        s.wave = -1;
        for (let i = 0; i < s.waveBones.length; i++) { const b = s.waveBones[i]; if (!b.p) b.bone.quaternion.copy(b.rest); }
      } else {
        const w = smooth(0, 0.35, wt) * (1 - smooth(D - 0.5, D, wt));
        for (let i = 0; i < s.waveBones.length; i++) {
          const b = s.waveBones[i];
          if (!b.p) b.bone.quaternion.copy(b.rest);
          b.bone.quaternion.slerp(sample(b.tr, wt, _qb), w);
        }
      }
    }
    s.renderer.render(s.scene, s.camera);
  }

  function wave(s) {
    if (reduce || !s.waveDur || s.wave >= 0) return;
    s.wave = (performance.now() - s.t0) / 1000;
    s.lastWave = performance.now();
    kick(s);
  }

  const idle = () => new Promise((r) => (window.requestIdleCallback ? window.requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 16)));
  const frame = () => new Promise((r) => requestAnimationFrame(r));

  // Render on demand. While anything is changing (idle easing in, a wave, the cursor tilt catching up, a resize) every
  // frame is drawn; once settled only the slow idle drift moves, so it drops to 30 fps. Off screen or in a hidden tab the
  // loop stops entirely. Under reduced motion nothing moves: one frame per change.
  function kick(s) {
    if (s.raf || !s.visible || document.hidden || st !== s) return;
    if (!s.loop) s.loop = (now) => {
      s.raf = 0;
      if (st !== s || !s.visible || document.hidden) return;
      if (reduce) { if (s.dirty) { s.dirty = false; draw(s, 0); } return; }
      if (s.waveDue) { s.waveDue = false; wave(s); }
      const t = (now - s.t0) / 1000;
      const busy = s.dirty || s.pMoved || s.wave >= 0 || t < 2.6 || Math.abs(s.tx - s.cx) + Math.abs(s.ty - s.cy) > 0.002;
      if (busy || now - s.last >= 30) { s.last = now; s.dirty = false; draw(s, t); }
      s.raf = requestAnimationFrame(s.loop);
    };
    s.raf = requestAnimationFrame(s.loop);
  }

  function watch(s) {
    // Render only while the canvas is on screen. The first time it is properly in view, wave once.
    s.io = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      s.visible = e.isIntersecting;
      if (s.visible && !s.seen && e.intersectionRatio >= 0.5) { s.seen = true; s.waveDue = true; }
      if (s.visible) kick(s);
    }, { threshold: [0, 0.5] });
    s.io.observe(s.link);
    const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); s.listeners.push([el, ev, fn, o]); };
    on(s.link, 'pointerenter', () => { if (performance.now() - s.lastWave >= HOVER_GAP) { s.waveDue = true; kick(s); } });
    if (!reduce) {
      on(window, 'pointermove', (e) => { s.px = e.clientX; s.py = e.clientY; s.pMoved = true; }, { passive: true });
    }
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
