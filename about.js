// ============================================================================
// about.html — per Figma ("about-1" the resting page, "about-2" showing its
// two interactions). Builds the whole page body from CONFIG.about
// (config.js) except the top photo (hardcoded in about.html, since it's
// not data-driven) so the debug panel's "About page" section can edit
// experience/education detail bullets and gallery captions live, same
// pattern as renderWorkCards()/renderPlaygroundGallery().
// ============================================================================

// Same typewriter rhythm as the landing page's own intro reveal
// (runIntroReveal, script.js; CONFIG.timing/typewriter) — "…" holds for a
// beat, "hey," types in, pauses, then the rest of the sentence types in.
// Only #aboutHeadingTyped's content changes — the parentheses around it
// are plain static text in about.html, never touched here.
//
// Per feedback, this replays every time the heading scrolls INTO view
// (mountAboutHeadingReplay, below), not just once on page load — so it's
// written as a repeatable `play` function with a token guard (same
// pattern as script.js's introRevealToken) rather than a one-shot IIFE:
// if the heading re-enters view before a previous run finished, the old
// run's pending setTimeouts just no-op instead of both runs typing at
// once. The dot's CSS pulse is restarted in lockstep (toggle its
// animation off and back on) so it's never mid-cycle from a previous,
// possibly long-finished run — a fresh "small-big-small" starting right
// as the text starts retyping. Skipped (final text shown immediately,
// dot left to its own always-on CSS loop) under prefers-reduced-motion,
// same reasoning as every other autoplaying animation on this site.
let aboutHeadingTypewriterToken = 0;

function playAboutHeadingTypewriter() {
  const myToken = ++aboutHeadingTypewriterToken;
  const typed = document.getElementById('aboutHeadingTyped');
  const dot = document.querySelector('.about-heading-dot');
  const FULL_REST = "I'm chanel f.";

  // Force the dot's CSS animation to restart from its 0% keyframe: set it
  // to 'none', read a layout property (forces the browser to actually
  // apply that before the next line), then clear the override so the
  // stylesheet's own `animation` declaration (style.css) takes over again.
  dot.style.animation = 'none';
  void dot.offsetWidth;
  dot.style.animation = '';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typed.textContent = `hey, ${FULL_REST}`;
    return;
  }

  typed.textContent = '…';

  const tw = CONFIG.typewriter;
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';

  function setTyped(str) {
    if (myToken !== aboutHeadingTypewriterToken) return;
    typed.textContent = '';
    typed.append(document.createTextNode(str), cursor);
  }

  function typeChunk(prefix, chunk, speed, done) {
    let i = 0;
    (function step() {
      if (myToken !== aboutHeadingTypewriterToken) return;
      setTyped(prefix + chunk.slice(0, i));
      i++;
      if (i <= chunk.length) setTimeout(step, speed);
      else done();
    })();
  }

  setTimeout(() => {
    if (myToken !== aboutHeadingTypewriterToken) return;
    typeChunk('', 'hey, ', tw.speedHey, () => {
      if (myToken !== aboutHeadingTypewriterToken) return;
      setTimeout(() => {
        if (myToken !== aboutHeadingTypewriterToken) return;
        typeChunk('hey, ', FULL_REST, tw.speedRest, () => {
          if (myToken !== aboutHeadingTypewriterToken) return;
          setTimeout(() => cursor.remove(), tw.pauseBeforeRestructure);
        });
      }, tw.pauseAfterHey);
    });
  }, CONFIG.timing.firstPauseDuration);
}

// Watches the heading row and replays the typewriter + dot pulse every
// time it scrolls into view — including the very first time, right on
// page load, since IntersectionObserver always fires once immediately
// for the element's current state.
function mountAboutHeadingReplay() {
  const row = document.querySelector('.about-heading-row');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) playAboutHeadingTypewriter();
      });
    },
    { threshold: 0.6 }
  );
  observer.observe(row);
}

function renderAboutPage() {
  const cfg = CONFIG.about;

  const introEl = document.getElementById('aboutIntro');
  introEl.innerHTML = '';
  cfg.intro.forEach((para) => {
    const p = document.createElement('p');
    p.textContent = para;
    introEl.appendChild(p);
  });

  renderAboutList('aboutExperience', cfg.experience);
  renderAboutList('aboutEducation', cfg.education);

  const artistsEl = document.getElementById('aboutArtists');
  artistsEl.innerHTML = '';
  cfg.artists.forEach((artist) => {
    const item = document.createElement('div');
    item.className = 'about-artist';
    item.style.setProperty('--artist-weight', artist.weight);

    const img = document.createElement('img');
    img.className = 'about-artist-photo';
    img.src = artist.image;
    img.alt = artist.name;

    const name = document.createElement('p');
    name.className = 'about-artist-name';
    name.textContent = artist.name;

    item.append(img, name);
    artistsEl.appendChild(item);
  });

  renderAboutGallery();
}

