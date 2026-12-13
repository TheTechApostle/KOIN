# Render environment variables for KOIN Meet

Set these in Render Dashboard → KOIN web service → Environment.

Required for meetings:
- `LIVEKIT_URL` — LiveKit Cloud Project URL from Settings → General (`wss://...`).
- `LIVEKIT_API_KEY` — API key from Settings → API keys.
- `LIVEKIT_API_SECRET` — matching API secret (private).
- `KOIN_MEET_MAX_PARTICIPANTS` — `100` (room cap; not a capacity guarantee).

Required for recording:
- `KOIN_RECORDINGS_BUCKET` — private S3-compatible bucket name.
- `KOIN_RECORDINGS_ACCESS_KEY` — bucket-scoped storage access key.
- `KOIN_RECORDINGS_SECRET_KEY` — matching storage secret.
- `KOIN_RECORDINGS_REGION` — provider region (`auto` for Cloudflare R2).
- `KOIN_RECORDINGS_ENDPOINT` — S3-compatible endpoint. For AWS S3, leave unset.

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
