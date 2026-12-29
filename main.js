/* Nay Chi Moe Htet, portfolio. Plain JavaScript, no libraries (astronaut.js, loaded on demand on wide screens, uses three.js from vendor/). */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const AMBER = '#F2B866';
  const IDS = ['intro', 'about', 'education', 'experience', 'projects', 'awards', 'skills', 'contact'];
  const LABELS = ['Intro', 'About', 'Education', 'Experience', 'Projects', 'Awards', 'Skills', 'Contact'];

  // About: the facts beside the story, each a label above a value. Edit here (NOW especially), and the copy in index.html.
  const ABOUT_FACTS = [
    { label: 'Now', value: "Finishing Pulse's fall detection" },
    { label: 'Focus', value: 'Computer vision, interpretable ML' },
    { label: 'Off the clock', value: 'Photography, swimming, travel' },
    { label: 'On repeat', value: 'The 1975, Fly by Midnight' }
  ];

  // links: up to two per project, shown side by side. External (http) links and newTab: true open in a new tab with ↗.
  // image: optional screenshot shown over the drawn star plate (the plate shows if it fails to load). width/height are its pixel size.
  const PROJECTS = [
    { title: 'Pulse', plate: 'pulse', date: 'Mar 2026 to now', sub: '2026 to now, PyTorch and rPPG',
      desc: 'Contactless patient monitoring with computer vision: pose estimation, facial-expression analysis and rPPG heart-rate estimation on a Raspberry Pi camera, with real-time alerts.',
      stack: 'PyTorch, computer vision, pose estimation, rPPG, Raspberry Pi', resultLabel: 'Detection live by', result: 'Week 9',
      links: [{ label: 'Visit the Pulse website', href: 'https://pulse-monashdeepneuron.vercel.app' }],
      image: { src: 'assets/screenshots/pulse.webp', width: 1600, height: 876, alt: 'Pulse ward view: four bed tiles, with a live camera feed, pain score and a check alarm for Bed 01' } },
    { title: 'Interpretable Gait Assessment', plate: 'gait', date: 'Jul to Nov 2026', sub: 'Jul to Nov 2026, XGBoost and SHAP',
      desc: 'Benchmarks an interpretable XGBoost model on 27 kinematic features against a 1D-CNN on raw pose windows, with person-wise cross-validation and SHAP explanations.',
      stack: 'Python, PyTorch, XGBoost, SHAP', resultLabel: 'Macro-F1', result: '0.502 to 0.584',
      links: [{ label: 'Read report', href: 'assets/gait-study-report.pdf', newTab: true }],
      image: { src: 'assets/screenshots/research-design.webp', width: 1477, height: 812, alt: 'Research design: pose keypoints split into seven-frame windows feed a 1D-CNN and an XGBoost model with SHAP, scored by macro-F1 over five person-wise folds' } },
    { title: 'Step Flow', plate: 'step', date: 'Mar 2026, UniHack First Timer Prize', sub: 'Mar 2026, LangChain and ChromaDB',
      desc: 'A RAG study planner: notes are embedded into ChromaDB and turned into quiz questions by Llama 3, while a Q-learning agent schedules spaced-repetition reviews.',
      stack: 'LangChain, ChromaDB, Llama 3 (Ollama), PostgreSQL, Q-learning', resultLabel: 'Questions per topic', result: '20+',
      links: [{ label: 'View code', href: 'https://github.com/nayc-599/stepflow' }, { label: 'Devpost', href: 'https://devpost.com/software/stepflow' }],
      image: { src: 'assets/screenshots/stepflow-main.webp', width: 1600, height: 945, alt: "Step Flow's weekly planner: a pixel-art panel with a column for each day and buttons to add tasks and confirm the plan" } },
    { title: 'Multilingual Healthcare Reviews', plate: 'reviews', date: 'Jan 2026', sub: 'Jan 2026, Hugging Face and LDA',
      desc: 'An NLP pipeline over 70,000+ Russian patient reviews: DistilBART summarisation, Helsinki-NLP translation and LDA topic modelling, surfaced in a Tableau dashboard.',
      stack: 'Hugging Face Transformers, DistilBART, Helsinki-NLP, LDA, Tableau', resultLabel: 'Pain points found', result: '30+ across 10 themes',
      links: [{ label: 'Open dashboard', href: 'https://public.tableau.com/app/profile/nay.c4691/viz/RussianHealthcareReviewsDashboard/HealthcareReviewsAnalysis' },
        { label: 'View code', href: 'https://github.com/nayc-599/Multilingual-Healthcare-Review-Dashboard' }],
      image: { src: 'assets/screenshots/healthcare-dashboard.webp', width: 1600, height: 1290, alt: 'Healthcare reviews dashboard: review totals, a bubble chart of patient themes, review counts and sentiment by topic' } }
  ];
  const N = PROJECTS.length;

  // CV links stay hidden (index.html) until assets/cv.json says the PDF is there: {"available": true}
  const cvLinks = Array.from(document.querySelectorAll('.cv-link'));
  if (cvLinks.length && window.fetch) fetch('assets/cv.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { if (j && j.available === true) cvLinks.forEach((a) => { a.hidden = false; }); }).catch(() => {});

  // Phone menu (the header nav is hidden under 861px): opens over the page, which stops scrolling behind it; focus moves to
  // the first link and comes back to the button on close (button, Escape, a link, or the window growing past 860px).
  const menuBtn = $('#menu-btn'), menu = $('#menu');
  function setMenu(open) {
    if (!menuBtn || open === menu.classList.contains('is-open')) return;
    menu.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.textContent = open ? 'Close' : 'Menu';
    document.documentElement.classList.toggle('menu-open', open);
    $$('main, .site-footer, .brand').forEach((el) => { el.inert = open; });
    if (open) $('a', menu).focus({ preventScroll: true }); else menuBtn.focus({ preventScroll: true });
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
    // A link: close, let the page go to the section, then put focus back on the button (the jump itself takes focus).
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) { setMenu(false); requestAnimationFrame(() => menuBtn.focus({ preventScroll: true })); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) setMenu(false); });
    window.addEventListener('resize', () => { if (window.innerWidth > 860) setMenu(false); });
  }

  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const live = !reduce;
  // Name glitch (styles.css): once per page load, 0.3 s after the hero name is first on screen, with the fonts in so the
  // cyan and magenta copies line up with the name.
  const nameEl = $('.name');
  if (nameEl && !reduce && 'IntersectionObserver' in window) {
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      const io = new IntersectionObserver((es) => {
        if (!es[es.length - 1].isIntersecting) return;
        io.disconnect(); setTimeout(() => nameEl.classList.add('is-glitch'), 300);
      });
      io.observe(nameEl);
    });
  }
  // The carousel pins (scroll turns it) only where motion is fine and the screen is tall enough for a panel and the line;
  // on short screens (phone landscape) it sits in the page and the arrows, swipes and drags turn it.
  const SHORT = 520;
  let pinCar = false;
  const page = $('#page');
  let vh = window.innerHeight || 900;
  let active = -1, idx = -1, hover = -1, pos = 0;

  /* ---------- Project star plates (drawn from what each project does) ---------- */
  function plates() {
    const f = (n) => n.toFixed(1);
    const c = (x, y, r) => 'M' + f(x - r) + ',' + f(y) + 'a' + r + ',' + r + ' 0 1,0 ' + (2 * r) + ',0a' + r + ',' + r + ' 0 1,0 ' + (-2 * r) + ',0';
    const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const bg = (seed) => { const r = rng(seed); let d = ''; for (let i = 0; i < 28; i++) d += c(r() * 560, r() * 350, +(0.5 + r() * 0.7).toFixed(2)); return d; };
    const E = '';
    const out = {};
    const J = [[280, 108], [245, 112], [315, 112], [226, 162], [214, 208], [340, 152], [258, 202], [302, 202], [250, 262], [246, 318], [312, 260], [322, 316]];
    out.pulse = { bg: bg(3), faint: E, thin: 'M196,48 h-14 v14 M364,48 h14 v14 M196,334 h-14 v-14 M364,334 h14 v-14',
      line: 'M280,73 L280,108 M245,112 L315,112 M245,112 L226,162 L214,208 M315,112 L340,152 L362,110 M245,112 L258,202 M315,112 L302,202 M258,202 L302,202 M258,202 L250,262 L246,318 M302,202 L312,260 L322,316' + c(280, 64, 9),
      accentLine: E, pts: J.map((p) => c(p[0], p[1], 2.4)).join(''), glow: c(362, 110, 10), accent: c(362, 110, 3.6), label: 'Pulse, pose keypoints' };
    const q = (t) => [(1 - t) * (1 - t) * 30 + 2 * (1 - t) * t * 200 + t * t * 540, (1 - t) * (1 - t) * 300 + 2 * (1 - t) * t * 60 + t * t * 90];
    const head = q(0.78);
    out.step = { bg: bg(5), faint: 'M30,300 Q200,60 540,90', thin: E, line: E,
      accentLine: 'M' + f(head[0] - 3) + ',' + f(head[1] + 2) + ' L' + f(head[0] - 40) + ',' + f(head[1] + 18) + ' M' + f(head[0] - 2) + ',' + f(head[1] + 5) + ' L' + f(head[0] - 30) + ',' + f(head[1] + 30),
      pts: [0.02, 0.06, 0.12, 0.21, 0.34, 0.52].map(q).map((p) => c(p[0], p[1], 2.4)).join(''), glow: c(head[0], head[1], 10), accent: c(head[0], head[1], 3.8), label: 'Step Flow, reviews spreading out' };
    out.gait = { bg: bg(7), faint: 'M20,190 H540', thin: E,
      line: 'M30,190 C80,90 130,90 180,190 S280,290 330,190 S430,90 480,190 S530,270 545,240',
      accentLine: E, pts: [[105, 115], [255, 265], [180, 190], [330, 190], [480, 190]].map((p) => c(p[0], p[1], 2.4)).join(''), glow: c(405, 115, 10), accent: c(405, 115, 3.6), label: 'Gait, knee angle over a stride' };
    {
      const r = rng(17); let pts = ''; let acc = ''; let ring = '';
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2 - 0.4; const cx = 280 + Math.cos(a) * 190, cy = 175 + Math.sin(a) * 105;
        ring += (k === 0 ? 'M' : 'L') + f(cx) + ',' + f(cy);
        for (let i = 0; i < 6; i++) { const d = c(cx + (r() - 0.5) * 34, cy + (r() - 0.5) * 26, +(1.2 + r() * 1.2).toFixed(2)); if (k === 3) acc += d; else pts += d; }
      }
      const a3 = 3 / 10 * Math.PI * 2 - 0.4;
      out.reviews = { bg: bg(19), faint: ring + 'Z', thin: E, line: E, accentLine: E, pts: pts, glow: c(280 + Math.cos(a3) * 190, 175 + Math.sin(a3) * 105, 26), accent: acc, label: 'Reviews, 10 themes' };
    }
    return out;
  }

  /* ---------- Build the carousel panels and timeline stars ---------- */
  const PL = plates();
  const panelsEl = $('#panels');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  PROJECTS.forEach((p, i) => {
    const pl = PL[p.plate];
    const el = document.createElement('article');
    el.className = 'panel';
    el.id = 'pp-' + i;
    const plate = '<div class="plate"><svg viewBox="0 0 560 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<path d="' + pl.bg + '" fill="rgba(236,234,228,0.4)"/>' +
      '<path d="' + pl.faint + '" fill="none" stroke="rgba(236,234,228,0.18)" stroke-dasharray="2 6" stroke-linecap="round"/>' +
      '<path d="' + pl.thin + '" fill="none" stroke="rgba(236,234,228,0.35)"/>' +
      '<path d="' + pl.line + '" fill="none" stroke="rgba(236,234,228,0.5)" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + pl.accentLine + '" fill="none" stroke="#F1E9D8" stroke-opacity="0.7" stroke-width="1.1" stroke-linecap="round"/>' +
      '<path d="' + pl.pts + '" fill="#ECEAE4" fill-opacity="0.85"/>' +
      '<path d="' + pl.glow + '" fill="#F1E9D8" fill-opacity="0.16"/>' +
      '<path d="' + pl.accent + '" fill="#F1E9D8"/>' +
      '</svg><p class="meta"' + (p.image ? ' aria-hidden="true"' : '') + '>' + esc(pl.label) + '</p>' +
      (p.image ? '<img src="' + esc(p.image.src) + '" width="' + p.image.width + '" height="' + p.image.height + '" alt="' + esc(p.image.alt) + '" loading="lazy" decoding="async">' : '') +
      '</div>';
    el.innerHTML = plate +
      '<p class="meta">' + esc(p.date) + '</p>' +
      '<h3>' + esc(p.title) + '</h3>' +
      '<p class="txt">' + esc(p.desc) + '</p>' +
      '<p class="meta stack">' + esc(p.stack) + '</p>' +
      '<div class="panel-foot"><p class="result">' + esc(p.resultLabel) + ' <b>' + esc(p.result) + '</b></p>' +
      '<p class="panel-links">' + p.links.slice(0, 2).map((l) => {
        const ext = /^https?:/.test(l.href) || !!l.newTab; // opens in a new tab, gets ↗
        return '<a class="link" href="' + esc(l.href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(l.label) +
          '<span class="arr" aria-hidden="true">' + (ext ? '↗' : '→') + '</span></a>';
      }).join('') + '</p></div>';
    panelsEl.appendChild(el);
    const shot = $('.plate img', el);
    if (shot) {
      const fallback = () => { shot.remove(); $('.plate .meta', el).removeAttribute('aria-hidden'); };
      shot.addEventListener('error', fallback);
      if (shot.complete && !shot.naturalWidth) fallback();
    }
  });
  const panels = $$('.panel', panelsEl);

  const chart = $('#chart');
  // A flat line in the carousel's order: the first (newest) project on the left, the last on the right, with "Now" and
  // "Earlier" just outside its ends. The ends are inset at least END_L / END_R px so those two words fit beside the stars.
  // Positions are in the chart's pixels (set in layoutChart).
  const LINE_Y = 52, END_L = 56, END_R = 70, END_GAP = 14;
  let x0 = 0, x1 = 0;
  const line = (t) => ({ x: x0 + (x1 - x0) * t, y: LINE_Y });
  const posOf = (i) => line(i / (N - 1));
  const SIZES = [9, 8, 8, 7, 6, 6, 5];
  const stars = PROJECTS.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'star-btn';
    b.setAttribute('aria-label', 'Show ' + p.title + ', ' + p.date);
    b.style.top = LINE_Y + 'px';
    b.appendChild(document.createElement('span'));
    b.addEventListener('click', () => go(i));
    b.addEventListener('mouseenter', () => { hover = i; paintChart(); });
    b.addEventListener('focus', () => { hover = i; paintChart(); });
    b.addEventListener('mouseleave', () => { hover = -1; paintChart(); });
    b.addEventListener('blur', () => { hover = -1; paintChart(); });
    chart.appendChild(b);
    return b;
  });
  const label = $('#chart-label');
  const ends = ['Now', 'Earlier'].map((t) => {
    const el = document.createElement('span');
    el.className = 'meta chart-end';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = t;
    el.style.top = LINE_Y + 'px';
    chart.appendChild(el);
    return el;
  });
  // The lit line: the whole line, laid out in the chart's own pixels (the SVG's viewBox is set to its size on layout, so
  // getTotalLength() is in screen pixels, the units the non-scaling stroke's dashes use), revealed by a dash up to the
  // carousel's continuous position (pos, the same value that turns the ring): it grows and shrinks with the scroll.
  const pathLit = $('#path-lit'), chartSvg = $('svg', chart);
  let litLen = 0, chartW = 0;
  function layoutChart() {
    const W = chart.clientWidth || 1000, H = chart.clientHeight || 160;
    if (W === chartW && litLen) return;
    chartW = W;
    chartSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    x0 = Math.max(0.06 * W, END_L); x1 = W - Math.max(0.06 * W, END_R);
    stars.forEach((b, i) => { b.style.left = posOf(i).x.toFixed(2) + 'px'; });
    ends[0].style.left = (x0 - END_GAP) + 'px'; ends[0].style.transform = 'translate(-100%, -50%)';
    ends[1].style.left = (x1 + END_GAP) + 'px'; ends[1].style.transform = 'translate(0, -50%)';
    const pts = [0, 1].map((t) => { const q = line(t); return q.x.toFixed(2) + ',' + q.y; }).join(' ');
    $('#path-all').setAttribute('points', pts);
    pathLit.setAttribute('points', pts);
    litLen = pathLit.getTotalLength();
    pathLit.style.strokeDasharray = litLen.toFixed(2) + ' ' + litLen.toFixed(2);
    paintLine(); // the dash needs its offset straight away, or the whole line would show lit until the first paint
  }
  function paintLine() {
    const p = Math.max(0, Math.min(N - 1, pos));
    pathLit.style.strokeDashoffset = (litLen - lenAt(p / (N - 1))).toFixed(2);
  }
  const lenAt = (t) => Math.max(0, Math.min(1, t)) * litLen;
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const LIGHT_IN = 0.04; // a star lights over the last 4% of the line's length before it
  // Dimension shift (the hidden comic mode): G, or three clicks on the moon, toggles html.comic, for this page view only.
  // The astronaut and the project chart listen for comicchange. Each way it is covered by the same 0.6 s slice glitch, on
  // twos (see shiftGlitch()); the swap lands at 0.27 s, under it. Reduced motion: a quick crossfade instead.
  const root = document.documentElement;
  let shift = null; // the running transition, if any
  function toggleComic() {
    if (shift) { shift.queued = !shift.queued; return; } // pressed again mid-transition: run it back once this one ends
    const on = !root.classList.contains('comic');
    const swap = () => { root.classList.toggle('comic', on); document.dispatchEvent(new CustomEvent('comicchange', { detail: { on } })); };
    if (reduce) {
      if (document.startViewTransition) document.startViewTransition(swap); else swap(); // a 180 ms crossfade (styles.css)
      return;
    }
    shiftGlitch(swap);
  }

  // The slice glitch: 0.6 s, everything stepped at 12 fps. Intensity ramps 0 to 1 by 0.25 s, back to 0 by 0.6 s.
  //  - Slices: the page in view cut into SH_BANDS horizontal bands (new cuts each step), about half of them pushed sideways,
  //    up to SH_SLIDE px. A temporary SVG filter on each block in view: a displacement map built from flat bands (feFlood,
  //    one per band, so nothing is decoded) into feDisplacementMap, x only.
  //  - Colour copies: magenta, cyan and yellow tints of the sliced result, offset 6-16 px, screen-blended at up to 85%.
  //  - Datamosh: a few blocks (1 to 7 per step) of streaks, dither, pixel noise or scan-lined colour on a canvas over the
  //    page, drawn with "lighter".
  // The filter goes on each block in view rather than on main, so the astronaut's canvas stays out of it (its branch is
  // walked down and only its siblings filtered); its render loop pauses meanwhile (the dimshift event), and so does the
  // skills orbit. Each filter's region is clamped to the part of its block in view, so the cost follows the viewport, not
  // the page. All of it is removed at the end: no idle work.
  const SH_MS = 600, SH_PEAK = 250, SH_SWAP = 270, SH_FPS = 12, SH_BANDS = 9, SH_SLIDE = 48;
  const SH_COPIES = [[255, 46, 136], [46, 230, 245], [255, 225, 77]];             // magenta, cyan, yellow
  const SH_MOSH = ['#FF2E88', '#2EE6F5', '#FFE14D', '#3F5BD9', '#9B3BFF'];         // + blue, violet
  const SVGNS = 'http://www.w3.org/2000/svg';
  let shifting = false, dither = null;
  const shiftLevel = (t) => t <= SH_PEAK ? t / SH_PEAK : Math.max(0, (SH_MS - t) / (SH_MS - SH_SWAP));
  function shiftTargets() {
    // the blocks in view (with a margin), walking down the astronaut's branch so it is never inside a filter
    const rail = $('.astro-rail'), out = [], vh = window.innerHeight, m = vh * 0.25;
    const add = (el) => {
      if (!el || el === rail || el.hidden || el.matches('script, style, .menu')) return;
      if (rail && el.contains(rail)) { for (const c of el.children) add(c); return; }
      const r = el.getBoundingClientRect();
      if (r.width && r.height && r.bottom > -m && r.top < vh + m) out.push([el, r]);
    };
    add($('.site-header'));
    for (const c of $('main').children) add(c);
    add($('.moon')); add($('.site-footer'));
    return out;
  }
  function svgEl(name, attrs, parent) { const e = document.createElementNS(SVGNS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function buildShiftFilter(defs, id) {
    // in user space (the block's border box). Map: a neutral flood (no shift) and one flood per band; then the slice, the
    // three tinted copies, each offset, screened over it.
    const f = svgEl('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, defs);
    const bands = [svgEl('feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'm0' }, f)];
    for (let i = 0; i < SH_BANDS; i++) bands.push(svgEl('feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'b' + i }, f));
    const merge = svgEl('feMerge', { result: 'map' }, f);
    for (const b of bands) svgEl('feMergeNode', { in: b.getAttribute('result') }, merge);
    svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: SH_SLIDE * 2, xChannelSelector: 'R', yChannelSelector: 'G', result: 'sl' }, f);
    const copies = [];
    let acc = 'sl';
    SH_COPIES.forEach((c, i) => {
      const cm = svgEl('feColorMatrix', { in: 'sl', type: 'matrix', values: '', result: 'c' + i }, f);
      const off = svgEl('feOffset', { in: 'c' + i, dx: 0, dy: 0, result: 'o' + i }, f);
      svgEl('feBlend', { in: 'o' + i, in2: acc, mode: 'screen', result: 'a' + i }, f);
      acc = 'a' + i; copies.push({ cm, off, c });
    });
    return { f, bands: bands.slice(1), copies };
  }
  function ditherPatterns(ctx, dpr) {
    // a 2-device-px checkerboard per colour, made once
    if (dither) return dither;
    const n = Math.max(2, Math.round(2 * dpr));
    dither = SH_MOSH.map((col) => {
      const c = document.createElement('canvas'); c.width = c.height = n * 2;
      const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, n, n); x.fillRect(n, n, n, n);
      return ctx.createPattern(c, 'repeat');
    });
    return dither;
  }
  function moshBlock(ctx, W, H, lv, pats) {
    const ci = (Math.random() * SH_MOSH.length) | 0, col = SH_MOSH[ci];
    const w = 30 + Math.random() * (60 + 260 * lv), h = 6 + Math.random() * (20 + 90 * lv);
    const x = Math.random() * (W - w * 0.5) - w * 0.25, y = Math.random() * (H - h);
    ctx.globalAlpha = 0.45 + Math.random() * 0.35;
    ctx.fillStyle = col;
    const kind = (Math.random() * 4) | 0;
    if (kind === 0) { // vertical pixel streaks: bars 2-6 px wide, varying heights
      for (let bx = x; bx < x + w;) { const bw = 2 + ((Math.random() * 5) | 0); if (Math.random() < 0.7) ctx.fillRect(bx, y, bw, h * (0.25 + Math.random() * 0.75)); bx += bw + ((Math.random() * 4) | 0); }
    } else if (kind === 1) { // dither patch
      ctx.fillStyle = pats[ci]; ctx.fillRect(x, y, w, h);
    } else if (kind === 2) { // pixel noise: scattered small squares
      for (let k = 0, n = (w * h) / 70; k < n; k++) { const sz = 2 + ((Math.random() * 3) | 0); ctx.fillRect(x + Math.random() * w, y + Math.random() * h, sz, sz); }
    } else { // flat colour with thin dark lines through it (the gaps between strips)
      for (let sy = y; sy < y + h; sy += 4) ctx.fillRect(x, sy, w, Math.min(3, y + h - sy));
    }
  }
  function shiftGlitch(swap) {
    const vw = window.innerWidth, vh = window.innerHeight, dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const svg = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;width:0;height:0;overflow:hidden' });
    const defs = svgEl('defs', {}, svg);
    document.body.appendChild(svg);
    const cv = document.createElement('canvas');
    cv.className = 'dim-mosh'; cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pats = ditherPatterns(ctx, dpr);
    const pool = [], used = new Map(); // block -> filter
    const S = shift = { queued: false };
    shifting = true; root.classList.add('dim-shifting');
    document.dispatchEvent(new CustomEvent('dimshift', { detail: { active: true } }));
    let t0 = 0, lastStep = -1, swapped = false;
    const stepOnce = (k) => {
      const lv = shiftLevel(Math.min(SH_MS, (k + 1) * 1000 / SH_FPS));
      // cuts in viewport px: SH_BANDS bands, random sizes (at least 2% of the height each)
      const cuts = [0];
      for (let i = 1; i < SH_BANDS; i++) cuts.push(Math.random());
      cuts.sort((a, b) => a - b); cuts.push(1);
      const bands = [];
      for (let i = 0; i < SH_BANDS; i++) {
        const y0 = cuts[i] * vh, y1 = Math.max(y0 + vh * 0.02, cuts[i + 1] * vh);
        const dx = Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) * (0.35 + 0.65 * Math.random()) * SH_SLIDE * lv : 0;
        bands.push([y0, y1, dx]);
      }
      const offs = SH_COPIES.map((_, i) => { const a = Math.random() * Math.PI * 2, d = 6 + 10 * Math.random(); return [Math.cos(a) * d, Math.sin(a) * d * 0.5]; });
      offs[0][0] = -Math.abs(offs[0][0]); offs[1][0] = Math.abs(offs[1][0]); // magenta to one side, cyan to the other
      const alpha = 0.85 * lv;
      const targets = shiftTargets(), live = new Set();
      for (const [blk, r] of targets) {
        let F = used.get(blk);
        if (!F) { F = pool.pop() || buildShiftFilter(defs, 'dimshift-' + (used.size + pool.length) + '-' + ((Math.random() * 1e6) | 0)); used.set(blk, F); blk.style.filter = 'url(#' + F.f.id + ')'; }
        live.add(blk);
        // the region: the block's width plus room for the slide, its part in view (plus a margin for scrolling)
        const top = Math.max(r.top, -vh * 0.25), bot = Math.min(r.bottom, vh * 1.25);
        const set = (e, a) => { for (const k in a) e.setAttribute(k, a[k]); };
        set(F.f, { x: -SH_SLIDE - 20, y: (top - r.top).toFixed(1), width: (r.width + 2 * SH_SLIDE + 40).toFixed(1), height: Math.max(1, bot - top).toFixed(1) });
        bands.forEach(([y0, y1, dx], i) => {
          const fl = F.bands[i];
          if (!dx || y1 < r.top || y0 > r.bottom) { fl.setAttribute('height', 0); fl.setAttribute('y', -9999); return; }
          // displacement = scale * (R/255 - 0.5): R for -dx (the map says where to sample from)
          const R = Math.max(0, Math.min(255, Math.round(128 - dx / (SH_SLIDE * 2) * 255)));
          set(fl, { x: -SH_SLIDE - 20, width: (r.width + 2 * SH_SLIDE + 40).toFixed(1), y: (y0 - r.top).toFixed(1), height: (y1 - y0).toFixed(1), 'flood-color': `rgb(${R},128,128)` });
        });
        F.copies.forEach(({ cm, off, c }, i) => {
          const [cr, cg, cb] = c.map((v) => v / 255);
          cm.setAttribute('values', `${0.3 * cr} ${0.59 * cr} ${0.11 * cr} 0 0 ${0.3 * cg} ${0.59 * cg} ${0.11 * cg} 0 0 ${0.3 * cb} ${0.59 * cb} ${0.11 * cb} 0 0 0 0 0 ${alpha.toFixed(3)} 0`);
          off.setAttribute('dx', offs[i][0].toFixed(1)); off.setAttribute('dy', offs[i][1].toFixed(1));
        });
      }
      for (const [blk, F] of used) if (!live.has(blk)) { blk.style.filter = ''; used.delete(blk); pool.push(F); }
      // datamosh
      ctx.clearRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = 'lighter';
      for (let n = Math.round(1 + 6 * lv), i = 0; i < n; i++) moshBlock(ctx, vw, vh, lv, pats);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
    const end = () => {
      for (const [blk] of used) blk.style.filter = '';
      used.clear(); svg.remove(); cv.remove();
      shifting = false; shift = null; root.classList.remove('dim-shifting');
      document.dispatchEvent(new CustomEvent('dimshift', { detail: { active: false } }));
      if (orbit) runOrbit();
      if (S.queued) toggleComic();
    };
    const frame = (now) => {
      if (!t0) t0 = now;
      const t = now - t0;
      if (!swapped && t >= SH_SWAP) { swapped = true; swap(); }
      if (t >= SH_MS) { if (!swapped) swap(); end(); return; }
      const k = Math.floor(t * SH_FPS / 1000);
      if (k !== lastStep) { lastStep = k; stepOnce(k); }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  const isField = (el) => el && el.closest && (el.isContentEditable || el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'g' || e.key === 'G') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !isField(e.target)) toggleComic();
  });
  // The moon: only its visible top (the rest is masked off) counts, and not when the click is on a link or control.
  const moonEl = $('.moon');
  const onMoon = (e) => {
    if (!moonEl || (e.target.closest && e.target.closest('a, button, input, textarea, select, label'))) return false;
    const r = moonEl.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    return dx * dx + dy * dy <= (r.width / 2) * (r.width / 2) && e.clientY - r.top <= r.height * 0.3;
  };
  let moonClicks = [];
  document.addEventListener('mousedown', (e) => { if (e.detail > 1 && onMoon(e)) e.preventDefault(); }); // no text selection on the multi-click
  document.addEventListener('click', (e) => {
    if (!onMoon(e)) return;
    const now = performance.now();
    moonClicks = moonClicks.filter((t) => now - t < 1200); moonClicks.push(now);
    if (moonClicks.length >= 3) { moonClicks = []; toggleComic(); }
  });

  // The active star's colour: amber, or cyan in the comic mode (the dimension shift)
  const ACC_AMBER = [242, 184, 102], ACC_CYAN = [46, 230, 245];
  let ACC = root.classList.contains('comic') ? ACC_CYAN : ACC_AMBER;
  document.addEventListener('comicchange', (e) => { ACC = e.detail.on ? ACC_CYAN : ACC_AMBER; paintChart(); });

  // From pos: the line's tip, each star lighting as the tip reaches it, the active highlight following the nearest project.
  // (Reduced motion: pos only takes whole values, so the line jumps from project to project.) The label changes with idx,
  // at the halfway point between stars.
  function paintChart() {
    if (!litLen) layoutChart();
    const p = Math.max(0, Math.min(N - 1, pos)), tip = lenAt(p / (N - 1));
    paintLine();
    stars.forEach((b, i) => {
      const li = lenAt(i / (N - 1));
      const lit = i === 0 ? 1 : ease((tip - li) / (LIGHT_IN * litLen) + 1); // 0 until 4% before it, 1 once the tip is there
      const act = ease(1 - Math.abs(p - i));                                // 1 on the project, 0 one project away
      const hv = i === hover ? 1 - act : 0;
      const d = SIZES[i] + 2 * hv + (12 - SIZES[i] - 2 * hv) * act;
      const s = b.firstChild.style;
      s.width = s.height = d.toFixed(2) + 'px';
      // fill: dim (0.55) -> lit (0.9) -> hover (solid) -> amber when active
      const al = Math.min(1, 0.55 + 0.35 * lit + 0.45 * hv + act);
      s.background = 'rgba(' + Math.round(236 + (ACC[0] - 236) * act) + ',' + Math.round(234 + (ACC[1] - 234) * act) + ',' + Math.round(228 + (ACC[2] - 228) * act) + ',' + al.toFixed(3) + ')';
      const g = (0.35 * lit * (1 - act)).toFixed(3), A = 'rgba(' + ACC.join(',') + ',';
      s.boxShadow = '0 0 0 5px ' + A + (0.18 * act).toFixed(3) + '), 0 0 18px ' + A + (0.8 * act).toFixed(3) + '), 0 0 7px ' + A + g + ')';
      b.setAttribute('aria-current', i === idx ? 'true' : 'false');
    });
    const shown = hover >= 0 ? hover : idx;
    const sp = posOf(shown);
    label.children[0].textContent = PROJECTS[shown].title;
    label.children[1].textContent = PROJECTS[shown].sub;
    // Under its star: from the first star rightward, to the last star leftward (clear of "Now" and "Earlier"), centred
    // between them, and always inside the chart.
    const lw = label.offsetWidth, k = shown === 0 ? 0 : (shown === N - 1 ? 1 : 0.5);
    label.style.left = Math.max(0, Math.min(chartW - lw, sp.x - k * lw)).toFixed(2) + 'px';
    label.style.top = (sp.y + 20).toFixed(1) + 'px';
  }

  function panelTransform(i) {
    const d = i - pos, a = Math.abs(d);
    const el = panels[i];
    el.style.transform = 'translateX(-50%) translateZ(-1000px) rotateY(' + (d * 36).toFixed(2) + 'deg) translateZ(1000px)';
    el.style.opacity = Math.max(0, 1 - a * 0.5).toFixed(3);
    el.style.visibility = a > 2.2 ? 'hidden' : 'visible';
  }

  function setIdx(i) {
    if (i === idx) return;
    idx = i;
    panels.forEach((el, k) => {
      const on = k === idx;
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
      el.style.pointerEvents = on ? 'auto' : 'none';
      $$('a', el).forEach((a) => { a.tabIndex = on ? 0 : -1; });
    });
    $('#count').textContent = 'Project ' + (idx + 1) + ' of ' + N + ': ' + PROJECTS[idx].title;
    paintChart();
  }

  /* ---------- Layout for pinned scrolling ---------- */
  const step = () => Math.round(vh * 0.75);
  const HOLD = 0.25; // of the screen height, after the last project, before the carousel lets go
  let stageTop = 0;  // the pinned stage's sticky top (px)
  function layout() {
    vh = window.innerHeight || 900;
    if (live) page.classList.add('is-live');
    const pinNow = live && vh >= SHORT;
    if (pinNow !== pinCar) {
      pinCar = pinNow;
      page.classList.toggle('is-pinned', pinCar);
      if (!pinCar) { ['#track', '#stage', '#ring'].forEach((sel) => { $(sel).style.height = ''; }); $('#stage').style.top = ''; }
    }
    if (pinCar) {
      const ringH = Math.max(380, Math.min(600, vh - 340));
      $('#ring').style.height = ringH + 'px';
      fitPlates(ringH, ringH - 250);
      // The stage is as tall as its content and sticks centred in the space under the header (70px); the track gives it
      // one step of scroll per project, then HOLD of the screen with the last project still, then it scrolls away.
      $('#stage').style.height = '';
      const sh = $('#stage').offsetHeight;
      stageTop = 70 + Math.max(0, Math.round((vh - 70 - sh) / 2));
      $('#stage').style.top = stageTop + 'px';
      $('#track').style.height = (sh + (N - 1) * step() + Math.round(vh * HOLD)) + 'px';
    } else if (vh < SHORT) {
      // Short screen: a smaller image, and the ring as tall as the tallest panel so the line sits just under it.
      fitPlates(9999, Math.max(120, Math.round(vh * 0.3)));
      $('#ring').style.height = Math.max(...panels.map((el) => el.offsetHeight)) + 'px';
    } else { $('#ring').style.height = ''; fitPlates($('#ring').clientHeight, 350); }
    chartW = 0; layoutChart(); if (idx >= 0) paintChart(); // the line re-measured at the chart's new size
  }
  // Shrink the image area if the tallest panel's text would otherwise run into the timeline stars below (narrow screens).
  function fitPlates(ringH, want) {
    const text = Math.max(...panels.map((el) => el.offsetHeight - $('.plate', el).offsetHeight));
    const h = Math.max(120, Math.min(want, ringH + 16 - text));
    $$('.plate').forEach((p) => { p.style.height = h + 'px'; });
  }

  // Unpinned with motion: pos eases to the project, so the ring and the line move together (reduced motion: a jump).
  let tween = 0;
  function easeTo(i) {
    cancelAnimationFrame(tween);
    const p0 = pos, t0 = performance.now(), D = 600;
    const f = (t) => { const k = Math.min(1, (t - t0) / D); setPos(p0 + (i - p0) * (1 - Math.pow(1 - k, 3))); if (k < 1) tween = requestAnimationFrame(f); };
    tween = requestAnimationFrame(f);
  }
  function go(i) {
    i = Math.max(0, Math.min(N - 1, i));
    if (pinCar) {
      const tr = $('#track');
      window.scrollTo({ top: tr.getBoundingClientRect().top + window.scrollY - stageTop + i * step() + 2, behavior: 'smooth' });
    } else {
      if (live) easeTo(i);
      else { pos = i; panels.forEach((el, k) => panelTransform(k)); setIdx(i); paintChart(); }
      const pr = $('#projects');
      if (pr.getBoundingClientRect().top > window.innerHeight) pr.scrollIntoView();
    }
  }
  $('#prev').addEventListener('click', () => go(idx - 1));
  $('#next').addEventListener('click', () => go(idx + 1));
  $$('.rolelink[data-project]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(+a.dataset.project); }));
  $('#stage').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    go(idx + (e.key === 'ArrowRight' ? 1 : -1));
  });

  /* ---------- Drag the ring to spin it. When pinned, dragging moves the page scroll, so scroll and drag always agree. ---------- */
  const DRAG_PX = 260; // pixels of drag per project
  const ring = $('#ring');
  const trackRange = () => { const top = $('#track').getBoundingClientRect().top + window.scrollY - stageTop; return [top, top + (N - 1) * step()]; };
  let drag = null, coast = 0, suppressClick = false;
  function setPos(p) {
    p = Math.max(0, Math.min(N - 1, p));
    if (pinCar) { const [lo] = trackRange(); window.scrollTo({ top: lo + p * step(), behavior: 'instant' }); }
    else { pos = p; panels.forEach((el, k) => panelTransform(k)); setIdx(Math.round(pos)); paintChart(); }
  }
  ring.addEventListener('dragstart', (e) => e.preventDefault());
  ring.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelAnimationFrame(coast); cancelAnimationFrame(tween);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p0: pos, on: false, lastX: e.clientX, lastT: e.timeStamp, v: 0 };
  });
  ring.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = true;
      ring.classList.add('is-dragging');
      try { ring.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    const dt = Math.max(1, e.timeStamp - drag.lastT);
    drag.v = 0.8 * ((e.clientX - drag.lastX) / dt) + 0.2 * drag.v; // px per ms, smoothed
    drag.lastX = e.clientX; drag.lastT = e.timeStamp;
    setPos(drag.p0 - dx / DRAG_PX);
  });
  function endDrag(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    ring.classList.remove('is-dragging');
    if (!d.on) return;
    suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
    if (!pinCar || cancelled) { go(Math.round(pos)); return; }
    // Short inertia, then a smooth snap to the nearest project.
    let v = d.v, p = pos, last = performance.now();
    const step2 = (t) => {
      const dt = Math.min(32, t - last); last = t;
      p -= (v * dt) / DRAG_PX; v *= Math.pow(0.85, dt / 16);
      const hitEnd = p <= 0 || p >= N - 1;
      setPos(p);
      if (Math.abs(v) > 0.05 && !hitEnd) coast = requestAnimationFrame(step2); else go(Math.round(Math.max(0, Math.min(N - 1, p))));
    };
    coast = requestAnimationFrame(step2);
  }
  ring.addEventListener('pointerup', (e) => endDrag(e, false));
  ring.addEventListener('pointercancel', (e) => endDrag(e, true));
  ring.addEventListener('click', (e) => { if (suppressClick) { e.preventDefault(); e.stopPropagation(); } }, true);

  /* ---------- Scroll: active section, parallax, experience line, carousel ---------- */
  const navSets = [$$('#nav a'), $$('#menu a')];
  const tlLine = $('#tl-line');
  const nodes = $$('.role .node:not(.is-current)');
  let nodesSeen = false;
  nodes.forEach((nd) => nd.addEventListener('animationend', () => nd.classList.remove('is-pop')));
  let raf = 0;
  // Active section: the last one whose heading has come up past NAV_LINE of the screen (same rule for every section; with
  // the tighter section spacing, "fully on screen" would light About on the first screen), and the last section at the
  // very bottom of the page. A jump from the nav or a hero star pins its section until the reader next scrolls themselves,
  // since a short section can land with the next heading already in view.
  const NAV_LINE = 0.7;
  const heads = IDS.map((id) => { const el = document.getElementById(id); return el ? el.querySelector('h1, h2') || el : null; });
  let pinned = -1;
  const pin = (i) => { pinned = i; onScroll(); };
  const unpin = () => { if (pinned >= 0) { pinned = -1; onScroll(); } };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((ev) => window.addEventListener(ev, unpin, { passive: true }));
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    const i = a ? IDS.indexOf(a.getAttribute('href').slice(1)) : -1;
    if (i >= 0) pin(i);
  });
  function tick() {
    const y = window.scrollY || 0, h = window.innerHeight || vh;
    let a = 0;
    if (pinned >= 0) a = pinned;
    else if (y + h >= document.documentElement.scrollHeight - 2) a = IDS.length - 1;
    else heads.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= h * NAV_LINE) a = i; });
    if (a !== active) {
      active = a;
      navSets.forEach((set) => set.forEach((l, i) => l.setAttribute('aria-current', i === active ? 'true' : 'false')));
      if (sky && y < vh * 1.5) drawSky(); // off screen it is redrawn by kickSky() on the way back up
    }
    if (!live) return;
    const trTop = $('#track').getBoundingClientRect().top;
    const lnR = tlLine.getBoundingClientRect();
    const nodeTops = nodes.map((nd) => nd.getBoundingClientRect().top);
    if (y < 1300) {
      $('#sky1').style.transform = 'translate3d(0,' + (-((y * 0.06) % 960)).toFixed(1) + 'px,0)';
      $('#sky2').style.transform = 'translate3d(0,' + (-((y * 0.16) % 820)).toFixed(1) + 'px,0)';
    }
    tlLine.style.transform = 'scaleY(' + Math.max(0, Math.min(1, (vh * 0.6 - lnR.top) / Math.max(1, lnR.height))).toFixed(3) + ')';
    nodes.forEach((nd, i) => {
      const on = nodeTops[i] < vh * 0.6;
      if (on === nd.classList.contains('is-passed')) return;
      nd.classList.toggle('is-passed', on);
      // Pop only when the line reaches the node on screen, not for nodes already passed when the page opens.
      if (on && nodesSeen && nodeTops[i] > 0) { nd.classList.remove('is-pop'); void nd.offsetWidth; nd.classList.add('is-pop'); }
    });
    nodesSeen = true;
    if (pinCar) {
      const np = Math.max(0, Math.min(N - 1, (stageTop - trTop) / step()));
      if (Math.abs(np - pos) > 0.0005) { pos = np; panels.forEach((el, k) => panelTransform(k)); paintChart(); }
      setIdx(Math.round(pos));
    }
    if (sky && y < vh * 1.5) { sky.st = Math.min(0.45, y * 0.0004); retarget(); kickSky(); }
  }
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tick(); }); };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { layout(); onScroll(); });

  /* ---------- Hero sky: a small 3D star field you can drag ---------- */
  let sky = null;
  function retarget() { sky.ty = sky.by + sky.cx; sky.tp = Math.max(-1.3, Math.min(1.3, sky.bp + sky.cy + sky.st)); }
  function hitSky(mx, my) { let best = -1, bd = 22; sky.hit.forEach((q, i) => { const d = Math.hypot(q[0] - mx, q[1] - my); if (d < bd) { bd = d; best = i; } }); return best; }
  function initSky() {
    const c = $('#sky3d');
    const ctx = c.getContext && c.getContext('2d');
    if (!ctx) { $('#skybox').classList.add('is-static'); return; }
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pts = [];
    for (let i = 0; i < 320; i++) {
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.cbrt(rnd()), q = Math.sqrt(1 - u * u);
      pts.push([r * q * Math.cos(th), r * u, r * q * Math.sin(th), 0.25 + rnd() * 0.75]);
    }
    sky = { c, ctx, pts, // Section stars, spread so their labels stay apart at the default view (yaw 0.35).
      cons: [[-0.79, 0.30, -0.02], [-0.40, -0.30, -0.36], [-0.30, 0.15, 0.37], [0.05, -0.62, 0.02], [0.27, -0.30, 0.47], [0.69, 0.05, 0.15], [0.46, 0.48, -0.10], [-0.12, 0.65, 0.17]],
      yaw: 0.35, pitch: 0, ty: 0.35, tp: 0, by: 0.35, bp: 0, cx: 0, cy: 0, st: 0, vx: 0, vy: 0, hover: -1, drag: false, coast: false, running: false, hit: [] };
    $('#skybox').classList.add('is-3d');
    $('#skyhint').textContent = 'Drag to turn the sky, or click a star to jump to a section';
    window.addEventListener('pointermove', (e) => {
      if ((window.scrollY || 0) > vh * 1.5) return;
      sky.cx = (e.clientX / window.innerWidth - 0.5) * 0.3; sky.cy = (e.clientY / window.innerHeight - 0.5) * 0.2;
      retarget(); kickSky();
    }, { passive: true });
    c.addEventListener('pointerdown', (e) => {
      sky.drag = true; sky.coast = false; sky.moved = 0; sky.lx = e.clientX; sky.ly = e.clientY;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      c.style.cursor = 'grabbing';
    });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      if (sky.drag) {
        const dx = e.clientX - sky.lx, dy = e.clientY - sky.ly;
        sky.lx = e.clientX; sky.ly = e.clientY; sky.moved += Math.abs(dx) + Math.abs(dy);
        sky.by += dx * 0.009; sky.bp = Math.max(-1.1, Math.min(1.1, sky.bp + dy * 0.009));
        sky.vx = dx * 0.009; sky.vy = dy * 0.009;
        retarget(); sky.yaw = sky.ty; sky.pitch = sky.tp; drawSky();
      } else {
        const h = hitSky(e.clientX - r.left, e.clientY - r.top);
        if (h !== sky.hover) { sky.hover = h; c.style.cursor = h >= 0 ? 'pointer' : 'grab'; drawSky(); }
      }
    });
    c.addEventListener('pointerup', (e) => {
      if (!sky.drag) return;
      sky.drag = false;
      const r = c.getBoundingClientRect();
      if (sky.moved < 6) {
        const h = hitSky(e.clientX - r.left, e.clientY - r.top);
        if (h >= 0) { pin(h); document.getElementById(IDS[h]).scrollIntoView({ behavior: 'smooth' }); }
      } else { sky.coast = true; kickSky(); }
      c.style.cursor = sky.hover >= 0 ? 'pointer' : 'grab';
    });
    c.addEventListener('pointerleave', () => { if (!sky.drag && sky.hover >= 0) { sky.hover = -1; drawSky(); } });
    drawSky();
    requestAnimationFrame(() => $('#skybox').classList.add('is-ready')); // fade in once the first frame is on the canvas
  }
  function kickSky() {
    if (!sky || sky.running) return;
    sky.running = true;
    const loop = () => {
      if (sky.coast) {
        sky.by += sky.vx; sky.bp = Math.max(-1.1, Math.min(1.1, sky.bp + sky.vy));
        sky.vx *= 0.94; sky.vy *= 0.94;
        if (Math.abs(sky.vx) + Math.abs(sky.vy) < 0.0004) sky.coast = false;
        retarget();
      }
      if (!sky.drag) { sky.yaw += (sky.ty - sky.yaw) * 0.08; sky.pitch += (sky.tp - sky.pitch) * 0.08; }
      drawSky();
      if (sky.coast || Math.abs(sky.ty - sky.yaw) + Math.abs(sky.tp - sky.pitch) > 0.0008) requestAnimationFrame(loop); else sky.running = false;
    };
    requestAnimationFrame(loop);
  }
  function drawSky() {
    const { c, ctx } = sky;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || 480, H = c.clientHeight || 480;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cy = Math.cos(sky.yaw), sy = Math.sin(sky.yaw), cp = Math.cos(sky.pitch), sp = Math.sin(sky.pitch);
    const R = W * 0.53, cx0 = W / 2, cy0 = H / 2;
    const proj = (p) => {
      const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
      const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
      const k = 2.6 / (z2 + 3.2);
      return [cx0 + x1 * R * k, cy0 + y2 * R * k, z2, k];
    };
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(236,234,228,0.11)';
    ctx.setLineDash([2, 5]);
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const a = i / 90 * Math.PI * 2;
        const p = ring === 0 ? [Math.cos(a), 0, Math.sin(a)] : ring === 1 ? [0, Math.cos(a), Math.sin(a)] : [Math.cos(a) * 0.7, 0.71, Math.sin(a) * 0.7];
        const q = proj(p); if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    sky.pts.forEach((p) => {
      const q = proj(p); const depth = (1.2 - q[2]) / 2.4;
      ctx.fillStyle = 'rgba(236,234,228,' + (p[3] * (0.22 + depth * 0.6)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q[0], q[1], 0.4 + depth * 1.2, 0, Math.PI * 2); ctx.fill();
    });
    const cq = sky.cons.map(proj);
    sky.hit = cq;
    ctx.strokeStyle = 'rgba(236,234,228,0.45)'; ctx.beginPath();
    cq.forEach((q, i) => { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
    ctx.stroke();
    ctx.font = '500 12px "Figtree", sans-serif';
    // Where two labels would overlap, fade the one further back (larger z), unless it is active or hovered.
    const boxes = cq.map((q, i) => ({ x: q[0] + 11, y: q[1] - 8, w: ctx.measureText(LABELS[i]).width, h: 16 }));
    const fade = cq.map(() => 1);
    const keep = (i) => i === Math.max(0, active) || i === sky.hover;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
          let back = cq[i][2] > cq[j][2] ? i : j;
          if (keep(back) && !keep(back === i ? j : i)) back = back === i ? j : i;
          fade[back] = 0.3;
        }
      }
    }
    sky.overlaps = fade.filter((f) => f < 1).length;
    cq.forEach((q, i) => {
      const on = i === Math.max(0, active), hv = i === sky.hover;
      const r = 1.3 * (on ? 5 : hv ? 4.2 : 3) * (0.75 + q[3] * 0.22);
      if (on || hv) { ctx.fillStyle = on ? 'rgba(242,184,102,0.2)' : 'rgba(236,234,228,0.14)'; ctx.beginPath(); ctx.arc(q[0], q[1], r * 2.8, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = on ? AMBER : '#ECEAE4';
      ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = on || hv ? AMBER : '#C9C7C1';
      ctx.globalAlpha = fade[i];
      ctx.fillText(LABELS[i], q[0] + 11, q[1] + 4);
      ctx.globalAlpha = 1;
    });
  }

  /* ---------- Skills orbit: one planet per skill group, lights on hover ---------- */
  // Thin line art, drawn like the hero constellation: 1px orbits in the constellation's line colour (back halves, further
  // than the star, dimmer), planets as small star dots that grow and brighten as they come nearer, the central star a
  // slightly larger glowing dot. Hovering a skills row turns its planet amber with a soft glow and lights its orbit.
  // Planets and the star are drawn back to front, so planets pass behind and in front of it. Runs at up to 30 fps while on
  // screen and the tab is visible, with no allocation per frame; under reduced motion it is one still frame (redrawn on hover).
  const ORB_FPS = 30;
  const ORB = [{}, {}, {}, {}]; // Languages, Machine learning, Data and tools, Teaching: one per skills row
  ORB.forEach((o, i) => { o.rad = 0.3 + i * 0.65 / (ORB.length - 1); /* the same spread for any count */
    o.tx = 0.15 + i * 0.22; o.tz = i * 0.55; o.a0 = i * 1.9 + 0.8; o.w = (Math.PI * 2) / (46 + i * 14); });
  const NP = ORB.length;
  const ORB_CV = Math.cos(0.5), ORB_SV = Math.sin(0.5);
  const ORB_LINE = { front: 'rgba(236,234,228,0.45)', back: 'rgba(236,234,228,0.16)', frontDim: 'rgba(236,234,228,0.2)', backDim: 'rgba(236,234,228,0.07)', on: 'rgba(242,184,102,0.55)' };
  const STAR_R = 3.6;   // px, a planet at the star's depth (the constellation's stars are about 3.5 px)
  let orbit = null, skHover = -1;

  function initOrbit() {
    const c = $('#orbit3d');
    const ctx = c && c.getContext && c.getContext('2d');
    if (!ctx) return;
    const box = c.parentElement;
    orbit = { c, ctx, box, W: 0, dpr: 1, cx: 0, cy: 0, R: 0, s: 1, t: 0, last: 0, raf: 0, seen: false,
      paths: [], pos: new Float64Array(NP * 4), order: new Int8Array(NP) }; // per planet: x, y, depth z, perspective k
    $$('dl.skills > div').forEach((row, i) => {
      row.addEventListener('mouseenter', () => { skHover = i; row.classList.add('is-on'); if (!orbit.raf) drawOrbit(); });
      row.addEventListener('mouseleave', () => { skHover = -1; row.classList.remove('is-on'); if (!orbit.raf) drawOrbit(); });
    });
    const sizeIt = () => { if (layoutOrbit()) drawOrbit(); };
    if ('ResizeObserver' in window) new ResizeObserver(sizeIt).observe(box); else window.addEventListener('resize', sizeIt);
    sizeIt();
    if (reduce) return;
    const io = new IntersectionObserver((es) => { orbit.seen = es[es.length - 1].isIntersecting; runOrbit(); });
    io.observe(box);
    document.addEventListener('visibilitychange', runOrbit);
  }
  function runOrbit() {
    const go = orbit.seen && document.visibilityState === 'visible';
    if (go && !orbit.raf) { orbit.last = 0; orbit.raf = requestAnimationFrame(orbitFrame); }
    else if (!go && orbit.raf) { cancelAnimationFrame(orbit.raf); orbit.raf = 0; }
  }
  function orbitFrame(now) {
    if (shifting) { orbit.raf = 0; orbit.last = 0; return; } // paused under the dimension shift; runOrbit() resumes it
    orbit.raf = requestAnimationFrame(orbitFrame);
    if (orbit.last && now - orbit.last < 1000 / ORB_FPS - 2) return;
    if (orbit.last) orbit.t += Math.min(100, now - orbit.last) / 1000; // time only runs while it is drawn: no jump on return
    orbit.last = now;
    drawOrbit();
  }

  // Planet i at angle a: screen position, depth and perspective (tilted 0.5 rad about x, perspective 2.4 / (z + 3)).
  function orbitPoint(i, a, out, b) {
    const o = ORB[i], x0 = Math.cos(a) * o.rad, z0 = Math.sin(a) * o.rad;
    const y1 = -z0 * Math.sin(o.tx), z1 = z0 * Math.cos(o.tx);
    const x = x0 * Math.cos(o.tz) - y1 * Math.sin(o.tz), y = x0 * Math.sin(o.tz) + y1 * Math.cos(o.tz);
    const y2 = y * ORB_CV - z1 * ORB_SV, z2 = y * ORB_SV + z1 * ORB_CV, k = 2.4 / (z2 + 3);
    out[b] = orbit.cx + x * orbit.R * k; out[b + 1] = orbit.cy + y2 * orbit.R * k; out[b + 2] = z2; out[b + 3] = k;
  }

  // Size, centre and orbit paths for the box's current size. Returns false if nothing changed.
  function layoutOrbit() {
    const o = orbit, W = Math.round(o.box.clientWidth) || 300, dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (W === o.W && dpr === o.dpr) return false;
    o.W = W; o.dpr = dpr; o.s = W / 300; o.R = W * 0.46;
    o.c.width = Math.round(W * dpr); o.c.height = Math.round(W * dpr); // both, always (the default buffer is 300 x 150)
    // Centre the whole system (its projected extent is not symmetric about the star) in the box.
    o.cx = W / 2; o.cy = W / 2;
    const tmp = new Float64Array(4);
    let minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9;
    for (let i = 0; i < NP; i++) for (let k = 0; k < 120; k++) { orbitPoint(i, k / 120 * Math.PI * 2, tmp, 0); minY = Math.min(minY, tmp[1]); maxY = Math.max(maxY, tmp[1]); minX = Math.min(minX, tmp[0]); maxX = Math.max(maxX, tmp[0]); }
    o.cx += W / 2 - (minX + maxX) / 2; o.cy += W / 2 - (minY + maxY) / 2;
    // Orbit paths: back (further than the star) and front runs, and the whole orbit for the hover highlight.
    o.paths = ORB.map((_, i) => {
      const back = new Path2D(), front = new Path2D(), all = new Path2D(), N = 160;
      let px = 0, py = 0;
      for (let k = 0; k <= N; k++) {
        orbitPoint(i, k / N * Math.PI * 2, tmp, 0);
        const x = tmp[0], y = tmp[1];
        if (k === 0) all.moveTo(x, y); else { all.lineTo(x, y); const p = tmp[2] > 0 ? back : front; p.moveTo(px, py); p.lineTo(x, y); }
        px = x; py = y;
      }
      return { back, front, all };
    });
    return true;
  }

  function drawOrbit() {
    const o = orbit, ctx = o.ctx, W = o.W, P = o.pos, ord = o.order;
    if (!W) return;
    ctx.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
    ctx.clearRect(0, 0, W, W);
    ctx.lineWidth = 1;
    for (let i = 0; i < NP; i++) { if (i === skHover) continue; ctx.strokeStyle = skHover >= 0 ? ORB_LINE.backDim : ORB_LINE.back; ctx.stroke(o.paths[i].back); }
    // Planets, sorted far to near (insertion sort in place).
    for (let i = 0; i < NP; i++) { ord[i] = i; orbitPoint(i, ORB[i].a0 + o.t * ORB[i].w, P, i * 4); }
    for (let i = 1; i < NP; i++) { const v = ord[i]; let j = i - 1; while (j >= 0 && P[ord[j] * 4 + 2] < P[v * 4 + 2]) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = v; }
    let starDone = false;
    for (let n = 0; n < NP; n++) {
      const i = ord[n];
      if (!starDone && P[i * 4 + 2] <= 0) { drawStar(); drawFront(); starDone = true; }
      drawPlanet(i);
    }
    if (!starDone) { drawStar(); drawFront(); }
    ctx.globalAlpha = 1;
  }
  function drawStar() { // a slightly larger moonlight dot with a faint glow
    const o = orbit, ctx = o.ctx, r = STAR_R * 1.4;
    ctx.globalAlpha = skHover >= 0 ? 0.75 : 1;
    ctx.fillStyle = 'rgba(241,233,216,0.18)'; ctx.beginPath(); ctx.arc(o.cx, o.cy, r * 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F1E9D8'; ctx.beginPath(); ctx.arc(o.cx, o.cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawFront() { // front halves of the orbits, and the hovered one whole in amber
    const o = orbit, ctx = o.ctx;
    ctx.lineWidth = 1;
    for (let i = 0; i < NP; i++) { if (i === skHover) continue; ctx.strokeStyle = skHover >= 0 ? ORB_LINE.frontDim : ORB_LINE.front; ctx.stroke(o.paths[i].front); }
    if (skHover >= 0) { ctx.strokeStyle = ORB_LINE.on; ctx.stroke(o.paths[skHover].all); }
  }
  function drawPlanet(i) { // a star dot: nearer is larger and brighter; the hovered one amber with a soft glow (as in the hero sky)
    const o = orbit, ctx = o.ctx, P = o.pos, b = i * 4;
    const near = Math.max(0, Math.min(1, (1 - P[b + 2] / ORB[i].rad) / 2)); // 0 furthest .. 1 nearest
    const on = i === skHover, dim = skHover >= 0 && !on;
    const r = STAR_R * (0.75 + 0.4 * near) * (on ? 1.3 : 1);
    const x = P[b], y = P[b + 1];
    if (on) { ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(242,184,102,0.2)'; ctx.beginPath(); ctx.arc(x, y, r * 2.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = on ? 1 : (dim ? 0.35 : 1) * (0.45 + 0.55 * near);
    ctx.fillStyle = on ? AMBER : '#ECEAE4';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* ---------- About facts (ABOUT_FACTS) ---------- */
  // index.html carries a static copy for search engines and no-JS visitors; this replaces it, so ABOUT_FACTS wins.
  // (Update both when the facts change.)
  const factsEl = $('#about-facts');
  if (factsEl) factsEl.replaceChildren(...ABOUT_FACTS.map((f) => {
    const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = f.label; dd.textContent = f.value;
    row.append(dt, dd); return row;
  }));

  /* ---------- Contact: copy the email ---------- */
  const copyBtn = $('#copy-email');
  if (copyBtn && navigator.clipboard && window.isSecureContext) {
    copyBtn.hidden = false;
    let copyTm = 0;
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(copyBtn.dataset.copy).then(() => {
        copyBtn.textContent = 'Copied'; copyBtn.classList.add('is-done'); $('#copy-status').textContent = 'Email address copied';
        clearTimeout(copyTm);
        copyTm = setTimeout(() => { copyBtn.textContent = 'Copy'; copyBtn.classList.remove('is-done'); $('#copy-status').textContent = ''; }, 1500);
      }).catch(() => {});
    });
  }

  /* ---------- Experience astronaut: wide screens only. Loaded early (About in view, or 2 s after load), long before it shows. ---------- */
  // Free space between the right edge of the role text and the right edge of the window. Under 1100px wide it never shows.
  function astroRoom() {
    if (window.innerWidth < 1100) return 0;
    const roles = $$('#timeline .role');
    if (!roles.length) return 0;
    // Measured to the window edge, but never past 120px beyond the content column (the same thing up to 1440px wide), so on
    // wide screens it stays beside the text instead of drifting out to the window edge.
    const edge = Math.min(document.documentElement.clientWidth, $('main').getBoundingClientRect().right + 120);
    return edge - Math.max(...roles.map((el) => el.getBoundingClientRect().right));
  }
  function initAstronaut() {
    const sec = $('#experience'), tl = $('#timeline');
    if (!sec || !tl || !('IntersectionObserver' in window)) return;
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    if (saveData) return;
    let started = false;
    const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
    // Loaded, built and pre-warmed (astronaut.js) well before Experience: as soon as About comes into view, or about 2 s after
    // the page has loaded, in idle time, whichever is first. So nothing loads, parses or compiles when it appears.
    const go = () => {
      if (started || window.innerWidth < 1100 || astroRoom() < 320) return;
      started = true; io.disconnect(); clearTimeout(tm);
      idle(() => import('./astronaut.js').then((m) => m.mountAstronaut({ section: sec, timeline: tl, room: astroRoom, reduce })).catch(() => {}));
    };
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) go(); });
    for (const el of [$('#about'), sec]) if (el) io.observe(el);
    const tm = setTimeout(() => idle(go), 2000);
    // A window made wider later gets another look.
    window.addEventListener('resize', () => { if (!started) go(); });
  }

  /* ---------- Start ---------- */
  // The skills orbit is set up when it comes near the screen.
  const lazy = (el, fn) => {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: '600px 0px' });
    io.observe(el);
  };
  let booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    document.documentElement.classList.remove('boot', 'boot-late');
    layout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    pos = 0;
    panels.forEach((el, k) => panelTransform(k));
    setIdx(0);
    if (!live) requestAnimationFrame(() => panels.forEach((el) => el.classList.add(reduce ? 'x' : 'is-animated')));
    tick();
    const start = () => { if (!reduce) initSky(); lazy($('#orbit3d'), initOrbit); initAstronaut(); };
    if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 800 }); else setTimeout(start, 300);
  }
  // With .boot (styles.css) the first frame lays out the hero only; the sections up to Experience are revealed and laid
  // out in the next frame, the rest (.boot-late) in the one after, each a task of its own; then it is all set up (which
  // measures it). A timer too, for a tab that opens in the background.
  const html = document.documentElement;
  if (html.classList.contains('boot')) {
    const next = (fn) => requestAnimationFrame(() => setTimeout(fn, 0));
    next(() => { html.classList.add('boot-late'); html.classList.remove('boot'); next(() => { html.classList.remove('boot-late'); next(boot); }); });
    setTimeout(boot, 1500);
  } else boot();
})();
