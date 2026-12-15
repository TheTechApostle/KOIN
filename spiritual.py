"""KOIN discipleship tools: devotionals, private prayer journal, prayer wall, plans and prayer partners."""
import datetime, json, html
import bleach
from pathlib import Path
from flask import jsonify, request, render_template

SCHEMA = """
CREATE TABLE IF NOT EXISTS devotional_library(day_number INTEGER PRIMARY KEY, title TEXT NOT NULL, scripture_reference TEXT NOT NULL, scripture_text TEXT DEFAULT '', reflection TEXT NOT NULL, practical_application TEXT NOT NULL, prayer TEXT NOT NULL, meditation_questions TEXT NOT NULL, series TEXT NOT NULL, published INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS spiritual_content(id INTEGER PRIMARY KEY, content_type TEXT NOT NULL, title TEXT NOT NULL, scripture_reference TEXT DEFAULT '', body TEXT NOT NULL, attribution TEXT DEFAULT '', published INTEGER DEFAULT 0, publish_date TEXT DEFAULT '', created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_spiritual_content_feed ON spiritual_content(published, content_type, publish_date, id DESC);
CREATE TABLE IF NOT EXISTS devotional_reads(user_id INTEGER NOT NULL, day_number INTEGER NOT NULL, completed TEXT NOT NULL, PRIMARY KEY(user_id,day_number));
CREATE TABLE IF NOT EXISTS prayer_journal(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, answered INTEGER DEFAULT 0, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS prayer_wall(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, body TEXT NOT NULL, anonymous INTEGER DEFAULT 0, created TEXT NOT NULL, status TEXT DEFAULT 'active');
CREATE TABLE IF NOT EXISTS prayer_wall_support(wall_id INTEGER NOT NULL, user_id INTEGER NOT NULL, created TEXT NOT NULL, PRIMARY KEY(wall_id,user_id));
CREATE TABLE IF NOT EXISTS reading_plan_progress(user_id INTEGER NOT NULL, plan_key TEXT NOT NULL, day INTEGER NOT NULL, completed TEXT NOT NULL, PRIMARY KEY(user_id,plan_key,day));
CREATE TABLE IF NOT EXISTS prayer_partners(id INTEGER PRIMARY KEY, requester INTEGER NOT NULL, addressee INTEGER NOT NULL, status TEXT DEFAULT 'pending', created TEXT NOT NULL, UNIQUE(requester,addressee));
CREATE INDEX IF NOT EXISTS idx_prayer_journal_user ON prayer_journal(user_id, updated DESC);
CREATE INDEX IF NOT EXISTS idx_prayer_wall_created ON prayer_wall(status, created DESC);
CREATE INDEX IF NOT EXISTS idx_prayer_partner_users ON prayer_partners(requester,addressee,status);
"""

