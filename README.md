# KOIN

Christian social platform: prayer wall, church finder, multi-language Bible reader with audio, verse of the week.
Stack: Flask + SQLite (backend), Bootstrap 5 + vanilla JS (frontend).

## Run
    python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
    pip install -r requirements.txt
    export SECRET_KEY="a-long-random-string"
    python app.py            # http://127.0.0.1:5000

## Load the full Bible
See data/README.txt. Import a KJV JSON with `python seed.py data/kjv.json`. Without it only sample chapters exist.

## Before going live
- Run behind gunicorn + HTTPS (set SESSION_COOKIE_SECURE=True), turn off debug.
- Add CSRF protection (Flask-WTF), rate limiting, report/moderate buttons, email verification, password reset.
- Move SQLite to PostgreSQL if you expect many users; swap the 20s refresh for WebSockets (Flask-SocketIO) for live prayer rooms.
- Licensed Bible translations (Pidgin, Yoruba, Igbo, Hausa, etc.) need publisher permission.

## Social features (v2)
Home feed with posts, prayer requests, testimonies and photos; "Amen" reactions, "I'll pray", comments, share;
follow people, profiles, direct messages, notifications; churches act as groups with their own feed.
If you ran v1, delete walk.db once so the new tables are created. Uploaded photos go to static/uploads/.

## v3: icons, maps, registration
- Icons: Font Awesome 6 (CDN). Landing page with login and registration (profile photo, password strength, confirm password).
- Churches: each church has a details page with Google Maps embed, directions link, phone, website and service times.
  "Near me" sorts by distance using the browser location. The embed needs no API key.
  For address autocomplete when adding a church, add a Google Maps JavaScript API key (Places library) later.
- Delete walk.db once when upgrading from v2 (new columns).

## v4: your voice, dramatic narration
1. Record 1-3+ minutes of clear speech in a quiet room. In ElevenLabs create an Instant Voice Clone and copy its Voice ID.
   Check your plan's terms allow the use you intend.
2. Windows:  set ELEVENLABS_API_KEY=...   and   set ELEVENLABS_VOICE_ID=...
3. See the size first:  python make_audio.py --estimate --all
4. Try one chapter:  python make_audio.py Psalms 23   then generate more in batches. Finished chapters are skipped on re-run.
5. Restart the app. Chapters that have audio play in your voice; the rest use the browser voice.
Your own recordings also work: save them in static/audio as Psalms_23_en.mp3, 1_Samuel_3_en.mp3, etc.
Optional soft music: put a royalty-free bed.mp3 in static/music.

## v5: nested comments and live fellowship
- Comments can be replied to (threads), collapsed and deleted by their author. Deleting a comment deletes its replies.
- Live tab: start or schedule prayer, worship, fellowship or Bible-study rooms. KOIN Meet provides custom LiveKit video/audio; chat, prayer requests and Amens are built in.
  Followers are notified when a host goes live.
- Earlier versions used Jitsi; v15 replaces that transport with KOIN Meet / LiveKit. See LIVEKIT_SETUP.md for the self-hosted setup.
- Chat updates every 2.5 seconds (polling). For very large rooms add WebSockets, rate limiting and moderation tools.

