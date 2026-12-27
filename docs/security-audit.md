# Security audit

Date: 25 December 2026. Commit audited: `830b6e5` (main). No source file, dependency or setting was changed.

Counts: critical 0, high 2, medium 10, low 7.

## Summary

| ID | Severity | Area | Where | Fault | Fix | Effort |
|---|---|---|---|---|---|---|
| S-01 | High | 3, 12 | `server/index.js:1263` | One malformed socket event from any signed-in account stops the whole API process | Check that `room` is a string in every handler; wrap the handlers | S |
| S-02 | High | 6 | `server/index.js:255`, `:912` | The model-call allowance can be passed by parallel requests, and is reset by deleting the account and registering again; there is no total cap | Reserve calls before sending; add a daily cap for the whole service | M |
| S-03 | Medium | 4 | `server/index.js:1031` | A topic named `__proto__` changes `Object.prototype` for every user until a restart | Use a `Map` or `Object.create(null)` | S |
| S-04 | Medium | 1 | `server/index.js:169` | The session token is also returned in the JSON body, including by `PATCH /api/me` | Return it only to callers that ask for a bearer token | S |
| S-05 | Medium | 1 | `server/index.js:182` | A sign-in in weekly use is renewed for ever | Refuse a session whose `st` is older than a fixed limit | S |
| S-06 | Medium | 1 | `server/index.js` (no such route) | No password change or reset, and addresses are not verified | Add a password change now; decide on email | M to L |
| S-07 | Medium | 3 | `server/index.js:1248`, `:1264` | Socket limits are per connection, connections are not limited, and progress events have no limit | Count per account; cap connections | S |
| S-08 | Medium | 5, 12 | `server/index.js:779` | Up to 50 MB for each upload is held in memory before the "two files at once" check | Take the slot before multer runs, or store to disk | M |
| S-09 | Medium | 12 | `server/index.js:138`, `:1002`, `:1030` | Stored answers have no per-account cap, and several routes load all of them | Cap rows; aggregate in the database | M |
| S-10 | Medium | 9 | `server/index.js:87` to `:119` | Six collections have no index on the user | Add the indexes | S |
| S-11 | Medium | 8, 11 | `server/index.js:1294` | The API listens on every network interface | Add a bind address, `127.0.0.1` by default | S |
| S-12 | Medium | 6 | `agents/service.py:7` | CrewAI telemetry is not switched off in the service or its tests | Set both variables before CrewAI is imported | S |
| S-13 | Low | 1 | `server/index.js:385` | Registration reveals that an address has an account | Needs email; see Decisions | L |
| S-14 | Low | 1 | `server/index.js:394` to `:397` | Google accounts are matched by address, not by Google's fixed id, and no nonce is used | Store and match `sub`; add a nonce | M |
| S-15 | Low | Redesign | `server/index.js:1115` | The redo result is a boolean from the browser, and an entry can be cleared before it is due | Send the answer and mark it on the server | M |
| S-16 | Low | 4, 12 | `server/index.js:1154`, `:1141` | An unchecked `at` value and an unlimited list of ratings are stored on the account | Validate `at`; cap the merged list | S |
| S-17 | Low | Dependencies | `agents/requirements.txt`, `.github/workflows/ci.yml` | Python packages are not locked; CI actions are pinned by tag | Add a lock file with hashes; pin by commit | S |
| S-18 | Low | 12 | `agents/service.py:267` | One account can occupy both file-reading slots (Unconfirmed) | One reading slot for each account | S |
| S-19 | Low | 9 | `server/index.js:443` | The data export leaves out the original files and the call records, and does not say so | Include them, or say so in the file | S |

Severity follows the rules set for this audit. They do not name loss of service: S-01 is placed at high by judgement, because one free account can stop the service for everyone.

## How it was checked

- Read in full: `server/index.js`, `server/core/`, `server/intake/`, `agents/service.py`, `agents/extract.py`, `agents/safety.py`, `agents/gemini.py`, `agents/retry.py`. Read in part: `server/study/`, `client/src`, `scripts/`, `agents/tagger.py`, `agents/cascade.py`.
- "Confirmed" means that the project's own code was run with a throwaway `mongod` on a separate port and accounts at `example.com`. The running development stack and its database were not used. The one-step commands below are equivalents of those probes and were not each run as written, except where stated.
- Project tests run one file at a time, all passing: server `security`, `access`, `http`, `google`, `roomcodes`, `notebook`, `today`, `ingest`, `startup` (144 tests); agents `test_injection`, `test_safety`, `test_extract` (35 tests).
- `npm audit --omit=dev`: 0 vulnerabilities in `client` and `server`. The root has no dependencies and no lock file, so `npm audit` stops there with ENOLOCK.
- `pip-audit` and `gitleaks` are not installed. Nothing was installed. Git history was searched with `git log --all -p` and `rg` instead.

For the commands below, `$T` is a token for a test account:

```
T=$(curl -s localhost:4000/api/auth/register -H 'content-type: application/json' -d '{"email":"qa-audit@example.com","password":"river-lantern-47"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
export T
```

## Findings

