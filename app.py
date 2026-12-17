import os
from dotenv import load_dotenv

# Load KOIN's local environment file before importing modules that read settings.
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"), override=False)

import json, re, sqlite3, datetime, unicodedata, uuid, threading
import mailer, engagement
import social, voice, live, community, warroom, lamps, media, tags, safety, church, presence, meet, spiritual, calls
from flask import Flask, g, jsonify, request, session, render_template, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev-change-me")
DB = os.environ.get("DB_PATH", "walk.db")

BOOKS = [(s.rsplit(" ", 1)[0], int(s.rsplit(" ", 1)[1])) for s in (
 "Genesis 50;Exodus 40;Leviticus 27;Numbers 36;Deuteronomy 34;Joshua 24;Judges 21;Ruth 4;1 Samuel 31;2 Samuel 24;"
 "1 Kings 22;2 Kings 25;1 Chronicles 29;2 Chronicles 36;Ezra 10;Nehemiah 13;Esther 10;Job 42;Psalms 150;Proverbs 31;"
 "Ecclesiastes 12;Song of Solomon 8;Isaiah 66;Jeremiah 52;Lamentations 5;Ezekiel 48;Daniel 12;Hosea 14;Joel 3;Amos 9;"
 "Obadiah 1;Jonah 4;Micah 7;Nahum 3;Habakkuk 3;Zephaniah 3;Haggai 2;Zechariah 14;Malachi 4;Matthew 28;Mark 16;Luke 24;"
 "John 21;Acts 28;Romans 16;1 Corinthians 16;2 Corinthians 13;Galatians 6;Ephesians 6;Philippians 4;Colossians 4;"
 "1 Thessalonians 5;2 Thessalonians 3;1 Timothy 6;2 Timothy 4;Titus 3;Philemon 1;Hebrews 13;James 5;1 Peter 5;2 Peter 3;"
 "1 John 5;2 John 1;3 John 1;Jude 1;Revelation 22").split(";")]

WEEK = [("Jeremiah 29:11", "For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end."),
 ("Philippians 4:13", "I can do all things through Christ which strengtheneth me."),
 ("Isaiah 41:10", "Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee."),
 ("Proverbs 3:5-6", "Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths."),
 ("Romans 8:28", "And we know that all things work together for good to them that love God, to them who are the called according to his purpose."),
 ("Psalm 46:1", "God is our refuge and strength, a very present help in trouble."),
 ("Matthew 11:28", "Come unto me, all ye that labour and are heavy laden, and I will give you rest."),
 ("Joshua 1:9", "Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.")]

SCHEMA = """
create table if not exists users(id integer primary key, name text, email text unique, pw text, city text, bio text, photo text);
create table if not exists praying(prayer_id int, user_id int, primary key(prayer_id, user_id));
create table if not exists comments(id integer primary key, prayer_id int, user_id int, body text, created text);
create table if not exists churches(id integer primary key, name text, city text, address text, times text, lat real, lng real, phone text, website text, about text, denom text);
create table if not exists verses(book text, chapter int, verse int, lang text, text text, primary key(book, chapter, verse, lang));
"""

def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB); g.db.row_factory = sqlite3.Row
    return g.db

def background(fn):
    """Run slow work (SMTP etc.) after the response so users never wait on it."""
    def run():
        with app.app_context():
            try: fn()
            except Exception: app.logger.exception("background task failed")
    threading.Thread(target=run, daemon=True).start()

@app.teardown_appcontext
def close(_):
    d = g.pop("db", None)
    if d: d.close()

def load_bible(path, con=None):
    """JSON format: {"en": {"Psalms": {"23": {"1": "text", ...}}}, "yo": {...}}"""
    own = con is None
    con = con or sqlite3.connect(DB)
    for lang, books in json.load(open(path, encoding="utf-8")).items():
        for b, chs in books.items():
            for c, vs in chs.items():
                for v, t in vs.items():
                    con.execute("insert or replace into verses values(?,?,?,?,?)", (b, int(c), int(v), lang, t))
    if own: con.commit(); con.close()

