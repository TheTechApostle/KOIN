"""Trust and safety: block, mute, report, moderation, rate limits, account deletion and data export."""
import os
from datetime import datetime, timedelta
from flask import jsonify, render_template, request, session
from werkzeug.security import check_password_hash
from legal import LEGAL
import church as church_mod

SCHEMA = """
create table if not exists blocks(blocker int, blocked int, primary key(blocker, blocked));
create table if not exists mutes(muter int, muted int, primary key(muter, muted));
create table if not exists reports(id integer primary key, reporter int, kind text, ref_id int, author int, reason text, note text, snap text, media text, created text, status text default 'open');
create table if not exists mod_log(id integer primary key, mod_id int, action text, kind text, ref_id int, target int, note text, created text);
"""
KINDS = ("post", "comment", "lamp", "user", "church")
REASONS = ("spam", "harassment", "hate", "sexual", "violence", "selfharm", "scam", "misinfo", "other")
utc = lambda: datetime.utcnow().strftime("%Y-%m-%d %H:%M")

def hidden(con, uid, mutes=True):
    """Ids whose content this person should not see: people they blocked, people who blocked them, and (optionally) people they muted."""
    if not uid: return []
    ids = {r[0] for r in con.execute("select blocked from blocks where blocker=? union select blocker from blocks where blocked=?", (uid, uid))}
    if mutes: ids |= {r[0] for r in con.execute("select muted from mutes where muter=?", (uid,))}
    return sorted(ids)

def too_fast(con, table, col, uid, limit, minutes):
    since = (datetime.utcnow() - timedelta(minutes=minutes)).strftime("%Y-%m-%d %H:%M")
    return con.execute(f"select count(*) from {table} where {col}=? and created >= ?", (uid, since)).fetchone()[0] >= limit

def blocked_msg(u):
    if not u: return None
    st = u["status"] or "active"
    if st == "banned": return "This account was removed for breaking the KOIN community guidelines."
    if st == "suspended" and (u["until"] or "") > utc(): return f"This account is suspended until {u['until']} UTC."
    return None

def snapshot(con, kind, ref):
    """(author id, short text, media url) for a reportable item, or None."""
    if kind == "post":
        r = con.execute("select user_id,body,image,video,audio from posts where id=?", (ref,)).fetchone()
        if not r: return None
        tag = " [photo]" if r["image"] else " [video]" if r["video"] else " [audio]" if r["audio"] else ""
        return r["user_id"], (r["body"] or "")[:400] + tag, r["image"] or r["video"] or r["audio"]
    if kind == "comment":
        r = con.execute("select user_id,body from comments where id=?", (ref,)).fetchone()
        return (r["user_id"], (r["body"] or "")[:400], None) if r else None
    if kind == "lamp":
        r = con.execute("select user_id,kind,body,media from lamps where id=?", (ref,)).fetchone()
        return (r["user_id"], f"[{r['kind']} Lamp] " + (r["body"] or "")[:300], r["media"]) if r else None
    if kind == "church":
        r = con.execute("select owner_id,name,tagline,about from churches where id=?", (ref,)).fetchone()
        return (r["owner_id"], f"[Church page] {r['name']}. {r['tagline'] or ''} {r['about'] or ''}"[:400], None) if r else None
    r = con.execute("select id,name,handle,bio from users where id=?", (ref,)).fetchone()
    return (r["id"], f"{r['name']} (@{r['handle']}) {r['bio'] or ''}"[:300], None) if r else None

def delete_content(con, kind, ref, uploads):
    """Remove a post, comment or Lamp (and its files). Returns the author's id, or None if it was already gone."""
    def unlink(url):
        if url:
            try: os.remove(os.path.join(uploads, os.path.basename(url)))
            except OSError: pass
    if kind == "post":
        r = con.execute("select user_id,image,video,audio from posts where id=?", (ref,)).fetchone()
        if not r: return None
        for u in (r["image"], r["video"], r["audio"]): unlink(u)
        for sql in ("delete from post_tags where post_id=?", "delete from comments where prayer_id=?", "delete from likes where post_id=?", "delete from praying where prayer_id=?", "delete from posts where id=?"): con.execute(sql, (ref,))
        return r["user_id"]
    if kind == "comment":
        r = con.execute("select user_id from comments where id=?", (ref,)).fetchone()
        if not r: return None
        con.execute("with recursive d(id) as (select id from comments where id=? union all select c.id from comments c join d on c.parent_id=d.id) delete from comments where id in (select id from d)", (ref,))
        return r["user_id"]
    if kind == "lamp":
        r = con.execute("select user_id,media from lamps where id=?", (ref,)).fetchone()
        if not r: return None
        unlink(r["media"])
        for sql in ("delete from lamp_views where lamp_id=?", "delete from lamp_amens where lamp_id=?", "delete from lamps where id=?"): con.execute(sql, (ref,))
        return r["user_id"]
    if kind == "church": return church_mod.purge_church(con, ref, uploads)
    return None

