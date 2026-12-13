// ============================================================================
// Debug panel: a UI over CONFIG (config.js) for tuning every animation
// parameter live. Toggle with the gear button or the "d" key.
//
// Every control writes straight into CONFIG, then:
//  - saveConfig() persists it to localStorage
//  - applyConfigToCSSVars() pushes CSS-facing values onto :root
//  - refreshBeatDurations() updates BEATS' durations in place (timing fields)
// Size/offset/stagger changes take effect the NEXT time that beat renders —
// use "Replay current beat" or "Jump to beat" to see it immediately.
// ============================================================================

// This file is shared by index.html, playground.html, and about.html — most
// sections below (and the beat-navigation controls, buildDebugPanel) are
// hero-only concepts (BEATS, goToBeat, play/pause) that don't exist on the
// other two pages at all, so anything gated on "v1" also has to be gated on
// NOT being one of them: CONFIG.site.version itself is shared (same
// localStorage key, same origin) and could easily still say 'v1' from a
// visit to index.html, even though neither other page loads script.js/
// code-sketch.js.
const isPlaygroundPage = document.body.classList.contains('playground-page');
const isAboutPage = document.body.classList.contains('about-page');
const isCaseStudyPage = document.body.classList.contains('case-study-page');

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
}

// ---- Field schema: every tunable number/toggle, grouped by section ----
// type: 'range' (default), 'checkbox', or 'bezier'
// A section can carry `showWhen: 'v1'` to only render while CONFIG.site.
// version is that value (checked in buildDebugPanel, below) — everything
// below is version 1's own tuning, archived as-is behind that switch.
// Sections with no `showWhen` (Theme color, Code chapter, Featured Work,
// and this one) apply to both versions, so they always render.
const FIELD_SECTIONS = [
  {
    title: 'Landing page version',
    showWhen: 'index', // meaningless on playground.html — it has no hero/bracket-sequence at all
    fields: [
      {
        path: 'site.version',
        label: 'Version',
        type: 'select',
        options: [
          { value: 'v1', label: 'Version 1 — bracket sequence' },
          { value: 'v2', label: 'Version 2 — simplified (code sketch only)' },
        ],
        // Switching versions changes which hero is mounted AND which
        // sections below even apply — both need redoing, not just the
        // usual save/applyCSSVars/etc that onConfigChanged already does.
        onChange: () => {
          applyLandingVersion();
          buildDebugPanel(); // rebuild so showWhen sections show/hide for the new version
        },
      },
    ],
  },
  {
    title: 'Theme color',
    fields: [
      {
        path: 'theme.color',
        label: 'Accent color (hero hover, (c.f), c/f., design cursor+tag, code balls+sliders, story highlights)',
        type: 'swatches',
        options: THEME_SWATCHES,
      },
    ],
  },
  {
    title: 'Global timing',
    showWhen: 'v1',
    fields: [
      { path: 'timing.emptyDuration', label: 'Empty beat duration', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'timing.firstPauseDuration', label: '"..." pause duration', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'timing.introRevealDuration', label: 'Intro-reveal total duration', min: 1000, max: 10000, step: 100, unit: 'ms' },
      { path: 'timing.chapterPauseDuration', label: 'Chapter pause duration', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'timing.codeSingleDuration', label: 'Code beat duration', min: 500, max: 8000, step: 50, unit: 'ms' },
      { path: 'timing.collageDuration', label: 'Art beat duration', min: 500, max: 10000, step: 50, unit: 'ms' },
      // Design (like story, below) has no single duration field of its own
      // to edit here — its total is the SUM of the 6 fields under "Design
      // chapter" (cursorStartDelay + growDuration + revealFadeDuration +
      // holdDuration + closeFadeDuration + closeDuration). This just
      // displays that live total so it's visible from Global timing too,
      // without a number here that could drift out of sync with them.
      // Wrapped in an arrow function (not a bare reference) so this doesn't
      // resolve computeDesignFrameDuration (script.js) the instant
      // FIELD_SECTIONS itself is built — that array is constructed in full
      // on EVERY page this file loads on, including playground.html, which
      // never loads script.js and has no such function at all.
      { type: 'readonly', label: 'Design beat total duration', compute: () => computeDesignFrameDuration(), unit: 'ms' },
    ],
  },
  {
    title: 'Bracket resize',
    showWhen: 'v1',
    fields: [
      { path: 'bracket.gap', label: 'Bracket-to-content gap', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'bracket.resizeDuration', label: 'Resize duration', min: 50, max: 1500, step: 10, unit: 'ms' },
      { path: 'bracket.fadeDuration', label: 'Fade out/in duration', min: 50, max: 1000, step: 10, unit: 'ms' },
      { path: 'bracket.fadeHold', label: 'Hold before fade-in', min: 0, max: 1500, step: 10, unit: 'ms' },
      { path: 'bracket.resizeEasing', label: 'Resize easing', type: 'bezier' },
    ],
  },
  {
    title: 'Typewriter',
    showWhen: 'v1',
    fields: [
      { path: 'typewriter.speedHey', label: 'Speed: "hey,"', min: 5, max: 150, step: 1, unit: 'ms/char' },
      { path: 'typewriter.speedRest', label: 'Speed: "I\'m chanel f."', min: 5, max: 150, step: 1, unit: 'ms/char' },
      { path: 'typewriter.pauseAfterHey', label: 'Pause after "hey,"', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'typewriter.pauseBeforeRestructure', label: 'Pause before highlight', min: 0, max: 2000, step: 10, unit: 'ms' },
    ],
  },
  {
    title: 'Signature reveal',
    showWhen: 'v1',
    fields: [
      { path: 'signature.highlightDelay', label: 'Delay before gray/blue', min: 0, max: 1500, step: 10, unit: 'ms' },
      { path: 'signature.grayHoldDuration', label: 'Gray hold duration', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'signature.collapseDuration', label: 'Stage 1 duration: "hey, I\'m chanel f." → "c f."', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'signature.collapseEasing', label: 'Stage 1 easing: "hey, I\'m chanel f." → "c f."', type: 'bezier' },
      { path: 'signature.holdBeforeStackInsert', label: 'Hold before stack appears', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'signature.slideDuration', label: 'Stage 2 duration: letters/photo slide', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'signature.slideEasing', label: 'Stage 2 easing: letters/photo slide', type: 'bezier' },
      { path: 'signature.bracketFollowDuration', label: 'Bracket catch-up speed', min: 50, max: 1000, step: 10, unit: 'ms' },
      { path: 'signature.bracketFollowEasing', label: 'Bracket catch-up easing', type: 'bezier' },
      { path: 'signature.size', label: 'Photo stack size', min: 5, max: 50, step: 1, unit: 'vh' },
      { path: 'signature.letterGap', label: 'Gap: letters ↔ images', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'signature.revealStagger', label: 'Time each photo stays up', min: 0, max: 1500, step: 10, unit: 'ms' },
      { path: 'signature.revealDuration', label: 'Crossfade speed', min: 20, max: 1000, step: 10, unit: 'ms' },
    ],
  },
  {
    title: 'Design chapter',
    showWhen: 'v1',
    fields: [
      { path: 'designFrame.size', label: 'Frame size', min: 10, max: 60, step: 1, unit: 'vh' },
      { path: 'designFrame.gap', label: 'Gap: brackets ↔ frame', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'designFrame.cursorStartDelay', label: 'Pause before drag starts', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'designFrame.growDuration', label: 'Drag duration', min: 100, max: 3000, step: 10, unit: 'ms' },
      { path: 'designFrame.growEasing', label: 'Drag easing', type: 'bezier' },
      { path: 'designFrame.revealFadeDuration', label: 'Reveal fade duration', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'designFrame.holdDuration', label: 'Video hold duration', min: 500, max: 10000, step: 100, unit: 'ms' },
      { path: 'designFrame.closeFadeDuration', label: 'Close: video fade-out duration', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'designFrame.closeDuration', label: 'Close: drag-back duration', min: 100, max: 3000, step: 10, unit: 'ms' },
      { path: 'designFrame.closeEasing', label: 'Close: drag-back easing', type: 'bezier' },
      { path: 'designFrame.floatAmplitude', label: 'Idle float: distance', min: 0, max: 40, step: 1, unit: 'px' },
      { path: 'designFrame.floatDuration', label: 'Idle float: cycle duration', min: 300, max: 5000, step: 50, unit: 'ms' },
    ],
  },
  {
    title: 'Code chapter',
    showWhen: 'index', // the hero/footer code-sketch — playground.html has neither
    fields: [
      { path: 'codeSingle.size', label: 'Sketch size', min: 10, max: 60, step: 1, unit: 'vh' },
      { path: 'codeSingle.fadeScaleDuration', label: 'Fade/scale duration', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'codeSingle.startScale', label: 'Starting scale', min: 0.1, max: 1, step: 0.01, unit: '×' },
      { path: 'codeSingle.ballCount', label: 'Default ball count', min: 3, max: 6, step: 1, unit: '' },
      { path: 'codeSingle.speed', label: 'Default speed', min: 0, max: 0.1, step: 0.0025, unit: '' },
      { path: 'codeSingle.ballSize', label: 'Default ball size', min: 2, max: 25, step: 1, unit: 'px' },
      {
        path: 'codeSingle.mode',
        label: 'Default mode',
        type: 'select',
        options: [
          { value: '', label: 'Spring' },
          { value: 'debug', label: 'Debug' },
          { value: 'trail', label: 'Trail' },
        ],
      },
    ],
  },
  {
    // Drives mountFooterSpring() (script.js) — every field here is read
    // fresh every animation frame, so each slider updates the footer's
    // photo-on-a-spring live, with nothing to re-mount or refresh.
    title: 'Footer spring',
    fields: [
      { path: 'footerSpring.ballOffsetX', label: 'Ball location (x)', min: 60, max: 260, step: 1, unit: 'px' },
      { path: 'footerSpring.ballOffsetY', label: 'Ball location (y)', min: -150, max: 150, step: 1, unit: 'px' },
      { path: 'footerSpring.ballGap', label: 'Offset: image ↔ balls', min: -80, max: 150, step: 1, unit: 'px' },
      { path: 'footerSpring.ballRadius', label: 'Ball size', min: 2, max: 20, step: 1, unit: 'px' },
      { path: 'footerSpring.photoX', label: 'Image location (x)', min: -150, max: 150, step: 1, unit: 'px' },
      { path: 'footerSpring.photoY', label: 'Image location (y)', min: -50, max: 200, step: 1, unit: 'px' },
      { path: 'footerSpring.photoWidth', label: 'Image size', min: 100, max: 300, step: 1, unit: 'px' },
      { path: 'footerSpring.attachInset', label: 'Line connecting point', min: 0, max: 150, step: 1, unit: 'px' },
      { path: 'footerSpring.springK', label: 'Spring k', min: 0.02, max: 0.3, step: 0.01, unit: '' },
      { path: 'footerSpring.photoRadius', label: 'Image corner radius', min: 0, max: 100, step: 1, unit: 'px' },
    ],
  },
  {
    // Captions are the only thing here meant to be edited often — onChange
    // re-renders the gallery immediately (same pattern as Featured Work's
    // text fields re-rendering via onConfigChanged → renderPlaygroundGallery()).
    title: 'Playground gallery',
    showWhen: 'playground',
    fields: [
      { path: 'playground.itemGap', label: 'Gap: between tiles in a row', min: 0, max: 60, step: 1, unit: 'px' },
      { path: 'playground.rowGap', label: 'Gap: between rows', min: 0, max: 160, step: 1, unit: 'px' },
      { path: 'playground.captionGap', label: 'Gap: media ↔ caption', min: 0, max: 60, step: 1, unit: 'px' },
    ].concat(
      CONFIG.playground.rows.flatMap((row, r) =>
        row.items.map((item, i) => ({
          path: `playground.rows.${r}.items.${i}.caption`,
          label: `Row ${r + 1}, item ${i + 1} — caption (${item.src.split('/').pop()})`,
          type: 'text',
        }))
      )
    ),
  },
  {
    // Detail bullets (one field per entry, "|"-joined — see the 'text'
    // field's serialize/parse above) and gallery captions — the two things
    // Figma only worked out ONE example of (see CONFIG.about, config.js).
    title: 'About page',
    showWhen: 'about',
    fields: [
      {
        path: 'about.intro',
        label: 'Intro paragraph(s) (separate paragraphs with "||")',
        type: 'text',
        serialize: (arr) => (arr || []).join(' || '),
        parse: (str) =>
          str
            .split('||')
            .map((s) => s.trim())
            .filter(Boolean),
      },
      { path: 'about.introGaps.topToHeading', label: 'Gap: top → heading', min: 0, max: 300, step: 1, unit: 'px' },
      { path: 'about.introGaps.headingToBody', label: 'Gap: heading → paragraph/photo', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'about.introGaps.bodyToPhoto', label: 'Gap: paragraph → photo', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'about.photoRadius', label: 'Intro photo corner radius', min: 0, max: 171, step: 1, unit: 'px' },
      { path: 'about.sectionGaps.experience', label: 'Gap: intro → Experience', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'about.sectionGaps.education', label: 'Gap: Experience → Education', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'about.sectionGaps.artists', label: 'Gap: Education → Artists', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'about.sectionGaps.outside', label: 'Gap: Artists → Outside of work', min: 0, max: 120, step: 1, unit: 'px' },
    ].concat(
      CONFIG.about.experience.map((entry, i) => ({
        path: `about.experience.${i}.details`,
        label: `Experience: ${entry.company} — detail bullets (separate with "|")`,
        type: 'text',
        serialize: (arr) => (arr || []).join(' | '),
        parse: (str) =>
          str
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean),
      })),
      CONFIG.about.education.map((entry, i) => ({
        path: `about.education.${i}.details`,
        label: `Education: ${entry.company} — detail bullets (separate with "|")`,
        type: 'text',
        serialize: (arr) => (arr || []).join(' | '),
        parse: (str) =>
          str
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean),
      })),
      CONFIG.about.gallery.map((item, i) => ({
        path: `about.gallery.${i}.caption`,
        label: `Gallery item ${i + 1} — caption (${item.src.split('/').pop()})`,
        type: 'text',
      }))
    ),
  },
  {
    title: 'About gallery hover',
    showWhen: 'about',
    fields: [
      { path: 'aboutGalleryHover.liftX', label: 'Location (x)', min: -40, max: 40, step: 1, unit: 'px' },
      { path: 'aboutGalleryHover.liftY', label: 'Location (y)', min: -40, max: 10, step: 1, unit: 'px' },
      { path: 'aboutGalleryHover.scale', label: 'Size', min: 0.9, max: 1.3, step: 0.01, unit: '×' },
      { path: 'aboutGalleryHover.shadowX', label: 'Shadow offset (x)', min: -30, max: 30, step: 1, unit: 'px' },
      { path: 'aboutGalleryHover.shadowY', label: 'Shadow offset (y)', min: -30, max: 30, step: 1, unit: 'px' },
      { path: 'aboutGalleryHover.shadowBlur', label: 'Shadow blur', min: 0, max: 60, step: 1, unit: 'px' },
      { path: 'aboutGalleryHover.shadowOpacity', label: 'Shadow darkness', min: 0, max: 0.6, step: 0.01, unit: '' },
      { path: 'aboutGalleryHover.duration', label: 'Duration', min: 50, max: 2000, step: 10, unit: 'ms' },
      { path: 'aboutGalleryHover.delay', label: 'Delay', min: 0, max: 500, step: 10, unit: 'ms' },
      { path: 'aboutGalleryHover.easing', label: 'Easing', type: 'bezier' },
      { path: 'aboutGalleryHover.holdDuration', label: 'Hold after cursor leaves', min: 0, max: 3000, step: 50, unit: 'ms' },
    ],
  },
  {
    title: 'About heading dot (pulse)',
    showWhen: 'about',
    fields: [
      { path: 'aboutHeadingDotPulse.minScale', label: 'Size (small)', min: 0.5, max: 1.5, step: 0.05, unit: '×' },
      { path: 'aboutHeadingDotPulse.maxScale', label: 'Size (big)', min: 1, max: 3, step: 0.05, unit: '×' },
      { path: 'aboutHeadingDotPulse.duration', label: 'Duration (one full loop)', min: 200, max: 4000, step: 50, unit: 'ms' },
      { path: 'aboutHeadingDotPulse.easing', label: 'Easing', type: 'bezier' },
    ],
  },
  {
    title: 'Art collage',
    showWhen: 'v1',
    fields: [
      { path: 'collage.startSize.w', label: 'Start width', min: 5, max: 60, step: 1, unit: 'vh' },
      { path: 'collage.startSize.h', label: 'Start height', min: 5, max: 50, step: 1, unit: 'vh' },
      { path: 'collage.finalSize.w', label: 'Final width', min: 20, max: 100, step: 1, unit: 'vh' },
      { path: 'collage.finalSize.h', label: 'Final height', min: 10, max: 60, step: 1, unit: 'vh' },
      { path: 'collage.bracketGap', label: 'Gap: brackets ↔ collage', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'collage.growDuration', label: 'Box grow duration', min: 200, max: 5000, step: 50, unit: 'ms' },
      { path: 'collage.growEasing', label: 'Grow/spread easing', type: 'bezier' },
      { path: 'collage.staggerStart', label: 'Stagger: 4th photo starts at', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'collage.staggerStep', label: 'Stagger: step per photo after', min: 0, max: 1000, step: 10, unit: 'ms' },
      { path: 'collage.opacityDuration', label: 'Photo opacity duration', min: 50, max: 3000, step: 10, unit: 'ms' },
      { path: 'collage.transformDuration', label: 'Photo move/scale duration', min: 50, max: 4000, step: 10, unit: 'ms' },
      ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [
        { path: `collage.photos.${i}.x`, label: `Photo ${i + 1} — X`, min: -300, max: 300, step: 1, unit: 'px' },
        { path: `collage.photos.${i}.y`, label: `Photo ${i + 1} — Y`, min: -300, max: 300, step: 1, unit: 'px' },
        { path: `collage.photos.${i}.w`, label: `Photo ${i + 1} — width`, min: 50, max: 320, step: 1, unit: 'px' },
        { path: `collage.photos.${i}.h`, label: `Photo ${i + 1} — height`, min: 50, max: 320, step: 1, unit: 'px' },
      ]),
    ],
  },
  {
    title: 'Story chapter',
    showWhen: 'v1',
    fields: [
      {
        path: 'story.mode',
        label: 'Reveal mode',
        type: 'select',
        options: [
          { value: 'letter', label: 'Letter-by-letter' },
          { value: 'word', label: 'Word-by-word' },
          { value: 'phrase', label: 'Phrase-by-phrase' },
        ],
      },
      { path: 'story.typeSpeed', label: 'Fallback type speed', min: 5, max: 150, step: 1, unit: 'ms/char' },
      { path: 'story.pauseAfterComma', label: 'Pause after "," or ":"', min: 0, max: 2000, step: 10, unit: 'ms' },
      { path: 'story.eraseSpeed', label: 'Erase speed', min: 5, max: 150, step: 1, unit: 'ms/char' },
      { path: 'story.holdAfterTyped', label: 'Hold after typed', min: 0, max: 3000, step: 50, unit: 'ms' },
      { path: 'story.pauseBeforeNext', label: 'Pause before next line', min: 0, max: 2000, step: 50, unit: 'ms' },
      { path: 'story.maxWidth', label: 'Max width (wraps, centered)', min: 200, max: 1000, step: 10, unit: 'px' },
      // One slider per phrase in STORY_LINES (script.js), generated so new
      // phrases automatically get a control without touching this file.
      // Guarded (unlike computeDesignFrameDuration above, this one isn't
      // behind a lazy arrow — it's a spread, called immediately right here)
      // since this whole array literal is built on EVERY page this file
      // loads on, including playground.html, which has no STORY_LINES/
      // allStoryPhrases at all (script.js isn't loaded there).
      ...(typeof allStoryPhrases === 'function' ? allStoryPhrases() : []).map((phrase) => ({
        path: `story.phraseSpeeds.${phrase.id}`,
        label: `Speed: "${phrase.text.trim()}"`,
        min: 5,
        max: 150,
        step: 1,
        unit: 'ms/char',
      })),
    ],
  },
  {
    title: 'Behavior',
    showWhen: 'v1',
    fields: [
      { path: 'behavior.keyboardNav', label: 'Keyboard arrow-key nav', type: 'checkbox' },
    ],
  },
  {
    // One title/tags/description text field per card in CONFIG.work (config.js)
    // — generated so adding a 5th card there needs no change here. Editing any
    // of these re-renders the Featured Work grid immediately (onConfigChanged
    // calls renderWorkCards(), same pattern as refreshBeatDurations()).
    title: 'Featured Work',
    showWhen: 'index', // playground.html has no Featured Work section
    fields: [
      { path: 'workCard.metaGap', label: 'Gap: title ↔ subtitle (status)', min: 0, max: 40, step: 1, unit: 'px' },
      { path: 'workCard.descGap', label: 'Gap: title line ↔ description', min: 0, max: 60, step: 1, unit: 'px' },
      { path: 'workCard.tagsGap', label: 'Gap: description ↔ tags', min: 0, max: 60, step: 1, unit: 'px' },
    ].concat(CONFIG.work.flatMap((_, i) => [
      { path: `work.${i}.title`, label: `Card ${i + 1} — title`, type: 'text' },
      { path: `work.${i}.status`, label: `Card ${i + 1} — status (e.g. "Shipping 2026")`, type: 'text' },
      { path: `work.${i}.tags`, label: `Card ${i + 1} — tags (comma-separated)`, type: 'text' },
      { path: `work.${i}.description`, label: `Card ${i + 1} — description`, type: 'text' },
      { path: `work.${i}.image`, label: `Card ${i + 1} — image path (assets/...)`, type: 'text' },
      { path: `work.${i}.video`, label: `Card ${i + 1} — video path (assets/..., overrides image)`, type: 'text' },
    ])),
  },
  {
    title: 'Case study',
    showWhen: 'case-study',
    fields: [
      { path: 'caseStudy.heroToTagline', label: 'Gap: hero video → tagline', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'caseStudy.taglineToRole', label: 'Gap: tagline → role/nav row', min: 0, max: 160, step: 1, unit: 'px' },
      { path: 'caseStudy.roleToContent', label: 'Gap: role row → first section', min: 0, max: 160, step: 1, unit: 'px' },
      { path: 'caseStudy.sectionGap', label: 'Gap: between content sections', min: 0, max: 200, step: 1, unit: 'px' },
      { path: 'caseStudy.flowGap', label: 'Gap: between Key Flows', min: 0, max: 160, step: 1, unit: 'px' },
      { path: 'caseStudy.insightGap', label: 'Gap: between Insights', min: 0, max: 160, step: 1, unit: 'px' },
      { path: 'caseStudy.template.subtitleSize', label: 'Template — subtitle font size', min: 10, max: 20, step: 1, unit: 'px' },
      { path: 'caseStudy.template.titleSize', label: 'Template — title font size', min: 18, max: 56, step: 1, unit: 'px' },
      { path: 'caseStudy.template.descriptionSize', label: 'Template — description font size', min: 12, max: 24, step: 1, unit: 'px' },
      { path: 'caseStudy.template.subtitleToTitle', label: 'Template — gap: subtitle → title', min: 0, max: 40, step: 1, unit: 'px' },
      { path: 'caseStudy.template.titleToDescription', label: 'Template — gap: title → description', min: 0, max: 40, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.titleToToggle', label: 'Before/After — gap: title → toggle', min: 0, max: 120, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.toggleToVideo', label: 'Before/After — gap: toggle → video', min: 0, max: 100, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.videoToSublabel', label: 'Before/After — gap: video → sublabel', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.sublabelToCaption', label: 'Before/After — gap: sublabel → caption', min: 0, max: 60, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.videoToCaption', label: 'Before/After — gap: video → caption (no sublabel)', min: 0, max: 80, step: 1, unit: 'px' },
      { path: 'caseStudy.beforeAfter.captionWidth', label: 'Before/After — caption max-width', min: 300, max: 1000, step: 10, unit: 'px' },
      { path: 'caseStudy.beforeAfter.captionToNextWidget', label: 'Before/After — gap: caption → next widget/title', min: 0, max: 160, step: 1, unit: 'px' },
    ],
  },
];

