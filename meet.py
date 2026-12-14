"""KOIN Meet: LiveKit token, room-management and recording endpoints."""
import os, re, time, uuid, datetime, hashlib, json
import requests
from flask import jsonify, request, session, render_template, redirect, url_for
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from livekit import api

SCHEMA = """
create table if not exists meet_recordings(
 id integer primary key, room_id integer not null, egress_id text unique,
 status text not null default 'starting', file_path text, created text, updated text,
 storage_provider text default 'r2', drive_file_id text, drive_web_view_link text
);
create table if not exists google_drive_connections(
 user_id integer primary key, access_token text, refresh_token text, expires_at real, connected_email text, created text, updated text
);
"""

MAX_PARTICIPANTS = max(2, min(100, int(os.environ.get('KOIN_MEET_MAX_PARTICIPANTS', '100'))))

def register(app, db, me, err, now):
    # Backwards-compatible schema upgrades for existing KOIN databases.
    # db() uses Flask's `g`, so it must only be called inside an application context.
    with app.app_context():
        cols = {x[1] for x in db().execute("pragma table_info(meet_recordings)").fetchall()}
        for name, typ in (("storage_provider", "text default 'r2'"), ("drive_file_id", "text"), ("drive_web_view_link", "text")):
            if name not in cols:
                db().execute(f"alter table meet_recordings add column {name} {typ}")
        db().execute("create table if not exists google_drive_connections(user_id integer primary key, access_token text, refresh_token text, expires_at real, connected_email text, created text, updated text)")
        db().commit()

    def drive_configured():
        return bool(os.environ.get('GOOGLE_CLIENT_ID') and os.environ.get('GOOGLE_CLIENT_SECRET') and os.environ.get('GOOGLE_REDIRECT_URI'))
    def state_serializer():
        from flask import current_app
        return URLSafeTimedSerializer(current_app.secret_key, salt='koin-google-drive-oauth')
    def drive_token(uid):
        row = db().execute('select * from google_drive_connections where user_id=?', (uid,)).fetchone()
        if not row: return None
        if row['expires_at'] and row['expires_at'] > time.time()+60: return row['access_token']
        if not row['refresh_token']: return None
        resp=requests.post('https://oauth2.googleapis.com/token', data={'client_id':os.environ['GOOGLE_CLIENT_ID'],'client_secret':os.environ['GOOGLE_CLIENT_SECRET'],'refresh_token':row['refresh_token'],'grant_type':'refresh_token'}, timeout=20)
        if not resp.ok: raise RuntimeError('Google Drive token refresh failed: '+resp.text[:250])
        data=resp.json(); access=data['access_token']; expiry=time.time()+int(data.get('expires_in',3600))
        db().execute('update google_drive_connections set access_token=?,expires_at=?,updated=? where user_id=?',(access,expiry,now(),uid)); db().commit()
        return access
    def upload_to_drive(uid, recording):
        token=drive_token(uid)
        if not token: return False
        import boto3
        s3=boto3.client('s3', endpoint_url=os.environ.get('KOIN_RECORDINGS_ENDPOINT'), aws_access_key_id=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'), aws_secret_access_key=os.environ.get('KOIN_RECORDINGS_SECRET_KEY'), region_name=os.environ.get('KOIN_RECORDINGS_REGION','auto'))
        obj=s3.get_object(Bucket=os.environ['KOIN_RECORDINGS_BUCKET'], Key=recording['file_path'])
        content=obj['Body'].read()
        metadata={'name':os.path.basename(recording['file_path']), 'description':'KOIN live meeting recording'}
        boundary='koin-'+uuid.uuid4().hex
        body=(f'--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'.encode()+json.dumps(metadata).encode()+f'\r\n--{boundary}\r\nContent-Type: video/mp4\r\n\r\n'.encode()+content+f'\r\n--{boundary}--'.encode())
        up=requests.post('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',headers={'Authorization':'Bearer '+token,'Content-Type':f'multipart/related; boundary={boundary}'},data=body,timeout=180)
        if not up.ok: raise RuntimeError('Google Drive upload failed: '+up.text[:300])
        info=up.json()
        # Only delete the temporary R2 object after Google confirms the upload.
        s3.delete_object(Bucket=os.environ['KOIN_RECORDINGS_BUCKET'],Key=recording['file_path'])
        db().execute("update meet_recordings set status='saved',storage_provider='google_drive',drive_file_id=?,drive_web_view_link=?,file_path=null,updated=? where id=?",(info.get('id'),info.get('webViewLink'),now(),recording['id']))
        db().commit()
        return True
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


    @app.get('/api/google-drive/status')
    def google_drive_status():
        if not me(): return err('Please log in first',401)
        row=db().execute('select connected_email from google_drive_connections where user_id=?',(me(),)).fetchone()
        return jsonify(configured=drive_configured(),connected=bool(row),email=row['connected_email'] if row else None)

    @app.get('/api/google-drive/connect')
    def google_drive_connect():
        if not me(): return err('Please log in first',401)
        if not drive_configured(): return err('Google Drive is not configured. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI in Render.',503)
        state=state_serializer().dumps({'uid':int(me())})
        params={'client_id':os.environ['GOOGLE_CLIENT_ID'],'redirect_uri':os.environ['GOOGLE_REDIRECT_URI'],'response_type':'code','scope':'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email','access_type':'offline','prompt':'consent','include_granted_scopes':'true','state':state}
        from urllib.parse import urlencode
        return jsonify(url='https://accounts.google.com/o/oauth2/v2/auth?'+urlencode(params))

    @app.get('/google-drive/callback')
    def google_drive_callback():
        try:
            state=state_serializer().loads(request.args.get('state',''),max_age=600); uid=int(state['uid'])
        except (BadSignature,SignatureExpired,ValueError,KeyError): return 'Invalid or expired Google authorization. Return to KOIN and connect again.',400
        if request.args.get('error'): return 'Google Drive connection was cancelled. You can close this page.',400
        token_resp=requests.post('https://oauth2.googleapis.com/token',data={'code':request.args.get('code',''),'client_id':os.environ['GOOGLE_CLIENT_ID'],'client_secret':os.environ['GOOGLE_CLIENT_SECRET'],'redirect_uri':os.environ['GOOGLE_REDIRECT_URI'],'grant_type':'authorization_code'},timeout=20)
        if not token_resp.ok: return 'Google authorization failed. Please return to KOIN and try again.',400
        data=token_resp.json(); access=data['access_token']; refresh=data.get('refresh_token')
        old=db().execute('select refresh_token from google_drive_connections where user_id=?',(uid,)).fetchone()
        if not refresh and old: refresh=old['refresh_token']
        profile=requests.get('https://www.googleapis.com/oauth2/v2/userinfo',headers={'Authorization':'Bearer '+access},timeout=15)
        email=profile.json().get('email') if profile.ok else None
        db().execute('insert or replace into google_drive_connections(user_id,access_token,refresh_token,expires_at,connected_email,created,updated) values(?,?,?,?,?,?,?)',(uid,access,refresh,time.time()+int(data.get('expires_in',3600)),email,now(),now())); db().commit()
        return '<!doctype html><title>KOIN Google Drive</title><p>Google Drive connected to KOIN successfully. You can close this window and return to your meeting.</p>'

    @app.delete('/api/google-drive/disconnect')
    def google_drive_disconnect():
        if not me(): return err('Please log in first',401)
        db().execute('delete from google_drive_connections where user_id=?',(me(),)); db().commit()
        return jsonify(ok=True)

    @app.get('/api/meet/config')
    def meet_config():
        return jsonify(configured=configured(), max_participants=MAX_PARTICIPANTS,
                       recording_configured=bool(os.environ.get('KOIN_RECORDINGS_BUCKET') and os.environ.get('KOIN_RECORDINGS_ACCESS_KEY') and os.environ.get('KOIN_RECORDINGS_SECRET_KEY')), google_drive_configured=drive_configured())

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
        endpoint=os.environ.get('KOIN_RECORDINGS_ENDPOINT','').strip()
        if not endpoint:
            return err('Recording storage endpoint is missing. Set KOIN_RECORDINGS_ENDPOINT to your R2 S3 endpoint.',503)
        # LiveKit's RoomCompositeEgressRequest expects file_outputs, with S3
        # credentials nested on the EncodedFileOutput. R2 is S3-compatible.
        payload={'room_name':r['slug'],'layout':'grid','preset':'H264_720P_30',
          'file_outputs':[{'filepath':path,'file_type':'MP4',
            's3':{'access_key':ak,'secret':sk,'bucket':bucket,
                  'region':os.environ.get('KOIN_RECORDINGS_REGION','auto'),
                  'endpoint':endpoint,'force_path_style':True}}]}
        try:
            result=livekit_request('livekit.Egress/StartRoomCompositeEgress',payload,True)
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
        rows=db().execute('select * from meet_recordings where room_id=? order by id desc',(rid,)).fetchall()
        active=set()
        try:
            data=livekit_request('livekit.Egress/ListEgress',{'room_name':r['slug']},True)
            active={x.get('egress_id') for x in data.get('items',[])}
        except Exception: pass
        out=[]
        for x in rows:
            item=dict(x)
            item['download_url']=None
            item['drive_url']=item.get('drive_web_view_link')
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
                connection=db().execute('select user_id from google_drive_connections where user_id=?',(r['host_id'],)).fetchone()
                if connection:
                    try:
                        upload_to_drive(r['host_id'], item)
                        item['storage_provider']='google_drive'; item['drive_url']=db().execute('select drive_web_view_link from meet_recordings where id=?',(item['id'],)).fetchone()['drive_web_view_link']; item['file_path']=None
                    except Exception as ex:
                        item['drive_upload_error']=str(ex)[:180]
                try:
                    if item.get('storage_provider') == 'google_drive':
                        out.append(item)
                        continue
                    import boto3
                    client=boto3.client('s3',endpoint_url=os.environ.get('KOIN_RECORDINGS_ENDPOINT'),aws_access_key_id=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'),aws_secret_access_key=os.environ.get('KOIN_RECORDINGS_SECRET_KEY'),region_name=os.environ.get('KOIN_RECORDINGS_REGION','us-east-1'))
                    item['download_url']=client.generate_presigned_url('get_object',Params={'Bucket':os.environ['KOIN_RECORDINGS_BUCKET'],'Key':item['file_path']},ExpiresIn=3600)
                except Exception: pass
            out.append(item)
        db().commit()
        return jsonify(out)

    @app.delete('/api/rooms/<int:rid>/recordings/<int:recording_id>')
    def recording_delete(rid, recording_id):
        r=room_row(rid)
        if not r: return err('Meeting not found',404)
        if not is_host(r): return err('Only the host can delete recordings',403)
        item=db().execute('select * from meet_recordings where id=? and room_id=?',(recording_id,rid)).fetchone()
        if not item: return err('Recording not found',404)
        if item['status'] in ('starting','active','processing'):
            return err('This recording is still processing. Try again when it is saved.',409)
        if item['storage_provider']=='google_drive' and item['drive_file_id']:
            try:
                token=drive_token(r['host_id'])
                resp=requests.delete('https://www.googleapis.com/drive/v3/files/'+item['drive_file_id'],headers={'Authorization':'Bearer '+token},timeout=20)
                if resp.status_code not in (200,204,404): return err('Could not delete the recording from Google Drive: '+resp.text[:200],503)
            except Exception as ex: return err('Could not delete the recording from Google Drive: '+str(ex),503)
        if item['file_path']:
            try:
                import boto3
                client=boto3.client('s3',endpoint_url=os.environ.get('KOIN_RECORDINGS_ENDPOINT'),
                    aws_access_key_id=os.environ.get('KOIN_RECORDINGS_ACCESS_KEY'),
                    aws_secret_access_key=os.environ.get('KOIN_RECORDINGS_SECRET_KEY'),
                    region_name=os.environ.get('KOIN_RECORDINGS_REGION','auto'))
                client.delete_object(Bucket=os.environ['KOIN_RECORDINGS_BUCKET'],Key=item['file_path'])
            except Exception as ex:
                return err('Could not delete the recording from storage: '+str(ex),503)
        db().execute('delete from meet_recordings where id=?',(recording_id,)); db().commit()
        return jsonify(ok=True)

