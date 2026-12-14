// ============================================================================
// The footer's "skyhook" balance toy — a thin wire arc with a pink ball at
// each end, balanced on the tip of a pin. Shared by every page (same footer
// everywhere), so this file is plain DOM + SVG, like footer-spring.js used
// to be — no p5 dependency, since not every page loads p5.js.
//
// WHY IT BALANCES: the two balls hang below the pivot (the pin's tip), so
// the whole thing's center of mass sits under the point it's resting on.
// That's a textbook stable pendulum — gravity always pulls it back toward
// "hanging straight down" (what we call theta = 0 below), the same way a
// tipped-over toy rights itself.
//
// HOW IT MOVES: the arc+balls are ONE rigid piece, pivoting on a single
// fixed point (the pin tip never moves). It has two independent rotations:
//   - theta ("tilt"/rocking): swinging side to side around the pivot, like
//     a pendulum. This is what gravity actually acts on.
//   - phi ("yaw"/spin): spinning around the pin's own vertical axis. Gravity
//     has no opinion about this one (spinning in place doesn't raise or
//     lower anything), so nothing pulls it back to a "home" angle — only
//     friction (damping) slows it down.
// Both are real angles driven by real angular accelerations each frame
// (see tick(), below) — nothing here is a canned CSS animation.
// ============================================================================

// ---- geometry (all in local, unrotated space, with the pivot at (0,0)) ----
const SKYHOOK_WIDTH = 220; // must match .footer-skyhook's CSS width (style.css)
const SKYHOOK_HEIGHT = 170; // ...and height
const SKYHOOK_PIVOT = { x: 110, y: 58 }; // where the pin's tip sits, in the box above
const SKYHOOK_ARC_RADIUS = 60; // the wire's own curve radius
const SKYHOOK_ARC_HALF_SPAN = (50 * Math.PI) / 180; // how far the wire reaches out from the pivot on each side
const SKYHOOK_BALL_RADIUS = 7; // base ball size in px, before the near/far depth scale below
const SKYHOOK_NEAR_SCALE = 1.3; // how much BIGGER a ball looks when it's swung toward the viewer
const SKYHOOK_FAR_SCALE = 0.7; // how much smaller it looks swung away
const SKYHOOK_DEPTH_Y_SKEW = 0.2; // a point further from the viewer also sits a touch higher on screen — same trick code-sketch.js uses for the hero's spinning anchors
const SKYHOOK_PIN_LENGTH = 78; // the static stand: how far the pin runs from the pivot down to the base
const SKYHOOK_BASE_RX = 42; // the base ellipse's half-width
const SKYHOOK_BASE_RY = 9; // ...and half-height — flattened, since we're looking slightly from above

// ---- physics tuning ----
const SKYHOOK_GRAVITY_K = 0.012; // how hard gravity pulls the tilt back toward level — bigger = snappier pendulum
const SKYHOOK_THETA_DAMPING = 0.985; // fraction of tilt SPEED kept each frame (friction at the pivot)
const SKYHOOK_PHI_DAMPING = 0.985; // same, for the spin
const SKYHOOK_SPIN_COUPLING = 0.3; // a sideways flick also twists it a little — a real pin-tip pivot is never perfectly frictionless on just one axis, so rocking and spinning bleed into each other a bit
const SKYHOOK_BREATH_AMPLITUDE = 0.00035; // a tiny constant "breeze" torque, always present, so it's never perfectly still
const SKYHOOK_BREATH_FREQ = 0.012; // how fast that breeze oscillates back and forth
const SKYHOOK_SWING_ENERGY_THRESHOLD = 0.12; // radians — a tilt has to swing at least this far from level, to one side, before crossing back counts as a real visitor-caused swing rather than just the idle breathing sway

function skyhookPlaceholderIncrementSwings() {
  // Placeholder — swap this body for a call to a shared backend (e.g. a
  // Cloudflare Worker + KV) later. Everything else in this file only ever
  // calls incrementSwings(), never localStorage directly, so that swap is
  // a one-function change.
  const key = 'footerSkyhookSwings';
  const current = parseInt(localStorage.getItem(key) || '0', 10);
  const next = current + 1;
  localStorage.setItem(key, String(next));
  return next;
}
const incrementSwings = skyhookPlaceholderIncrementSwings;

