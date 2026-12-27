# Changing keys

How to change each secret the code reads, and what to do if one leaked. Names only: no value belongs in this file. Provider steps are not described, because they change; use the provider's own documentation.

The settings are read from the environment, or from `.env` at the project root in development. Where each one is set in production is not recorded in the repository: "owner to fill".

## Secrets and account settings

| Setting | Protects | Where set | What breaks when it changes |
|---|---|---|---|
| `JWT_SECRET` | The sign-in cookie and room tickets. Whoever holds it can sign in as anyone | owner to fill | Everyone is signed out at once and signs in again. Room tickets (60 seconds) stop. No stored data is lost |
| `AGENTS_TOKEN` | The agents service, and so the model key's spending | owner to fill; the same value in the API and the agents service | Until both have the new value, uploads, questions and notes fail with "not set up correctly". Reviews and plans go on |
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`, read when the first is absent) | The model account and its bill | owner to fill; agents service only | Work under way fails with a recorded reason and can be tried again. In production a refused key stops the agents service at start-up |
| `MONGO_URL` | All stored data. It carries the database user and password | owner to fill; API only, and the backup and reindex scripts | A wrong value: every `/api` route answers 503 until it connects. An old password that is removed too early cuts the running API off |
| `ALLOWANCE_SALT` | The link between an address and its daily count of model calls | owner to fill; API only | Each person's count for the day starts again, so the limit against abuse is weaker until the next reset. The count for the whole service (`AI_DAILY_GLOBAL_LIMIT`) does not use the salt and goes on |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (read by the AWS library) | The uploaded files in the bucket | owner to fill; API only | Uploads fail, stored files cannot be read again, and an account with files cannot be deleted until the new pair works |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Not a secret: it names the application that Google sign-in tokens must be made for | owner to fill; the first in the API, the second when the client is built | Google sign-in fails until both have the same new value and the client is built again. Existing sign-ins go on. Accounts are matched by Google's fixed id for the person |

## Safe order

Make new random values with `openssl rand -hex 32`, straight into the host's secret store. Take a backup before a change to the database.

1. **`JWT_SECRET`**: choose a quiet hour, change it, restart the API, sign in. There is no period in which both the old and the new value work.
   Another way to sign everyone out, when the secret itself is not in doubt: raise `tokenVersion` by one on every user record. Each cookie carries the version it was made with, so all earlier ones stop. For one person, a sign-out or a change of password does the same. This does not help if the secret leaked, because a new cookie can still be forged.
2. **`AGENTS_TOKEN`**: wait until no upload is being read, change it in both services, restart the agents service, then the API.
3. **`GEMINI_API_KEY`**: make the new key, set it, restart the agents service, check that `node scripts/check.mjs` finds the model, then revoke the old key.
4. **`MONGO_URL`**: add a second database user with the same rights, set the new address, restart the API, check `/api/health`, then remove the old user.
5. **S3 keys**: make a second pair with the same rights, set it, restart the API, upload and delete one test file, then remove the old pair.
6. **`ALLOWANCE_SALT`**: only if it leaked. Change it just before the daily reset, and restart the API.
7. **`GOOGLE_CLIENT_ID`**: set both names, build the client, restart the API, sign in once with Google.

## If a key leaked

1. Revoke or replace that key first, in the order above, but without waiting for a quiet hour. A key that was pushed is known, even if the commit is removed later.
2. For `JWT_SECRET`, change the secret. For the database or the bucket, remove the old user or pair as soon as the new one works.
3. Look at what the key could reach since the day it leaked: the provider's usage and bill, sign-ins to the database, reads of the bucket, and the API's log.
4. Find where it is: `npm run secrets:scan` gives the rule, file, commit and line, and hides the value. Take it out of the current files and put it in the environment.
5. If the logs show that personal data was read, get advice on whom to tell, and by when.
6. Decide whether to rewrite the history. **This is the owner's decision.** It changes every later commit and every copy of the repository, and does not make a key safe again: step 1 does. Nothing here does it for you.
7. Write down the date, the key's name, how it leaked and what was changed.

## Settings that hold no secret

They can be changed at any time with a restart; `docs/OPERATIONS.md` says what each one does.

- **Where things are**: `AGENTS_URL`, `API_URL`, `HOST`, `PORT`, `AGENTS_PORT`, `API_PORT`, `CLIENT_PORT`, `UPLOAD_DIR`, `NOTES_INDEX_DIR`, `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION`, `SSL_CERT_FILE`, `SSL_CERT_DIR`.
- **These protect something without being secret** (a wrong value weakens the service): `NODE_ENV`, `TRUST_PROXY`, `RATE_LIMIT_STORE`, `CORS_ORIGIN`, `PWNED_CHECK`, `SESSION_MAX_DAYS`, `SERVE_CLIENT`, `AI_DAILY_GLOBAL_LIMIT`, `AGENTS_DAILY_CALLS`, `AGENTS_DAILY_ATTEMPTS`, `AGENTS_REFILE_PER_HOUR`, `ATTEMPTS_PER_DAY`, `WRITES_PER_MINUTE`, `ROOM_PROGRESS_PER_MINUTE`, `SOCKET_MAX_BYTES`, `SOCKETS_PER_ACCOUNT`, `SOCKETS_PER_ADDRESS`.
- **Limits on files and storage**: `MAX_CHARS`, `MAX_MEGAPIXELS`, `MAX_MISTAKES`, `MAX_PAGES`, `MAX_SELF_RATINGS`, `MAX_STORED_ANSWERS`, `MAX_STUDY_TIMES`, `MAX_UNZIPPED_MB`, `MAX_UPLOAD_CALLS`, `MAX_UPLOAD_JOBS`, `MAX_UPLOAD_MB`, `MAX_UPLOADS_IN_FLIGHT`, `MAX_ZIP_ENTRIES`, `EXTRACT_MEMORY_MB`, `EXTRACT_SECONDS`, `PAGE_SECONDS`.
- **Reading, model and search**: `CARDS_PER_CALL`, `GROUP_CHARS`, `DOC_ENGINE`, `OCR_MIN`, `TEXT_MIN`, `LOCAL_TAGGER`, `LOCAL_TAGGER_SECONDS`, `HF_HUB_OFFLINE`, `FOCUSFLOW_MODEL`, `FOCUSFLOW_FALLBACK_MODEL`, `FOCUSFLOW_MAX_ATTEMPTS`, `GEMINI_RETRY_BASE_MS`, `GEMINI_TIMEOUT_MS`, `GEMINI_VERTEX_EXPRESS`, `AGENTS_CONCURRENCY`, `AGENTS_JOB_TIMEOUT`, `AGENTS_MAX_WAITING`, `AGENTS_POLL_MS`, `AGENTS_LIVE_CALL_LIMIT`, `AGENTS_LIVE_ATTEMPT_LIMIT`, `NOTES_CHUNK_CHARS`, `NOTES_CHUNK_OVERLAP`, `NOTES_INDEX`, `NOTES_MEMORY_MB`, `NOTES_TIMEOUT_MS`, `RETRIEVAL_MIN_SCORE`.
- **Set by the code itself**: `CREWAI_DISABLE_TELEMETRY`, `OTEL_SDK_DISABLED`, `ORT_DISABLE_TELEMETRY`, `LANGSMITH_TRACING`, `LANGCHAIN_TRACING_V2`.
- **Tests only, never in production**: `FOCUSFLOW_TEST`, `EXTRACT_FAULT`, `GEMINI_API_BASE`, and those of the browser tests (`BASE`, `CHROME`, `ENGINE`, `ENGINES`, `AXE_JS`, `OUT`, `EXAM`, `PDF`, `PART`, `CUT`, `THEMES`, `WIDTHS`, `LANGUAGE`, `LANGUAGES`).
