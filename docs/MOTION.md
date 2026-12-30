# Motion

The look of this motion is **unjudged**: it has been measured and checked for faults, and nobody has yet said whether it looks right.

## One set of values

`client/src/theme/motion.js` and `client/src/theme/fx.js` hold them; `client/src/style.css` repeats them as `--e-*` and `--d-*`, and a test keeps the two in step.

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
| `reduced` | the system asks for less motion, or "Reduce motion" is chosen at the foot of the landing page or in Settings | pages are static, with a 150 ms fade; the landing page's motion file is not requested |
| `low` | a touch screen, or four processor cores or fewer | as full; nothing on the landing page follows the cursor any more |
| `full` | otherwise | everything |

## Rules

- Only `transform`, `opacity` and `clip-path` are animated in new work; on the landing page, only `transform` and `opacity`. Nothing flashes more than three times a second.
- Content is complete without the motion code: the landing page is an ordinary page (headline, wordmark, four steps, account card) until `landing-motion.js` sets `data-live` on it, and a browser without scripts gets an introduction from `index.html`.
- The reader's scrolling is never taken over. The landing page is tall and its parts are held in place while the ordinary scroll bar moves.
- Endless movements pause while the tab is hidden (`html.away`, and the road's own loop). Leaving the landing page, or asking for less motion, removes its listeners and every style it wrote.
- The landing page's motion is one file without a library, loaded only for a signed-out visitor; the budget is 100 kB gzipped, checked by `npm run verify`. No smooth-scrolling library and no WebGL.

## The five moments

1. **Opening.** Below. It plays once in a browser session.
2. **Road.** Below. The scroll drives it from the headline to the account card.
3. **Day and evening.** A circle grows from the toggle, with sun, moon, clouds and stars above it, through View Transitions; without them the old colours fade. The landing page has no toggle and keeps its day colours by decision.
4. **Flashcards.** The card turns over in 280 ms. A light follows the pointer. A finger or a pen can swipe it, right for Good and left for Again; past 45% of its width it resists. A mouse cannot drag it, so that text can be selected.
5. **Stamp.** "Session complete" comes down, presses 2 px and settles, in 280 ms.

## The road to exam day

Every position follows from one number, P: the share of the page (760vh) that has been scrolled. The formulas are in `client/src/landing/landing-motion.js`.

- **Pursuit.** P moves 0.14 of the way to the scroll in a sixtieth of a second, at the same speed on faster screens, and arrives exactly once within 0.00008. There is one passive scroll listener and one `requestAnimationFrame` loop, which rests when nothing moves and while the tab is hidden.
- **Road.** A plane of 2000 by 7000 px turned about its lower edge: 0 to 79 degrees and `scaleX` 1 to 0.46 over P 0 to 0.14 (ease-out cubic). The perspective is 800 px, from 50% 40% (50% 14% under 760 px). The dashes, the edges and the bands of the ground are layers moved by the remainder of P x 9000 over 230, 140 and 840 px. The sun fades in with the tilt.
- **Words.** Answer, Sure?, Why and Exam day, at P 0.26, 0.44, 0.62 and 0.82; depth = -520 - (p - P) x 10200. They are hidden until P 0.07, fade in from afar, and are gone before they reach the reader (depth -40), so each has left by its station + 0.05. Each is laid out 1.3 screens wide (1.2 under 760 px) and never larger than 520 px; at its station the perspective draws it at 0.61 of that. They are decoration; the caption cards say the same in full.
- **Counter.** 120 to 0 between P 0.10 and 0.88, marked "Example". **Captions** change at 0.16, 0.35, 0.53, 0.71 and 0.89. **Account card** from 0.90 to 0.95.
- **Drift.** Under P 0.03 the road moves by 50 px a second. It stops on scroll and while the example question is open.
- **Focus.** When the keyboard or a link reaches the account card, the page goes to the end of the road, so the focus is never on something unseen.

The example question is a dialog in `Landing.jsx`, not in the motion file. The verdict arrives 380 ms after the second choice, on a circle that grows by `transform`; under reduced motion both are immediate.

### The opening

CSS keyframes under `[data-intro]` in `style.css`. It plays once in a browser session (`sessionStorage`, key `ff-intro`, written only when it plays), for a signed-out visitor at the top of the page, while `html.fx` is present and the motion file was there before the first paint. Nothing is covered, so there is nothing to skip; scrolling ends it.

| From | Lasts | What |
|---|---|---|
| 0.1 s | 0.7 s | the bar with "Sign in" and "Create account" drops |
| 0.15 s | 0.7 s each | the letters of FOCUSFLOW grow, 60 ms apart |
| 0.5 s | 0.7 s | the centre dashes are drawn in from below |
| 0.8 s | 0.7 s | the headline rises |
| 1.2 s | 0.7 s | the highlight wipes, and its words appear on it from 1.55 s |
| 1.5 s | 0.7 s | the lines under the headline rise |
| 2.0 s | 0.48 s | the hint and "Try one question" fade in |

## Practice questions

CSS only, transform and opacity only, no loops, nothing under reduced motion. The ceiling set by the owner is five approved movements and at most three more.

- Approved: a choice is marked in orange (0.22 s); the verdict slides in (0.28 s); the score pops once (0.28 s); the progress segment fills (0.45 s); the explanation rises (0.3 s).
- Added, one job each: the certainty levels wake (step 2 is open); the ticket button arrives (Check is ready); the tick or cross is stamped (right or wrong, without relying on colour).

## Measurements (2026-12-24)

From `tests/browser/motion.py`: one run on the owner's computer with both engines at the same time, against a local build with no network delay, so LCP on a real connection is UNVERIFIED. INP was not measured. Chromium was slowed four times and had no graphics card (headless); WebKit cannot be slowed. The hero row includes loading the page and the opening.

| Engine | Width | Moment | Long tasks over 50 ms | Frame gaps over 25 ms | LCP | CLS |
|---|---|---|---|---|---|---|
| chromium, 4x slower | 1440 | 1-hero | 1, longest 53 ms | 3, longest 50 ms | 1996 ms | 0 |
| chromium, 4x slower | 1440 | 2-road | none | 110, longest 33 ms |  | 0 |
| chromium, 4x slower | 1440 | 3-day-and-evening | none | 1, longest 50 ms |  |  |
| chromium, 4x slower | 1440 | 4-flashcards | none | none |  |  |
| chromium, 4x slower | 1440 | 5-stamp | none | none |  |  |
| chromium, 4x slower | 390 | 1-hero | none | 2, longest 33 ms | 2352 ms | 0 |
| chromium, 4x slower | 390 | 2-road | none | 1, longest 33 ms |  | 0 |
| chromium, 4x slower | 390 | 3-day-and-evening | none | 1, longest 33 ms |  |  |
| chromium, 4x slower | 390 | 4-flashcards | none | none |  |  |
| chromium, 4x slower | 390 | 5-stamp | none | none |  |  |
| webkit | 1440 | 1-hero | not reported by the engine | 2, longest 44 ms | 1343 ms | not reported |
| webkit | 1440 | 2-road | not reported by the engine | 4, longest 32 ms |  | not reported |
| webkit | 1440 | 3-day-and-evening | not reported by the engine | none |  |  |
| webkit | 1440 | 4-flashcards | not reported by the engine | none |  |  |
| webkit | 1440 | 5-stamp | not reported by the engine | none |  |  |
| webkit | 390 | 1-hero | not reported by the engine | none | 1275 ms | not reported |
| webkit | 390 | 2-road | not reported by the engine | 4, longest 29 ms |  | not reported |
| webkit | 390 | 3-day-and-evening | not reported by the engine | 1, longest 32 ms |  |  |
| webkit | 390 | 4-flashcards | not reported by the engine | none |  |  |
| webkit | 390 | 5-stamp | not reported by the engine | none |  |  |

At 1440 px the slowed, headless Chromium misses frames on the road (33 ms at the longest); without the slowing this was not measured. The videos and a twelve-frame sheet of the road go to `.claude/plan/motion/`, which git does not track, when the script is run without `OUT`.

The same script checks, in both engines, that the headline is plain text, focus brings the account card into view, reduced motion is static and never requests the motion file, and leaving the page leaves nothing behind. Not tried: a real phone, a real finger, Firefox, a screen reader.