// Rendered 'readonly' fields register themselves here (see buildField)
// so onConfigChanged can refresh their displayed value whenever ANY field
// changes, not just the ones they directly depend on.
const READONLY_FIELD_VIEWS = [];

// Called after ANY field changes, so every dependent system stays in sync.
// This file is shared by index.html, playground.html, and about.html, which
// don't load the same set of scripts (index.html has refreshBeatDurations/
// renderWorkCards from script.js; playground.html has renderPlaygroundGallery
// from playground.js; about.html has renderAboutPage from about.js) — each
// call is guarded so this never throws on whichever page doesn't define
// that particular function.
function onConfigChanged() {
  saveConfig();
  applyConfigToCSSVars();
  if (typeof refreshBeatDurations === 'function') refreshBeatDurations();
  if (typeof renderWorkCards === 'function') renderWorkCards();
  if (typeof renderPlaygroundGallery === 'function') renderPlaygroundGallery();
  if (typeof renderAboutPage === 'function') renderAboutPage();
  READONLY_FIELD_VIEWS.forEach(({ valueEl, field }) => {
    valueEl.textContent = field.compute();
  });
}

// ---- Bezier curve editor: a tiny draggable 2-point curve widget ----
function buildBezierEditor(field) {
  const wrap = document.createElement('div');
  wrap.className = 'bezier-editor';

  const label = document.createElement('div');
  label.className = 'bezier-label';
  label.textContent = field.label;
  wrap.appendChild(label);

  const W = 300;
  const H = 160;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none'); // fill the CSS box exactly, don't letterbox
  wrap.appendChild(svg);

  const readout = document.createElement('div');
  readout.className = 'readout';
  wrap.appendChild(readout);

  // Y range extends past [0,1] — springy/overshoot curves have control
  // points with y > 1 or y < 0, and the handles need to stay reachable
  // (this was clipped off the top of the old 0-1-only viewBox).
  const Y_MIN = -0.6;
  const Y_MAX = 1.6;
  const Y_SPAN = Y_MAX - Y_MIN;

  // flip Y so (0,0) is bottom-left, (1,1) is top-right, like cubic-bezier.com
  const toSvgX = (x) => x * W;
  const toSvgY = (y) => ((Y_MAX - y) / Y_SPAN) * H;
  const fromSvgX = (sx) => sx / W;
  const fromSvgY = (sy) => Y_MAX - (sy / H) * Y_SPAN;

  function makeEl(tag, attrs) {
    const el = document.createElementNS(svgNS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  // reference lines at y=0 and y=1, so it's clear where the "normal" 0-1
  // range sits within the expanded view
  const gridY0 = makeEl('line', { x1: 0, x2: W, y1: toSvgY(0), y2: toSvgY(0), stroke: '#eee', 'stroke-width': 1, 'stroke-dasharray': '3,3' });
  const gridY1 = makeEl('line', { x1: 0, x2: W, y1: toSvgY(1), y2: toSvgY(1), stroke: '#eee', 'stroke-width': 1, 'stroke-dasharray': '3,3' });

  const path = makeEl('path', { stroke: '#0340a2', 'stroke-width': 2, fill: 'none' });
  const line1 = makeEl('line', { stroke: '#bbb', 'stroke-width': 1 });
  const line2 = makeEl('line', { stroke: '#bbb', 'stroke-width': 1 });
  const h1 = makeEl('circle', { r: 5, fill: '#0340a2', class: 'handle', 'data-handle': '0' });
  const h2 = makeEl('circle', { r: 5, fill: '#0340a2', class: 'handle', 'data-handle': '1' });
  const p0 = makeEl('circle', { r: 3, fill: '#000', cx: toSvgX(0), cy: toSvgY(0) });
  const p3 = makeEl('circle', { r: 3, fill: '#000', cx: toSvgX(1), cy: toSvgY(1) });
  [gridY0, gridY1, line1, line2, path, p0, p3, h1, h2].forEach((el) => svg.appendChild(el));

  function render() {
    const [x1, y1, x2, y2] = getPath(CONFIG, field.path);
    path.setAttribute('d', `M ${toSvgX(0)} ${toSvgY(0)} C ${toSvgX(x1)} ${toSvgY(y1)}, ${toSvgX(x2)} ${toSvgY(y2)}, ${toSvgX(1)} ${toSvgY(1)}`);
    line1.setAttribute('x1', toSvgX(0));
    line1.setAttribute('y1', toSvgY(0));
    line1.setAttribute('x2', toSvgX(x1));
    line1.setAttribute('y2', toSvgY(y1));
    line2.setAttribute('x1', toSvgX(1));
    line2.setAttribute('y1', toSvgY(1));
    line2.setAttribute('x2', toSvgX(x2));
    line2.setAttribute('y2', toSvgY(y2));
    h1.setAttribute('cx', toSvgX(x1));
    h1.setAttribute('cy', toSvgY(y1));
    h2.setAttribute('cx', toSvgX(x2));
    h2.setAttribute('cy', toSvgY(y2));
    readout.textContent = `cubic-bezier(${x1.toFixed(2)}, ${y1.toFixed(2)}, ${x2.toFixed(2)}, ${y2.toFixed(2)})`;
  }

  let dragging = null;
  function clientToSvgPoint(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    return { x: fromSvgX(sx), y: fromSvgY(sy) };
  }

  [h1, h2].forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => {
      dragging = Number(handle.dataset.handle);
      handle.setPointerCapture(e.pointerId);
    });
  });
  svg.addEventListener('pointermove', (e) => {
    if (dragging === null) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    const arr = getPath(CONFIG, field.path);
    // x stays within [0,1] (time can't go backwards); y can overshoot for springiness
    const clampedX = Math.min(1, Math.max(0, pt.x));
    const y = Math.round(pt.y * 100) / 100;
    const x = Math.round(clampedX * 100) / 100;
    if (dragging === 0) {
      arr[0] = x;
      arr[1] = y;
    } else {
      arr[2] = x;
      arr[3] = y;
    }
    render();
    onConfigChanged();
  });
  ['pointerup', 'pointercancel'].forEach((evt) => {
    svg.addEventListener(evt, () => {
      dragging = null;
    });
  });

  render();
  return wrap;
}