### S-01 High: one socket event stops the API

Status: fixed in 8d40b75

`server/index.js:1263` (also `:1264`, `:1267`, `:1270`)

```js
s.on("room:leave", room => leave(s, String(room)));
```

`String()` throws for an object such as `{"toString": null}`. The error is raised inside a socket handler, outside Express, and there is a handler for `unhandledRejection` but none for this, so Node ends the process. The sender needs only an account: no room, code or ticket. Open rooms, codes and running uploads stop with it.

Confirmed: the process exited with code 1 and `TypeError: Cannot convert object to primitive value`.

Confirm on localhost (this stops the API): `cd server && node -e 'const s=require("socket.io-client").io("http://localhost:4000",{auth:{token:process.env.T}});s.on("connect",()=>s.emit("room:leave",{toString:null}))'`

Fix: return at once in each handler unless `typeof room === "string"`, and check `p.done` and `p.total` as numbers in `room:progress`. Register handlers through one wrapper that catches and logs any error, and run the API under a supervisor that restarts it.

### S-02 High: the model allowance can be passed, and there is no total cap

Status: fixed in cb58b20

`server/index.js:255`

```js
if (!free) { const a = await allowance(uid);
  if (a.used >= a.total || a.tried >= a.attempts) {
```

The limit is enforced on the server, but in three ways it does not bound the cost:

1. Calls are counted only after they finish, so parallel requests all pass the check. Confirmed: with an allowance of 1 call a day, 10 simultaneous `POST /api/decks/:id/refile` requests sent 10 model calls.
2. The count is held in the account's own `AgentCall` rows, which account deletion removes. Confirmed: an account with 0 calls left was deleted and registered again with the same address, and had 60.
3. Addresses are not verified and registration allows 20 accounts an hour from one address, so one address could open 1,200 calls an hour on paper (20 x 60). Other limits (uploads per address, two calls at once in the agents queue) lower what can really be spent; the true figure was not measured. No daily limit for the whole service is on by default: `AGENTS_LIVE_CALL_LIMIT` is unset and counts for one process only.

`POST /api/decks/:id/refile` calls the model but has neither the hourly limit nor the per-address limit that the other model routes have.

Confirm on localhost: use up the allowance of a test account, delete it, register the same address, and compare `GET /api/allowance`.

Fix: reserve calls with one atomic update of a per-day counter before sending, and correct it afterwards; key a copy of the counter by a hash of the address so that it outlives the account for the day. Add a daily cap for the whole service, and give `refile` the limits of the other model routes.

### S-03 Medium: prototype pollution through a topic name

Status: fixed in 5bf4661

`server/index.js:1031`

```js
rows.forEach(x => { const o = (by[x.topic] = by[x.topic] || { topic: x.topic, correct: 0, ...
o.correct += x.correct; o.total += x.total; ...
```

`by` is a plain object and `topic` comes from the browser. For `__proto__`, `o` is `Object.prototype` itself, so four properties (`correct`, `total`, `confidentWrong`, `last`) are added to every object in the process.

Confirmed: after one `POST /api/results` and one `GET /api/progress`, `Object.keys(Object.prototype)` was `["correct","total","confidentWrong","last"]`. The caller's own request answered 500. Eleven requests by another account still answered normally, so harm to others was not shown. The names are fixed and the values are not chosen by the attacker, so it is rated medium. `readAnswers` (`:158`) uses the same pattern.

Confirm on localhost: `curl -s localhost:4000/api/results -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{"attempt":"p","topics":[{"topic":"__proto__","total":5,"correct":5}]}'; curl -si localhost:4000/api/progress -H "authorization: Bearer $T" | head -1` answers 500. Restart the API afterwards.

Fix: build both tables with `new Map()`, as `analyst.js` already does. Refuse the names `__proto__`, `constructor` and `prototype` in `cleanTopics` and `cleanAnswers` as a second barrier.

### S-04 Medium: the session token is readable by scripts

Status: fixed in cd7bf0c

`server/index.js:169`

```js
res.cookie(COOKIE, t, { ...COOKIE_OPTIONS, maxAge: WEEK * 1000 }); return { token: t, user: profile(u) };
```

Registration, both sign-ins and `PATCH /api/me` return the token in the body as well as in the HttpOnly cookie. The client does not use it. A script injected into the page could send an empty `PATCH /api/me` and take away a token that works elsewhere for seven days, which HttpOnly is meant to prevent. No script injection was found.

Confirmed for registration and `PATCH /api/me`.

Confirm on localhost: `curl -s -X PATCH localhost:4000/api/me -H "authorization: Bearer $T" -H 'content-type: application/json' -d '{}'` shows `token`.

Fix: leave `token` out of the body unless the caller asks for it with a header that only the scripts send, and never return it from `PATCH /api/me`. Update `scripts/smoke_live.mjs` and the tests that read it.

### S-05 Medium: a sign-in never has to end

Status: fixed in b9f8b6f

`server/index.js:182`

```js
if (now_s() - w.iat > 86400) { const t = sign(w.uid, w.v, w.st); if (req.viaCookie) res.cookie(COOKIE, t, ...
```

