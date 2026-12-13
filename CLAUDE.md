# Chanel Feng — 2026 Portfolio Website

## About me
- Product designer (NYC). Intro line: **"I'm a product designer who codes, makes art, and tells stories."**
- Coding background: p5.js, d3.js, vanilla JS from undergrad, but rusty. I want to **relearn while building**, so explain what you write, keep code readable, and prefer simple, well-commented solutions over clever ones.

## Design source
- Figma: https://www.figma.com/design/1AszFC5vn10hObiiaV6RBq/2026-Portfolio-Website?node-id=766-22
- The bottom rows of frames (Desktop 7, 8, 9, 14, 10, 11, 6, 5, 15, 13 + an iPhone frame) show the landing page hero sequence.
- Match the Figma for layout, type and spacing. If something isn't clear from the file, ask me instead of guessing.

## Landing page layout (from Figma)
- **Header:** logo "(c/f) chanel feng" on the left; nav links **work, art, playground, about** in the middle; **resume** on the right. Minimal, small type, lots of white space.
- **Hero center:** a pair of parentheses `( … )` with changing content inside (the core interaction, see below).
- **Under the brackets:** small dots for navigation plus an autoplay indicator.
- **Hero bottom-left:** big bold name **"chanel f."** with the intro line below in small type. The words *product designer*, *codes*, *art* and *stories* are underlined.

## Core concept: the bracket sequence
Inspired by Julia de Blaauw's reel (https://thndr.studio/case/julia-de-blaauw-reel). Borrow the **structure** (brackets that resize to fit changing content), **not** her look (red + serif).

Planned frame order:
1. `( … )` (thinking/typing pause)
2. `(hey,)`, typed out
3. `(hey, I'm chanel f.)`
4. same, with "f." highlighted
5. `(c [image] f.)`: the letters of my name split apart to reveal an image. **This is the signature transition.**
6. **Design:** product work (currently phone mockups; may change to a messy→clean or flow GIF)
7. `( … )`
8. **Code:** a p5.js-style sketch (pendulum)
9. `( … )`
10. **Art:** a wide collage of my artwork
- A **story** chapter still needs to be added: a short typed parenthetical micro-story (true, specific, under ~20 words; rotate 3–5 of them).

## Interaction rules
- **Brackets resize** to fit each piece of content, with a springy ease. Sequence each transition: old content fades out (~150ms) → brackets resize (~400ms) → new content fades in (~200ms). Don't move everything at once.
- **Autoplay is the default** on page load. Each frame has its own duration (~2.5–3.5s for content, ~0.6–0.8s for `( … )` pauses). Aim for under 20s for the full loop.
- **Dots = chapters** (intro, design, code, art, + story), with a progress fill inside the active dot. Replace the "auto" text label with a small play/pause icon.
- **The underlined intro words are also navigation:** the word for the current chapter is highlighted, and clicking or hovering it jumps to that chapter.
- **Pause on hover** over the brackets. After a manual dot or word click, stop autoplay and resume only after ~8–10s of inactivity.
- **Accessibility:** support keyboard (arrow keys, focus states) and `prefers-reduced-motion` (no autoplay, simple fades).
- **Mobile:** tap instead of hover, and support swiping.

## Media
- Images will become animated content. Use **muted, looping, autoplaying MP4/WebM videos**, not real GIFs (much smaller files). Preload the next frame so the brackets never open onto a blank space.

## Feedback I already accepted
- Make the bracket content bigger: roughly 25–35% of the viewport height.
- Keep bracket weight and size consistent across frames, and keep content vertically centered when the brackets get wide.

## Build plan
1. **Header + hero title only** (`chanel f.` + intro line). ← start here
2. The bracket component with the resize transition, using placeholder content.
3. The sequence: autoplay, dots with progress, word highlighting, pause/resume.
4. Real media, mobile, accessibility polish.
5. The rest of the site (work, art, playground, about).
