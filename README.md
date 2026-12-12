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
- Live tab: start or schedule prayer, worship, fellowship or Bible-study rooms. Video/audio is an embedded Jitsi room; chat, prayer requests and Amens are built in.
  Followers are notified when a host goes live.
- The public meet.jit.si server may limit embedded use. For real use set JITSI_DOMAIN to your own Jitsi server or a hosted Jitsi service
  (e.g.  set JITSI_DOMAIN=meet.yourchurch.org ). Every room also has an "Open video in a new tab" button.
- Chat updates every 2.5 seconds (polling). For very large rooms add WebSockets, rate limiting and moderation tools.

## v6: friends, groups with invite links, broadcasts and conferences
- Friends: send, accept, decline, cancel and remove. "Friends & following" feed tab. Friend-request badge on the nav.
- Groups: create public or private groups with their own feed. Members share an invite link (#/invite/...). Private groups are visible only to members; admins can reset the link.
- Live: Conference = interactive Jitsi room where people can speak. Broadcast = people watch: paste a YouTube or Facebook video/live link, or broadcast from the app (viewers get a reduced toolbar; this is a convenience, not a hard lock. For strict control use a moderated Jitsi such as JaaS).
- Friends and followers are notified when someone goes live.

## v7: War Room
- Open a war room with a name, a focus, minutes per point and a list of prayer points ("point | Scripture").
- Everyone sees the same current prayer point and a synchronized countdown. The leader steps Previous / Next / Restart, or taps any point.
- Live prayer audio (Jitsi, audio-first), shared chat with Amens, a request wall ("I'm praying" counts, leader can turn a request into a point), and a 24-hour prayer watch where people take hours that repeat daily (shown in each person's local time).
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