Each token lasts seven days and is renewed when a day old. The time of the first sign-in (`st`) is carried along but is checked only for account deletion, so a stolen token used once a week works until the owner signs out.

Confirmed: a valid token with `st` set to 1970 was accepted and renewed.

Confirm on localhost: sign a token with the local test secret, `st: 1` and an `iat` two days old, then call `GET /api/me`; the answer carries `x-token`.

Fix: in `who()`, refuse a session whose `st` is older than a chosen limit, for example 30 days. Apply the same limit to socket connections, which already use `who()`.

### S-06 Medium: no password change, reset or verified address

Status: fixed in 2fa4d88 (password change only; reset and address verification are still open)

`server/index.js`: the list of 53 routes holds no such route. `docs/DEPLOY.md` step 12 already notes that there is no reset.

A person whose password is known to someone else can sign out all devices but cannot change the password. A forgotten password loses the account, and an address can be registered by someone who does not own it (Google sign-in by the owner later removes that password, `:398`).

Confirm on localhost: `grep -n 'app\.\(post\|patch\|put\)("/api/auth' server/index.js` lists register, login, google and logout only.

Fix: add a password change that asks for the present password, raises `tokenVersion` and closes sockets. Verification and reset need an email service; if added, use single-use tokens, stored hashed, valid for about 30 minutes.

### S-07 Medium: room limits are per connection

Status: fixed in 81cf102

`server/index.js:1248`, `:1264`

```js
const within = s => { const now = Date.now(); s.sent = (s.sent || []).filter(t => now - t < BURST_MS); ...
s.on("room:progress", (room, p) => { if (!alive(s)) return; room = String(room); ...
```

The limit of 8 events in 10 seconds belongs to a connection, and connections per account are not limited. `room:progress` has no limit and each event is sent to the whole room. A ticket can be used many times within its minute. `maxHttpBufferSize` is the library default of 1 MB, although a message is cut to 200 characters.

Confirmed: one account held 41 connections and filled a 40-person room, so another account got 404 on joining; 500 progress events from one connection were sent on 500 times; 72 messages arrived in one burst over ten connections.

Confirm on localhost: open the same room in three tabs of one account and send 8 messages from each within ten seconds; all 24 arrive.

Fix: keep the counters by user id, cap connections at about 5 for each account, and count one account once in a room. Put `room:progress` under a limit and set `maxHttpBufferSize` to about 10 kB.

### S-08 Medium: uploads are held in memory before the limit on parallel files

Status: fixed in 5ffeb49

`server/index.js:779`, `:792`

```js
app.post("/api/upload", uploadByIp, guard, uploadLimit, upload.single("file"), async (q, r) => {
if (Math.max(stored, working.get(q.uid) || 0) >= MAX_BUSY) return r.status(429)...
```

Multer keeps the whole file in memory and runs before the check for two files at once. One account may send 15 files an hour, all at the same moment, so about 750 MB can be held.

Confirmed: 10 refused uploads of 45 MB raised memory from 236 MB to 2,142 MB. The sender ran in the same process, so the server's own share is lower than that.

Confirm on localhost: send ten 45 MB files at once with `curl` and watch the API process in Activity Monitor.

Fix: take the account's slot, and a slot from a small total, before multer runs, and release it on refusal. Storing to a temporary file would remove most of the memory use.

### S-09 Medium: stored answers grow without limit and are read whole

`server/index.js:1002`, `:158`, `:1030`

```js
if (attempt && await Result.exists({ user: uid, attempt })) return "duplicate";
const readAnswers = async uid => { const rows = await Attempt.find({ user: uid }).lean(), ...
```

An attempt id is chosen by the browser and may be left out. Each request may add 200 answers and 50 topic rows, and the general limit is 900 requests in 15 minutes: up to 180,000 answers in that time from one account. `GET /api/progress`, `/api/calibration`, `/api/analysis`, `/api/mistakes/topics`, `/api/me/export`, `POST /api/test/submit` and the deletion of an upload then load all of them.

Confirmed: five identical requests without an id stored 1,000 rows, and `/api/calibration` read all 1,000.

Confirm on localhost: send the same `POST /api/results` without `attempt` twice; `GET /api/progress` counts both.

Fix: require an attempt id, refuse answers to questions that are not in the account's materials, and cap rows per account per day. Count with an aggregation in MongoDB instead of loading rows.

Status: fixed in dbb3f7e

### S-10 Medium: no index on the user in six collections

`server/index.js:87`, `:92`, `:107`, `:110`, `:113`, `:119`

```js
const Deck = mongoose.model("Deck", new mongoose.Schema({ user: mongoose.Types.ObjectId, title: String, ...
```

`Deck`, `Material`, `Attempt`, `Score`, `AgentCall` and `Report` have no index that starts with the user. `Result` has one that is partial (rows with an attempt id only). `Material` is indexed by deck. Every request that lists a person's data reads the whole collection, so each account slows the others.

Confirmed by listing the indexes of a database made by the current schemas.

Confirm on localhost: `mongosh focusflow --eval 'db.attempts.getIndexes()'` shows no `user` key.

