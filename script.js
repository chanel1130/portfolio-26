// ============================================================================
// index.html's own script: the hero's live code sketch (the p5 "balls on
// springs" sim + its two sliders), the Featured Work grid (built from
// CONFIG.work, config.js), and the Featured Work hover tooltip. Shared bits
// used by other pages (the footer skyhook, header-scroll syncing) live in
// their own files — see footer-skyhook.js and header-scroll.js.
// ============================================================================

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ============================================================================
// The hero's code sketch: builds the sketch box + its ball-count/speed/size/
// mode controls, and scales the native p5 canvas to fill that box exactly.
// mountV2CodeSketch (below) is the only caller — kept as its own function
// since the canvas-scaling math is a few careful steps on its own.
// ============================================================================
function buildCodeSketchWrap(getActiveSketch) {
  // Outer has NO transform of its own — the controls need to be fixed to
  // the viewport, and `position: fixed` anchors to the nearest ANCESTOR
  // with a transform instead of the viewport if there is one. Keeping
  // the fade/scale transform on the inner .code-sketch box only (not
  // this outer wrap) keeps the controls free of that trap.
  const outer = document.createElement('div');
  outer.className = 'code-sketch-outer';

  const sketchBox = document.createElement('div');
  sketchBox.className = 'code-sketch';
  sketchBox.style.height = `${CONFIG.codeSingle.size}vh`;

  const canvasHolder = document.createElement('div');
  canvasHolder.className = 'code-sketch-canvas-holder';
  sketchBox.appendChild(canvasHolder);
  outer.appendChild(sketchBox);

  const controls = document.createElement('div');
  controls.className = 'code-sketch-controls';

  const ballField = buildSketchSliderField('balls', 3, 6, 1, CONFIG.codeSingle.ballCount, (n) => {
    const sketch = getActiveSketch();
    sketch && sketch.setBallCount(n);
  });
  const speedField = buildSketchSliderField('speed', 0, 0.1, 0.0025, CONFIG.codeSingle.speed, (n) => {
    const sketch = getActiveSketch();
    sketch && sketch.setSpeed(n);
  });
  const sizeField = buildSketchSliderField('size', 2, 25, 1, CONFIG.codeSingle.ballSize, (n) => {
    const sketch = getActiveSketch();
    sketch && sketch.setBallSize(n);
  });
  const modeSelect = buildSketchSelectField(
    [
      { value: '', label: 'spring' },
      { value: 'debug', label: 'debug' },
      { value: 'trail', label: 'trail' },
    ],
    CONFIG.codeSingle.mode,
    (mode) => {
      const sketch = getActiveSketch();
      sketch && sketch.setMode(mode);
    }
  );
  controls.append(ballField, speedField, sizeField, modeSelect);
  outer.appendChild(controls);

  return outer;
}

function buildSketchSliderField(label, min, max, step, value, onChange) {
  const field = document.createElement('label');
  field.className = 'code-sketch-field';
  const text = document.createElement('span');
  text.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = value;

  // Drives the green "filled" portion of the track — see
  // .code-sketch-field input[type='range'] in style.css.
  function updateFill() {
    const percent = ((input.value - min) / (max - min)) * 100;
    input.style.setProperty('--fill-percent', `${percent}%`);
  }
  updateFill();

  input.addEventListener('input', () => {
    updateFill();
    onChange(Number(input.value));
  });
  field.append(text, input);
  return field;
}

