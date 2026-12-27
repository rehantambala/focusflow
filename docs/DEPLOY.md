# Deployment readiness

This is a checklist, not a record: nothing here has been carried out or checked against a hosting service.

## Environment variables (names only)

| Service | Required | Optional |
|---|---|---|
| API (`server/`) | `NODE_ENV=production`, `MONGO_URL`, `JWT_SECRET`, `AGENTS_TOKEN`, `ALLOWANCE_SALT`, `AGENTS_URL`, `TRUST_PROXY`, `RATE_LIMIT_STORE=mongo` | `HOST`, `PORT`, `CORS_ORIGIN`, `PWNED_CHECK`, `GOOGLE_CLIENT_ID`, `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `UPLOAD_DIR`, `MAX_UPLOAD_MB`, `MAX_PAGES`, `MAX_CHARS`, `MAX_UPLOAD_CALLS`, `MAX_UPLOAD_JOBS`, `AGENTS_DAILY_CALLS`, `AI_DAILY_GLOBAL_LIMIT`, `AGENTS_POLL_MS`, `SERVE_CLIENT` |
| Agents (`agents/`) | `GEMINI_API_KEY`, `AGENTS_TOKEN` | `FOCUSFLOW_MODEL`, `FOCUSFLOW_FALLBACK_MODEL`, `GEMINI_VERTEX_EXPRESS`, `GEMINI_TIMEOUT_MS`, `AGENTS_CONCURRENCY`, `AGENTS_MAX_WAITING`, `AGENTS_JOB_TIMEOUT`, `LOCAL_TAGGER`, `LOCAL_TAGGER_SECONDS`, `HF_HOME` |
| Client, at build time | | `VITE_GOOGLE_CLIENT_ID` |

Each setting, with its meaning and default, is in the table under Settings in `docs/OPERATIONS.md`.

The API listens on `127.0.0.1` unless `HOST` is set. A host that sends traffic to it from outside the machine (Render, or a container) needs `HOST=0.0.0.0`. Only the proxy may then reach the port: a caller who reaches it directly can write any address into `X-Forwarded-For` and pass the per-address limits.

## Secrets

Generate fresh values for production; do not reuse the development ones. Run this once each for `JWT_SECRET`, `AGENTS_TOKEN` and `ALLOWANCE_SALT`, and put each straight into the host's secret store:

```
openssl rand -hex 32
```

## Health checks

- API: `GET /api/health` answers 200 with `{"ok": true}` when the database is connected, otherwise 503. With the `x-agents-token` header it also reports the agents service, the model and the file store.
- Agents: `GET /health` answers 200. Model and key details are given only to a caller with the token.

## Steps for the owner

No hosting service has been chosen, and none of these steps has been carried out: all are UNVERIFIED. `<...>` marks a value to fill in. Put secrets only in the host's secret store.

1. **Check the code.** `npm run verify` on the machine that has the repository. Every row must read `pass`.
2. **File storage (R2).** Follow steps 1 to 6 of section 2a in `docs/CONNECTIONS.md`: a private bucket and a token restricted to it. Keep the two keys for step 5. Without them, uploads stay on the API host's disk and may be lost at a restart.
3. **Database.** Create a managed MongoDB, a database user for this application only, and allow network access only from the API host. Keep the connection string for step 5.
4. **Secrets.** Run `openssl rand -hex 32` three times: for `JWT_SECRET`, `AGENTS_TOKEN` and `ALLOWANCE_SALT`. Do not reuse the development values.
5. **Agents service.** On a host with Python 3.11 to 3.13, not reachable from the public internet:

   ```
   cd agents
   python3.12 -m venv .venv && .venv/bin/pip install --require-hashes -r requirements.lock
   .venv/bin/uvicorn service:app --host <private address> --port 8001
   ```

   Set `GEMINI_API_KEY` and `AGENTS_TOKEN`. Allow at least 2 GB of memory (an estimate, UNVERIFIED: the service peaked at 811 MB with the topic tagger loaded, and a file is read in a separate process). The text recogniser downloads about 57 MB of models on first use, and the topic tagger 135 MB. Keep `HF_HOME` on a disk that lasts, or the second is fetched again after each deployment; `LOCAL_TAGGER=off` does without it.
   On Linux, do not deploy a version older than the `memory_used` guard in `agents/extract.py`: the old guard counted the parent's peak, so once the service had passed 1,024 MB uploads could fail whatever the file. The new guard is UNVERIFIED on Linux until CI has run it.
   Check: `curl http://<private address>:8001/health` answers 200 from the API host and cannot be reached from elsewhere.
6. **API and client.** On a host with Node 20.19 or later:

   ```
   cd client && npm ci && npm run build && cd ..
   cd server && npm ci --omit=dev && node index.js
   ```

   Set `NODE_ENV=production`, `MONGO_URL`, `JWT_SECRET`, `AGENTS_TOKEN`, `ALLOWANCE_SALT`, `AGENTS_URL=http://<private address>:8001`, `TRUST_PROXY=1` behind one proxy, and the storage values `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION=auto`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`. The API serves the built client, so one public address is enough. For Google sign-in, set `VITE_GOOGLE_CLIENT_ID` before the build.
7. **HTTPS.** Put the API behind the host's HTTPS address. Sign-in cookies are sent only over HTTPS in production.
8. **Health.** `curl https://<address>/api/health` answers `{"ok":true}`. With the header `x-agents-token` it also reports the agents service and the file store, which must read `s3`.
9. **Google sign-in, if wanted.** Add `https://<address>` to the authorised JavaScript origins of the OAuth client, and set `GOOGLE_CLIENT_ID`.
10. **One live run.** `API_URL=https://<address> node scripts/smoke_live.mjs`. It spends about three model calls and deletes its own account. Then follow section 2 of `docs/SMOKE.md` on the public address.
11. **Backups.** Schedule `scripts/backup.mjs` and decide how long copies are kept.
12. **Before inviting anyone.** Review the privacy notice, and decide what to do about password reset: there is none.
