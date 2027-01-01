# The project brief, line by line

One row for each of the 10 features, 2 user stories and 10 steps of the flow. Status is one of: done; done but not tested live; not built. "Live" means with the real outside service (the model, Google, YouTube or Amazon S3). The dates of the live runs are in `docs/GOALS.md`.
`server/tests/flow.test.mjs` runs the ten steps in order for one learner, with stand-ins for the agents service and the bucket, and checks that every file named here exists.

## Features

| ID | Feature | Code | Test | Status |
|---|---|---|---|---|
| F1 | Google or email login | `server/index.js`, `server/core/security.js`, `client/src/landing/Landing.jsx` | `server/tests/auth.test.mjs`, `server/tests/google.test.mjs` | done but not tested live (email works; no real Google account has signed in) |
| F2 | Upload PDFs, notes or a YouTube link | `server/intake/ingest.js`, `agents/extract.py`, `server/core/safefetch.js` | `server/tests/ingest.test.mjs`, `server/tests/video.test.mjs`, `server/tests/ssrf.test.mjs` | done but not tested live (a PDF was read live; a YouTube link not since its reader was replaced) |
| F3 | Instant summaries and mind-map outlines | `agents/service.py`, `client/src/screens/Learn.jsx`, `client/src/lib/tree.js` | `agents/tests/test_safety.py`, `client/tests/tree.test.js`, `tests/browser/mindmap.py` | done but not tested live (a live summary was made; its mind map was not looked at) |
| F4 | Auto flashcards with spaced repetition | `agents/service.py`, `server/index.js`, `client/src/screens/Session.jsx` | `server/tests/fsrs.test.mjs`, `tests/browser/confidence.py` | done |
| F5 | AI mock tests with explanations | `server/study/exams.js`, `client/src/screens/Test.jsx` | `server/tests/exams.test.mjs`, `server/tests/papers.test.mjs` | done |
| F6 | Exam-date adaptive timetable | `server/study/planner.js`, `server/study/starter.js`, `client/src/screens/Plan.jsx` | `server/tests/planner.test.mjs`, `server/tests/missed.test.mjs` | done |
| F7 | English, Hindi, Telugu | `client/src/lib/i18n.js`, `client/src/lang/hi.js`, `client/src/lang/te.js` | `client/tests/lang.test.js`, `client/tests/i18n.test.js` | done (the Hindi and Telugu wording is UNVERIFIED: no speaker has reviewed it) |
| F8 | Live study rooms (Socket.io) | `server/index.js`, `server/core/roomcodes.js`, `client/src/screens/Rooms.jsx` | `server/tests/roomcodes.test.mjs`, `server/tests/socketlimits.test.mjs`, `scripts/rooms_check.mjs` | done |
| F9 | Weak-topic heatmap and dashboard | `server/study/analyst.js`, `client/src/screens/Progress.jsx` | `server/tests/analyst.test.mjs`, `client/tests/heat.test.js` | done |
| F10 | Flutter app: offline flashcards and daily nudges | none | none | not built (left out by the owner) |

## User stories

| ID | Story | Code | Test | Status |
|---|---|---|---|---|
| U1 | Lecture notes become flashcards, so that revision takes minutes | `server/intake/pipeline.js`, `agents/service.py` | `server/tests/flow.test.mjs`, `server/tests/pipeline.test.mjs` | done (the time that revision takes is UNVERIFIED) |
| U2 | A plan that adapts when I miss a day | `server/study/starter.js`, `server/study/planner.js` | `server/tests/missed.test.mjs`, `server/tests/planroutes.test.mjs` | done |

## The flow

Each step is also the step of the same number in `server/tests/flow.test.mjs`.

| ID | Step | Code | Test | Status |
|---|---|---|---|---|
| S1 | The learner signs in and sets the exam date | `server/index.js` | `server/tests/flow.test.mjs`, `server/tests/examdate.test.mjs` | done |
| S2 | The learner uploads notes or a link | `server/intake/ingest.js` | `server/tests/flow.test.mjs`, `server/tests/video.test.mjs` | done but not tested live (see F2) |
| S3 | Express stores the file and creates a job | `server/index.js`, `server/intake/pipeline.js` | `server/tests/flow.test.mjs`, `server/tests/pipeline.test.mjs` | done |
| S4 | The Summariser extracts key points | `agents/service.py` | `server/tests/flow.test.mjs`, `agents/tests/test_service.py` | done |
| S5 | The Quiz agent builds flashcards | `agents/service.py` | `server/tests/flow.test.mjs`, `agents/tests/test_service.py` | done |
| S6 | Content is saved in MongoDB and S3 | `server/index.js` | `server/tests/flow.test.mjs`, `server/tests/s3path.test.mjs` | done but not tested live (no hosted bucket has been used) |
| S7 | The daily plan is shown | `server/study/starter.js`, `client/src/screens/Today.jsx` | `server/tests/flow.test.mjs`, `tests/browser/today.py` | done |
| S8 | The learner studies and takes a mock test | `server/study/exams.js`, `client/src/screens/Test.jsx` | `server/tests/flow.test.mjs`, `tests/browser/resume.py` | done |
| S9 | The Analyst finds weak topics | `server/study/analyst.js`, `agents/service.py` | `server/tests/flow.test.mjs`, `server/tests/agreed.test.mjs` | done but not tested live (stand-in agents only) |
| S10 | The Planner reschedules | `server/study/agreed.js`, `agents/service.py` | `server/tests/flow.test.mjs`, `server/tests/agreed.test.mjs` | done but not tested live (stand-in agents only) |
