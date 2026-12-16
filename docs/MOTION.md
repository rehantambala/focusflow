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

Older work also uses `tap` (120 ms), `max` (700 ms, the day and evening wipe and the rings) and `nav` (movement between pages, 540 to 600 ms). New work does not add to them.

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