def purge_user(con, uid, uploads):
    """Delete an account and everything it created."""
    files = [r[0] for r in con.execute("""select image from posts where user_id=?1 and image is not null union all select video from posts where user_id=?1 and video is not null
        union all select audio from posts where user_id=?1 and audio is not null union all select media from lamps where user_id=?1 and media is not null
        union all select photo from users where id=?1 and photo is not null""", (uid,))]
    for (pid,) in [tuple(r) for r in con.execute("select id from posts where user_id=?", (uid,))]:
        for sql in ("delete from post_tags where post_id=?", "delete from comments where prayer_id=?", "delete from likes where post_id=?", "delete from praying where prayer_id=?"): con.execute(sql, (pid,))
    for (lid,) in [tuple(r) for r in con.execute("select id from lamps where user_id=?", (uid,))]:
        con.execute("delete from lamp_views where lamp_id=?", (lid,)); con.execute("delete from lamp_amens where lamp_id=?", (lid,))
    for (cid,) in [tuple(r) for r in con.execute("select id from communities where owner_id=?", (uid,))]:
        for sql in ("delete from posts where community_id=?", "delete from cmembers where community_id=?", "delete from communities where id=?"):
            con.execute(sql, (cid,) if "id=?" not in sql or "community" in sql else (cid,))
    con.execute("with recursive d(id) as (select id from comments where user_id=? union all select c.id from comments c join d on c.parent_id=d.id) delete from comments where id in (select id from d)", (uid,))
    for sql in ("delete from posts where user_id=?1", "delete from lamps where user_id=?1", "delete from lamp_views where user_id=?1", "delete from lamp_amens where user_id=?1",
                "delete from likes where user_id=?1", "delete from praying where user_id=?1", "delete from messages where sender=?1 or recipient=?1",
                "delete from friends where requester=?1 or addressee=?1", "delete from follows where follower=?1 or followee=?1",
                "delete from blocks where blocker=?1 or blocked=?1", "delete from mutes where muter=?1 or muted=?1", "delete from cmembers where user_id=?1",
                "delete from members where user_id=?1", "delete from war_watch where user_id=?1", "delete from war_pray where user_id=?1",
                "delete from war_reqs where user_id=?1", "delete from room_msgs where user_id=?1", "delete from presence where user_id=?1",
                "delete from notifs where user_id=?1", "update rooms set status='ended' where host_id=?1 and status!='ended'", "delete from users where id=?1"):
        con.execute(sql, (uid,))
    for f in files:
        try: os.remove(os.path.join(uploads, os.path.basename(f)))
        except OSError: pass

