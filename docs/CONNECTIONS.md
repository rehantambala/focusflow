# Connecting FocusFlow to outside services

This guide covers three connections that are off by default: Google sign-in, file storage in the cloud, and settings for a public server.
Nothing here has been carried out. No account was created and no key was requested.

**How to read the marks.**
- *Confirmed in the code* means the variable name and behaviour were read from this repository (`server/index.js`, `client/src`, `.env.example`).
- **UNVERIFIED** means it depends on a provider's website, which changes without notice and was not opened while this guide was written. Follow the steps, and if a screen differs, trust the provider's own current documentation.

Put every value in the `.env` file at the project root. Never commit it, never paste a key into a message, and restart `node scripts/dev.mjs` after any change.

---

## 1. Google sign-in

Without these two variables the Google button is not shown and the server does not accept Google credentials.

**Variables** (confirmed in the code)

| Variable | Read by | Value |
|---|---|---|
| `GOOGLE_CLIENT_ID` | API server | the OAuth client ID, ending `.apps.googleusercontent.com` |
| `VITE_GOOGLE_CLIENT_ID` | the client at build and start | the same value |

Both must hold the **same** client ID. The server checks every Google credential against `GOOGLE_CLIENT_ID`; the browser needs `VITE_GOOGLE_CLIENT_ID` to draw the button. When `GOOGLE_CLIENT_ID` is set, the server also allows Google's script in its content security policy (confirmed in the code).

**Steps** (all **UNVERIFIED**: Google changes this console often)

