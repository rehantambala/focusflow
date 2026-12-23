# Motion

The look of this motion is **unjudged**: it has been measured and checked for faults, and nobody has yet said whether it looks right.

## One set of values

`client/src/motion.js` and `client/src/fx.js` hold them; `client/src/style.css` repeats them as `--e-*` and `--d-*`, and a test keeps the two in step.

| | Name | Value | Use |
|---|---|---|---|
| Easing | `out` | `cubic-bezier(.2,.7,.2,1)` | things that arrive |
| Easing | `inOut` | `cubic-bezier(.65,0,.35,1)` | things that move from one place to another |
| Easing | `spring` | `cubic-bezier(.34,1.56,.64,1)` | things that land or turn over |
| Duration | `fast` | 180 ms | an answer to a touch |
| Duration | `base` | 280 ms | one change on an app screen |
| Duration | `slow` | 480 ms | the landing page only, in new work |
| Stagger | `STEP` | 55 ms | between neighbours, less when the list is long |

Older work also uses `tap` (120 ms), `max` (700 ms, the day and evening wipe and the rings) and the easing `nav`, which nothing uses since the page movement was calmed. New work does not add to them.

Movement between pages uses `fast` for the page that leaves, `base` for the page that arrives and the easing `out`: a fade, with 16 px of travel only where the depth changes; a move between two main pages also leaves out the page's own entrance (`ff-wipe`, `ff-rise`, `ff-day`), which stays for forward, back, the first load and signing in. The header and the tab bar keep still. `docs/OPERATIONS.md` has the rules.

## How much motion a visit gets: `motionTier()`

| Tier | When | What changes |
|---|---|---|
| `reduced` | the system asks for less motion, or "Reduce motion" is chosen at the foot of the landing page or in Settings | pages are static, with a 150 ms fade; the GSAP file is not requested |
| `low` | a touch screen, or four processor cores or fewer | the tilt toward the cursor is left out, nothing else |
| `full` | otherwise | everything |

## Rules

- Only `transform`, `opacity` and `clip-path` are animated in new work. Nothing flashes more than three times a second.
- Content is complete without the motion code: start states are set by script, headlines are real text, and a browser without scripts gets the introduction and the ten steps from `index.html`.
- The reader's scrolling is never taken over. The story holds its drawing in place while ordinary text passes beside it, so the keyboard, links within the page and Find work as usual.
- Endless movements pause while the tab is hidden (`html.away`). Leaving the landing page removes every ScrollTrigger.
- GSAP (core, ScrollTrigger, SplitText) is in one file loaded only for a signed-out visitor; the budget is 100 kB gzipped, checked by `npm run verify`. No smooth-scrolling library and no WebGL.

## The five moments

1. **Hero.** The headline's letters rise from behind the line, leaning, and straighten; they are then joined again into plain text. If the GSAP file is not there by the first paint the headline simply stands. The quotation rises word by word, then the line under its author is drawn. With a mouse, the drawing and the quotation tilt toward it.
2. **Story.** Ten steps. The lecture page folds along its creases, opens into eight cards in a fan, and is dealt into a week and the exam. The counts and the punched rail follow the scroll. Every position comes from one number (`client/src/story.js`), so a jump lands on the right drawing.
3. **Day and evening.** A circle grows from the toggle, with sun, moon, clouds and stars above it, through View Transitions; without them the old colours fade. On the landing page only the sky plays, because that page keeps its day colours by decision.
4. **Flashcards.** The card turns over in 280 ms. A light follows the pointer. A finger or a pen can swipe it, right for Good and left for Again; past 45% of its width it resists. A mouse cannot drag it, so that text can be selected.
5. **Stamp.** "Session complete" comes down, presses 2 px and settles, in 280 ms.

## Practice questions

CSS only, transform and opacity only, no loops, nothing under reduced motion. The ceiling set by the owner is five approved movements and at most three more.

- Approved: a choice is wiped in amber (0.22 s); the verdict slides in (0.28 s); the score pops once (0.28 s); the progress segment fills (0.45 s); the explanation rises (0.3 s).
- Added, one job each: the certainty levels wake (step 2 is open); the ticket button arrives (Check is ready); the tick or cross is stamped (right or wrong, without relying on colour).

## Measurements (2026-12-16)

From `tests/browser/motion.py`: one run on the owner's computer, against a local build with no network delay, so LCP on a real connection is UNVERIFIED. INP was not measured. Chromium was slowed four times; WebKit cannot be slowed and ran at full speed. The hero row includes loading the page.

| Engine | Width | Moment | Long tasks over 50 ms | Frame gaps over 25 ms | LCP | CLS |
|---|---|---|---|---|---|---|
| chromium, 4x slower | 1440 | 1-hero | 1, longest 106 ms | 3, longest 133 ms | 228 ms | 0.0001 |
| chromium, 4x slower | 1440 | 2-story | none | none |  | 0.0001 |
| chromium, 4x slower | 1440 | 3-day-and-evening | none | 1, longest 50 ms |  |  |
| chromium, 4x slower | 1440 | 4-flashcards | none | none |  |  |
| chromium, 4x slower | 1440 | 5-stamp | 1, longest 62 ms | 1, longest 50 ms |  |  |
| chromium, 4x slower | 390 | 1-hero | 1, longest 105 ms | 1, longest 117 ms | 192 ms | 0 |
| chromium, 4x slower | 390 | 2-story | none | none |  | 0 |
| chromium, 4x slower | 390 | 3-day-and-evening | none | 1, longest 33 ms |  |  |
| chromium, 4x slower | 390 | 4-flashcards | none | none |  |  |
| chromium, 4x slower | 390 | 5-stamp | 1, longest 57 ms | 1, longest 33 ms |  |  |
| webkit | 1440 | 1-hero | not reported by the engine | 3, longest 37 ms | 986 ms | not reported |
| webkit | 1440 | 2-story | not reported by the engine | none |  | not reported |
| webkit | 1440 | 3-day-and-evening | not reported by the engine | 1, longest 26 ms |  |  |
| webkit | 1440 | 4-flashcards | not reported by the engine | none |  |  |
| webkit | 1440 | 5-stamp | not reported by the engine | 1, longest 27 ms |  |  |
| webkit | 390 | 1-hero | not reported by the engine | 3, longest 44 ms | 85 ms | not reported |
| webkit | 390 | 2-story | not reported by the engine | none |  | not reported |
| webkit | 390 | 3-day-and-evening | not reported by the engine | 2, longest 32 ms |  |  |
| webkit | 390 | 4-flashcards | not reported by the engine | none |  |  |
| webkit | 390 | 5-stamp | not reported by the engine | 1, longest 37 ms |  |  |

The longest task (about 0.1 s, slowed) is the page starting, not a scene. The videos, recorded separately at full speed, and the twelve-frame sheet of the story are in `.claude/plan/motion/`, which git does not track.

The same script checks, in both engines, that Find reaches the steps, the link to the steps lands, focus is brought into view, the headline ends as plain text, reduced motion is static and never requests GSAP, and leaving the page leaves nothing behind. Not tried: a real phone, a real finger (the swipe is made of simulated pointer events), Firefox for the new scenes, a screen reader.