// The mode dropdown (spring/debug/trail) — unlike the sliders above, this
// one has no visible label of its own (per the reference), just the
// select itself, its current choice standing in for a label.
function buildSketchSelectField(options, value, onChange) {
  const select = document.createElement('select');
  select.className = 'code-sketch-mode-select';
  options.forEach((opt) => {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    select.appendChild(o);
  });
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

// Scales the native canvas so CODE_SKETCH_CROP fills `sketchBox`'s actual
// rendered height exactly, then shifts it so that crop's top-left lands at
// the box's own top-left. Must run AFTER sketchBox is in the DOM (needs a
// real measured height — vh can't be computed from CSS alone).
function scaleCodeSketchHolder(sketchBox, canvasHolder) {
  const crop = CODE_SKETCH_CROP;
  // getBoundingClientRect() would reflect a fade-in transform still at its
  // pre-visible scale when this runs, under-measuring the real size.
  // getComputedStyle().height is the CSS height itself, unaffected by
  // transform, so the crop math is correct regardless of fade timing.
  const scale = parseFloat(getComputedStyle(sketchBox).height) / crop.h;
  canvasHolder.style.width = `${CODE_SKETCH_NATIVE_WIDTH}px`;
  canvasHolder.style.height = `${CODE_SKETCH_NATIVE_HEIGHT}px`;
  canvasHolder.style.transform = `scale(${scale})`;
  canvasHolder.style.left = `${-crop.x * scale}px`;
  canvasHolder.style.top = `${-crop.y * scale}px`;
  sketchBox.style.width = `${crop.w * scale}px`;
}

// ============================================================================
// Mounts the hero's code sketch: just the sketch + its two sliders,
// persistently — built once at boot (see the Boot section, below) and left
// running for the whole visit.
// ============================================================================
let heroCenterV2El = null;
let activeV2CodeSketch = null;

function mountV2CodeSketch() {
  if (heroCenterV2El) return; // already mounted — nothing to do
  heroCenterV2El = buildCodeSketchWrap(() => activeV2CodeSketch);
  heroCenterV2El.classList.add('hero-center-v2');
  document.querySelector('.hero-center').appendChild(heroCenterV2El);

  const sketchBox = heroCenterV2El.querySelector('.code-sketch');
  const canvasHolder = heroCenterV2El.querySelector('.code-sketch-canvas-holder');
  scaleCodeSketchHolder(sketchBox, canvasHolder);
  sketchBox.classList.add('is-visible'); // no beat to fade it in — just show it

  activeV2CodeSketch = createCodeSketch(canvasHolder, {
    ballCount: CONFIG.codeSingle.ballCount,
    speed: CONFIG.codeSingle.speed,
    ballSize: CONFIG.codeSingle.ballSize,
    mode: CONFIG.codeSingle.mode,
  });
  heroCenterV2El.querySelector('.code-sketch-controls').classList.toggle('is-hidden', window.scrollY > 0);
}

// ============================================================================
// Featured Work: builds the card grid from CONFIG.work (config.js) — never
// hardcoded in index.html, so the debug panel's title/tags/description text
// fields (see FIELD_SECTIONS in debug-panel.js) can edit any card and see it
// update immediately. Called once on load and again on every such edit.
// ============================================================================
function renderWorkCards() {
  const grid = document.getElementById('workGrid');
  grid.innerHTML = '';

  CONFIG.work.forEach((item) => {
    // A card only becomes a real link once its case study exists (`href`
    // set in CONFIG.work) — the others stay plain divs, same look, nothing
    // to click through to yet.
    const card = document.createElement(item.href ? 'a' : 'div');
    if (item.href) card.href = item.href;
    card.className = 'work-card';
    // Short name for the hover tooltip's "View {name}" — see mountWorkCardHover.
    card.dataset.shortTitle = item.shortTitle || item.title;

    const image = document.createElement('div');
    image.className = 'work-card-image';
    if (item.video) {
      // A real thumbnail (video) isn't dimmed like the placeholder gray
      // boxes — see .work-card-image--media (style.css).
      image.classList.add('work-card-image--media');
      const video = document.createElement('video');
      video.className = 'work-card-video';
      video.src = item.video;
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      image.appendChild(video);
    } else if (item.image) {
      // A real photo thumbnail isn't dimmed either — same reasoning as
      // the video case above. Only a truly empty placeholder (no image,
      // no video) stays at the dimmed gray-box opacity.
      image.classList.add('work-card-image--media');
      image.style.backgroundImage = `url(${item.image})`;
    }
    card.appendChild(image);

    const text = document.createElement('div');
    text.className = 'work-card-text';

    // "{title} / {status}" — e.g. "matchspace / Shipping 2026"
    const meta = document.createElement('div');
    meta.className = 'work-card-meta';
    const title = document.createElement('p');
    title.textContent = item.title;
    meta.appendChild(title);
    if (item.status) {
      const slash = document.createElement('p');
      slash.textContent = '/';
      meta.appendChild(slash);
      const status = document.createElement('p');
      status.textContent = item.status;
      meta.appendChild(status);
    }
    text.appendChild(meta);

    const desc = document.createElement('p');
    desc.className = 'work-card-desc';
    desc.textContent = item.description;
    text.appendChild(desc);

    const tags = item.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (tags.length) {
      const tagsEl = document.createElement('div');
      tagsEl.className = 'work-card-tags';
      tags.forEach((tagText) => {
        const tag = document.createElement('span');
        tag.className = 'work-tag';
        tag.textContent = tagText;
        tagsEl.appendChild(tag);
      });
      text.appendChild(tagsEl);
    }

    card.appendChild(text);
    grid.appendChild(card);
  });
}

// Typewriter transition: always deletes whatever the element currently
// shows, one character at a time, then types the new text in the same way
// — identical rhythm to about.js's own setTypewriterText (about.html's
// gallery hover), duplicated here rather than shared since the two pages
// don't share a module.
function setTypewriterText(el, text, { speed = 10, onDone } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    clearTimeout(el._typewriterTimer);
    el.textContent = text;
    if (onDone) onDone();
    return;
  }
  clearTimeout(el._typewriterTimer);

  function deletePhase() {
    const cur = el.textContent;
    if (!cur.length) {
      typePhase();
      return;
    }
    el.textContent = cur.slice(0, -1);
    el._typewriterTimer = setTimeout(deletePhase, speed);
  }

  function typePhase() {
    const cur = el.textContent;
    if (cur.length >= text.length) {
      if (onDone) onDone();
      return;
    }
    el.textContent = text.slice(0, cur.length + 1);
    el._typewriterTimer = setTimeout(typePhase, speed);
  }

  deletePhase();
}