def register(app, db, me, err, now):
    UPLOADS = os.path.join(app.static_folder, "uploads")
    q1 = lambda sql, *a: db().execute(sql, a).fetchone()
    def role():
        r = q1("select role from users where id=?", me() or 0); return (r["role"] or "user") if r else "user"
    is_mod = lambda: role() in ("mod", "admin")
    def notify(uid, text, link="#/feed"):
        if uid: db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (uid, text, link, now()))

    @app.before_request
    def gate():
        if request.path.startswith("/api/") and me():
            u = q1("select status,until,last_seen from users where id=?", me())
            m = blocked_msg(u) if u else "This account no longer exists."
            if m:
                session.clear()
                if request.endpoint != "whoami": return jsonify(error=m), 403
            elif not u["last_seen"] or u["last_seen"] < (datetime.utcnow() - timedelta(seconds=30)).strftime("%Y-%m-%d %H:%M:%S"):
                db().execute("update users set last_seen=? where id=?", (datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S"), me())); db().commit()

    @app.get("/legal/<page>")
    def s_legal(page):
        if page not in LEGAL: return "Not found", 404
        t, b = LEGAL[page]; return render_template("legal.html", title=t, body=b)

    # ---------- block / mute
    def valid_target(uid): return uid != me() and q1("select 1 from users where id=?", uid)

    @app.post("/api/block/<int:uid>")
    def s_block(uid):
        if not me(): return err("Please log in first", 401)
        if not valid_target(uid): return err("You can’t block that person")
        db().execute("insert or ignore into blocks values(?,?)", (me(), uid))
        db().execute("delete from friends where (requester=?1 and addressee=?2) or (requester=?2 and addressee=?1)", (me(), uid))
        db().execute("delete from follows where (follower=?1 and followee=?2) or (follower=?2 and followee=?1)", (me(), uid))
        db().commit(); return jsonify(ok=True)

    @app.delete("/api/block/<int:uid>")
    def s_unblock(uid):
        db().execute("delete from blocks where blocker=? and blocked=?", (me() or 0, uid)); db().commit(); return jsonify(ok=True)

    @app.post("/api/mute/<int:uid>")
    def s_mute(uid):
        if not me(): return err("Please log in first", 401)
        if not valid_target(uid): return err("You can’t mute that person")
        db().execute("insert or ignore into mutes values(?,?)", (me(), uid)); db().commit(); return jsonify(ok=True)

    @app.delete("/api/mute/<int:uid>")
    def s_unmute(uid):
        db().execute("delete from mutes where muter=? and muted=?", (me() or 0, uid)); db().commit(); return jsonify(ok=True)

    @app.get("/api/blocks")
    def s_blocks():
        if not me(): return jsonify(blocked=[], muted=[])
        pick = lambda sql: [dict(r) for r in db().execute(sql, (me(),)).fetchall()]
        return jsonify(blocked=pick("select u.id,u.name,u.handle,u.photo from blocks b join users u on u.id=b.blocked where b.blocker=?"),
                       muted=pick("select u.id,u.name,u.handle,u.photo from mutes m join users u on u.id=m.muted where m.muter=?"))

    # ---------- reports
    @app.post("/api/report")
    def s_report():
        if not me(): return err("Please log in first", 401)
        d = request.get_json(force=True); kind, reason = d.get("kind"), d.get("reason")
        try: ref = int(d.get("id") or 0)
        except (TypeError, ValueError): ref = 0
        if kind not in KINDS or reason not in REASONS: return err("Choose a reason")
        if too_fast(db(), "reports", "reporter", me(), 10, 60): return err("You’ve sent a lot of reports. Please try again later.", 429)
        s = snapshot(db(), kind, ref)
        if not s: return err("That is no longer available", 404)
        author, text, media = s
        if author == me(): return err("You can’t report your own content")
        if not q1("select 1 from reports where reporter=? and kind=? and ref_id=?", me(), kind, ref):
            db().execute("insert into reports(reporter,kind,ref_id,author,reason,note,snap,media,created) values(?,?,?,?,?,?,?,?,?)",
                         (me(), kind, ref, author, reason, str(d.get("note", ""))[:300], text, media, now()))
            if kind == "post" and q1("select count(distinct reporter) from reports where kind='post' and ref_id=? and status='open'", ref)[0] >= 3:
                db().execute("update posts set hidden=1 where id=?", (ref,))   # hidden until a moderator decides
            db().commit()
        return jsonify(ok=True)

    # ---------- moderation
    def author_info(uid):
        u = q1("select id,name,handle,role,status from users where id=?", uid); return dict(u) if u else None

    @app.get("/api/mod/reports")
    def s_reports():
        if not is_mod(): return err("Moderators only", 403)
        rows = db().execute("""select kind, ref_id, author, count(*) n, group_concat(distinct reason) reasons, max(created) last, max(snap) snap, max(media) media
            from reports where status='open' group by kind, ref_id order by n desc, last desc limit 60""").fetchall()
        return jsonify([{**dict(r), "author": author_info(r["author"])} for r in rows])

    def log(action, kind, ref, target, note):
        db().execute("insert into mod_log(mod_id,action,kind,ref_id,target,note,created) values(?,?,?,?,?,?,?)", (me(), action, kind, ref, target, note, now()))

    def can_act_on(target_id):
        t = q1("select role from users where id=?", target_id)
        if not t or t["role"] not in ("mod", "admin"): return True
        return t["role"] == "mod" and role() == "admin"

    def set_status(uid, status, days):
        until = (datetime.utcnow() + timedelta(days=days)).strftime("%Y-%m-%d %H:%M") if status == "suspended" else None
        db().execute("update users set status=?, until=? where id=?", (status, until, uid))

    @app.post("/api/mod/act")
    def s_act():
        if not is_mod(): return err("Moderators only", 403)
        d = request.get_json(force=True); kind, action, note = d.get("kind"), d.get("action"), str(d.get("note", ""))[:300]
        try: ref = int(d.get("ref_id")); days = max(1, min(90, int(d.get("days") or 7)))
        except (TypeError, ValueError): return err("Missing details")
        if kind not in KINDS or action not in ("dismiss", "remove", "warn", "suspend", "ban"): return err("Unknown action")
        if kind == "user" and action in ("remove", "warn") and False: pass
        rep = q1("select author from reports where kind=? and ref_id=? limit 1", kind, ref)
        s = snapshot(db(), kind, ref); author = s[0] if s else (rep["author"] if rep else None)
        if action != "dismiss" and author and not can_act_on(author): return err("You can’t take action against another moderator or admin", 403)
        if action == "remove" and kind == "user": return err("Choose suspend or ban for a person")
        if action == "dismiss":
            if kind == "post": db().execute("update posts set hidden=0 where id=?", (ref,))
        else:
            if action in ("remove", "suspend", "ban") and kind != "user": delete_content(db(), kind, ref, UPLOADS)
            if action == "remove": notify(author, "A moderator removed your " + kind + " because it broke the community guidelines." + (f" Note: {note}" if note else ""))
            if action == "warn":
                notify(author, "A moderator sent you a warning about the community guidelines." + (f" Note: {note}" if note else ""))
                if kind == "post": db().execute("update posts set hidden=0 where id=?", (ref,))
            if action == "suspend": set_status(author, "suspended", days)
            if action == "ban": set_status(author, "banned", 0)
        db().execute("update reports set status=? where kind=? and ref_id=? and status='open'", ("dismissed" if action == "dismiss" else "actioned", kind, ref))
        log(action, kind, ref, author, note); db().commit(); return jsonify(ok=True)

    @app.get("/api/mod/users")
    def s_users():
        if not is_mod(): return err("Moderators only", 403)
        q = "%" + request.args.get("q", "").strip().lstrip("@") + "%"
        rows = db().execute("select id,name,handle,photo,role,status,until from users where name like ? or handle like ? order by (role!='user') desc, id desc limit 30", (q, q)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.post("/api/mod/users/<int:uid>/status")
    def s_status(uid):
        if not is_mod(): return err("Moderators only", 403)
        d = request.get_json(force=True); st = d.get("status")
        if st not in ("active", "suspended", "banned"): return err("Unknown status")
        if uid == me() or not can_act_on(uid): return err("You can’t do that to this account", 403)
        set_status(uid, st, max(1, min(90, int(d.get("days") or 7)))); log(st, "user", uid, uid, ""); db().commit(); return jsonify(ok=True)

    @app.post("/api/mod/users/<int:uid>/role")
    def s_role(uid):
        if role() != "admin": return err("Only the admin can do that", 403)
        r = request.get_json(force=True).get("role")
        t = q1("select role from users where id=?", uid)
        if r not in ("user", "mod") or not t or t["role"] == "admin": return err("You can’t change that account")
        db().execute("update users set role=? where id=?", (r, uid)); log("role:" + r, "user", uid, uid, ""); db().commit(); return jsonify(ok=True)

    @app.get("/api/mod/log")
    def s_log():
        if not is_mod(): return err("Moderators only", 403)
        rows = db().execute("select l.id,l.action,l.kind,l.ref_id,l.note,l.created,m.name mod,t.name target from mod_log l join users m on m.id=l.mod_id left join users t on t.id=l.target order by l.id desc limit 60").fetchall()
        return jsonify([dict(r) for r in rows])

    # ---------- your data
    @app.get("/api/me/export")
    def s_export():
        if not me(): return err("Please log in first", 401)
        u = me(); rows = lambda sql: [dict(r) for r in db().execute(sql, (u,)).fetchall()]
        data = {"profile": rows("select name,email,handle,city,bio,photo from users where id=?1")[0],
            "posts": rows("select id,kind,body,image,video,audio,created from posts where user_id=?1"),
            "comments": rows("select id,prayer_id post_id,body,created from comments where user_id=?1"),
            "lamps": rows("select kind,body,media,created from lamps where user_id=?1"),
            "messages": rows("select s.name sender, r.name recipient, m.body, m.created from messages m join users s on s.id=m.sender join users r on r.id=m.recipient where m.sender=?1 or m.recipient=?1"),
            "friends": rows("select x.name,x.handle from users x join friends f on ((f.requester=?1 and f.addressee=x.id) or (f.addressee=?1 and f.requester=x.id)) where f.status='accepted'"),
            "following": rows("select x.name,x.handle from users x join follows f on f.followee=x.id where f.follower=?1"),
            "groups": rows("select c.name from communities c join cmembers m on m.community_id=c.id where m.user_id=?1")}
        resp = jsonify(data); resp.headers["Content-Disposition"] = "attachment; filename=koin-my-data.json"; return resp

    @app.delete("/api/me")
    def s_delete_me():
        if not me(): return err("Please log in first", 401)
        u = q1("select pw,role from users where id=?", me())
        if not check_password_hash(u["pw"], str(request.get_json(force=True).get("password", ""))): return err("That password isn’t right", 403)
        if u["role"] == "admin" and not q1("select 1 from users where role='admin' and id!=?", me()): return err("You are the only admin. Make someone else an admin before deleting your account.")
        purge_user(db(), me(), UPLOADS); db().commit(); session.clear(); return jsonify(ok=True)
