// ============================================================================
// The bracket sequence: a series of "beats" shown one at a time inside ( ).
// Each beat belongs to a chapter (intro / design / code / art — "story" isn't
// built yet). Autoplay walks through beats in order; the dots below the
// brackets track progress through the current CHAPTER, not the beat.
// ============================================================================

const bracketEl = document.getElementById('bracket');
const bracketContentWrap = document.getElementById('bracketContentWrap');
const bracketContent = document.getElementById('bracketContent');
const dotsContainer = document.getElementById('chapterDots');
const playToggle = document.getElementById('playToggle');
const heroCenterV1 = document.getElementById('heroCenterV1'); // version 1's whole bracket sequence — see applyLandingVersion()

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- The chapters, in order. Dots are built from this list. ----
const CHAPTERS = [
  { id: 'intro', label: 'intro' },
  { id: 'design', label: 'design' },
  { id: 'code', label: 'code' },
  { id: 'art', label: 'art' },
  { id: 'story', label: 'story' },
];

// ---- The beats. "duration" is how long each stays on screen before
// autoplay advances (ms). "intro-reveal" is frames 3-6 of the original spec
// (hey, -> hey I'm chanel f. -> highlight -> signature) run as ONE
// continuous animation — see runIntroReveal() — so there's no blank gap
// between those stages. Durations are read live from CONFIG so the debug
// panel can edit them without rebuilding this array. ----
// Only the very first pause shows the "..." typing dots; every later
// inter-chapter pause is just plain empty brackets, per feedback point 3.
function getBeats() {
  const t = CONFIG.timing;
  return [
    { chapter: 'intro', type: 'empty', duration: t.emptyDuration },
    { chapter: 'intro', type: 'pause', duration: t.firstPauseDuration }, // the one "..." moment
    { chapter: 'intro', type: 'intro-reveal', duration: t.introRevealDuration },
    { chapter: 'design', type: 'empty', duration: t.chapterPauseDuration },
    // Computed, not a fixed number — see computeDesignFrameDuration, same
    // reasoning as the story beat below.
    { chapter: 'design', type: 'design-frame', duration: computeDesignFrameDuration() },
    { chapter: 'code', type: 'empty', duration: t.chapterPauseDuration },
    { chapter: 'code', type: 'code-sketch', duration: t.codeSingleDuration },
    { chapter: 'art', type: 'empty', duration: t.chapterPauseDuration },
    { chapter: 'art', type: 'collage', duration: t.collageDuration },
    { chapter: 'story', type: 'empty', duration: t.chapterPauseDuration },
    // Computed, not a fixed number — see computeStoryBeatDuration. A fixed
    // duration here would go stale (and cut the last sentence off) the
    // moment per-phrase speeds, pauses, or the reveal mode changed.
    { chapter: 'story', type: 'story-type', duration: computeStoryBeatDuration() },
  ];
}
// A live getter, not a snapshot — BEATS.length/BEATS[i] reads always see
// the latest CONFIG values (durations only; types/order are fixed).
// (BEATS itself is assigned further down, after STORY_LINES and
// computeStoryBeatDuration are defined — getBeats() needs those to compute
// the story beat's duration, and doesn't exist yet this early in the file.)
function refreshBeatDurations() {
  const fresh = getBeats();
  BEATS.forEach((beat, i) => {
    beat.duration = fresh[i].duration;
  });
}

function firstBeatOfChapter(chapterId) {
  return BEATS.findIndex((b) => b.chapter === chapterId);
}

// The chapter's actual content beat (e.g. the sketch, not the "( )" pause
// that precedes it) — what hovering a chapter word should jump to, since
// autoplay no longer resumes on its own to carry you past the pause.
function lastBeatOfChapter(chapterId) {
  return BEATS.map((b) => b.chapter).lastIndexOf(chapterId);
}

// ---- State ----
let currentIndex = 0;
let playing = true;
let advanceTimer = null;
let dotProgressRAF = null;

// ============================================================================
// Build the chapter dots once, from CHAPTERS
// ============================================================================
CHAPTERS.forEach((chapter) => {
  const dot = document.createElement('button');
  dot.className = 'chapter-dot';
  dot.dataset.chapter = chapter.id;
  dot.setAttribute('aria-label', `Jump to ${chapter.label}`);
  dot.addEventListener('click', () => jumpToChapter(chapter.id));
  dotsContainer.appendChild(dot);
});

function getDot(chapterId) {
  return dotsContainer.querySelector(`[data-chapter="${chapterId}"]`);
}

function makeSpan(text, className) {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
}

// Measures an element's natural content width, then animates the shared
// bracket wrap to that width. Called once for simple beats, and repeatedly
// during the intro reveal as its content keeps changing.
//
// `instant`: skips the transition entirely. Needed while typing — the
// springy/overshoot easing re-targets every ~35ms as each character is
// typed, and overshoot math applied to a constantly-moving target can
// make the wrap briefly narrower than the text actually is, clipping it
// behind the brackets. The growing-wider effect still reads as smooth
// because the steps are tiny and frequent; it just isn't eased per-step.
// `durationMs`/`easingArr`: overrides the wrap's normal (global) resize
// transition for this one call, so a specific moment — e.g. the signature
// reveal's stack insert — can resize in exact lockstep with another
// transition (the c/f slide) that has its own separate duration/bezier,
// instead of two different curves running at once and looking uncoordinated.
function resizeWrapTo(contentEl, { instant = false, durationMs, easingArr } = {}) {
  contentEl.style.width = 'max-content';
  const width = contentEl.getBoundingClientRect().width;
  contentEl.style.width = '';
  resizeWrapToWidth(width, { instant, durationMs, easingArr });
}

// Same end effect as resizeWrapTo, but takes an already-known width instead
// of measuring it from contentEl. Needed for wrapping text (the story
// chapter): measuring a WRAPPING child's width via `width:max-content` on
// the flex `#bracketContent` container is unreliable in browsers — it can
// collapse to far less than the text's actual rendered width. So the story
// beat measures its own width (see measureNowrapWidth) and calls this
// directly instead of going through resizeWrapTo.
function resizeWrapToWidth(width, { instant = false, durationMs, easingArr } = {}) {
  if (instant) {
    const prevTransition = bracketContentWrap.style.transition;
    bracketContentWrap.style.transition = 'none';
    bracketContentWrap.style.width = `${width}px`;
    void bracketContentWrap.offsetWidth; // flush so the "none" transition is actually applied
    bracketContentWrap.style.transition = prevTransition;
  } else if (durationMs != null && easingArr != null) {
    const prevTransition = bracketContentWrap.style.transition;
    bracketContentWrap.style.transition = `width ${durationMs}ms ${bez(easingArr)}`;
    bracketContentWrap.style.width = `${width}px`;
    setTimeout(() => {
      bracketContentWrap.style.transition = prevTransition;
    }, durationMs);
  } else {
    bracketContentWrap.style.width = `${width}px`;
  }
}

// Measures how wide `text` would be on a single line (no wrapping) using
// the exact font as .bracket-text.is-story, via a hidden offscreen clone.
// Used so the story beat can cap its wrap width at CONFIG.story.maxWidth
// without ever asking the flex container for "max-content".
function measureNowrapWidth(text) {
  const probe = document.createElement('span');
  probe.className = 'bracket-text is-story';
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  probe.style.whiteSpace = 'nowrap';
  probe.style.maxWidth = 'none';
  probe.textContent = text;
  // Appended inside #bracket (not document.body) so it inherits the real
  // font-size/letter-spacing from .bracket — those are set once on the
  // ancestor and inherited, so measuring outside it gives the wrong font
  // entirely (body's 16px instead of the bracket's 48px).
  bracketEl.appendChild(probe);
  const width = probe.getBoundingClientRect().width;
  bracketEl.removeChild(probe);
  return width;
}

// For content that keeps growing on its OWN (a photo scaling up, a collage
// spreading out), one resize call makes the brackets jump ahead of the
// content. This re-measures every frame for `durationMs`, so the brackets
// track the content's actual current size the whole time it's animating.
function trackResize(contentEl, durationMs) {
  const start = performance.now();
  (function tick(now) {
    resizeWrapTo(contentEl);
    if (now - start < durationMs) requestAnimationFrame(tick);
  })(start);
}

// FLIP: given an element that's already in its NEW position, and the
// bounding rect it used to have, slides it smoothly from old to new. Used
// so "c" and "f." visibly glide to their new spots instead of snapping.
function slideFrom(el, beforeRect, durationMs) {
  const afterRect = el.getBoundingClientRect();
  const dx = beforeRect.left - afterRect.left;
  if (Math.abs(dx) < 0.5) return;
  const sig = CONFIG.signature;
  el.style.transition = 'none';
  el.style.transform = `translateX(${dx}px)`;
  requestAnimationFrame(() => {
    el.style.transition = `transform ${durationMs}ms ${bez(sig.slideEasing)}`;
    el.style.transform = 'translateX(0)';
  });
}

