// ============================================================================
// bline.html — the B-Line Urban Delivery case study. Only the sections above
// "Deliverables" are built so far (Hero, Overview, Design Goal, Research
// Process) — Deliverables, Outcome and Reflection come later, the same way
// nyugo.html's sections were added one at a time.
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
// currently reading — identical to nyugo.js's own copy of this. ----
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

// ---- "What we found" accordion: one finding open at a time. Each item's
// body starts at max-height: 0 (style.css) and gets an explicit max-height
// set from its own scrollHeight so the CSS transition has something to
// animate towards — a plain "block" toggle can't transition at all, and a
// target of e.g. 9999px would make the easing look instant. ----
function mountFindingsAccordion() {
  const items = document.querySelectorAll('.case-accordion-item');
  if (!items.length) return;

  function setOpen(item, isOpen) {
    const body = item.querySelector('.case-accordion-body');
    item.classList.toggle('open', isOpen);
    body.style.maxHeight = isOpen ? `${body.scrollHeight}px` : '0px';
  }

  items.forEach((item) => {
    const header = item.querySelector('.case-accordion-header');
    header.addEventListener('click', () => {
      const alreadyOpen = item.classList.contains('open');
      items.forEach((other) => setOpen(other, false));
      if (!alreadyOpen) setOpen(item, true);
    });
  });

  // First finding starts open, matching Figma's own default state.
  setOpen(items[0], true);
}

mountFindingsAccordion();

// ---- Tasks row's connecting line: the 4 columns aren't equal width
// (title lengths vary, so flex distributes extra space unevenly), so the
// line's left/width can't be a fixed CSS percentage — it has to match
// wherever the first and last dots actually land. ----
function positionTasksLine() {
  const tasksEl = document.querySelector('.case-tasks');
  const line = document.querySelector('.case-tasks-line');
  const dots = document.querySelectorAll('.case-task-dot');
  if (!tasksEl || !line || dots.length < 2) return;

  const containerRect = tasksEl.getBoundingClientRect();
  const firstDot = dots[0].getBoundingClientRect();
  const lastDot = dots[dots.length - 1].getBoundingClientRect();
  const firstCenterX = firstDot.left + firstDot.width / 2 - containerRect.left;
  const lastCenterX = lastDot.left + lastDot.width / 2 - containerRect.left;
  const centerY = firstDot.top + firstDot.height / 2 - containerRect.top;

  line.style.left = `${firstCenterX}px`;
  line.style.width = `${lastCenterX - firstCenterX}px`;
  line.style.top = `${centerY}px`;
}

if (document.querySelector('.case-tasks-line')) {
  positionTasksLine();
  // The hero photo loading in above pushes this section down after the
  // first layout pass — re-measure once everything (including images)
  // has actually finished loading.
  window.addEventListener('load', positionTasksLine);
  window.addEventListener('resize', positionTasksLine);
}

// ---- Before/After toggle (Deliverables) — same sliding-pill pattern as
// NYU GO's (see nyugo.js), but widened to also toggle a caption paragraph
// alongside each video, and to actually play/pause the videos (an
// autoplaying <video> left "display: none" still plays in the
// background, unlike a hidden <img>, so that'd waste CPU on a clip
// nobody can see). ----
document.querySelectorAll('.case-before-after').forEach((widget) => {
  const slider = widget.querySelector('.case-before-after-slider');
  const buttons = widget.querySelectorAll('.case-before-after-btn');
  const panels = widget.querySelectorAll('.case-before-after-image, .case-before-after-caption');

  function moveSliderTo(button) {
    slider.style.width = `${button.offsetWidth}px`;
    slider.style.transform = `translateX(${button.offsetLeft}px)`;
  }

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const state = button.dataset.state;
      buttons.forEach((b) => b.classList.toggle('active', b === button));
      panels.forEach((panel) => {
        const isActive = panel.dataset.state === state;
        panel.classList.toggle('active', isActive);
        if (panel.tagName === 'VIDEO') {
          if (isActive) {
            panel.currentTime = 0;
            panel.play();
          } else {
            panel.pause();
          }
        }
      });
      moveSliderTo(button);
    });
  });

  const initialActive = widget.querySelector('.case-before-after-btn.active');
  if (initialActive) moveSliderTo(initialActive);
});
