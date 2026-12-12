# Deployment readiness

This is a checklist, not a record: nothing here has been carried out or checked against a hosting service.

## Environment variables (names only)

| Service | Required | Optional |
|---|---|---|
| API (`server/`) | `NODE_ENV=production`, `MONGO_URL`, `JWT_SECRET`, `AGENTS_TOKEN`, `AGENTS_URL` | `PORT`, `TRUST_PROXY`, `CORS_ORIGIN`, `RATE_LIMIT_STORE`, `PWNED_CHECK`, `GOOGLE_CLIENT_ID`, `S3_BUCKET`, `S3_ENDPOINT`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `UPLOAD_DIR`, `MAX_UPLOAD_MB`, `MAX_PAGES`, `MAX_CHARS`, `MAX_UPLOAD_CALLS`, `MAX_UPLOAD_JOBS`, `AGENTS_DAILY_CALLS`, `AGENTS_POLL_MS`, `SERVE_CLIENT` |
| Agents (`agents/`) | `GEMINI_API_KEY`, `AGENTS_TOKEN` | `FOCUSFLOW_MODEL`, `FOCUSFLOW_FALLBACK_MODEL`, `GEMINI_VERTEX_EXPRESS`, `GEMINI_TIMEOUT_MS`, `AGENTS_MAX_JOBS`, `AGENTS_JOB_TIMEOUT` |
| Client, at build time | | `VITE_GOOGLE_CLIENT_ID` |

## Secrets

Generate fresh values for production; do not reuse the development ones. Run this once for `JWT_SECRET` and once for `AGENTS_TOKEN`, and put each straight into the host's secret store:

```
openssl rand -hex 32
```

## Health checks

- API: `GET /api/health` answers 200 with `{"ok": true}` when the database is connected, otherwise 503. With the `x-agents-token` header it also reports the agents service, the model and the file store.
- Agents: `GET /health` answers 200. Model and key details are given only to a caller with the token.

## Steps for the owner

1. File storage: create a private R2 bucket and a token restricted to it, following section 2a of `docs/CONNECTIONS.md`.
2. Database: create a managed MongoDB with a user for this application only, and restrict network access to the API.
3. API host: `cd client && npm ci && npm run build`, then `cd server && npm ci --omit=dev && node index.js`. With `NODE_ENV=production` the API also serves the built client. Serve it over HTTPS and set `TRUST_PROXY` behind a proxy.
4. Agents host: Python 3.11 to 3.13, `pip install -r agents/requirements.txt`, then `uvicorn service:app --port 8001` from `agents/`. Keep it off the public internet.
5. Google sign-in, if wanted: add the production address to the authorised origins of the OAuth client.
6. Check `/api/health`, then run `API_URL=<address> node scripts/e2e_live.mjs` once (it spends model calls and removes its account).
7. Backups: schedule `scripts/backup.mjs` and decide how long copies are kept.
8. Before inviting anyone: review the privacy notice, and decide on password reset.
