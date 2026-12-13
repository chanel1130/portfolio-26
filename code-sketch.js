// ============================================================================
// The "code" chapter's live sketch — your spring/ball physics piece,
// adapted to p5's INSTANCE MODE so it never touches the global namespace
// (no global setup()/draw()/mousePressed()/keyPressed() — those would
// collide with this site's own code). Everything p5-related is reached
// through the local `p` parameter instead.
//
// Dropped from the original: the Tweakpane GUI (too much surface area for
// a portfolio piece) and the 'f' fullscreen key (conflicts with this
// site's own keyboard shortcuts). Kept: dragging a ball, and ballCount /
// speed / ballSize / mode, now exposed as small on-page sliders (+ a mode
// dropdown) instead of a dev panel. springK / lengthVariation /
// brokenSprings stay as fixed internal constants — the original's sliders
// for those were cut for the same "too much surface area" reason.
//
// createCodeSketch(container, initialParams) mounts a fresh p5 instance
// into `container` and returns { setBallCount, setSpeed, setBallSize,
// setMode, destroy } so script.js can drive it and tear it down when the
// beat changes.
// ============================================================================

// The sim's visible "window" — the Figma reference crops tightly around
// just the active area (anchors swing near its top, balls hang below)
// rather than showing the whole canvas, so we do too: this is the native-
// pixel window script.js scales/positions to fill the display box. To make
// the structure look BIGGER, tighten this (zoom in) instead of inflating it
// past the screen.
const CODE_SKETCH_CROP = { x: 100, y: 30, w: 400, h: 460 };

// The actual <canvas> is much bigger than CODE_SKETCH_CROP and centered
// around it (CODE_SKETCH_DRAG_MARGIN of extra native pixels on every side)
// — a p5 canvas has hard pixel bounds, so a ball dragged past its edge
// simply can't be drawn there at all, no matter what CSS overflow says.
// That edge used to sit just ~100px outside the crop horizontally (barely
// outside the visible box) and only 30px above it, so dragging felt boxed
// in almost immediately. This margin pushes that real edge generously past
// where a visitor would ever actually drag within the hero, so it reads as
// unbounded — per feedback, it shouldn't clip no matter where you drag it.
const CODE_SKETCH_DRAG_MARGIN = 700;
const CODE_SKETCH_NATIVE_WIDTH = CODE_SKETCH_CROP.w + CODE_SKETCH_DRAG_MARGIN * 2;
const CODE_SKETCH_NATIVE_HEIGHT = CODE_SKETCH_CROP.h + CODE_SKETCH_DRAG_MARGIN * 2;
// CODE_SKETCH_CROP's window sits inset by the same margin — i.e. centered —
// inside that bigger canvas, so growing the margin never moves the visible
// framing, only how far you can drag before actually running out of canvas.
CODE_SKETCH_CROP.x = CODE_SKETCH_DRAG_MARGIN;
CODE_SKETCH_CROP.y = CODE_SKETCH_DRAG_MARGIN;

// Converts CONFIG.theme.color ("#rrggbb", config.js) into the [r, g, b]
// array p.fill(...) expects — p5 draws on a <canvas>, which can't read a
// CSS custom property the way style.css does, so the ball has to pull the
// theme color this way instead.
function hexToThemeRGB() {
  const hex = CONFIG.theme.color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return [r, g, b];
}

// The far end of the drag-color transition (see Ball.display()'s stretchT
// below) — a fixed orange, independent of CONFIG.theme.color/THEME_SWATCHES,
// same as the original sketch's own fixed hue drift wasn't tied to a theme.
const STRETCH_COLOR_RGB = [244, 94, 45]; // #F45E2D

