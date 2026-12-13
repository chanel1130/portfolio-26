// ============================================================================
// Every tunable number in the bracket animation lives here, in one place,
// so the debug panel (debug-panel.js) can read and rewrite them without
// touching the logic in script.js. script.js reads CONFIG.* instead of
// hardcoded literals.
//
// Two kinds of values:
//  - plain numbers/strings read directly by script.js when it builds beats
//  - values pushed onto CSS custom properties (applyConfigToCSSVars) so the
//    *CSS* transitions in style.css (durations, easings, sizes) stay in
//    sync too, without string-replacing the stylesheet.
// ============================================================================

const DEFAULT_CONFIG = {
  // One accent color, reused everywhere the site needs a "brand" color
  // instead of plain black/gray — swapped from the debug panel's swatch
  // picker (THEME_SWATCHES, below), applied via the --cfg-theme-color CSS
  // var (applyConfigToCSSVars) and read directly as CONFIG.theme.color by
  // the few spots that aren't CSS (the code sketch's ball fill, drawn on
  // a <canvas>, can't use a CSS var).
  theme: {
    color: '#ff2e8a', // hot pink — picked first
  },

  // Which landing-page hero to show — switchable live from the very first
  // section of the debug panel (see applyLandingVersion() in script.js).
  // 'v1' is the original bracket sequence, archived here exactly as it
  // was — every other section below still tunes it. 'v2' is a new,
  // simplified hero: the same title/intro text (no hover/click), and just
  // the code chapter's live sketch + its two sliders in the center,
  // nothing else — see mountV2CodeSketch() in script.js.
  site: {
    version: 'v2', // 'v2' is now the default, per feedback
  },

  timing: {
    emptyDuration: 220, // beat 1: blank brackets
    firstPauseDuration: 650, // beat 2: the one "..." moment
    introRevealDuration: 6000, // beats 3-6: hey -> full sentence -> highlight -> signature
    chapterPauseDuration: 550, // the empty "( )" before design/code/art
    codeSingleDuration: 2600,
    collageDuration: 6600,
  },

  bracket: {
    gap: 15, // px, between "(" / content / ")" — applies to every beat
    resizeDuration: 600, // ms, the wrap's width transition
    resizeEasing: [0, {}, {}, {}], // springy overshoot
    fadeDuration: 110, // ms, the opacity transition (same for in and out)
    fadeHold: 400, // ms, JS wait between the content swap and the fade-in starting
  },

  typewriter: {
    speedHey: 45, // ms per character, typing "hey,"
    speedRest: 32, // ms per character, typing " I'm chanel f."
    pauseAfterHey: 550, // ms, pause after the comma before continuing
    pauseBeforeRestructure: 500, // ms, pause after typing finishes
  },

  signature: {
    highlightDelay: 130, // ms after restructuring before c/f turn blue + rest turns gray
    grayHoldDuration: 500, // ms the gray state holds before collapsing
    collapseDuration: 650, // ms, CSS max-width/opacity transition on the fading text ("hey, I'm chanel f." -> "c f.")
    // Monotonic ease-out — NOT a back/overshoot curve. An overshoot curve
    // briefly animates PAST the target before settling (e.g. shrinking to
    // narrower than the final width, then bouncing back out). For a width
    // transition that's exactly where "c"/"f." live right at the edge, so
    // any overshoot = a visible clip of the letter for a frame.
    collapseEasing: [{}, {}, {}, {}],
    holdBeforeStackInsert: 150, // ms pause after the bracket settles from the collapse before the stack appears
    slideDuration: 910, // ms, stage 2: "c f." -> stack reveal (the photo FLIP-slide/crossfade only — the bracket itself uses bracketFollowDuration, below, so it doesn't lag behind)
    slideEasing: [0, {}, {}, {}], // stage 2's bezier — drives the letter slide + photo crossfade
    bracketFollowDuration: 280, // ms — how fast the BRACKET itself snaps to fit once content has already changed size (after the text collapses, and after the stack is inserted). Kept short and separate from collapseDuration/slideDuration so the bracket reads as quickly chasing the content instead of slowly trailing it.
    bracketFollowEasing: [{}, {}, {}, {}], // fast + monotonic, same no-overshoot reasoning as collapseEasing above
    size: 25, // vh, the photo stack's height (aspect ratio 4:5)
    letterGap: 32, // px, margin on each side of the stack (space from "c" / "f.")
    offsets: [
      { tx: -22, ty: 16 },
      { tx: 18, ty: -16 },
      { tx: 0, ty: 0 },
    ],
    revealStagger: 710, // ms between each photo appearing
    revealDuration: 60, // ms, the crossfade speed between photos — kept fast
  },

  // The design chapter: mimics drawing a frame in Figma. A cursor (+ name
  // tag) drags a corner from the box's top-left out to its bottom-right,
  // growing a blank, bordered rectangle as it goes; once it's fully drawn,
  // the video fades in to fill it and the cursor/tag start an idle float.
  // Near the end, it closes the same way it opened, in reverse (原路返回):
  // the video fades out, then the drag retraces itself back to nothing.
  // See mountDesignFrame in script.js.
  designFrame: {
    size: 28, // vh, height (aspect ratio matches design-video.mp4, ~16:9)
    gap: 20, // px, margin on each side (space from brackets)
    cursorStartDelay: 300, // ms the cursor sits still before it starts dragging
    growDuration: 900, // ms, the drag out — frame growing from 0 to full size
    growEasing: [{}, 0, {}, {}],
    revealFadeDuration: 450, // ms, video fades in once the frame's fully drawn
    holdDuration: 6600, // ms the video plays before closing back up (~one loop)
    closeFadeDuration: 450, // ms, video fades out before the drag-back starts
    closeDuration: 900, // ms, the drag back — frame shrinking from full size to 0
    closeEasing: [{}, 0, {}, {}],
    floatAmplitude: 14, // px, how far the cursor/tag bob up and down once settled
    floatDuration: 1600, // ms, one full up-down cycle of that bob
  },

  codeSingle: {
    // Capped so it actually fits the viewport — anything taller than that
    // just gets cropped off-screen (the balls hang below the anchors, so
    // a box taller than the screen loses them entirely, not just "looks
    // small"). To make the structure look BIGGER, tighten
    // CODE_SKETCH_CROP in code-sketch.js (zoom in) instead of raising
    // this past what fits.
    size: 55, // vh
    fadeScaleDuration: 710, // ms
    startScale: 0.27,
    ballCount: 3, // the live sketch's default — also adjustable on-page via its own slider
    speed: 0.02,
    ballSize: 20, // px (native/pre-scale) — also adjustable on-page via its own slider
    // '' = spring (the normal look), 'debug' = red outline + live speed
    // readout per ball, 'trail' = balls only, fading motion trails instead
    // of being cleared each frame — see createCodeSketch, code-sketch.js.
    mode: '',
  },

  // The footer's "photo on a spring" (see mountFooterSpring, footer-spring.js
  // — shared by both index.html and playground.html, since both have this
  // same footer). All in px, in the .footer-spring box's own local
  // coordinate space (560×420 — see W/H there), read fresh every animation
  // frame, so every one of these updates live as its slider moves, with no
  // page reload.
  footerSpring: {
    ballOffsetX: 224, // each anchor dot's distance left/right of the photo's resting center
    ballOffsetY: -105, // each anchor dot's height, relative to the photo's resting center (negative = higher up)
    ballGap: 25, // extra push OUT along that same direction (negative pulls the dot back in toward the photo) — on top of ballOffsetX/Y, not instead of it
    ballRadius: 10,
    photoX: 0, // the photo's resting position, relative to the box's own center
    photoY: 16,
    photoWidth: 300, // height follows from this via the photo's fixed 3:4 aspect ratio
    attachInset: 133, // how far into the photo (from its edge) each string's attach point sits — bigger closes any gap further
    springK: 0.04, // how stiffly the photo springs back to rest after being dragged and released
    photoRadius: 8, // px — corner rounding, pushed to --cfg-footer-photo-radius (style.css)
  },

  // playground.html's gallery — per Figma (the "playground" frame). Each
  // row is a run of same-height tiles (video or image) whose WIDTHS below
  // are relative weights (flex-grow), not literal px — so the row always
  // fills the content column exactly, regardless of itemGap, the same way
  // Figma's own row did, just without copying its (slightly inconsistent)
  // sketch-file gap values. Captions are plain text so they're editable
  // here/in the debug panel ("Playground gallery" section) — nothing
  // Figma-sourced about the copy itself.
  playground: {
    itemGap: 10, // px, between tiles WITHIN a row
    rowGap: 80, // px, between rows — wider than itemGap on purpose: leaves room for each row's captions
    captionGap: 16, // px, between a tile's media and its own caption below it
    rows: [
      {
        height: 340,
        items: [
          { type: 'video', src: 'assets/art-videos/art-1.mp4', weight: 362, caption: 'Aliens' },
          { type: 'video', src: 'assets/art-videos/art-4.mp4', weight: 607, caption: 'The last child in the world' },
          { type: 'video', src: 'assets/art-videos/art-5.mp4', weight: 277, caption: 'The waterfall' },
        ],
      },
      {
        height: 474,
        items: [
          { type: 'video', src: 'assets/art-videos/art-7.mp4', weight: 854, caption: 'Imaginary creature' },
          { type: 'image', src: 'assets/signature-3.jpeg', weight: 399, caption: 'Self portrait' },
        ],
      },
      {
        height: 477,
        items: [
          { type: 'video', src: 'assets/playground-videos/flux.mp4', weight: 437, caption: 'In flux' },
          { type: 'video', src: 'assets/playground-videos/elsewhere.mp4', weight: 339, caption: 'Elsewhere: a temperature lamp' },
          { type: 'video', src: 'assets/art-videos/art-2.mp4', weight: 454, caption: 'Clair de lune' },
        ],
      },
      {
        height: 911,
        items: [
          { type: 'video', src: 'assets/art-videos/art-3.mp4', weight: 507, caption: 'Whales' },
          { type: 'image', src: 'assets/signature-4-bag.jpg', weight: 730, caption: 'miu miu moo moo' },
        ],
      },
    ],
  },

  collage: {
    startSize: { w: 14, h: 18 }, // vh, box size the moment the beat appears
    finalSize: { w: 100, h: 60 }, // vh, fully spread box size
    bracketGap: 5, // px, distance from brackets (independent of the global bracket gap)
    growDuration: 650, // ms, box width/height transition
    growEasing: [{}, {}, {}, {}],
    staggerStart: 120, // ms, when the 4th-closest photo starts (the 3 closest start at 0)
    staggerStep: 110, // ms, added per photo after that
    opacityDuration: 610, // ms
    transformDuration: 1730, // ms, position/scale — intentionally longer than opacity
    photos: [
      { x: -32, y: -63, w: 164, h: 150 },
      { x: -139, y: 88, w: 132, h: 129 },
      { x: 97, y: 32, w: 148, h: 270 },
      { x: -270, y: -2, w: 236, h: 110 },
      { x: 231, y: -70, w: 158, h: 155 },
      { x: 313, y: 35, w: 106, h: 137 },
      { x: 36, y: 51, w: 185, h: 119 },
    ],
  },

  // about.html — per Figma (about-1 the resting page, about-2 demonstrating
  // the two interactions: clicking an experience/education row to expand
  // its detail bullets, and hovering a gallery photo to show a caption near
  // the cursor). experience/education `details` and gallery `caption` are
  // mostly empty here — Figma only worked out ONE example of each — so
  // they're editable from the debug panel's "About page" section rather
  // than needing a code change to fill in.
  about: {
    // Gap before each section, independently tunable — pushed to their own
    // --cfg-about-gap-* CSS vars below.
    sectionGaps: {
      experience: 300, // px — intro → Experience
      education: 120, // px — Experience → Education
      artists: 200, // px — Education → Artists
      outside: 200, // px — Artists → Outside of work
    },
    // Gaps inside the intro block itself — heading→body (the dot/heading
    // row down to the paragraph+photo row) and body→photo (the paragraph's
    // own gap from the photo, inside that row).
    introGaps: {
      topToHeading: 300, // px — space above the heading row, below the header
      headingToBody: -100, // px
      bodyToPhoto: 120, // px
    },
    photoRadius: 8, // px — corner rounding on the intro photo, pushed to --cfg-about-photo-radius (style.css)
    intro: [
      "I graduated from NYU Shanghai in 2026 with a B.S. in Interactive Media Arts, and I'm currently pursuing a master's in Information Experience Design at Pratt.",
      "I'm a designer who cares deeply about how information is perceived, understood, and visually delivered. I love turning complex information into something clear, engaging, and fun to explore.",
      'I also make art that gives a voice to the unspoken things we experience, remember, and sometimes overlook.',
    ],
    // `logo` — downloaded straight from Figma's own "about-3" frame (each
    // entry's icon is a real logo there now, not the flat gray placeholder
    // it used to be). CuriooWorks' is plain black-on-white, so it gets a
    // subtle border (see .about-entry-icon--bordered, style.css) — every
    // other logo already has its own colored background.
    experience: [
      {
        company: 'Pratt Institute',
        logo: 'assets/about/logos/pratt.png',
        role: 'Tech Design Graduate Assistant',
        year: 'Present',
        details: [
          'Designed digital and print visual materials for Pratt CTL initiatives, translating program information into accessible visual experiences.',
          'Supported website design and content updates for academic events using Claude Code and Cargo.',
        ],
      },
      {
        company: 'CuriooWorks',
        logo: 'assets/about/logos/curiooworks.png',
        role: 'Product Design Intern',
        year: '2026',
        details: [
          'Co-designed and taught an AI game design summer camp for 2nd–4th graders, creating 60+ game ideation cards, worksheets, a progress map, and a museum quest book.',
          'Evaluated 10+ AI coding tools and ran through 5 Replit-assisted prototyping cycles to inform the AI game-building workflow.',
          'Organized AI Day for 100+ students, coordinating events and workshops to grow CuriooWorks’ creative tech community and influence.',
        ],
      },
      {
        company: 'WeFIRE',
        logo: 'assets/about/logos/wefire.png',
        role: 'UX Design Intern',
        year: '2025',
        details: [
          'Designed user flows and core screens for a 0-to-1 AI-powered personal finance product, simplifying data collection into a lightweight onboarding experience.',
          'Delivered high-fi prototypes to the design lead and 2 engineers, supporting development of the MVP.',
          'Redesigned the product website with a cohesive design system and 10+ visual assets.',
        ],
      },
      {
        company: 'New York University',
        logo: 'assets/about/logos/nyu.png',
        role: 'UX Designer',
        year: '2024',
        details: [
          "Conducted 5+ qualitative user research sessions to uncover student pain points and usability issues in NYU's shuttle-tracking experience.",
          'Designed end-to-end user flows and interfaces for a shuttle-tracking PWA, introducing real-time tracking, route planning, and saved routes across 7 shuttle routes, increasing key task efficiency by 80%.',
          'Partnered with an engineer to develop and launch the product, reaching 30+ daily active users.',
        ],
      },
      {
        company: 'Roland Berger',
        logo: 'assets/about/logos/roland-berger.png',
        role: 'Graphic Design Intern',
        year: '2023',
        details: [
          'Designed 300+ presentation slides, translating business insights into clear visual narratives through information hierarchy, data visualization, and layout design.',
        ],
      },
    ],
    education: [
      {
        company: 'Pratt Institute',
        logo: 'assets/about/logos/pratt.png',
        role: 'M.S. in Information Experience Design',
        year: '2026-2028',
        details: ['Courses taken: Usability Theory and Practice, Information Architecture, Design Systems'],
      },
      {
        company: 'New York University Shanghai',
        logo: 'assets/about/logos/nyu-shanghai.png',
        role: 'B.S. in Interactive Media Arts',
        year: '2022-2026',
        details: [
          'Graduated summa cum laude (GPA: 3.9/4.0)',
          'Courses taken: Creative Coding, ABC Browser, Data Visualization, Data: Code it, Make it,  Nature of Code, Designing Motion, Interactive 3D, UX Design',
        ],
      },
    ],
    // `weight` is a relative flex-grow weight (same trick as
    // CONFIG.about.gallery/CONFIG.playground.rows below) taken straight
    // from Figma's own per-image widths (148/147/226, all at the same
    // 148-tall row) — NOT equal thirds. Xu Bing's own image is a 2-panel
    // diptych, deliberately wider in Figma than Nara's/Lupi's single-subject
    // photos, and forcing it into an equal-width square cropped both
    // panels together badly.
    artists: [
      { name: 'YOSHITOMO NARA', image: 'assets/about/artist-nara.jpg', weight: 148 },
      { name: 'GIORGIA LUPI', image: 'assets/about/artist-lupi.jpg', weight: 147 },
      { name: 'XU BING', image: 'assets/about/artist-xubing.jpg', weight: 226 },
    ],
    // The "outside of work" gallery — the one part of this page allowed to
    // break out past the 540px column (see .about-gallery, style.css).
    // `weight` is a relative flex-grow weight, same trick as
    // CONFIG.playground.rows — not a literal px width.
    gallery: [
      { type: 'image', src: 'assets/about/collage-1.jpg', weight: 437, caption: 'Friends:)' },
      { type: 'image', src: 'assets/about/dscf5631.jpg', weight: 193, caption: 'Graduating in SH!' },
      { type: 'image', src: 'assets/about/cook.jpeg', weight: 417, caption: 'Always cooking something new...' },
      { type: 'image', src: 'assets/about/img-0223.jpg', weight: 217, caption: 'Me shoveling snow in 2008' },
      { type: 'image', src: 'assets/about/img-0675.jpg', weight: 217, caption: 'Always at an art/design event' },
      { type: 'image', src: 'assets/about/img-1078.jpg', weight: 218, caption: 'Fun nights out in NYC' },
    ],
  },

  // The "outside of work" gallery's hover flourish (.about-gallery-item:hover,
  // style.css) — every value here is pushed onto a --cfg-about-gallery-hover-*
  // CSS custom property by applyConfigToCSSVars, so every field updates the
  // live transition with no reload (same pattern as bracket.resizeEasing).
  aboutGalleryHover: {
    liftX: 0, // px, sideways shift on hover
    liftY: 0, // px, vertical shift on hover (negative = up)
    scale: 1, // the hovered photo's scale factor (1 = no change)
    shadowX: 0, // px, drop shadow's horizontal offset
    shadowY: 8, // px, drop shadow's vertical offset
    shadowBlur: 22, // px, drop shadow's blur radius
    shadowOpacity: 0.1, // 0–1, drop shadow's darkness
    duration: 1200, // ms, how long the lift/scale/shadow transition takes (both in AND back out)
    delay: 0, // ms, pause before that transition starts
    easing: [0.35, 1.19, 0.53, 0.96], // cubic-bezier control points
    // How long the lifted/scaled state LINGERS after the cursor actually
    // leaves, before it's allowed to start transitioning back down — see
    // mountAboutGalleryHover's hold-timer (about.js). Purely a JS setTimeout
    // delay, so it has no matching --cfg-* CSS var of its own.
    holdDuration: 0, // ms
  },

  // The heading dot's continuous small-big-small loop (.about-heading-dot,
  // style.css) — every value here is pushed onto a --cfg-heading-dot-pulse-*
  // CSS custom property by applyConfigToCSSVars, same pattern as
  // aboutGalleryHover just above.
  aboutHeadingDotPulse: {
    minScale: 0.3, // the dot's resting size (1 = no change)
    maxScale: 1, // the dot's size at the peak of the pulse
    duration: 1400, // ms, one full small-big-small cycle
    easing: [0.45, 0, 0.55, 1], // cubic-bezier control points
  },

  story: {
    mode: 'letter', // 'letter' | 'word' | 'phrase' — reveal granularity, switchable in the debug panel
    typeSpeed: 30, // ms per character — fallback speed for any phrase not listed below
    pauseAfterComma: 480, // ms, extra pause right after typing a "," or ":" (like the intro's pause after "hey,")
    // Per-phrase typing speed (ms/char), keyed by the phrase `id`s in
    // STORY_LINES (script.js) — lets each chunk of each story type at its
    // own pace. Debug panel builds one slider per entry here automatically.
    phraseSpeeds: {
      iDesign: 30,
      recipes: 30,
      twoYears: 30,
      fourProjects: 30,
      oneTopic: 30,
      noOneTalks: 30,
      restroom: 30,
      iFirstLearned: 30,
      generativeVisuals: 30,
    },
    eraseSpeed: 20, // ms per character, erasing from the end
    holdAfterTyped: 2800, // ms a fully-typed line stays up — long enough to actually read it
    pauseBeforeNext: 600, // ms blank pause after erasing, before the next line types in
    maxWidth: 700, // px — ~5-6 words/line, exactly 2 lines for all 3 story sentences (measured)
  },

  behavior: {
    // pauseOnHover removed entirely (not just defaulted off) — per
    // feedback, the only thing that should ever pause autoplay is
    // clicking a word in the hero (see jumpToChapterAndPause in
    // script.js); the mouse just resting near the center of the page
    // used to pause it too.
    keyboardNav: true,
  },

  // The Featured Work cards below the hero, matching Figma's 4 projects.
  // `tags` is stored as one comma-separated string (editable as a single
  // text field in the debug panel) and split into a list when rendered.
  // `status` is the "/ Shipping 2026" part next to the title. `image` is a
  // path under assets/ — leave it empty for a plain placeholder box (all 4
  // still are, in Figma too — no real screenshots uploaded yet).
  // Spacing WITHIN each Featured Work card's text block — three independent
  // gaps, each its own debug panel slider ("Featured Work" section):
  //   metaGap  — "matchspace"  <-> "/ Shipping 2026"   (within the title line)
  //   descGap  — the title line <-> "Notion for..."    (description)
  //   tagsGap  — "Notion for..." <-> the tags row
  workCard: {
    metaGap: 6,
    descGap: 0,
    tagsGap: 16,
  },

  // nyugo.html (the NYU GO case study) — per Figma's "portfolio outline"
  // frame. Only the hero/role/nav shell and ONE content section (Impact)
  // exist so far, as a template for the sections still to come; its sizes/
  // gaps are tunable from the debug panel's "Case study" section so they
  // can be matched to Figma exactly without a code change.
  caseStudy: {
    heroToTagline: 42, // px, gap: hero video -> tagline
    taglineToRole: 64, // px, gap: tagline -> role/nav row
    roleToContent: 64, // px, gap: role row -> first content section
    sectionGap: 100, // px, gap between content sections
    flowGap: 160, // px, gap between each Key Flows video/text row
    insightGap: 120, // px, gap above each "Insight N" title (Research & Design Process)
    template: {
      subtitleSize: 12, // px
      titleSize: 32, // px
      descriptionSize: 16, // px
      subtitleToTitle: 16, // px, gap: subtitle -> title
      titleToDescription: 16, // px, gap: title -> description
    },
    // Before/After widget (Deliverables) — gaps between its own parts,
    // tunable from the debug panel so they can be nudged without a code
    // change. "toggle" is the Before/After pill; "sublabel" is the small
    // gray label some demos have under their video (e.g. "The home page").
    beforeAfter: {
      titleToToggle: 10, // px, gap: title -> toggle pill
      toggleToVideo: 12, // px, gap: toggle pill -> video
      videoToSublabel: 24, // px, gap: video -> sublabel (when present)
      sublabelToCaption: 8, // px, gap: sublabel -> caption (when both present)
      videoToCaption: 4, // px, gap: video -> caption (when there's no sublabel)
      captionWidth: 800, // px, max-width of the caption text
      captionToNextWidget: 120, // px, gap: a widget's caption -> whatever comes next — the next widget's toggle pill (home page -> service page) or the next deliverable's title (-> "One clear path to get in touch")
    },
  },

  work: [
    {
      title: 'matchspace',
      status: 'Concept 2026',
      tags: 'Product Design, Desktop & Mobile, UX for AI',
      description: 'Designing a client-centered dashboard for real estate agents',
      image: 'assets/work-images/matchspace-solution-img-1.jpg',
      video: '',
      href: 'matchspace.html',
    },
    {
      title: 'B-Line Urban Delivery',
      // Shorter name for the "View {name}" card hover (script.js) and the
      // case study's own breadcrumb (bline.html) — the other titles are
      // already short enough to use as-is.
      shortTitle: 'B-Line',
      status: 'Shipping 2026',
      tags: 'Usability Testing, UX Design, Desktop',
      description: 'Guiding first-time visitors through an urban delivery company’s website',
      image: '',
      video: 'assets/work-videos/bline-brand-intro-3.mp4',
      href: 'bline.html',
    },
    {
      title: 'NYU GO',
      status: 'Shipped 2025',
      tags: 'Product Design, Mobile',
      description: 'Making campus transportation easier to navigate',
      image: '',
      video: 'assets/work-videos/nyugo-hero.mp4',
      href: 'nyugo.html',
    },
    {
      title: 'WeFIRE',
      status: 'Shipped 2025',
      tags: 'Product Design, UX for AI',
      description: "Designing Trust for WeFIRE's Personal Finance AI Assistant",
      image: 'assets/work-images/wefire-thumbnail.jpg',
    },
  ],
};