Fix: add `{user, at}` on `Attempt`, `Score` and `AgentCall`, `{user, status}` on `Deck`, `{user, hash}` on `AgentCall`, and `{user, deck}` on `Material` and `Report`. Check that production builds them.

Status: fixed in 6f7851c

### S-11 Medium: the API listens on every interface

`server/index.js:1294`

```js
server.listen(PORT, () => console.log("API on " + PORT));
```

With no address given, Node listens on all interfaces. In development, anyone on the same network can reach the API. In production `TRUST_PROXY` must be 1 or more, so a caller who reaches the port directly, past the proxy, can write any `X-Forwarded-For` and avoid the per-address limits.

Confirmed for the listening address: the development API was on `*:4000`. The agents service, MongoDB and Vite were on loopback only. The production effect is Unconfirmed; the two-request check in `docs/OPERATIONS.md`, sent to the port directly, would confirm it.

Confirm on localhost: `lsof -nP -iTCP:4000 -sTCP:LISTEN`.

Fix: read a `HOST` setting and default to `127.0.0.1`. State in `docs/DEPLOY.md` that only the proxy may reach the port.

Status: fixed in 7ae866d

### S-12 Medium: CrewAI telemetry is on

`agents/service.py:7`, `:8`

```python
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
from crewai import Agent, Crew, Process, Task
```

Neither `CREWAI_DISABLE_TELEMETRY` nor `OTEL_SDK_DISABLED` appears in the agents code or its tests. The installed version (1.15.51) reports to `telemetry.crewai.com` unless one is set. From its source, a run reports versions, process type and counts; the agents' wording and the inputs are sent only with `share_crew`, which FocusFlow does not set. No study text was seen to leave.

Confirmed for the default: with no variable set, the library's own check returned "not disabled". Whether `.env` sets a variable is not known, as it was not read. No network traffic was captured.

Confirm on localhost: `grep -rn 'TELEMETRY\|OTEL_SDK' agents --include='*.py' --exclude-dir=.venv` finds nothing.

Fix: set both variables to `true` with `os.environ` at the top of `service.py`, before CrewAI is imported. Do the same where the tests start, and add a test that the check returns disabled.

Status: fixed in 9ed4fde

### S-13 Low: registration reveals that an address is in use

`server/index.js:385`

```js
if (e?.code === 11000) return r.status(409).json({ error: "This email address cannot be used to register. ..."
```

Sign-in gives one answer, in equal time, for an unknown address and a wrong password, but registration answers 409. It is limited to 20 an hour for each network address. Confirmed.

Confirm on localhost: register the same address twice.

Fix: this can be closed only by answering the same way in both cases and sending the result by email. Until there is an email service, keep the limit.

### S-14 Low: Google accounts are matched by address

Status: fixed in 1e884e6 (fixed id only; the nonce is still open)

`server/index.js:394`, `:396`

```js
let p; try { p = (await googleClient.verifyIdToken({ idToken: str(q.body.credential, 4000), audience: GOOGLE_CLIENT_ID })).getPayload(); }
let u = await User.findOne({ email });
```

Signature, audience, expiry and `email_verified` are checked. The fixed id (`sub`) is not stored, so an address that passes to a new owner gives that person the old account. No nonce is sent, so a stolen, unexpired Google token could be replayed. Unconfirmed: a test with a reassigned address would confirm it.

Confirm on localhost: `grep -n '\bsub\b\|nonce' server/index.js` finds no use of either.

Fix: store `sub` at the first Google sign-in and match on it afterwards. Issue a nonce with the page and compare it with the token.

### S-15 Low: the browser decides whether a redo was right

`server/index.js:1115`

```js
app.post("/api/mistakes/:id/attempt", guard, async (q, r) => { const { correct } = q.body, tryId = str(q.body.id, 80);
```

Only the person's own entry can be changed, so this affects the accuracy of their record and not anyone's safety. Two requests with `correct: true` and different ids cleared an entry at once, before its return date. Confirmed. The comment at `:1065` says that the browser is never relied upon for this.

Confirm on localhost: send the request twice with ids `x1` and `x2`.

Fix: accept the chosen answer and mark it on the server, as `POST /api/answers` does. Do not raise the streak before `retryAt`.

Status: fixed in a3705fe

### S-16 Low: unchecked values on the account record

`server/index.js:1154`, `:1141`

```js
me.planSettings = { syllabus, hoursPerDay, hoursPerTopic, deadline, within: within ?? null, at: at ?? null };
me.selfRatings = [...new Map([...(me.selfRatings || []), ...list])];
```

`at` is checked only when `within` is absent; with both, any JSON up to the 100 kB body limit is stored. Confirmed with a 2 kB object. Ratings are limited to 200 a request, but the merged list has no limit, so the record could reach MongoDB's 16 MB limit and stop saving. The second part is Unconfirmed; repeated `PUT /api/plan/ratings` with new names would show it. Both affect only the sender's account.

Confirm on localhost: send `within` and an object as `at` to `POST /api/plan/rebuild`, then read `GET /api/plan/settings`.

