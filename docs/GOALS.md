# FocusFlow goals

The brief, one row per item. Status is one of: done, built but unconfirmed, partial, not started.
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
| S9 | Analyst finds weak topics | built but unconfirmed | `agents/tests/test_service.py`, `scripts/e2e_live.mjs` (passed with the stand-in model; the real model was not confirmed after this change) | 2026-12-12 |
| S10 | Planner re-schedules | built but unconfirmed | `agents/tests/test_retry.py`, `scripts/e2e_live.mjs` (passed with the stand-in model; the real run stopped at the call limit) | 2026-12-12 |
| F1 | Google or email login | built but unconfirmed | `server/tests/google.test.mjs` (stand-in certificates; no real Google sign-in), `server/tests/http.test.mjs` | 2026-12-12 |
| F2 | Upload PDFs, notes or a YouTube link | built but unconfirmed | `server/tests/http.test.mjs` (refusals); YouTube has no automated test | 2026-12-12 |
| F3 | Instant summaries and mind-map outlines | built but unconfirmed | `agents/tests/test_safety.py` (outline data only); the drawn mind map is UNVERIFIED | 2026-12-12 |
| F4 | Auto flashcards with spaced repetition | done | `server/tests/fsrs.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| F5 | AI mock tests with explanations | done | `server/tests/exams.test.mjs`, `scripts/e2e_live.mjs` | 2026-12-12 |
| F6 | Exam-date adaptive timetable | done | `server/tests/planner.test.mjs`, `server/tests/syllabus.test.mjs`, `scripts/e2e_live.mjs`; the app does not yet show the feasibility report | 2026-12-12 |
| F7 | English, Hindi, Telugu | partial | `client/src/i18n.test.js` (interface keys only); model output in Hindi and Telugu is UNVERIFIED | 2026-12-12 |
| F8 | Live study rooms (Socket.io) | built but unconfirmed | `server/tests/http.test.mjs` (sign-in and size limits); two learners together not re-run | 2026-12-12 |
| F9 | Weak-topic heatmap and dashboard | built but unconfirmed | `server/tests/confidence.test.mjs` (figures only); the drawn heatmap is UNVERIFIED | 2026-12-12 |
| F10 | Flutter offline flashcards and daily nudges | not started | UNVERIFIED (no code) | 2026-12-12 |
| U1 | Lecture notes become flashcards so revision takes minutes | built but unconfirmed | `scripts/e2e_live.mjs` shows notes becoming cards; the time taken to revise is UNVERIFIED | 2026-12-12 |
| U2 | A plan that adapts when I miss a day | partial | `server/tests/planner.test.mjs`, `server/tests/planroutes.test.mjs` (back end only: the app cannot yet create this plan) | 2026-12-12 |
