"""KOIN lifecycle emails, friend-request actions, meeting invitations and Sunday church nudges."""
import os, uuid, datetime
from zoneinfo import ZoneInfo
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from flask import jsonify, request, redirect
import mailer

SCHEMA = """
create table if not exists meet_invites(
 id integer primary key, room_id int not null, host_id int not null, invitee_id int not null,
 token text unique not null, status text not null default 'pending', created text not null, updated text
);
create index if not exists meet_invites_user_status on meet_invites(invitee_id,status);
create table if not exists sunday_nudges(user_id int not null, sunday_date text not null, sent_at text not null, primary key(user_id,sunday_date));
"""

def serializer(app):
    return URLSafeTimedSerializer(app.secret_key, salt="koin-email-actions-v1")

def app_url():
    return os.environ.get("KOIN_APP_URL", "http://localhost:5000").rstrip("/")

def friend_request_email(app, db, requester_id, recipient_id):
    sender = db().execute("select name from users where id=?", (requester_id,)).fetchone()
    recipient = db().execute("select email,name from users where id=?", (recipient_id,)).fetchone()
    if not sender or not recipient or not recipient["email"]: return
    token = serializer(app).dumps({"kind":"friend","from":requester_id,"to":recipient_id})
    accept = f"{app_url()}/email-action/{token}/accept"
    decline = f"{app_url()}/email-action/{token}/decline"
    buttons = f"""<p style="margin:26px 0"><a href="{accept}" style="background:#5b35b5;color:#fff;padding:13px 22px;border-radius:9px;text-decoration:none;font-weight:bold">Accept friend request</a>
    &nbsp; <a href="{decline}" style="background:#eee;color:#443d59;padding:13px 22px;border-radius:9px;text-decoration:none">Not now</a></p>"""
    mailer.send_koin_email(recipient["email"], f"{sender['name']} wants to connect with you on KOIN",
        f"You have a new friend request, {recipient['name']}",
        f"<b>{_esc(sender['name'])}</b> would like to connect with you on KOIN and share fellowship, prayer and encouragement.",
        "<p>Accept the request to become friends and receive fellowship and meeting invitations from one another.</p>"+buttons,
        "Open KOIN", app_url())

