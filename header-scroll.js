// ============================================================================
// Hides the fixed header when scrolling DOWN, slides it back in when
// scrolling UP — regardless of scroll position (not just "past the hero"),
// so it's out of the way while reading but always one scroll-up away.
// Shared by index.html/playground.html/about.html (one <script> tag each),
// same pattern as footer-skyhook.js.
// ============================================================================

function mountHeaderScroll() {
  const header = document.querySelector('.site-header');
  let lastScrollY = window.scrollY;

  window.addEventListener(
    'scroll',
    () => {
      const scrollY = window.scrollY;
      const scrolledDown = scrollY > lastScrollY;

      // Right at the top, always show it — nothing to hide from yet, and
      // this avoids it being hidden from a tiny scroll-down right as the
      // page loads near scrollY 0.
      if (scrollY <= 0) {
        header.classList.remove('is-header-hidden');
      } else {
        header.classList.toggle('is-header-hidden', scrolledDown);
      }

      lastScrollY = scrollY;
    },
    { passive: true }
  );
}

mountHeaderScroll();