Fix: store `at` only as the parsed date. Keep only ratings for known topics, or at most 500.

Status: fixed in 82a514f

### S-17 Low: Python packages and CI actions are not fixed

`agents/requirements.txt`, `.github/workflows/ci.yml:12`

```
crewai>=1.15.51,<2
- uses: actions/checkout@v4
```

A new install can bring untested versions, and packages that these depend on are not listed. CI does run `pip-audit` and `npm audit`, and its token is read-only.

Confirm on localhost: `grep -c '>=' agents/requirements.txt`.

Fix: commit a lock file with hashes and install from it. Pin the actions by commit.

Status: fixed in cc96aa8

### S-18 Low: one account can hold both reading slots (Unconfirmed)

Status: fixed in 9ecc5e5

`agents/service.py:267`

```python
EXTRACTS = asyncio.Semaphore(2)      # each one is a child process that may use a lot of memory
```

A file may take up to 300 seconds to read, and one account may have two files in progress. Two slow files could keep others waiting for up to five minutes, repeatedly within 15 uploads an hour. Two slow PDFs from one account and a third from another would confirm it.

Fix: allow one reading at a time for each account. Pass an opaque account key with the request so that the agents service can apply it.

### S-19 Low: the export is not complete

`server/index.js:443` to `:447`

The export holds the account, materials, extracted text, answers, scores, results, reports, mistakes and study times. It leaves out the original uploaded files and the `AgentCall` records, and does not say so.

Confirm on localhost: `curl -s localhost:4000/api/me/export -H "authorization: Bearer $T" | node -pe 'Object.keys(JSON.parse(require("fs").readFileSync(0)))'`

Fix: add the call records and a way to download the originals. Until then, list in the file what is left out.

Status: fixed in a7abcd0

## Results by area

### 1. Login: fault found (S-04, S-05, S-06, S-13, S-14)

No fault found in the rest:
- Passwords: bcrypt with cost 12, 8 characters to 72 bytes, a list of common passwords, and an optional breach check.
- Cookie: `ff_session` is HttpOnly and SameSite=Strict, and Secure in production. Nothing that can sign in is kept in `localStorage`; only the profile is.
- CSRF: a change made with the cookie needs the `x-requested-with` header, and CORS refuses other origins.
- Limits: failed sign-ins are held to 8 in 15 minutes for an address and account together, 100 for a network address, and 150 an hour for an account. The last can be used by many machines to lock one person out, which a comment in the code accepts.
- Tokens: HS256 is fixed. A version number ends all sign-ins at sign-out.
- Google sends a signed token straight to the page, so there is no `state` value to check. There is no reset, so no reset token.

### 2. Authorisation: no fault found

- 53 routes were called without a sign-in. All answered 401 except health, register (400, empty body) and Google (501, not set up).
- A second account called 14 routes with the first account's deck, card and mistake ids. All answered 404. A redo session for another person's mistake was empty.
- No route takes a user id. No route passes a whole body to Mongoose.
- `planStart`: `PATCH /api/me` names the fields it reads and `planStart` is not one. Sending it, with `email`, `tokenVersion` and `emailVerified`, changed nothing. The server sets it from the plan or today's date. `GET /api/me` returns only the caller's profile.

"Guard" is a valid session plus 900 requests in 15 minutes for each account. "Own" means that the query includes the session's user id.

| Route | Auth | Ownership | Further limit |
|---|---|---|---|
| GET /api/health | none | detail only with the agents token, or from the machine itself in development | none |
| POST /api/auth/register | none | not applicable | 20 an hour per address |
| POST /api/auth/login | none | not applicable | see area 1 |
| POST /api/auth/google | none | not applicable | 100 failures in 15 minutes per address |
| POST /api/auth/logout | session | own | none |
| GET, PATCH /api/me | guard | own | none |
| PATCH /api/me/preferences | guard | own | none |
| GET /api/me/week | guard | own | none |
| GET /api/me/export | guard | own | 10 an hour |
| DELETE /api/me | guard, password or recent sign-in | own | 8 failures an hour |
| POST /api/me/look-back, POST /api/me/step, POST /api/reflections | guard | own | 20 an hour, shared by the three |
| POST /api/upload | guard | own | 15 an hour, 120 per address, 40 uploads, 2 at once |
| POST /api/decks/:id/retry, /process, /every | guard | own deck | 15 an hour, 120 per address |
| POST /api/decks/:id/refile | guard | own deck | none beyond the allowance (S-02) |
| DELETE /api/decks/:id | guard | own deck | none |
| GET /api/decks | guard | own | none |
| GET /api/decks/:id/gaps, /calls, /steps, /pages/:n | guard | own deck | none |
| GET /api/allowance, /api/today, /api/session | guard | own | none |
| POST /api/review | guard | own deck and card | none |
| POST /api/results | guard | own; "seen" marks only own decks | none (S-09) |
| POST /api/answers | guard | own deck | none |
| POST /api/report | guard | own deck | 30 an hour |
| GET /api/progress, /progress/sessions, /progress/exam, /confidence, /calibration, /analysis | guard | own | none |
| GET, POST /api/mistakes | guard | own deck and entry | none |
| POST /api/mistakes/:id/attempt | guard | own entry | none |
| GET /api/mistakes/topics | guard | own | none |
| GET /api/plan, /plan/settings, /plan/feasibility | guard | own | none |
| POST /api/plan/rebuild | guard | own | 30 an hour |
| PUT /api/plan/ratings, PATCH /api/plan/day | guard | own | none |
| POST /api/plan/explain | guard | own | 10 an hour, 120 per address |
| POST /api/test/submit | guard | own | 12 an hour, 120 per address |
| GET /api/syllabus/:id | guard | public syllabus, fixed list | none |
| POST /api/rooms | guard | not applicable | 10 an hour, 100 per address |
| POST /api/rooms/join | guard | the code is the key | 20 in 15 minutes, 200 per address |