// ============================================================================
// Content builders for the simple (non-intro) beats — each returns a
// detached DOM node so it can be measured before swapping in.
// ============================================================================

function buildEmpty() {
  const span = document.createElement('span');
  span.className = 'bracket-text';
  span.innerHTML = '&nbsp;';
  return span;
}

function buildPause() {
  const span = document.createElement('span');
  span.className = 'bracket-text';
  span.textContent = '...';
  return span;
}

// The signature photos, all in the same spot (no stacking offsets) — they
// cycle one at a time, each fading in as the previous fades out.
// signature-5 is last, so it's the one left showing at the end.
function buildSignatureStack() {
  const stack = document.createElement('div');
  stack.className = 'image-stack is-small';
  const photos = ['assets/signature-2.png', 'assets/signature-3.jpeg', 'assets/signature-1.jpg', 'assets/signature-5.jpg'];
  photos.forEach((src) => {
    const img = document.createElement('img');
    img.className = 'stacked-photo';
    img.src = src;
    img.alt = '';
    stack.appendChild(img);
  });
  return stack;
}

// Cycles through the stack's photos one at a time: each becomes visible
// while the one before it is hidden, fast (CONFIG.signature.revealDuration
// is the crossfade speed; revealStagger is how long each one stays up).
function animateSignatureCrossfade(container) {
  const imgs = Array.from(container.querySelectorAll('.stacked-photo'));
  imgs.forEach((img, i) => {
    setTimeout(() => {
      imgs.forEach((other, j) => other.classList.toggle('is-visible', j === i));
    }, i * CONFIG.signature.revealStagger);
  });
}

// Instantly shows just the last photo, no cycling — used when jumping
// straight to this beat rather than playing the reveal.
function showSignatureFinalPhoto(container) {
  const imgs = Array.from(container.querySelectorAll('.stacked-photo'));
  imgs.forEach((img, i) => img.classList.toggle('is-visible', i === imgs.length - 1));
}

// Full "c [stack] f." shown instantly (e.g. jumping straight to this beat
// without replaying the typewriter).
function buildSignatureFinal() {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'center';
  const c = makeSpan('c', 'signature-letter is-colored');
  const f = makeSpan('f.', 'signature-letter is-colored');
  const stack = buildSignatureStack();
  wrap.append(c, stack, f);
  showSignatureFinalPhoto(stack);
  return wrap;
}

// The live p5 sketch (code-sketch.js) for the code chapter. The wrap's
// height tracks CONFIG.codeSingle.size like the old static image did; the
// sketch itself always runs at its native 900x1200 and gets scaled down
// to fit via mountCodeSketch(), called once this is attached to the DOM.
let activeCodeSketch = null;
let codeSketchToken = 0; // invalidates a pending "turn overflow back on" timer (see mountCodeSketch) if the beat changes again before it fires

function destroyActiveCodeSketch() {
  codeSketchToken++;
  if (activeCodeSketch) {
    activeCodeSketch.destroy();
    activeCodeSketch = null;
  }
  bracketContentWrap.classList.remove('allow-code-sketch-overflow');
}

// ============================================================================
// The "design" chapter: mimics drawing a frame in Figma. A cursor (with a
// name tag riding next to it) drags from the box's top-left corner out to
// its bottom-right, growing a blank, blue-bordered rectangle as it goes.
// The rectangle stays blank the whole time it's being dragged — only once
// it reaches full size do the cursor/tag/border fade out as the video fades
// in to fill it. Every timing/easing value comes from CONFIG.designFrame,
// tunable live in the debug panel.
// ============================================================================
const DESIGN_VIDEO_SRC = 'assets/design-video.mp4';

function buildDesignFrame() {
  const box = document.createElement('div');
  box.className = 'design-frame-box';

  const rect = document.createElement('div');
  rect.className = 'design-frame-rect';

  const video = document.createElement('video');
  video.className = 'design-frame-video';
  video.src = DESIGN_VIDEO_SRC;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  // Deliberately NOT the `autoplay` attribute: that would start it the
  // instant this element exists, mid-way through whatever other setup is
  // still happening — mountDesignFrame starts it explicitly instead, right
  // as the frame begins drawing (still invisible), always from currentTime
  // 0. That's what makes the reveal deterministic — the same moment of
  // footage every time — AND gives the decoder a head start before the
  // video is actually shown.
  rect.appendChild(video);

  // Figma-style corner handles, all 4 — each is just CSS-positioned at one
  // of the rect's own corners (as a % of ITS current size), so the ones on
  // the growing edges ride along with the rect's width/height transition
  // automatically, no JS needed to keep them synced.
  ['tl', 'tr', 'bl', 'br'].forEach((corner) => {
    const handle = document.createElement('div');
    handle.className = `design-frame-handle design-frame-handle-${corner}`;
    rect.appendChild(handle);
  });

  box.appendChild(rect);

  const cursor = document.createElement('div');
  cursor.className = 'design-frame-cursor';
  // The inner ".design-frame-cursor-float" wrapper is what actually gets
  // the idle bob (a CSS @keyframes animation, added once dragging ends —
  // see mountDesignFrame): animations override an element's own inline
  // transform while they run, so the bob has to live on a CHILD of the
  // element mountDesignFrame positions via inline transform, not on that
  // element itself, or the two would fight over the same property.
  // The glyph itself is the user-supplied cursor icon (Group.svg); its own
  // top-left corner is the "tip", so positioning this wrapper's top-left at
  // a point is enough to anchor the tip there, no extra offset math needed.
  cursor.innerHTML = `
    <div class="design-frame-cursor-float">
      <svg class="design-frame-cursor-arrow" width="28" height="28" viewBox="0 0 14 14" fill="none" overflow="visible">
        <path d="M1.21894 3.78585L3.61894 10.3125C4.35227 12.3192 4.71894 13.3192 5.39894 13.3392C6.06972 13.3589 6.48102 12.3991 7.29836 10.4917L7.33227 10.4125L7.61894 9.75251C7.9256 9.02585 8.0856 8.65918 8.35227 8.38585C8.62233 8.11579 8.97699 7.96287 9.68632 7.65704L9.71227 7.64585L10.4456 7.32585L10.4579 7.32057C12.403 6.48409 13.3789 6.06444 13.3589 5.39252C13.3389 4.71251 12.3389 4.34585 10.3389 3.61918L3.7856 1.21918C2.03894 0.579181 1.1656 0.259181 0.71227 0.712515C0.258937 1.16585 0.578937 2.03918 1.21894 3.78585Z" fill="var(--cfg-theme-color, #ff2e8a)" stroke="var(--cfg-theme-color, #ff2e8a)" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="design-frame-cursor-tag">chanel</span>
    </div>
  `;
  box.appendChild(cursor);

  return box;
}

let designFrameToken = 0;

function destroyActiveDesignFrame() {
  designFrameToken++; // any in-flight drag/reveal step sees a stale token and stops
  bracketContentWrap.classList.remove('allow-design-frame-overflow');
}

// Drag out + hold + drag back in, once — computed fresh from CONFIG so it
// never goes stale if timings change (same reasoning as
// computeStoryBeatDuration).
function computeDesignFrameDuration() {
  const df = CONFIG.designFrame;
  return (
    df.cursorStartDelay + df.growDuration + df.revealFadeDuration + df.holdDuration +
    df.closeFadeDuration + df.closeDuration
  );
}

