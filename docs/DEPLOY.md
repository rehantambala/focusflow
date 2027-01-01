# Deployment to one staging host

Hosting is now one virtual machine on Amazon Web Services, with uploaded files in Amazon S3 and the database on MongoDB Atlas. The regions are not chosen yet. The steps below for Render, and `render.yaml`, describe the earlier plan; the settings, the S3 steps and the Atlas steps still apply.

This is a checklist, not a record: nothing here has been carried out. What depends on Render, Atlas, Amazon or Cloudflare is UNVERIFIED.

## Design

`render.yaml` describes two services, with one instance of each:

- `focusflow-api`, public: Express, which also serves `client/dist`. One address for both, because the cookie `ff_session` is `SameSite=Strict`.
- `focusflow-agents`, private: FastAPI, without a public address.

The database is MongoDB Atlas. The API must stay a single process, because study rooms, invite codes, timers and open sockets are in its memory (`docs/OPERATIONS.md`, "One API process"). Do not raise `numInstances` or add scaling. A deployment may run the old and the new instance side by side for a short time (UNVERIFIED), and it ends every open room: deploy when no one is studying.

## Environment variables for production

"Owner" means typed into the Render dashboard (`sync: false` in `render.yaml`). "Blueprint" means already set in `render.yaml`.

| Variable | Service | Who sets it | Where the code reads it |
|---|---|---|---|
| `MONGO_URL` | API | Owner, from Atlas | `server/index.js`; form checked in `server/core/security.js` |
| `JWT_SECRET` | API | Owner, new random value | `server/index.js` |
| `ALLOWANCE_SALT` | API | Owner, new random value | `server/index.js`; length checked in `server/core/security.js` |
| `AGENTS_TOKEN` | both | Owner, new random value, the same in both | `server/index.js`, `agents/service.py` |
| `GEMINI_API_KEY` | agents | Owner, from Google | `agents/gemini.py` |
| `FOCUSFLOW_MODEL`, `FOCUSFLOW_FALLBACK_MODEL` | agents | Owner, the values used in development | `agents/gemini.py`, `agents/retry.py` |
| `S3_BUCKET`, `AWS_REGION` | API | Owner, from Amazon S3. Without a bucket, uploads are lost at each deployment | `server/index.js` |
| `S3_ENDPOINT` | API | Owner: leave it empty for Amazon S3; the account's address for R2 | `server/index.js` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | API | Owner, from the one user (S3) or token (R2) that is limited to the bucket | The AWS library, not this repository |
| `NODE_ENV` | both | Blueprint | `server/index.js`, `agents/service.py` |
| `HOST` | API | Blueprint, `0.0.0.0` | `server/index.js` |
| `TRUST_PROXY` | API | Blueprint, `1`; the owner confirms it (step 7) | `server/index.js`; form checked in `server/core/security.js` |
| `RATE_LIMIT_STORE` | API | Blueprint, `mongo` | `server/index.js` |
| `AGENTS_HOST` | API | Blueprint, the private name of the agents service | The start command in `render.yaml` |
| `AGENTS_URL` | API | The start command, from `AGENTS_HOST` | `server/index.js` |
| `PORT` | API | Render | `server/index.js` |
| `NODE_VERSION`, `PYTHON_VERSION` | each its own | Blueprint | Render's build, not the code |
| `GOOGLE_CLIENT_ID` | API | Owner, only for Google sign-in; not in the blueprint | `server/index.js` |
| `VITE_GOOGLE_CLIENT_ID` | API, during the build | Owner, the same value as `GOOGLE_CLIENT_ID` | `client/src/landing/Landing.jsx` |

Leave `CORS_ORIGIN` unset: the pages and the API share one address. `FOCUSFLOW_TEST`, `EXTRACT_FAULT` and `GEMINI_API_BASE` must not be set. Every other setting is optional and is named below.

### Optional settings

