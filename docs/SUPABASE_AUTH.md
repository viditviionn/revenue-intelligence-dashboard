# Supabase Auth — integration guide

This app ships a full auth flow (sign-up → email OTP → login, plus forgot/reset
password) with session management and protected routes. The code is already
wired; this doc is the one-time Supabase + email setup that makes it work, in the
order you should do it.

## What's already in the codebase

| Concern | File |
| --- | --- |
| Supabase client (session persistence, auto-refresh, PKCE) | `src/lib/supabase.ts` |
| Auth context + actions (`useAuth`) | `src/lib/auth.tsx` |
| Route guards (`RequireAuth`, `RedirectIfAuthed`) | `src/components/auth/guards.tsx` |
| Screens (Login, Signup, VerifyOtp, Forgot, Reset) | `src/components/auth/*` |
| OTP length constant (`OTP_LENGTH`) | `src/components/auth/VerifyOtp.tsx` |
| Router + animated transitions | `src/App.tsx` |
| Providers mounted (`BrowserRouter`, `AuthProvider`) | `src/main.tsx` |

Routes: `/login`, `/signup`, `/verify`, `/forgot-password`, `/reset-password`,
and `/*` (the protected dashboard).

---

## 1. Create the project

1. <https://supabase.com/dashboard> → **New project**. Pick a name, database
   password, and region.
2. Wait for it to provision (~2 min).

## 2. Grab the API keys

**Project Settings → API**. Copy:

- **Project URL** → `VITE_SUPABASE_URL`
- **anon / public** key → `VITE_SUPABASE_ANON_KEY`

The anon key is meant to be public (it ships in the browser bundle) — Row-Level
Security, not secrecy, protects your data. Never put the **service_role** key in
frontend code.

## 3. Configure the frontend env

```bash
cp .env.example .env.local
```

Fill in the two values. Vite loads `.env.local` automatically; restart
`npm run dev` after editing it.

## 4. Email + URL settings

**Authentication → Sign In / Providers → Email**:

- Enable the **Email** provider.
- Turn **Confirm email** ON (this is what triggers the verification email the
  `/verify` screen consumes).
- Optional: set **minimum password length** to `8` to match the client.

**Authentication → URL Configuration**:

