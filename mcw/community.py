"""Friends (requests, accept, unfriend) and community groups with shareable invite links."""
import uuid
from flask import jsonify, request
import safety, engagement

SCHEMA = """
create table if not exists friends(requester int, addressee int, status text, created text, primary key(requester, addressee));
create table if not exists communities(id integer primary key, name text, about text, privacy text, owner_id int, token text, created text);
create table if not exists cmembers(community_id int, user_id int, role text, created text, primary key(community_id, user_id));
"""

def register(app, db, me, err, now):
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()
    def uname(): return q1("select name from users where id=?", me())["name"]
    def notify(uid, text, link):
        if uid and uid != me(): db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (uid, text, link, now()))
    def state(other):
        r = q1("select requester,status from friends where (requester=?1 and addressee=?2) or (requester=?2 and addressee=?1)", me() or 0, other)
        if not r: return "none"
        return "friends" if r["status"] == "accepted" else ("sent" if r["requester"] == me() else "received")

    # ---------- friends
    @app.get("/api/friends/with/<int:uid>")
    def f_with(uid):
        n = q1("select count(*) from friends where status='accepted' and (requester=? or addressee=?)", uid, uid)[0]
        return jsonify(state=state(uid), count=n)

    @app.post("/api/friends/<int:uid>")
    def f_add(uid):
        if not me(): return err("Please log in first", 401)
        if uid == me() or uid in safety.hidden(db(), me(), mutes=False) or not q1("select 1 from users where id=?", uid): return err("You can’t add that person")
        s = state(uid)
        if s == "received": return f_accept(uid)
        if s == "none":
            db().execute("insert into friends values(?,?,?,?)", (me(), uid, "pending", now()))
            notify(uid, f"{uname()} sent you a friend request", "#/friends"); db().commit()
            engagement.friend_request_email(app, db, me(), uid)
        return jsonify(ok=True)

    @app.post("/api/friends/<int:uid>/accept")
    def f_accept(uid):
        if not me(): return err("Please log in first", 401)
        if db().execute("update friends set status='accepted' where requester=? and addressee=? and status='pending'", (uid, me())).rowcount:
            notify(uid, f"{uname()} accepted your friend request", f"#/profile/{me()}")
        db().commit(); return jsonify(ok=True)

    @app.post("/api/friends/<int:uid>/decline")
    def f_decline(uid):
        db().execute("delete from friends where status='pending' and ((requester=?1 and addressee=?2) or (requester=?2 and addressee=?1))", (uid, me() or 0))
        db().commit(); return jsonify(ok=True)

    @app.delete("/api/friends/<int:uid>")
    def f_remove(uid):
        db().execute("delete from friends where status='accepted' and ((requester=?1 and addressee=?2) or (requester=?2 and addressee=?1))", (uid, me() or 0))
        db().commit(); return jsonify(ok=True)

    @app.get("/api/friends")
    def f_list():
        if not me(): return jsonify(friends=[], incoming=[], outgoing=[], suggestions=[])
        base, m = "select u.id,u.name,u.photo,u.city from users u join friends f on ", (me(),)
        rows = lambda sql: [dict(r) for r in db().execute(sql, m).fetchall()]
        return jsonify(
            friends=rows(base + "((f.requester=?1 and f.addressee=u.id) or (f.addressee=?1 and f.requester=u.id)) where f.status='accepted' order by u.name"),
            incoming=rows(base + "f.addressee=?1 and f.requester=u.id where f.status='pending'"),
            outgoing=rows(base + "f.requester=?1 and f.addressee=u.id where f.status='pending'"),
            suggestions=rows("select id,name,photo,city from users where id!=?1 and id not in (select addressee from friends where requester=?1 union select requester from friends where addressee=?1) order by random() limit 12"))

    # ---------- groups
    def role(cid):
        r = q1("select role from cmembers where community_id=? and user_id=?", cid, me() or 0); return r["role"] if r else None
    N = "(select count(*) from cmembers where community_id=c.id)"

    @app.get("/api/groups")
    def g_list():
        q, m = "%" + request.args.get("q", "").strip() + "%", me() or 0
        rows = db().execute(f"""select c.id,c.name,c.about,c.privacy,{N} n,
            (select count(*) from cmembers where community_id=c.id and user_id=?1) joined from communities c
            where (c.privacy='public' or c.id in (select community_id from cmembers where user_id=?1)) and c.name like ?2
            order by joined desc, n desc limit 50""", (m, q)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.post("/api/groups")
    def g_create():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True); name = str(d.get("name", "")).strip()[:60]
        if not name: return err("Give your group a name")
        cur = db().execute("insert into communities(name,about,privacy,owner_id,token,created) values(?,?,?,?,?,?)",
                           (name, str(d.get("about", ""))[:400], "private" if d.get("privacy") == "private" else "public", me(), uuid.uuid4().hex[:16], now()))
        db().execute("insert into cmembers values(?,?,?,?)", (cur.lastrowid, me(), "admin", now())); db().commit()
        return jsonify(id=cur.lastrowid)

    @app.get("/api/groups/<int:cid>")
    def g_get(cid):
        c = db().execute(f"select c.id,c.name,c.about,c.privacy,c.token,{N} n from communities c where c.id=?", (cid,)).fetchone()
        if not c: return err("Group not found", 404)
        r, out = role(cid), dict(c)
        out.update(joined=bool(r), role=r, locked=c["privacy"] == "private" and not r)
        out["members"] = [] if out["locked"] else [dict(x) for x in db().execute(
            "select u.id,u.name,u.photo from cmembers m join users u on u.id=m.user_id where m.community_id=? order by m.created limit 12", (cid,))]
        if not r or (c["privacy"] == "private" and r != "admin"): out["token"] = None
        return jsonify(out)

    @app.post("/api/groups/<int:cid>/join")
    def g_join(cid):
        if not me(): return err("Please log in first", 401)
        c = q1("select name,privacy,owner_id from communities where id=?", cid)
        if not c: return err("Group not found", 404)
        if c["privacy"] == "private": return err("This group is private. Ask a member for the invite link.", 403)
        if db().execute("insert or ignore into cmembers values(?,?,?,?)", (cid, me(), "member", now())).rowcount:
            notify(c["owner_id"], f"{uname()} joined {c['name']}", f"#/g/{cid}")
        db().commit(); return jsonify(ok=True)

    @app.post("/api/groups/<int:cid>/leave")
    def g_leave(cid):
        c = q1("select owner_id from communities where id=?", cid)
        if c and c["owner_id"] == me(): return err("You own this group. Delete it instead of leaving.")
        db().execute("delete from cmembers where community_id=? and user_id=?", (cid, me() or 0)); db().commit(); return jsonify(ok=True)

    @app.delete("/api/groups/<int:cid>")
    def g_delete(cid):
        if not q1("select 1 from communities where id=? and owner_id=?", cid, me() or 0): return err("Only the owner can delete this group", 403)
        for sql in ("delete from posts where community_id=?", "delete from cmembers where community_id=?", "delete from communities where id=?"):
            db().execute(sql, (cid,))
        db().commit(); return jsonify(ok=True)

    @app.post("/api/groups/<int:cid>/reset-link")
    def g_reset(cid):
        if role(cid) != "admin": return err("Only admins can do that", 403)
        db().execute("update communities set token=? where id=?", (uuid.uuid4().hex[:16], cid)); db().commit(); return jsonify(ok=True)

    @app.get("/api/invite/<token>")
    def inv_get(token):
        c = db().execute(f"select c.id,c.name,c.about,c.privacy,{N} n from communities c where c.token=?", (token,)).fetchone()
        if not c: return err("This invite link is no longer valid", 404)
        return jsonify(**dict(c), joined=bool(role(c["id"])))

    @app.post("/api/invite/<token>/accept")
    def inv_accept(token):
        if not me(): return err("Please log in first", 401)
        c = q1("select id,name,owner_id from communities where token=?", token)
        if not c: return err("This invite link is no longer valid", 404)
        if db().execute("insert or ignore into cmembers values(?,?,?,?)", (c["id"], me(), "member", now())).rowcount:
            notify(c["owner_id"], f"{uname()} joined {c['name']} with your invite link", f"#/g/{c['id']}")
        db().commit(); return jsonify(id=c["id"])