// Shared by Experience and Education — same row shape, same click-to-expand
// behavior (see .about-entry/.about-entry-details, style.css). Clicking an
// entry with no `details` yet does nothing (.has-details is what actually
// makes it clickable, both visually via `cursor` and behaviorally below).
function renderAboutList(containerId, entries) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';

  entries.forEach((entry) => {
    const hasDetails = entry.details && entry.details.length > 0;

    const row = document.createElement('div');
    row.className = 'about-entry' + (hasDetails ? ' has-details' : '');

    const top = document.createElement('div');
    top.className = 'about-entry-row';

    const left = document.createElement('div');
    left.className = 'about-entry-left';

    // CuriooWorks' logo is plain black-on-white, so it needs its own
    // subtle border to read against the page (see config.js's own comment
    // on CONFIG.about.experience).
    const icon = document.createElement('img');
    icon.className = 'about-entry-icon' + (entry.company === 'CuriooWorks' ? ' about-entry-icon--bordered' : '');
    icon.src = entry.logo;
    icon.alt = '';

    const text = document.createElement('div');
    text.className = 'about-entry-text';
    text.innerHTML = `
      <span class="about-entry-company">${entry.company}</span>
      <span class="about-entry-sep">/</span>
      <span class="about-entry-role">${entry.role}</span>
    `;

    left.append(icon, text);

    const year = document.createElement('p');
    year.className = 'about-entry-year';
    year.textContent = entry.year;

    top.append(left, year);
    row.appendChild(top);

    if (hasDetails) {
      const wrap = document.createElement('div');
      wrap.className = 'about-entry-details-wrap';
      const details = document.createElement('ul');
      details.className = 'about-entry-details';
      entry.details.forEach((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        details.appendChild(li);
      });
      wrap.appendChild(details);
      row.appendChild(wrap);

      // wrap.scrollHeight is the content's real full height regardless of
      // its current (possibly collapsed-to-0) visible `height` — see
      // .about-entry-details-wrap's own comment (style.css) for why this
      // JS-measured height, not a bare CSS height:auto, is what actually
      // animates smoothly.
      row.addEventListener('click', () => {
        const isOpen = row.classList.toggle('is-open');
        wrap.style.height = isOpen ? `${wrap.scrollHeight}px` : '0px';
      });
    }

    container.appendChild(row);
  });
}

// Builds the item itself — called twice per entry (see renderAboutGallery)
// so the carousel track holds two full back-to-back copies, which is what
// makes the loop seamless (see .about-gallery-track's own comment, style.css).
function buildAboutGalleryItem(item) {
  const el = document.createElement('div');
  el.className = 'about-gallery-item';
  el.style.setProperty('--item-width', `${item.weight}px`);
  el.dataset.caption = item.caption;

  // The image lives in its own clipped wrapper, not directly on .about-gallery-item
  // — see that class's own comment (style.css) for why the hover shadow needs it split out.
  const inner = document.createElement('div');
  inner.className = 'about-gallery-item-inner';

  const img = document.createElement('img');
  img.src = item.src;
  img.alt = '';
  inner.appendChild(img);
  el.appendChild(inner);

  return el;
}

function renderAboutGallery() {
  const gallery = document.getElementById('aboutGallery');
  gallery.innerHTML = '';

  const track = document.createElement('div');
  track.className = 'about-gallery-track';

  // Copy 1 — what the row looks like at rest. Copy 2 is only ever seen
  // mid-scroll, never at a dead stop, so there's nothing for a visitor to
  // notice is "duplicated."
  CONFIG.about.gallery.forEach((item) => track.appendChild(buildAboutGalleryItem(item)));
  const firstItemOfSecondCopy = track.children.length;
  CONFIG.about.gallery.forEach((item) => track.appendChild(buildAboutGalleryItem(item)));

  gallery.appendChild(track);

  // Measured from the actual rendered layout (not computed from
  // CONFIG.about.gallery's own numbers) so it can't drift out of sync with
  // the real gap/item sizes — see --carousel-distance's own comment above.
  const distance = track.children[firstItemOfSecondCopy].offsetLeft - track.children[0].offsetLeft;
  track.style.setProperty('--carousel-distance', `${distance}px`);
}

