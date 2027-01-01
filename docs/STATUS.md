# FocusFlow status, 1 January 2027

What is built, what is not, and what has only been tried with stand-ins. Every line names a file, a test or a commit. **UNVERIFIED** means that it has not been run against the real service, or has not been judged by a person. Earlier versions of this page are in the git history (`git log -- docs/STATUS.md`).

## Test counts

These are the counts in `docs/TEST_REPORT.md`, written by `npm run verify` on 1 January 2027 on the branch `feat/highlighter-theme`, with the changes that were committed with this page. No model was called.

| Check | Result |
|---|---|
| Server tests | 486 passed, 0 failed, 0 skipped |
| Client tests | 163 passed, 0 failed, 0 skipped |
| Agents tests | 232 run |
| Journey with stand-in agents (`scripts/stub_e2e.mjs`) | 51 steps passed, 0 failed |
| Accessibility (`tests/browser/a11y.py`) | 44 of 44 screens without serious or critical findings |

9 of 9 checks passed.

## Built

Tested with stand-in models and services unless the line says otherwise.

| Part | Where | Tests |
|---|---|---|
| Sign-in by email and password, password change, export and account deletion | `server/index.js` | `server/tests/auth.test.mjs`, `http.test.mjs`, `export.test.mjs` |
| Google sign-in, matched by Google's fixed id | `server/index.js`, `client/src/lib/gsi.js` | `server/tests/google.test.mjs`. UNVERIFIED with Google, see below |
| Privacy, Terms, Security, About and Help, open to everyone; each statement and its proof in `docs/CLAIMS.md` | `client/src/public/`, `client/src/lib/owner.js` | `client/tests/claims.test.js`, `owner.test.js`, `tests/browser/public.py`. The Hindi and Telugu texts are UNVERIFIED |
| The box at sign-up (18 or over, Terms, Privacy), asked once of an older account, and the exams open to new accounts (`OPEN_EXAMS`) | `server/index.js`, `client/src/ui/Consent.jsx`, `client/src/public/Accept.jsx` | `server/tests/signup.test.mjs`, `tests/browser/signup.py`. UNVERIFIED with Google |
| Upload of PDF, Word, PowerPoint, text, Markdown and pictures; local reading and OCR; pages the local reader cannot use go to the model | `server/intake/ingest.js`, `agents/extract.py`, `agents/cascade.py` | `server/tests/ingest.test.mjs`, `agents/tests/test_extract.py`, `test_cascade.py` |
| Upload steps that resume after a restart, from MongoDB checkpoints | `server/intake/pipeline.js` | `server/tests/pipeline.test.mjs` |
| YouTube links, studied from their captions | `server/core/safefetch.js` | `server/tests/ssrf.test.mjs`, `edges.test.mjs`. UNVERIFIED with YouTube, see below |
| Summaries, cards and questions, each checked against the page it came from | `agents/service.py`, `server/study/evidence.js` | `agents/tests/test_service.py`, `server/tests/evidence.test.mjs` |
| Topic tags made locally, with the model for unclear cards | `agents/tagger.py` | `agents/tests/test_tagger.py` |
| Review dates by FSRS, with a retention target that rises before the exam | `server/study/fsrs.js` | `server/tests/fsrs.test.mjs` |
| Handwritten notes: the model reads every page, and the student corrects the text at "Check what we read" before any card is written | `server/intake/pipeline.js`, `client/src/screens/` | `server/tests/ingest.test.mjs`, `pipeline.test.mjs`, `tests/browser/checking.py`. UNVERIFIED with the real model |
| "Watch this part" on a card or question from a video | `server/intake/ingest.js`, `client/src/lib/session.js` | `server/tests/video.test.mjs`, `tests/browser/moments.py`. UNVERIFIED with YouTube |
| Mock test timer kept by the server, with 60 seconds for a slow connection | `server/index.js`, `client/src/lib/paper.js` | `server/tests/papers.test.mjs`, `client/tests/papertime.test.js`, `tests/browser/papertimer.py` |
| "This question is wrong": one report removes a question from the student's own sessions, papers and mistake book, and can be undone | `server/index.js`, `client/src/ui/Report.jsx` | `server/tests/reports.test.mjs`, `tests/browser/reporting.py` |
| Timetable and feasibility report in code; a missed day is planned again | `server/study/planner.js`, `planday.js` | `server/tests/planner.test.mjs`, `planroutes.test.mjs`, `planday.test.mjs` |
| Syllabus files for JEE Main Paper 1 and GATE CS; there is none for NEET | `server/study/syllabus/` | `server/tests/syllabus.test.mjs` |
| Mock tests marked by exam rule. The NEET figures are UNVERIFIED against an official bulletin | `server/study/exams.js` | `server/tests/exams.test.mjs` |
| Weak topics, certainty and progress | `server/study/analyst.js`, `confidence.js` | `server/tests/analyst.test.mjs`, `confidence.test.mjs`, `progressexam.test.mjs` |
| Mistake notebook and red sheet | `server/study/mistakes.js`, `client/src/screens/Notebook.jsx`, `RedSheet.jsx` | `server/tests/notebook.test.mjs`, `redo.test.mjs` |
| Ask your notes: local search, then an answer with its passages | `agents/notes.py`, `server/study/ask.js` | `server/tests/ask.test.mjs`, `agents/tests/test_notes.py`; measured in `docs/retrieval-evaluation.md` |
| Study rooms, held in the memory of one API process | `server/index.js`, `server/core/roomcodes.js` | `server/tests/access.test.mjs`, `roomcodes.test.mjs`, `socketlimits.test.mjs` |
| Interface in English, Hindi and Telugu | `client/src/lang/` | `client/tests/lang.test.js`, `i18n.test.js`. The wording is UNVERIFIED, see below |

