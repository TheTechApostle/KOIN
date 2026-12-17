"""Social layer: posts, likes, comments, follows, groups (churches), messages, notifications."""
import os, re, uuid
import media, tags, safety
from flask import jsonify, request

SCHEMA = """
create table if not exists posts(id integer primary key, user_id int, kind text, body text, urgent int default 0, anon int default 0, group_id int, image text, created text);
create table if not exists likes(post_id int, user_id int, primary key(post_id, user_id));
create table if not exists follows(follower int, followee int, primary key(follower, followee));
create table if not exists members(group_id int, user_id int, primary key(group_id, user_id));
create table if not exists messages(id integer primary key, sender int, recipient int, body text, created text, seen int default 0);
create table if not exists notifs(id integer primary key, user_id int, text text, link text, created text, seen int default 0);
"""

def register(app, db, me, err, now):
    app.config["MAX_CONTENT_LENGTH"] = 30 * 1024 * 1024
    UPLOADS = os.path.join(app.static_folder, "uploads")
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()

    def uname(): return q1("select name from users where id=?", me())["name"]
    def notify(uid, text, link="#/feed"):
        if uid and uid != me(): db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (uid, text, link, now()))
    def owner(pid):
        r = q1("select user_id from posts where id=?", pid); return r["user_id"] if r else None
    def toggle(table, col, pid, text):
        if not me(): return err("Please log in first", 401)
        if db().execute(f"delete from {table} where {col}=? and user_id=?", (pid, me())).rowcount == 0:
            db().execute(f"insert into {table} values(?,?)", (pid, me())); notify(owner(pid), f"{uname()} {text}")
        db().commit(); return jsonify(ok=True)

    @app.get("/api/me")
    def whoami():
        u = q1("select id,name,photo,handle,role,coalesce(show_online,1) so from users where id=?", me() or 0)
        if not u: return jsonify(id=None, name=None)
        n = lambda t, c: q1(f"select count(*) from {t} where {c}=? and seen=0", u["id"])[0]
        return jsonify(id=u["id"], name=u["name"], photo=u["photo"], handle=u["handle"], role=u["role"], show_online=bool(u["so"]), alerts=n("notifs", "user_id"), msgs=n("messages", "recipient"), reqs=q1("select count(*) from friends where addressee=? and status='pending'", u["id"])[0])

    @app.get("/api/feed")
    def feed():
        a, where, args = request.args, ["1=1"], []
        if a.get("kind"): where.append("p.kind=?"); args.append(a["kind"])
        if a.get("tag"): where.append("p.id in (select post_id from post_tags where tag=?)"); args.append(a["tag"].lower()[:30])
        if a.get("post"): where.append("p.id=?"); args.append(int(a["post"]))
        hidc = ",".join(map(str, safety.hidden(db(), me() or 0)))
        if hidc: where.append(f"p.user_id not in ({hidc})")
        where.append("(coalesce(p.hidden,0)=0 or p.user_id=?)"); args.append(me() or 0)
        if a.get("group"): where.append("p.group_id=?"); args.append(int(a["group"]))
        if a.get("community"):
            cid = int(a["community"]); cp = q1("select privacy from communities where id=?", cid)
            if not cp or (cp["privacy"] == "private" and not q1("select 1 from cmembers where community_id=? and user_id=?", cid, me() or 0)): return jsonify([])
            where.append("p.community_id=?"); args.append(cid)
        else:
            where.append("(p.community_id is null or p.community_id in (select community_id from cmembers where user_id=?))"); args.append(me() or 0)
        if a.get("user"): where.append("p.user_id=? and p.anon=0"); args.append(int(a["user"]))
        if a.get("scope") == "following":
            where.append("(p.user_id in (select followee from follows where follower=?) or p.user_id in (select addressee from friends where requester=? and status='accepted') or p.user_id in (select requester from friends where addressee=? and status='accepted') or p.user_id=?)"); args += [me() or 0] * 4
        m = me() or 0
        rows = db().execute(f"""select p.id,p.kind,p.body,p.urgent,p.image,p.video,p.audio,p.bg,p.created,p.group_id gid,
            case when p.anon then 0 else p.user_id end uid, case when p.anon then 'Anonymous' else u.name end name,
            (p.user_id=?) own, case when p.anon then null else u.photo end photo, g.name grp, p.community_id cid, cm.name cgrp,
            (select count(*) from likes where post_id=p.id) likes,
            (select count(*) from likes where post_id=p.id and user_id=?) liked,
            (select count(*) from praying where prayer_id=p.id) praying,
            (select count(*) from praying where prayer_id=p.id and user_id=?) mine
            from posts p join users u on u.id=p.user_id left join churches g on g.id=p.group_id left join communities cm on cm.id=p.community_id
            where {' and '.join(where)} order by p.id desc limit 40""", [m, m, m] + args).fetchall()
        out = []
        for r in rows:
            cm = db().execute("select c.id,c.parent_id parent,c.body,u.name,u.photo,u.id uid,(c.user_id=?) own from comments c join users u on u.id=c.user_id where prayer_id=?" + (f" and c.user_id not in ({hidc})" if hidc else "") + " order by c.id", (m, r["id"])).fetchall()
            out.append({**dict(r), "comments": [dict(c) for c in cm]})
        return jsonify(out)

    @app.post("/api/posts")
    def add_post():
        if not me(): return err("Please log in first", 401)
        if safety.too_fast(db(), "posts", "user_id", me(), 10, 10): return err("You’re posting very fast. Please wait a few minutes.", 429)
        f, img = request.form, None
        body, file = f.get("body", "").strip()[:2000], request.files.get("image")
        cid = int(f["community"]) if f.get("community") else None
        gid = int(f["group"]) if f.get("group") else None
        if gid and not q1("select 1 from members where group_id=? and user_id=?", gid, me()): return err("Join this church to post in its feed", 403)
        if cid and not q1("select 1 from cmembers where community_id=? and user_id=?", cid, me()): return err("Join the group to post in it", 403)
        vid = aud = None
        for k_ in ("image", "video", "audio"):
            fl = request.files.get(k_)
            if fl and fl.filename:
                url, e = media.save(fl, k_, UPLOADS)
                if e: return err(e)
                if k_ == "image": img = url
                elif k_ == "video": vid = url
                else: aud = url
        if not (body or img or vid or aud): return err("Write something or add a photo, audio or video")
        kind = f.get("kind") if f.get("kind") in ("post", "prayer", "testimony") else "post"
        bg = f.get("bg", "") if media.valid_bg(f.get("bg", "")) and not (img or vid or aud) and len(body) <= 220 else None
        cur = db().execute("insert into posts(user_id,kind,body,urgent,anon,group_id,community_id,image,video,audio,bg,created) values(?,?,?,?,?,?,?,?,?,?,?,?)",
                     (me(), kind, body, int(f.get("urgent") == "1"), int(f.get("anon") == "1" and kind == "prayer"),
                      int(f["group"]) if f.get("group") else None, cid, img, vid, aud, bg, now()))
        tags.apply(db(), me(), "Someone" if (f.get("anon") == "1" and kind == "prayer") else uname(), cur.lastrowid, body, f"#/post/{cur.lastrowid}", now(), "a post")
        db().commit(); return jsonify(ok=True)

    @app.put("/api/posts/<int:pid>")
    def edit_post(pid):
        if not me(): return err("Please log in first", 401)
        post = q1("select id,user_id,body from posts where id=?", pid)
        if not post: return err("Post not found", 404)
        if post["user_id"] != me(): return err("You can only edit your own posts", 403)
        data = request.get_json(force=True) or {}
        body = str(data.get("body", "")).strip()[:12000]
        if not body: return err("Post content cannot be empty")
        db().execute("update posts set body=? where id=? and user_id=?", (body, pid, me()))
        db().commit()
        return jsonify(ok=True)

    @app.delete("/api/posts/<int:pid>")
    def del_post(pid):
        db().execute("delete from post_tags where post_id in (select id from posts where id=? and user_id=?)", (pid, me() or 0)); db().execute("delete from posts where id=? and user_id=?", (pid, me() or 0)); db().commit(); return jsonify(ok=True)

    @app.post("/api/posts/<int:pid>/like")
    def like(pid): return toggle("likes", "post_id", pid, "said Amen to your post")

    @app.post("/api/posts/<int:pid>/pray")
    def pray(pid): return toggle("praying", "prayer_id", pid, "is praying for your request")

    @app.post("/api/posts/<int:pid>/comments")
    def comment(pid):
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True); b = str(d.get("body", "")).strip()[:300]
        if safety.too_fast(db(), "comments", "user_id", me(), 30, 10): return err("You’re commenting very fast. Please wait a few minutes.", 429)
        par = None
        if d.get("parent"):
            par = q1("select user_id from comments where id=? and prayer_id=?", int(d["parent"]), pid)
            if not par: return err("That comment no longer exists")
        if b:
            db().execute("insert into comments(prayer_id,user_id,body,created,parent_id) values(?,?,?,?,?)", (pid, me(), b, now(), int(d["parent"]) if par else None))
            if par: notify(par["user_id"], f"{uname()} replied to your comment")
            if not par or par["user_id"] != owner(pid): notify(owner(pid), f"{uname()} commented on your post")
            tags.apply(db(), me(), uname(), pid, b, f"#/post/{pid}", now(), "a comment", tags=False)
            db().commit()
        return jsonify(ok=True)

    @app.delete("/api/comments/<int:cid>")
    def del_comment(cid):
        db().execute("""with recursive d(id) as (select id from comments where id=? and user_id=?
            union all select c.id from comments c join d on c.parent_id=d.id) delete from comments where id in (select id from d)""", (cid, me() or 0))
        db().commit(); return jsonify(ok=True)

    @app.get("/api/users/<int:uid>")
    def user(uid):
        u = q1("select id,name,handle,bio,city,photo from users where id=?", uid)
        if not u or uid in safety.hidden(db(), me() or 0, mutes=False): return err("Person not found", 404)
        return jsonify(**dict(u), followers=q1("select count(*) from follows where followee=?", uid)[0],
                       following=q1("select count(*) from follows where follower=?", uid)[0],
                       fol=bool(q1("select 1 from follows where follower=? and followee=?", me() or 0, uid)))

    @app.put("/api/me/profile")
    def edit_profile():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True)
        h = str(d.get("handle", "")).strip().lstrip("@").lower()
        if h:
            if not re.fullmatch(r"[a-z0-9_]{3,20}", h): return err("Handles use 3 to 20 letters, numbers or underscores")
            if q1("select 1 from users where handle=? and id!=?", h, me()): return err("That handle is already taken")
            db().execute("update users set handle=? where id=?", (h, me()))
        db().execute("update users set bio=?, city=? where id=?", (str(d.get("bio", ""))[:300], str(d.get("city", ""))[:60], me())); db().commit()
        return jsonify(ok=True)

    @app.post("/api/users/<int:uid>/follow")
    def follow(uid):
        if not me(): return err("Please log in first", 401)
        if uid == me() or uid in safety.hidden(db(), me(), mutes=False): return err("You can’t follow this person")
        if db().execute("delete from follows where follower=? and followee=?", (me(), uid)).rowcount == 0:
            db().execute("insert into follows values(?,?)", (me(), uid)); notify(uid, f"{uname()} started following you", f"#/profile/{me()}")
        db().commit(); return jsonify(ok=True)

    @app.get("/api/people")
    def people():
        q = request.args.get("q", "").strip()
        hs = ",".join(map(str, safety.hidden(db(), me() or 0, mutes=False))) or "0"
        sql = f"select id,name,handle,city,photo from users where id!=? and (name like ? or handle like ?) and id not in ({hs}) and coalesce(status,'active')='active'" + ("" if q else " and id not in (select addressee from friends where requester=?) and id not in (select requester from friends where addressee=?)") + " order by random() limit 8"
        args = (me() or 0, "%" + q + "%", "%" + q.lstrip("@") + "%") + (() if q else (me() or 0, me() or 0))
        return jsonify([dict(r) for r in db().execute(sql, args)])

    @app.get("/api/messages")
    def convs():
        if not me(): return jsonify([])
        rows = db().execute("""select u.id,u.name,u.photo,m.body,m.created,
            (select count(*) from messages where sender=u.id and recipient=?1 and seen=0) unread
            from users u join messages m on m.id=(select max(id) from messages where (sender=u.id and recipient=?1) or (sender=?1 and recipient=u.id))
            where u.id!=?1 and u.id not in (""" + (",".join(map(str, safety.hidden(db(), me(), mutes=False))) or "0") + """) order by m.id desc""", (me(),)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.get("/api/messages/<int:uid>")
    def thread(uid):
        if not me() or uid in safety.hidden(db(), me(), mutes=False): return jsonify([])
        db().execute("update messages set seen=1 where sender=? and recipient=?", (uid, me())); db().commit()
        after = request.args.get("after", type=int) or 0
        rows = db().execute("select id,body,created,kind,audio,secs,(sender=?1) mine from messages where id>?3 and ((sender=?1 and recipient=?2) or (sender=?2 and recipient=?1)) order by id", (me(), uid, after)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.post("/api/messages/<int:uid>")
    def send(uid):
        if not me(): return err("Please log in first", 401)
        if uid in safety.hidden(db(), me(), mutes=False): return err("You can’t message this person")
        if safety.too_fast(db(), "messages", "sender", me(), 40, 10): return err("You’re sending messages very fast. Please slow down.", 429)
        b = str(request.get_json(force=True).get("body", "")).strip()[:1000]
        if b: db().execute("insert into messages(sender,recipient,body,created) values(?,?,?,?)", (me(), uid, b, now())); db().commit()
        return jsonify(ok=True)

    @app.post("/api/messages/<int:uid>/voice")
    def send_voice(uid):
        if not me(): return err("Please log in first", 401)
        if uid in safety.hidden(db(), me(), mutes=False): return err("You can’t message this person")
        if safety.too_fast(db(), "messages", "sender", me(), 40, 10): return err("You’re sending messages very fast. Please slow down.", 429)
        f = request.files.get("audio")
        if not f: return err("No recording received")
        secs = max(1, min(int(float(request.form.get("secs") or 1)), 180))
        url, e = media.save(f, "audio", UPLOADS)
        if e: return err(e)
        db().execute("insert into messages(sender,recipient,body,created,kind,audio,secs) values(?,?,?,?,'voice',?,?)", (me(), uid, "🎤 Voice note", now(), url, secs)); db().commit()
        return jsonify(ok=True)

    @app.get("/api/notifs")
    def notifs():
        if not me(): return jsonify([])
        rows = db().execute("select text,link,created,seen from notifs where user_id=? order by id desc limit 40", (me(),)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.post("/api/notifs/seen")
    def notifs_seen():
        if me(): db().execute("update notifs set seen=1 where user_id=?", (me(),)); db().commit()
        return jsonify(ok=True)

    @app.post("/api/me/photo")
    def set_photo():
        f = request.files.get("photo")
        if not me() or not f: return err("Choose a photo")
        url, e = media.save(f, "image", UPLOADS)
        if e: return err(e)
        db().execute("update users set photo=? where id=?", (url, me())); db().commit()
        return jsonify(ok=True)

    CH = """select c.*,(select count(*) from members where group_id=c.id) n,
            (select count(*) from members where group_id=c.id and user_id=?) joined from churches c """

    @app.get("/api/churches")
    def churches():
        q = "%" + request.args.get("q", "").strip() + "%"
        return jsonify([dict(r) for r in db().execute(CH + "where city like ? or name like ? order by city,name", (me() or 0, q, q))])

    @app.get("/api/churches/<int:cid>")
    def church(cid):
        r = db().execute(CH + "where c.id=?", (me() or 0, cid)).fetchone()
        return jsonify(dict(r)) if r else err("Church not found", 404)

    @app.post("/api/churches")
    def add_church():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True)
        if not (d.get("name") and d.get("city")): return err("Church name and city are required")
        if q1("select count(*) from churches where owner_id=?", me())[0] >= 3: return err("You can create up to 3 church pages")
        site = str(d.get("website", "")).strip()
        site = site if site.startswith(("http://", "https://")) else ("https://" + site if "." in site and ":" not in site else "")
        fl = lambda k: float(d[k]) if d.get(k) not in (None, "") else None
        cur = db().execute("insert into churches(name,city,address,times,lat,lng,phone,website,about,denom,owner_id) values(?,?,?,?,?,?,?,?,?,?,?)",
                           (d["name"], d["city"], d.get("address", ""), d.get("times", ""), fl("lat"), fl("lng"), d.get("phone", ""), site, str(d.get("about", ""))[:600], d.get("denom", ""), me()))
        db().execute("insert into members values(?,?)", (cur.lastrowid, me())); db().commit(); return jsonify(ok=True, id=cur.lastrowid)

    @app.post("/api/churches/<int:cid>/join")
    def join(cid):
        if not me(): return err("Please log in first", 401)
        if db().execute("delete from members where group_id=? and user_id=?", (cid, me())).rowcount == 0:
            db().execute("insert into members values(?,?)", (cid, me()))
        db().commit(); return jsonify(ok=True)