// Deep clone so DEFAULT_CONFIG is never mutated — "reset to defaults" in the
// debug panel just re-clones from here.
function cloneConfig(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const CONFIG_STORAGE_KEY = 'portfolio26.animConfig';

// `work` (and about.experience/about.education/etc, below) are arrays of
// objects. Object.assign on an array replaces whole items by index, so an
// old saved item missing a field added later (e.g. a "logo" added after
// someone already saved an edit from the debug panel) would silently drop
// it — merge each item's own fields instead, so new fields always survive.
function mergeArrayOfObjects(defaultArr, savedArr) {
  if (!Array.isArray(savedArr)) return defaultArr;
  return defaultArr.map((def, i) => (savedArr[i] ? Object.assign({}, def, savedArr[i]) : def));
}

// Some arrays (about.gallery, about.experience/education, playground.rows'
// items) mix CODE content (video/image src, order, company/role/year —
// never edited from the debug panel) with a couple of fields that ARE
// editable there (caption, details). mergeArrayOfObjects above copies the
// WHOLE saved item over, so once a visitor's browser has saved a config,
// editing e.g. a src or reordering items in code silently keeps losing to
// their old saved copy forever. This only carries over the given `fields`
// from saved, so everything else always follows the current code default.
function mergeEditableFields(defaultItem, savedItem, fields) {
  const merged = Object.assign({}, defaultItem);
  fields.forEach((field) => {
    if (savedItem && savedItem[field] !== undefined) merged[field] = savedItem[field];
  });
  return merged;
}

// Looks up each default item's saved counterpart by `matchKey` (e.g. "src",
// "company") instead of array position, so reordering items in code (like
// swapping two playground videos) doesn't hand a saved caption to the
// wrong item just because it's now at that item's old index.
function mergeEditableFieldsByKey(defaultArr, savedArr, matchKey, fields) {
  if (!Array.isArray(savedArr)) return defaultArr;
  return defaultArr.map((def) => {
    const saved = savedArr.find((s) => s && s[matchKey] === def[matchKey]);
    return saved ? mergeEditableFields(def, saved, fields) : def;
  });
}

function loadConfig() {
  try {
    const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!saved) return cloneConfig(DEFAULT_CONFIG);
    const parsed = JSON.parse(saved);
    // shallow-merge per section so a saved config from an older version
    // (missing newer fields) doesn't crash — defaults fill the gaps.
    const merged = cloneConfig(DEFAULT_CONFIG);
    Object.keys(merged).forEach((section) => {
      if (!parsed[section]) return;
      if (Array.isArray(merged[section])) {
        merged[section] = mergeArrayOfObjects(merged[section], parsed[section]);
      } else {
        Object.assign(merged[section], parsed[section]);
        // A section can itself hold arrays-of-objects (about.experience,
        // about.education, ...) — Object.assign just copied the SAVED
        // array wholesale over the default one above, so redo those
        // per-item, same reasoning as the top-level array case. Only for
        // arrays of OBJECTS, though — a plain array of strings/numbers
        // (about.intro's paragraphs, aboutGalleryHover.easing's 4 control
        // points) has no per-item fields to merge, and running them
        // through Object.assign({}, aNumber, aNumber) silently turns each
        // one into {} (breaking the paragraph text / the easing curve) —
        // Object.assign above already copied those in correctly as-is.
        Object.keys(merged[section]).forEach((key) => {
          const defaultArr = DEFAULT_CONFIG[section][key];
          const isObjectArray = Array.isArray(defaultArr) && defaultArr.length > 0 && typeof defaultArr[0] === 'object' && defaultArr[0] !== null;
          if (isObjectArray && Array.isArray(parsed[section][key])) {
            merged[section][key] = mergeArrayOfObjects(defaultArr, parsed[section][key]);
          }
        });
      }
    });

    // Override the generic merge above for the few arrays that mix code
    // content with debug-panel-editable fields (see mergeEditableFields) —
    // everything except the listed fields always comes from the current
    // code default, never from whatever a visitor's browser saved earlier.
    if (parsed.about) {
      merged.about.gallery = mergeEditableFieldsByKey(DEFAULT_CONFIG.about.gallery, parsed.about.gallery, 'src', ['caption']);
      merged.about.experience = mergeEditableFieldsByKey(DEFAULT_CONFIG.about.experience, parsed.about.experience, 'company', ['details']);
      merged.about.education = mergeEditableFieldsByKey(DEFAULT_CONFIG.about.education, parsed.about.education, 'company', ['details']);
    }
    if (parsed.playground) {
      merged.playground.rows = DEFAULT_CONFIG.playground.rows.map((defRow, r) => {
        const savedRow = parsed.playground.rows && parsed.playground.rows[r];
        return Object.assign({}, defRow, {
          items: mergeEditableFieldsByKey(defRow.items, savedRow && savedRow.items, 'src', ['caption']),
        });
      });
    }

    return merged;
  } catch (e) {
    return cloneConfig(DEFAULT_CONFIG);
  }
}

