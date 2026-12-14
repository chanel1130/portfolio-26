// ============================================================================
// nyugo.html — the NYU GO case study. Only the hero/role/nav shell and one
// content section (Impact) are built so far (see CLAUDE.md's build plan);
// the rest of the sections come later as their own case-study pages reuse
// the same .case-subtitle/.case-title/.case-description template.
// ============================================================================

// Same reasoning as playground.js's own copy of this — .site-header is
// position:fixed on every page, so .case-content needs this same exact top
// offset to clear it.
const siteHeaderEl = document.querySelector('.site-header');
function syncHeaderHeightVar() {
  const h = siteHeaderEl.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--header-height', `${h}px`);
}
syncHeaderHeightVar();
window.addEventListener('resize', syncHeaderHeightVar);

// mountFooterSkyhook(); // hidden for now (see .footer-middle[hidden], index.html) — uncomment together with removing that attribute to bring it back

// ---- Scroll-spy: highlights the nav link for whichever section you're
// currently reading, same idea as header-scroll.js's own scroll listener. ----
const caseSections = document.querySelectorAll('.case-section[id]');
const caseNavLinks = document.querySelectorAll('.case-nav a');

function updateActiveNavLink() {
  const headerH = siteHeaderEl.getBoundingClientRect().height;
  const probeY = headerH + 40; // a section "counts" as current once it's scrolled to just below the header
  let currentId = caseSections[0] && caseSections[0].id;
  caseSections.forEach((section) => {
    if (section.getBoundingClientRect().top <= probeY) {
      currentId = section.id;
    }
  });
  caseNavLinks.forEach((link) => {
    link.classList.toggle('active', link.getAttribute('href') === `#${currentId}`);
  });
}

if (caseSections.length) {
  updateActiveNavLink();
  window.addEventListener('scroll', updateActiveNavLink, { passive: true });
}

// ---- Before/After toggles (Engineering & Iterations) ----
// Each .case-before-after holds a sliding pill behind 2 buttons, and 2
// images — clicking a button shows the matching image (with a quick
// elastic pop, see .case-before-after-image.active, style.css) and glides
// the pill over to that button, rather than stacking both images top to
// bottom or just snapping the highlight across.
document.querySelectorAll('.case-before-after').forEach((widget) => {
  const slider = widget.querySelector('.case-before-after-slider');
  const buttons = widget.querySelectorAll('.case-before-after-btn');
  const images = widget.querySelectorAll('.case-before-after-image');

  function moveSliderTo(button) {
    slider.style.width = `${button.offsetWidth}px`;
    slider.style.transform = `translateX(${button.offsetLeft}px)`;
  }

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const state = button.dataset.state;
      buttons.forEach((b) => b.classList.toggle('active', b === button));
      images.forEach((img) => img.classList.toggle('active', img.dataset.state === state));
      moveSliderTo(button);
    });
  });

  const initialActive = widget.querySelector('.case-before-after-btn.active');
  if (initialActive) moveSliderTo(initialActive);
});

// ---- Impact metrics: count up from 0 the first time they scroll into view ----
// Each number only ever plays once — scrolling away and back doesn't
// restart it — same one-shot reasoning as the Featured Work typewriter on
// the landing page (script.js).
function initImpactMetricCountUp() {
  const numbers = document.querySelectorAll('.case-impact-metric-number');
  if (!numbers.length) return;

  function setFinal(el) {
    el.textContent = el.dataset.countTarget.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + el.dataset.countSuffix;
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    numbers.forEach(setFinal);
    return;
  }

  function animate(el) {
    const target = parseInt(el.dataset.countTarget, 10);
    const suffix = el.dataset.countSuffix;
    const duration = 900;
    const start = performance.now();

    (function step(now) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out — fast start, settles in gently
      const value = Math.round(target * eased);
      el.textContent = value.toLocaleString('en-US') + suffix;
      if (t < 1) requestAnimationFrame(step);
      else setFinal(el); // lands on the exact target text, not a possibly-rounded stand-in
    })(start);
  }

  // An IntersectionObserver always fires once immediately with whatever
  // state the element is ALREADY in the moment it's observed. Landing at
  // the very top of the page (a fresh nav, scrollY 0) is the ordinary way
  // every visit starts — and Impact sits right at the top, so treating
  // that first callback as a "play" would fire the count-up on literally
  // every load, never actually reacting to a scroll. But reloading WHILE
  // already scrolled down to Impact (scrollY > 0 at load — most browsers
  // restore scroll position on refresh) means you're genuinely looking at
  // it already, same as having just scrolled there, so that case should
  // still play immediately. Only a load starting at the very top
  // suppresses that first callback and waits for a real scroll.
  const landedAlreadyScrolled = window.scrollY > 10;

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.target._impactCountSeenInitialState) {
          entry.target._impactCountSeenInitialState = true;
          if (!landedAlreadyScrolled) return; // wait for a real scroll instead
        }
        if (entry.isIntersecting) {
          animate(entry.target);
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 }
  );
  numbers.forEach((el) => observer.observe(el));
}

initImpactMetricCountUp();