1. Open the Google Cloud console and sign in with the Google account that should own the project.
2. Create a project, or choose an existing one, from the project selector at the top.
3. Open **APIs & Services**, then **OAuth consent screen** (it may now be called **Google Auth Platform**).
4. Choose **External**. Enter the app name (FocusFlow), a support email and a developer contact email. Save.
5. Leave the app in **Testing** while you try it, and add your own address under **Test users**. Only listed addresses can sign in while it is in Testing. Move to **In production** only when you are ready for anyone to sign in.
6. Open **APIs & Services**, then **Credentials**, then **Create credentials**, then **OAuth client ID**.
7. For **Application type** choose **Web application**. Name it, for example, "FocusFlow web".
8. Under **Authorised JavaScript origins** add both `http://localhost` and `http://localhost:5173` (the client during development). Google's setup guide, read on 12 December 2026, asks for both.
9. Leave **Authorised redirect URIs** empty. The button uses the Google Identity Services pop-up flow, which needs an origin and no redirect (confirmed in the code: the client loads Google's script and calls `renderButton`; no redirect route exists).
10. Click **Create**. Copy the **Client ID** only. The client secret is not used by this app.
11. In `.env` set `GOOGLE_CLIENT_ID=` and `VITE_GOOGLE_CLIENT_ID=` to that ID.
12. Restart the services and open http://localhost:5173. The "Continue with Google" button should appear on the sign-in page.

**Headers** (confirmed in the code): when `GOOGLE_CLIENT_ID` is set, the server sends `Cross-Origin-Opener-Policy: same-origin-allow-popups` and `Referrer-Policy: strict-origin-when-cross-origin`, which Google's pop-up needs or recommends.

**For a public address:** add its exact origin (for example `https://study.example.org`, with no trailing slash) to **Authorised JavaScript origins** as well. Changes can take several minutes to apply (**UNVERIFIED**).

**If the button does not appear:** check that `VITE_GOOGLE_CLIENT_ID` is set and the client was restarted (it is read when Vite starts), and that the page origin matches one in the list exactly, including the port.

---

## 2. File storage in the cloud (Cloudflare R2 or Amazon S3)

By default, uploaded files are kept on disk in `UPLOAD_DIR` (default `./uploads`). Setting `S3_BUCKET` moves new uploads to a bucket. `GET /api/health` then reports `storage: "s3"` instead of `"disk"` (confirmed in the code).

**Variables** (confirmed in the code unless marked)

| Variable | Purpose |
|---|---|
| `S3_BUCKET` | the bucket name. Setting it switches storage on. |
| `AWS_REGION` | region. Defaults to `ap-south-1` if unset. For R2 use `auto` (**UNVERIFIED**). |
| `AWS_ACCESS_KEY_ID` | access key ID, read by the AWS library |
| `AWS_SECRET_ACCESS_KEY` | secret access key, read by the AWS library |
| `S3_ENDPOINT` | only for R2 or another S3-compatible service. Leave unset for Amazon S3. When set, path-style addressing is used (confirmed in the code). |

The two `AWS_` key variables are read by the AWS software library rather than by this repository's own code, so their use here is **UNVERIFIED** until tried.

### 2a. Cloudflare R2 (all steps UNVERIFIED)

1. Sign in to the Cloudflare dashboard and open **R2 Object Storage**. R2 may ask for a payment method even for the free allowance.
2. Click **Create bucket**. Give it a name (for example `focusflow-uploads`). Keep it **private**. Do not enable public access.
3. Note your **Account ID** (shown on the R2 overview page).
4. Open **Manage R2 API Tokens**, then **Create API token**.
5. Give it **Object Read & Write** permission, and restrict it to the one bucket.
6. Create it, and copy the **Access Key ID** and **Secret Access Key** straight into `.env`. The secret is shown only once.
7. Set in `.env`:
   - `S3_BUCKET=` the bucket name
   - `S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`
   - `AWS_REGION=auto`
   - `AWS_ACCESS_KEY_ID=` and `AWS_SECRET_ACCESS_KEY=` from step 6
8. Restart, then open `/api/health` (signed in as a local developer) and check `storage` reads `s3`.
9. Upload a small note. Check that the object appears in the bucket, then delete the file in the app and check that it disappears from the bucket (the server deletes the object when a file is deleted; confirmed in the code).

### 2b. Amazon S3 (all steps UNVERIFIED)

1. Sign in to the AWS console, choose a region (for India, **Asia Pacific (Mumbai) ap-south-1**), and open **S3**.
2. **Create bucket**. Keep **Block all public access** switched on.
3. Open **IAM**, then **Users**, then **Create user**. Do not give it console access.
4. Attach a policy that allows only `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on `arn:aws:s3:::YOUR-BUCKET/*`. Nothing else.
5. Open the user, then **Security credentials**, then **Create access key**, choose **Application running outside AWS**, and copy the two values straight into `.env`.
6. Set `S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Leave `S3_ENDPOINT` unset.
7. Restart and test as in 2a, steps 8 and 9.

**Not covered by this code (flag for later):** files already stored on disk are not moved to the bucket automatically.

---

## 3. Running on a public address

These are the settings that matter once the app is reachable by strangers. The server refuses to start in production without the first two (confirmed in the code).

| Variable | Setting |
|---|---|
| `NODE_ENV` | `production`. Turns on Secure cookies, requires the secrets below, and serves the built client from the same address. |
| `JWT_SECRET` | a **fresh** random string of at least 32 characters (48 or more is better). Do not reuse the development value. |
| `AGENTS_TOKEN` | a **fresh** random string of at least 16 characters (48 or more is better). The same value must be in the API and in the agents service. |
| `RATE_LIMIT_STORE` | `mongo`. Keeps sign-in and upload limits in MongoDB so that every server process shares them. |
| `CORS_ORIGIN` | leave unset if the server also serves the client. Otherwise the exact origins, separated by commas. |
| `TRUST_PROXY` | required in production: the number of proxies in front of the API (for example `1`), so limits count real visitors. See `docs/OPERATIONS.md`. |
| `SERVE_CLIENT` | `true` to serve the built client without `NODE_ENV=production`. |
| `PWNED_CHECK` | `true` to refuse passwords found in known breaches (sends a partial hash to a third party; confirm that is acceptable before switching it on). |

**Make the secrets** (run it twice, once for each, and paste the output into `.env` only):

```
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**Secure cookies.** The sign-in cookie is `httpOnly`, `sameSite: strict`, and `secure` whenever `NODE_ENV=production` (confirmed in the code). A Secure cookie is only sent over HTTPS, so the public address must use HTTPS. Terminate HTTPS at your proxy or host. On plain `http://` in production, sign-in will appear to succeed and then fail.

**Checklist before opening it up**
1. `.env` is not in version control, and the Gemini key is the production key.
2. `JWT_SECRET` and `AGENTS_TOKEN` are new, long, and different from each other.
3. `RATE_LIMIT_STORE=mongo`, and MongoDB is not reachable from the internet.
4. The agents service (port 8001) is not reachable from the internet. Only the API should reach it.
5. The address uses HTTPS, and `TRUST_PROXY` matches the proxy in front.
6. If Google sign-in is on, the public origin is in the authorised origins (section 1).
7. `/api/health` shows only `ok` to a stranger (confirmed in the code) and the full detail to you.

**UNVERIFIED:** hosting-provider steps (domain, certificate, firewall) depend on where you host and are not covered here.