function mountDesignFrame(container) {
  const myToken = ++designFrameToken;
  const box = container; // buildDesignFrame() returns the box itself, not a wrapper around it
  const rect = container.querySelector('.design-frame-rect');
  const cursor = container.querySelector('.design-frame-cursor');
  const cursorFloat = cursor.querySelector('.design-frame-cursor-float');
  const video = rect.querySelector('.design-frame-video');
  const df = CONFIG.designFrame;

  if (prefersReducedMotion) {
    const boxRect = box.getBoundingClientRect();
    rect.style.transition = 'none';
    rect.style.width = `${boxRect.width}px`;
    rect.style.height = `${boxRect.height}px`;
    video.style.opacity = '1';
    video.play().catch(() => {}); // browser may refuse autoplay on a backgrounded tab — harmless, nothing to recover
    cursor.style.display = 'none'; // no drag was simulated, so there's nowhere meaningful to put it
    return;
  }

  // The cursor/tag briefly sit past the box's own right edge (the tag
  // trails to the right of the arrow tip) — same "lift the clip for this
  // one beat" pattern as allow-code-sketch-overflow/allow-signature-grow-
  // overflow elsewhere in this file, removed again by destroyActiveDesignFrame.
  bracketContentWrap.classList.add('allow-design-frame-overflow');

  // The box's own size is fixed (CSS, via --cfg-design-size) — measuring it
  // once up front gives both the exact pixel target to grow/shrink the
  // rect to (dragOpen/dragClose, below) and the exact pixel distance the
  // cursor needs to travel to stay locked to that corner throughout.
  const boxRect = box.getBoundingClientRect();

  // The cursor trails the corner it's dragging by a constant gap (applied
  // to both its start and end position), rather than sitting exactly on
  // top of it — same "the pointer doesn't touch the handle it's moving" gap
  // Figma's own cursor has. Since it's the SAME constant at both ends, the
  // cursor still stays perfectly locked to the growing/shrinking corner
  // throughout (just offset), without needing to change how the two ends
  // are tracked.
  const cursorGap = 10;
  const startTransform = `translate(${cursorGap}px, ${cursorGap}px)`;
  const endTransform = `translate(${boxRect.width + cursorGap}px, ${boxRect.height + cursorGap}px)`;

  cursor.style.transition = 'none';
  cursor.style.transform = startTransform;

  // Starts decoding/playing now, while still invisible (opacity 0) — not
  // at reveal time. Always resetting to 0 here is what makes the reveal
  // deterministic (no more "wherever it happened to already be" from
  // autoplaying since creation); starting it THIS early, rather than right
  // when the opacity fade begins, also gives the decoder a full
  // cursorStartDelay + growDuration head start, so the first frame it
  // shows is already stable instead of catching it mid-decode.
  video.currentTime = 0;
  video.play().catch(() => {}); // browser may refuse autoplay on a backgrounded tab — harmless, nothing to recover

  function dragOpen() {
    if (myToken !== designFrameToken) return;
    cursor.style.transition = `transform ${df.growDuration}ms ${bez(df.growEasing)}`;
    cursor.style.transform = endTransform;
    // Explicit pixels, not '100%' — a percentage TARGET is what was making
    // this transition unreliable (it would set correctly as a style value
    // but never actually animate/resolve on screen). Same reasoning as
    // resizeWrapToWidth elsewhere in this file, which always animates to a
    // measured pixel value for exactly this reason.
    rect.style.transition = `width ${df.growDuration}ms ${bez(df.growEasing)}, height ${df.growDuration}ms ${bez(df.growEasing)}`;
    rect.style.width = `${boxRect.width}px`;
    rect.style.height = `${boxRect.height}px`;
    setTimeout(reveal, df.growDuration);
  }

  function reveal() {
    if (myToken !== designFrameToken) return;
    // Frame's fully drawn: the video fades in to fill it (already playing
    // since before dragOpen — see the comment above — so there's no decode
    // lag right as it becomes visible). The frame's border/handles stay
    // exactly as they are — per feedback, only the video animates here.
    // The cursor/tag start a gentle idle float, as a "still here, just
    // resting" cue, until it's time to close back up.
    //
    // Explicitly set to 0 with no transition, force the browser to flush
    // that (reading offsetHeight), THEN set the real transition + target
    // opacity — same instant-then-animate pattern as resizeWrapToWidth's
    // "instant" branch, above. A forced reflow, not requestAnimationFrame:
    // rAF can be delayed indefinitely on a backgrounded/throttled tab,
    // which would leave the video stuck invisible forever; a reflow read
    // is synchronous and always completes before the next line runs.
    video.style.transition = 'none';
    video.style.opacity = '0';
    void video.offsetHeight;
    video.style.transition = `opacity ${df.revealFadeDuration}ms ease`;
    video.style.opacity = '1';
    cursorFloat.classList.add('is-floating');
    setTimeout(closeFadeOut, df.revealFadeDuration + df.holdDuration);
  }

  function closeFadeOut() {
    if (myToken !== designFrameToken) return;
    // Closing starts the same way opening ended, in reverse: the video
    // fades back out first (and stops, since it's about to be invisible
    // again), THEN the drag retraces its path — "原路返回", the same route
    // back. Stopping the float here (not later) matters: a CSS animation
    // keeps overriding an element's inline transform while it's attached,
    // so the next step's transform-based drag-back wouldn't take effect
    // until this class comes off.
    cursorFloat.classList.remove('is-floating');
    video.style.transition = `opacity ${df.closeFadeDuration}ms ease`;
    video.style.opacity = '0';
    setTimeout(() => {
      if (myToken !== designFrameToken) return;
      video.pause();
    }, df.closeFadeDuration);
    setTimeout(dragClose, df.closeFadeDuration);
  }

  function dragClose() {
    if (myToken !== designFrameToken) return;
    cursor.style.transition = `transform ${df.closeDuration}ms ${bez(df.closeEasing)}`;
    cursor.style.transform = startTransform;
    rect.style.transition = `width ${df.closeDuration}ms ${bez(df.closeEasing)}, height ${df.closeDuration}ms ${bez(df.closeEasing)}`;
    rect.style.width = '0';
    rect.style.height = '0';
  }

  setTimeout(dragOpen, df.cursorStartDelay);
}

// ============================================================================
// The "story" chapter: 3 short true micro-stories that type in, hold, then
// erase from the end, then type the next one — looping for as long as the
// beat is active. A token guards against orphaned timers still running
// after the beat has already moved on (same pattern as the code sketch's
// teardown, just without a p5 instance to destroy).
// ============================================================================
// Each story is pre-broken into exact lines, matching Figma frames 14/15/16
// one-for-one — NOT auto-wrapped by CSS. Auto-wrap (white-space:normal +
// max-width) was tried first and dropped: the wrap point depends on the
// container's width at that instant, which drifted from Figma's chosen
// breaks and also tripped a flexbox sizing bug (see style.css's
// .bracket-content-wrap comment). Typing/erasing walks a single flat
// character count across all of a story's lines; see computeBoundaries.
// Each story sentence is an array of lines (matching Figma's exact line
// breaks), and each line is an array of "phrases" — comma/colon-separated
// chunks, each with its own `id`. Every phrase gets its own typing speed
// (CONFIG.story.phraseSpeeds[id], tunable in the debug panel), so e.g.
// "2 years," can type faster or slower than "1 topic" in the same line.
// Joining a line's phrase texts back together reproduces the exact original
// line text (phrases after the first carry their own leading space).
const STORY_LINES = [
  [
    [{ id: 'iDesign', text: 'i design digital products by day,' }],
    [{ id: 'recipes', text: 'and recipes by night.' }],
  ],
  [
    [
      { id: 'twoYears', text: '2 years,' },
      { id: 'fourProjects', text: ' 4 projects,' },
      { id: 'oneTopic', text: ' 1 topic' },
    ],
    [{ id: 'noOneTalks', text: 'no one talks about:' }],
    [{ id: 'restroom', text: 'restroom experiences.' }],
  ],
  [
    // `pauseAfter`: this line has no trailing "," or ":" to trigger the
    // usual pause, but it's still its own beat before "make generative
    // visuals." continues — so it pauses unconditionally (see
    // computePhraseBoundaries / typeForward's `isPause` check).
    [{ id: 'iFirstLearned', text: 'i first learned coding to', pauseAfter: true }],
    [{ id: 'generativeVisuals', text: 'make generative visuals.' }],
  ],
];

function lineText(line) {
  return line.map((p) => p.text).join('');
}

// Exact substrings to color in the theme color wherever they appear across
// STORY_LINES — matched against each line's full text (not per-phrase, since
// a couple of these are only PART of a phrase, e.g. "digital products" is
// the tail end of the "iDesign" phrase, not all of it).
const STORY_HIGHLIGHTS = ['digital products', 'recipes', 'restroom experiences', 'generative visuals'];

// Builds the DOM content for one story line, wrapping whichever part of
// `visibleText` (what's been typed so far) falls inside a STORY_HIGHLIGHTS
// match against `fullLineText` (the line's final, complete text) in a
// .story-highlight span — so the color appears mid-typing too, not only
// once the whole phrase is on screen. Returns a DocumentFragment, same as
// what a caller would otherwise build by hand with createTextNode/append.
function buildStoryLineContent(fullLineText, visibleText) {
  const ranges = STORY_HIGHLIGHTS.map((phrase) => fullLineText.indexOf(phrase))
    .map((start, i) => (start === -1 ? null : { start, end: start + STORY_HIGHLIGHTS[i].length }))
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);

  const frag = document.createDocumentFragment();
  let pos = 0;
  ranges.forEach(({ start, end }) => {
    if (start >= visibleText.length) return; // this highlight hasn't been typed up to yet
    if (pos < start) frag.appendChild(document.createTextNode(visibleText.slice(pos, start)));
    const visibleEnd = Math.min(end, visibleText.length);
    const span = document.createElement('span');
    span.className = 'story-highlight';
    span.textContent = visibleText.slice(start, visibleEnd);
    frag.appendChild(span);
    pos = visibleEnd;
  });
  if (pos < visibleText.length) frag.appendChild(document.createTextNode(visibleText.slice(pos)));
  return frag;
}

// Flattens one story's lines into a single ordered phrase list — the order
// phrases are typed in. Shared by computePhraseBoundaries (typing speed
// lookup) and the debug panel (one slider per phrase, across all stories).
function flattenStoryLines(storyLines) {
  return storyLines.flatMap((line) => line);
}

function allStoryPhrases() {
  return STORY_LINES.flatMap(flattenStoryLines);
}

