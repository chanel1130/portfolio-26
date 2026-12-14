// ============================================================================
// playground.html's gallery — rows of same-height video/image tiles, each
// with a caption underneath, built from CONFIG.playground (config.js) so
// the debug panel's "Playground gallery" section can edit captions (and
// the two gap sizes) live, same as renderWorkCards() does for the index
// page's Featured Work cards.
// ============================================================================
function renderPlaygroundGallery() {
  const gallery = document.getElementById('playgroundGallery');
  gallery.innerHTML = '';

  CONFIG.playground.rows.forEach((row) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'playground-row';
    rowEl.style.height = `${row.height}px`;

    row.items.forEach((item) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'playground-item';
      // Starting guess so the row doesn't jump once the real media loads —
      // replaced below with the media's OWN aspect ratio as soon as it's
      // known, so a wide (16:9) video always renders wider than a square
      // one at the same row height. Using item.weight (a hand-tuned number)
      // instead would go stale every time the video file itself changes,
      // which is exactly what happened here.
      itemEl.style.setProperty('--item-weight', item.weight);

      let media;
      if (item.type === 'video') {
        media = document.createElement('video');
        media.src = item.src;
        media.muted = true;
        media.loop = true;
        media.autoplay = true;
        media.playsInline = true;
        media.addEventListener('loadedmetadata', () => {
          itemEl.style.setProperty('--item-weight', media.videoWidth / media.videoHeight);
        });
      } else {
        media = document.createElement('img');
        media.src = item.src;
        media.alt = item.caption;
        media.addEventListener('load', () => {
          itemEl.style.setProperty('--item-weight', media.naturalWidth / media.naturalHeight);
        });
      }
      media.className = 'playground-item-media';

      const caption = document.createElement('p');
      caption.className = 'playground-item-caption';
      caption.textContent = item.caption;

      itemEl.append(media, caption);
      rowEl.appendChild(itemEl);
    });

    gallery.appendChild(rowEl);
  });
}

// Same reasoning as script.js's syncHeaderHeightVar (.site-header is
// position:fixed on every page, so .playground-gallery needs this same
// exact top offset to clear it) — duplicated here rather than shared,
// since it's only a few lines and pulling in all of script.js just for
// this would defeat the point of footer-skyhook.js's own split.
const siteHeaderEl = document.querySelector('.site-header');
function syncHeaderHeightVar() {
  const h = siteHeaderEl.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--header-height', `${h}px`);
}
syncHeaderHeightVar();
window.addEventListener('resize', syncHeaderHeightVar);

renderPlaygroundGallery();
// mountFooterSkyhook(); // hidden for now (see .footer-middle[hidden], index.html) — uncomment together with removing that attribute to bring it back
