# Operations notes

Moved from the README. Read with `docs/CONNECTIONS.md`.

## Putting it online
Set `NODE_ENV=production`. The API then refuses to start unless `JWT_SECRET`, `AGENTS_TOKEN`, `ALLOWANCE_SALT`, `RATE_LIMIT_STORE=mongo`, `TRUST_PROXY` and a `MONGO_URL` that carries a user name and password are all set (the message names what is missing, never a value), and so does the agents service without `AGENTS_TOKEN`. Build the client (`cd client && npm run build`) and the API serves it, with a content security policy, from the same address as `/api`, so no CORS setting is needed.
Start the agents with `python -m uvicorn service:app --host 127.0.0.1 --port 8001` (never on a public address), put the API behind HTTPS, and set `TRUST_PROXY` to the number of proxies in front of it (production refuses to start without it; see below).
The rate limits and the duplicate-submit guard are held in the memory of one API process. With more than one process, set `RATE_LIMIT_STORE=mongo` to share the rate limits through MongoDB, and note that the duplicate guard is then backed only by the unique index on results (built at start-up; a warning is logged if it cannot be built because duplicates already exist). Run `cd server && MONGODB_URI=... npm run probe` against your database first: it checks the shared store and the index in a scratch database and removes it afterwards.
Signing in sets an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production); the browser app keeps no sign-in secret in `localStorage`. Scripts may still send `Authorization: Bearer <token>`. Use fresh values for `JWT_SECRET` (32 or more characters) and `AGENTS_TOKEN` (16 or more); production refuses to start with shorter ones.
`PWNED_CHECK=true` refuses passwords that appear in published breaches (five characters of a hash are sent to haveibeenpwned.com). Run `npm audit` in `server` and `client` and `pip-audit -r agents/requirements.txt` before each release.
Monthly review: look at every advisory ignored in `.github/workflows/ci.yml` (`--ignore-vuln`). At present there is one, GHSA-rr9w-vmjp-9cg9 (CVE-2026-137940) in Pillow up to 13.0.0, ignored since 25 December 2026 because `ImageMath` is not used and the patched version, 13.1.0, is not yet on PyPI (checked 26 December 2026). When 13.1.0 is on PyPI, upgrade and remove the flag; if any code begins to use `ImageMath`, remove the flag at once.

## Database tests on CI
The server job in `.github/workflows/ci.yml` downloads one MongoDB Community build from `fastdl.mongodb.org` and puts its `mongod` on the path, because the database tests skip without it. The version (`MONGODB_BUILD`) and its SHA-256 (`MONGODB_SHA256`) are in the `env` of that job; a file that does not match stops the job. Dependabot does not update them. To move to a newer version, change both together, taking the checksum from the same address with `.sha256` added, and keep the major version the same as the local `mongod --version`. The build is made for one Ubuntu version, so `runs-on` in that job changes with it. The job also fails if more than `MAX_SKIPPED` server tests are skipped: at present one, which needs a built client.


## Before every push
Run `npm run secrets:scan` (needs `gitleaks`, for example `brew install gitleaks`). It reads every commit, hides any value it finds, and ends with an error if there is one. Do not push until it is clean; `docs/KEY-ROTATION.md` says what to do if a key leaked.

## One API process
Run the API as one process. Study rooms, invite codes, the shared timers, open sockets and the duplicate-submit guard are held in the memory of the process that made them. A second process would not know a code made on the first, would keep a signed-out person's open connection until the sign-in expires, and would count submits on its own. The unique index on results and `RATE_LIMIT_STORE=mongo` hold across processes; nothing else does yet. Restart the one process and every open room and code is lost.

## TRUST_PROXY
Production refuses to start unless `TRUST_PROXY` is a whole number of 1 or more (the message names the setting and never its value). It is the number of proxies between the internet and the API that add an address to `X-Forwarded-For`. Count every hop that is yours or your host's: a CDN counts, a load balancer counts, nginx on the same machine counts. A host that runs the API directly on the internet has none, and should put one in front of it, because production needs a value of 1 or more.
- Too low: every visitor appears with the proxy's address, so one person's failed sign-ins and uploads count against everyone.
- Too high: the API trusts an address the visitor wrote, so a visitor can choose a new address on every request and the per-address limits stop working.
- Check with a refused registration, which makes no account and is counted by address only: `curl -si -X POST https://HOST/api/auth/register -H 'content-type: application/json' -H 'X-Forwarded-For: 203.0.113.1' -d '{"email":"qa@example.com","password":"x"}'`, then the same with `203.0.113.2`. Read `remaining` in the `RateLimit` header of each. If the second shows one fewer, the made-up address is ignored; if it shows the same number as the first, the setting is too high. Then send one from another network, such as a phone: it must show 19, the full allowance less one. If it goes on from the first machine's count, the setting is too low. Do not use the sign-in route: its header shows the count for the email address, which falls whatever the setting is. The rule is tested with one and two proxies in `server/tests/staging.test.mjs`. UNVERIFIED: this check has not been run against a real proxy.