| Socket event | Auth | Check | Limit |
|---|---|---|---|
| connection | cookie or token, origin | joins only the caller's own channel | none (S-07) |
| room:join | session still valid | ticket tied to user and room, 60 seconds | 40 in a room, 2 rooms for each connection |
| room:leave | connection only | none; crash (S-01) | none |
| room:progress | session still valid | member of the room | none (S-07) |
| room:message, room:timer | session still valid | member of the room | 8 in 10 seconds for each connection |

### 3. Rooms: fault found (S-01, S-07)

No fault found in the rest. A connection without a sign-in, and one from another origin, were refused. Codes have 10 characters from 31 (about 49 bits) from `crypto.randomInt`, last a day, and are never logged. A wrong code and a full room give one answer. Progress sends only the number finished and the total; no answer or score is sent. Members appear under their name or "Student", never an address.

### 4. Injection: fault found (S-03, S-16)

No fault found in the rest. `sanitizeFilter` is on, ids must match 24 hexadecimal characters, and `{"$ne": null}` as address and password answered 401. Query values are compared with fixed lists. No regular expression is built from user input. No `eval` or shell command takes user input: the file reader is started with an argument list, and page numbers and language are checked first. An unknown preference, and a method named `constructor`, were refused with 400.

### 5. Uploads and links: fault found (S-08)

No fault found in the rest:
- The first bytes must agree with the extension, in the API and again in the reader. Limits on size, pages, text and model calls are set on the server.
- Files are kept at `<user id>/<deck id>-<cleaned name>`. Slashes are replaced, and no route or public folder serves them.
- Archives: at most 2,000 parts and 200 MB unpacked, by the sizes the archive declares. Pictures: at most 60 megapixels. PDF pages have a time limit, and the reader is a separate process limited to 1,536 MB.
- An XML entity bomb given to the parser used for DOCX was refused (expat 2.7.4).
- YouTube: the server does fetch, but not the given address. The link must be `https` on one of four YouTube hosts, and the library then builds its own address from the 11-character video id. It fetches a caption address from YouTube's reply only on `.youtube.com`. Redirects are followed, so this relies on YouTube not redirecting elsewhere. No path to a private address was found.

### 6. AI agents: fault found (S-02, S-12)

No fault found in the rest:
- `scripts/dev.mjs` starts the service on 127.0.0.1. Express sends `AGENTS_TOKEN`, compared in constant time, and production refuses to start without it. In development without a token the service accepts any local caller, and says so.
- The service has no database access and receives only the text of one request, so it cannot read another person's data.
- Uploaded text goes inside a fence with a random mark. Every reply is rebuilt from known fields with limits on length. The two injection tests pass. They use stand-in replies, so they do not show how the real model behaves.
- Output is shown through `react-markdown` with sanitising; links and pictures are removed.
- Output tokens, time for each call and parallel calls are capped. "AI actions left today" comes from the count that the server enforces.
- The Gemini key is read only by the agents service, and is removed from logged errors.

### 7. Secrets: no fault found

- `.env` is ignored and has never been committed. `.env.example` holds no secret.
- All history was searched for Anthropic, Google, AWS, GitHub and Slack keys, private keys, tokens, and database addresses with passwords. The only matches were test placeholders. The word "anthropic" does not occur in the history, so the earlier Claude key is not in this repository.
- The present `client/dist` and `client/src` contain no key or secret name.

### 8. HTTP: fault found (S-11)

No fault found in the rest. Helmet, a Content-Security-Policy (`script-src 'self'`; inline styles allowed), HSTS for a year and `nosniff` were present in a live answer. CORS allows no other site in production. JSON bodies are limited to 100 kB. Errors give a general sentence and a request id. Production refuses to start with missing or short secrets, unshared limits, no proxy count or a database address without a password.

### 9. Data: fault found (S-10, S-19)

- Production needs a database address with a user name and password; the address itself cannot be checked from here. The development database listens on loopback.
- Deletion: after an account with answers, results, call records, a deck and a notebook entry was deleted, no row of its own remained in any model. Stored files were not part of that probe. Deleting an upload removes its file, text, notes, answers and notebook entries.
- Logs hold ids, codes and token counts, not addresses or text. With `RATE_LIMIT_STORE=mongo`, email and network addresses are kept as keys until a minute after the limit's window ends.
- Export: `GET /api/me/export`.

