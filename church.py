"""Church pages: branding, programs, events, sermons, gallery, team and managers."""
import json, os, re
from datetime import datetime, timedelta
from flask import jsonify, request
import media

SCHEMA = """
create table if not exists church_programs(id integer primary key, church_id int, day int, start text, minutes int, title text, kind text, note text, link text);
create table if not exists church_events(id integer primary key, church_id int, title text, starts text, place text, about text, image text, created text);
create table if not exists event_rsvps(event_id int, user_id int, primary key(event_id, user_id));
create table if not exists church_photos(id integer primary key, church_id int, url text, caption text, created text);
create table if not exists church_team(id integer primary key, church_id int, name text, role text, bio text, photo text);
create table if not exists church_sermons(id integer primary key, church_id int, title text, speaker text, day text, link text, audio text, created text);
create table if not exists church_admins(church_id int, user_id int, primary key(church_id, user_id));
"""
PKINDS = ("service", "prayer", "study", "youth", "kids", "outreach", "other")
TEXT = {"name": 80, "tagline": 120, "about": 1500, "mission": 500, "welcome": 800, "announcement": 160, "denom": 40, "city": 60, "address": 160, "phone": 40, "languages": 100}
SOCIALS = ("facebook", "instagram", "youtube", "x", "tiktok", "whatsapp")
COLOR, TIME, STAMP = re.compile(r"#[0-9a-fA-F]{6}$"), re.compile(r"([01]\d|2[0-3]):[0-5]\d$"), re.compile(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}$")
TZ, EMAIL = re.compile(r"[A-Za-z_]+(/[A-Za-z_+\-0-9]+){0,2}$"), re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+$")

def link(v):
    v = str(v or "").strip()[:300]
    return v if re.match(r"https?://", v, re.I) else ""

def purge_church(con, cid, uploads):
    """Delete a church page and everything attached to it. Returns the owner's id."""
    c = con.execute("select owner_id,logo,cover from churches where id=?", (cid,)).fetchone()
    if not c: return None
    files = [c["logo"], c["cover"]]
    for sql in ("select image from church_events where church_id=?", "select url from church_photos where church_id=?", "select photo from church_team where church_id=?", "select audio from church_sermons where church_id=?"):
        files += [r[0] for r in con.execute(sql, (cid,))]
    con.execute("delete from event_rsvps where event_id in (select id from church_events where church_id=?)", (cid,))
    for t in ("church_events", "church_programs", "church_photos", "church_team", "church_sermons", "church_admins"): con.execute(f"delete from {t} where church_id=?", (cid,))
    for (pid,) in [tuple(r) for r in con.execute("select id from posts where group_id=?", (cid,))]:
        for sql in ("delete from post_tags where post_id=?", "delete from comments where prayer_id=?", "delete from likes where post_id=?", "delete from praying where prayer_id=?"): con.execute(sql, (pid,))
    con.execute("delete from posts where group_id=?", (cid,)); con.execute("delete from members where group_id=?", (cid,)); con.execute("delete from churches where id=?", (cid,))
    for f in files:
        if f:
            try: os.remove(os.path.join(uploads, os.path.basename(f)))
            except OSError: pass
    return c["owner_id"]