None is needed for a first deployment: the code has a default for each. The meaning and default of each are in the table under Settings in `docs/OPERATIONS.md`. `server/tests/staging.test.mjs` fails if the code reads a variable that neither this page nor `render.yaml` names.

| Purpose | Variables |
|---|---|
| Allowances for model calls | `AI_DAILY_GLOBAL_LIMIT`, `AGENTS_DAILY_CALLS`, `AGENTS_DAILY_ATTEMPTS`, `AGENTS_REFILE_PER_HOUR` |
| Calls to the model | `GOOGLE_API_KEY` (only in place of `GEMINI_API_KEY`), `GEMINI_VERTEX_EXPRESS`, `GEMINI_TIMEOUT_MS`, `GEMINI_RETRY_BASE_MS`, `FOCUSFLOW_MAX_ATTEMPTS`, `AGENTS_LIVE_CALL_LIMIT`, `AGENTS_LIVE_ATTEMPT_LIMIT` |
| The agents queue | `AGENTS_CONCURRENCY`, `AGENTS_MAX_WAITING`, `AGENTS_JOB_TIMEOUT`, `AGENTS_POLL_MS` |
| Uploads | `MAX_UPLOAD_MB`, `MAX_PAGES`, `MAX_CHARS`, `MAX_UPLOAD_CALLS`, `MAX_UPLOAD_JOBS`, `MAX_UPLOADS_IN_FLIGHT`, `GROUP_CHARS`, `CARDS_PER_CALL`, `UPLOAD_DIR` (not used when `S3_BUCKET` is set) |
| Reading files | `EXTRACT_SECONDS`, `PAGE_SECONDS`, `EXTRACT_MEMORY_MB`, `MAX_MEGAPIXELS`, `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES`, `DOC_ENGINE`, `TEXT_MIN`, `OCR_MIN`, `LOCAL_TAGGER`, `LOCAL_TAGGER_SECONDS` |
| Ask your notes | `NOTES_INDEX`, `NOTES_INDEX_DIR`, `NOTES_TIMEOUT_MS`, `NOTES_MEMORY_MB`, `NOTES_CHUNK_CHARS`, `NOTES_CHUNK_OVERLAP`, `RETRIEVAL_MIN_SCORE` |
| Limits for one account or address | `WRITES_PER_MINUTE`, `ATTEMPTS_PER_DAY`, `MAX_STORED_ANSWERS`, `MAX_MISTAKES`, `MAX_STUDY_TIMES`, `MAX_SELF_RATINGS`, `SOCKETS_PER_ACCOUNT`, `SOCKETS_PER_ADDRESS`, `SOCKET_MAX_BYTES`, `ROOM_PROGRESS_PER_MINUTE` |
| Sign-in | `SESSION_MAX_DAYS`, `PWNED_CHECK`, `OPEN_EXAMS` |
| Set by the code itself, to stop reports to other companies | `CREWAI_DISABLE_TELEMETRY`, `OTEL_SDK_DISABLED`, `ORT_DISABLE_TELEMETRY`, `LANGSMITH_TRACING`, `LANGCHAIN_TRACING_V2` |
| Certificates for calls out of the agents service | `SSL_CERT_FILE`, `SSL_CERT_DIR` (default: the list that comes with the `certifi` library) |
| Outside production only | `SERVE_CLIENT` |

The API listens on `127.0.0.1` unless `HOST` is set. With `0.0.0.0`, only the proxy may reach the port: a caller who reaches it directly can write any address into `X-Forwarded-For` and pass the per-address limits.

## Secrets

Generate fresh values for production; do not reuse the development ones. Run this once each for `JWT_SECRET`, `AGENTS_TOKEN` and `ALLOWANCE_SALT`, and put each straight into the host's secret store:

```
openssl rand -hex 32
```

## Health checks

- API: `GET /api/health` answers 200 with `{"ok": true}` when the database is connected, otherwise 503. With the `x-agents-token` header it also reports the agents service, the model and the file store.
- Agents: `GET /health` answers 200. Model and key details are given only to a caller with the token.

## What the tests show