let storyToken = 0;

function destroyActiveStory() {
  storyToken++; // any in-flight typeForward/eraseBackward step sees a stale token and stops
}

let introRevealToken = 0;

// The intro-reveal/signature sequence (runIntroReveal, below) chains many
// nested setTimeouts over ~2.5s (typing -> highlight -> collapse -> stack
// insert -> slide). Unlike the story/code-sketch beats, none of those
// steps used to check whether this beat was still the active one — so
// leaving the beat early (autoplay moving on, or a dot/word jump) let
// every still-pending step keep firing anyway, each one mutating the
// SAME shared bracketContent/bracketContentWrap that a LATER, completely
// different beat (e.g. the story chapter) is by then using — clobbering
// its content/width at an arbitrary later moment for no visible reason.
// Every step below now checks this token first, same pattern as
// storyToken/codeSketchToken.
function destroyActiveIntroReveal() {
  introRevealToken++;
}

// For a set of line-text strings, returns each line's [start, end) position
// in the single flat character count used to drive typing (no separator
// between lines — the break itself IS the boundary, there's no space to type).
function computeBoundaries(lines) {
  let acc = 0;
  return lines.map((line) => {
    const b = { start: acc, end: acc + line.length };
    acc += line.length;
    return b;
  });
}

// Same flat character count as computeBoundaries, but per PHRASE instead of
// per line — used to look up which phrase (and therefore which speed) the
// character at a given index belongs to.
function computePhraseBoundaries(storyLines) {
  let acc = 0;
  return flattenStoryLines(storyLines).map((phrase) => {
    const b = { id: phrase.id, start: acc, end: acc + phrase.text.length, pauseAfter: !!phrase.pauseAfter };
    acc += phrase.text.length;
    return b;
  });
}

function phraseSpeedAt(phraseBoundaries, idx) {
  const p = phraseBoundaries.find((b) => idx >= b.start && idx < b.end);
  const speeds = CONFIG.story.phraseSpeeds || {};
  if (!p || speeds[p.id] == null) return CONFIG.story.typeSpeed;
  return speeds[p.id];
}

// Returns the flat character-count "stops" typing advances through, one
// reveal step per stop — same flat index space as computeBoundaries. The
// reveal mode decides the step's size:
//  - 'letter': every single character (the original behavior)
//  - 'word':   whole words at once, never crossing a LINE break (so word
//              reveal still respects Figma's exact line breaks)
//  - 'phrase': whole phrases at once (the same chunks phraseSpeeds keys off)
function computeRevealStops(storyLines, mode) {
  const lines = storyLines.map(lineText);
  const lineBoundaries = computeBoundaries(lines);
  const total = lineBoundaries[lineBoundaries.length - 1].end;

  if (mode === 'phrase') {
    return computePhraseBoundaries(storyLines).map((b) => b.end);
  }

  if (mode === 'word') {
    const stops = [];
    lines.forEach((text, i) => {
      const base = lineBoundaries[i].start;
      const words = text.match(/\S+\s*/g) || [text];
      let acc = 0;
      words.forEach((w) => {
        acc += w.length;
        stops.push(base + acc);
      });
    });
    return stops;
  }

  // 'letter' (default): one stop per character
  const stops = [];
  for (let i = 1; i <= total; i++) stops.push(i);
  return stops;
}

function measureLinesMaxWidth(lines) {
  return Math.max(...lines.map(measureNowrapWidth));
}

// Finds the character at flat index `idx` across `lines` (via `boundaries`)
// — used to check "was the letter just revealed a comma?" and pause, the
// same way the intro pauses after typing "hey,". Also used (without any DOM)
// by computeStoryTypeDuration, to predict how long typing will take.
function charAt(lines, boundaries, idx) {
  const i = boundaries.findIndex((b) => idx >= b.start && idx < b.end);
  if (i === -1) return '';
  return lines[i][idx - boundaries[i].start];
}

// Pure (no DOM) simulation of typeForward's delay logic — sums up exactly
// how long typing one story's sentence will take to fully reveal, for the
// CURRENT config (mode, per-phrase speeds, comma/colon/pauseAfter pauses).
// Used so the story beat's overall duration can be computed instead of
// hand-tuned, and therefore never goes stale as those settings change.
function computeStoryTypeDuration(storyLines, mode) {
  const lines = storyLines.map(lineText);
  const boundaries = computeBoundaries(lines);
  const phraseBoundaries = computePhraseBoundaries(storyLines);
  const stops = computeRevealStops(storyLines, mode);
  const story = CONFIG.story;
  let total = 0;
  let prevN = 0;
  for (let i = 0; i < stops.length; i++) {
    const n = stops[i];
    const lastChar = prevN > 0 ? charAt(lines, boundaries, prevN - 1) : '';
    const speed = prevN > 0 ? phraseSpeedAt(phraseBoundaries, prevN - 1) : story.typeSpeed;
    const endedPhrase = phraseBoundaries.find((b) => b.end === prevN);
    const isPause = lastChar === ',' || lastChar === ':' || !!(endedPhrase && endedPhrase.pauseAfter);
    if (mode === 'letter') {
      total += isPause ? story.pauseAfterComma : speed;
    } else {
      total += speed * (n - prevN) + (isPause ? story.pauseAfterComma : 0);
    }
    prevN = n;
  }
  return total;
}

// One full pass through every story in STORY_LINES (type + hold + erase +
// pause before the next one) — the story-type beat's duration, computed
// fresh from the CURRENT config rather than a fixed number that can go
// stale (and silently cut the last sentence off) whenever speeds/pauses
// change. Erasing is always letter-by-letter regardless of reveal mode.
function computeStoryBeatDuration() {
  const story = CONFIG.story;
  const mode = story.mode || 'letter';
  return STORY_LINES.reduce((total, storyLines) => {
    const lines = storyLines.map(lineText);
    const totalChars = lines.reduce((sum, l) => sum + l.length, 0);
    return (
      total +
      computeStoryTypeDuration(storyLines, mode) +
      story.holdAfterTyped +
      totalChars * story.eraseSpeed +
      story.pauseBeforeNext
    );
  }, 0);
}

// Now that getBeats()'s dependencies (STORY_LINES, computeStoryBeatDuration)
// all exist, this is the actual, one-and-only assignment of BEATS.
let BEATS = getBeats();

function runStoryType(span, token) {
  const story = CONFIG.story;
  let lineIndex = 0;

  // Same cursor element/style/blink as the intro's typewriter (.typing-cursor
  // in style.css) — stays attached through the whole type/erase loop, not
  // just the first line, since there's always a "current position". It's
  // re-appended to whichever line div is currently being typed, so it
  // always sits right after the last typed character — same as the intro.
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';
  cursor.style.height = '1em';

  // Renders exactly `n` characters typed across `lines` (per computeBoundaries
  // boundaries), one <div> per line that's been reached. A line only
  // appears once typing has reached it, so the cursor ends up on the last
  // div actually rendered — i.e. wherever typing currently is.
  //
  // Resizes the wrap EVERY call (instant), to the widest currently-visible
  // line — same as the intro's typewriter (resizeWrapTo on every
  // keystroke). A single upfront resize to the sentence's final width was
  // tried instead, but that one-shot measurement could race or land wrong
  // (e.g. before layout settled), leaving the brackets stuck too small for
  // the whole sentence with no per-step correction to catch it.
  function renderPartial(lines, boundaries, n) {
    span.innerHTML = '';
    let activeLine = null;
    let maxWidth = 0;
    lines.forEach((lineText, i) => {
      const b = boundaries[i];
      if (n <= b.start) return; // not reached yet
      const visibleLen = Math.min(lineText.length, n - b.start);
      const visibleText = lineText.slice(0, visibleLen);
      const lineEl = document.createElement('div');
      lineEl.className = 'story-line';
      lineEl.appendChild(buildStoryLineContent(lineText, visibleText));
      span.appendChild(lineEl);
      activeLine = lineEl;
      maxWidth = Math.max(maxWidth, measureNowrapWidth(visibleText));
    });
    if (!activeLine) {
      activeLine = document.createElement('div');
      activeLine.className = 'story-line';
      span.appendChild(activeLine);
    }
    activeLine.appendChild(cursor);
    resizeWrapToWidth(Math.min(maxWidth, story.maxWidth), { instant: true });
  }

  // Advances through `stops` (see computeRevealStops) one at a time, each
  // stop revealing up to that many characters. `,` and `:` both trigger the
  // same extra pause (like the intro's pause after "hey,").
  //
  // 'letter' mode keeps its original feel exactly: the pause REPLACES that
  // step's speed-based delay (one beat, not a wait-then-pause). 'word' and
  // 'phrase' steps cover many characters at once, so there the delay scales
  // with how much text that step just revealed (speed × chars), and the
  // comma/colon pause ADDS on top of that as an extra beat afterward.
  function typeForward(lines, boundaries, phraseBoundaries, stops, mode, done) {
    let i = 0;
    (function step() {
      if (token !== storyToken) return;
      const prevN = i === 0 ? 0 : stops[i - 1];
      renderPartial(lines, boundaries, prevN);
      const lastChar = prevN > 0 ? charAt(lines, boundaries, prevN - 1) : '';
      const speed = prevN > 0 ? phraseSpeedAt(phraseBoundaries, prevN - 1) : story.typeSpeed;
      // A phrase can also force a pause even without a trailing "," or ":"
      // (e.g. "i first learned coding to" — see its `pauseAfter` flag).
      const endedPhrase = phraseBoundaries.find((b) => b.end === prevN);
      const isPause = lastChar === ',' || lastChar === ':' || !!(endedPhrase && endedPhrase.pauseAfter);
      i++;
      if (i <= stops.length) {
        let delay;
        if (mode === 'letter') {
          delay = isPause ? story.pauseAfterComma : speed;
        } else {
          const charsThisStep = stops[i - 1] - prevN;
          delay = speed * charsThisStep + (isPause ? story.pauseAfterComma : 0);
        }
        setTimeout(step, delay);
      } else done();
    })();
  }

  function eraseBackward(lines, boundaries, total, done) {
    let n = total;
    (function step() {
      if (token !== storyToken) return;
      renderPartial(lines, boundaries, n);
      n--;
      if (n >= 0) setTimeout(step, story.eraseSpeed);
      else done();
    })();
  }

  function playLine() {
    if (token !== storyToken) return;
    const storyLines = STORY_LINES[lineIndex % STORY_LINES.length];
    const lines = storyLines.map(lineText);
    const boundaries = computeBoundaries(lines);
    const phraseBoundaries = computePhraseBoundaries(storyLines);
    const total = boundaries[boundaries.length - 1].end;
    const mode = story.mode || 'letter';
    const stops = computeRevealStops(storyLines, mode);
    typeForward(lines, boundaries, phraseBoundaries, stops, mode, () => {
      if (token !== storyToken) return;
      setTimeout(() => {
        if (token !== storyToken) return;
        eraseBackward(lines, boundaries, total, () => {
          if (token !== storyToken) return;
          lineIndex++;
          setTimeout(playLine, story.pauseBeforeNext);
        });
      }, story.holdAfterTyped);
    });
  }

  playLine();
}