def room_invites(app, db, room_id, host_id, title, description, starts=None):
    host = db().execute("select name from users where id=?", (host_id,)).fetchone()
    if not host: return
    friends = db().execute("""select u.id,u.name,u.email from users u join (
        select addressee id from friends where requester=? and status='accepted'
        union select requester id from friends where addressee=? and status='accepted'
    ) f on f.id=u.id""", (host_id,host_id)).fetchall()
    for friend in friends:
        token = serializer(app).dumps({"kind":"meeting","room":room_id,"host":host_id,"to":friend["id"],"nonce":uuid.uuid4().hex})
        db().execute("insert or ignore into meet_invites(room_id,host_id,invitee_id,token,status,created) values(?,?,?,?, 'pending',?)",
                     (room_id,host_id,friend["id"],token,datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M")))
        db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)",
                     (friend["id"], f"{host['name']} created a KOIN meeting: {title}. Would you like to join?", "#/alerts", datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M")))
        if friend["email"]:
            yes = f"{app_url()}/email-action/{token}/yes"
            no = f"{app_url()}/email-action/{token}/no"
            timing = f"<p><b>When:</b> {starts}</p>" if starts else "<p><b>When:</b> The meeting is live now.</p>"
            details = f"""<div style="background:#f8f6fc;padding:18px;border-radius:12px;margin:18px 0">
            <h3 style="margin:0 0 8px">{_esc(title)}</h3><p>{_esc(description or 'A KOIN fellowship gathering.')}</p>{timing}
            <p style="font-size:13px;color:#777">This invitation does not include a meeting link. If you say yes, the host will receive a request and can admit you.</p></div>
            <p><a href="{yes}" style="background:#5b35b5;color:#fff;padding:13px 22px;border-radius:9px;text-decoration:none;font-weight:bold">YES, I'd like to join</a>
            &nbsp; <a href="{no}" style="background:#eee;color:#443d59;padding:13px 22px;border-radius:9px;text-decoration:none">NO, thank you</a></p>"""
            mailer.send_koin_email(friend["email"], f"{host['name']} invited you to a KOIN meeting",
                "Would you like to join your friend?", f"<b>{host['name']}</b> has just created a meeting on KOIN.",
                details, "Open KOIN", app_url())

def _esc(value):
    from html import escape
    return escape(str(value or ""))

def sunday_nudge(app, db, user_id, now):
    try: tz = ZoneInfo(os.environ.get("KOIN_TIMEZONE", "Africa/Lagos"))
    except Exception: tz = datetime.timezone.utc
    local = datetime.datetime.now(tz)
    if local.weekday() != 6: return
    user = db().execute("select name,email from users where id=?", (user_id,)).fetchone()
    if not user or not user["email"]: return
    day = local.date().isoformat()
    if db().execute("select 1 from sunday_nudges where user_id=? and sunday_date=?", (user_id,day)).fetchone(): return
    sent = mailer.send_koin_email(user["email"], "Your Sunday fellowship reminder from KOIN",
        f"Happy Sunday, {user['name']}!",
        "Today is a wonderful opportunity to gather with other believers, worship, hear the Word and encourage one another.",
        """<div style="background:#f8f6fc;padding:18px;border-radius:12px">
        <h3 style="margin-top:0">Connect with a church today</h3>
        <p>Open KOIN, visit <b>Churches</b>, and discover a church community. Check its service details and connect with a congregation near you.</p>
        <p>You can also use KOIN to share encouragement and stay connected with friends in faith.</p></div>""",
        "Find a church on KOIN", app_url()+"/#/churches",
        "A gentle Sunday reminder from KOIN.")
    if sent:
        db().execute("insert or ignore into sunday_nudges(user_id,sunday_date,sent_at) values(?,?,?)",
                     (user_id,day,now()))
        db().commit()

def register(app, db, me, err, now):
    @app.route("/email-action/<token>/<action>", methods=["GET","POST"])
    def email_action(token, action):
        if action not in ("accept","decline","yes","no"): return "Invalid action.",400
        try: data=serializer(app).loads(token, max_age=60*60*24*14)
        except (BadSignature,SignatureExpired): return "This KOIN action link has expired. Please sign in to KOIN and check your notifications.",410
        if request.method == "GET":
            title = "Accept this friend request?" if action=="accept" else "Decline this friend request?" if action=="decline" else "Send a request to join?" if action=="yes" else "Decline this meeting invitation?"
            label = {"accept":"Confirm acceptance","decline":"Confirm decline","yes":"Yes, send my request","no":"No, thank you"}[action]
            return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>KOIN</title>
            <body style="font-family:Arial;background:#f4f1fb;padding:30px"><main style="max-width:520px;margin:8vh auto;background:white;padding:30px;border-radius:18px">
            <h2 style="color:#43238e">✚ KOIN</h2><h2>{title}</h2><p>For your security, confirm this action below.</p>
            <form method=post><button style="background:#5b35b5;color:white;border:0;border-radius:9px;padding:14px 22px;font-weight:bold">{label}</button></form>
            <p style="color:#777;font-size:13px">If you did not expect this message, you can close this page.</p></main></body>"""
        kind=data.get("kind")
        if kind=="friend":
            sender, recipient=int(data["from"]),int(data["to"])
            if action not in ("accept","decline"): return "Invalid friend action.",400
            if action=="accept":
                db().execute("update friends set status='accepted' where requester=? and addressee=? and status='pending'",(sender,recipient))
                db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)",(sender,"Your KOIN friend request was accepted.","#/friends",now()))
            else:
                db().execute("delete from friends where requester=? and addressee=? and status='pending'",(sender,recipient))
            db().commit()
            message="You are now connected on KOIN." if action=="accept" else "The friend request was declined."
        elif kind=="meeting":
            invite=db().execute("select * from meet_invites where token=?",(token,)).fetchone()
            if not invite: return "This meeting invitation is no longer available.",404
            if action=="yes":
                db().execute("update meet_invites set status='requested',updated=? where id=? and status='pending'",(now(),invite["id"]))
                person=db().execute("select name from users where id=?",(invite["invitee_id"],)).fetchone()
                room=db().execute("select title from rooms where id=?",(invite["room_id"],)).fetchone()
                db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)",
                    (invite["host_id"],f"{person['name']} would like to join your meeting: {room['title']}. Please review their request.","#/alerts",now()))
                message="Your request has been sent to the meeting host. They can approve your request in KOIN."
            else:
                db().execute("update meet_invites set status='declined',updated=? where id=? and status='pending'",(now(),invite["id"]))
                message="You declined the meeting invitation."
            db().commit()
        else: return "Invalid action.",400
        return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:Arial;background:#f4f1fb;padding:30px"><main style="max-width:520px;margin:8vh auto;background:white;padding:30px;border-radius:18px"><h2 style="color:#43238e">✚ KOIN</h2><h2>Thank you</h2><p>{_esc(message)}</p><a href="{_esc(app_url())}/#/alerts" style="display:inline-block;background:#5b35b5;color:white;padding:13px 22px;border-radius:9px;text-decoration:none">Open KOIN</a></main></body>"""

    @app.get("/api/meet-invites")
    def my_meet_invites():
        if not me(): return jsonify(invitations=[],requests=[])
        invitations=[dict(r) for r in db().execute("""select i.id,i.room_id,i.status,i.created,r.title,r.about,u.name host
            from meet_invites i join rooms r on r.id=i.room_id join users u on u.id=i.host_id
            where i.invitee_id=? and i.status='pending' order by i.id desc""",(me(),))]
        requests=[dict(r) for r in db().execute("""select i.id,i.room_id,i.status,i.created,r.title,r.about,u.name person
            from meet_invites i join rooms r on r.id=i.room_id join users u on u.id=i.invitee_id
            where i.host_id=? and i.status='requested' order by i.id desc""",(me(),))]
        return jsonify(invitations=invitations,requests=requests)

    @app.post("/api/meet-invites/<int:iid>/respond")
    def respond_meet_invite(iid):
        if not me(): return err("Please log in first",401)
        d=request.get_json(silent=True) or {}; action=d.get("action")
        row=db().execute("select * from meet_invites where id=? and invitee_id=? and status='pending'",(iid,me())).fetchone()
        if not row: return err("Invitation is no longer available",404)
        status="requested" if action=="yes" else "declined" if action=="no" else None
        if not status: return err("Choose yes or no")
        db().execute("update meet_invites set status=?,updated=? where id=?",(status,now(),iid))
        if status=="requested":
            person=db().execute("select name from users where id=?",(me(),)).fetchone()
            room=db().execute("select title from rooms where id=?",(row["room_id"],)).fetchone()
            db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)",(row["host_id"],f"{person['name']} would like to join your meeting: {room['title']}. Please review their request.","#/alerts",now()))
        db().commit(); return jsonify(ok=True,status=status)

    @app.post("/api/meet-invites/<int:iid>/approve")
    def approve_meet_request(iid):
        if not me(): return err("Please log in first",401)
        row=db().execute("select * from meet_invites where id=? and host_id=? and status='requested'",(iid,me())).fetchone()
        if not row: return err("Request not found",404)
        db().execute("update meet_invites set status='approved',updated=? where id=?",(now(),iid))
        db().execute("insert into notifs(user_id,text,link,created) values(?,?,?,?)",(row["invitee_id"],"Your request to join the KOIN meeting was approved. Open the Live section to join.","#/live/"+str(row["room_id"]),now()))
        db().commit(); return jsonify(ok=True)
