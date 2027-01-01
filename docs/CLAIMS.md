# What the public pages say, and the code that proves it

One line for each statement on the public pages. A change to the code named here means the sentence must be read again.
`client/tests/claims.test.js` compares the numbers with the server, and checks that every section of every page is listed here.
OWNER means `client/src/lib/owner.js`: a fact the owner gave, which code cannot prove.

## Privacy

| Section | Statement | Proof |
|---|---|---|
| short | Keeps the email address, notes and answers | `server/index.js`: `userSchema`, `Deck`, `Material`, `Attempt` |
| short | No advertising and no analytics service | `client/package.json`, `client/index.html` and the content security policy in `server/index.js` name none; telemetry is turned off in `agents/` |
| short, who, where | Azure holds the app and files, Atlas the rest | OWNER |
| kept | Email, one-way hash, Google name and number | `server/index.js`: `userSchema`, `POST /api/auth/google` |
| kept | Files, text, video addresses, summaries, cards, questions | `server/index.js`: `Deck`, `Material`, `Passage` |
| kept | Exam, date, language, time zone, plan, chapters, preferences | `server/index.js`: `userSchema`, `PATCH /api/me` |
| kept | Answers, certainty, scores, study times, mistake book, reports, the look back on a day | `server/index.js`: `Attempt`, `Result`, `Score`, `Study`, `Mistake`, `Report` |
| kept | A record of each request, and a count under a code made from the email address | `server/index.js`: `AgentCall`, `Allowance`, `accountKey` |
| kept | Network address and typed email beside a count of attempts | `server/index.js`: the limiters; `server/core/ratestore.js` |
| who | What Gemini receives | `agents/service.py`, `agents/gemini.py`; the callers in `server/index.js` and `server/intake/pipeline.js` |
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
