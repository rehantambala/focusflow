# UI direction

One page, for every screen. The look is notes and a highlighter: a paper ground, brown type, white cards, and one orange mark for what is chosen, done or known. The spec is `design/highlighter/`. How long things move is in `docs/MOTION.md`; the pieces named here are in `client/src/ui/shellkit.jsx`.

## Tokens

- Colours come only from `client/src/theme/tokens.js`. Components use the ground's names (`--ink`, `--accent`, `--action`, `--hl`, `--line`), never a hex value, so day and evening both work.
- Orange (`--mark`, `--hl`) means done, chosen, certain, known or read, or the main button on a dark ground. It is a fill with dark text on top, never a text colour on a light ground. On the orange ground `--hl` is white.
- Times and easings are `--d-*` and `--e-*`. New work uses `--d-fast` and `--d-base` on app screens. Press, hover and focus have their own set, below.

## Three type roles

| Role | Face | Classes | Use |
|---|---|---|---|
| Heading | Poppins 800, capitals | `.H`, `.E`, `.cap` | page titles, buttons, large figures |
| Line | Instrument Serif | `.ser` | the sentence under a title, card headings |
| Body | Poppins 400 and 600 | `.sub`, `.small`, `.tiny` | everything that is read |

Kalam 700 is used only for words chalked on the board.

Devanagari and Telugu fall back to Noto Sans in every role. **No label is smaller than 12 px** (`.75rem`).

## Pieces

| Piece | What it is | Rule |
|---|---|---|
| `TicketCard` | a card: body, dotted divider with two notches, stub | one main ticket on a screen; the stub holds the reason or the detail, and the button goes below the card |
| `StubButton` | the ticket button | orange on hover and keyboard focus, and the arrow slides 4 px (under reduced motion, only the colour, here and on the plain ticket button); a disabled or busy button does not change |
| `WipeChoice` | one choice from a list | the chosen row is wiped in orange (`scaleX`, from the left) |
| `GrowBar` | a progress bar | grows from its left edge, once; the number is also given to screen readers |
| `Stagger` | children that rise in turn | 40 ms apart, at most 10 steps; later items arrive with the tenth |
| `AsyncButton` | a ticket button for work that takes time | `onClick` returns a promise; all words, including the error, come from the caller |
| `CountUp` | a figure that counts to its value | only for a figure the screen is about |

`TicketCard` in `shellkit.jsx` is the card. `Ticket` in `ui.jsx` is the button that `StubButton` wraps.

## Press, hover and focus

One set for every control, in block (m) of `style.css`. A new interactive class is added to its lists and to `CLASSES` in `tokens.test.js`.

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 100 ms | going down |
| `--dur-hover` | 160 ms | hover colour and lift |
| `--dur-state` | 240 ms | the tick and the shake of `AsyncButton` |
| `--dur-enter` | 400 ms | the return after a press |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | everything except the return |
| `--ease-spring` | `linear()`, 15 stops; `--ease-out` where `linear()` is not supported | the return after a press |

- **Spring:** a damped spring from rest with damping ratio 0.72 and natural frequency 20 rad/s, sampled over 400 ms. It peaks at 1.038 at 226 ms and stays within 0.5% of its end from 354 ms. The 15 stops differ from the curve by at most 0.015.
- **Press:** `scale(.97)` for buttons, chips and toggles; `scale(.985)` for cards and full-width rows.
- **Hover:** the ticket button darkens; other controls take a 10% wash of their own text colour, which keeps text at 4.5:1 on every ground; an input's rule takes the accent. Only the day in the plan and the large row lift, by 2 px. A choice already filled in orange does not change. A native checkbox has no hover colour.
- **Focus:** a 2 px ring, 2 px outside the control. On the ticket button it is 2 px inside, because the mask that cuts the notches would hide a ring outside.
- **Still:** movement and its timing are written under `html.fx`, so reduced motion leaves the colour change alone, and it is immediate. Disabled and busy controls do not answer.
- **`AsyncButton`:** idle, busy (width held, spinner, `aria-busy`), success (a tick, 1200 ms), error (one 4 px shake and an alert). It keeps keyboard focus while busy and ignores a second press. Under reduced motion only the label changes.

## The landing page

- It is a poster, not an app screen: crimson road, amber ground in two bands (`--amber`, `--amber-deep`, used only here), teal sun, cream sky, cream words with an oxblood edge, cards with a hard oxblood shadow. The app screens do not take these from it.
- Text pairs: oxblood on cream, amber or the light grey; cream on crimson, teal or oxblood; crimson on cream for labels. Amber is never a text colour there. `landing.test.js` checks the pairs.
- The giant words are cream on amber, which is about 1.7:1. Their oxblood outline (0.025em) carries the edge instead: over 5:1 on both ambers and 10:1 against the cream. They are decoration; the caption cards hold the text.
- Text over the road carries the road's crimson behind it, so the amber centre line never runs under cream words.
- Its controls are `.tk` and `.lk`, so they have the same press, hover and focus as everywhere else. The answers are round, like the bubbles of an answer sheet, and are radio buttons: the arrow keys move, Space chooses.

## Rules

1. **One entrance for each screen.** The title and content arrive once, together. Nothing enters again on a refresh or a change of state. `Stagger` replaces the page's own entrance for its list and is used at most once. The older page entrance keeps its 55 ms step until its screen is redesigned.
2. **Motion has a reason**: a choice, progress, a result. Practice and test screens move only for those. Only `transform`, `opacity` and `clip-path` are animated.
3. **Reduced motion: the same content, no movement.** Final values are shown at once, and no animation or `html.fx` class is present. Nothing may be readable only after a movement.
4. **Dim the options, never the heading.** When a step is locked, its options are disabled and dimmed. Its heading and the line that says how to unlock it keep full strength, at 4.5:1 or better. Never put `opacity` on their container.
5. Colour is never the only sign. A choice also has `aria-pressed`, and a verdict also has words and a mark.
6. Hover and focus states live in CSS, never in script. Hover rules for buttons sit inside `@media (hover:hover)`, so a tap leaves no colour behind; `:focus-visible` rules stay outside it. A disabled or busy button is excluded from both.