function renderStoryBeat({ skipAnimation }) {
  const myToken = ++storyToken;

  if (skipAnimation || prefersReducedMotion) {
    bracketContent.innerHTML = '';
    const span = document.createElement('span');
    span.className = 'bracket-text is-story';
    const firstLines = STORY_LINES[0].map(lineText);
    firstLines.forEach((text) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'story-line';
      lineEl.appendChild(buildStoryLineContent(text, text));
      span.appendChild(lineEl);
    });
    bracketContent.appendChild(span);
    const width = Math.min(measureLinesMaxWidth(firstLines), CONFIG.story.maxWidth);
    resizeWrapToWidth(width);
    bracketContent.classList.remove('is-hidden');
    return;
  }

  bracketContent.classList.add('is-hidden');
  setTimeout(() => {
    if (myToken !== storyToken) return; // a newer beat already took over
    bracketContent.innerHTML = '';
    const span = document.createElement('span');
    span.className = 'bracket-text is-story';
    bracketContent.appendChild(span);
    bracketContentWrap.style.width = '24px';
    bracketContent.classList.remove('is-hidden');
    runStoryType(span, myToken);
  }, CONFIG.bracket.fadeDuration);
}

// `getActiveSketch` resolves to whichever sketch instance these sliders
// should actually drive — defaults to v1's `activeCodeSketch`, but v2's
// mountV2CodeSketch passes its own getter instead. Without this, both
// versions' sliders would hardcode a reference to v1's variable — fine
// for v1, but a no-op in v2 (activeCodeSketch is null there; the real
// instance lives in `activeV2CodeSketch`, a completely separate variable).
function buildCodeSketchWrap(getActiveSketch = () => activeCodeSketch) {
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
// the box's own top-left. Shared by the v1 code chapter (mountCodeSketch)
// and v2's persistent sketch (mountV2CodeSketch) — both display the exact
// same crop, just in differently-managed boxes. Must run AFTER sketchBox is
// in the DOM (needs a real measured height — vh can't be computed from CSS
// alone), and the caller's own box CSS controls the height this reads.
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

function mountCodeSketch(outer) {
  const sketchBox = outer.querySelector('.code-sketch');
  const canvasHolder = outer.querySelector('.code-sketch-canvas-holder');
  scaleCodeSketchHolder(sketchBox, canvasHolder);

  destroyActiveCodeSketch();
  // Let the ball be dragged beyond the small crop window without getting
  // visually clipped — per feedback, its draggable area should feel like
  // the whole hero, not just this tight box. .bracket-content-wrap clips
  // horizontally (overflow-x:hidden) for every OTHER beat's resize
  // animation, so this only lifts that clip while the code sketch itself
  // is the active beat (destroyActiveCodeSketch(), just above, is what
  // removes it again on the way out — after it, not before, or it'd be
  // removed again immediately).
  // Delayed, not immediate: renderBeat() calls this (via fadeInAndAnimate)
  // CONFIG.bracket.fadeHold ms after starting the wrap's width-resize
  // transition, which itself takes CONFIG.bracket.resizeDuration ms —
  // fadeHold is shorter, so the resize is still running when we land here.
  // Flipping to overflow:visible mid-resize un-clips the tail end of that
  // animation, so the brackets visibly stop cropping the content while
  // still narrowing. Waiting out the remainder keeps this beat's resize
  // looking the same as every other beat's.
  const resizeRemaining = Math.max(0, CONFIG.bracket.resizeDuration - CONFIG.bracket.fadeHold);
  const myToken = codeSketchToken;
  setTimeout(() => {
    if (myToken !== codeSketchToken) return; // beat already changed again — don't re-enable overflow for whatever's showing now
    bracketContentWrap.classList.add('allow-code-sketch-overflow');
  }, resizeRemaining);
  activeCodeSketch = createCodeSketch(canvasHolder, {
    ballCount: CONFIG.codeSingle.ballCount,
    speed: CONFIG.codeSingle.speed,
    ballSize: CONFIG.codeSingle.ballSize,
    mode: CONFIG.codeSingle.mode,
  });

  // This controls element is BRAND NEW (built fresh in buildCodeSketchWrap)
  // — it doesn't carry the `is-hidden` class that scrolling away from the
  // hero would already have added to the previous one. Autoplay rebuilds
  // this beat every loop (~20s) no matter where the page is scrolled to,
  // so without this, sliders fixed to the viewport would pop back in over
  // Featured Work/the footer each time the code beat replays, until the
  // visitor's next scroll. Syncing right away (instead of waiting on the
  // next 'scroll' event) closes that gap.
  outer.querySelector('.code-sketch-controls').classList.toggle('is-hidden', window.scrollY > 0);
}

// ============================================================================
// Version 2's hero center (CONFIG.site.version — see applyLandingVersion,
// below): just the code sketch + its two sliders, persistently — not tied
// to a beat's lifecycle the way v1's code chapter is, so this is a much
// simpler mount/destroy pair: build once, leave running, tear down only
// when switching back to v1. Its own `activeV2CodeSketch`/`heroCenterV2El`
// (not v1's `activeCodeSketch`) so neither version's bookkeeping ever
// touches the other's.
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

function destroyV2CodeSketch() {
  if (activeV2CodeSketch) {
    activeV2CodeSketch.destroy();
    activeV2CodeSketch = null;
  }
  if (heroCenterV2El) {
    heroCenterV2El.remove();
    heroCenterV2El = null;
  }
}

// The 7 art images themselves (fixed filenames) — their x/y/w/h layout
// lives in CONFIG.collage.photos (same order), so the debug panel can
// reposition/resize them without touching this list.
const COLLAGE_SRCS = [
  'assets/art-videos/art-1.mp4',
  'assets/art-videos/art-2.mp4',
  'assets/art-videos/art-3.mp4',
  'assets/art-videos/art-4.mp4',
  'assets/art-videos/art-5.mp4',
  'assets/art-videos/art-6.mp4',
  'assets/art-videos/art-7.mp4',
];

function collageTotalDuration() {
  const c = CONFIG.collage;
  const lastStart = c.staggerStart + c.staggerStep * (COLLAGE_SRCS.length - 4);
  return Math.max(c.growDuration, lastStart + Math.max(c.opacityDuration, c.transformDuration));
}

// One continuous motion, no pause: the collage box starts growing toward
// its full size the instant this beat appears, and keeps growing the
// whole time — the 3 images closest to center start easing out right
// away, the other 4 start a little later (staggered, not held), so they
// visibly "stem from the middle" without any resting plateau in between.
function buildCollage() {
  const collage = document.createElement('div');
  collage.className = 'collage';
  collage.style.width = `${CONFIG.collage.startSize.w}vh`;
  collage.style.height = `${CONFIG.collage.startSize.h}vh`;

  const layout = CONFIG.collage.photos;
  const byDistance = [...layout].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));

  layout.forEach((item, i) => {
    // The wrap carries position/size (and is what live-edit drags/resizes);
    // the video inside just fills it. A resize handle lives in the wrap
    // too — <video> doesn't render child elements, a plain div does.
    const wrap = document.createElement('div');
    wrap.className = 'collage-photo-wrap';
    wrap.dataset.index = String(i);
    setCollagePhotoBox(wrap, item);

    const video = document.createElement('video');
    video.className = 'collage-photo';
    video.src = COLLAGE_SRCS[i];
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    wrap.appendChild(video);

    const rank = byDistance.indexOf(item);
    wrap.dataset.revealDelay = String(rank < 3 ? 0 : CONFIG.collage.staggerStart + (rank - 3) * CONFIG.collage.staggerStep);
    collage.appendChild(wrap);
  });
  return collage;
}