DEVOTIONALS = [
 {"ref":"Psalm 5:3","verse":"My voice shalt thou hear in the morning, O LORD; in the morning will I direct my prayer unto thee, and will look up.","title":"Begin with God","reflection":"Give God the first moments of your day. Bring your plans, concerns and hopes to Him before the day's demands take over.","prayer":"Heavenly Father, thank You for this new day. Order my steps, guard my heart and help me honour You in all I do. In Jesus’ name, Amen."},
 {"ref":"Proverbs 3:5–6","verse":"Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.","title":"Trust His direction","reflection":"You do not have to understand every step to trust the One who leads you. Invite God into the decisions before you.","prayer":"Lord, teach me to trust You beyond what I can see. Direct my decisions and make my path clear. In Jesus’ name, Amen."},
 {"ref":"Isaiah 40:31","verse":"But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.","title":"Renewed strength","reflection":"Waiting on God is not wasted time. Bring your weariness to Him and receive strength for the next faithful step.","prayer":"Father, renew my strength today. Help me wait with faith and continue with courage. In Jesus’ name, Amen."},
 {"ref":"Philippians 4:6–7","verse":"Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.","title":"Pray instead of carrying it alone","reflection":"Name the things weighing on you. Prayer makes room for gratitude and for the peace God promises.","prayer":"Father, I bring my worries to You. Give me a thankful heart and let Your peace guard my mind today. Amen."},
 {"ref":"Micah 6:8","verse":"He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?","title":"Walk humbly","reflection":"Faith is seen in how we treat people. Choose justice, mercy and humility in one practical way today.","prayer":"Lord, shape my character. Help me act justly, love mercy and walk humbly with You. Amen."},
 {"ref":"Matthew 11:28","verse":"Come unto me, all ye that labour and are heavy laden, and I will give you rest.","title":"Come and rest","reflection":"You are invited to bring your burdens to Christ. Pause, breathe and make space for His rest.","prayer":"Jesus, I bring You the burdens I have been carrying. Give me rest and teach me to walk with You. Amen."},
 {"ref":"Colossians 3:17","verse":"And whatsoever ye do in word or deed, do all in the name of the Lord Jesus, giving thanks to God and the Father by him.","title":"Make today count","reflection":"Ordinary tasks can become acts of worship when done with gratitude, integrity and love.","prayer":"Lord Jesus, guide my words and actions today. Help me serve faithfully and give thanks in everything. Amen."}
]
PLANS = {
 "7day": {"title":"7 Days of Prayer","days":[("Day 1 · Thanksgiving","Psalm 100"),("Day 2 · Guidance","Proverbs 3:5–6"),("Day 3 · Strength","Isaiah 40:31"),("Day 4 · Forgiveness","1 John 1:9"),("Day 5 · Wisdom","James 1:5"),("Day 6 · Others","1 Timothy 2:1"),("Day 7 · Commitment","Romans 12:1–2")]},
 "21day": {"title":"21 Days in the Word","days":[(f"Day {i+1} · Read and reflect", ref) for i,ref in enumerate(["John 1","John 2","John 3","John 4","John 5","John 6","John 7","John 8","John 9","John 10","John 11","John 12","John 13","John 14","John 15","John 16","John 17","John 18","John 19","John 20","John 21"])]}
}