function saveConfig() {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(CONFIG));
}

function resetConfig() {
  const fresh = cloneConfig(DEFAULT_CONFIG);
  Object.keys(CONFIG).forEach((k) => delete CONFIG[k]);
  Object.assign(CONFIG, fresh);
  localStorage.removeItem(CONFIG_STORAGE_KEY);
  applyConfigToCSSVars();
}

const CONFIG = loadConfig();

// The debug panel's swatch picker for theme.color — hot pink first (the
// current default), then the three other colors asked for: a blue, an
// orange, and the lime green the code sketch's balls/sliders already use.
const THEME_SWATCHES = ['#ff2e8a', '#264AFF', '#F45E2D', '#82DC1E'];

function bez(arr) {
  return `cubic-bezier(${arr.join(', ')})`;
}

// Pushes the CSS-facing values onto :root custom properties. style.css
// reads these via var(...), so changing CONFIG updates real transitions
// immediately without touching the stylesheet text.
function applyConfigToCSSVars() {
  const root = document.documentElement.style;

  root.setProperty('--cfg-theme-color', CONFIG.theme.color);

  root.setProperty('--cfg-footer-photo-radius', `${CONFIG.footerSpring.photoRadius}px`);

  root.setProperty('--cfg-playground-item-gap', `${CONFIG.playground.itemGap}px`);
  root.setProperty('--cfg-playground-row-gap', `${CONFIG.playground.rowGap}px`);
  root.setProperty('--cfg-playground-caption-gap', `${CONFIG.playground.captionGap}px`);

  root.setProperty('--cfg-bracket-gap', `${CONFIG.bracket.gap}px`);
  root.setProperty('--cfg-resize-duration', `${CONFIG.bracket.resizeDuration}ms`);
  root.setProperty('--cfg-resize-easing', bez(CONFIG.bracket.resizeEasing));
  root.setProperty('--cfg-story-max-width', `${CONFIG.story.maxWidth}px`);
  root.setProperty('--cfg-fade-duration', `${CONFIG.bracket.fadeDuration}ms`);

  root.setProperty('--cfg-sig-size', `${CONFIG.signature.size}vh`);
  root.setProperty('--cfg-sig-letter-gap', `${CONFIG.signature.letterGap}px`);
  root.setProperty('--cfg-sig-collapse-duration', `${CONFIG.signature.collapseDuration}ms`);
  root.setProperty('--cfg-sig-collapse-easing', bez(CONFIG.signature.collapseEasing));
  root.setProperty('--cfg-sig-reveal-duration', `${CONFIG.signature.revealDuration}ms`);

  root.setProperty('--cfg-design-size', `${CONFIG.designFrame.size}vh`);
  root.setProperty('--cfg-design-gap', `${CONFIG.designFrame.gap}px`);
  root.setProperty('--cfg-design-float-amplitude', `${CONFIG.designFrame.floatAmplitude}px`);
  root.setProperty('--cfg-design-float-duration', `${CONFIG.designFrame.floatDuration}ms`);

  root.setProperty('--cfg-code-size', `${CONFIG.codeSingle.size}vh`);
  root.setProperty('--cfg-code-duration', `${CONFIG.codeSingle.fadeScaleDuration}ms`);
  root.setProperty('--cfg-code-start-scale', CONFIG.codeSingle.startScale);

  root.setProperty('--cfg-collage-bracket-gap', `${CONFIG.collage.bracketGap}px`);
  root.setProperty('--cfg-collage-grow-duration', `${CONFIG.collage.growDuration}ms`);
  root.setProperty('--cfg-collage-grow-easing', bez(CONFIG.collage.growEasing));
  root.setProperty('--cfg-collage-opacity-duration', `${CONFIG.collage.opacityDuration}ms`);
  root.setProperty('--cfg-collage-transform-duration', `${CONFIG.collage.transformDuration}ms`);

  root.setProperty('--cfg-work-meta-gap', `${CONFIG.workCard.metaGap}px`);
  root.setProperty('--cfg-work-desc-gap', `${CONFIG.workCard.descGap}px`);
  root.setProperty('--cfg-work-tags-gap', `${CONFIG.workCard.tagsGap}px`);

  const cs = CONFIG.caseStudy;
  root.setProperty('--cfg-case-hero-tagline-gap', `${cs.heroToTagline}px`);
  root.setProperty('--cfg-case-tagline-role-gap', `${cs.taglineToRole}px`);
  root.setProperty('--cfg-case-role-content-gap', `${cs.roleToContent}px`);
  root.setProperty('--cfg-case-section-gap', `${cs.sectionGap}px`);
  root.setProperty('--cfg-case-flow-gap', `${cs.flowGap}px`);
  root.setProperty('--cfg-case-insight-gap', `${cs.insightGap}px`);
  root.setProperty('--cfg-case-subtitle-size', `${cs.template.subtitleSize}px`);
  root.setProperty('--cfg-case-title-size', `${cs.template.titleSize}px`);
  root.setProperty('--cfg-case-description-size', `${cs.template.descriptionSize}px`);
  root.setProperty('--cfg-case-subtitle-title-gap', `${cs.template.subtitleToTitle}px`);
  root.setProperty('--cfg-case-title-description-gap', `${cs.template.titleToDescription}px`);

  const ba = cs.beforeAfter;
  root.setProperty('--cfg-ba-title-toggle-gap', `${ba.titleToToggle}px`);
  root.setProperty('--cfg-ba-toggle-video-gap', `${ba.toggleToVideo}px`);
  root.setProperty('--cfg-ba-video-sublabel-gap', `${ba.videoToSublabel}px`);
  root.setProperty('--cfg-ba-sublabel-caption-gap', `${ba.sublabelToCaption}px`);
  root.setProperty('--cfg-ba-video-caption-gap', `${ba.videoToCaption}px`);
  root.setProperty('--cfg-ba-caption-width', `${ba.captionWidth}px`);
  root.setProperty('--cfg-ba-caption-next-gap', `${ba.captionToNextWidget}px`);

  const sg = CONFIG.about.sectionGaps;
  root.setProperty('--cfg-about-gap-experience', `${sg.experience}px`);
  root.setProperty('--cfg-about-gap-education', `${sg.education}px`);
  root.setProperty('--cfg-about-gap-artists', `${sg.artists}px`);
  root.setProperty('--cfg-about-gap-outside', `${sg.outside}px`);

  const ig = CONFIG.about.introGaps;
  root.setProperty('--cfg-about-gap-top-heading', `${ig.topToHeading}px`);
  root.setProperty('--cfg-about-gap-heading-body', `${ig.headingToBody}px`);
  root.setProperty('--cfg-about-gap-body-photo', `${ig.bodyToPhoto}px`);
  root.setProperty('--cfg-about-photo-radius', `${CONFIG.about.photoRadius}px`);

  const agh = CONFIG.aboutGalleryHover;
  root.setProperty('--cfg-about-gallery-hover-lift-x', `${agh.liftX}px`);
  root.setProperty('--cfg-about-gallery-hover-lift-y', `${agh.liftY}px`);
  root.setProperty('--cfg-about-gallery-hover-scale', agh.scale);
  root.setProperty(
    '--cfg-about-gallery-hover-shadow',
    `${agh.shadowX}px ${agh.shadowY}px ${agh.shadowBlur}px rgba(0, 0, 0, ${agh.shadowOpacity})`
  );
  root.setProperty('--cfg-about-gallery-hover-duration', `${agh.duration}ms`);
  root.setProperty('--cfg-about-gallery-hover-delay', `${agh.delay}ms`);
  root.setProperty('--cfg-about-gallery-hover-easing', bez(agh.easing));

  const hdp = CONFIG.aboutHeadingDotPulse;
  root.setProperty('--cfg-heading-dot-pulse-min-scale', hdp.minScale);
  root.setProperty('--cfg-heading-dot-pulse-max-scale', hdp.maxScale);
  root.setProperty('--cfg-heading-dot-pulse-duration', `${hdp.duration}ms`);
  root.setProperty('--cfg-heading-dot-pulse-easing', bez(hdp.easing));
}

applyConfigToCSSVars();
