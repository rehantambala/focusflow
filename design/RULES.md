# FocusFlow redesign rules

Applies to every redesign session. Read once, obey fully. If a rule cannot be met, stop and report; do not work around it.

## Spec
- `design/highlighter/` is the visual, copy and motion spec; `MAP.md` says which part belongs to which file.
- `design/concept.html` remains only as the source of the method wording that a test compares.
- Rebuild with the app's own tokens, components and i18n. The prototype's HTML strings become JSX.
- Every number, name and date in the design is example data. Never hard-code it.

## Git
- Start: `git status` clean, `npm run verify` 9/9 and record the gzip sizes. Otherwise stop and report.
- One branch per session, named in the prompt. At least two commits, in a human voice, for example "result: show marks and the cost of certain mistakes". No Claude attribution, no co-author lines. Never push.

## Security (this is a real application)
- Every new or changed endpoint: authenticated, input validated by the existing validator, user id taken from the session and never from the body, data scoped to that user (no IDOR), rate-limited like its neighbours, no personal data in logs or error messages.
- New Mongoose fields have schema validation, length limits and indexes. Deleting a material, a question set or an account removes what was derived from it, including new collections.
- User text is rendered as text. No `dangerouslySetInnerHTML`, no inline event strings, no new third-party scripts, no secrets in the client.
- Add tests for: unauthenticated request refused, another user's id refused, over-length and wrong-type input refused.

## Design system
- Tokens only: no raw hex outside `client/src/theme/tokens.js`. Palette: paper, brown, slate (the design's ink), mark, white.
- Orange (`mark`) is the highlighter: done, chosen, certain, known, read, or the main button on a dark ground. It is never text on a light ground. Dark text sits on it.
- Motion: CSS and `requestAnimationFrame` only, through `html.fx`, the `--d-*` and `--e-*` tokens. No linear easing (`tokens.test.js` enforces it). Under reduced motion nothing moves, every end state shows and no loop runs. Every frame, observer and listener is cancelled on unmount. No scroll hijacking.
- Pages change with the highlighter wipe in `lib/nav.js`.
- Fonts: Poppins (400, 600, 800), Instrument Serif (400), Kalam (700, on the board only), with Noto Sans for Hindi and Telugu. All are served from the app.
- Evening theme is a token set on `html[data-theme="evening"]`; its values are `html.ev` in `design/highlighter/styles.css`. Nothing may rely on colour alone: every state also has text or a shape.

## Words
- British English, formal, no emojis, no slang, no motivational lines. Buttons name their outcome. Labelled exits.
- Every visible string goes through i18n in en, hi and te. Add hi and te the way existing strings were added and list the new keys in the report for native review.
- Evidence claims: use only the exact "Method" texts in the concept (`MT` and `MS` objects) or the prompt. Add no other claim about what helps learning. List every evidence string you ship in the report so the owner can verify it before release.
- Marking: read the marks and certainty levels from the app's existing constants. Never hard-code +3/+2/+1 or −6/−2/0. If the constants do not exist where the prompt expects them, stop and report.

## Quality
- Accessibility: axe zero violations, visible focus, targets at least 44 px, headings in order, `aria-live` where the concept has it, keyboard path for every action.
- Budgets (gzip): first script 125 kB, style sheet 24 kB, landing-motion chunk 100 kB. Over budget means stop and report.
- Phone (390 px) and evening theme are checked, not assumed: add browser tests that load each changed screen at 390 and 1280 px, in both themes, and assert no horizontal scroll.
- Do not touch unrelated screens or the agents service unless the prompt says so.

## Report (15 lines at most)
Branch, commits, `npm run verify` result, gzip sizes before and after, new i18n keys, evidence strings shipped, anything skipped and why.
