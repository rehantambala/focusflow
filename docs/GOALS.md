# FocusFlow goals

The brief, one row per item. Status is one of: done, built but unconfirmed, partial, deferred, not started.
`node scripts/goals.mjs` runs the unit tests named in the Proof column. Scripts that need a running stack or a browser are listed as evidence but are not run by it.
A row with no proof is marked UNVERIFIED. Stand-in tests show that the code behaves; they do not show what the real model writes.

| ID | Item | Status | Proof | Checked |
|---|---|---|---|---|
| S1 | Sign in and set exam date | done | `server/tests/http.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| S2 | Upload notes or a link | done | `server/tests/http.test.mjs`, `scripts/e2e_live.mjs` (PDF); the YouTube link was tried once by hand | 2026-12-12 |
| S3 | Express stores the file and creates a job | done | `scripts/e2e_live.mjs`, `server/tests/e2e_s3.mjs` | 2026-12-12 |
| S4 | Summariser extracts key points | done | `agents/tests/test_service.py`, `scripts/e2e_live.mjs` | 2026-12-12 |
| S5 | Quiz agent builds flashcards | done | `agents/tests/test_service.py`, `scripts/e2e_live.mjs` | 2026-12-12 |
| S6 | Content saved in MongoDB and S3 | built but unconfirmed | `server/tests/e2e_s3.mjs` (MinIO only; no hosted S3 service tried) | 2026-12-12 |
| S7 | Daily plan shown | done | `server/tests/planday.test.mjs`, `server/tests/planroutes.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| S8 | Study and take a mock test | done | `server/tests/exams.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| S9 | Analyst finds weak topics | done | `server/tests/analyst.test.mjs`, `scripts/e2e_live.mjs` (live, 12 December; the Analyst is now code and makes no model call) | 2026-12-12 |
| S10 | Planner re-schedules | done | `server/tests/planner.test.mjs`, `server/tests/planroutes.test.mjs`, `scripts/e2e_live.mjs` (live, 12 December; the planner is code) | 2026-12-12 |
| F1 | Google or email login | built but unconfirmed | `server/tests/google.test.mjs` (stand-in certificates; no real Google sign-in), `server/tests/http.test.mjs` | 2026-12-12 |
| F2 | Upload PDFs, notes or a YouTube link | built but unconfirmed | `server/tests/http.test.mjs` (refusals); YouTube has no automated test | 2026-12-12 |
| F3 | Instant summaries and mind-map outlines | built but unconfirmed | `agents/tests/test_safety.py`, `client/tests/tree.test.js` (tree of at most 3 levels and 40 topics, collapsible; not seen with the real model or in a browser) | 2026-12-12 |
| F4 | Auto flashcards with spaced repetition | done | `server/tests/fsrs.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| F5 | AI mock tests with explanations | done | `server/tests/exams.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| F6 | Exam-date adaptive timetable | done | `server/tests/planner.test.mjs`, `server/tests/syllabus.test.mjs`, `tests/browser/studyplan.py`, `scripts/e2e_live.mjs` | 2026-12-12 |
| F7 | English, Hindi, Telugu | partial | `client/tests/i18n.test.js` (interface keys only, part of the interface); one live digest call each in Hindi and Telugu wrote in the right script; quality not judged by a reader | 2026-12-13 |
| F8 | Live study rooms (Socket.io): presence, counts, short messages, shared timer | built but unconfirmed | `scripts/rooms_check.mjs` against a running API (two accounts, 40-person cap, message limit), `server/tests/http.test.mjs`; the room screen has not been seen with two people | 2026-12-13 |
| F9 | Weak-topic heatmap and dashboard | done | `server/tests/analyst.test.mjs`, `client/tests/heat.test.js`, `tests/browser/studyplan.py` (Chromium, 390 px, both themes) | 2026-12-12 |
| F10 | Flutter offline flashcards and daily nudges | deferred | UNVERIFIED (no code; deferred by the owner) | 2026-12-12 |
| U1 | Lecture notes become flashcards so revision takes minutes | built but unconfirmed | `scripts/e2e_live.mjs` shows notes becoming cards; the time taken to revise is UNVERIFIED | 2026-12-12 |
| U2 | A plan that adapts when I miss a day | done | `server/tests/planner.test.mjs`, `server/tests/planroutes.test.mjs`, `tests/browser/studyplan.py`; a real missed day was simulated in tests, not lived through | 2026-12-12 |
| X1 | Explain my plan: a two-turn AutoGen exchange on request | built but unconfirmed | `agents/tests/test_service.py`, `server/tests/planroutes.test.mjs` (stand-in model; not run with the real model or seen in a browser) | 2026-12-12 |
| X2 | Lecture files up to 50 MB: PDF, DOCX, PPTX, text, pictures; scanned pages read by the model; chapter choice above the call limit | built but unconfirmed | `agents/tests/test_extract.py`, `server/tests/ingest.test.mjs` (stand-in model; one live 2-call reading check; upload screen not seen in a browser) | 2026-12-12 |
| X3 | Each card and question points to its page and a quoted span; formulas set with KaTeX; model and note text sanitised | built but unconfirmed | `server/tests/evidence.test.mjs`, `client/tests/rich.test.js` (stand-in model; not yet seen with real model quotes or in a browser) | 2026-12-12 |
| X4 | Multiple-select and numerical questions by exam, checked by a second model call | built but unconfirmed | `agents/tests/test_safety.py`, `agents/tests/test_edges.py`, `client/tests/session.test.js` (stand-in model; not run with the real model or seen in a browser) | 2026-12-12 |
| X5 | Learning techniques: mistake tags, interleaved review, recall first, prequestions, question reports | built but unconfirmed | `server/tests/order.test.mjs`, `server/tests/edges.test.mjs`, `client/tests/session.test.js`; the screens have not been seen in a browser | 2026-12-12 |
| X6 | NEET marking preset (+4, -1, 0; 180 questions), marked provisional in the app. No NEET syllabus file | built but unconfirmed | `server/tests/exams.test.mjs`. The figures are the owner's statement of the 2026 pattern: UNVERIFIED against an official bulletin. A web search on 2026-12-12 found no 2027 bulletin | 2026-12-12 |
| X7 | Daily quotation with the author's portrait | built but unconfirmed | `client/tests/quotes.test.js`, `client/tests/portrait.test.js`, `tests/browser/quote.py` (stand-in images; no real portrait supplied yet) | 2026-12-12 |
| X8 | Motion system and signature moments | built but unconfirmed | `client/tests/fx.test.js`, `tests/browser/motion.py` (long tasks up to 66 ms at 4x throttle; not judged by eye or on a real phone) | 2026-12-13 |
| X9 | Hindi and Telugu explanations | built but unconfirmed | One live call each on 2026-12-13 (script and glyphs checked, `docs/STATUS.md`); wording not reviewed by a speaker | 2026-12-13 |