### 10. Client: no fault found

One `innerHTML` (`client/src/theme/sky.js:19`) is built from constants and a theme colour. No `dangerouslySetInnerHTML`, `eval` or user text in `href` or `src` was found. No token appears in an address. The one outside script is Google's sign-in, loaded only when set up. No source map is in the present build.

### 11. Containers and deploy files: not applicable, apart from S-11

There is no Dockerfile, compose file or hosting file. `docs/DEPLOY.md` says that nothing in it has been carried out. Health answers only `ok` to strangers in production, and the agents' interactive pages are off there.

### 12. Availability: fault found (S-01, S-07, S-08, S-09, S-10, S-18)

Uploads are limited to 40, the due list to 40 and a session by its minutes. `/api/decks` and `/api/mistakes` have no pages, but are bounded by the 40 uploads. Each account may have two jobs and the service eight. No slow regular expression was found by reading; none was timed.

## Routes added by the redesign

All use the guard, so all share 900 requests in 15 minutes for each account.

| Route | Further limit | Reads more than needed | Values from the browser |
|---|---|---|---|
| PATCH /api/me/preferences | none | no | fixed choices only; one unknown name refuses the request |
| GET /api/me/week | none | this week's rows; also `plan.days` | none |
| POST /api/me/look-back | 20 an hour | no | two fixed choices; 60 kept |
| POST /api/me/step | 20 an hour | no | one fixed choice |
| GET /api/progress/sessions | none | this week's answers, and 32 attempts to show 8 | none |
| POST /api/answers | none (S-09) | all questions of one deck | `attempt` (60 characters), `chosen` cleaned by type, certainty 1 to 3; marked on the server |
| POST /api/mistakes | none | all questions of one deck | fixed cause; note of 200 characters without control characters |
| GET /api/mistakes | none; no pages | yes: `notebookOf` loads every question of every deck | filters from fixed lists |
| POST /api/mistakes/:id/attempt | none | no | `correct` is relied upon (S-15); `id` of 80 characters, chosen by the browser |
| GET /api/session?only=mistakes | none | yes: `notebookOf`, even for one entry | `mistake` is only compared with own ids |
| GET /api/session?only=short | none | yes: every deck whole, then `notebookOf` loads the questions again | none |
| GET /api/mistakes/topics | none | yes: all answers, and all ready decks where there is a syllabus | none |

- `chosenAnswer` has a free type in the schema, but only a whole number, a list of whole numbers from 0 to 9, or a finite number can reach it (`cleanResponse`, `:133`).
- An attempt id is used only together with the account's own id, so choosing one cannot touch another person's rows. A new id makes a new attempt (S-09).
- The client shows `note` as plain React text. `chosenAnswer` is turned into words and shown through the sanitising Markdown component, never as HTML (`client/src/screens/Notebook.jsx:8`).

## Live attack pass

Date: 27 December 2026. The production build was served on 127.0.0.1 by a copy of the code without `.env`, with a temporary MongoDB, stand-in agents and `qa-` accounts, all removed afterwards. OWASP ZAP was not run, because Docker is not installed. One slip: in the first run of the route sweep a few uploads carried a well-formed YouTube link with an invented video id, so the server may have asked www.youtube.com for it. The link was then taken out and the sweep run again.

| Area | What was tried | Result |
|---|---|---|
| Requests made for a learner (YouTube links) | 18 links: 127.0.0.1, localhost, `[::1]`, 169.254.169.254, decimal, hexadecimal and octal addresses, a name that carries 127.0.0.1, `youtube.com@127.0.0.1`, another port, `http:`, `file:`, `gopher:`, `ftp:` | All refused at the link; nothing reached the listener |
| The requests made afterwards by the transcript library | A caption address that redirects to a listener on 127.0.0.1 | **Fault, fixed.** The listener was reached and its text came back as the transcript. There was also no limit on size, `http:` was followed, and a request went on after the 60 seconds |
| Markup in model output and names | `<img onerror>`, `<script>`, `<svg onload>`, `javascript:` links and `\href` in every text field of 19 screens and states, and in a room name, a room message and a display name on the running server | No fault: nothing ran, and no element, handler or address was made. `innerHTML` is used once (`client/src/theme/sky.js`), with fixed text only |
| Origin | `https://evil.example` with the cookie | **Fault, fixed.** Changes (403) and both socket transports were refused, but `GET /api/me` answered 200. The browser would not have shown the answer to the other site, and would not have sent the `SameSite=Strict` cookie. Now 403 for every route |
| Route sweep | 2,010 requests over all routes: no cookie, wrong method, 2 MB body, wrong types, bad ids, negative and very large numbers, `$ne`, `$gt` and `$where` in every body, query and path value | No fault: no 500, stack, path or database message. Without a cookie 401 on all but the four public routes; wrong method 404; 2 MB 413. The database profiler recorded 8,308 operations, none with a caller's operator |
| Failure inside a route, in production mode | An error that carries a database address and a path, on `/api/me`, `/api/decks` and `/api/calibration` | No fault: 500 with one general sentence; the log has the kind of error only (`server/tests/http.test.mjs`) |