// Hovering a work card types "View case study" (or "Coming soon" for a card
// with no href yet, e.g. WeFIRE) into a cursor-following pill — same
// mechanism as about.html's gallery caption hover.
function mountWorkCardHover() {
  const grid = document.getElementById('workGrid');
  const tooltip = document.getElementById('workCardTooltip');
  let activeCard = null;

  grid.addEventListener('mouseover', (e) => {
    const card = e.target.closest('.work-card');
    if (!card || card === activeCard) return;
    activeCard = card;
    tooltip.hidden = false;
    setTypewriterText(tooltip, card.tagName === 'A' ? `View ${card.dataset.shortTitle}` : 'Coming soon');
  });

  grid.addEventListener('mouseout', (e) => {
    const card = e.target.closest('.work-card');
    if (!card || card.contains(e.relatedTarget)) return;
    activeCard = null;
    setTypewriterText(tooltip, '', { onDone: () => { tooltip.hidden = true; } });
  });

  window.addEventListener('mousemove', (e) => {
    if (!activeCard) return;
    tooltip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
  });
}

// ============================================================================
// Scroll-triggered typewriter: any ".typewriter-on-scroll" element types out
// its `data-text` the FIRST time it scrolls into view, then leaves the
// finished text sitting there for good — it never resets or replays on
// re-entry, whether that first view comes from scrolling down the home
// page or landing here directly (e.g. the "work" nav link from another
// page).
// ============================================================================
function initScrollTypewriter() {
  const els = document.querySelectorAll('.typewriter-on-scroll');
  if (!els.length) return;

  if (prefersReducedMotion) {
    els.forEach((el) => {
      el.textContent = el.dataset.text;
    });
    return;
  }

  const speed = 28; // ms per character

  function typeOut(el) {
    const text = el.dataset.text;
    let i = 0;
    (function step() {
      el.textContent = text.slice(0, i);
      i++;
      if (i <= text.length) setTimeout(step, speed);
    })();
  }

  // A small top margin (rather than the literal viewport edge) is what
  // keeps this from firing right where a settled scroll position used to
  // make it glitch. unobserve() right after the one play is what makes
  // this one-shot: once an element has typed, it's done with the observer.
  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          typeOut(entry.target);
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0, rootMargin: '-120px 0px 0px 0px' }
  );
  els.forEach((el) => observer.observe(el));
}

// mountFooterSkyhook() lives in footer-skyhook.js (shared with every other
// page) — loaded as its own <script> tag in index.html, called from the
// Boot section below.

// ============================================================================
// Boot
// ============================================================================

// The header is position:fixed (see .site-header), so .hero needs an exact
// top offset to clear it instead of guessing a px value that goes stale the
// moment the header's real rendered height changes (font load, zoom, a nav
// item wrapping, etc). Measuring it here and pushing it onto a CSS var
// keeps --header-height always correct, and the margin-top it drives will
// be the hero's only vertical anchor — we read a live, true-to-the-DOM
// height instead of relying on an approximation that could cause .hero to
// shift (either into the header or away from the viewport's top edge).
const siteHeaderEl = document.querySelector('.site-header');
function syncHeaderHeightVar() {
  const h = siteHeaderEl.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--header-height', `${h}px`);
}
syncHeaderHeightVar();
window.addEventListener('resize', syncHeaderHeightVar);

// The logo links to index.html on every page (about.js/playground.js just
// let that happen) — but we're already ON index.html, so a plain
// navigation would just hard-reload the page. Smooth-scroll to the top
// instead.
document.querySelector('.logo').addEventListener('click', (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

renderWorkCards();
mountWorkCardHover();
initScrollTypewriter();
// mountFooterSkyhook(); // hidden for now (see .footer-middle[hidden], index.html) — uncomment together with removing that attribute to bring it back

// The code sketch's ballCount/speed/size/mode sliders are position:fixed to
// the viewport (see .code-sketch-controls) so they stay put regardless of
// content height — but that also means they'd float over Featured Work/the
// footer once the page scrolls. Per feedback, they should disappear the
// moment scrolling STARTS (not only once the hero fully leaves view) —
// simplest is tying it directly to scrollY, not an IntersectionObserver.
function updateFixedControlsVisibility() {
  const scrolled = window.scrollY > 0;
  const sketchControlsEl = document.querySelector('.code-sketch-controls');
  if (sketchControlsEl) sketchControlsEl.classList.toggle('is-hidden', scrolled);
}
window.addEventListener('scroll', updateFixedControlsVisibility, { passive: true });
updateFixedControlsVisibility();
// mountV2CodeSketch() (which needs createCodeSketch) is called from the end
// of code-sketch.js, not here — that file (and the CODE_SKETCH_CROP/
// createCodeSketch it defines) loads AFTER this one, so calling it this
// early would hit them before they exist. mountFooterSkyhook() (above) has
// no such dependency — it's plain DOM/SVG, nothing from code-sketch.js —
// so it runs straight from here instead of waiting.
