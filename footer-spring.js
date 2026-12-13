// ============================================================================
// Shared by index.html AND playground.html (both have the same footer, with
// this same photo-on-a-spring) — pulled out of script.js into its own file
// so playground.html doesn't have to load the whole hero/bracket-sequence
// bundle just to get this one, independent, footer piece.
//
// The footer's "photo on a spring" — per Figma (footer-1/2/3): a photo held
// up by two FIXED anchor dots via curvy strings running to its own top
// corners. Drag the photo and the strings stretch to follow; let go and
// two little spring simulations (one for position, one for rotation) pull
// it back to rest, overshooting a touch on the way — the "bounce".
//
// Plain DOM + SVG, not p5 — unlike the hero's sketch (a whole physics
// system of balls/springs), this is just ONE moving point (the photo's
// center) and two fixed ones, so a <canvas> would be overkill. The photo
// is a real <img> (so it can use ordinary CSS: border-radius, box-shadow),
// moved every frame via its own `transform`; the two strings are redrawn
// into the sibling <svg> every frame as plain quadratic curves, same sag-
// based look as BallSpring.display() (code-sketch.js) uses for the hero's
// ball-to-ball lines.
// ============================================================================
function mountFooterSpring() {
  const container = document.getElementById('footerSpring');
  const svg = document.getElementById('footerSpringLines');
  const photo = document.getElementById('footerSpringPhoto');

  const W = 560; // must match .footer-spring's own width/height (style.css) —
  const H = 420; // read here as plain numbers since the physics below is all math, not CSS.
  const BASE_ROTATION = -4; // degrees, at rest — matches the Figma reference

  // Everything below that's tunable from the debug panel (CONFIG.footerSpring,
  // config.js — "Footer spring" section, debug-panel.js) is read FRESH every
  // single frame in tick(), not captured once here — so dragging a slider
  // moves/resizes things live, with nothing to re-mount. REST in particular
  // is recomputed from CONFIG every frame too, and since pos is always
  // spring-pulled toward REST (see tick()), moving the "image location"
  // slider doesn't just teleport the photo — it springs smoothly to the
  // new spot, same as letting go of a drag.
  function currentGeometry() {
    const cfg = CONFIG.footerSpring;
    const rest = { x: W / 2 + cfg.photoX, y: H / 2 + cfg.photoY };
    // Both anchors sit at the SAME height (raised above the photo's resting
    // center — see ballOffsetY's default, config.js) rather than one above
    // the other: with the deeper, dot-side-heavy sag (sagControl below), a
    // dot level with the attach point made the string visibly dip BELOW the
    // photo's midpoint before climbing back up into it. Raising it means
    // that same dip settles back to exactly the midpoint by the time it
    // reaches the photo, instead of overshooting past it.
    // ballGap pushes each dot further out (or, negative, pulls it back in)
    // along the SAME line from the photo's resting center to the dot —
    // not a third independent axis, just a "how far out" dial on top of
    // where ballOffsetX/Y already put it, so the two sliders don't fight.
    const pushOut = (dx, dy) => {
      const len = Math.hypot(dx, dy) || 1;
      return { x: rest.x + dx + (dx / len) * cfg.ballGap, y: rest.y + dy + (dy / len) * cfg.ballGap };
    };
    const leftAnchor = pushOut(-cfg.ballOffsetX, cfg.ballOffsetY);
    const rightAnchor = pushOut(cfg.ballOffsetX, cfg.ballOffsetY);
    const photoW = cfg.photoWidth;
    const photoH = (photoW * 4) / 3; // matches .footer-spring-photo's 3:4 aspect-ratio
    // Where each string actually attaches, in the photo's OWN unrotated
    // local space (relative to its center) — the midpoint of its left/right
    // edge, not the corner. Pulled IN from the true edge (±photoW/2) by
    // attachInset so the string's endpoint sits a little ways UNDER the
    // photo rather than stopping exactly at its border — since the photo
    // (an <img>, drawn after the <svg> in the DOM — see index.html) is what
    // covers that inset stretch, the string just disappears behind it with
    // no sliver of a gap, even if a frame's rotation/position rounds
    // slightly differently between the two.
    const attachLeft = { x: -photoW / 2 + cfg.attachInset, y: 0 };
    const attachRight = { x: photoW / 2 - cfg.attachInset, y: 0 };
    return { rest, leftAnchor, rightAnchor, photoW, photoH, attachLeft, attachRight };
  }

  function rotatePoint(p, deg) {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
  }

  function attachWorldPos(attach, pos, rotation) {
    const rotated = rotatePoint(attach, rotation);
    return { x: pos.x + rotated.x, y: pos.y + rotated.y };
  }

  // Live state — pos/vel drive the photo's position the same way a code-
  // sketch Ball does (applyForce/update); rot/rotVel is a second, totally
  // separate spring doing the exact same kind of thing for the tilt, so
  // the rotation also eases and overshoots instead of snapping.
  const initialRest = currentGeometry().rest;
  const pos = { x: initialRest.x, y: initialRest.y };
  const vel = { x: 0, y: 0 };
  let rot = BASE_ROTATION;
  let rotVel = 0;

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // pos itself is pulled by a single, plain spring straight back to REST
  // — not by two separate strings pulling on it (an earlier version tried
  // that, closer to "real" physics, but two fixed-length strings to two
  // fixed points pin a point to exactly two possible spots, the same way
  // a compass-and-straightedge construction would: REST was only ONE of
  // those two crossings, and a big enough drag could swing the photo past
  // the anchors into the OTHER one, which is an equally valid resting spot
  // for both strings — so it'd bounce there instead of home. A single
  // spring straight to REST has only one resting spot, period, so that
  // can't happen; the two strings below are still fully real as DRAWING —
  // they stretch and angle to wherever the photo's corners actually are
  // every frame — they just aren't what's pulling it back anymore.
  // (CONFIG.footerSpring.springK — read live in tick() — is the actual
  // strength used; DAMPING stays fixed, not exposed in the panel.)
  const DAMPING = 0.82;
  const ROT_PER_PX = 0.12; // how much sideways drag tilts the photo, degrees per px
  const ROT_SPRING_K = 0.12;
  const ROT_DAMPING = 0.8;

  let dragging = false;
  const dragOffset = { x: 0, y: 0 }; // mouse -> photo-center offset at grab time, so it doesn't snap under the cursor

  function localMouse(clientX, clientY) {
    const rect = container.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function onMouseDown(e) {
    if (e.target !== photo) return;
    const mouse = localMouse(e.clientX, e.clientY);
    dragOffset.x = mouse.x - pos.x;
    dragOffset.y = mouse.y - pos.y;
    dragging = true;
    photo.classList.add('is-dragging');
    e.preventDefault(); // no browser text/image-drag while actually dragging the photo
  }
  function onMouseMove(e) {
    if (!dragging) return;
    const mouse = localMouse(e.clientX, e.clientY);
    pos.x = mouse.x - dragOffset.x;
    pos.y = mouse.y - dragOffset.y;
    vel.x = 0;
    vel.y = 0;
  }
  function onMouseUp() {
    dragging = false;
    photo.classList.remove('is-dragging');
  }
  photo.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  // The control point for one string's sagging quadratic bow — closer to
  // the DOT end (t=0.35, not the midpoint) and well below the straight
  // line between the two, so the string droops fast right after leaving
  // the dot, then eases up more gently into the photo — closer to how a
  // loosely-hung string actually hangs than a shallow, centered arc (the
  // shape BallSpring.display(), code-sketch.js, uses for the hero's
  // ball-to-ball lines). Always takes the dot FIRST, photo point second,
  // regardless of which way the path itself ends up drawing between them
  // — a single Q control point bows the curve the same way no matter
  // which of its two ends the path happens to be drawn from.
  function sagControl(dot, photoPoint) {
    const t = 0.35;
    return {
      x: dot.x + (photoPoint.x - dot.x) * t,
      y: dot.y + (photoPoint.y - dot.y) * t + dist(dot, photoPoint) * 0.34,
    };
  }

  // Both strings are really still two separate quadratic curves — left
  // anchor to its attach point, right anchor to its — physics-wise nothing
  // changed there. But drawn as two separate <path> elements, the stretch
  // of "two strings" was plainly visible as two distinct little arcs
  // meeting at two different spots under the photo, instead of reading as
  // one line that just happens to disappear behind it. Drawing them as ONE
  // path (left anchor → left attach → straight across → right attach →
  // right anchor) fixes that: the straight middle leg is exactly as hidden
  // under the photo as the two curved legs' own insets already were (see
  // ATTACH_INSET above), so nothing new shows — but now it's a single
  // continuous stroke, so it reads as one line passing behind the photo,
  // not two separate ones stopping at it.
  function combinedStringPath(leftAnchor, leftAttach, rightAttach, rightAnchor) {
    const leftCtrl = sagControl(leftAnchor, leftAttach);
    const rightCtrl = sagControl(rightAnchor, rightAttach);
    return `M ${leftAnchor.x} ${leftAnchor.y} Q ${leftCtrl.x} ${leftCtrl.y} ${leftAttach.x} ${leftAttach.y} L ${rightAttach.x} ${rightAttach.y} Q ${rightCtrl.x} ${rightCtrl.y} ${rightAnchor.x} ${rightAnchor.y}`;
  }

  const stringsPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const leftDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const rightDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.append(stringsPath, leftDot, rightDot);

  function tick() {
    const geo = currentGeometry(); // re-reads CONFIG.footerSpring fresh every frame — see currentGeometry() above
    const springK = CONFIG.footerSpring.springK;

    if (!dragging) {
      const fx = (geo.rest.x - pos.x) * springK;
      const fy = (geo.rest.y - pos.y) * springK;
      vel.x = (vel.x + fx) * DAMPING;
      vel.y = (vel.y + fy) * DAMPING;
      pos.x += vel.x;
      pos.y += vel.y;
    }

    // The tilt's own tiny spring — targets more lean the further sideways
    // the photo currently is from its resting spot, whether that's from a
    // live drag or still rebounding from one; the spring below is what
    // makes getting there (and settling back to BASE_ROTATION once pos
    // returns to REST) overshoot a little instead of just tracking flatly.
    const targetRot = BASE_ROTATION + (pos.x - geo.rest.x) * ROT_PER_PX;
    rotVel = (rotVel + (targetRot - rot) * ROT_SPRING_K) * ROT_DAMPING;
    rot += rotVel;

    photo.style.width = `${geo.photoW}px`;
    photo.style.transform = `translate(${pos.x - geo.photoW / 2}px, ${pos.y - geo.photoH / 2}px) rotate(${rot}deg)`;

    leftDot.setAttribute('r', CONFIG.footerSpring.ballRadius);
    rightDot.setAttribute('r', CONFIG.footerSpring.ballRadius);
    leftDot.setAttribute('cx', geo.leftAnchor.x);
    leftDot.setAttribute('cy', geo.leftAnchor.y);
    rightDot.setAttribute('cx', geo.rightAnchor.x);
    rightDot.setAttribute('cy', geo.rightAnchor.y);
    stringsPath.setAttribute(
      'd',
      combinedStringPath(
        geo.leftAnchor,
        attachWorldPos(geo.attachLeft, pos, rot),
        attachWorldPos(geo.attachRight, pos, rot),
        geo.rightAnchor
      )
    );

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