def make_handle(con, name):
    """A short unique @handle made from the person's name."""
    base = re.sub(r"[^a-z0-9]+", "_", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()).strip("_")[:16]
    base = "user" if not base else (base + "_koin" if len(base) < 3 else base)
    h, n = base, 1
    while con.execute("select 1 from users where handle=?", (h,)).fetchone():
        n += 1; h = f"{base[:15]}{n}"
    return h

def init():
    c = sqlite3.connect(DB); c.executescript(SCHEMA + social.SCHEMA + live.SCHEMA + community.SCHEMA + engagement.SCHEMA + warroom.SCHEMA + lamps.SCHEMA + tags.SCHEMA + safety.SCHEMA + church.SCHEMA + meet.SCHEMA + calls.SCHEMA + spiritual.SCHEMA)
    # upgrade older databases in place (adds columns introduced in later versions)
    for table, cols in {"users": {"bio": "text", "photo": "text", "handle": "text", "role": "text default 'user'", "status": "text default 'active'", "until": "text", "terms_at": "text", "last_seen": "text", "show_online": "int default 1"}, "comments": {"parent_id": "int"}, "posts": {"community_id": "int", "video": "text", "audio": "text", "bg": "text", "hidden": "int default 0"}, "rooms": {"mode": "text", "stream": "text", "cur": "int", "ends": "real", "plen": "int", "invite_token": "text", "recording": "text default 'off'"},
                        "messages": {"kind": "text default 'text'", "audio": "text", "secs": "int"},
                        "spiritual_content": {"feed_post_id": "int", "share_to_feed": "int default 0"},
                        "churches": {"lat": "real", "lng": "real", "phone": "text", "website": "text", "about": "text", "denom": "text", "owner_id": "int", "tagline": "text", "logo": "text", "cover": "text", "color": "text", "mission": "text", "welcome": "text", "email": "text", "tz": "text", "social": "text", "give_url": "text", "verified": "int default 0", "announcement": "text", "languages": "text"}}.items():
        have = {r[1] for r in c.execute(f"pragma table_info({table})")}
        for col, typ in cols.items():
            if col not in have: c.execute(f"alter table {table} add column {col} {typ}")
    if not c.execute("select 1 from users where role='admin'").fetchone():
        c.execute("update users set role='admin' where id=(select min(id) from users)")
    for uid, nm in c.execute("select id,name from users where handle is null").fetchall():
        c.execute("update users set handle=? where id=?", (make_handle(c, nm), uid))
    c.execute("create unique index if not exists users_handle on users(handle)")
    if not c.execute("select 1 from churches").fetchone():
        c.executemany("insert into churches(name,city,address,times,lat,lng,phone,website,about,denom) values(?,?,?,?,?,?,?,?,?,?)", [
            ("Grace Chapel", "Lagos", "Sample address, Lagos", "Sun 8am & 10am, Wed Bible study 6pm", 6.5244, 3.3792, "+234 800 000 0001", "https://example.org", "Sample listing. A warm family church with worship, Bible study and youth ministry.", "Pentecostal"),
            ("Hope Assembly", "Abuja", "Sample address, Abuja", "Sun 9am, Tue prayer 6pm", 9.0765, 7.3986, "+234 800 000 0002", "https://example.org", "Sample listing. A praying church serving the capital city.", "Pentecostal"),
            ("New Life Fellowship", "Houston", "Sample address, Houston", "Sun 10:30am", 29.7604, -95.3698, "+1 555 000 0003", "https://example.org", "Sample listing. A welcoming multicultural congregation.", "Non-denominational"),
            ("Mount Zion Church", "Nairobi", "Sample address, Nairobi", "Sun 9am, Wed prayer", -1.2921, 36.8219, "+254 700 000 004", "https://example.org", "Sample listing. Worship, discipleship and community outreach.", "Anglican")])
    if not c.execute("select 1 from verses").fetchone():
        load_bible(os.path.join(os.path.dirname(__file__), "data", "sample.json"), c)
    c.commit(); c.close()

def me(): return session.get("uid")
def now(): return datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M")
def err(m, code=400): return jsonify(error=m), code