## v6: friends, groups with invite links, broadcasts and conferences
- Friends: send, accept, decline, cancel and remove. "Friends & following" feed tab. Friend-request badge on the nav.
- Groups: create public or private groups with their own feed. Members share an invite link (#/invite/...). Private groups are visible only to members; admins can reset the link.
- Live: Conference = interactive KOIN Meet room where people can speak. Broadcast = people watch: paste a YouTube or Facebook video/live link, or broadcast from the app (viewers receive subscribe-only LiveKit permissions when watching a KOIN-hosted broadcast).
- Friends and followers are notified when someone goes live.

## v7: War Room
- Open a war room with a name, a focus, minutes per point and a list of prayer points ("point | Scripture").
- Everyone sees the same current prayer point and a synchronized countdown. The leader steps Previous / Next / Restart, or taps any point.
- Live prayer audio (KOIN Meet, audio-first), shared chat with Amens, a request wall ("I'm praying" counts, leader can turn a request into a point), and a 24-hour prayer watch where people take hours that repeat daily (shown in each person's local time).
- Friends and followers are notified when a war room opens. War rooms stay open until the leader closes them.
- Not built yet: reminders when your watch hour arrives (needs a background job and push notifications), and co-leaders.

## v8: KOIN, Lamps, media posts and colour blends
- The app is now called KOIN (from koinonia, Greek for fellowship).
- **Lamps** are 24-hour posts shown in a row above the feed: text, photo, short video (30 sec max), or audio (upload or record). Viewers tap through them, say Amen or reply (the reply arrives as a message). Owners see who viewed. Lamps disappear after 24 hours and their files are deleted. Audience: friends & followers, or everyone.
- **Colour blends**: text posts and text Lamps can sit on a gradient. "Auto" picks a blend to suit the post (prayer = deep night blue, testimony = dawn, general = amethyst; Lamps follow the time of day). Photo Lamps can match their colours to the photo. Anyone can also make their own two-colour blend.
- **Posts** can now carry a photo, a short video (30 sec max), or audio.
- Limits: photo 8 MB, video 25 MB and 30 seconds, audio 10 MB (recordings stop at 3 minutes; Lamp recordings at 1 minute). The 30-second rule is checked in the browser and on the server for MP4/MOV files; for other video formats the server needs ffprobe installed to check length (otherwise it relies on the browser check and the size limit).

## v9: @mentions and #hashtags
- Everyone gets a unique @handle (from their name; change it from Edit profile). It shows on the profile.
- Type @ in a post or comment to tag friends (suggestions: friends first, then people you follow or who follow you). Tagged people get a notification that opens the post.
- Type # to add a topic. Tapping a hashtag opens its page. The right column shows trending topics from the last 7 days. Search also finds people by @handle and topics by #.
- Mentions of people you have no connection with still link to their profile but do not notify them.
- Tapping the time on a post opens that single post.

## v10: trust and safety
- **Block** (mutual: you stop seeing each other's posts, comments, Lamps, messages and profiles; friendships and follows end) and **Mute** (one-way: their posts and Lamps stop appearing for you). Manage both under Settings & privacy.
- **Report** posts, comments, Lamps and profiles (menu on a post, "Report" under a comment, flag in the Lamp viewer, menu on a profile). A post reported by 3 different people is hidden from everyone but its author until a moderator decides.
- **Moderation** (Moderation in the account menu): review reports with a saved copy of the content, then Dismiss, Warn, Remove, Suspend (1 to 90 days) or Ban. Admins can make moderators. Every action is logged. Suspended or banned people are signed out and cannot log in. Mods cannot act on admins.
- The first account created becomes the admin. Add more admins with the environment variable KOIN_ADMIN_EMAILS (comma-separated emails) before they register.
- **Rate limits** on posts, comments, messages and reports.
- **Your data**: download everything you posted (JSON) and delete your account and content from Settings & privacy.
- **Legal pages** at /legal/guidelines, /legal/terms, /legal/privacy are starter TEMPLATES. Fill in the [brackets] in legal.py and have a lawyer review them. Registration now requires accepting them (the time is recorded).
- Not built yet: email verification and password reset, appeals, removing a person from a live room, reporting live-chat messages, automatic image/video scanning.

## v11: mobile polish
- The word KOIN is now a bold wordmark on the login/registration page (and bold in the "koinonia" line).
- Phones (under 768px): a bottom navigation bar (Home, Friends, Live, Alerts, More) with badges; the More sheet holds Groups, War room, Bible, Churches, Messages, Settings, Moderation, Install and Log out. The top bar keeps the logo, search, messages and your avatar.
- Dropdown menus open as bottom sheets on phones, with a dimmed background and large tap targets. On larger screens they use fixed positioning so they are never clipped.
- Search opens as a full-width row on phones. The @ and # suggestion box now stays on screen above the keyboard.
- Inputs use 16px text so iPhones do not zoom in. Notices appear as a floating toast. Safe-area spacing for notches. The bottom bar hides while the keyboard is open.
- The verse of the week moves to the top of the feed on phones. Lamp maker opens full screen on phones.
- Installable app (PWA): manifest, icons and a service worker (works on localhost or HTTPS). Android shows an Install tile; iPhone shows how to Add to Home Screen. The app shell opens offline; data is never cached.
- Native share sheet for posts and invite links, plus a WhatsApp button for group invites.
- Not included: push notifications (they need a server key and HTTPS).

## v12: church pages and the Church Studio
- Every church now has a modern page: cover photo, logo, tagline, accent colour, verified badge, announcement bar, and tabs for Home, Programs, Events, Sermons, Gallery, Team and Posts.
- Home shows the next gathering with a live countdown (in the church's own time zone), a pastor's welcome, about and mission, coming-up events, a link to the church's own giving page, contact details, social links and a map with directions.
- Church Studio (Manage page button, or right after creating a church): branding, about text, contact and links, weekly programs, events with photos (members are notified and can RSVP), sermons (YouTube link or audio file), photo gallery, leadership team, and page managers added by @handle.
- Who can edit: the owner, managers the owner adds, and KOIN admins. The sample churches have no owner, so a KOIN admin edits them or transfers ownership to a real person.
- Moderators/admins can mark a church as verified. Churches can be reported; a moderator can remove a church page.
- Only members can post in a church's feed. Each person can own up to 3 church pages.
- KOIN does not process payments. The Give button opens the church's own giving page.

## v13: online status
- A green dot shows when someone is online (active in the last 2 minutes) on their avatar in Messages, Friends and profiles. Otherwise you see "Active 5m ago" (shown for up to 24 hours, then nothing).
- An "Online now" card (large screens) lists friends and people you follow who are active.
- Who sees it: friends, people you follow or who follow you, and people you have messaged. Never strangers or blocked people.
- Settings & privacy has a "Show when I'm online" switch. If you turn it off, others cannot see your status and you cannot see theirs.
- How it works: any activity updates "last seen" (at most every 30 seconds), and an open tab sends a quiet heartbeat every minute. Logging out shows "active a few minutes ago".

## v14: verse marquee and top-bar brand
- The verse of the week is now one slim scrolling strip under the top bar on the Home page (tap or hover to pause, speaker button to listen). It no longer appears as a big card in the side column or the feed.
- The KOIN name is shown at the top of every screen, including phones, like other social apps.


## v15: KOIN Meet (LiveKit)
- Replaced embedded Jitsi video/audio in KOIN Live conferences with a custom KOIN-branded LiveKit WebRTC interface.
- Gallery tiles, participant count, microphone/camera controls, screen sharing, leave control and host recording controls.
- Host can generate a guest invitation link; invited guests join in a standalone KOIN guest meeting page with a display name. Registered KOIN members can join while signed in.
- KOIN War Room audio now uses the same LiveKit media layer while preserving prayer points, timer, prayer requests, chat and Amens.
- Configurable room limit defaults to 100 participants; this is a software cap, not a guarantee that any VPS can carry 100 active video publishers. Load-test the chosen OVH VPS and network first.
- Self-host LiveKit, Redis, Egress and private MinIO-compatible recording storage on the OVH VPS. See `LIVEKIT_SETUP.md`, `livekit.yaml.example`, `docker-compose.livekit.yml` and `.env.livekit.example`.
- Required KOIN app environment variables: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. Recording additionally needs `KOIN_RECORDINGS_BUCKET`, `KOIN_RECORDINGS_ACCESS_KEY`, `KOIN_RECORDINGS_SECRET_KEY`, `KOIN_RECORDINGS_REGION` and `KOIN_RECORDINGS_ENDPOINT`.
- Existing SQLite databases are upgraded in place; do not delete `walk.db`.
- Recording requires the separate LiveKit Egress worker and private S3-compatible storage. Obtain participant consent before recording.


## v15: KOIN Meet (LiveKit Cloud)
- Replaces Jitsi video rooms with a custom KOIN-branded LiveKit meeting interface.
- Members can create/join live meetings; hosts can issue guest invitation links.
- Includes camera, microphone, screen sharing, participant gallery, host recording controls and meeting recording history.
- War Room audio uses the same LiveKit infrastructure while retaining synchronized prayer points, prayer requests and KOIN chat.
- **No VPS required:** use LiveKit Cloud for media. Follow `LIVEKIT_SETUP.md` and `RENDER_ENVIRONMENT.md` to configure Render.
- Meeting recordings require a private S3-compatible bucket (AWS S3, Cloudflare R2, etc.) in addition to LiveKit Cloud Egress.
- The default room limit is 100; this is not a guarantee of 100 simultaneous HD publishers. Load-test and review provider usage/billing before large events.
- Existing database is upgraded in place. Do not delete `walk.db`.


### Local LiveKit credentials
Copy `.env.livekit.example` to `.env` in the same folder as `app.py`, fill in your LiveKit Cloud URL/key/secret, install requirements, and restart Flask. `app.py` loads this file automatically. Never commit `.env`.


## Branded engagement emails
- New registrations receive a KOIN-branded welcome email with feature highlights.
- Friend requests send an email with secure accept/decline confirmation links.
- Creating a KOIN meeting invites existing friends by email with a description and YES/NO choices; no meeting link is disclosed. YES sends a join request to the host for approval.
- Meeting invitations and host approval requests also appear in KOIN Alerts.
- On Sunday, each user receives at most one church/fellowship reminder per local Sunday, encouraging them to use KOIN's Churches section.
- Configure SMTP and `KOIN_APP_URL` using `RENDER_ENVIRONMENT.md`. Email sending is optional and safely skipped when SMTP is not configured.


Production security: set a long random `SECRET_KEY` in Render so signed email action links cannot be forged. Set `KOIN_APP_URL` to the exact public HTTPS origin. Never commit `.env` or SMTP credentials.

### User-owned Google Drive for meeting recordings

Hosts can connect Google Drive from the meeting **Recordings** panel. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in Render and enable Google Drive API for the OAuth project. LiveKit still records temporarily to the configured R2 bucket; after Egress completes and the host opens recording history, KOIN uploads the MP4 to that host's Drive. Only after Google confirms the upload does KOIN remove the temporary R2 object. See `RENDER_ENVIRONMENT.md` for setup instructions.

## Spiritual Growth features

This build adds a **Spiritual Growth** area (`#/growth`) with:

- Daily rotating Scripture devotional, reflection and short prayer (displayed in KOIN only; no WhatsApp sending or scheduling is enabled).
- Private prayer journal with answered-prayer tracking and owner-only edit/delete endpoints.
- Community prayer wall with optional anonymous posting and “I’m praying” support.
- 7-day prayer plan and 21-day Gospel of John reading plan with per-user progress.
- Prayer-partner invitations by KOIN handle, with recipient acceptance.
- Links to the existing Bible reader and existing church pages (which already contain church events and sermon/audio resources).

The new tables are created by the existing startup schema initialization. Existing tables and user records are not intentionally rewritten. Back up your database before deployment as a standard precaution.

No WhatsApp API, phone-number collection, or outbound messaging is part of this feature set.

## 365-day devotional library

KOIN now includes `data/devotionals_365.json`, a date-based devotional library with 365 entries. The spiritual-growth API seeds the `devotional_library` table automatically when a user opens the Spiritual Growth home for the first time. Existing devotional and spiritual-growth tables are preserved; the new tables are created through the existing schema initialization.

The daily devotional includes a Scripture reference, reflection, practical application, meditation questions and prayer. The devotional archive can navigate to previous dates, and signed-in users can mark each day's devotional as completed. Scripture references are shown with a prompt to read the passage in the user's chosen Bible translation; verse text is not duplicated in this library.

## Spiritual Content Admin

KOIN administrators can manage devotionals, powerful quotes, prayers, reflections and Scripture encouragements at `/admin/spiritual-content`. The page is restricted to accounts with `users.role='admin'`. Create entries individually, schedule publication dates, publish/unpublish, edit/delete, or bulk-import up to 500 entries using JSON. Published quotes, prayers, reflections and Scripture encouragements can appear as a daily featured item in the Spiritual Growth home. The content is stored in the existing SQLite database; schema creation is automatic at startup.

## v16: solid redesign (theme.css)
- New design layer `static/theme.css` (loaded after style.css): midnight navy, ivory surfaces, restrained gold, consistent radii and shadows. Old rules stay underneath, so nothing the app relies on is removed.
- **Mobile pop-up sheet:** the right column (People you may know, Trending topics, Online now) used to be hidden below 992px. It is now a "Discover" bottom sheet opened from a pill on the Home feed or the More menu. Swipe down, tap the dimmed area, press Esc or tap X to close. Toasts sit above the bottom bar on phones, and dialogs open as bottom sheets, so nothing is clipped on the right edge.
- **Devotional:** the Home-feed devotional card has its own look (gold rule, "Daily devotional" label, serif title). The scripture reference no longer uses `nowrap`; it keeps "1 Corinthians 15:51-58" together and may wrap only after a comma or semicolon. The Grow in faith page is a reading layout with a day-of-365 progress bar, scripture, reflection, practice, meditation, prayer, stats and segmented tabs.
- **Churches:** new list rows (logo, verified tick, denomination, address, times, distance, Details/Join), a taller cover with overlay, a wrapping action row, a sticky tab bar and refined Next-gathering, programs and events cards. Default church colour is now indigo.
- **Post footer (Facebook-style):** Like / Comment / Share (plus "I'll pray" on prayer requests). The comment box stays hidden until Comment is tapped (then stays open while you chat; Enter sends). Feed cards preview only the 2 most recent comments; "View all N comments" or the comment count opens `#/post/<id>`, a dedicated page with every comment and the box already open.
- **Speed:** the welcome / Sunday-reminder emails now send in a background thread (`background()` in app.py), so sign-up no longer waits on the SMTP server. Sign-up/login buttons and Add friend / Accept / Follow / Join buttons give instant feedback (disabled with progress or confirmed label) and the page refresh runs in parallel instead of after a second round trip.
- **Mobile menus fix:** on phones the profile menu (and post "…" menus) are bottom sheets over a dimming backdrop. The backdrop used to sit above the top bar / post card that holds the menu, so it swallowed every tap and just closed the menu. The container of an open menu is now lifted above the backdrop (theme.css, `body.dd-open …:has(.dropdown-menu.show)`).
- **Chat upgrade (static/chat.js, calls.py):** emoji picker (Smileys / Faith / Hearts / Hands / Life + recent), big emoji-only messages, **voice notes** (tap the mic, up to 2 min, stored with `media.save`, new columns `messages.kind/audio/secs`), and **1-to-1 voice calls** (Call button in a chat; ringing, incoming-call banner, mute, hang up, call log line in the chat). Calls use the same LiveKit settings as KOIN Meet (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`); without them the Call button says calls are not set up. You can call friends, or people who have messaged you. Incoming calls ring while KOIN is open in a browser tab (no background push yet). Microphone access needs HTTPS in production. Chat now loads only new messages (`/api/messages/<id>?after=`) and refreshes every 4s.

## Bible translations (what is loaded, and under what terms)
| Code | Translation | Verses | Terms |
| --- | --- | --- | --- |
| en | King James Version | 31,103 | Public domain |
| es | Santa Biblia, Reina-Valera 1909 | 30,954 | Public domain |
| sw | Biblica® Open Kiswahili Contemporary Version | 30,967 | CC BY-SA 4.0, credit Biblica |
| ig | Biblica® Open Igbo Contemporary Bible (ig_biuo.json) | 31,103 | CC BY-SA 4.0, credit Biblica (please confirm for your copy) |
| ha | Biblica® Open Hausa Contemporary Bible (ha_bsrk.json) | 31,087 | CC BY-SA 4.0, credit Biblica (please confirm for your copy) |
| fr | La Bible de l’Épée (fr_apee.json) | 30,975 | Terms of this edition not confirmed; see note below |
| yo | Yoruba Bible Crowther Version (Bibeli Mimọ) | 31,103 | © The Bible Society of Nigeria, 2012 (per the file header). Make sure you hold permission |
| pcm | Naija Pidgin | not loaded | see below |

The reader shows the credit under each chapter and marks languages with no Bible loaded as "(coming soon)".
Spanish and Swahili came from the eBible-based BibleNLP corpus (`corpus/spa-spaRV1909.txt`, `corpus/swh-swhonen.txt` with `metadata/vref.txt`).

**Adding Nigerian Pidgin.** The only complete edition is Wycliffe's *Holy Bible Nigerian Pidgin English* (2019), released under CC BY-NC-ND 4.0: credit Wycliffe, non-commercial use only, text must not be altered. Download `pcm_vpl.zip` from https://ebible.org/pcm/ , unzip it, then run `python import_bible.py pcm pcm_vpl.txt`. The credit line is already built in. Any other language works the same way: `python import_bible.py LANG file.txt` (or add `--vref vref.txt` for a verse-per-line file).

**Note on French.** The loaded text is *La Bible de l’Épée*, a doctrinally Reformed edition (its John 3:16 says "ceux qu’il a disposés" where most French Bibles say "le monde"). A mainstream public-domain alternative is Louis Segond 1910; load it with `import_bible.py fr file --vref vref.txt` if you prefer.