// Typewriter transition: always deletes whatever the element currently
// shows, one character at a time, then types the new text in the same way
// — so hovering IN types the caption out, hovering OUT (target text: '')
// deletes it back down to nothing, and gliding from one gallery photo to
// another deletes the old caption and types the new one, all as a single
// consistent typing rhythm rather than an instant swap. `onDone` fires
// once the new text is fully typed (or, for an empty target, once it's
// fully deleted) — the gallery hover below uses that to hide the tooltip
// only after it's visibly finished deleting, not the instant the cursor
// leaves.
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

// Shows a small pill near the cursor while it's over a gallery photo that
// has a caption set — hidden entirely for one with an empty caption (most
// of them, until filled in from the debug panel) rather than showing an
// empty pill. ALSO drives the lift/scale/shadow hover flourish itself (via
// the .is-active class — see its own comment in style.css): unlike that
// caption pill, which disappears the instant the cursor leaves, the lifted
// photo should hold its "hovered" look for a beat afterward, per
// CONFIG.aboutGalleryHover.holdDuration — plain CSS :hover can't do that on
// its own, since it releases the moment the cursor actually leaves.
function mountAboutGalleryHover() {
  const gallery = document.getElementById('aboutGallery');
  const tooltip = document.getElementById('aboutGalleryTooltip');
  let activeItem = null;
  // One pending "release" timer per item, keyed by the item itself, so
  // re-entering an item before its hold finishes just cancels that timer
  // instead of the lift flickering off and back on.
  const releaseTimers = new WeakMap();

  gallery.addEventListener('mouseover', (e) => {
    const item = e.target.closest('.about-gallery-item');
    if (!item) return;

    clearTimeout(releaseTimers.get(item));
    item.classList.add('is-active');

    if (!item.dataset.caption) {
      activeItem = null;
      setTypewriterText(tooltip, '', { onDone: () => { tooltip.hidden = true; } });
      return;
    }
    activeItem = item;
    tooltip.hidden = false;
    setTypewriterText(tooltip, item.dataset.caption);
  });

  gallery.addEventListener('mouseout', (e) => {
    const item = e.target.closest('.about-gallery-item');
    if (item && !item.contains(e.relatedTarget)) {
      const timer = setTimeout(() => item.classList.remove('is-active'), CONFIG.aboutGalleryHover.holdDuration);
      releaseTimers.set(item, timer);
    }

    if (item === activeItem && !e.relatedTarget?.closest('.about-gallery-item')) {
      activeItem = null;
      setTypewriterText(tooltip, '', { onDone: () => { tooltip.hidden = true; } });
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (!activeItem) return;
    tooltip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
  });
}

// Same cursor-following caption pill as the gallery photos above
// (mountAboutGalleryHover) — reuses that same tooltip element, just for
// the single intro photo (which already has its own rotate-on-hover via
// plain CSS, so this only needs to handle the caption, not a lift/hold).
function mountAboutPhotoHover() {
  const photo = document.querySelector('.about-photo');
  const tooltip = document.getElementById('aboutGalleryTooltip');
  if (!photo.dataset.caption) return;

  let active = false;

  photo.addEventListener('mouseenter', () => {
    active = true;
    tooltip.hidden = false;
    setTypewriterText(tooltip, photo.dataset.caption);
  });

  photo.addEventListener('mouseleave', () => {
    active = false;
    setTypewriterText(tooltip, '', { onDone: () => { tooltip.hidden = true; } });
  });

  window.addEventListener('mousemove', (e) => {
    if (!active) return;
    tooltip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
  });
}

// Same reasoning as script.js's syncHeaderHeightVar (.site-header is
// position:fixed on every page) — duplicated here rather than shared, same
// as playground.js does, since it's only a few lines.
const siteHeaderEl = document.querySelector('.site-header');
function syncHeaderHeightVar() {
  const h = siteHeaderEl.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--header-height', `${h}px`);
}
syncHeaderHeightVar();
window.addEventListener('resize', syncHeaderHeightVar);

renderAboutPage();
mountAboutHeadingReplay();
mountAboutGalleryHover();
mountAboutPhotoHover();
// mountFooterSkyhook(); // hidden for now (see .footer-middle[hidden], index.html) — uncomment together with removing that attribute to bring it back