function mountFooterSkyhook() {
  const container = document.getElementById('footerSkyhook');
  const svg = document.getElementById('footerSkyhookSvg');
  const countEl = document.getElementById('footerSkyhookCount');
  if (!container || !svg) return;

  const skyhookReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  svg.setAttribute('viewBox', `0 0 ${SKYHOOK_WIDTH} ${SKYHOOK_HEIGHT}`);

  const NS = 'http://www.w3.org/2000/svg';
  const baseEl = document.createElementNS(NS, 'ellipse');
  const pinEl = document.createElementNS(NS, 'line');
  const arcEl = document.createElementNS(NS, 'path');
  const ballEls = [document.createElementNS(NS, 'circle'), document.createElementNS(NS, 'circle')];

  // The stand (base + pin) never moves — only the arc+balls rotate around
  // the pivot — so these are drawn once, up front, not touched again.
  baseEl.setAttribute('cx', SKYHOOK_PIVOT.x);
  baseEl.setAttribute('cy', SKYHOOK_PIVOT.y + SKYHOOK_PIN_LENGTH);
  baseEl.setAttribute('rx', SKYHOOK_BASE_RX);
  baseEl.setAttribute('ry', SKYHOOK_BASE_RY);
  baseEl.setAttribute('class', 'footer-skyhook-stand');
  pinEl.setAttribute('x1', SKYHOOK_PIVOT.x);
  pinEl.setAttribute('y1', SKYHOOK_PIVOT.y);
  pinEl.setAttribute('x2', SKYHOOK_PIVOT.x);
  pinEl.setAttribute('y2', SKYHOOK_PIVOT.y + SKYHOOK_PIN_LENGTH);
  pinEl.setAttribute('class', 'footer-skyhook-stand');
  arcEl.setAttribute('class', 'footer-skyhook-wire');
  ballEls.forEach((el) => el.setAttribute('class', 'footer-skyhook-ball'));
  svg.append(baseEl, pinEl, arcEl, ballEls[0], ballEls[1]);

  // ---- live state ----
  let theta = 0; // tilt (rocking) angle, radians — 0 = hanging straight down
  let omega = 0; // theta's angular velocity
  let phi = 0.4; // yaw (spin) angle, radians — starts slightly off zero purely so the
  let omegaPhi = 0.01; // ...first few frames visibly settle into life instead of sitting dead still
  let breathTime = 0;
  let lastSign = 0; // which side of level theta was on, last frame — for swing counting
  let peakThetaSinceCrossing = 0; // how far theta got from level since the last crossing — the "was this a real swing" gate

  // A rigid point in the body's own local space, at arc-angle t (t=0 is the
  // pivot itself, ±ARC_HALF_SPAN are the two ball ends) — this is just
  // "a point on a circle of radius ARC_RADIUS whose own top touches the
  // pivot", which is what makes the wire bow down and out from the pin tip.
  function localArcPoint(t) {
    return {
      x: SKYHOOK_ARC_RADIUS * Math.sin(t),
      y: SKYHOOK_ARC_RADIUS * (1 - Math.cos(t)),
    };
  }

  // Turns a local point into a screen position + a depth scale, given the
  // CURRENT theta/phi. Two rotations, applied in order:
  //   1. yaw (phi) — spinning around the pin's own vertical axis. This is a
  //      rotation in the horizontal plane: it trades X for Z (how far
  //      toward/away from the viewer the point is) and leaves Y (how far
  //      below the pivot it hangs) completely alone.
  //   2. tilt (theta) — the pendulum's rocking swing. Once the shape has
  //      already been spun by yaw, this just rotates the whole (now
  //      foreshortened) result around the pivot in the screen's own plane
  //      — exactly like a clock hand swinging — which is what makes the
  //      already-spun arc visibly rock back and forth.
  function project(local) {
    const x1 = local.x * Math.cos(phi);
    const z1 = local.x * Math.sin(phi);
    const y1 = local.y;

    const x2 = x1 * Math.cos(theta) - y1 * Math.sin(theta);
    const y2 = x1 * Math.sin(theta) + y1 * Math.cos(theta);

    const scale = mapRange(z1, -SKYHOOK_ARC_RADIUS, SKYHOOK_ARC_RADIUS, SKYHOOK_FAR_SCALE, SKYHOOK_NEAR_SCALE);
    return {
      x: SKYHOOK_PIVOT.x + x2,
      y: SKYHOOK_PIVOT.y + y2 + z1 * SKYHOOK_DEPTH_Y_SKEW,
      z: z1,
      scale,
    };
  }

  function mapRange(value, inMin, inMax, outMin, outMax) {
    const t = Math.min(1, Math.max(0, (value - inMin) / (inMax - inMin)));
    return outMin + (outMax - outMin) * t;
  }

  // ---- drag / flick interaction ----
  // Which ball (0 = "left" at rest, 1 = "right") is currently grabbed, or
  // null. While a ball is held, theta is driven directly from the mouse
  // instead of by physics — see onPointerMove.
  let draggingBall = null;
  let dragPhiFrozen = 0; // phi held fixed for the duration of a drag (see onPointerMove's comment)
  let prevThetaForVelocity = 0;

  function localPointerPos(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * SKYHOOK_WIDTH,
      y: ((clientY - rect.top) / rect.height) * SKYHOOK_HEIGHT,
    };
  }

  function ballLocalRestPoint(ballIndex) {
    const t = ballIndex === 0 ? -SKYHOOK_ARC_HALF_SPAN : SKYHOOK_ARC_HALF_SPAN;
    return localArcPoint(t);
  }

  function onPointerDown(e) {
    const mouse = localPointerPos(e.clientX, e.clientY);
    for (let i = 0; i < 2; i++) {
      const screenPos = currentBallScreenPos(i);
      const d = Math.hypot(mouse.x - screenPos.x, mouse.y - screenPos.y);
      if (d < SKYHOOK_BALL_RADIUS * SKYHOOK_NEAR_SCALE + 10) {
        draggingBall = i;
        dragPhiFrozen = phi;
        omega = 0;
        omegaPhi *= 0.3; // a grab mostly (not entirely) stops any ongoing spin too
        container.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
    }
  }

  function currentBallScreenPos(ballIndex) {
    return project(ballLocalRestPoint(ballIndex));
  }

  function onPointerMove(e) {
    if (draggingBall === null) return;
    const mouse = localPointerPos(e.clientX, e.clientY);
    const dx = mouse.x - SKYHOOK_PIVOT.x;
    const dy = mouse.y - SKYHOOK_PIVOT.y;
    const mouseAngle = Math.atan2(dx, dy); // 0 = straight down, +ve = toward the right

    // Where this ball WOULD sit, at theta = 0, with phi frozen at its
    // value from the moment of the grab — i.e. the angle theta has to make
    // up on its own to swing the ball the rest of the way to the mouse.
    // (Approximation: a real inverse solve would let phi move too, but
    // locking it for the ball you're actually holding keeps the two
    // rotations from fighting each other mid-drag, and the other ball
    // still visibly follows along since both ends share the same rigid
    // body — see render(), below.)
    const local = ballLocalRestPoint(draggingBall);
    const x1 = local.x * Math.cos(dragPhiFrozen);
    const restAngle = Math.atan2(x1, local.y);

    prevThetaForVelocity = theta;
    theta = mouseAngle - restAngle;
    phi = dragPhiFrozen;
  }

  function onPointerUp() {
    if (draggingBall === null) return;
    // Momentum on release: a plain finite-difference velocity (how far
    // theta moved in the last single frame) — the same idea as computing
    // speed from "distance over time" when time is one frame.
    omega = theta - prevThetaForVelocity;
    omegaPhi += omega * SKYHOOK_SPIN_COUPLING;
    draggingBall = null;
  }

  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  // ---- the swing counter ----
  let skyhookHalfSwingsPending = 0; // 2 half-swings (one each direction) = 1 full swing
  function updateSwingCount(theta_) {
    if (skyhookReducedMotion) return; // reduced motion skips autoplay-style idling, but a real drag still works — this just stops the breathing sway from ever being (mis)counted
    peakThetaSinceCrossing = Math.max(peakThetaSinceCrossing, Math.abs(theta_));
    const sign = Math.sign(theta_);
    if (sign !== 0 && sign !== lastSign) {
      if (lastSign !== 0 && peakThetaSinceCrossing > SKYHOOK_SWING_ENERGY_THRESHOLD) {
        skyhookHalfSwingsPending += 1;
        if (skyhookHalfSwingsPending >= 2) {
          skyhookHalfSwingsPending = 0;
          const total = incrementSwings();
          if (countEl) countEl.textContent = `${total} swings`;
        }
      }
      lastSign = sign;
      peakThetaSinceCrossing = 0;
    }
  }

  if (countEl) {
    const startCount = parseInt(localStorage.getItem('footerSkyhookSwings') || '0', 10);
    countEl.textContent = `${startCount} swings`;
  }

  // ---- physics step + render, one rAF tick ----
  function tick() {
    if (draggingBall === null) {
      // Pendulum restoring torque: angular acceleration = -(g/L) * sin(theta)
      // — gravity's pull, translated into a twist around the pivot. It's
      // zero hanging straight down (already balanced) and strongest the
      // further theta has swung to one side, which is exactly what pulls
      // it back. The tiny sine term after it is a constant, slow "breeze"
      // torque — present whether or not anyone's touched it — so the toy
      // never looks perfectly, lifelessly still.
      const restoring = -SKYHOOK_GRAVITY_K * Math.sin(theta);
      const breath = SKYHOOK_BREATH_AMPLITUDE * Math.sin(breathTime);
      omega = (omega + restoring + breath) * SKYHOOK_THETA_DAMPING;
      theta += omega;

      // No restoring term for phi — spinning around the pin's own vertical
      // axis doesn't raise or lower anything, so gravity has no opinion on
      // it. Only damping (friction at the pivot) slows it down.
      omegaPhi *= SKYHOOK_PHI_DAMPING;
      phi += omegaPhi;
    }
    breathTime += SKYHOOK_BREATH_FREQ;
    updateSwingCount(theta);
    render();
    requestAnimationFrame(tick);
  }

  function render() {
    // Sample the wire as a sequence of straight segments through the same
    // 3D pipeline as the balls — cheap, and a circle sampled finely enough
    // always reads as smooth once projected.
    const SEGMENTS = 24;
    let d = '';
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = -SKYHOOK_ARC_HALF_SPAN + (SKYHOOK_ARC_HALF_SPAN * 2 * i) / SEGMENTS;
      const p = project(localArcPoint(t));
      d += `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y} `;
    }
    arcEl.setAttribute('d', d);

    const projected = [0, 1].map((i) => project(ballLocalRestPoint(i)));
    // Draw order: the ball further from the viewer (smaller z) first, so
    // the nearer one visually sits in front if the two ever cross paths.
    const order = projected[0].z <= projected[1].z ? [0, 1] : [1, 0];
    order.forEach((ballIndex) => {
      const p = projected[ballIndex];
      const el = ballEls[ballIndex];
      el.setAttribute('cx', p.x);
      el.setAttribute('cy', p.y);
      el.setAttribute('r', SKYHOOK_BALL_RADIUS * p.scale);
      // Keep the SVG's own paint order (later = on top) matching who's
      // actually in front this frame.
      svg.appendChild(el);
    });
  }

  if (skyhookReducedMotion) {
    // Still fully interactive, just no idle breathing and no indefinite
    // after-push drifting — a push decays out quickly instead of gently.
    const REDUCED_DAMPING = 0.85;
    const tickReduced = () => {
      if (draggingBall === null) {
        const restoring = -SKYHOOK_GRAVITY_K * Math.sin(theta);
        omega = (omega + restoring) * REDUCED_DAMPING;
        theta += omega;
        omegaPhi *= REDUCED_DAMPING;
        phi += omegaPhi;
      }
      updateSwingCount(theta);
      render();
      requestAnimationFrame(tickReduced);
    };
    render();
    requestAnimationFrame(tickReduced);
  } else {
    tick();
  }
}
