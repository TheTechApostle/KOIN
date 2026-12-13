"""KOIN Live rooms: custom LiveKit video/audio plus live chat, prayer requests and Amens."""
import engagement
import os, re, time, uuid
from flask import jsonify, request
import safety

SCHEMA = """
create table if not exists rooms(id integer primary key, host_id int, title text, kind text, about text, slug text, starts text, status text, created text, mode text, stream text, cur int default 0, ends real, plen int default 300);
create table if not exists room_msgs(id integer primary key, room_id int, user_id int, kind text, body text, created text);
create table if not exists presence(room_id int, user_id int, seen real, primary key(room_id, user_id));
"""
KINDS = ("prayer", "fellowship", "worship", "study")

def parse_stream(u):
    """Accept a YouTube or Facebook video/live link. Returns 'yt:<id>' or 'fb:<url>' (or None)."""
    u = u.strip()
    if not u: return None
    m = re.search(r"(?:youtu\.be/|youtube\.com/(?:watch\?(?:[^ ]*&)?v=|live/|embed/|shorts/))([A-Za-z0-9_-]{11})", u)
    if m: return "yt:" + m.group(1)
    if re.match(r"https://(www\.|m\.|web\.)?(facebook\.com|fb\.watch)/", u): return "fb:" + u[:300]
    raise ValueError

def register(app, db, me, err, now):
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()

    def here(rid): return q1("select count(*) from presence where room_id=? and seen>?", rid, time.time() - 20)[0]
    def ping(rid):
        if me(): db().execute("insert or replace into presence values(?,?,?)", (rid, me(), time.time())); db().commit()
    def announce(rid, title):
        name = q1("select name from users where id=?", me())["name"]
        for r in db().execute("select follower uid from follows where followee=?1 union select case when requester=?1 then addressee else requester end from friends where status='accepted' and (requester=?1 or addressee=?1)", (me(),)).fetchall():
            db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (r["uid"], f"{name} is live: {title}", f"#/live/{rid}", now()))

    @app.get("/api/rooms")
    def rooms():
        db().execute("update rooms set status='ended' where status='live' and kind!='war' and created < datetime('now','-12 hours')"); db().commit()
        rows = db().execute("""select r.id,r.title,r.kind,r.mode,r.about,r.starts,r.status,r.host_id,u.name host,u.photo hphoto
            from rooms r join users u on u.id=r.host_id where r.status!='ended'
            order by (r.status='live') desc, r.starts, r.id desc limit 40""").fetchall()
        return jsonify([{**dict(r), "here": here(r["id"])} for r in rows])

    @app.post("/api/rooms")
    def create():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True); title = str(d.get("title", "")).strip()[:80]
        if not title: return err("Give your room a title")
        starts = str(d.get("starts", "")).strip() or None
        if starts and not re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", starts): return err("That date and time isn’t valid")
        kind = d.get("kind") if d.get("kind") in KINDS else "fellowship"
        status = "scheduled" if starts else "live"
        mode = "broadcast" if d.get("mode") == "broadcast" else "conference"
        try: stream = parse_stream(str(d.get("stream", ""))) if mode == "broadcast" else None
        except ValueError: return err("Paste a YouTube or Facebook video or live link (the link to the video itself)")
        cur = db().execute("insert into rooms(host_id,title,kind,about,slug,starts,status,created,mode,stream) values(?,?,?,?,?,?,?,?,?,?)",
                           (me(), title, kind, str(d.get("about", ""))[:400], "koin-" + uuid.uuid4().hex[:12], starts, status, now(), mode, stream))
        if status == "live": announce(cur.lastrowid, title)
        db().commit()
        engagement.room_invites(app, db, cur.lastrowid, me(), title, str(d.get("about", ""))[:400], starts)
        return jsonify(id=cur.lastrowid)

    @app.get("/api/rooms/<int:rid>")
    def room(rid):
        r = db().execute("select r.*,u.name host,u.photo hphoto from rooms r join users u on u.id=r.host_id where r.id=?", (rid,)).fetchone()
        if not r: return err("Room not found", 404)
        ping(rid); return jsonify(**dict(r), here=here(rid), meet_provider="livekit")

    def set_status(rid, frm, to):
        r = q1("select title from rooms where id=? and host_id=? and status=?", rid, me() or 0, frm)
        if not r: return err("Only the host can do that", 403)
        db().execute("update rooms set status=? where id=?", (to, rid))
        if to == "live": announce(rid, r["title"])
        db().commit(); return jsonify(ok=True)

    @app.post("/api/rooms/<int:rid>/start")
    def start(rid): return set_status(rid, "scheduled", "live")

    @app.post("/api/rooms/<int:rid>/end")
    def end(rid): return set_status(rid, "live", "ended")

    @app.get("/api/rooms/<int:rid>/chat")
    def chat(rid):
        ping(rid); after = int(request.args.get("after", 0))
        sel = "select m.id,m.kind,m.body,m.created,u.name,u.photo,u.id uid from room_msgs m join users u on u.id=m.user_id where m.room_id=? and m.id>? and m.user_id not in (" + (",".join(map(str, safety.hidden(db(), me() or 0))) or "0") + ") "
        rows = db().execute(sel + ("order by m.id desc limit 50" if after == 0 else "order by m.id limit 100"), (rid, after)).fetchall()
        msgs = [dict(r) for r in (reversed(rows) if after == 0 else rows)]
        st = q1("select status from rooms where id=?", rid)
        return jsonify(msgs=msgs, here=here(rid), status=st["status"] if st else "ended")

    @app.post("/api/rooms/<int:rid>/chat")
    def say(rid):
        if not me(): return err("Please log in first", 401)
        st = q1("select status from rooms where id=?", rid)
        if not st or st["status"] == "ended": return err("This gathering has ended")
        d = request.get_json(force=True); kind = d.get("kind") if d.get("kind") in ("chat", "prayer", "amen") else "chat"
        body = "Amen" if kind == "amen" else str(d.get("body", "")).strip()[:300]
        if not body: return err("Write a message first")
        db().execute("insert into room_msgs(room_id,user_id,kind,body,created) values(?,?,?,?,?)", (rid, me(), kind, body, now()))
        db().commit(); return jsonify(ok=True)
