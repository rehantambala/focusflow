# What the public pages say, and the code that proves it

One line for each statement on the public pages. A change to the code named here means the sentence must be read again.
`client/tests/claims.test.js` compares the numbers with the server, and checks that every section of every page is listed here.
OWNER means `client/src/lib/owner.js`: a fact the owner gave, which code cannot prove.

## Privacy

| Section | Statement | Proof |
|---|---|---|
| short | Keeps the email address, notes and answers | `server/index.js`: `userSchema`, `Deck`, `Material`, `Attempt` |
| short | No advertising and no analytics service | `client/package.json`, `client/index.html` and the content security policy in `server/index.js` name none; telemetry is turned off in `agents/` |
| short, who, where | Amazon Web Services holds the app and the search index, Amazon S3 the files, Atlas the rest | OWNER |
| kept | Email, one-way hash, Google name and number | `server/index.js`: `userSchema`, `POST /api/auth/google` |
| kept | The acceptance, its version and time | `server/index.js`: `acceptance`, `POST /api/auth/register`, `POST /api/auth/google`, `POST /api/me/accept` |
| kept | Files, text, video addresses, summaries, cards, questions | `server/index.js`: `Deck`, `Material`, `Passage` |
| kept | Exam, date, language, time zone, plan, chapters, preferences | `server/index.js`: `userSchema`, `PATCH /api/me` |
| kept | Answers, certainty, scores, study times, mistake book, reports, the look back on a day | `server/index.js`: `Attempt`, `Result`, `Score`, `Study`, `Mistake`, `Report` |
| kept | A record of each request, and a count under a code made from the email address | `server/index.js`: `AgentCall`, `Allowance`, `accountKey` |
| kept | Network address and typed email beside a count of attempts | `server/index.js`: the limiters; `server/core/ratestore.js` |
| who | What Gemini receives, and that the weak topics go after a mock test or when asked | `agents/service.py`, `agents/gemini.py`; `client/src/ui/Explain.jsx`; the callers in `server/index.js` and `server/intake/pipeline.js` |
| who | YouTube is asked by the server | `agents/extract.py` |
| who | The Google button loads from Google on the first page | `client/src/landing/Landing.jsx` |
| who | No name or email address is added to what Gemini receives | the bodies sent by `agent()` in `server/index.js` |
| long | Kept until deleted; an unused account stays | no job in `server/` removes accounts |
| long | Deleting an upload removes its file, text, cards and answers | `server/index.js`: `answersToDrop`, `DELETE /api/decks/:id` |
| long | 90 days | `server/index.js`: `agentCallSchema`, `cardCheckSchema` |
| long | 48 hours, also after deletion | `server/index.js`: `allowanceSchema`; `DELETE /api/me` leaves it |
| long | About an hour for attempts | `server/index.js`: the limiters, at most 60 minutes; `server/core/ratestore.js` |
| long | A backup keeps what it held | `scripts/backup.mjs` |
| rooms | Name, number finished and messages are seen; messages are not stored | `server/index.js`: the socket handlers |
| cookies | One cookie, seven days, 30 at the latest | `server/index.js`: `COOKIE_OPTIONS`, `WEEK`, `SESSION_MAX` |
| cookies | Profile, display settings, unfinished session or test; cleared on deletion | `client/src/lib/api.js`, `client/src/screens/Settings.jsx` |
| choices | What the download holds | `server/index.js`: `GET /api/me/export` |
| choices | What deletion removes, and what it asks for | `server/index.js`: `DELETE /api/me` |
| age, contact | 18 or over; who runs it; the address | OWNER |
| changes | No email is sent | no mail library in `server/package.json` |

## Security