// ---- Range/number/checkbox field ----
function buildField(field) {
  if (field.type === 'bezier') return buildBezierEditor(field);

  // A computed, display-only value (e.g. a total that's the SUM of several
  // other editable fields) — no CONFIG path or input, just a live readout
  // kept in sync by onConfigChanged whenever anything changes.
  if (field.type === 'readonly') {
    const row = document.createElement('div');
    row.className = 'debug-field';
    const label = document.createElement('label');
    label.textContent = `${field.label} (${field.unit || ''})`;
    label.title = field.label;
    const value = document.createElement('span');
    value.className = 'debug-field-readonly-value';
    value.textContent = field.compute();
    row.append(label, value);
    READONLY_FIELD_VIEWS.push({ valueEl: value, field });
    return row;
  }

  // A row of clickable color swatches (field.options, each a "#rrggbb"
  // string) — click one to set it as CONFIG's value at field.path. The
  // currently-selected swatch gets an outline so it's clear which is active.
  if (field.type === 'swatches') {
    const row = document.createElement('div');
    row.className = 'debug-field debug-field-swatches';
    const label = document.createElement('label');
    label.textContent = field.label;
    const swatchRow = document.createElement('div');
    swatchRow.className = 'debug-swatches';
    function refreshSelected() {
      const current = getPath(CONFIG, field.path);
      Array.from(swatchRow.children).forEach((el) => {
        el.classList.toggle('is-selected', el.dataset.color.toLowerCase() === String(current).toLowerCase());
      });
    }
    field.options.forEach((color) => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'debug-swatch';
      swatch.dataset.color = color;
      swatch.style.background = color;
      swatch.title = color;
      swatch.addEventListener('click', () => {
        setPath(CONFIG, field.path, color);
        onConfigChanged();
        refreshSelected();
      });
      swatchRow.appendChild(swatch);
    });
    refreshSelected();
    row.append(label, swatchRow);
    return row;
  }

  if (field.type === 'select') {
    const row = document.createElement('div');
    row.className = 'debug-field';
    const label = document.createElement('label');
    label.textContent = field.label;
    const select = document.createElement('select');
    field.options.forEach((opt) => {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      select.appendChild(o);
    });
    select.value = getPath(CONFIG, field.path);
    select.addEventListener('change', () => {
      setPath(CONFIG, field.path, select.value);
      onConfigChanged();
      field.onChange && field.onChange(); // e.g. "Landing page version" also needs to re-mount the hero and rebuild this panel
    });
    row.append(label, select);
    return row;
  }

  if (field.type === 'text') {
    const row = document.createElement('div');
    row.className = 'debug-field debug-field-text';
    const label = document.createElement('label');
    label.textContent = field.label;
    const input = document.createElement('input');
    input.type = 'text';
    // Most 'text' fields store a plain string at field.path, read/written
    // straight through. A few (e.g. about.experience.N.details, an array
    // of bullet strings) need a stand-in: field.serialize turns the real
    // stored value into the string this input actually shows, and
    // field.parse turns an edited string back into what gets stored —
    // same "|"-joined convention as the site's own comma-separated tags
    // fields, just with a pipe since bullets can contain commas.
    input.value = field.serialize ? field.serialize(getPath(CONFIG, field.path)) : getPath(CONFIG, field.path);
    input.addEventListener('change', () => {
      setPath(CONFIG, field.path, field.parse ? field.parse(input.value) : input.value);
      onConfigChanged();
    });
    row.append(label, input);
    return row;
  }

  if (field.type === 'checkbox') {
    const row = document.createElement('div');
    row.className = 'debug-checkbox';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!getPath(CONFIG, field.path);
    input.id = `f_${field.path}`;
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = field.label;
    input.addEventListener('change', () => {
      setPath(CONFIG, field.path, input.checked);
      onConfigChanged();
    });
    row.append(input, label);
    return row;
  }

  const row = document.createElement('div');
  row.className = 'debug-field';

  const label = document.createElement('label');
  label.textContent = `${field.label} (${field.unit || ''})`;
  label.title = field.label;

  const number = document.createElement('input');
  number.type = 'number';
  number.min = field.min;
  number.max = field.max;
  number.step = field.step;
  number.value = getPath(CONFIG, field.path);

  const range = document.createElement('input');
  range.type = 'range';
  range.min = field.min;
  range.max = field.max;
  range.step = field.step;
  range.value = getPath(CONFIG, field.path);

  function commit(value) {
    const num = Number(value);
    if (Number.isNaN(num)) return;
    setPath(CONFIG, field.path, num);
    number.value = num;
    range.value = num;
    onConfigChanged();
  }

  range.addEventListener('input', () => commit(range.value));
  number.addEventListener('change', () => commit(number.value));

  row.append(label, number, range);
  return row;
}

