"""1-to-1 voice calls from chat.

Signalling (ring / answer / decline / hang up) lives here; the audio itself flows through LiveKit
using the same LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET settings as KOIN Meet.
Every call leaves a one-line record in the chat ("Voice call · 3:12", "Missed voice call").
"""
import os, time, uuid, datetime
from flask import jsonify, request
import safety
from livekit import api

SCHEMA = """
create table if not exists calls(id integer primary key, caller int, callee int, room text, status text, created text, answered text, ts real, beat real);
"""
RING_SECONDS = 40      # unanswered calls become "missed"
STALE_SECONDS = 45     # an active call with no heartbeat this long is ended

def register(app, db, me, err, now):
    def cfg(): return (os.environ.get("LIVEKIT_URL", "").rstrip("/"), os.environ.get("LIVEKIT_API_KEY", ""), os.environ.get("LIVEKIT_API_SECRET", ""))
    def configured(): return all(cfg())
    def token(uid, name, room):
        _, key, secret = cfg()
        grants = api.VideoGrants(room_join=True, room=room, can_publish=True, can_subscribe=True, can_publish_data=False)
        return api.AccessToken(key, secret).with_identity(f"user-{uid}").with_name(name).with_ttl(datetime.timedelta(hours=2)).with_grants(grants).to_jwt()
    def get(cid): return db().execute("select * from calls where id=?", (cid,)).fetchone()
    def log(c, body):
        db().execute("insert into messages(sender,recipient,body,created,kind) values(?,?,?,?,'call')", (c["caller"], c["callee"], body, now()))
    def fmt(sec): sec = max(0, int(sec)); return f"{sec // 60}:{sec % 60:02d}"
    def finish(c, status, note=None):
        db().execute("update calls set status=? where id=?", (status, c["id"]))
        if note: log(c, note)
    def sweep():
        t = time.time()
        for c in db().execute("select * from calls where status='ringing' and ts<?", (t - RING_SECONDS,)).fetchall():
            finish(c, "missed", "📞 Missed voice call")
        for c in db().execute("select * from calls where status='active' and beat<?", (t - STALE_SECONDS,)).fetchall():
            finish(c, "ended", "📞 Voice call · " + fmt((c["beat"] or t) - (c["ts"] or t)))
        db().commit()
    def live_call(uid):
        t = time.time()
        return db().execute("select * from calls where (caller=?1 or callee=?1) and ((status='ringing' and ts>=?2) or (status='active' and beat>=?3))", (uid, t - RING_SECONDS, t - STALE_SECONDS)).fetchone()
    def allowed(a, b):
        """Calls are for people who already know each other: friends, or someone who has messaged you."""
        if db().execute("select 1 from friends where status='accepted' and ((requester=?1 and addressee=?2) or (requester=?2 and addressee=?1))", (a, b)).fetchone(): return True
        return bool(db().execute("select 1 from messages where sender=? and recipient=? and kind='text'", (b, a)).fetchone())
    def mine(c): return c and me() in (c["caller"], c["callee"])

    @app.post("/api/calls")
    def call_start():
        if not me(): return err("Please log in first", 401)
        to = int((request.get_json(silent=True) or {}).get("to") or 0)
        u = db().execute("select id,name from users where id=?", (to,)).fetchone()
        if not u or to == me(): return err("Person not found", 404)
        if to in safety.hidden(db(), me(), mutes=False): return err("You can’t call this person")
        if not configured(): return err("Voice calls aren’t set up yet. The admin needs to add the LiveKit settings.", 503)
        if not allowed(me(), to): return err("You can call someone once you are friends or they have replied to you in chat.")
        sweep()
        if safety.too_fast(db(), "calls", "caller", me(), 8, 10): return err("You’re calling very often. Please wait a few minutes.", 429)
        if live_call(to): return err(f"{u['name']} is on another call. Try again soon.")
        for old in db().execute("select * from calls where caller=? and status in ('ringing','active')", (me(),)).fetchall(): finish(old, "ended")
        room = "call-" + uuid.uuid4().hex[:16]
        cur = db().execute("insert into calls(caller,callee,room,status,created,ts,beat) values(?,?,?,'ringing',?,?,?)", (me(), to, room, now(), time.time(), time.time()))
        me_name = db().execute("select name from users where id=?", (me(),)).fetchone()["name"]
        db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)", (to, f"{me_name} is calling you", f"#/messages/{me()}", now()))
        db().commit()
        return jsonify(id=cur.lastrowid, url=cfg()[0], token=token(me(), me_name, room), room=room)

    @app.get("/api/calls/incoming")
    def call_incoming():
        if not me(): return jsonify({})
        sweep()
        c = db().execute("select c.id, u.id uid, u.name, u.photo from calls c join users u on u.id=c.caller where c.callee=? and c.status='ringing' order by c.id desc limit 1", (me(),)).fetchone()
        return jsonify(dict(c) if c else {})

    @app.get("/api/calls/<int:cid>")
    def call_state(cid):
        c = get(cid)
        if not mine(c): return err("Call not found", 404)
        sweep(); c = get(cid)
        if c["status"] == "active": db().execute("update calls set beat=? where id=?", (time.time(), cid)); db().commit()
        return jsonify(status=c["status"])

    @app.post("/api/calls/<int:cid>/answer")
    def call_answer(cid):
        c = get(cid)
        if not mine(c) or c["callee"] != me(): return err("Call not found", 404)
        sweep(); c = get(cid)
        if c["status"] != "ringing": return err("This call has ended")
        db().execute("update calls set status='active', answered=?, ts=?, beat=? where id=?", (now(), time.time(), time.time(), cid)); db().commit()
        name = db().execute("select name from users where id=?", (me(),)).fetchone()["name"]
        return jsonify(url=cfg()[0], token=token(me(), name, c["room"]), room=c["room"])

    @app.post("/api/calls/<int:cid>/decline")
    def call_decline(cid):
        c = get(cid)
        if not mine(c) or c["callee"] != me(): return err("Call not found", 404)
        if c["status"] == "ringing": finish(c, "declined", "📞 Voice call declined"); db().commit()
        return jsonify(ok=True)

    @app.post("/api/calls/<int:cid>/end")
    def call_end(cid):
        c = get(cid)
        if not mine(c): return err("Call not found", 404)
        if c["status"] == "ringing": finish(c, "missed" if c["caller"] == me() else "declined", "📞 Missed voice call" if c["caller"] == me() else "📞 Voice call declined")
        elif c["status"] == "active": finish(c, "ended", "📞 Voice call · " + fmt(time.time() - (c["ts"] or time.time())))
        db().commit(); return jsonify(ok=True)