## Not built

| Part | How this was checked |
|---|---|
| Flutter app | No Dart file is tracked; `docs/GOALS.md`, F10, records it as deferred by the owner |
| Quality evaluator for generated material | No such agent or route in `agents/service.py`. The `/check` route and `server/study/evidence.js` check answers and quotations, not teaching quality |
| Teach-back checker | No route in `server/index.js` or `agents/service.py` |
| Right-level ladder, with help that fades | No code in `server/study/` or `client/src` |
| Overdue cards spread again over several days by the planner | `server/study/planner.js` plans topics, not cards. Each card keeps the date set by `server/study/fsrs.js` |

Password reset is not built, and addresses are not verified: both need an email service (`server/tests/edges.test.mjs`, "there is no password reset, and it is recorded as missing").

## Not proven against real services

| Service | What has been shown | What has not |
|---|---|---|
| Google sign-in | Audience, expiry, issuer and signature with stand-in certificates (`server/tests/google.test.mjs`) | UNVERIFIED: no real Google account has signed in |
| YouTube transcripts | Link rules, redirects, size and time limits with stand-ins (`server/tests/ssrf.test.mjs`) | UNVERIFIED since `2a65f20` replaced the way captions are fetched. One video was read by hand on 12 December, before that change (`docs/GOALS.md`, S2) |
| S3 or R2 | Upload, reading back and deletion against MinIO on one computer (`server/tests/e2e_s3.mjs`), and every step with a stand-in bucket in each test run (`server/tests/s3path.test.mjs`; `docs/GOALS.md`, S6) | UNVERIFIED: no hosted bucket has been used. Amazon S3 is the main route in `docs/CONNECTIONS.md`, R2 the alternative |
| Hindi and Telugu | One live call each on 13 December wrote in the right script (`docs/GOALS.md`, X9) | UNVERIFIED: no native speaker has reviewed the interface text or the model's text |
| Gemini | Whole journey on 13 December, answered by the fallback model (`5396cf5`). On 1 January 2027 a one-page PDF went through the Summariser, the Quiz agent, the second check and the topic tags: four completed calls (`scripts/smoke_live.mjs`) | UNVERIFIED: the Analyst and Planner exchange, the retry of the quiz alone, a file of several groups, and handwritten pages read one by one |
| Checking a typed card answer (`/check-answer`) | The verdict, the limit of ten a session, a refused allowance and a failed call, with a stand-in model (`server/tests`, `agents/tests`, `tests/browser/cardanswers.py`) | UNVERIFIED: not tested live. No real model has judged an answer |
| A hosting service | Production start-up on one computer (`server/tests/startup.test.mjs`) | UNVERIFIED: nothing has been deployed (`docs/DEPLOY.md`) |

Also UNVERIFIED: Firefox, Safari itself, a real phone and a screen reader. The browser checks in `tests/browser/` use Chromium, and WebKit for some.

## CI

`.github/workflows/ci.yml` has three jobs: `server`, `client` and `agents`.

- **Database.** The server job installs MongoDB 9.0.9, fixed by version and SHA-256 (`8215560`).
- **Skipped tests.** The server job fails if more than `MAX_SKIPPED: 1` server test is skipped. The one allowed is "the built client is served with the same headers", because that job does not build the client.
- **Memory guard on Linux.** `memory_used` in `agents/extract.py` counts only the reader's own memory (`fa0bd68`). The test `test_the_memory_of_the_process_that_starts_the_reader_is_not_counted` in `agents/tests/test_limits.py` starts the reader from a parent that has held 1.3 GB, under a limit of 1,024 MB. It runs only on Linux, and passed in CI run 23.
- **This branch.** `feat/highlighter-theme` has not been pushed, so CI has not run on it.
- **Latest result on main.** Run 23, commit `a786c99`, 27 December 2026: all three jobs passed.

## Security audits

The general audit of 25 December is `docs/security-audit.md` (S-01 to S-19). Eighteen findings are marked fixed there. Still open: S-13 (registration shows that an address is in use), password reset and address verification from S-06, and the nonce from S-14.

The passes of 27 December, in the order they were merged:

| Pass | Merge | Record |
|---|---|---|
| Limits on reading a file | `8eb472e` | [Limits](security-files.md#limits), [Faults fixed](security-files.md#faults-fixed) |
| Live attack on the production build, on one computer | `700359e` | [Live attack pass](security-audit.md#live-attack-pass) |
| Secrets and supply chain | `e520e2e` | [Secrets and supply chain](security-audit.md#secrets-and-supply-chain) |
| Hostile files, 49 through the local reader | `e7ddfc6` | [Hostile files](security-files.md#hostile-files) |
| An article that failed on every page | `9c7b444` | [The article](security-files.md#an-article-that-failed-on-every-page-2026-12-27) |
| Memory guard on Linux | `c092d68` | [Faults fixed](security-files.md#faults-fixed), last row |

Not covered: hostile files through a running API or to a real model, and fuzzing of the parsers ([Not run](security-files.md#not-run)). That the model ignores orders hidden in a file is UNVERIFIED.