function createCodeSketch(container, initialParams) {
  let p5Instance = null;

  function sketch(p) {
    const params = {
      ballCount: initialParams.ballCount,
      ballSize: initialParams.ballSize,
      speed: initialParams.speed,
      springK: 0.02,
      lengthVariation: 0,
      brokenSprings: 0,
      mode: initialParams.mode || '', // '' (spring) | 'debug' | 'trail'
    };

    let balls = [];
    let springs = [];
    let anchors = [];
    let ballSprings = [];

    let center;
    let angle = 0;
    const armLength = 80;

    // p5's own p.mouseX/p.mouseY go wrong here: this canvas sits inside a
    // container that's CSS `transform: scale(...)`'d (the crop/zoom trick
    // both the hero and footer sketches use — see CODE_SKETCH_CROP), and
    // p5 1.x's mouse-position math doesn't account for an ancestor
    // transform, only the canvas's untransformed box. The further the
    // canvas sits from the top of the page, the further off it gets
    // (fine near the top, visibly wrong once you've scrolled) — which is
    // exactly why dragging the footer's ball never worked. Computing it
    // ourselves from the canvas's real on-screen box (getBoundingClientRect,
    // which DOES reflect the transform) side-steps the bug entirely.
    const nativeMouse = { x: -9999, y: -9999 };
    function updateNativeMouse(clientX, clientY) {
      const rect = p.canvas.getBoundingClientRect();
      nativeMouse.x = ((clientX - rect.left) / rect.width) * p.width;
      nativeMouse.y = ((clientY - rect.top) / rect.height) * p.height;
    }

    // Trail mode: how many recent positions each ball remembers — the
    // actual length of the "comet tail" drawn behind it. A HARD cap, not a
    // fade-to-invisible: once a position falls off the end of this array
    // it's gone, never drawn again, so the trail can never accumulate into
    // something permanent the way repainting a translucent background
    // every frame did (that approach never fully reaches zero, and also
    // needed its own rectangle to avoid washing out the page around this
    // canvas's drag margin — see CODE_SKETCH_DRAG_MARGIN above).
    const TRAIL_LENGTH = 24;

    class Ball {
      constructor(x, y) {
        this.pos = p.createVector(x, y);
        this.vel = p.createVector();
        this.acc = p.createVector();
        this.dragging = false;
        this.baseSize = 25;
        this.stretchAmount = 0;
        this.trailHistory = []; // trail mode only — see update()/display()
      }

      applyForce(f) {
        this.acc.add(f);
      }

      startDrag() {
        const d = p.dist(nativeMouse.x, nativeMouse.y, this.pos.x, this.pos.y);
        if (d < 20) this.dragging = true;
        return this.dragging;
      }

      stopDrag() {
        this.dragging = false;
      }

      update() {
        if (this.dragging) {
          this.pos.x = nativeMouse.x;
          this.pos.y = nativeMouse.y;
          this.vel.mult(0);
        } else {
          this.vel.add(this.acc);
          this.vel.mult(0.98);
          this.pos.add(this.vel);
        }
        this.acc.mult(0);
        this.stretchAmount *= 0.2;

        if (params.mode === 'trail') {
          this.trailHistory.push({ x: this.pos.x, y: this.pos.y });
          if (this.trailHistory.length > TRAIL_LENGTH) this.trailHistory.shift();
        } else if (this.trailHistory.length) {
          // Leaving trail mode (or never entered it) — drop whatever's
          // there so coming BACK to trail mode later starts a fresh tail
          // instead of drawing one long line jumping from a stale old spot.
          this.trailHistory.length = 0;
        }
      }

      display() {
        // The original sketch's own formula, unchanged: stretchColor =
        // constrain(stretchAmount * 3, 0, 100) (here scaled to 0-1 instead
        // of 0-100, since we lerp two RGB colors instead of shifting a
        // single HSB hue). stretchAmount is how far THIS spring is
        // currently stretched (Spring.update(), added fresh every frame
        // from the anchor-to-ball distance, decayed by *0.2 in
        // Ball.update() above) — a plain physical distance, nothing to do
        // with whether a ball is actively being dragged. Dragging is just
        // the easiest way to produce a big stretch; the same shift happens
        // from a big enough natural swing too.
        const stretchT = p.constrain((this.stretchAmount * 3) / 100, 0, 1);
        const base = hexToThemeRGB();
        const ballRGB = [0, 1, 2].map((i) => base[i] + (STRETCH_COLOR_RGB[i] - base[i]) * stretchT);

        if (params.mode === 'trail') {
          // The "comet tail" itself — a plain circle per remembered
          // position, oldest first, shrinking and fading toward the back.
          // No background/rectangle trick involved: every OTHER mode's
          // p.clear() each frame (see draw(), below) already erases last
          // frame's circles completely, so only exactly these N stay
          // visible — nothing to accumulate or leave residue. Colored the
          // same pink-to-orange drag transition as spring mode (ballRGB,
          // above) — matches the original p5 sketch, where trail mode
          // still used the same hue-shifted color as everything else.
          p.noStroke();
          const n = this.trailHistory.length;
          this.trailHistory.forEach((pt, i) => {
            const t = (i + 1) / n; // 0 (oldest) .. 1 (current)
            p.fill(ballRGB[0], ballRGB[1], ballRGB[2], p.map(t, 0, 1, 20, 255));
            p.circle(pt.x, pt.y, params.ballSize * p.map(t, 0, 1, 0.3, 1));
          });
          return;
        }
        if (params.mode !== 'debug') {
          // Flat color, no glow — per feedback. Drifts toward orange the
          // further the ball's dragged (ballRGB, above) — same idea as the
          // original sketch's stretchAmount-driven hue shift, just
          // interpolating two fixed RGB colors instead of sliding a hue.
          p.noStroke();
          p.fill(ballRGB[0], ballRGB[1], ballRGB[2]);
          p.circle(this.pos.x, this.pos.y, params.ballSize);
        } else {
          p.noStroke();
          p.fill(...hexToThemeRGB());
          const speed = this.vel.mag();
          p.textSize(8);
          p.text(speed.toFixed(2), 15 + this.pos.x, this.pos.y);
          p.noFill();
          p.stroke(0);
          p.circle(this.pos.x, this.pos.y, params.ballSize);
        }
      }
    }

    class Spring {
      constructor(anchor, ball, restLength, k) {
        this.anchor = anchor;
        this.ball = ball;
        this.baseLength = restLength;
        this.k = k;
        this.randomOffset = p.random(-150, 150);
        this.active = true;
      }

      update() {
        if (!this.active) return;
        const anchorPos = p.createVector(this.anchor.pos.x, this.anchor.pos.y + this.anchor.z * 0.3);
        const force = p5.Vector.sub(this.ball.pos, anchorPos);
        const length = force.mag();
        const restLength = this.baseLength + this.randomOffset * params.lengthVariation;
        const stretch = length - restLength;
        this.ball.stretchAmount += Math.abs(stretch);

        force.normalize();
        force.mult(-1 * this.k * stretch);
        this.ball.applyForce(force);
      }

      display() {
        if (!this.active) return;
        const anchorPos = p.createVector(this.anchor.pos.x, this.anchor.pos.y + this.anchor.z * 0.3);
        // Line gets thicker as the ball drops further from center — anchored
        // to `center.y` (not a fixed y) and a fixed 750px falloff distance
        // (the original center-to-canvas-bottom distance, back when the
        // canvas had no drag margin around it) so this still reads the same
        // regardless of how much margin CODE_SKETCH_DRAG_MARGIN adds.
        const depth = p.map(this.ball.pos.y, center.y, center.y + 750, 0.8, 2);
        p.strokeWeight(depth);
        p.stroke(190); // light gray, matching the Figma reference's thin lines
        p.line(anchorPos.x, anchorPos.y, this.ball.pos.x, this.ball.pos.y);
      }
    }

    class BallSpring {
      constructor(a, b, restLength, k) {
        this.a = a;
        this.b = b;
        this.restLength = restLength;
        this.k = k;
      }

      update() {
        const force = p5.Vector.sub(this.b.pos, this.a.pos);
        const currentLength = force.mag();
        const stretch = currentLength - this.restLength;
        force.normalize();
        force.mult(this.k * stretch);
        this.a.applyForce(force);
        this.b.applyForce(force.mult(-1));
      }

      display() {
        const a = this.a.pos;
        const b = this.b.pos;
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const sag = p.dist(a.x, a.y, b.x, b.y) * 0.25;

        p.stroke(225); // lighter than the anchor-to-ball lines (Spring.display, below) — per feedback
        p.strokeWeight(0.75);
        p.noFill();
        p.beginShape();
        p.vertex(a.x, a.y);
        p.quadraticVertex(midX, midY + sag, b.x, b.y);
        p.endShape();
      }
    }

    function buildSystem() {
      balls = [];
      springs = [];
      ballSprings = [];
      anchors = [];

      for (let i = 0; i < params.ballCount; i++) {
        anchors.push({ pos: p.createVector(center.x, center.y), z: 0 });
        const ball = new Ball(center.x + p.random(-10, 10), center.y + 150);
        balls.push(ball);
        springs.push(new Spring(anchors[i], ball, 150, params.springK * 0.8));
      }

      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          ballSprings.push(new BallSpring(balls[i], balls[j], 100, params.springK * 0.05));
        }
      }

      const breakCount = Math.min(params.brokenSprings, springs.length - 1);
      const springsCollection = [];
      for (let i = 0; i < springs.length; i++) springsCollection.push(i);
      p.shuffle(springsCollection, true);
      for (let i = 0; i < breakCount; i++) springs[springsCollection[i]].active = false;
    }

    function updateAnchors() {
      angle += params.speed;
      for (let i = 0; i < anchors.length; i++) {
        const a = (p.TWO_PI * i) / anchors.length + angle;
        anchors[i].pos.x = center.x + p.cos(a) * armLength;
        anchors[i].pos.y = center.y;
        anchors[i].z = p.sin(a) * armLength;
      }
      for (const s of springs) s.k = params.springK * 0.8;
      for (const s of ballSprings) s.k = params.springK * 0.05;
    }

    function drawStructure() {
      p.strokeWeight(1);
      p.stroke(190); // light gray lines
      p.fill(255); // white-filled anchor dots, matching the reference
      for (const a of anchors) {
        const scale = p.map(a.z, -armLength, armLength, 0.7, 1.3);
        p.line(center.x, center.y, a.pos.x, a.pos.y + a.z * 0.3);
        p.circle(a.pos.x, a.pos.y + a.z * 0.3, 8 * scale);
      }
    }

    p.setup = function () {
      // Plain RGB (0-255) — the reference look is a fixed gray/green
      // palette, not the hue-shifting the original HSB setup was for.
      p.createCanvas(CODE_SKETCH_NATIVE_WIDTH, CODE_SKETCH_NATIVE_HEIGHT);
      // Anchored to CODE_SKETCH_CROP, not p.width/2 — the structure must sit
      // at the same spot within the visible crop window regardless of how
      // much drag margin surrounds it on the full canvas.
      center = p.createVector(CODE_SKETCH_CROP.x + CODE_SKETCH_CROP.w / 2, CODE_SKETCH_CROP.y + 120);
      buildSystem();

      // Raw DOM listeners instead of p.mousePressed/mouseDragged/mouseReleased
      // (see the nativeMouse comment above for why p5's own versions don't
      // work here). All three listen on window — see the mousedown listener
      // setup below for why — so the drag also keeps tracking and reliably
      // ends even if the cursor strays off the canvas entirely while dragging.
      function onMouseDown(e) {
        updateNativeMouse(e.clientX, e.clientY);
        // startDrag() returns whether THIS ball just grabbed the mouse — if
        // any did, preventDefault() so the browser doesn't also start its
        // own text-selection drag on whatever happens to be under the
        // cursor (the ball can sit over the hero's own text, nav, etc, now
        // that it's draggable across the whole screen — see the window-
        // level listener comment below). Harmless the rest of the time: it
        // only fires on a genuine ball grab, so it never blocks a normal
        // click elsewhere, like a link or slider.
        let grabbedBall = false;
        for (const ball of balls) grabbedBall = ball.startDrag() || grabbedBall;
        if (grabbedBall) e.preventDefault();
      }
      function onMouseMove(e) {
        updateNativeMouse(e.clientX, e.clientY);
      }
      function onMouseUp() {
        for (const ball of balls) ball.stopDrag();
      }
      // mousedown used to be scoped to p.canvas itself, but the canvas is now
      // much bigger than the visible crop window (CODE_SKETCH_DRAG_MARGIN) so
      // the ball can be dragged well past it — if the canvas stayed the hit
      // target, that invisible margin would sit on top of (and swallow
      // clicks on) whatever page content it happens to cover, like the nav
      // or Featured Work below. Listening on window instead, and letting
      // startDrag()'s own 20px distance check do the filtering, means the
      // canvas doesn't need to be a hit target at all (see .code-sketch-
      // canvas-holder's pointer-events:none, style.css) — a click anywhere
      // just checks "was it near a ball", same end result either way.
      window.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      // Exposed under a name of our own (not p5's `remove`) so destroy()
      // can detach these window-level listeners before tearing the
      // instance down — otherwise they'd outlive this sketch and stack up
      // every time a beat remounts one.
      p.__removeDragListeners = function () {
        window.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };
    };

    const isTrail = () => params.mode === 'trail';

    p.draw = function () {
      // Transparent background, every mode including trail — just the
      // spring structure (or, in trail mode, each ball's own short
      // position history — see Ball.display()), independent of whatever
      // sits behind it. A full p.clear() every frame is exactly what
      // keeps trail mode's comet tails bounded to Ball.trailHistory's
      // fixed length instead of needing a translucent-background trick:
      // last frame's circles are gone completely, so only this frame's
      // (at most TRAIL_LENGTH) marks ever show.
      p.clear();
      updateAnchors();

      for (const ball of balls) ball.stretchAmount = 0;

      // Trail mode draws only the balls' own comet tails — the springs/
      // anchor lines would otherwise just repaint solid every frame with
      // nothing to bound THEM the way Ball.trailHistory bounds the balls.
      for (const s of ballSprings) {
        s.update();
        if (!isTrail()) s.display();
      }
      for (let i = 0; i < springs.length; i++) {
        springs[i].anchor = anchors[i];
        springs[i].update();
        if (!isTrail()) springs[i].display();
      }
      for (const ball of balls) {
        ball.applyForce(p.createVector(0, 0.3)); // gravity
        ball.update();
        ball.display();
      }
      if (!isTrail()) drawStructure();
    };

    // Exposed so createCodeSketch()'s returned handle can drive this instance.
    p.setBallCount = function (n) {
      params.ballCount = n;
      buildSystem();
    };
    p.setSpeed = function (s) {
      params.speed = s;
    };
    p.setBallSize = function (n) {
      params.ballSize = n;
    };
    p.setMode = function (m) {
      params.mode = m;
    };
  }

  p5Instance = new p5(sketch, container);

  return {
    setBallCount: (n) => p5Instance.setBallCount(n),
    setSpeed: (s) => p5Instance.setSpeed(s),
    setBallSize: (n) => p5Instance.setBallSize(n),
    setMode: (m) => p5Instance.setMode(m),
    destroy: () => {
      p5Instance.__removeDragListeners && p5Instance.__removeDragListeners();
      p5Instance.remove();
    },
  };
}

// The FIRST applyLandingVersion() call (script.js) has to wait until here,
// not run from script.js's own boot section, since on a page that loads
// straight into version 2 (CONFIG.site.version, config.js) it calls
// mountV2CodeSketch() — which needs createCodeSketch, defined above in
// THIS file. Calling it from script.js's boot section hit this before
// code-sketch.js had loaded at all: CONFIG.site.version was already 'v2'
// from localStorage, mountV2CodeSketch() ran immediately, and
// createCodeSketch was still undefined — a ReferenceError that silently
// killed the rest of script.js's boot code, which is why the sketch never
// appeared on a hard refresh straight into v2.
applyLandingVersion();
