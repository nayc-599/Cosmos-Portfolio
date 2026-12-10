/* Pose tuner for the Experience astronaut. Dev only: astronaut.js imports this module only when the URL has ?pose=1.
   Sliders for the facing (ASTRO_YAW), the float head look, every bone of the seated pose and of the wave, and a scrub for
   the scroll progress. "Copy JSON" copies the result, ready to paste into assets/models/astronaut-pose.json. */
export default function tuner({ s, THREE, setYaw, setHeadLook, kick }) {
  const D = Math.PI / 180, r5 = (a) => a.map((x) => +x.toFixed(5));
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;width:300px;max-height:80vh;overflow:auto;padding:10px 12px;' +
    'background:rgba(14,16,22,.94);color:#ECEAE4;font:12px/1.35 system-ui,sans-serif;border:1px solid #333;border-radius:8px';
  box.innerHTML = '<b>Astronaut pose</b> <span style="opacity:.6">(?pose=1)</span>';
  document.body.appendChild(box);

  const row = (parent, label, min, max, step, value, fn) => {
    const l = document.createElement('label');
    l.style.cssText = 'display:grid;grid-template-columns:86px 1fr 44px;gap:6px;align-items:center;margin:3px 0';
    const i = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value });
    const o = document.createElement('output'); o.textContent = (+value).toFixed(step < 1 ? 3 : 0);
    i.addEventListener('input', () => { o.textContent = (+i.value).toFixed(step < 1 ? 3 : 0); fn(+i.value); kick(); });
    l.append(label, i, o); parent.appendChild(l);
    return i;
  };
  const group = (title, open) => { const d = document.createElement('details'); d.open = !!open; d.innerHTML = '<summary style="cursor:pointer;margin-top:6px">' + title + '</summary>'; box.appendChild(d); return d; };

  // Progress
  const g0 = group('Scroll progress', true);
  const follow = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true });
  const fl = document.createElement('label'); fl.append(follow, ' follow the page scroll'); g0.appendChild(fl);
  const scrub = row(g0, 'p', 0, 1, 0.001, s.p, (v) => { follow.checked = false; s.pOverride = v; });
  follow.addEventListener('change', () => { s.pOverride = follow.checked ? null : +scrub.value; kick(); });

  // Facing and head look
  const g1 = group('Facing and head', true);
  let yawDeg = +(s.yaw / D).toFixed(1), look = s.headLookFrac;
  row(g1, 'ASTRO_YAW', -180, 180, 0.1, yawDeg, (v) => { yawDeg = v; setYaw(v * D); });
  row(g1, 'head look', 0, 1, 0.01, look, (v) => { look = v; setHeadLook(v); });

  // Bones: Euler XYZ offsets (degrees) on top of the stored quaternions, in each bone's own space.
  const tuned = { seat: {}, wave: {} };
  const bonesOf = (key) => s.posed.filter((e) => e[key]);
  for (const [key, title] of [['seat', 'Seated pose'], ['wave', 'Wave (near arm)']]) {
    const g = group(title);
    for (const e of bonesOf(key)) {
      const base = e[key].clone(), off = [0, 0, 0];
      const apply = () => { e[key].copy(base).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(off[0] * D, off[1] * D, off[2] * D, 'XYZ'))); };
      const sub = document.createElement('div'); sub.innerHTML = '<div style="margin-top:6px;opacity:.75">' + e.name + '</div>'; g.appendChild(sub);
      ['x', 'y', 'z'].forEach((ax, i) => row(sub, ax + ' (deg)', -90, 90, 1, 0, (v) => { off[i] = v; apply(); }));
      tuned[key][e.name] = e[key];
    }
  }

  // Copy JSON
  const btn = Object.assign(document.createElement('button'), { textContent: 'Copy JSON' });
  btn.style.cssText = 'margin-top:10px;padding:5px 10px;background:#F2B866;color:#111;border:0;border-radius:4px;cursor:pointer';
  const note = document.createElement('div'); note.style.cssText = 'margin-top:6px;opacity:.7';
  btn.addEventListener('click', async () => {
    const out = { ASTRO_YAW_deg: yawDeg, HEAD_LOOK: look, seated: { bones: {} }, wave: { bones: {} } };
    for (const [n, q] of Object.entries(tuned.seat)) out.seated.bones[n] = r5(q.toArray());
    for (const [n, q] of Object.entries(tuned.wave)) out.wave.bones[n] = r5(q.toArray());
    const text = JSON.stringify(out, null, 1);
    try { await navigator.clipboard.writeText(text); note.textContent = 'Copied. Paste the bones into astronaut-pose.json, and the yaw and head look into astronaut.js.'; }
    catch (err) { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'width:100%;height:120px'; note.replaceChildren(ta); ta.select(); }
  });
  box.append(btn, note);
}