| Rule in production | Test |
|---|---|
| The session cookie is `Secure`, `HttpOnly` and `SameSite=Strict` | `server/tests/http.test.mjs`, "a sign-in is a cookie the page cannot read" |
| A visitor's address is counted behind one or two proxies, and a made-up one is ignored | `server/tests/staging.test.mjs` |
| No other site may read an answer, even with `CORS_ORIGIN=*` | `server/tests/staging.test.mjs`, `http.test.mjs` |
| A failure tells the browser one general sentence, without a stack or a path | `server/tests/http.test.mjs`, "a failure inside a route tells the browser nothing of its cause" |
| Every agents route but `/health` refuses a caller without `AGENTS_TOKEN`; without the token the service does not start | `agents/tests/test_service.py`, `Production` |
| The blueprint sets what production start-up asks for, holds no secret, and has one instance of each service | `server/tests/staging.test.mjs` |
| On Linux the reader is ended by its own memory (`memory_used` in `agents/extract.py`), not that of its parent | `agents/tests/test_limits.py`, `Memory`; passed on Linux in CI run 23, commit `a786c99` |

## Steps for the owner

None of these steps has been carried out. Put secrets only in the host's secret store.

1. **Check the code.** `npm run verify`. Every row must read `pass`. Merge to `main` and push: the blueprint deploys `main`.
2. **File storage (Amazon S3).** Follow steps 1 to 9 of section 2a in `docs/CONNECTIONS.md`, but keep the values for step 5 and not in `.env`. Before going on, check all four:
   - the bucket is private, with ACLs disabled;
   - Block all public access is on;
   - default encryption is on (SSE-S3);
   - one user, made for this app, may list, get, put and delete in this bucket and has no other right.

   Cloudflare R2 is the alternative: section 2b, steps 1 to 6.
3. **Database.** In Atlas, create a cluster and a database user for this application only, with read and write access to its one database. Take the `mongodb+srv://` address, with the user, the password (percent-encoded) and a database name in it.
4. **Secrets.** Make `JWT_SECRET`, `AGENTS_TOKEN` and `ALLOWANCE_SALT` as shown above.
5. **Render.** Check the region and the plans in `render.yaml`: they decide the cost. Then create a Blueprint from the repository and type in the values it asks for. The agents plan is meant to have 2 GB (UNVERIFIED). The service has peaked at 811 MB with the topic tagger loaded, and two files may be read at once at up to 1,024 MB each, so the worst case is about 2.9 GB: for more than light use choose a larger plan.
6. **Database access.** In Atlas, allow only the outbound addresses that Render shows for the API service. Until then `/api/health` answers 503 and Render will not call the API healthy.
7. **Proxies.** Run the check under TRUST_PROXY in `docs/OPERATIONS.md` and correct the number in `render.yaml`. `1` is the cautious start: if it is too low, visitors share one count, but no one can invent an address.
8. **Health.** `curl https://<address>/api/health` answers `{"ok":true}`. With the header `x-agents-token` it must also show `agents: true` and `storage: "s3"`.
9. **Google sign-in, if wanted.** Set both Google variables, add `https://<address>` to the authorised JavaScript origins of the OAuth client, and deploy again.
10. **One live run.** `API_URL=https://<address> node scripts/smoke_live.mjs`. It spends about four model calls and deletes its own account. Then follow section 2 of `docs/SMOKE.md` on the public address.
11. **Backups.** Schedule `scripts/backup.mjs` and decide how long copies are kept.
12. **The regions.** Fill in both regions in `client/src/lib/owner.js`. Until then `npm --prefix client run build:production`, the build for the public site, is refused.
13. **Before inviting anyone.** Read the public pages again beside `docs/CLAIMS.md`, set a new `Expires` in `client/public/.well-known/security.txt` (no more than a year ahead), and decide what to do about password reset: there is none.

The agents service fetches its reading models (about 57 MB) and the topic tagger (about 135 MB) on first use, and its search index is a cache: all are lost at a deployment and made again.
