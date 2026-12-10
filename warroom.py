"""War room: live prayer sessions with shared prayer points, a synced timer, a request wall and a 24-hour prayer watch.
A war room is a live room (kind='war') so it reuses the room chat, presence and Jitsi audio."""
import os, time, uuid
from flask import jsonify, request

SCHEMA = """
create table if not exists war_points(id integer primary key, room_id int, pos int, text text, ref text);
create table if not exists war_reqs(id integer primary key, room_id int, user_id int, body text, urgent int default 0, created text);
create table if not exists war_pray(req_id int, user_id int, primary key(req_id, user_id));
create table if not exists war_watch(room_id int, hour int, user_id int, primary key(room_id, hour, user_id));
"""

def parse_points(raw):
    out = []
    for line in str(raw).splitlines():
        text, _, ref = line.strip().partition("|")
        if text.strip(): out.append((text.strip()[:200], ref.strip()[:40]))
    return out[:30]

def register(app, db, me, err, now):
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()
    JITSI = os.environ.get("JITSI_DOMAIN", "meet.jit.si")
    war = lambda rid: q1("select * from rooms where id=? and kind='war'", rid)
    here = lambda rid: q1("select count(*) from presence where room_id=? and seen>?", rid, time.time() - 20)[0]
    def is_host(rid):
        r = war(rid); return bool(r and me() and r["host_id"] == me())
    def save_points(rid, pts):
        db().execute("delete from war_points where room_id=?", (rid,))
        db().executemany("insert into war_points(room_id,pos,text,ref) values(?,?,?,?)", [(rid, i + 1, t, r) for i, (t, r) in enumerate(pts)])

    @app.get("/api/war")
    def w_list():
        rows = db().execute("""select r.id,r.title,r.about,r.cur,u.name host,(select count(*) from war_points where room_id=r.id) np
            from rooms r join users u on u.id=r.host_id where r.kind='war' and r.status='live' order by r.id desc limit 40""").fetchall()
        hr = time.gmtime().tm_hour
        return jsonify([{**dict(r), "here": here(r["id"]), "onwatch": q1("select count(*) from war_watch where room_id=? and hour=?", r["id"], hr)[0]} for r in rows])

    @app.post("/api/war")
    def w_create():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True); title = str(d.get("title", "")).strip()[:80]
        if not title: return err("Give your war room a name")
        try: minutes = max(1, min(30, int(d.get("minutes", 5))))
        except (TypeError, ValueError): minutes = 5
        cur = db().execute("insert into rooms(host_id,title,kind,about,slug,starts,status,created,mode,stream,cur,ends,plen) values(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                           (me(), title, "war", str(d.get("about", ""))[:400], "koin-war-" + uuid.uuid4().hex[:12], None, "live", now(), "conference", None, 0, None, minutes * 60))
        rid = cur.lastrowid; save_points(rid, parse_points(d.get("points", "")))
        name = q1("select name from users where id=?", me())["name"]
        for r in db().execute("select follower uid from follows where followee=?1 union select case when requester=?1 then addressee else requester end from friends where status='accepted' and (requester=?1 or addressee=?1)", (me(),)).fetchall():
            db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (r["uid"], f"{name} opened a war room: {title}", f"#/war/{rid}", now()))
        db().commit(); return jsonify(id=rid)

    @app.get("/api/war/<int:rid>")
    def w_state(rid):
        r = war(rid)
        if not r: return err("War room not found", 404)
        if me(): db().execute("insert or replace into presence values(?,?,?)", (rid, me(), time.time())); db().commit()
        pts = [dict(p) for p in db().execute("select pos,text,ref from war_points where room_id=? order by pos", (rid,))]
        reqs = [dict(q) for q in db().execute("""select q.id,q.body,q.urgent,q.created,u.name,u.photo,u.id uid,
            (select count(*) from war_pray where req_id=q.id) n,(select count(*) from war_pray where req_id=q.id and user_id=?) mine
            from war_reqs q join users u on u.id=q.user_id where q.room_id=? order by q.urgent desc, q.id desc limit 30""", (me() or 0, rid))]
        grid = {h: [] for h in range(24)}
        for w in db().execute("select w.hour,u.id,u.name from war_watch w join users u on u.id=w.user_id where w.room_id=? order by w.rowid", (rid,)):
            grid[w["hour"]].append({"id": w["id"], "name": w["name"]})
        host = q1("select name from users where id=?", r["host_id"])["name"]
        return jsonify(id=rid, title=r["title"], about=r["about"], status=r["status"], host_id=r["host_id"], host=host, slug=r["slug"], jitsi=JITSI,
                       cur=r["cur"] or 0, ends=r["ends"], plen=r["plen"] or 300, now=time.time(), utc_hour=time.gmtime().tm_hour, here=here(rid),
                       points=pts, requests=reqs, watch=[{"hour": h, "users": grid[h]} for h in range(24)])

    @app.post("/api/war/<int:rid>/points")
    def w_points(rid):
        if not is_host(rid): return err("Only the leader can do that", 403)
        save_points(rid, parse_points(request.get_json(force=True).get("points", ""))); db().commit(); return jsonify(ok=True)

    @app.post("/api/war/<int:rid>/step")
    def w_step(rid):
        r = war(rid)
        if not r or r["host_id"] != me() or r["status"] != "live": return err("Only the leader can do that", 403)
        n, cur = q1("select count(*) from war_points where room_id=?", rid)[0], r["cur"] or 0
        to = request.get_json(force=True).get("to")
        if to == "next": cur = min(cur + 1, n + 1)
        elif to == "prev": cur = max(cur - 1, 1) if cur else 0
        elif isinstance(to, int): cur = max(1, min(to, n))
        elif to != "restart": return err("Unknown step")
        if n == 0: cur = 0
        ends = time.time() + (r["plen"] or 300) if 1 <= cur <= n else None
        db().execute("update rooms set cur=?, ends=? where id=?", (cur, ends, rid)); db().commit(); return jsonify(ok=True)

    @app.post("/api/war/<int:rid>/requests")
    def w_req(rid):
        if not me(): return err("Please log in first", 401)
        r = war(rid)
        if not r or r["status"] != "live": return err("This war room has closed")
        d = request.get_json(force=True); body = str(d.get("body", "")).strip()[:300]
        if not body: return err("Write your prayer request first")
        db().execute("insert into war_reqs(room_id,user_id,body,urgent,created) values(?,?,?,?,?)", (rid, me(), body, int(bool(d.get("urgent"))), now()))
        db().commit(); return jsonify(ok=True)

    def req_room(qid):
        q = q1("select room_id,user_id,body from war_reqs where id=?", qid); return q

    @app.post("/api/war/req/<int:qid>/pray")
    def w_pray(qid):
        if not me(): return err("Please log in first", 401)
        if not req_room(qid): return err("Request not found", 404)
        if db().execute("delete from war_pray where req_id=? and user_id=?", (qid, me())).rowcount == 0:
            db().execute("insert into war_pray values(?,?)", (qid, me()))
        db().commit(); return jsonify(ok=True)

    @app.post("/api/war/req/<int:qid>/topoint")
    def w_topoint(qid):
        q = req_room(qid)
        if not q or not is_host(q["room_id"]): return err("Only the leader can do that", 403)
        n = q1("select count(*) from war_points where room_id=?", q["room_id"])[0]
        db().execute("insert into war_points(room_id,pos,text,ref) values(?,?,?,?)", (q["room_id"], n + 1, q["body"][:200], "")); db().commit(); return jsonify(ok=True)

    @app.delete("/api/war/req/<int:qid>")
    def w_delreq(qid):
        q = req_room(qid)
        if not q or not (q["user_id"] == me() or is_host(q["room_id"])): return err("You can’t remove that", 403)
        db().execute("delete from war_pray where req_id=?", (qid,)); db().execute("delete from war_reqs where id=?", (qid,)); db().commit(); return jsonify(ok=True)

    @app.post("/api/war/<int:rid>/watch")
    def w_watch(rid):
        if not me(): return err("Please log in first", 401)
        if not war(rid): return err("War room not found", 404)
        try: h = int(request.get_json(force=True).get("hour"))
        except (TypeError, ValueError): return err("Choose an hour")
        if not 0 <= h <= 23: return err("Choose an hour")
        if db().execute("delete from war_watch where room_id=? and hour=? and user_id=?", (rid, h, me())).rowcount == 0:
            db().execute("insert into war_watch values(?,?,?)", (rid, h, me()))
        db().commit(); return jsonify(ok=True)