// ============================================================================
// Live edit: drag a collage video to reposition it, drag its corner handle
// to resize it — writes straight into CONFIG.collage.photos, no need to
// tweak a slider and replay the beat to see it.
// ============================================================================
let collageEditActive = false;
let collageEditCleanup = [];

function findCollageBeatIndex() {
  return BEATS.findIndex((b) => b.type === 'collage');
}

function toggleCollageLiveEdit(button) {
  collageEditActive = !collageEditActive;
  if (collageEditActive) {
    pause();
    goToBeat(findCollageBeatIndex(), { skipAnimation: true });
    setupCollageLiveEdit();
    button.textContent = 'Stop live-editing';
  } else {
    teardownCollageLiveEdit();
    button.textContent = 'Drag to reposition/resize';
  }
}

function setupCollageLiveEdit() {
  const collageEl = document.querySelector('.collage');
  if (!collageEl) return;
  collageEl.classList.add('is-editable');
  Array.from(collageEl.querySelectorAll('.collage-photo-wrap')).forEach((wrap) => {
    const handle = document.createElement('div');
    handle.className = 'collage-resize-handle';
    wrap.appendChild(handle);
    collageEditCleanup.push(attachCollageDragHandlers(wrap, handle));
  });
}

function teardownCollageLiveEdit() {
  collageEditCleanup.forEach((cleanup) => cleanup());
  collageEditCleanup = [];
  const collageEl = document.querySelector('.collage');
  if (collageEl) collageEl.classList.remove('is-editable');
}