@app.get("/sw.js")
def service_worker():
    r = send_from_directory(app.static_folder, "sw.js", mimetype="application/javascript"); r.headers["Cache-Control"] = "no-cache"; return r

@app.get("/manifest.webmanifest")
def manifest():
    return send_from_directory(app.static_folder, "manifest.webmanifest", mimetype="application/manifest+json")

@app.get("/")
def index(): return render_template("index.html")

@app.post("/api/register")
def register():
    d = request.form
    name, email, pw = (d.get(k, "").strip() for k in ("name", "email", "password"))
    if not (name and "@" in email and len(pw) >= 8): return err("Name, valid email and a password of 8+ characters are required")
    if d.get("terms") != "1": return err("Please accept the Terms, Privacy Policy and Community Guidelines")
    photo, f = None, request.files.get("photo")
    if f and f.filename:
        photo, e = media.save(f, "image", os.path.join(app.static_folder, "uploads"))
        if e: return err(e)
    try:
        cur = db().execute("insert into users(name,email,pw,city,photo,handle,terms_at) values(?,?,?,?,?,?,?)", (name, email.lower(), generate_password_hash(pw), d.get("city", "").strip(), photo, make_handle(db(), name), now()))
        db().commit()
    except sqlite3.IntegrityError:
        return err("That email is already registered", 409)
    session["uid"] = cur.lastrowid
    admins = {e.strip().lower() for e in os.environ.get("KOIN_ADMIN_EMAILS", "").split(",") if e.strip()}
    if email.lower() in admins or not db().execute("select 1 from users where role='admin'").fetchone():
        db().execute("update users set role='admin' where id=?", (cur.lastrowid,)); db().commit()
    app_url, new_id, addr = os.environ.get("KOIN_APP_URL", request.host_url.rstrip("/")), cur.lastrowid, email.lower()
    background(lambda: (mailer.welcome(name, addr, app_url), engagement.sunday_nudge(app, db, new_id, now)))
    return jsonify(name=name)

@app.post("/api/login")
def login():
    d = request.get_json(force=True)
    u = db().execute("select * from users where email=?", (str(d.get("email", "")).lower(),)).fetchone()
    if not u or not check_password_hash(u["pw"], d.get("password", "")): return err("Wrong email or password", 401)
    m = safety.blocked_msg(u)
    if m: return err(m, 403)
    session["uid"] = u["id"]
    engagement.sunday_nudge(app, db, u["id"], now)
    return jsonify(name=u["name"])

@app.post("/api/logout")
def logout():
    if me():   # show "active a few minutes ago" instead of "online" once someone logs out
        db().execute("update users set last_seen=? where id=?", (presence.ago(180), me())); db().commit()
    session.clear(); return jsonify(ok=True)

@app.get("/api/week")
def week():
    y, w, _ = datetime.date.today().isocalendar()
    ref, text = WEEK[(y * 53 + w) % len(WEEK)]
    return jsonify(ref=ref, text=text)

@app.get("/api/bible/books")
def books(): return jsonify([{"name": n, "chapters": c} for n, c in BOOKS])

@app.get("/api/bible/languages")
def bible_languages():
    return jsonify({r["lang"]: r["n"] for r in db().execute("select lang, count(*) n from verses group by lang").fetchall()})

@app.get("/api/bible/<book>/<int:ch>")
def chapter(book, ch):
    rows = db().execute("select verse,text from verses where book=? and chapter=? and lang=? order by verse",
                        (book, ch, request.args.get("lang", "en"))).fetchall()
    return jsonify([dict(r) for r in rows])

social.register(app, db, me, err, now)
voice.register(app, BOOKS)
live.register(app, db, me, err, now)
meet.register(app, db, me, err, now)
community.register(app, db, me, err, now)
engagement.register(app, db, me, err, now)
warroom.register(app, db, me, err, now)
lamps.register(app, db, me, err, now)
tags.register(app, db, me, err, now)
safety.register(app, db, me, err, now)
church.register(app, db, me, err, now)
calls.register(app, db, me, err, now)
presence.register(app, db, me, err, now)
spiritual.register(app, db, me, err, now)
init()
if __name__ == "__main__":
    app.run(debug=True)
