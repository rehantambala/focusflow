# Operations notes

Moved from the README. Read with `docs/CONNECTIONS.md`.

## Putting it online
Set `NODE_ENV=production`. The API then refuses to start unless `JWT_SECRET`, `AGENTS_TOKEN`, `RATE_LIMIT_STORE=mongo` and a `MONGO_URL` that carries a user name and password are all set (the message names what is missing, never a value), and so does the agents service without `AGENTS_TOKEN`. Build the client (`cd client && npm run build`) and the API serves it, with a content security policy, from the same address as `/api`, so no CORS setting is needed.
Start the agents with `python -m uvicorn service:app --host 127.0.0.1 --port 8001` (never on a public address), put the API behind HTTPS, and set `TRUST_PROXY` to the number of proxies in front of it so that rate limits count real visitors.
The rate limits and the duplicate-submit guard are held in the memory of one API process. With more than one process, set `RATE_LIMIT_STORE=mongo` to share the rate limits through MongoDB, and note that the duplicate guard is then backed only by the unique index on results (built at start-up; a warning is logged if it cannot be built because duplicates already exist). Run `cd server && MONGODB_URI=... npm run probe` against your database first: it checks the shared store and the index in a scratch database and removes it afterwards.
Signing in sets an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production); the browser app keeps no sign-in secret in `localStorage`. Scripts may still send `Authorization: Bearer <token>`. Use fresh values for `JWT_SECRET` (32 or more characters) and `AGENTS_TOKEN` (16 or more); production refuses to start with shorter ones.
`PWNED_CHECK=true` refuses passwords that appear in published breaches (five characters of a hash are sent to haveibeenpwned.com). Run `npm audit` in `server` and `client` and `pip-audit -r agents/requirements.txt` before each release.


## Movement between pages
Going forward (to a page further right in the navigation, or into a session, a length choice or a mock test) the new page slides in from the right over the old one, which drifts left and dims. Going back (to a page further left, or out of those) the page you are leaving slides away to the right and the earlier page settles into place from the left. Signing in moves forward and signing out moves back. The browser's Back and Forward buttons follow the same rules and return each page to where it was scrolled. With reduced motion (the system setting, or Settings, Motion) only a short fade is used. It uses the browser's View Transitions API (`client/src/nav.js`); where that is missing the new page eases in from the matching side without the old page leaving.


## Notes
- A session is sized by time (10, 15, 25 or 40 minutes). A recall card asks for an answer and a certainty level first. Marks: right 1, 2 or 3; wrong 0, minus 2 or minus 6. A confident error returns tomorrow and in a week.
- Each plan task carries one reason. A day can be completed, deferred, shortened or skipped; nothing counts what was missed.
- Study rooms share only how many items each member has finished, listed alphabetically.

## Design
Colours and type follow the Topas Print system: cream `#FBFAF4`, oxblood `#7C1820`, crimson `#B21236`, teal `#1D5F61`, amber `#FEB914`; Archivo (expanded), Barlow Condensed and Source Sans 3.
Each screen sits on one ground (Today amber, Plan, Materials and Rooms teal, Progress crimson, the rest cream), and an evening palette replaces all of them after 9 pm unless switched off.
`client/src/tokens.test.js` checks the contrast of every text pair on every ground. Buttons are tickets, links are wavy, lists are ruled; there is no sidebar and no 3D.
The landing page shows one quotation a day (`client/src/quotes.js`, each with a note on how it was checked).
