// ============================================================================
// matchspace.html — the matchspace case study, built to strictly follow
// Figma's own "Outline 3" frame (node 1046:1559). Reflection isn't built
// yet, since that copy doesn't exist in Figma.
// ============================================================================

// Same reasoning as every other case-study page's own copy of this —
// .site-header is position:fixed, so .case-content needs this same exact
// top offset to clear it.
const siteHeaderEl = document.querySelector('.site-header');
function syncHeaderHeightVar() {
  const h = siteHeaderEl.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--header-height', `${h}px`);
}
syncHeaderHeightVar();
window.addEventListener('resize', syncHeaderHeightVar);

// mountFooterSkyhook(); // hidden for now (see .footer-middle[hidden], index.html) — uncomment together with removing that attribute to bring it back

// ---- Scroll-spy: highlights the nav link for whichever section you're
// currently reading — identical to every other case study's own copy. ----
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

// No Before/After toggle here — Outline 3 shows Key Decisions & Iterations
// as a static, always-visible side-by-side comparison (.case-compare,
// style.css), not an interactive pill-switcher like bline/nyugo's own
// .case-before-after. There's nothing left to wire up.
