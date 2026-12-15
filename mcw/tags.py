"""@mentions (tagging friends) and #hashtags: parsing, notifications, suggestions, trending topics."""
import re
from datetime import datetime, timedelta
from flask import jsonify, request
import safety

SCHEMA = """
create table if not exists post_tags(post_id int, tag text, primary key(post_id, tag));
create index if not exists post_tags_tag on post_tags(tag);
"""
MENTION = re.compile(r"(?:^|(?<=[\s(]))@([A-Za-z0-9_]{3,20})\b")
TAG = re.compile(r"(?:^|(?<=[\s(]))#(\w{2,30})")
# people you can tag: friends, people you follow, and people who follow you
TAGGABLE = """(u.id in (select followee from follows where follower=?1) or u.id in (select follower from follows where followee=?1)
  or u.id in (select addressee from friends where requester=?1 and status='accepted') or u.id in (select requester from friends where addressee=?1 and status='accepted'))"""

def extract(body):
    ms = list(dict.fromkeys(m.lower() for m in MENTION.findall(body)))[:10]
    ts = list(dict.fromkeys(t.lower() for t in TAG.findall(body) if not t.isdigit()))[:10]
    return ms, ts

def apply(con, author, author_name, post_id, body, link, when, what, tags=True):
    """Save hashtags and notify tagged people. `con` is the sqlite connection."""
    ms, ts = extract(body)
    if tags and ts: con.executemany("insert or ignore into post_tags values(?,?)", [(post_id, t) for t in ts])
    for h in ms:
        u = con.execute("select id from users where handle=?", (h,)).fetchone()
        if not u or u["id"] == author: continue
        if con.execute(f"select 1 from users u where u.id=?2 and {TAGGABLE}", (author, u["id"])).fetchone():
            con.execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (u["id"], f"{author_name} mentioned you in {what}", link, when))

def register(app, db, me, err, now):
    @app.get("/api/mention")
    def t_mention():
        q = "%" + request.args.get("q", "").strip().lstrip("@") + "%"
        hs = ",".join(map(str, safety.hidden(db(), me() or 0, mutes=False))) or "0"
        rows = db().execute(f"""select u.id,u.name,u.handle,u.photo,
            (u.id in (select addressee from friends where requester=?1 and status='accepted') or u.id in (select requester from friends where addressee=?1 and status='accepted')) isfriend
            from users u where u.id!=?1 and u.id not in ({hs}) and u.handle is not null and (u.name like ?2 or u.handle like ?2) and {TAGGABLE}
            order by isfriend desc, u.name limit 8""", (me() or 0, q)).fetchall()
        return jsonify([dict(r) for r in rows])

    @app.get("/api/tags")
    def t_list():
        q = request.args.get("q", "").strip().lstrip("#").lower()[:30]
        if q:
            rows = db().execute("select t.tag, count(*) n from post_tags t join posts p on p.id=t.post_id where p.community_id is null and t.tag like ? group by t.tag order by n desc limit 8", (q + "%",))
        else:
            since = (datetime.utcnow() - timedelta(days=7)).strftime("%Y-%m-%d %H:%M")
            rows = db().execute("select t.tag, count(*) n from post_tags t join posts p on p.id=t.post_id where p.community_id is null and p.created >= ? group by t.tag order by n desc, max(p.id) desc limit 8", (since,))
        return jsonify([dict(r) for r in rows])

    @app.get("/api/u/<handle>")
    def t_user(handle):
        u = db().execute("select id,name,handle from users where handle=?", (handle.lower(),)).fetchone()
        return jsonify(dict(u)) if u else err("We couldn’t find that person", 404)