// Returns a cleanup function that removes all listeners this attached.
function attachCollageDragHandlers(wrap, handle) {
  const index = Number(wrap.dataset.index);
  let mode = null; // 'move' | 'resize'
  let startX = 0;
  let startY = 0;
  let startItem = null;

  function start(e, m) {
    mode = m;
    startX = e.clientX;
    startY = e.clientY;
    startItem = { ...CONFIG.collage.photos[index] };
    e.stopPropagation();
    e.preventDefault();
  }
  function onWrapDown(e) {
    start(e, 'move');
  }
  function onHandleDown(e) {
    start(e, 'resize');
  }
  function onMove(e) {
    if (!mode) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const item = CONFIG.collage.photos[index];
    if (mode === 'move') {
      item.x = Math.round(startItem.x + dx);
      item.y = Math.round(startItem.y + dy);
    } else {
      item.w = Math.max(20, Math.round(startItem.w + dx));
      item.h = Math.max(20, Math.round(startItem.h + dy));
    }
    setCollagePhotoBox(wrap, item);
    onConfigChanged();
  }
  function onUp() {
    mode = null;
  }

  wrap.addEventListener('pointerdown', onWrapDown);
  handle.addEventListener('pointerdown', onHandleDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  return () => {
    wrap.removeEventListener('pointerdown', onWrapDown);
    handle.removeEventListener('pointerdown', onHandleDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    handle.remove();
  };
}

// ---- Build the whole panel ----
function buildDebugPanel() {
  const panel = document.getElementById('debugPanel');
  panel.innerHTML = '';

  const heading = document.createElement('h2');
  heading.textContent = 'Animation debug panel';
  panel.appendChild(heading);

  // The beat indicator and beat-navigation controls below are all v1
  // concepts (BEATS, playing, goToBeat) — version 2 has no beats to show
  // or jump between, so none of this is built at all while it's active;
  // playground.html/about.html never have them AT ALL (see isPlaygroundPage/
  // isAboutPage, above).
  const showV1Controls = !isPlaygroundPage && !isAboutPage && CONFIG.site.version === 'v1';

  if (showV1Controls) {
    const beatIndicator = document.createElement('div');
    beatIndicator.className = 'beat-indicator';
    panel.appendChild(beatIndicator);
    function updateIndicator() {
      const beat = BEATS[currentIndex];
      beatIndicator.textContent = `Beat ${currentIndex + 1}/${BEATS.length} — ${beat.chapter} / ${beat.type}${playing ? ' ▶' : ' ⏸'}`;
    }
    setInterval(updateIndicator, 300);
  }

  const actions = document.createElement('div');
  actions.className = 'debug-actions';

  if (showV1Controls) {
    const jumpSelect = document.createElement('select');
    BEATS.forEach((b, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = `${i + 1}. ${b.chapter}/${b.type}`;
      jumpSelect.appendChild(opt);
    });
    jumpSelect.addEventListener('change', () => {
      pause();
      goToBeat(Number(jumpSelect.value));
    });

    const replayBtn = document.createElement('button');
    replayBtn.textContent = 'Replay current beat';
    replayBtn.addEventListener('click', () => {
      pause();
      goToBeat(currentIndex);
    });

    const playBtn = document.createElement('button');
    playBtn.textContent = 'Play/Pause';
    playBtn.addEventListener('click', () => (playing ? pause() : play()));

    actions.append(jumpSelect, replayBtn, playBtn);
  }

  const resetBtn = document.createElement('button');
  resetBtn.textContent = 'Reset to defaults';
  resetBtn.addEventListener('click', () => {
    if (!confirm('Reset all animation parameters to their defaults?')) return;
    resetConfig();
    if (typeof refreshBeatDurations === 'function') refreshBeatDurations();
    // resetConfig() also resets site.version — make the actual hero match it
    // again (index.html only; playground.html has no hero/version concept).
    if (typeof applyLandingVersion === 'function') applyLandingVersion();
    if (typeof renderPlaygroundGallery === 'function') renderPlaygroundGallery();
    if (typeof renderAboutPage === 'function') renderAboutPage();
    buildDebugPanel(); // rebuild controls to reflect reset values
  });

  const exportBtn = document.createElement('button');
  exportBtn.textContent = 'Copy config as JSON';
  exportBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(JSON.stringify(CONFIG, null, 2));
    exportBtn.textContent = 'Copied!';
    setTimeout(() => (exportBtn.textContent = 'Copy config as JSON'), 1200);
  });

  const bakeBtn = document.createElement('button');
  bakeBtn.textContent = 'Save to config.js';
  bakeBtn.title = 'Writes your current tuned values straight into config.js on disk (Chrome/Edge only)';
  bakeBtn.addEventListener('click', async () => {
    const originalText = bakeBtn.textContent;
    bakeBtn.textContent = 'Saving…';
    try {
      const changeCount = await bakeConfigToFile();
      bakeBtn.textContent = changeCount > 0 ? `Saved (${changeCount} changed)` : 'Already up to date';
    } catch (e) {
      bakeBtn.textContent = 'Failed — see console';
      console.error('Save to config.js failed:', e);
    }
    setTimeout(() => (bakeBtn.textContent = originalText), 2000);
  });

  actions.append(resetBtn, exportBtn, bakeBtn);
  panel.appendChild(actions);

  FIELD_SECTIONS.forEach((section) => {
    // showWhen is 'v1' (index.html, and only while that version is active),
    // 'index' (index.html, either version), 'playground' (playground.html
    // only), 'about' (about.html only), or 'case-study' (nyugo.html and any
    // future case study page) — see isPlaygroundPage/isAboutPage/
    // isCaseStudyPage/showV1Controls above for why both the page AND
    // CONFIG.site.version matter here.
    if (section.showWhen === 'v1' && ((isPlaygroundPage || isAboutPage || isCaseStudyPage) || CONFIG.site.version !== 'v1')) return;
    if (section.showWhen === 'index' && (isPlaygroundPage || isAboutPage || isCaseStudyPage)) return;
    if (section.showWhen === 'playground' && !isPlaygroundPage) return;
    if (section.showWhen === 'about' && !isAboutPage) return;
    if (section.showWhen === 'case-study' && !isCaseStudyPage) return;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = section.title;
    details.appendChild(summary);

    if (section.title === 'Art collage') {
      const editBtn = document.createElement('button');
      editBtn.textContent = collageEditActive ? 'Stop live-editing' : 'Drag to reposition/resize';
      editBtn.style.margin = '8px 10px';
      editBtn.addEventListener('click', () => toggleCollageLiveEdit(editBtn));
      details.appendChild(editBtn);
      details.open = true; // so the button's effect is visible right away
    }

    section.fields.forEach((field) => details.appendChild(buildField(field)));
    panel.appendChild(details);
  });
}

// ---- Toggle wiring ----
function toggleDebugPanel(force) {
  const panel = document.getElementById('debugPanel');
  const willShow = force !== undefined ? force : panel.hidden;
  panel.hidden = !willShow;
  if (willShow && !panel.dataset.built) {
    buildDebugPanel();
    panel.dataset.built = '1';
  }
}

document.getElementById('debugToggle').addEventListener('click', () => toggleDebugPanel());
document.addEventListener('keydown', (e) => {
  if (e.key === 'd' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    toggleDebugPanel();
  }
});