Limits on a YouTube request (`server/core/safefetch.js`): `https` only, port 443, the hosts www.youtube.com, youtube.com, m.youtube.com and youtu.be; the name is looked up and the connection made to the address that was checked, and private, loopback, link-local and other inner ranges are refused; at most 3 redirects, on the same host only; 5 MB and 15 seconds for each request, 60 seconds for the transcript. Not tested live against YouTube.

Headers of the production build:

| Header | Value |
|---|---|
| Content-Security-Policy | `default-src`, `script-src`, `connect-src`, `font-src`, `base-uri`, `form-action` `'self'`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data:`; `object-src`, `frame-src`, `frame-ancestors` `'none'` (Google's sign-in addresses are added when it is set up) |
| X-Content-Type-Options, X-Frame-Options | `nosniff`, `SAMEORIGIN` (`frame-ancestors 'none'` is the stricter one and is used where both are known) |
| Referrer-Policy | `no-referrer` |
| Strict-Transport-Security | `max-age=31536000; includeSubDomains` |
| Cache-Control on /api | `no-store` |
| Session cookie | `HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800` |

Recorded only (S-13, for the owner): a wrong password takes the same time for a known and an unknown address (median 214 ms for both, 40 tries each) and gives the same message. Registration still answers 409 for an address in use.

## Secrets and supply chain

Checked on 27 December 2026. Counts only; no value is shown here.

| Check | Result |
|---|---|
| `gitleaks` 8.30.1, all branches | 307 commits scanned (merge commits are not read separately); 1 finding: 0 real, 1 test value, 0 false positives |
| `gitleaks`, files of the working tree, without `.env*` | 1 finding, the same one |
| Tracked file names that suggest a secret | 1: `.env.example`, a template |
| `npm audit --omit=dev`, client | 0 critical, 0 high, 0 moderate, 0 low |
| `npm audit --omit=dev`, server | 0 critical, 0 high, 0 moderate, 0 low |
| `pip-audit` on `agents/requirements.lock`, 137 packages | 1 moderate advisory, in Pillow 13.0.0 |

- The finding is rule `generic-api-key` in `server/tests/startup.test.mjs`, commit `3e85bba62`, line 10 (now line 11): the stand-in `JWT_SECRET` of the start-up test, made of plain words. `.gitleaks.toml` allows that form in that file only; a random value put in the same place is still reported.
- Pillow: CVE-2026-137940, which CI ignores on purpose. The fixed version, 13.1.0, is not on PyPI yet (13.0.0 is the latest). Not reachable from an upload: the fault is in ImageMath, which the agents' code does not use. Nothing was upgraded.
- CI: `permissions: contents: read` was already set for the whole workflow. There is no `pull_request_target`, no use of a stored secret and no downloaded script that is run.
- Added: `.github/dependabot.yml`, `npm run secrets:scan`, `docs/KEY-ROTATION.md`, and patterns in `.gitignore` for keys, coverage, build output and local data.

## Not checked

- `.env`: not read, by rule. Its values, strength and file permissions are unknown, as is whether it switches telemetry off.
- Known faults in Python packages: see "Secrets and supply chain". CI's latest result was not looked up.
- `gitleaks` can miss a key of an unusual form. Only commits reachable from local branches and remote references were searched.
- Development npm packages: left out by `--omit=dev`.
- Real services: Google sign-in, S3 or R2, Gemini, YouTube, a managed MongoDB, a reverse proxy and HTTPS. No live model call was made, so resistance to instructions in uploaded text is not known in practice.
- Hostile files: 49 were run through the local reader alone, see `docs/security-files.md`. The parsers were not fuzzed.
- Load, timing and distributed attacks, and behaviour with several API processes.
- Bucket policy, database network rules, backups and host settings: there is no deployment.
- One search command that also named `.env.example` was refused by a permission rule. It was run again without that file. `.env.example` was read separately and names no telemetry setting.

## Decisions for the owner

1. Order of work. Suggested: S-01 before anyone else can sign in, then S-02 and S-03, then the small medium items (S-04, S-05, S-10, S-11, S-12).
2. Publication. This report describes a way to stop the service. If the GitHub repository is public, fix S-01 before pushing this file.
3. Keys. No key was found in the history, so no rewrite is needed. If the earlier Claude key has not been revoked, revoke it, since it may exist outside this repository. Use new production values for `JWT_SECRET`, `AGENTS_TOKEN` and the Gemini key.
4. Cost. Choose a daily limit on model calls for the whole service, and set a budget alert with Google.
5. Email. Choose whether to add an email service. S-06 (reset and verification) and S-13 depend on it.
6. Length of a sign-in: a limit, for example 30 days (S-05).
7. Privacy wording. Uploaded pages and text go to Google's Gemini, YouTube links go to YouTube, and CrewAI receives usage data until S-12 is fixed. The privacy notice should say so. Students may be under 18, so ask a qualified adviser about India's Digital Personal Data Protection Act; this report gives no opinion on compliance.
8. Backups. Decide how long they are kept, since a deleted account stays in older copies.