// Applies a photo's current x/y/w/h (from CONFIG.collage.photos) to its
// wrapper element. Shared by the initial build and the live-edit drag/
// resize handlers, so both stay in sync with the same math.
function setCollagePhotoBox(wrap, item) {
  wrap.style.width = `${item.w}px`;
  wrap.style.height = `${item.h}px`;
  wrap.style.setProperty(
    '--final-transform',
    `translate(calc(-50% + ${item.x}px), calc(-50% + ${item.y}px)) scale(1)`
  );
}

// Starts the box growing and the photos spreading at the same instant, then
// tracks the brackets continuously for the whole duration so they open in
// sync with the content the entire time — no snap, no pause.
function animateCollage(container, collageEl) {
  collageEl.style.width = `${CONFIG.collage.finalSize.w}vh`;
  collageEl.style.height = `${CONFIG.collage.finalSize.h}vh`;
  collageEl.querySelectorAll('.collage-photo-wrap').forEach((wrap) => {
    const delay = Number(wrap.dataset.revealDelay) || 0;
    setTimeout(() => wrap.classList.add('is-visible'), delay);
  });
  trackResize(container, collageTotalDuration());
}

function buildContent(beat) {
  switch (beat.type) {
    case 'empty':
      return buildEmpty();
    case 'pause':
      return buildPause();
    case 'intro-reveal': // only used for instant/skip display
      return buildSignatureFinal();
    case 'design-frame':
      return buildDesignFrame();
    case 'code-sketch':
      return buildCodeSketchWrap();
    case 'collage':
      return buildCollage();
    default:
      return buildEmpty();
  }
}

// ============================================================================
// The intro reveal: "hey," types in, keeps typing "I'm chanel f.", then
// "c" and "f." turn blue, then the surrounding letters fade/collapse away,
// leaving "c" and "f." with the photo stack revealed between them. All one
// continuous animation — no fade-to-blank between these stages.
// ============================================================================
function runIntroReveal(container) {
  const myToken = ++introRevealToken; // see destroyActiveIntroReveal's comment
  container.innerHTML = '';
  const textSpan = document.createElement('span');
  textSpan.className = 'bracket-text';
  container.appendChild(textSpan);
  const cursor = document.createElement('span');
  cursor.className = 'typing-cursor';
  cursor.style.height = '1em';

  function setTyped(str) {
    textSpan.textContent = str;
    textSpan.appendChild(cursor);
    resizeWrapTo(container, { instant: true });
  }

  function typeChunk(prefix, chunk, speed, done) {
    let i = 0;
    (function step() {
      if (myToken !== introRevealToken) return;
      setTyped(prefix + chunk.slice(0, i));
      i++;
      if (i <= chunk.length) setTimeout(step, speed);
      else done();
    })();
  }

  // "hey, " (space included, so the pause shows a visible gap) ... brief
  // pause ... "I'm chanel f." (continues typing, no reset)
  const tw = CONFIG.typewriter;
  typeChunk('', 'hey, ', tw.speedHey, () => {
    if (myToken !== introRevealToken) return;
    setTimeout(() => {
      if (myToken !== introRevealToken) return;
      typeChunk('hey, ', "I'm chanel f.", tw.speedRest, () => {
        if (myToken !== introRevealToken) return;
        cursor.remove();
        setTimeout(() => {
          if (myToken === introRevealToken) restructure();
        }, tw.pauseBeforeRestructure);
      });
    }, tw.pauseAfterHey);
  });

  function restructure() {
    const FULL = "hey, I'm chanel f.";
    const idx = FULL.indexOf('chanel');
    const pre = FULL.slice(0, idx); // "hey, I'm "
    const cChar = FULL[idx]; // "c"
    const mid = FULL.slice(idx + 1, idx + 6); // "hanel"
    const space = FULL[idx + 6]; // " "
    const fPart = FULL.slice(idx + 7); // "f."

    // Rebuild as spans (same visible text, so no visual jump) so we can
    // fade/collapse specific pieces next. textSpan itself switches to a
    // centered flex row here: text-baseline alignment would otherwise
    // shift where "c"/"f." sit whenever the tall image stack appears
    // next to them (a taller middle-aligned sibling changes the whole
    // line's baseline math). Flex centering keeps them anchored to the
    // same center line regardless of what's beside them.
    textSpan.classList.add('is-restructured');
    textSpan.innerHTML = '';
    const preEl = makeSpan(pre, 'sig-fade');
    const cEl = makeSpan(cChar, 'signature-letter');
    const midEl = makeSpan(mid, 'sig-fade');
    const spaceEl = makeSpan(space, 'sig-fade');
    const fEl = makeSpan(fPart, 'signature-letter');
    textSpan.append(preEl, cEl, midEl, spaceEl, fEl);
    // Deliberately NOT re-measuring here: splitting the same text into
    // separate inline-block spans changes how negative letter-spacing
    // gets applied at the span boundaries, measuring a slightly different
    // width than the plain text had a moment ago — even though nothing
    // actually looks different. Re-sizing to that slightly-off width was
    // causing a visible ~600ms bracket drift right as the gray/blue
    // color change kicked in a moment later, looking like the color
    // change itself moved the brackets. The width is close enough that
    // skipping this resize isn't noticeable, and the next real resize
    // (the collapse, just below) corrects anything regardless.

    const sig = CONFIG.signature;
    setTimeout(() => {
      if (myToken !== introRevealToken) return;
      // "c" and "f." turn blue; everything else turns gray as a cue that
      // it's about to go away (not fading/collapsing yet — just color).
      cEl.classList.add('is-colored');
      fEl.classList.add('is-colored');
      preEl.classList.add('is-fading');
      midEl.classList.add('is-fading');

      setTimeout(() => {
        if (myToken !== introRevealToken) return;
        // Now the grayed-out text actually fades and collapses away —
        // "c" gets pulled left as "hey, I'm " disappears before it.
        // Deliberately do NOT touch the bracket's width yet. The wrap's
        // own shrink is a separate transition from this text's max-width
        // collapse — if both run at once, the wrap's right edge can
        // retreat faster than "hey, I'm "/"hanel" actually vacate the
        // space, clipping into "f." for a frame (a white sliver eating
        // the letter). Staying put while the text fades means there's
        // nothing in the way to clip; the bracket stays comfortably wide
        // until the text is actually gone, THEN shrinks to fit — a two-
        // step motion, but neither step can ever cut into live content.
        preEl.classList.add('is-collapsed');
        midEl.classList.add('is-collapsed');

        // On top of that box-model collapse, pull "c" and "f." toward the
        // midpoint between their current positions, so they visibly travel
        // toward each other and meet in the middle (rather than "c" just
        // drifting left as a side effect of "hey, I'm " shrinking before
        // it). They stay sitting at that meeting point once this finishes —
        // runStackInsert's own FLIP (slideFrom, below) picks up from there
        // and is what sends them apart again, left and right, once the
        // photo is inserted between them.
        //
        // preEl/midEl collapsing is ALSO moving "c"/"f." on its own, every
        // frame, as max-width eases toward 0 — a plain CSS transform
        // transition here would just add on top of that ongoing shift and
        // overshoot (the two letters were briefly seen crossing past each
        // other). So instead of setting one transform and letting it
        // transition, every frame we measure where normal document flow
        // currently has each letter (with our transform removed) and set a
        // fresh transform to correct that to where we actually want it —
        // our motion stays in full control no matter what flow is doing.
        function centerOf(el) {
          const r = el.getBoundingClientRect();
          return (r.left + r.right) / 2;
        }

        // Meet "edge to edge" with a small gap, not center-to-center — the
        // letters stop just short of touching, not overlapping each other.
        const meetGap = 6; // px of breathing room left between them at the closest point
        const cWidth = cEl.getBoundingClientRect().width;
        const fWidth = fEl.getBoundingClientRect().width;
        const cStart = centerOf(cEl);
        const fStart = centerOf(fEl);
        const midX = (cStart + fStart) / 2;
        const cMeet = midX - meetGap / 2 - cWidth / 2; // "c"'s center when its right edge is at the gap
        const fMeet = midX + meetGap / 2 + fWidth / 2; // "f."'s center when its left edge is at the gap
        const meetStart = performance.now();
        const meetDuration = sig.collapseDuration;

        function easeInOutCubic(p) {
          return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
        }

        function stepMeet() {
          if (myToken !== introRevealToken) return;
          const p = Math.min(1, (performance.now() - meetStart) / meetDuration);
          const eased = easeInOutCubic(p);
          const cTarget = cStart + (cMeet - cStart) * eased;
          const fTarget = fStart + (fMeet - fStart) * eased;

          cEl.style.transform = 'none';
          cEl.style.transform = `translateX(${cTarget - centerOf(cEl)}px)`;

          fEl.style.transform = 'none';
          fEl.style.transform = `translateX(${fTarget - centerOf(fEl)}px)`;

          if (p < 1) requestAnimationFrame(stepMeet);
        }
        requestAnimationFrame(stepMeet);

        setTimeout(() => {
          if (myToken !== introRevealToken) return;
          // The gray text has now fully faded/collapsed to nothing, so
          // "c"/space/"f." are already sitting at their resting width —
          // this resize only removes the now-empty space around them.
          // Uses bracketFollowDuration (short + monotonic, no overshoot),
          // not collapseDuration (the text's own, slower fade timing) —
          // the content has already finished changing by this point, so
          // the bracket should snap to match it quickly instead of taking
          // its own leisurely beat to catch up.
          resizeWrapTo(container, { durationMs: sig.bracketFollowDuration, easingArr: sig.bracketFollowEasing });

          // Wait for THIS resize to settle before the next one (the stack
          // insert, below) starts — two resizes running at once is what
          // read as janky.
          setTimeout(() => {
            if (myToken === introRevealToken) runStackInsert();
          }, sig.bracketFollowDuration + sig.holdBeforeStackInsert);
        }, sig.collapseDuration);

        function runStackInsert() {
          // FLIP: capture "c" and "f."'s current positions, swap in the
          // stack at its real (final) size, then slide them smoothly from
          // their old spot to their new one — no competing size animation,
          // so no jank.
          const cBefore = cEl.getBoundingClientRect();
          const fBefore = fEl.getBoundingClientRect();

          const stack = buildSignatureStack();
          spaceEl.replaceWith(stack);
          // The stack renders at its real, final size immediately (that's
          // the point of FLIP) — but the wrap's width still takes
          // bracketFollowDuration to catch up to it. overflow-x:hidden
          // would clip the stack/"f." for that whole window, so lift the
          // clip for just this catch-up. Held open for the FULL
          // slideDuration too, not just bracketFollowDuration — slideEasing
          // has a touch of bounce/overshoot on "c"/"f.", so they briefly
          // travel past their final resting spot before settling, right up
          // until the slide's own full duration is done. Closing the clip
          // any earlier catches that overshoot mid-bounce.
          bracketContentWrap.classList.add('allow-signature-grow-overflow');
          resizeWrapTo(container, { durationMs: sig.bracketFollowDuration, easingArr: sig.bracketFollowEasing });
          setTimeout(() => {
            if (myToken !== introRevealToken) return;
            bracketContentWrap.classList.remove('allow-signature-grow-overflow');
          }, Math.max(sig.bracketFollowDuration, sig.slideDuration) + 50);

          slideFrom(cEl, cBefore, sig.slideDuration);
          slideFrom(fEl, fBefore, sig.slideDuration);
          animateSignatureCrossfade(stack);
        }
      }, sig.grayHoldDuration);
    }, sig.highlightDelay);
  }
}