def register(app, db, me, err, now):
    UPLOADS = os.path.join(app.static_folder, "uploads")
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()
    rows = lambda sql, *a: [dict(r) for r in db().execute(sql, a).fetchall()]
    def site_role():
        r = q1("select role from users where id=?", me() or 0); return (r["role"] or "user") if r else "user"
    def is_owner(cid):
        c = q1("select owner_id from churches where id=?", cid); return bool(c and me() and c["owner_id"] == me())
    def can_manage(cid):
        if not me(): return False
        return is_owner(cid) or site_role() == "admin" or bool(q1("select 1 from church_admins where church_id=? and user_id=?", cid, me()))
    def need(cid):
        if not me(): return err("Please log in first", 401)
        if not q1("select 1 from churches where id=?", cid): return err("Church not found", 404)
        if not can_manage(cid): return err("Only this church’s team can do that", 403)
    def owner_of(table, rid):
        r = q1(f"select church_id from {table} where id=?", rid); return r["church_id"] if r else None
    def save_img(field):
        f = request.files.get(field)
        if not f or not f.filename: return None, None
        return media.save(f, "image", UPLOADS)

    @app.get("/api/church/<int:cid>")
    def ch_get(cid):
        c = q1("select * from churches where id=?", cid)
        if not c: return err("Church not found", 404)
        cd = dict(c)
        try: cd["social"] = json.loads(cd.get("social") or "{}")
        except ValueError: cd["social"] = {}
        since = (datetime.utcnow() - timedelta(hours=3)).strftime("%Y-%m-%d %H:%M"); m = me() or 0
        ev = "select e.id,e.title,e.starts,e.place,e.about,e.image,(select count(*) from event_rsvps where event_id=e.id) going,(select count(*) from event_rsvps where event_id=e.id and user_id=?) mine from church_events e where e.church_id=? and "
        mgr = can_manage(cid)
        return jsonify(church=cd, can_edit=mgr, is_owner=is_owner(cid), site_admin=site_role() == "admin", site_mod=site_role() in ("mod", "admin"),
            n=q1("select count(*) from members where group_id=?", cid)[0], joined=bool(q1("select 1 from members where group_id=? and user_id=?", cid, m)),
            programs=rows("select id,day,start,minutes,title,kind,note,link from church_programs where church_id=? order by day,start", cid),
            events=rows(ev + "e.starts >= ? order by e.starts limit 30", m, cid, since), recent=rows(ev + "e.starts < ? order by e.starts desc limit 4", m, cid, since),
            photos=rows("select id,url,caption from church_photos where church_id=? order by id desc", cid),
            team=rows("select id,name,role,bio,photo from church_team where church_id=? order by id", cid),
            sermons=rows("select id,title,speaker,day,link,audio from church_sermons where church_id=? order by day desc, id desc limit 40", cid),
            admins=rows("select u.id,u.name,u.handle,u.photo from church_admins a join users u on u.id=a.user_id where a.church_id=?", cid) if mgr else [])

    @app.put("/api/church/<int:cid>")
    def ch_edit(cid):
        e = need(cid)
        if e: return e
        d = request.get_json(force=True); vals = {k: str(d[k]).strip()[:n] for k, n in TEXT.items() if k in d}
        if "name" in vals and not vals["name"]: return err("Your church needs a name")
        if "color" in d: vals["color"] = d["color"] if COLOR.match(str(d["color"])) else None
        if "email" in d: vals["email"] = str(d["email"]).strip()[:120] if EMAIL.match(str(d["email"]).strip()) else ""
        for k in ("website", "give_url"):
            if k in d: vals[k] = link(d[k])
        if "tz" in d and TZ.match(str(d["tz"])): vals["tz"] = str(d["tz"])
        if "social" in d and isinstance(d["social"], dict):
            s = {}
            for k in SOCIALS:
                v = str(d["social"].get(k, "")).strip()
                if k == "whatsapp":
                    digits = re.sub(r"\D", "", v)
                    if 7 <= len(digits) <= 15: s[k] = "https://wa.me/" + digits
                elif link(v): s[k] = link(v)
            vals["social"] = json.dumps(s)
        for k in ("lat", "lng"):
            if k in d:
                try: vals[k] = float(d[k]) if d[k] not in (None, "") else None
                except (TypeError, ValueError): pass
        if vals:
            db().execute("update churches set " + ",".join(f"{k}=?" for k in vals) + " where id=?", (*vals.values(), cid)); db().commit()
        return jsonify(ok=True)

    @app.post("/api/church/<int:cid>/image")
    def ch_image(cid):
        e = need(cid)
        if e: return e
        kind = request.form.get("kind")
        if kind not in ("logo", "cover"): return err("Choose logo or cover")
        url, er = save_img("file")
        if er or not url: return err(er or "Choose a photo first")
        db().execute(f"update churches set {kind}=? where id=?", (url, cid)); db().commit(); return jsonify(url=url)

    @app.delete("/api/church/<int:cid>/image/<kind>")
    def ch_image_rm(cid, kind):
        e = need(cid)
        if e: return e
        if kind in ("logo", "cover"): db().execute(f"update churches set {kind}=NULL where id=?", (cid,)); db().commit()
        return jsonify(ok=True)

    # ----- programs (weekly schedule)
    @app.post("/api/church/<int:cid>/programs")
    def pr_save(cid):
        e = need(cid)
        if e: return e
        d = request.get_json(force=True); title = str(d.get("title", "")).strip()[:60]
        try: day, mins = int(d.get("day")), max(15, min(600, int(d.get("minutes") or 90)))
        except (TypeError, ValueError): return err("Choose a day")
        if not title or not 0 <= day <= 6 or not TIME.match(str(d.get("start", ""))): return err("Add a title, a day and a start time")
        vals = (day, d["start"], mins, title, d.get("kind") if d.get("kind") in PKINDS else "other", str(d.get("note", ""))[:160], link(d.get("link")))
        if d.get("id") and owner_of("church_programs", int(d["id"])) == cid:
            db().execute("update church_programs set day=?,start=?,minutes=?,title=?,kind=?,note=?,link=? where id=?", (*vals, int(d["id"])))
        else:
            if q1("select count(*) from church_programs where church_id=?", cid)[0] >= 30: return err("You can add up to 30 weekly programs")
            db().execute("insert into church_programs(church_id,day,start,minutes,title,kind,note,link) values(?,?,?,?,?,?,?,?)", (cid, *vals))
        db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/program/<int:rid>")
    def pr_del(rid):
        cid = owner_of("church_programs", rid); e = need(cid or 0)
        if e: return e
        db().execute("delete from church_programs where id=?", (rid,)); db().commit(); return jsonify(ok=True)

    # ----- events
    @app.post("/api/church/<int:cid>/events")
    def ev_add(cid):
        e = need(cid)
        if e: return e
        f = request.form; title, starts = f.get("title", "").strip()[:80], f.get("starts", "")
        if not title or not STAMP.match(starts): return err("Add an event title and a date and time")
        if q1("select count(*) from church_events where church_id=? and starts >= ?", cid, (datetime.utcnow() - timedelta(hours=3)).strftime("%Y-%m-%d %H:%M"))[0] >= 50: return err("You have 50 upcoming events already")
        img, er = save_img("image")
        if er: return err(er)
        cur = db().execute("insert into church_events(church_id,title,starts,place,about,image,created) values(?,?,?,?,?,?,?)", (cid, title, starts, f.get("place", "")[:120], f.get("about", "")[:600], img, now()))
        name = q1("select name from churches where id=?", cid)["name"]
        for r in db().execute("select user_id from members where group_id=? and user_id!=? limit 500", (cid, me())).fetchall():
            db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (r["user_id"], f"{name} announced an event: {title}", f"#/group/{cid}", now()))
        db().commit(); return jsonify(id=cur.lastrowid)

    @app.delete("/api/church/event/<int:rid>")
    def ev_del(rid):
        cid = owner_of("church_events", rid); e = need(cid or 0)
        if e: return e
        db().execute("delete from event_rsvps where event_id=?", (rid,)); db().execute("delete from church_events where id=?", (rid,)); db().commit(); return jsonify(ok=True)

    @app.post("/api/church/event/<int:rid>/rsvp")
    def ev_rsvp(rid):
        if not me(): return err("Please log in first", 401)
        if not q1("select 1 from church_events where id=?", rid): return err("Event not found", 404)
        if db().execute("delete from event_rsvps where event_id=? and user_id=?", (rid, me())).rowcount == 0: db().execute("insert into event_rsvps values(?,?)", (rid, me()))
        db().commit(); return jsonify(ok=True)

    # ----- gallery, team, sermons
    @app.post("/api/church/<int:cid>/photos")
    def ph_add(cid):
        e = need(cid)
        if e: return e
        files = [f for f in request.files.getlist("file") if f and f.filename][:6]
        if not files: return err("Choose at least one photo")
        if q1("select count(*) from church_photos where church_id=?", cid)[0] + len(files) > 24: return err("The gallery holds up to 24 photos")
        for f in files:
            url, er = media.save(f, "image", UPLOADS)
            if er: return err(er)
            db().execute("insert into church_photos(church_id,url,caption,created) values(?,?,?,?)", (cid, url, request.form.get("caption", "")[:120], now()))
        db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/photo/<int:rid>")
    def ph_del(rid):
        cid = owner_of("church_photos", rid); e = need(cid or 0)
        if e: return e
        p = q1("select url from church_photos where id=?", rid)
        try: os.remove(os.path.join(UPLOADS, os.path.basename(p["url"])))
        except OSError: pass
        db().execute("delete from church_photos where id=?", (rid,)); db().commit(); return jsonify(ok=True)

    @app.post("/api/church/<int:cid>/team")
    def tm_add(cid):
        e = need(cid)
        if e: return e
        f = request.form; name = f.get("name", "").strip()[:60]
        if not name: return err("Add a name")
        if q1("select count(*) from church_team where church_id=?", cid)[0] >= 12: return err("You can add up to 12 team members")
        img, er = save_img("photo")
        if er: return err(er)
        db().execute("insert into church_team(church_id,name,role,bio,photo) values(?,?,?,?,?)", (cid, name, f.get("role", "")[:60], f.get("bio", "")[:240], img)); db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/team/<int:rid>")
    def tm_del(rid):
        cid = owner_of("church_team", rid); e = need(cid or 0)
        if e: return e
        db().execute("delete from church_team where id=?", (rid,)); db().commit(); return jsonify(ok=True)

    @app.post("/api/church/<int:cid>/sermons")
    def sm_add(cid):
        e = need(cid)
        if e: return e
        f = request.form; title = f.get("title", "").strip()[:100]; lk = link(f.get("link")); au = None
        fl = request.files.get("audio")
        if fl and fl.filename:
            au, er = media.save(fl, "audio", UPLOADS)
            if er: return err(er)
        if not title or not (lk or au): return err("Add a title and either a link or an audio file")
        if q1("select count(*) from church_sermons where church_id=?", cid)[0] >= 100: return err("You can add up to 100 sermons")
        day = f.get("day", "")[:10] if re.match(r"\d{4}-\d{2}-\d{2}$", f.get("day", "")) else now()[:10]
        db().execute("insert into church_sermons(church_id,title,speaker,day,link,audio,created) values(?,?,?,?,?,?,?)", (cid, title, f.get("speaker", "")[:60], day, lk, au, now())); db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/sermon/<int:rid>")
    def sm_del(rid):
        cid = owner_of("church_sermons", rid); e = need(cid or 0)
        if e: return e
        db().execute("delete from church_sermons where id=?", (rid,)); db().commit(); return jsonify(ok=True)

    # ----- managers, verification, ownership, deletion
    def by_handle(h):
        return q1("select id,name from users where handle=?", str(h or "").strip().lstrip("@").lower())

    @app.post("/api/church/<int:cid>/admins")
    def ad_add(cid):
        e = need(cid)
        if e: return e
        if not (is_owner(cid) or site_role() == "admin"): return err("Only the owner can add managers", 403)
        u = by_handle(request.get_json(force=True).get("handle"))
        if not u: return err("We couldn’t find that @handle")
        db().execute("insert or ignore into church_admins values(?,?)", (cid, u["id"])); db().execute("insert or ignore into members values(?,?)", (cid, u["id"]))
        db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (u["id"], "You were added as a manager of a church page", f"#/cstudio/{cid}", now())); db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/<int:cid>/admins/<int:uid>")
    def ad_del(cid, uid):
        e = need(cid)
        if e: return e
        if not (is_owner(cid) or site_role() == "admin" or uid == me()): return err("Only the owner can remove managers", 403)
        db().execute("delete from church_admins where church_id=? and user_id=?", (cid, uid)); db().commit(); return jsonify(ok=True)

    @app.post("/api/church/<int:cid>/owner")
    def ch_owner(cid):
        if not q1("select 1 from churches where id=?", cid): return err("Church not found", 404)
        if not (is_owner(cid) or site_role() == "admin"): return err("Only the owner or a KOIN admin can do that", 403)
        u = by_handle(request.get_json(force=True).get("handle"))
        if not u: return err("We couldn’t find that @handle")
        db().execute("update churches set owner_id=? where id=?", (u["id"], cid)); db().execute("insert or ignore into members values(?,?)", (cid, u["id"])); db().commit(); return jsonify(ok=True)

    @app.post("/api/church/<int:cid>/verify")
    def ch_verify(cid):
        if site_role() not in ("mod", "admin"): return err("Moderators only", 403)
        db().execute("update churches set verified=? where id=?", (1 if request.get_json(force=True).get("verified") else 0, cid)); db().commit(); return jsonify(ok=True)

    @app.delete("/api/church/<int:cid>")
    def ch_delete(cid):
        if not (is_owner(cid) or site_role() == "admin"): return err("Only the owner can delete this church page", 403)
        purge_church(db(), cid, UPLOADS); db().commit(); return jsonify(ok=True)
