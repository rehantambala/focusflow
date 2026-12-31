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

Older work also uses `tap` (120 ms), `max` (700 ms, the day and evening wipe and the rings) and the easing `nav`, which nothing uses. New work does not add to them.

Movement between pages is one stroke of the highlighter (`lib/nav.js`, `.wipe`): it covers the page in 560 ms, the page changes under it, and it leaves in 560 ms. A change asked for meanwhile joins the same stroke. Under reduced motion, or in a hidden tab, the page changes at once.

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
- Endless movements pause while the tab is hidden (`html.away`). Leaving the landing page, or asking for less motion, removes its listeners and every style it wrote.
- The landing page's motion is one file without a library, loaded only for a signed-out visitor; the budget is 100 kB gzipped, checked by `npm run verify`. No smooth-scrolling library and no WebGL.

## The five moments

1. **Opening.** Below. It plays once in a browser session.
2. **First screen.** Below. The scroll draws the stroke over it.
3. **Day and evening.** A circle grows from the toggle, with sun, moon, clouds and stars above it, through View Transitions; without them the old colours fade. The landing page has no toggle and keeps its day colours by decision.
4. **Flashcards.** The card turns over in 280 ms. A light follows the pointer. A finger or a pen can swipe it, right for Good and left for Again; past 45% of its width it resists. A mouse cannot drag it, so that text can be selected.
5. **Stamp.** "Session complete" comes down, presses 2 px and settles, in 280 ms.

## The landing page

- **Opening.** Once in a browser session (`sessionStorage`, key `ff-intro`, written only when it plays), for a signed-out visitor at the top of the page: the stroke covers the page with the name on it in 980 ms and leaves in 820 ms.
- **First screen.** It is held for 420svh (380svh on a phone). Everything follows from p, the share that has been scrolled (`stage` in `landing-motion.js`): the stroke covers the screen over 0 to 0.36, the days fall from 120 to none over 0.4 to 0.76, and the stroke leaves over 0.8 to 0.99. The number is marked "Example".
- **Steps.** Ten cards stack by `position: sticky`; each is crossed out as the next one rises over it.
- **Pursuit.** p moves 0.16 of the way to the scroll in a sixtieth of a second, at the same speed on faster screens. The loop rests when nothing moves. The scroll itself is never changed.
- **The board.** `ui/Board.jsx` writes while it is in view and the tab is visible, once, and then ends its loop.

## Practice questions

CSS only, transform and opacity only, no loops, nothing under reduced motion. The ceiling set by the owner is five approved movements and at most three more.

- Approved: a choice is marked in orange (0.22 s); the verdict slides in (0.28 s); the score pops once (0.28 s); the progress segment fills (0.45 s); the explanation rises (0.3 s).
- Added, one job each: the certainty levels wake (step 2 is open); the ticket button arrives (Check is ready); the tick or cross is stamped (right or wrong, without relying on colour).

## Measurements

Taken by `tests/browser/motion.py` on 1 January 2027, on one laptop, from the built client with stand-in answers. Chromium ran with the processor slowed four times; WebKit has no such control and ran at full speed. The largest figure of 1440 and 390 px is given. No phone has been measured, and INP is UNVERIFIED.

| Moment | Chromium, long tasks over 50 ms | Chromium, frame gaps over 25 ms | WebKit, frame gaps over 25 ms |
|---|---|---|---|
| The opening of the landing page | 1, of 76 ms | 1, of 83 ms | 2, longest 45 ms |
| The landing page scrolled to its end | none | none | none |
| Day to evening colours and back | none | 2, longest 33 ms | 2, longest 31 ms |
| Cards | none | none | none |
| A session to its result | none | none | none |

LCP of the landing page: 152 ms in Chromium and 137 ms in WebKit, from this computer and not over a network. CLS is 0, scrolled to the end; the counting number has a box of fixed width for this reason.