// ============================================================================
// The core transition: fade out -> resize brackets -> fade in.
// Timings roughly match the spec: ~150ms out, ~400ms resize, ~200ms in.
// ============================================================================
function renderBeat(index, { skipAnimation = false } = {}) {
  const beat = BEATS[index];

  if (beat.type === 'intro-reveal') {
    destroyActiveStory();
    destroyActiveDesignFrame();
    renderIntroRevealBeat({ skipAnimation });
    return;
  }

  if (beat.type === 'story-type') {
    destroyActiveCodeSketch();
    destroyActiveIntroReveal(); // leaving the intro/signature beat stops its typing/collapse/reveal chain
    destroyActiveDesignFrame();
    renderStoryBeat({ skipAnimation });
    return;
  }

  const node = buildContent(beat);

  function swapAndResize() {
    destroyActiveCodeSketch(); // leaving the code chapter (or re-rendering it) stops its draw loop
    destroyActiveStory(); // leaving the story chapter stops its type/erase loop
    destroyActiveIntroReveal(); // leaving the intro/signature beat stops its typing/collapse/reveal chain
    destroyActiveDesignFrame(); // leaving the design chapter stops its drag/reveal sequence
    bracketContent.innerHTML = '';
    bracketContent.appendChild(node);
    resizeWrapTo(bracketContent);
  }

  function fadeInAndAnimate() {
    bracketContent.classList.remove('is-hidden');
    if (beat.type === 'design-frame') mountDesignFrame(node);
    if (beat.type === 'collage') animateCollage(bracketContent, node);
    if (beat.type === 'code-sketch') {
      requestAnimationFrame(() => node.querySelector('.code-sketch').classList.add('is-visible'));
      mountCodeSketch(node);
    }
  }

  if (skipAnimation || prefersReducedMotion) {
    swapAndResize();
    if (beat.type === 'collage') {
      // jump straight to the final spread state, skipping the grow-in
      node.style.transition = 'none';
      node.style.width = `${CONFIG.collage.finalSize.w}vh`;
      node.style.height = `${CONFIG.collage.finalSize.h}vh`;
      node.querySelectorAll('.collage-photo-wrap').forEach((wrap) => {
        wrap.style.transition = 'none';
        wrap.classList.add('is-visible');
      });
      resizeWrapTo(bracketContent);
      bracketContent.classList.remove('is-hidden');
      return;
    }
    fadeInAndAnimate();
    return;
  }

  bracketContent.classList.add('is-hidden');
  setTimeout(() => {
    swapAndResize();
    setTimeout(fadeInAndAnimate, CONFIG.bracket.fadeHold); // let the resize transition finish first
  }, CONFIG.bracket.fadeDuration);
}

function renderIntroRevealBeat({ skipAnimation }) {
  if (skipAnimation || prefersReducedMotion) {
    destroyActiveCodeSketch();
    destroyActiveIntroReveal(); // kill any in-flight animated chain — this path shows the final state directly instead
    bracketContent.innerHTML = '';
    bracketContent.appendChild(buildSignatureFinal());
    resizeWrapTo(bracketContent);
    bracketContent.classList.remove('is-hidden');
    return;
  }
  bracketContent.classList.add('is-hidden');
  setTimeout(() => {
    destroyActiveCodeSketch();
    bracketContent.innerHTML = '';
    bracketContentWrap.style.width = '24px';
    bracketContent.classList.remove('is-hidden');
    runIntroReveal(bracketContent);
  }, CONFIG.bracket.fadeDuration);
}

// ============================================================================
// Chapter dots (progress fill) + highlighting the active nav word
// ============================================================================
function isChapterBefore(chapterId, currentChapterId) {
  const order = CHAPTERS.map((c) => c.id);
  return order.indexOf(chapterId) < order.indexOf(currentChapterId);
}

// Animates the active chapter's dot from 0 to 1 across ALL of that chapter's
// beats (not just the current one), so the fill doesn't reset mid-chapter.
function startDotProgress(index) {
  cancelAnimationFrame(dotProgressRAF);
  const beat = BEATS[index];
  const chapterBeats = BEATS.filter((b) => b.chapter === beat.chapter);
  const chapterStart = firstBeatOfChapter(beat.chapter);
  const beatOffsetInChapter = index - chapterStart;
  const totalChapterDuration = chapterBeats.reduce((sum, b) => sum + b.duration, 0);
  const elapsedBeforeThisBeat = chapterBeats
    .slice(0, beatOffsetInChapter)
    .reduce((sum, b) => sum + b.duration, 0);

  // other dots: fully filled if their chapter already played, empty otherwise
  CHAPTERS.forEach((c) => {
    if (c.id !== beat.chapter) {
      getDot(c.id).style.setProperty('--progress', isChapterBefore(c.id, beat.chapter) ? 1 : 0);
    }
  });

  const dot = getDot(beat.chapter);
  const start = performance.now();
  function tick(now) {
    const elapsed = elapsedBeforeThisBeat + (now - start);
    const progress = Math.min(elapsed / totalChapterDuration, 1);
    dot.style.setProperty('--progress', progress);
    if (progress < 1 && playing) {
      dotProgressRAF = requestAnimationFrame(tick);
    }
  }
  dotProgressRAF = requestAnimationFrame(tick);
}

// ============================================================================
// Autoplay driver
// ============================================================================
function goToBeat(index, options) {
  currentIndex = (index + BEATS.length) % BEATS.length;
  renderBeat(currentIndex, options);
  startDotProgress(currentIndex);
}