| Section | Statement | Proof |
|---|---|---|
| passwords | bcrypt, eight characters, common passwords refused | `server/core/security.js`; `server/index.js`: `POST /api/auth/register` |
| passwords | Eight wrong attempts, 15 minutes | `server/index.js`: the sign-in limiter |
| sessions | Scripts cannot read the cookie; other websites are refused | `server/index.js`: `COOKIE_OPTIONS`, the origin check |
| sessions | Signing out ends every device; 30 days at most | `server/index.js`: `tokenVersion`, `SESSION_MAX` |
| uploads | Checked by contents, 50 MB, 300 pages, a process of its own | `server/intake/ingest.js`, `agents/extract.py` |
| files | No public address; each request is checked against the account | `server/index.js`: `guard`; `server/tests/access.test.mjs` |
| limits | Sign-ins, accounts, uploads, model requests, room messages | `server/index.js`: the limiters, `Allowance`, the socket handlers |
| missing | No reset, second step, address check, virus scan or encryption of its own | absent from `server/` and `agents/` |
| report | The address for a fault | OWNER; `client/public/.well-known/security.txt` |

## The landing page

| Part | Statement | Proof |
|---|---|---|
| Where study goes wrong | What FocusFlow does about each | as About, below; the steps of `client/src/landing/story.js` |
| Where your notes go | Gemini, the hosts of the files and the database, download and deletion | the same sentences as Privacy, above |
| hero | The exams named | `server/index.js`: `OPEN_EXAMS`, through `client/src/lib/openexams.js` |

## Terms

Terms are rules that the owner sets. Only what they say about the product needs proof.

| Section | Statement | Proof |
|---|---|---|
| who, contact | 18 or over; who runs it | OWNER |
| account | One address for each account | `server/index.js`: `userSchema`, unique email |
| yours | What is done with the material | `server/index.js`, `agents/service.py`: no other use of an upload |
| upload | A rule for the reader | no claim about the code |
| fair | A daily limit, and limits on uploads | `server/index.js`: `Allowance`, `uploadLimit` |
| wrong | A model writes the material; a reported question is left out | `agents/service.py`; `server/index.js`: `POST /api/report` and `hidden` |
| marks | No promise | no claim about the code |
| ending | Delete in Settings | `client/src/screens/Settings.jsx`; `DELETE /api/me` |
| changes | The date is the version | `shared/notice.js` |

## About

| Section | Statement | Proof |
|---|---|---|
| problem | What FocusFlow does about each part | `agents/service.py`; `client/src/screens/`; `server/study/tallies.js`, `server/study/paper.js` |
| who, contact | Who made and runs it; the address | OWNER |
| how | The ten steps | `client/src/landing/story.js`, the same list as the landing page |
| not | Rules, not a model, choose the questions | `server/study/` holds no call to a model |
| not | A model may order weak topics for seven days; the app checks it and keeps the minutes, the free days and the exam date | `server/study/agreed.js`; `server/index.js`: `POST /api/plan/explain`; `server/tests/agreed.test.mjs` |
| not | No ranking | `server/index.js`: room members are in alphabetical order |
| not | No email, no advertising | `server/package.json`, `client/index.html` |

## Help

| Section | Statement | Proof |
|---|---|---|
| plan | Fixed rules; made again when a day is missed | `server/study/planner.js`, `starter.js`; `server/tests/missed.test.mjs` |
| plan | Two requests, up to five topics, seven days, checked before use, and who decided what | `agents/service.py`: `POST /explain-plan`; `server/study/agreed.js`; `client/src/ui/Explain.jsx` |
| exams | The list | `server/index.js`: `OPEN_EXAMS`, `GET /api/auth/exams` |
| made | How questions are made and chosen | `client/src/lib/made.js`; `server/study/order.js`, `paper.js`, `cards.js` |
| exams | The exam sets marking, kinds and time | `server/study/exams.js` |
| marks | The marks for each certainty | `client/src/lib/session.js`: `MARKS`; the test compares them with `server/study/exams.js` |
| marks | A mock test uses the exam's rules, or the same marks where there is no pattern | `server/study/exams.js`: `ruleFor` |
| limit | What uses a request; the count on Materials; a file waits | `server/index.js`: `Allowance`, `pausedUntil`; `client/src/screens/Materials.jsx` |
| wrong | Reporting, and the way back | `server/index.js`: `POST /api/report`, `DELETE /api/reports/:id` |
| file | The reason is shown; 50 MB and 300 pages; passwords; captions | `server/intake/ingest.js`, `agents/extract.py` |
| password | No reset; only a hash; the download while signed in | no such route in `server/index.js`; `GET /api/me/export` |
| delete | What deletion removes | `DELETE /api/me` |
| contact | The address | OWNER |
