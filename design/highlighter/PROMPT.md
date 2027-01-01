# TASK: put the highlighter design into FocusFlow, landing page to last screen

Execute straight through, phase 0 to 9, in this order, without asking for approval between phases. No subagents, no plan document, no progress prose. Read only the files a phase names.

SPEC: `design/highlighter/`. Read MAP.md once. Then, for the screen in hand only: its one shot, and its part of app.js or styles.css. The spec decides looks, wording and motion. The app decides data, routes, marks, limits and security.

## Hard rules
1. This prompt replaces the colour, font, page-movement and concept.html rules in design/RULES.md and in any FocusFlow skill. Every other rule there stays: security, git, words, accessibility.
2. Every number, name, date and limit in the design is a sample. Show only what the API returns. If a screen needs data the API does not give, leave that part out and list it. Never invent, never hard-code.
3. No change to auth, cookies, CSRF, CSP, rate limits, upload checks, marking constants or stored schemas. No `dangerouslySetInnerHTML`, no `innerHTML`: the prototype's HTML strings become JSX.
4. Do not read .env. Do not print a secret. No real model call. Do not push, merge, or open a pull request.
5. Dependencies: ADD only @fontsource/poppins (400, 600, 800), @fontsource/instrument-serif (400), @fontsource/kalam (700). REMOVE gsap, @fontsource-variable/archivo, @fontsource/barlow-condensed, @fontsource/source-sans-3 once nothing imports them. Keep Noto Sans Devanagari and Telugu as fallbacks. No remote font request. No other package. Regenerate docs/THIRD_PARTY.md with the project's own script.
6. Strings: every visible string in en, hi and te through i18n, British English with Oxford -ize. Do not alter the wording in lib/methods.js or lib/methodcards.js. No new claim about learning. List hi and te you wrote as UNVERIFIED.
7. Motion: CSS and requestAnimationFrame only, no linear easing. Under Reduce motion (system or html[data-motion]) nothing moves, every end state shows, and no loop runs. Cancel every frame, observer and listener on unmount. No scroll hijacking.
8. Orange is the highlighter: done, chosen, certain, known, read, or the main button on a dark ground. Orange is never text on a light ground.
9. Accessibility: real buttons, links and labels, visible focus, 44 px targets, contrast tested in tokens.test.js, focus moved to the new heading after a page change, decorative drawings aria-hidden.
10. Tests: update a selector or snapshot when the design changes it. Never delete, skip or weaken a check, and never raise a budget (first script 125 kB, style sheet 24 kB, gzipped). Remove dead CSS, components and tests of removed features as you go.
11. Commits: at least one for each phase, short, plain, human, for example "today: show the board and the chosen method". No Claude attribution, no co-author line.
12. A check that still fails after 2 honest attempts: stop, commit nothing broken, report. If context runs low, finish the phase, commit, and print exactly: RESUME AT PHASE n.

## Phase 0. Start
`git status --porcelain` must be empty except design/highlighter; otherwise stop. Branch `feat/highlighter-theme` from up-to-date main. Add design/highlighter/shots/ to .gitignore. `npm run verify` must be 9 of 9; otherwise stop. Commit the design source.

## Phase 1. Theme
tokens.js: paper #EDE8E6, ink #3B1A14, brown #47220E, mark #FFA125, white #FFFFFF, line #E3DAD6, slate #3B1A14, jacket #CFC6C1, jacketShade #8F837D, ledge #7A4227, skin #C68A60, hair #1E0B07, error kept if its contrast passes. Evening set: `html.ev` in styles.css. Replace the old palette everywhere; no raw hex outside the token files. Fonts by rule 5. Update design/RULES.md, docs/UI_DIRECTION.md, docs/MOTION.md and index.html theme-color to match.

## Phase 2. Shared parts
Shell (pill bar: Menu, FocusFlow, Book with the open count from GET /api/mistakes, main action), full-screen menu, pill buttons, cards, highlighter mark, small drawings, and the wipe between pages through the existing lib/nav.js.
`ui/Board.jsx`: the engineer and the equation from figure.js as JSX. Each symbol is drawn as strokes, her hand follows the stroke end, then the marked term is highlighted. Lazy chunk, one per page, starts when visible, stops when hidden.

## Phase 3. Landing and sign-in
Order: running stroke once for each visit; hero with the board; scroll covers the page with the stroke; 120 days count down to "Today is the day"; ten stacked steps; exam date with the real number of days; sign-up with the board beside it. Keep the example question, "Answer first. Then learn why.", Google sign-in, the privacy link, the motion toggle and the present form logic untouched. Remove the road, its drawings and tests, and the quotation only if the design has no place for it. Keep the lazy file name landing-motion.js.

## Phase 4. Method chooser (server)
`server/study/choose.js`: pure function, no database, clock or model. Input: days to exam, the learner's local hour, stop hour, view mode, methods switched on, counts of due cards, open mistakes and unseen questions. First match wins, as `choose` in app.js, with these corrections: use the learner's own stop hour; minutes only from 10, 15, 25, 40; skip a method that is switched off in preferences or has nothing to give, and take the next that fits; no exam date means the "more than 30 days" row. Return ids, minutes and a reason key, never prose.
Add it to GET /api/today as `chosen`. GET /api/session accepts `kind` (mcq, several, number) from a fixed list; anything else is 400; too few of that kind falls back to all kinds. Tests: every row and boundary (0, 1, 7, 8, 30, 31 days; 12, 17, 21 h; stop hour), methods off, empty account, unauthenticated, bad kind.

## Phase 5. Today
All eight states from the real view mode. Show the chosen methods, the reason and one main button that opens that session. Evening before: the mistake book is the only study offered. Exam day, late and passed as designed. "Afterwards" shows only totals the API returns.

## Phase 6. Mistake book
Rename the page to "Mistake book"; keep the route `notebook`, the data, the four causes and the two-right-answers rule. A wrong answer flies to the Book count, which then reads the server's new count. Book spread with tabs by cause. An entry that is due uses POST /api/mistakes/:id/attempt. An entry that is not due is read only: show the answer, record nothing, and say when it returns.

## Phase 7. Study screens
Session, Practice, Result, Length, PracticeMenu, RedSheet, Test. Certainty is the thickness of the mark. The red sheet hides its answer from sight, search and screen readers until it is lifted: test this.

## Phase 8. Everything else
Plan, Progress, Materials, Learn, Ask, Rooms, Settings, Help, Privacy, Methods. Methods shows today's real choice, two sliders to preview other days and hours, and the switches. Materials: a client queue that takes several files, sends one request for each file, at most 2 working at a time, follows each by the deck id in its job event, and explains a 429 without losing the rest.

## Phase 9. Messages, then finish
Every loading, error and empty state in MAP.md, wired to its real cause through StateCard, Load and Failed. A cause the app cannot detect is left out and listed. Unknown #app routes show "There is no such page". Then:
- `npm run verify` 9 of 9.
- Render every screen in both themes at 1400x820, 1180x700 and 390x844: no script error, no sideways overflow, no text cut off, no overlap. Fix what you find.
- Search for and remove unused files, exports, CSS and strings.

## During
Run only lint and the tests touching your change while working; run `npm run verify` at the end of phases 1, 3, 4, 6 and 9.

## Final report, 12 lines or fewer
Verdict and verify line first. Then: commits, gzipped sizes, data the API does not give, messages left out, strings UNVERIFIED (count and file), anything unproven. No summary of what went well.
