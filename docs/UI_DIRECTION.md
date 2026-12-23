# UI direction

One page, for every screen. The look is a printed ticket: flat grounds, ruled lines, sharp type, amber for what is chosen. How long things move is in `docs/MOTION.md`; the pieces named here are in `client/src/shellkit.jsx`.

## Tokens

- Colours come only from `client/src/tokens.js`. Components use the ground's names (`--ink`, `--accent`, `--action`, `--hl`, `--line`), never a hex value, so day and evening both work.
- Amber (`--hl`) means chosen or active. It is a fill with `--on-hl` on top, never a text colour on a light ground. On the amber ground `--hl` is cream.
- Times and easings are `--d-*` and `--e-*`. New work uses `--d-fast` and `--d-base` on app screens.

## Three type roles

| Role | Face | Classes | Use |
|---|---|---|---|
| Heading | Archivo, expanded, capitals | `.H`, `.E` | page titles, buttons, flags |
| Numeral and label | Barlow Condensed | `.N`, `.lab` | figures, option letters, step headings |
| Body | Source Sans 3 | `.sub`, `.small`, `.tiny` | everything that is read |

Devanagari and Telugu fall back to Noto Sans in all three. **No label is smaller than 12 px** (`.75rem`).

## Pieces

| Piece | What it is | Rule |
|---|---|---|
| `TicketCard` | a card: body, dotted divider with two notches, stub | one main ticket on a screen; the stub holds the reason or the detail, and the button goes below the card |
| `StubButton` | the ticket button | amber on hover and keyboard focus, and the arrow slides 4 px (under reduced motion, only the amber); a disabled or busy button does not change |
| `WipeChoice` | one choice from a list | the chosen row is wiped in amber (`scaleX`, from the left) |
| `GrowBar` | a progress bar | grows from its left edge, once; the number is also given to screen readers |
| `Stagger` | children that rise in turn | 40 ms apart, at most 10 steps; later items arrive with the tenth |
| `CountUp` | a figure that counts to its value | only for a figure the screen is about |

`TicketCard` in `shellkit.jsx` is the card. `Ticket` in `ui.jsx` is the button that `StubButton` wraps.

## Rules

1. **One entrance for each screen.** The title and content arrive once, together. Nothing enters again on a refresh or a change of state. `Stagger` replaces the page's own entrance for its list and is used at most once. The older page entrance keeps its 55 ms step until its screen is redesigned.
2. **Motion has a reason**: a choice, progress, a result. Practice and test screens move only for those. Only `transform`, `opacity` and `clip-path` are animated.
3. **Reduced motion: the same content, no movement.** Final values are shown at once, and no animation or `html.fx` class is present. Nothing may be readable only after a movement.
4. **Dim the options, never the heading.** When a step is locked, its options are disabled and dimmed. Its heading and the line that says how to unlock it keep full strength, at 4.5:1 or better. Never put `opacity` on their container.
5. Colour is never the only sign. A choice also has `aria-pressed`, and a verdict also has words and a mark.
6. Hover and focus states live in CSS, never in script. Hover rules for buttons sit inside `@media (hover:hover)`, so a tap leaves no colour behind; `:focus-visible` rules stay outside it. A disabled or busy button is excluded from both.
