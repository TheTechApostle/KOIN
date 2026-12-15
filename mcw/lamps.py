"""Lamps: 24-hour posts (text, photo, short video, audio) with colour blends, views, Amens and replies."""
import os
from datetime import datetime, timedelta
from flask import jsonify, request
import media, safety

SCHEMA = """
create table if not exists lamps(id integer primary key, user_id int, kind text, body text, media text, bg text, vis text, created text);
create table if not exists lamp_views(lamp_id int, user_id int, primary key(lamp_id, user_id));
create table if not exists lamp_amens(lamp_id int, user_id int, primary key(lamp_id, user_id));
"""
VIS = """(l.user_id=?1 or l.vis='public' or l.user_id in (select followee from follows where follower=?1)
  or l.user_id in (select addressee from friends where requester=?1 and status='accepted')
  or l.user_id in (select requester from friends where addressee=?1 and status='accepted'))"""

def register(app, db, me, err, now):
    UPLOADS = os.path.join(app.static_folder, "uploads")
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()
    cutoff = lambda: (datetime.utcnow() - timedelta(hours=24)).strftime("%Y-%m-%d %H:%M")

    def drop_files(rows):
        for r in rows:
            if r["media"]:
                try: os.remove(os.path.join(UPLOADS, os.path.basename(r["media"])))
                except OSError: pass

    def cleanup():
        old = db().execute("select id,media from lamps where created < ?", (cutoff(),)).fetchall()
        if old:
            drop_files(old)
            for t in ("lamp_views", "lamp_amens"): db().execute(f"delete from {t} where lamp_id in (select id from lamps where created < ?)", (cutoff(),))
            db().execute("delete from lamps where created < ?", (cutoff(),)); db().commit()

    def visible(lid):
        return q1(f"select l.* from lamps l where l.id=?2 and l.created >= ?3 and {VIS}", me() or 0, lid, cutoff())

    @app.get("/api/lamps")
    def l_list():
        cleanup(); m = me() or 0
        hs = ",".join(map(str, safety.hidden(db(), m))) or "0"
        rows = db().execute(f"""select l.id,l.user_id uid,l.kind,l.body,l.media,l.bg,l.created,u.name,u.photo,
            (select count(*) from lamp_views where lamp_id=l.id and user_id=?1) seen,
            (select count(*) from lamp_amens where lamp_id=l.id and user_id=?1) amen,
            (select count(*) from lamp_views where lamp_id=l.id) views, (select count(*) from lamp_amens where lamp_id=l.id) amens
            from lamps l join users u on u.id=l.user_id where l.created >= ?2 and {VIS} and l.user_id not in ({hs}) order by l.id""", (m, cutoff())).fetchall()
        groups = {}
        for r in rows:
            g = groups.setdefault(r["uid"], {"uid": r["uid"], "name": r["name"], "photo": r["photo"], "lamps": []})
            g["lamps"].append({k: r[k] for k in ("id", "kind", "body", "media", "bg", "created", "seen", "amen", "views", "amens")})
        out = list(groups.values())
        for g in out: g["unseen"] = any(not l["seen"] for l in g["lamps"])
        out.sort(key=lambda g: (g["uid"] != m, not g["unseen"], -g["lamps"][-1]["id"]))
        return jsonify(out)

    @app.post("/api/lamps")
    def l_create():
        if not me(): return err("Please log in first", 401)
        f = request.form; kind = f.get("kind"); body = f.get("body", "").strip()[:200]
        if kind not in ("text", "image", "video", "audio"): return err("Choose what to share")
        url = None
        if kind == "text":
            if not body: return err("Write something for your Lamp")
        else:
            fl = request.files.get("media")
            if not fl or not fl.filename: return err("Choose a file first")
            url, e = media.save(fl, kind, UPLOADS)
            if e: return err(e)
        bg = f.get("bg", "")
        bg = bg if media.valid_bg(bg) or (bg == "auto" and kind == "image") else None
        db().execute("insert into lamps(user_id,kind,body,media,bg,vis,created) values(?,?,?,?,?,?,?)",
                     (me(), kind, body, url, bg, "public" if f.get("vis") == "public" else "friends", now()))
        db().commit(); return jsonify(ok=True)

    @app.post("/api/lamps/<int:lid>/view")
    def l_view(lid):
        if me() and visible(lid):
            db().execute("insert or ignore into lamp_views values(?,?)", (lid, me())); db().commit()
        return jsonify(ok=True)

    @app.post("/api/lamps/<int:lid>/amen")
    def l_amen(lid):
        if not me(): return err("Please log in first", 401)
        l = visible(lid)
        if not l: return err("This Lamp is no longer available", 404)
        if db().execute("delete from lamp_amens where lamp_id=? and user_id=?", (lid, me())).rowcount == 0:
            db().execute("insert into lamp_amens values(?,?)", (lid, me()))
            if l["user_id"] != me():
                n = q1("select name from users where id=?", me())["name"]
                db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (l["user_id"], f"{n} said Amen to your Lamp", "#/feed", now()))
        db().commit(); return jsonify(ok=True)

    @app.post("/api/lamps/<int:lid>/reply")
    def l_reply(lid):
        if not me(): return err("Please log in first", 401)
        l = visible(lid)
        if not l or l["user_id"] == me() or l["user_id"] in safety.hidden(db(), me(), mutes=False): return err("You can’t reply to that Lamp")
        b = str(request.get_json(force=True).get("body", "")).strip()[:500]
        if not b: return err("Write a reply first")
        db().execute("insert into messages(sender,recipient,body,created) values(?,?,?,?)", (me(), l["user_id"], "Replied to your Lamp: " + b, now()))
        db().commit(); return jsonify(ok=True)

    @app.get("/api/lamps/<int:lid>/viewers")
    def l_viewers(lid):
        if not q1("select 1 from lamps where id=? and user_id=?", lid, me() or 0): return err("Only the owner can see this", 403)
        rows = db().execute("select u.id,u.name,u.photo from lamp_views v join users u on u.id=v.user_id where v.lamp_id=? and u.id!=? limit 60", (lid, me())).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.delete("/api/lamps/<int:lid>")
    def l_delete(lid):
        l = q1("select media from lamps where id=? and user_id=?", lid, me() or 0)
        if l:
            drop_files([l])
            for t in ("lamp_views", "lamp_amens"): db().execute(f"delete from {t} where lamp_id=?", (lid,))
            db().execute("delete from lamps where id=?", (lid,)); db().commit()
        return jsonify(ok=True)
