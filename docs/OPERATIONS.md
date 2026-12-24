# Operations notes

Moved from the README. Read with `docs/CONNECTIONS.md`.

## Putting it online
Set `NODE_ENV=production`. The API then refuses to start unless `JWT_SECRET`, `AGENTS_TOKEN`, `RATE_LIMIT_STORE=mongo`, `TRUST_PROXY` and a `MONGO_URL` that carries a user name and password are all set (the message names what is missing, never a value), and so does the agents service without `AGENTS_TOKEN`. Build the client (`cd client && npm run build`) and the API serves it, with a content security policy, from the same address as `/api`, so no CORS setting is needed.
Start the agents with `python -m uvicorn service:app --host 127.0.0.1 --port 8001` (never on a public address), put the API behind HTTPS, and set `TRUST_PROXY` to the number of proxies in front of it (production refuses to start without it; see below).
The rate limits and the duplicate-submit guard are held in the memory of one API process. With more than one process, set `RATE_LIMIT_STORE=mongo` to share the rate limits through MongoDB, and note that the duplicate guard is then backed only by the unique index on results (built at start-up; a warning is logged if it cannot be built because duplicates already exist). Run `cd server && MONGODB_URI=... npm run probe` against your database first: it checks the shared store and the index in a scratch database and removes it afterwards.
Signing in sets an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production); the browser app keeps no sign-in secret in `localStorage`. Scripts may still send `Authorization: Bearer <token>`. Use fresh values for `JWT_SECRET` (32 or more characters) and `AGENTS_TOKEN` (16 or more); production refuses to start with shorter ones.
`PWNED_CHECK=true` refuses passwords that appear in published breaches (five characters of a hash are sent to haveibeenpwned.com). Run `npm audit` in `server` and `client` and `pip-audit -r agents/requirements.txt` before each release.


## One API process
Run the API as one process. Study rooms, invite codes, the shared timers, open sockets and the duplicate-submit guard are held in the memory of the process that made them. A second process would not know a code made on the first, would keep a signed-out person's open connection until the sign-in expires, and would count submits on its own. The unique index on results and `RATE_LIMIT_STORE=mongo` hold across processes; nothing else does yet. Restart the one process and every open room and code is lost.

## TRUST_PROXY
Production refuses to start unless `TRUST_PROXY` is a whole number of 1 or more (the message names the setting and never its value). It is the number of proxies between the internet and the API that add an address to `X-Forwarded-For`. Count every hop that is yours or your host's: a CDN counts, a load balancer counts, nginx on the same machine counts. A host that runs the API directly on the internet has none, and should put one in front of it, because production needs a value of 1 or more.
- Too low: every visitor appears with the proxy's address, so one person's failed sign-ins and uploads count against everyone.
- Too high: the API trusts an address the visitor wrote, so a visitor can choose a new address on every request and the per-address limits stop working.
- Check, with two requests from one machine and a made-up address in the header each time: `curl -si -X POST https://HOST/api/auth/login -H 'content-type: application/json' -H 'X-Forwarded-For: 203.0.113.1' -d '{"email":"qa@example.com","password":"x"}'`, then the same with `203.0.113.2`. Read the `RateLimit` header of each. If the second request shows one fewer left than the first, the forged address is ignored and the number is right. If the second request shows the full allowance again, the number is too high by one. A single request cannot show this, because the API has no page that returns the address it saw. UNVERIFIED: this check has not been run against a real proxy.

## S3 checklist
The API never sets an ACL, never makes a presigned link and reads every file itself. It assumes a private bucket and does not check one. Before the first upload:
- Block Public Access is on for the bucket, and for the account.
- ACLs are disabled (bucket owner enforced), so no object can be made public one by one.
- Default encryption is on (SSE-S3 or a key of yours).
- The bucket policy grants nothing to `*` or to any account outside yours.
- The API's own credentials may only list, get, put and delete in this bucket and nowhere else.
- Check once from outside: an unsigned request for a known object key returns 403.

## Movement between pages
The page you are leaving fades out in 180 ms and the new one fades in over 280 ms. Going into something started from a main page (a length choice, a mock test, a session) both also move 16 px to the left; coming out they move 16 px to the right. Moving among the main pages, signing in and signing out have no direction and only fade. The header and the phone's tab bar stay where they are. The browser's Back and Forward buttons follow the same rules and return each page to where it was scrolled, and focus moves to the main area. With reduced motion (the system setting, or Settings, Motion) the whole screen fades in 180 ms and nothing moves. It uses the browser's View Transitions API (`client/src/lib/nav.js`); where that is missing the main area of the new page fades in.


## Notes
- A session is sized by time (10, 15, 25 or 40 minutes). A recall card asks for an answer and a certainty level first. Marks: right 1, 2 or 3; wrong 0, minus 2 or minus 6. A confident error returns tomorrow and in a week.
- Each plan task carries one reason. A day can be completed, deferred, shortened or skipped; nothing counts what was missed.
- Study rooms share only how many items each member has finished, listed alphabetically.

## Design
Colours and type follow the Topas Print system: cream `#FBFAF4`, oxblood `#7C1820`, crimson `#B21236`, teal `#1D5F61`, amber `#FEB914`; Archivo (expanded), Barlow Condensed and Source Sans 3.
Each screen sits on one ground (Today amber, Plan, Materials and Rooms teal, Progress crimson, the rest cream), and an evening palette replaces all of them after 9 pm unless switched off.
`client/tests/tokens.test.js` checks the contrast of every text pair on every ground. Buttons are tickets, links are wavy, lists are ruled; there is no sidebar and no 3D.
The landing page shows one quotation a day (`client/src/landing/quotes.js`, each with a note on how it was checked).
