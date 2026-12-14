# KOIN Meet — LiveKit Cloud deployment (no VPS required)

KOIN's custom meeting interface uses LiveKit WebRTC. Your Flask app remains on Render (or your current app host); LiveKit Cloud hosts the real-time audio/video infrastructure.

## 1. Create a LiveKit Cloud project

1. Sign in at https://cloud.livekit.io/ and open your KOIN project.
2. Open **Settings → General** and copy the **Project URL**. It begins with `wss://`.
3. Open **Settings → API keys** and copy the API key and API secret.
4. Keep the API secret private. Do not commit it to Git or paste it into source files.

## 2. Configure local development

For local testing, copy `.env.livekit.example` to a file named **`.env` in the same `koin/` folder as `app.py`**. Fill in the real LiveKit Cloud values. Do not name the file `.env.livekit.example`; that is only a template.

Install dependencies with `pip install -r requirements.txt`, then restart Flask. `app.py` loads `koin/.env` automatically.

## 3. Add environment variables to Render

Open Render Dashboard → your KOIN web service → **Environment**. Add:

```env
LIVEKIT_URL=wss://YOUR-PROJECT.livekit.cloud
LIVEKIT_API_KEY=YOUR_LIVEKIT_API_KEY
LIVEKIT_API_SECRET=YOUR_LIVEKIT_API_SECRET
KOIN_MEET_MAX_PARTICIPANTS=100
```

Save and redeploy. Do not include quotes around the values. Do not put these credentials in frontend JavaScript.

## 4. Enable meeting recordings

LiveKit Cloud provides the Egress recording service, but recordings need a supported external object-storage destination. Use an S3-compatible bucket, for example AWS S3 or Cloudflare R2. Create a private bucket (e.g. `koin-recordings`) and a dedicated access key restricted to that bucket.

Add these additional Render environment variables:

```env
KOIN_RECORDINGS_BUCKET=koin
KOIN_RECORDINGS_ACCESS_KEY=YOUR_STORAGE_ACCESS_KEY
KOIN_RECORDINGS_SECRET_KEY=YOUR_STORAGE_SECRET
KOIN_RECORDINGS_REGION=auto
KOIN_RECORDINGS_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
```

For AWS S3, use your bucket's AWS region and omit `KOIN_RECORDINGS_ENDPOINT` (or leave it blank). For Cloudflare R2, use the account-specific R2 S3 endpoint and `auto` region. Keep the bucket private. KOIN generates time-limited download links for the meeting host.

Recording is unavailable until storage is configured. The meeting itself (audio/video) works with only the three LiveKit variables above.

## 5. Deploy KOIN

1. Push this project to your GitHub repository.
2. Let Render build and deploy it.
3. Confirm the Render environment variables are present.
4. Open KOIN → Live, create a meeting, and join from two separate devices.
5. Test microphone, camera, screen share, guest invitation, and recording start/stop.

The project upgrades the existing SQLite `rooms` table in place. **Do not delete `walk.db`** when deploying this update.

## 6. Capacity and usage

The room cap is set to 100 participants in KOIN, but this is a software limit, not a guarantee of 100 simultaneous HD video publishers. Actual capacity and cost depend on LiveKit plan allowances, participant publishing/subscribing patterns, resolution, bitrate, minutes, network conditions, and recording usage. Start with a small real-world test and review LiveKit Cloud's **Usage and limits** and **Billing** pages before hosting a large event.

## 7. Security and consent

- Never expose `LIVEKIT_API_SECRET` in browser code, GitHub, screenshots, or chat.
- KOIN issues short-lived participant tokens from the Flask backend.
- Guest access requires a host-generated invitation link.
- Recording requires host action. Tell participants when recording is active and obtain any consent required by your applicable law and organizational policy.
- Use a dedicated storage credential with access only to the recording bucket.

## 8. Troubleshooting

- **KOIN Meet says not configured:** check `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in Render.
- **Connection fails:** check that `LIVEKIT_URL` starts with `wss://` and belongs to the same project as the API key and secret.
- **Camera/microphone unavailable:** use HTTPS and grant browser permissions.
- **Guest cannot join:** generate a fresh invite from the meeting host's Invite control; guests must use the full invitation URL.
- **Recording fails:** verify the private bucket, storage credentials, endpoint, region, and LiveKit Cloud Egress availability.

## Official references

- LiveKit Cloud: https://cloud.livekit.io/
- Project settings and API keys: https://docs.livekit.io/
- Egress overview: https://docs.livekit.io/transport/media/ingress-egress/egress/
- Egress storage options: https://docs.livekit.io/transport/media/ingress-egress/egress/outputs/


## KOIN branded emails

Email features use SMTP and are optional. For local development, add real provider credentials to `.env`; for Render, add them in the service Environment settings. Set `KOIN_APP_URL` to the public KOIN HTTPS URL.

Required:
- `SMTP_HOST`, `SMTP_PORT`
- `SMTP_USERNAME`, `SMTP_PASSWORD`
- `MAIL_FROM` (a sender address verified with your provider)
- `KOIN_APP_URL`

Optional: `SMTP_USE_TLS=true`, `SMTP_USE_SSL=false`, `KOIN_BRAND_NAME=KOIN`, `KOIN_TIMEZONE=Africa/Lagos`.

The app sends a custom KOIN welcome email after registration, friend-request emails with accept/decline confirmation buttons, meeting invitations to existing friends with YES/NO choices, and at most one Sunday church reminder per user each Sunday. A YES response sends a join request to the meeting host; it does not expose the room link or automatically admit the invitee. Meeting invitations and host approvals are also available in the Alerts screen.