- **Site URL**: `http://localhost:5173` for dev (your prod domain later).
- **Redirect URLs**: add every origin you'll use, e.g. `http://localhost:5173/**`
  and `https://yourdomain.com/**`. The password-reset email redirects to
  `/reset-password`, so its origin must be allow-listed. (Signup OTP uses a code,
  not a redirect, so it doesn't depend on this.)

## 5. Set up custom SMTP (required to customise auth emails)

Supabase gates auth-email **template editing** behind a custom SMTP provider, and
its built-in sender only reliably delivers to your own team address and is heavily
rate-limited. So SMTP is required for the OTP flow *and* for production.

Quickest free option — **Resend** (3,000 emails/mo):

1. Sign up at <https://resend.com>.
2. **API Keys → Create API Key**, copy it (`re_…`) — Resend shows the full value
   **only once**, so save it now.
3. Supabase → **Authentication → Emails → SMTP Settings** → enable **Custom SMTP**:

   | Field | Value |
   | --- | --- |
   | Host | `smtp.resend.com` |
   | Port | `465` (SSL) or `587` (STARTTLS) |
   | Username | `resend` (the literal word — **not** your project name) |
   | Password | your Resend API key (`re_…`) |
   | Sender email | `noreply@yourdomain.com` (must be on the verified domain, step 6) |
   | Sender name | `Atlas` |

   Note: after saving, the Password field renders **blank** on reload for security
   — that's normal, don't re-save it blank.

Any SMTP provider works (SendGrid, SES, Postmark, Gmail app password…); Resend is
just the fastest.

## 6. Verify your sending domain (DNS)

To send from `@yourdomain.com`, verify the domain in **Resend → Domains → Add
Domain**. Resend shows three DNS records; add them at your DNS host (GoDaddy,
Cloudflare, etc.):

| Type | Name / Host | Value | Priority |
| --- | --- | --- | --- |
| TXT | `resend._domainkey` | the DKIM `p=…` key Resend shows | — |
| MX | `send` | `feedback-smtp.<region>.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |

Gotchas:

- **Don't append the domain to the Name field** — GoDaddy/most hosts add it
  automatically. Enter `resend._domainkey` and `send`, not
  `resend._domainkey.yourdomain.com`.
- Copy the DKIM value in **full** (it's long; truncation breaks verification).
- After saving the records, click **"Verify DNS Records"** in Resend. Status stays
  **"Not Started"** until you click it — Resend does not auto-detect. It then
  flips to **Verified** (usually within minutes).
- Sanity-check propagation yourself:
  `nslookup -type=TXT resend._domainkey.yourdomain.com 8.8.8.8`

To test **without** a domain, set the SMTP sender to Resend's sandbox
`onboarding@resend.dev` — but it only delivers to your own Resend signup email.

## 7. Make the confirmation email send a CODE, not a link

With SMTP enabled, template editing is unlocked. By default the "Confirm signup"
template shows a magic **link** (`{{ .ConfirmationURL }}`). Our `/verify` screen
wants a **code**, so edit it.

**Authentication → Emails → Templates → Confirm signup** — use the token and drop
the link (clicking the link would bypass the OTP screen and log the user in):

```html
<h2>Confirm your signup</h2>
<p>Enter this code in the app to verify your email:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px;margin:16px 0">{{ .Token }}</p>
<p style="color:#888;font-size:13px">This code expires in 1 hour. If you didn't sign up, ignore this email.</p>
```

The **Reset password** template keeps its link (`{{ .ConfirmationURL }}`) — the
reset flow is link-based. The link lands on `/reset-password`, where
`detectSessionInUrl` exchanges the code and the user sets a new password.

## 8. ⚠️ Match the OTP length

The code's OTP input length **must equal** Supabase's configured OTP length, or
the client submits a truncated (wrong) token and every verify fails — even though
the email arrived fine.

- Supabase's length lives at **Authentication → Sign In / Providers → Email →
  "Email OTP Length"** (commonly 6 or 8).
- The client's length is the `OTP_LENGTH` constant in
  `src/components/auth/VerifyOtp.tsx`.

Set both to the same number. This project ships `OTP_LENGTH = 8`. If your project
issues 6-digit codes, change the constant to `6` (or set Supabase to 8).

## 9. Run it

```bash
npm install       # if you haven't
npm run dev
```

Visit `http://localhost:5173` → redirected to `/login`. Create an account → enter
the code from the email on `/verify` → land on the dashboard. The session persists
across reloads and refreshes automatically.

---

## How the flow works (session lifecycle)

- `supabase-js` stores the session in `localStorage` and refreshes the access
  token before expiry (`autoRefreshToken`, `persistSession`).
- `AuthProvider` calls `getSession()` once on mount, then subscribes to
  `onAuthStateChange` — login/logout/refresh/recovery all reflect into React state
  with no polling.
- `RequireAuth` waits for that first `getSession()` (`loading`) before deciding, so
  a logged-in user is never flashed the login page on refresh.
- A password-recovery link fires `PASSWORD_RECOVERY` → `recovering` flips true →
  guards force the user to `/reset-password` until they set a new password.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Signup `500 · "Error sending confirmation email"` | SMTP send failed — domain not **Verified** in Resend, sender not on the verified domain, wrong SMTP username (must be `resend`), or bad API key. Check **Resend → Emails/Logs** for the exact reason. |
| Resend domain stuck on **"Not Started"** | Records are added but nobody clicked **"Verify DNS Records"**. Records live but unverified? Click Verify; confirm via `nslookup`. |
| Email arrives but the code **never verifies** | OTP length mismatch (step 8): the email code has more digits than the input captured. Align `OTP_LENGTH` with Supabase's Email OTP Length. |
| Clicking the email logs me in, skipping OTP | The template still contains `{{ .ConfirmationURL }}` — remove it (step 7). |
| "Token expired" on a valid-looking code | Each new signup/resend invalidates prior codes — always use the most recent email. |

## Production notes

- **SPA fallback**: we use `BrowserRouter`, so the host must serve `index.html`
  for unknown paths (deep links like `/reset-password`). Vercel/Netlify: add a
  catch-all rewrite to `/index.html`. Nginx: `try_files $uri /index.html;`.
- **Row-Level Security**: any tables you add must have RLS enabled with policies
  keyed off `auth.uid()`. The anon key gives no data access on its own.
- **Verifying the user on the Python backend**: send the client's access token
  (`supabase.auth.getSession()` → `session.access_token`) as
  `Authorization: Bearer <token>` and validate it server-side (JWT secret from
  Project Settings → API, or `supabase.auth.get_user(token)` with the
  service_role key). This app's data endpoints are currently unauthenticated; add
  this when they should be user-scoped.
