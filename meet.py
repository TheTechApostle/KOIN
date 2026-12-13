"""KOIN Meet: LiveKit token, room-management and recording endpoints."""
import os, re, time, uuid, datetime, hashlib
import requests
from flask import jsonify, request, session, render_template
from livekit import api

SCHEMA = """
create table if not exists meet_recordings(
 id integer primary key, room_id integer not null, egress_id text unique,
 status text not null default 'starting', file_path text, created text, updated text
);
"""

MAX_PARTICIPANTS = max(2, min(100, int(os.environ.get('KOIN_MEET_MAX_PARTICIPANTS', '100'))))

def register(app, db, me, err, now):
    def cfg():
        return (os.environ.get('LIVEKIT_URL','').rstrip('/'), os.environ.get('LIVEKIT_API_KEY',''), os.environ.get('LIVEKIT_API_SECRET',''))
    def configured():
        u,k,s = cfg(); return bool(u and k and s)
    def room_row(rid):
        return db().execute('select r.*,u.name host from rooms r join users u on u.id=r.host_id where r.id=?', (rid,)).fetchone()
    def is_host(r): return bool(r and me() and int(r['host_id']) == int(me()))
    def invite_valid(rid, token):
        row = db().execute('select invite_token from rooms where id=?', (rid,)).fetchone()
        return bool(row and token and row['invite_token'] and token == row['invite_token'])
    def token_for(identity, name, room_name, host=False, guest=False, can_publish=True):
        _, key, secret = cfg()
        grants = api.VideoGrants(room_join=True, room=room_name, can_publish=can_publish,
            can_subscribe=True, can_publish_data=can_publish, room_record=host)
        return (api.AccessToken(key, secret).with_identity(identity).with_name(name)
                .with_ttl(datetime.timedelta(hours=4)).with_grants(grants).to_jwt())
    def livekit_request(path, payload, room_record=False):
        url,key,secret = cfg()
        if not configured(): raise RuntimeError('LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET.')
        grants = api.VideoGrants(room_record=room_record, room_admin=True, room_create=True, room_list=True)
        jwt = api.AccessToken(key,secret).with_identity('koin-server').with_ttl(datetime.timedelta(minutes=5)).with_grants(grants).to_jwt()
        r = requests.post(url.replace('wss://','https://').replace('ws://','http://') + '/twirp/' + path,
            headers={'Authorization':'Bearer '+jwt,'Content-Type':'application/json'}, json=payload, timeout=20)
        if not r.ok: raise RuntimeError('LiveKit request failed: '+r.text[:500])
        return r.json() if r.content else {}
    def guest_identity(): return 'guest-' + uuid.uuid4().hex[:18]


    @app.get('/api/meet/config')
    def meet_config():
        return jsonify(configured=configured(), max_participants=MAX_PARTICIPANTS,
                       recording_configured=bool(os.environ.get('KOIN_RECORDINGS_BUCKET') and os.environ.get('KOIN_RECORDINGS_ACCESS_KEY') and os.environ.get('KOIN_RECORDINGS_SECRET_KEY')))

    @app.post('/api/rooms/<int:rid>/meet-token')
    def meet_token(rid):
        r = room_row(rid)
        if not r: return err('Meeting not found',404)
        if r['status'] != 'live': return err('This meeting is not live')
        d = request.get_json(silent=True) or {}
        guest = not bool(me())
        if guest:
            invite = str(d.get('invite',''))
            if not invite_valid(rid, invite): return err('Sign in or use a valid guest invitation link',403)
            name = re.sub(r'[^\w .\-\']','',str(d.get('name','Guest')).strip())[:50] or 'Guest'
            identity = guest_identity(); host = False
        else:
            user = db().execute('select id,name from users where id=?',(me(),)).fetchone()
            identity = 'user-' + str(user['id']); name = user['name']; host = is_host(r)
        try:
            if not configured(): return err('KOIN Meet is not configured yet. Add the LiveKit environment variables and deploy the video server.',503)
            lk_room = r['slug']
            # Create room idempotently. Existing rooms are returned as an error; joining still works.
            try: livekit_request('livekit.RoomService/CreateRoom', {'name':lk_room,'max_participants':MAX_PARTICIPANTS,'empty_timeout':300,'departure_timeout':20})
            except RuntimeError as ex:
                if 'already exists' not in str(ex).lower() and 'already_exists' not in str(ex).lower(): raise
            can_publish = host or r['mode'] != 'broadcast'
            jwt = token_for(identity,name,lk_room,host,guest,can_publish)
            db().execute('insert or replace into presence values(?,?,?)',(rid,me() or -abs(hash(identity))%2000000000,time.time())); db().commit()
            return jsonify(url=cfg()[0],token=jwt,identity=identity,name=name,host=host,guest=guest,max_participants=MAX_PARTICIPANTS,room=lk_room)
        except Exception as ex: return err(str(ex),503)


    @app.post('/api/rooms/<int:rid>/meet-heartbeat')
    def meet_heartbeat(rid):
        r=room_row(rid)
        if not r or r['status'] != 'live': return err('Meeting is not live',404)
        d=request.get_json(silent=True) or {}
        if me(): uid=me()
        else:
            identity=str(d.get('identity',''))[:100]
            if not invite_valid(rid,str(d.get('invite',''))): return err('Invalid guest invitation',403)
            if not identity.startswith('guest-'): return err('Invalid guest identity',403)
            uid=-int(hashlib.sha256(identity.encode()).hexdigest()[:12],16)
        db().execute('insert or replace into presence values(?,?,?)',(rid,uid,time.time())); db().commit()
        return jsonify(ok=True)

    @app.get('/guest-meet/<int:rid>')
    def guest_meet(rid):
        r = room_row(rid)
        if not r or r['status'] != 'live' or not invite_valid(rid,request.args.get('invite','')):
            return 'This KOIN meeting invitation is invalid or has expired.', 404
        return render_template('guest_meet.html', room_id=rid, invite=request.args.get('invite',''), title=r['title'])

    @app.get('/api/rooms/<int:rid>/invite')
    def meet_invite(rid):
        r = room_row(rid)
        if not r: return err('Meeting not found',404)
        if not me(): return err('Please log in first',401)
        if not is_host(r): return err('Only the host can create guest invitations',403)
        if not r['invite_token']:
            tok = uuid.uuid4().hex + uuid.uuid4().hex
            db().execute('update rooms set invite_token=? where id=?',(tok,rid)); db().commit()
        else: tok = r['invite_token']
        return jsonify(url=request.host_url.rstrip('/')+f'/guest-meet/{rid}?invite={tok}')

    @app.post('/api/rooms/<int:rid>/recording/start')
    def recording_start(rid):
        r=room_row(rid)
        if not r: return err('Meeting not found',404)
        if not is_host(r): return err('Only the host can start recording',403)
        bucket=os.environ.get('KOIN_RECORDINGS_BUCKET'); ak=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'); sk=os.environ.get('KOIN_RECORDINGS_SECRET_KEY')
        if not all((bucket,ak,sk)): return err('Recording storage is not configured. Set KOIN_RECORDINGS_BUCKET, KOIN_RECORDINGS_ACCESS_KEY and KOIN_RECORDINGS_SECRET_KEY.',503)
        if not configured(): return err('LiveKit is not configured',503)
        existing=db().execute("select egress_id from meet_recordings where room_id=? and status in ('starting','active')",(rid,)).fetchone()
        if existing: return jsonify(ok=True,egress_id=existing['egress_id'],status='active')
        path=f"koin/{rid}/{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}.mp4"
        endpoint=os.environ.get('KOIN_RECORDINGS_ENDPOINT','http://minio:9000')
        payload={'room_name':r['slug'],'template':{'layout':'grid'},'preset':'H264_720P_30',
          'outputs':[{'file':{'filepath':path,'file_type':'MP4'}}],
          'storage':{'s3':{'access_key':ak,'secret':sk,'bucket':bucket,'region':os.environ.get('KOIN_RECORDINGS_REGION','us-east-1'),'endpoint':endpoint,'force_path_style':True}}}
        try:
            result=livekit_request('livekit.Egress/StartEgress',payload,True)
            eid=result.get('egress_id')
            db().execute("insert into meet_recordings(room_id,egress_id,status,file_path,created,updated) values(?,?, 'starting',?,?,?)",(rid,eid,path,now(),now()))
            db().execute("update rooms set recording='on' where id=?",(rid,)); db().commit()
            return jsonify(ok=True,egress_id=eid,status='starting')
        except Exception as ex: return err('Could not start recording: '+str(ex),503)

    @app.post('/api/rooms/<int:rid>/recording/stop')
    def recording_stop(rid):
        r=room_row(rid)
        if not r: return err('Meeting not found',404)
        if not is_host(r): return err('Only the host can stop recording',403)
        row=db().execute("select egress_id from meet_recordings where room_id=? and status in ('starting','active') order by id desc limit 1",(rid,)).fetchone()
        if not row: return err('No active recording')
        try:
            livekit_request('livekit.Egress/StopEgress',{'egress_id':row['egress_id']},True)
            db().execute("update meet_recordings set status='processing',updated=? where egress_id=?",(now(),row['egress_id']))
            db().execute("update rooms set recording='off' where id=?",(rid,)); db().commit()
            return jsonify(ok=True,status='processing')
        except Exception as ex: return err('Could not stop recording: '+str(ex),503)

    @app.get('/api/rooms/<int:rid>/recordings')
    def recordings(rid):
        r=room_row(rid)
        if not r: return err('Meeting not found',404)
        if not me() or not (is_host(r) or r['host_id']==me()): return err('Only the host can view recordings',403)
        rows=db().execute('select id,egress_id,status,file_path,created,updated from meet_recordings where room_id=? order by id desc',(rid,)).fetchall()
        active=set()
        try:
            data=livekit_request('livekit.Egress/ListEgress',{'room_name':r['slug']},True)
            active={x.get('egress_id') for x in data.get('items',[])}
        except Exception: pass
        out=[]
        for x in rows:
            item=dict(x)
            item['download_url']=None
            if item['status'] in ('starting','active','processing') and item['egress_id'] not in active and item.get('updated'):
                try: age=time.time()-time.mktime(time.strptime(item['updated'],'%Y-%m-%d %H:%M'))
                except Exception: age=0
                if age >= 120 and item.get('file_path'):
                    try:
                        import boto3
                        probe=boto3.client('s3',endpoint_url=os.environ.get('KOIN_RECORDINGS_ENDPOINT'),aws_access_key_id=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'),aws_secret_access_key=os.environ.get('KOIN_RECORDINGS_SECRET_KEY'),region_name=os.environ.get('KOIN_RECORDINGS_REGION','us-east-1'))
                        probe.head_object(Bucket=os.environ['KOIN_RECORDINGS_BUCKET'],Key=item['file_path'])
                        item['status']='saved'
                        db().execute("update meet_recordings set status='saved',updated=? where id=?",(now(),item['id']))
                    except Exception: pass
            if item['status']=='saved' and item.get('file_path'):
                try:
                    import boto3
                    client=boto3.client('s3',endpoint_url=os.environ.get('KOIN_RECORDINGS_ENDPOINT'),aws_access_key_id=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'),aws_secret_access_key=os.environ.get('KOIN_RECORDINGS_SECRET_KEY'),region_name=os.environ.get('KOIN_RECORDINGS_REGION','us-east-1'))
                    item['download_url']=client.generate_presigned_url('get_object',Params={'Bucket':os.environ['KOIN_RECORDINGS_BUCKET'],'Key':item['file_path']},ExpiresIn=3600)
                except Exception: pass
            out.append(item)
        db().commit()
        return jsonify(out)