## Settings
Every setting that the API (`server/`) and the agents service (`agents/`) read. "Yes" under Required means that production needs it: the service refuses to start, or cannot do its work, without it. A setting left out has the default shown.

| Setting | Service | Required in production | Meaning |
|---|---|---|---|
| `NODE_ENV` | both | Yes: `production` | Turns on the production checks, secure cookies and strict origins |
| `MONGO_URL` | API | Yes | Address of the database, with a user name and password |
| `JWT_SECRET` | API | Yes, 32 characters or more | Signs the sign-in cookie; changing it signs everyone out |
| `AGENTS_TOKEN` | both | Yes, 16 characters or more | Shared secret between the API and the agents service; the same value in both |
| `ALLOWANCE_SALT` | API | Yes, 16 characters or more, random | Mixed into the one-way hash of an email address under which the daily count of model calls is kept; changing it starts every count again |
| `TRUST_PROXY` | API | Yes, 1 or more | Number of proxies in front of the API (see above) |
| `RATE_LIMIT_STORE` | API | Yes: `mongo` | Keeps the rate limits in the database |
| `GEMINI_API_KEY` | agents | Yes | Key for the Gemini service |
| `GOOGLE_API_KEY` | agents | No | Used as the Gemini key when `GEMINI_API_KEY` is not set |
| `AGENTS_URL` | API | Yes, unless both run on one machine | Address of the agents service (default `http://127.0.0.1:8001`) |
| `HOST` | API | Only where traffic comes from outside the machine | Address the API listens on (default `127.0.0.1`); a host such as Render needs `0.0.0.0` |
| `PORT` | API | No | Port the API listens on (default 4000) |
| `CORS_ORIGIN` | API | No | Other addresses whose pages may call the API, separated by commas |
| `SERVE_CLIENT` | API | No | `true` serves the built client outside production; production always does |
| `GOOGLE_CLIENT_ID` | API | Only for Google sign-in | The OAuth client that sign-in tokens must name |
| `PWNED_CHECK` | API | No | `true` refuses passwords found in published breaches |
| `SESSION_MAX_DAYS` | API | No | Longest time a sign-in can be renewed before the password is asked again (default 30) |
| `UPLOAD_DIR` | API | No | Folder for uploaded files when no bucket is set (default `./uploads`) |
| `S3_BUCKET` | API | Only for file storage in a bucket | Name of the private bucket |
| `S3_ENDPOINT` | API | No | Address of an S3-compatible store that is not Amazon's |
| `AWS_REGION` | API | No | Region of the bucket (default `ap-south-1`) |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | API | Only with `S3_BUCKET`, unless the host supplies credentials | Keys for the bucket, read by the AWS library |
| `AI_DAILY_GLOBAL_LIMIT` | API | No | Most model calls the whole service makes in a day, for all accounts together (default 2000) |
| `AGENTS_DAILY_CALLS` | API | No | Model calls one person may use in a day (default 60) |
| `AGENTS_DAILY_ATTEMPTS` | API | No | Attempts one person may use in a day, failed ones included (default three times `AGENTS_DAILY_CALLS`) |
| `AGENTS_REFILE_PER_HOUR` | API | No | Times an hour one account may file its uploads again (default 10) |
| `AGENTS_POLL_MS` | API | No | How often the API asks the agents service about a job, in milliseconds (default 1000) |
| `WRITES_PER_MINUTE` | API | No | Small writes a minute for one account: answers, notebook, preferences, look back, step (default 60) |
| `ATTEMPTS_PER_DAY` | API | No | Sessions and papers one account may begin in 24 hours (default 200) |
| `MAX_STORED_ANSWERS` | API | No | Answers one account may keep (default 50000) |
| `MAX_MISTAKES` | API | No | Notebook entries one account may keep (default 5000) |
| `MAX_STUDY_TIMES` | API | No | Study times one account may keep (default 5000) |
| `MAX_SELF_RATINGS` | API | No | Chapter ratings one account may keep (default 500) |
| `SOCKETS_PER_ACCOUNT`, `SOCKETS_PER_ADDRESS` | API | No | Open live connections for one account (default 5) and one address (default 20) |
| `ROOM_PROGRESS_PER_MINUTE` | API | No | Progress messages a minute from one member of a room (default 30) |
| `SOCKET_MAX_BYTES` | API | No | Largest message on a live connection (default 10000) |
| `MAX_UPLOAD_MB` | both | No | Largest file, in MB (default 50) |
| `MAX_PAGES` | both | No | Most pages in one file (default 300) |
| `MAX_CHARS` | API | No | Most characters of text kept from one file (default 1500000) |
| `MAX_UPLOAD_CALLS` | API | No | Model calls one upload may make (default 12) |
| `MAX_UPLOAD_JOBS` | API | No | Uploads worked on at once (default 8) |
| `MAX_UPLOADS_IN_FLIGHT` | API | No | Files being received at once (default 4) |
| `GROUP_CHARS` | API | No | Characters of text sent in one writing call (default 40000) |
| `CARDS_PER_CALL` | API | No | Cards asked for in one writing call, at most 20 (default 8) |
| `EXTRACT_SECONDS` | both | No | Seconds allowed for reading a whole file (default 300; 60 in the agents service's plain text route) |
| `PAGE_SECONDS` | agents | No | Seconds allowed for reading one page (default 30) |
| `EXTRACT_MEMORY_MB` | agents | No | Memory at which the process that reads a file is ended (default 1024) |
| `MAX_MEGAPIXELS` | agents | No | Most pixels in one picture, uploaded or inside a page or slide, in millions (default 50) |
| `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES` | agents | No | Largest unpacked size (default 200) and most parts (default 2000) of an Office file |
| `DOC_ENGINE` | agents | No | `light` reads the text layer and pictures only; `deep` also reads the page layout (default `deep`) |
| `TEXT_MIN`, `OCR_MIN` | agents | No | Lowest confidence at which text read here is kept: text layer (default 0.35), pictures (default 0.80) |
| `LOCAL_TAGGER`, `LOCAL_TAGGER_SECONDS` | agents | No | `off` stops the local topic tagger; seconds it may take (default 45) |
| `HF_HOME` | agents | No | Folder where the topic tagger's model is kept; read by its library |
| `NOTES_INDEX` | API | No | `off` stops the indexing of uploads for "Ask your notes"; deletions are still made (default on) |
| `RETRIEVAL_MIN_SCORE` | API | No | Lowest best score at which the model is asked; below it the notes do not answer the question. From 0 to 0.0328 (default 0.02, **PROVISIONAL**: no value gives 2% false answers, see `docs/retrieval-evaluation.md`) |
| `NOTES_TIMEOUT_MS` | API | No | Longest wait for one indexing or search request, in milliseconds (default 120000) |
| `NOTES_INDEX_DIR` | agents | No | Folder of the index files, one for each account (default `agents/.index`). It may be lost: see Search index below |
| `NOTES_MEMORY_MB` | agents | No | Most memory for vectors kept ready, in MB (default 512) |
| `NOTES_CHUNK_CHARS`, `NOTES_CHUNK_OVERLAP` | agents | No | Longest passage in characters (default 900) and the part of it repeated in the next, 0 to 0.5 (default 0). After a change run `npm run reindex -- --all --again` |
| `FOCUSFLOW_MODEL`, `FOCUSFLOW_FALLBACK_MODEL` | agents | No | The main model, and the one used when it cannot answer |
| `FOCUSFLOW_MAX_ATTEMPTS` | agents | No | Attempts on the main model, 1 to 4 (default 4) |
| `GEMINI_VERTEX_EXPRESS` | agents | No | `true` for a key that works only on Vertex AI Express mode |
| `GEMINI_TIMEOUT_MS` | agents | No | Longest time for one model call, in milliseconds (default 90000; writing calls are given more or less by the length of the text) |
| `GEMINI_RETRY_BASE_MS` | agents | No | First wait before a retry, in milliseconds (default 4000) |
| `AGENTS_JOB_TIMEOUT` | agents | No | Longest time for one job, in seconds (default 170) |
| `AGENTS_CONCURRENCY` | agents | No | Jobs worked on at once (default 2) |
| `AGENTS_MAX_WAITING` | agents | No | Jobs that may wait; the next is refused (default 50) |
| `AGENTS_LIVE_CALL_LIMIT`, `AGENTS_LIVE_ATTEMPT_LIMIT` | agents | No | Most completed calls and most attempts the process will make, for live checks (default no limit; 20 attempts when the first is set) |
| `CREWAI_DISABLE_TELEMETRY`, `OTEL_SDK_DISABLED` | agents | No: `service.py` sets both to `true` | Stop CrewAI and OpenTelemetry sending reports |
| `ORT_DISABLE_TELEMETRY` | agents | No: `service.py` and `extract.py` set it to `1` | Stops ONNX Runtime (local OCR and topic tags) sending reports to Microsoft |
| `LANGSMITH_TRACING`, `LANGCHAIN_TRACING_V2` | API | No: the API sets both to `false` | Stop LangChain sending reports |
| `FOCUSFLOW_TEST`, `EXTRACT_FAULT`, `GEMINI_API_BASE` | both | Must not be set | For the tests: start without a port, make a page fail, use a stand-in for Gemini |

## Search index
"Ask your notes" searches passages cut from each upload. MongoDB (`passages`) holds the text and vector of each; the agents service holds a copy in one SQLite file for each account.
- An upload is indexed in the background once it is ready. Its state is `notesIndex.state` on the deck: `indexing`, `ready` or `failed`. A failure never fails the upload. It is tried again after 5, 10, 15 and 20 minutes, then left for the command below.
- A lost file is sent again from MongoDB at the next question of that account, with no new vectors.
- `npm run reindex -- --account <address or id>` rebuilds one account's index and `npm run reindex -- --all` every one, from the kept passages. `--again` also cuts the passages and makes their vectors afresh. The agents service must be running.
- A deletion that the agents service missed is kept in `removals` and made at the next five-minute sweep. The upload is out of every search from the moment it is deleted.
- Only one agents process may own the folder.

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
