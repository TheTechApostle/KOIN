# Render environment variables for KOIN Meet

Set these in Render Dashboard → KOIN web service → Environment.

Required for meetings:
- `LIVEKIT_URL` — LiveKit Cloud Project URL from Settings → General (`wss://...`).
- `LIVEKIT_API_KEY` — API key from Settings → API keys.
- `LIVEKIT_API_SECRET` — matching API secret (private).
- `KOIN_MEET_MAX_PARTICIPANTS` — `100` (room cap; not a capacity guarantee).

Required for recording:
- `KOIN_RECORDINGS_BUCKET` — private S3-compatible bucket name (for your Cloudflare setup, `koin`).
- `KOIN_RECORDINGS_ACCESS_KEY` — bucket-scoped storage access key.
- `KOIN_RECORDINGS_SECRET_KEY` — matching storage secret.
- `KOIN_RECORDINGS_REGION` — provider region (`auto` for Cloudflare R2).
- `KOIN_RECORDINGS_ENDPOINT` — S3-compatible endpoint. For Cloudflare R2, use `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`; region should be `auto`. For AWS S3, leave unset.

Never commit real credentials to GitHub or place them in frontend files.


## Branded email and Sunday fellowship reminders

Configure these Render Environment variables to send KOIN emails (no credentials are hard-coded):

- `SMTP_HOST` — your email provider's SMTP host.
- `SMTP_PORT` — usually `587` for STARTTLS or `465` for SSL.
- `SMTP_USE_TLS` — `true` for STARTTLS (typical port 587).
- `SMTP_USE_SSL` — `true` only for implicit SSL (typical port 465).
- `SMTP_USERNAME` — SMTP login.
- `SMTP_PASSWORD` — SMTP password or provider app password.
- `MAIL_FROM` — verified sender address, e.g. `hello@your-domain.com`.
- `KOIN_BRAND_NAME` — `KOIN`.
- `KOIN_APP_URL` — public HTTPS URL of your deployed KOIN application.
- `KOIN_TIMEZONE` — `Africa/Lagos` by default.

Without SMTP configuration, KOIN still creates in-app notifications and all social features continue to work, but email delivery is skipped. Use a transactional email provider or a domain mailbox that permits application SMTP sending; Gmail accounts generally require an app password and eligible account settings.

- `SECRET_KEY` — a long, random secret used to protect login sessions and signed email action links. Set it before deploying.

## Per-user Google Drive recording delivery

KOIN can optionally transfer a host's completed LiveKit recording from the temporary R2 bucket into that host's connected Google Drive. R2 remains the temporary LiveKit Egress destination; after Google confirms the upload, KOIN deletes the R2 object and keeps the Google Drive file link/ID in `meet_recordings`.

Configure a Google OAuth Web application in Google Cloud Console, enable the Google Drive API, and add this exact authorized redirect URI (replace with your public KOIN origin):

`https://YOUR-KOIN-DOMAIN/google-drive/callback`

Add these Render environment variables:

```env
GOOGLE_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
GOOGLE_REDIRECT_URI=https://YOUR-KOIN-DOMAIN/google-drive/callback
```

Users connect their own account from the host's **Recordings** panel. KOIN requests the `drive.file` scope, which limits access to files created by KOIN. Google OAuth consent-screen publishing/verification requirements depend on the app's audience and deployment status. Keep `SECRET_KEY` stable and private because it signs the OAuth state. OAuth refresh tokens are stored server-side in the KOIN database; protect the database and backups accordingly.

A completed recording is transferred when the host opens the Recordings panel after Egress has finished. If the host has not connected Google Drive, the recording remains in R2. If Drive upload fails, KOIN retains the R2 copy and reports the upload error so it can be retried.

### Spiritual Content Admin

Sign in with a KOIN account whose `users.role` is `admin`, then open `/admin/spiritual-content`. Administrators can create, schedule, publish, edit, unpublish, delete and JSON-import devotional content, quotes, prayers, reflections and Scripture encouragements. No additional environment variables or external service are required.
