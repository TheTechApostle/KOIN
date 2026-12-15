"""Online status: who is active now, when someone was last seen, and the privacy switch."""
from datetime import datetime, timedelta
from flask import jsonify, request
import safety

FMT = "%Y-%m-%d %H:%M:%S"
ONLINE_SECS = 120          # seen within the last 2 minutes = online
BASE = ("u.id in (select followee from follows where follower=?1) or u.id in (select follower from follows where followee=?1) "
        "or u.id in (select addressee from friends where requester=?1 and status='accepted') or u.id in (select requester from friends where addressee=?1 and status='accepted')")
MSG = " or u.id in (select recipient from messages where sender=?1) or u.id in (select sender from messages where recipient=?1)"
ago = lambda secs: (datetime.utcnow() - timedelta(seconds=secs)).strftime(FMT)

def statuses(con, me_id, ids):
    """{id: {online, last}} for people this person may see: friends, follows, and people they have messaged.
    Nothing is shown if either person turned the setting off, or if they blocked each other."""
    ids = [int(i) for i in ids if i and int(i) != me_id]
    if not me_id or not ids: return {}
    mine = con.execute("select coalesce(show_online,1) from users where id=?", (me_id,)).fetchone()
    if not mine or not mine[0]: return {}
    idl = ",".join(map(str, ids)); hs = ",".join(map(str, safety.hidden(con, me_id, mutes=False))) or "0"
    cut, day = ago(ONLINE_SECS), ago(86400); out = {}
    for r in con.execute(f"select u.id,u.last_seen from users u where u.id in ({idl}) and coalesce(u.show_online,1)=1 and u.id not in ({hs}) and ({BASE}{MSG})", (me_id,)):
        seen = r[1]; on = bool(seen and seen >= cut)
        out[r[0]] = {"online": on, "last": seen if (not on and seen and seen >= day) else None}
    return out

def register(app, db, me, err, now):
    @app.post("/api/ping")
    def p_ping():
        if not me(): return jsonify(online=[], show=False)
        mine = db().execute("select coalesce(show_online,1) from users where id=?", (me(),)).fetchone()
        if not mine or not mine[0]: return jsonify(online=[], show=False)
        hs = ",".join(map(str, safety.hidden(db(), me(), mutes=False))) or "0"
        rows = db().execute(f"select u.id,u.name,u.handle,u.photo from users u where u.id!=?1 and coalesce(u.show_online,1)=1 and u.last_seen >= ?2 and u.id not in ({hs}) and ({BASE}) order by u.last_seen desc limit 12", (me(), ago(ONLINE_SECS))).fetchall()
        return jsonify(online=[dict(r) for r in rows], show=True)

    @app.get("/api/presence")
    def p_presence():
        ids = [int(x) for x in request.args.get("ids", "").split(",") if x.strip().isdigit()][:60]
        return jsonify({str(k): v for k, v in statuses(db(), me() or 0, ids).items()})

    @app.put("/api/me/presence")
    def p_set():
        if not me(): return err("Please log in first", 401)
        db().execute("update users set show_online=? where id=?", (1 if request.get_json(force=True).get("show") else 0, me())); db().commit(); return jsonify(ok=True)