def register(app, db, me, err, now):
    # Database schema and in-place column migrations are handled by app.init().
    # Do not call db() here: Flask's request-scoped `g` is not available while
    # route modules are being registered during application startup.
    allowed_tags = ['p','br','strong','b','em','i','u','ul','ol','li','h2','h3','blockquote','a']
    allowed_attrs = {'a': ['href','title','target','rel']}
    def clean_rich_text(value):
        return bleach.clean(str(value or ''), tags=allowed_tags, attributes=allowed_attrs, protocols=['http','https','mailto'], strip=True)[:24000]
    def plain_text(value):
        cleaned = bleach.clean(str(value or ''), tags=[], strip=True)
        return html.unescape(cleaned).strip()

    def sync_home_post(content_id, title, reference, body, published, share_to_feed, publish_date=''):
        row = db().execute('select feed_post_id from spiritual_content where id=?', (content_id,)).fetchone()
        post_id = row['feed_post_id'] if row else None
        db().execute('update spiritual_content set share_to_feed=? where id=?', (1 if share_to_feed else 0, content_id))
        should_share = bool(published and share_to_feed and (not publish_date or publish_date <= now()[:10]))
        text = '[[KOIN_DEVOTIONAL]]\n' + '\n\n'.join(x for x in [title.strip(), reference.strip(), plain_text(body)] if x)[:2000]
        if should_share:
            updated = 0
            if post_id:
                updated = db().execute('update posts set body=? where id=?', (text, post_id)).rowcount
            # Re-create the feed post if the saved link is missing or points to a deleted post.
            if not updated:
                cur = db().execute(
                    "insert into posts(user_id,kind,body,urgent,anon,created) values(?,'post',?,0,0,?)",
                    (me(), text, now())
                )
                post_id = cur.lastrowid
            db().execute('update spiritual_content set feed_post_id=?, share_to_feed=1 where id=?', (post_id, content_id))
        elif post_id:
            db().execute('delete from posts where id=? and user_id=?', (post_id, me()))
            db().execute('update spiritual_content set feed_post_id=NULL where id=?', (content_id,))

    def auth():
        if not me(): return err("Please log in first",401)
        return None
    def admin_auth():
        if not me(): return err("Please log in first", 401)
        user = db().execute("select role from users where id=?", (me(),)).fetchone()
        if not user or user["role"] != "admin": return err("Administrator access required", 403)
        return None

    @app.get('/admin/spiritual-content')
    def spiritual_content_admin_page():
        if not me(): return err("Please log in first", 401)
        user = db().execute("select role from users where id=?", (me(),)).fetchone()
        if not user or user['role'] != 'admin': return err("Administrator access required", 403)
        return render_template('spiritual_admin.html')

    @app.get('/api/admin/spiritual-content')
    def spiritual_content_admin_list():
        e=admin_auth()
        if e:return e
        rows=db().execute("select * from spiritual_content order by id desc limit 500").fetchall()
        return jsonify(items=[dict(r) for r in rows])

    @app.post('/api/admin/spiritual-content')
    def spiritual_content_admin_create():
        e=admin_auth()
        if e:return e
        d=request.get_json(silent=True) or {}
        kind=str(d.get('content_type','')).strip().lower()
        if kind not in ('devotional','quote','prayer','reflection','scripture'):
            return err('Choose a valid content type')
        title=str(d.get('title','')).strip()[:180]
        body=clean_rich_text(d.get('body','')).strip()[:24000]
        if not title or not body:return err('A title and content are required')
        published=1 if d.get('published') else 0
        reference=str(d.get('scripture_reference','')).strip()[:180]
        cur=db().execute("insert into spiritual_content(content_type,title,scripture_reference,body,attribution,published,publish_date,created,updated) values(?,?,?,?,?,?,?,?,?)",(kind,title,reference,body,str(d.get('attribution','')).strip()[:180],published,str(d.get('publish_date','')).strip()[:10],now(),now()))
        sync_home_post(cur.lastrowid, title, reference, body, published, d.get('share_to_feed'), str(d.get('publish_date','')).strip()[:10])
        db().commit()
        return jsonify(ok=True,id=cur.lastrowid),201

    @app.put('/api/admin/spiritual-content/<int:item_id>')
    def spiritual_content_admin_update(item_id):
        e=admin_auth()
        if e:return e
        d=request.get_json(silent=True) or {}; kind=str(d.get('content_type','')).strip().lower()
        if kind not in ('devotional','quote','prayer','reflection','scripture'):return err('Choose a valid content type')
        title=str(d.get('title','')).strip()[:180]; body=clean_rich_text(d.get('body','')).strip()[:24000]
        if not title or not body:return err('A title and content are required')
        reference=str(d.get('scripture_reference','')).strip()[:180]; published=1 if d.get('published') else 0
        cur=db().execute("update spiritual_content set content_type=?,title=?,scripture_reference=?,body=?,attribution=?,published=?,publish_date=?,updated=? where id=?",(kind,title,reference,body,str(d.get('attribution','')).strip()[:180],published,str(d.get('publish_date','')).strip()[:10],now(),item_id))
        if not cur.rowcount:return err('Content not found',404)
        sync_home_post(item_id, title, reference, body, published, d.get('share_to_feed'), str(d.get('publish_date','')).strip()[:10])
        db().commit()
        return jsonify(ok=True)

    @app.delete('/api/admin/spiritual-content/<int:item_id>')
    def spiritual_content_admin_delete(item_id):
        e=admin_auth()
        if e:return e
        row=db().execute('select feed_post_id from spiritual_content where id=?',(item_id,)).fetchone()
        if row and row['feed_post_id']: db().execute('delete from posts where id=? and user_id=?',(row['feed_post_id'],me()))
        cur=db().execute("delete from spiritual_content where id=?",(item_id,));db().commit()
        return jsonify(ok=True) if cur.rowcount else err('Content not found',404)

    @app.post('/api/admin/spiritual-content/import')
    def spiritual_content_admin_import():
        e=admin_auth()
        if e:return e
        d=request.get_json(silent=True) or {}; items=d.get('items')
        if not isinstance(items,list) or len(items)>500:return err('Provide a JSON items array with at most 500 entries')
        con=db(); added=0
        for x in items:
            if not isinstance(x,dict):continue
            kind=str(x.get('content_type','quote')).strip().lower(); title=str(x.get('title','')).strip()[:180]; body=clean_rich_text(x.get('body','')).strip()[:24000]
            if kind not in ('devotional','quote','prayer','reflection','scripture') or not title or not body:continue
            cur=con.execute("insert into spiritual_content(content_type,title,scripture_reference,body,attribution,published,publish_date,created,updated) values(?,?,?,?,?,?,?,?,?)",(kind,title,str(x.get('scripture_reference',''))[:180],body,str(x.get('attribution',''))[:180],1 if x.get('published') else 0,str(x.get('publish_date',''))[:10],now(),now()))
            if x.get('share_to_feed') and x.get('published'):
                feed_body='\n\n'.join(v for v in [title,str(x.get('scripture_reference','')).strip(),plain_text(body)] if v)[:2000]
                post=con.execute("insert into posts(user_id,kind,body,urgent,anon,created) values(?,'post',?,0,0,?)",(me(),feed_body,now()))
                con.execute('update spiritual_content set feed_post_id=? where id=?',(post.lastrowid,cur.lastrowid))
            added+=1
        con.commit();return jsonify(ok=True,imported=added)

    @app.get('/api/spiritual/content')
    def spiritual_content_feed():
        e=auth()
        if e:return e
        kind=request.args.get('type','').strip().lower()
        params=[now()[:10]]
        sql="select id,content_type,title,scripture_reference,body,attribution,publish_date from spiritual_content where published=1 and (publish_date='' or publish_date<=?)"
        if kind in ('devotional','quote','prayer','reflection','scripture'):
            sql+=" and content_type=?";params.append(kind)
        sql+=" order by case when publish_date='' then 1 else 0 end, publish_date desc, id desc limit 50"
        return jsonify(items=[dict(r) for r in db().execute(sql,params).fetchall()])
    def seed_devotionals(con):
        count=con.execute('select count(*) from devotional_library').fetchone()[0]
        if count >= 365: return
        source=Path(__file__).resolve().parent / 'data' / 'devotionals_365.json'
        try:
            rows=json.loads(source.read_text(encoding='utf-8'))
            con.executemany('''insert or ignore into devotional_library(day_number,title,scripture_reference,scripture_text,reflection,practical_application,prayer,meditation_questions,series,published) values(?,?,?,?,?,?,?,?,?,?)''',[(x['day_number'],x['title'],x['scripture_reference'],x.get('scripture_text',''),x['reflection'],x['practical_application'],x['prayer'],json.dumps(x['meditation_questions'],ensure_ascii=False),x['series'],1 if x.get('published') else 0) for x in rows])
            con.commit()
        except (OSError, ValueError, KeyError):
            pass
    def devotional_for(con, date_value):
        seed_devotionals(con)
        day_number=min(date_value.timetuple().tm_yday,365)
        row=con.execute('select * from devotional_library where day_number=? and published=1',(day_number,)).fetchone()
        if not row: return None
        item=dict(row); item['ref']=item.pop('scripture_reference'); item['verse']=item.pop('scripture_text') or f"Read {item['ref']} in your preferred Bible translation."
        item['meditation_questions']=json.loads(item.get('meditation_questions') or '[]')
        item['day_number']=day_number; item['date']=date_value.isoformat()
        return item
    @app.get('/api/spiritual/devotional')
    def spiritual_devotional():
        e=auth()
        if e:return e
        raw=request.args.get('date','')
        try: selected=datetime.date.fromisoformat(raw) if raw else datetime.date.today()
        except ValueError: return err('Use a valid date in YYYY-MM-DD format')
        con=db(); item=devotional_for(con,selected)
        if not item:return err('Devotional not available',404)
        return jsonify(devotional=item)
    @app.post('/api/spiritual/devotional/complete')
    def devotional_complete():
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}
        try: selected=datetime.date.fromisoformat(str(d.get('date','')))
        except ValueError:return err('A valid devotional date is required')
        day_number=min(selected.timetuple().tm_yday,365); con=db(); seed_devotionals(con)
        con.execute('insert or ignore into devotional_reads(user_id,day_number,completed) values(?,?,?)',(me(),day_number,now()));con.commit()
        return jsonify(ok=True)
    @app.get('/api/spiritual/home')
    def spiritual_home():
        e=auth()
        if e:return e
        uid=me(); con=db(); devotional=devotional_for(con,datetime.date.today())
        devotional['completed']=bool(con.execute('select 1 from devotional_reads where user_id=? and day_number=?',(uid,devotional['day_number'])).fetchone())
        journal=con.execute("select count(*) n, sum(answered) answered from prayer_journal where user_id=?",(uid,)).fetchone()
        wall=con.execute("select p.id,case when p.anonymous=1 then 'KOIN member' else u.name end name,p.anonymous,p.body,p.created,(select count(*) from prayer_wall_support s where s.wall_id=p.id) support,(select count(*) from prayer_wall_support s where s.wall_id=p.id and s.user_id=?) supported from prayer_wall p join users u on u.id=p.user_id where p.status='active' order by p.id desc limit 30",(uid,)).fetchall()
        partners=con.execute("select pp.id,pp.status,pp.requester,pp.addressee,(pp.addressee=?) is_recipient,u.name,u.photo from prayer_partners pp join users u on u.id=case when pp.requester=? then pp.addressee else pp.requester end where (pp.requester=? or pp.addressee=?) order by pp.id desc",(uid,uid,uid,uid)).fetchall()
        content_items=con.execute("select id,content_type,title,scripture_reference,body,attribution,publish_date from spiritual_content where published=1 and (publish_date='' or publish_date<=?) order by coalesce(nullif(publish_date,''),created) desc,id desc limit 50",(datetime.date.today().isoformat(),)).fetchall()
        return jsonify(devotional=devotional,featured_content=None,content_items=[dict(x) for x in content_items],journal={"total":journal["n"] or 0,"answered":journal["answered"] or 0},wall=[dict(x) for x in wall],partners=[dict(x) for x in partners],plans={k:{"title":v["title"],"days":[{"label":a,"ref":b} for a,b in v["days"]],"completed":[r[0] for r in con.execute("select day from reading_plan_progress where user_id=? and plan_key=?",(uid,k))]} for k,v in PLANS.items()})
    @app.get('/api/spiritual/journal')
    def journal_list():
        e=auth()
        if e:return e
        return jsonify([dict(r) for r in db().execute("select id,title,body,answered,created,updated from prayer_journal where user_id=? order by updated desc",(me(),)).fetchall()])
    @app.post('/api/spiritual/journal')
    def journal_add():
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}; title=str(d.get('title','Prayer note')).strip()[:100]; body=str(d.get('body','')).strip()[:5000]
        if not body:return err('Write a prayer note first')
        cur=db().execute("insert into prayer_journal(user_id,title,body,created,updated) values(?,?,?,?,?)",(me(),title or 'Prayer note',body,now(),now()));db().commit()
        return jsonify(id=cur.lastrowid,ok=True),201
    @app.put('/api/spiritual/journal/<int:jid>')
    def journal_update(jid):
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}; con=db(); r=con.execute("select id from prayer_journal where id=? and user_id=?",(jid,me())).fetchone()
        if not r:return err('Prayer note not found',404)
        if 'answered' in d: con.execute("update prayer_journal set answered=?,updated=? where id=?",(1 if d['answered'] else 0,now(),jid))
        else: con.execute("update prayer_journal set title=?,body=?,updated=? where id=?",(str(d.get('title','Prayer note'))[:100],str(d.get('body',''))[:5000],now(),jid))
        con.commit();return jsonify(ok=True)
    @app.delete('/api/spiritual/journal/<int:jid>')
    def journal_delete(jid):
        e=auth()
        if e:return e
        cur=db().execute("delete from prayer_journal where id=? and user_id=?",(jid,me()));db().commit()
        return (jsonify(ok=True) if cur.rowcount else err('Prayer note not found',404))
    @app.post('/api/spiritual/wall')
    def wall_add():
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}; body=str(d.get('body','')).strip()[:1200]
        if not body:return err('Write a prayer request first')
        cur=db().execute("insert into prayer_wall(user_id,body,anonymous,created) values(?,?,?,?)",(me(),body,1 if d.get('anonymous') else 0,now()));db().commit()
        return jsonify(id=cur.lastrowid,ok=True),201
    @app.post('/api/spiritual/wall/<int:wid>/support')
    def wall_support(wid):
        e=auth()
        if e:return e
        con=db(); exists=con.execute("select id from prayer_wall where id=? and status='active'",(wid,)).fetchone()
        if not exists:return err('Prayer request not found',404)
        con.execute("insert or ignore into prayer_wall_support(wall_id,user_id,created) values(?,?,?)",(wid,me(),now()));con.commit();return jsonify(ok=True)
    @app.delete('/api/spiritual/wall/<int:wid>/support')
    def wall_unsupport(wid):
        e=auth()
        if e:return e
        db().execute("delete from prayer_wall_support where wall_id=? and user_id=?",(wid,me()));db().commit();return jsonify(ok=True)
    @app.post('/api/spiritual/plans/<plan_key>/<int:day>/complete')
    def plan_complete(plan_key,day):
        e=auth()
        if e:return e
        plan=PLANS.get(plan_key)
        if not plan or day<1 or day>len(plan['days']):return err('Reading plan day not found',404)
        db().execute("insert or ignore into reading_plan_progress(user_id,plan_key,day,completed) values(?,?,?,?)",(me(),plan_key,day,now()));db().commit();return jsonify(ok=True)
    @app.delete('/api/spiritual/plans/<plan_key>/<int:day>/complete')
    def plan_uncomplete(plan_key,day):
        e=auth()
        if e:return e
        db().execute("delete from reading_plan_progress where user_id=? and plan_key=? and day=?",(me(),plan_key,day));db().commit();return jsonify(ok=True)
    @app.post('/api/spiritual/partners')
    def partner_request():
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}; handle=str(d.get('handle','')).strip().lstrip('@').lower()
        target=db().execute("select id from users where lower(handle)=?",(handle,)).fetchone()
        if not target:return err('No KOIN member found with that handle',404)
        if target['id']==me():return err('You cannot invite yourself')
        cur=db().execute("insert or ignore into prayer_partners(requester,addressee,created) values(?,?,?)",(me(),target['id'],now()));db().commit()
        return jsonify(ok=True,created=cur.rowcount==1),201
    @app.post('/api/spiritual/partners/<int:pid>/respond')
    def partner_respond(pid):
        e=auth()
        if e:return e
        d=request.get_json(silent=True) or {}; status='accepted' if d.get('accept') else 'declined'
        cur=db().execute("update prayer_partners set status=? where id=? and addressee=? and status='pending'",(status,pid,me()));db().commit()
        return (jsonify(ok=True) if cur.rowcount else err('Prayer partner request not found',404))