function scheduleNext() {
  clearTimeout(advanceTimer);
  if (!playing) return;
  const beat = BEATS[currentIndex];
  advanceTimer = setTimeout(() => {
    goToBeat(currentIndex + 1);
    scheduleNext();
  }, beat.duration);
}

function play() {
  playing = true;
  playToggle.classList.add('is-playing');
  playToggle.setAttribute('aria-label', 'Pause autoplay');
  startDotProgress(currentIndex);
  scheduleNext();
}

function pause() {
  playing = false;
  clearTimeout(advanceTimer);
  playToggle.classList.remove('is-playing');
  playToggle.setAttribute('aria-label', 'Play autoplay');
}

// Clicking play/pause just toggles — resuming continues from whatever beat
// is on screen, it doesn't restart the sequence.
playToggle.addEventListener('click', () => {
  if (playing) pause();
  else play();
});

// ============================================================================
// Switches the whole landing-page hero between CONFIG.site.version's two
// archived versions — called once at boot, and again by the debug panel's
// "Landing page version" select whenever it changes. v1 (the bracket
// sequence above) is untouched either way, just shown/hidden and paused/
// resumed; v2 is mounted/torn down fresh each time, since it has no
// persistent DOM of its own to keep around (see mountV2CodeSketch).
// ============================================================================
function applyLandingVersion() {
  const isV2 = CONFIG.site.version === 'v2';
  document.body.classList.toggle('landing-v2', isV2); // see .chapter-trigger's v2 rules, style.css
  heroCenterV1.hidden = isV2;
  if (isV2) {
    pause(); // stop v1's autoplay timer entirely while it's hidden — nothing to advance toward
    mountV2CodeSketch();
  } else {
    destroyV2CodeSketch();
    if (!prefersReducedMotion) play();
  }
}

// ============================================================================
// Manual navigation: dots + underlined words / the name.
//
// The ONLY thing that ever pauses autoplay is the play/pause button, above.
// Hovering or clicking a word (or a dot) just jumps the display to that
// chapter and keeps autoplay running from there — moving the mouse away
// afterward doesn't do anything special, it just keeps going.
// ============================================================================
function jumpToChapter(chapterId) {
  if (CONFIG.site.version === 'v2') return; // no bracket sequence to jump within — the title/words are plain text in v2
  const index = lastBeatOfChapter(chapterId);
  if (index === -1) return; // chapter not built yet (e.g. "story")
  goToBeat(index);
  // goToBeat() alone doesn't reschedule the autoplay timer — without this,
  // the PREVIOUS beat's already-pending advanceTimer (sized for its own,
  // likely different, duration) would still fire and advance one further
  // step from here, on the wrong schedule. Rescheduling from the new beat
  // keeps autoplay running smoothly through the jump instead of stuttering.
  if (playing) scheduleNext();
}

// Hovering OR clicking a chapter word both just jump to it (see the comment
// above — neither pauses). The blue color is pure CSS (:hover).
document.querySelectorAll('.chapter-trigger').forEach((el) => {
  el.addEventListener('mouseenter', () => jumpToChapter(el.dataset.chapter));
  el.addEventListener('click', () => jumpToChapter(el.dataset.chapter));
});

// Basic keyboard support: left/right steps through beats manually, same
// "jump without pausing" behavior as above.
// (Full focus-state polish is planned for the later accessibility pass.)
document.addEventListener('keydown', (e) => {
  if (CONFIG.site.version === 'v2') return; // no beats to step through in v2
  if (!CONFIG.behavior.keyboardNav) return;
  // Ignore while a form control has focus — e.g. the code chapter's own
  // ball-count/speed sliders are <input type="range">, and left/right
  // arrows are the native way to nudge a focused slider. Without this
  // check, using the slider the code chapter is built for also jumps a
  // beat as a side effect.
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key === 'ArrowRight') {
    goToBeat(currentIndex + 1);
    if (playing) scheduleNext();
  } else if (e.key === 'ArrowLeft') {
    goToBeat(currentIndex - 1);
    if (playing) scheduleNext();
  }
});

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
// page). Deliberately standalone/simple (fixed speed, no pause system) —
// this is a one-off section-heading reveal, not the bracket sequence's
// typewriter.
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

// mountFooterSpring() now lives in footer-spring.js (shared with playground.html) —
// loaded as its own <script> tag in index.html, called from the Boot section below.

// ============================================================================
// Boot
// ============================================================================

// Kicks off downloads for every photo/video a LATER beat will need, right
// now — not when that beat first builds its <img>/<video> element. Without
// this, the first time autoplay actually reaches (say) the signature photos
// or the art chapter's videos, the browser starts fetching them cold right
// at that instant, which can show as a blank or late-appearing beat on a
// slow connection. Starting the fetch here instead means by the time
// autoplay gets there — seconds later, after intro/pause/design — it's
// likely already downloaded and cached, so the real <img>/<video> created
// later just reads from cache instead of hitting the network.
// None of these elements are ever attached to the page; setting `src` on a
// detached element is enough to start the browser downloading it.
const PRELOAD_IMAGES = ['assets/signature-2.png', 'assets/signature-3.jpeg', 'assets/signature-1.jpg', 'assets/signature-5.jpg'];
const PRELOAD_VIDEOS = [DESIGN_VIDEO_SRC, ...COLLAGE_SRCS];
function preloadAssets() {
  PRELOAD_IMAGES.forEach((src) => {
    const img = new Image();
    img.src = src;
  });
  PRELOAD_VIDEOS.forEach((src) => {
    const video = document.createElement('video');
    video.preload = 'auto'; // hints the browser to actually buffer it, not just check metadata
    video.src = src;
  });
}
preloadAssets();

// preloadAssets() above only warms the browser's byte/network cache — a
// <video> with preload="auto" that's never actually played doesn't decode
// any frames. The FIRST time a video anywhere on the page truly starts
// playing, the browser also pays a one-time cost spinning up its video
// decoding pipeline (hardware decoder, GPU texture upload, that kind of
// thing) — independent of file size, but heavy enough to visibly compete
// with the art beat's bracket-resize transition if both happen at the same
// moment. That's exactly why the art chapter's resize looked janky only
// the FIRST time it ever played, and smooth every time after: by the
// second time, that pipeline was already warm from the first.
// Actually playing a tiny, hidden, muted copy of each video right now, at
// boot — well before autoplay reaches design/art, seconds later — moves
// that one-time cost out of the way instead of paying it exactly when the
// resize animation needs the main thread too. Each copy is torn down
// again shortly after (not left playing for the whole visit) — the goal is
// only to trigger that one-time warm-up, not to keep 8 extra videos
// decoding in the background the entire time.
function warmUpVideoDecoding() {
  PRELOAD_VIDEOS.forEach((src) => {
    const video = document.createElement('video');
    video.src = src;
    video.muted = true;
    video.playsInline = true;
    video.style.cssText = 'position:fixed; width:2px; height:2px; opacity:0; pointer-events:none;';
    document.body.appendChild(video);
    video.play().catch(() => {}); // browser may refuse autoplay on a backgrounded tab — harmless, nothing to recover
    setTimeout(() => video.remove(), 1000);
  });
}
warmUpVideoDecoding();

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

goToBeat(0, { skipAnimation: true });
renderWorkCards();
mountWorkCardHover();
initScrollTypewriter();
mountFooterSpring();

// The chapter dots/play-pause AND the code sketch's ballCount/speed sliders
// are both position:fixed to the viewport (see .bracket-controls and
// .code-sketch-controls) so they stay put regardless of beat content height
// — but that also means they'd float over Featured Work/the footer once the
// page scrolls. Per feedback, they should disappear the moment scrolling
// STARTS (not only once the hero fully leaves view) — simplest is tying it
// directly to scrollY, not an IntersectionObserver.
const bracketControlsEl = document.querySelector('.bracket-controls');
function updateFixedControlsVisibility() {
  const scrolled = window.scrollY > 0;
  bracketControlsEl.classList.toggle('is-hidden', scrolled);
  const sketchControlsEl = document.querySelector('.code-sketch-controls');
  if (sketchControlsEl) sketchControlsEl.classList.toggle('is-hidden', scrolled);
}
window.addEventListener('scroll', updateFixedControlsVisibility, { passive: true });
updateFixedControlsVisibility();
if (prefersReducedMotion) {
  playToggle.style.display = 'none'; // nothing autoplaying to control
}
// The initial applyLandingVersion() call (which, for v2, needs
// createCodeSketch) runs from the end of code-sketch.js, not here — that
// file (and the CODE_SKETCH_CROP/createCodeSketch it defines) loads AFTER
// this one, so calling it this early would hit them before they exist.
// Every LATER call (the debug panel's version switch, "Reset to defaults")
// is safe to make straight from here, since by then code-sketch.js has
// long since finished loading. mountFooterSpring() (above) has no such
// dependency — it's plain DOM/SVG, nothing from code-sketch.js — so it
// runs right here instead.
