(() => {
  const root = document.getElementById('spiritual-app');
  if (!root) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const call = async (path, method='GET', body) => {
    const r = await fetch('/api/spiritual/' + path, {method, headers:{'Content-Type':'application/json'}, body: body ? JSON.stringify(body) : undefined});
    const data = await r.json().catch(()=>({}));
    if (!r.ok) throw new Error(data.error || 'Could not complete that action');
    return data;
  };
  let state = null, active = 'home', devotionalDate = new Date().toISOString().slice(0,10);
  const card = (html, cls='') => `<section class="card p-3 mb-3 ${cls}">${html}</section>`;
  const notice = msg => { let n=root.querySelector('.sp-note'); if(n){n.textContent=msg;n.classList.remove('d-none');setTimeout(()=>n.classList.add('d-none'),3500);} };
  async function load() {
    root.innerHTML = '<div class="card p-4 text-muted">Loading your spiritual growth space…</div>';
    try { state = await call('home'); render(); } catch(e) { root.innerHTML = `<div class="alert alert-warning">${esc(e.message)}</div>`; }
  }
  function render() {
    const d=state.devotional, plans=state.plans; devotionalDate=d.date || devotionalDate;
    const today=new Date().toISOString().slice(0,10), isToday=d.date===today, pct=Math.min(100,Math.round((d.day_number||1)/365*100));
    const nice=d.date?new Date(d.date+'T12:00:00').toLocaleDateString([], {weekday:'long',month:'long',day:'numeric',year:'numeric'}):'';
    const TABS=[['journal','fa-book-open','Prayer journal'],['wall','fa-people-group','Prayer wall'],['plans','fa-calendar-check','Reading plans'],['partners','fa-user-group','Prayer partners']];
    const readingDays=Object.values(plans).reduce((n,p)=>n+p.completed.length,0);
    root.innerHTML = `
      <header class="dv-head"><div><div class="dv-kicker">KOIN · Discipleship</div><h2>Grow in faith</h2><p>A quiet space for Scripture, prayer and fellowship.</p></div></header>
      <div class="sp-note alert alert-success d-none" role="status"></div>
      <article class="dv-hero sp-devotional">
        <div class="dv-hero-top">
          <div class="dv-meta"><span><i class="fa-solid fa-sun me-1"></i>${isToday?'Today’s devotional':'Devotional archive'}</span><span>Day ${d.day_number} of 365</span></div>
          <div class="dv-bar" role="progressbar" aria-valuemin="0" aria-valuemax="365" aria-valuenow="${d.day_number}"><i style="width:${pct}%"></i></div>
          <h3 class="dv-title">${esc(d.title)}</h3>
          <div class="dv-sub">${esc(nice)} · ${esc(d.series||'A Year in the Word')}</div>
          <div class="dv-ref"><i class="fa-solid fa-book-bible"></i><span>${esc(d.ref)}</span></div>
        </div>
        <div class="dv-inner">
          <blockquote class="dv-verse">${esc(d.verse)}</blockquote>
          <p class="dv-text">${esc(d.reflection)}</p>
          <div class="dv-block dv-practice"><div class="dv-label"><i class="fa-solid fa-seedling"></i>Today’s practice</div>${esc(d.practical_application||'Reflect on the passage and put it into practice today.')}</div>
          ${(d.meditation_questions||[]).length?`<div class="dv-block dv-med"><div class="dv-label"><i class="fa-solid fa-lightbulb"></i>For meditation</div><ol>${d.meditation_questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ol></div>`:''}
          <div class="dv-block dv-prayer"><div class="dv-label"><i class="fa-solid fa-hands-praying"></i>A short prayer</div><p>${esc(d.prayer)}</p></div>
        </div>
        <div class="dv-nav"><button class="btn btn-outline-secondary" id="sp-dev-prev" aria-label="Previous day"><i class="fa-solid fa-chevron-left"></i><span class="btn-label ms-2">Previous</span></button><button class="btn dv-done ${d.completed?'btn-success':'btn-mcw'}" id="sp-dev-done" ${d.completed?'disabled':''}>${d.completed?'<i class="fa-solid fa-check me-1"></i>Completed':'Mark as completed'}</button><button class="btn btn-outline-secondary" id="sp-dev-next" aria-label="Next day" ${d.date>=today?'disabled':''}><span class="btn-label me-2">Next</span><i class="fa-solid fa-chevron-right"></i></button></div>
      </article>
      <div class="dv-stats"><div class="dv-stat"><b>${state.journal.total}</b><span>Journal entries</span></div><div class="dv-stat"><b>${state.journal.answered}</b><span>Answered prayers</span></div><div class="dv-stat"><b>${readingDays}</b><span>Reading days</span></div></div>
      <div class="dv-tabs" role="tablist" aria-label="Spiritual tools">${TABS.map(t=>`<button type="button" role="tab" data-sp="${t[0]}" aria-selected="${active===t[0]}" class="${active===t[0]?'on':''}"><i class="fa-solid ${t[1]}"></i>${t[2]}</button>`).join('')}</div>
      <div id="sp-panel"></div>
      ${(state.content_items||[]).length ? `<div class="dv-sechead"><div class="dv-kicker">KOIN · Published content</div><h4 class="brandfont">From the KOIN team</h4></div>${state.content_items.map(item=>card(`<div class="small text-uppercase text-muted fw-semibold mb-1">${esc(item.content_type)}</div><h5 class="brandfont">${esc(item.title)}</h5>${item.scripture_reference?`<div class="small text-muted mb-2">${esc(item.scripture_reference)}</div>`:''}<div class="mb-2 sp-rich-content">${item.body||''}</div>${item.attribution?`<div class="small text-muted">— ${esc(item.attribution)}</div>`:''}<div class="small text-muted mt-2">${esc(item.publish_date||'Published')}</div>`,'sp-featured')).join('')}` : card('<div class="text-muted">No new content has been published by the KOIN team yet.</div>') }
      ${card(`<div class="fw-semibold mb-2">More ways to grow</div><div class="row g-2"><div class="col-6"><a class="btn btn-light w-100" href="#/bible"><i class="fa-solid fa-book-bible me-1"></i> Bible library</a></div><div class="col-6"><a class="btn btn-light w-100" href="#/churches"><i class="fa-solid fa-church me-1"></i> Churches & events</a></div></div><div class="small text-muted mt-2">Church pages already provide event listings and sermon/audio resources.</div>`)}
    `;
    root.querySelectorAll('[data-sp]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.sp;root.querySelectorAll('[data-sp]').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on);});panel();}));
    const shiftDevotional = async (offset) => { const dt=new Date(devotionalDate+'T12:00:00'); dt.setDate(dt.getDate()+offset); const target=dt.toISOString().slice(0,10); try { const result=await call('devotional?date='+encodeURIComponent(target)); state.devotional=result.devotional; render(); } catch(e) { notice(e.message); } };
    root.querySelector('#sp-dev-prev')?.addEventListener('click',()=>shiftDevotional(-1));
    root.querySelector('#sp-dev-next')?.addEventListener('click',()=>shiftDevotional(1));
    root.querySelector('#sp-dev-done')?.addEventListener('click',async()=>{try{await call('devotional/complete','POST',{date:devotionalDate});state.devotional.completed=true;render();notice('Devotional marked complete.');}catch(e){notice(e.message);}});
    panel();
  }
  async function panel() {
    const p=root.querySelector('#sp-panel'); if(!p)return;
    if(active==='journal') {
      let entries=[]; try{entries=await call('journal');}catch(e){notice(e.message);}
      p.innerHTML=card(`<h5 class="brandfont">Private prayer journal</h5><p class="small text-muted">Only you can see your journal entries.</p><form id="sp-jform"><input class="form-control mb-2" name="title" placeholder="Entry title" maxlength="100"><textarea class="form-control mb-2" name="body" rows="3" placeholder="Write your prayer, reflection or testimony…" required></textarea><button class="btn btn-mcw btn-sm">Save privately</button></form><hr><div id="sp-entries">${entries.length?entries.map(x=>`<article class="border-bottom py-2"><div class="d-flex justify-content-between gap-2"><b>${esc(x.title)}</b><span class="small text-muted">${x.answered?'Answered prayer':'In prayer'}</span></div><p class="mb-2">${esc(x.body)}</p><div class="d-flex gap-2"><button class="btn btn-sm btn-outline-success" data-answer="${x.id}" data-value="${x.answered?0:1}">${x.answered?'Mark ongoing':'Mark answered'}</button><button class="btn btn-sm btn-outline-danger" data-delete="${x.id}">Delete</button></div></article>`).join(''):'<p class="text-muted small">Your private journal is empty. Add your first entry above.</p>'}</div>`);
      p.querySelector('#sp-jform').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await call('journal','POST',{title:f.get('title'),body:f.get('body')});notice('Saved privately.');await panel();await loadSummary();}catch(x){notice(x.message);}};
      p.querySelectorAll('[data-answer]').forEach(b=>b.onclick=async()=>{try{await call('journal/'+b.dataset.answer,'PUT',{answered:b.dataset.value==='1'});await panel();await loadSummary();}catch(e){notice(e.message);}});
      p.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this private journal entry?'))return;try{await call('journal/'+b.dataset.delete,'DELETE');await panel();await loadSummary();}catch(e){notice(e.message);}});
    } else if(active==='wall') {
      p.innerHTML=card(`<h5 class="brandfont">Community prayer wall</h5><p class="small text-muted">Share a request with the KOIN community. Avoid posting private contact or sensitive personal details.</p><form id="sp-wform"><textarea class="form-control mb-2" name="body" rows="3" maxlength="1200" placeholder="What would you like the community to pray about?" required></textarea><label class="small d-block mb-2"><input type="checkbox" name="anonymous"> Share anonymously</label><button class="btn btn-mcw btn-sm">Share prayer request</button></form><hr>${state.wall.map(x=>`<article class="border-bottom py-3"><div class="small text-muted mb-1">${esc(x.name)} · ${esc(x.created)}</div><p>${esc(x.body)}</p><button class="btn btn-sm btn-outline-success" data-support="${x.id}" data-supported="${x.supported}"><i class="fa-solid fa-hands-praying me-1"></i>${x.supported?'Praying':'I’m praying'} · ${x.support}</button></article>`).join('')||'<p class="text-muted small">No requests yet. You can start the wall with a prayer request.</p>'}`);
      p.querySelector('#sp-wform').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await call('wall','POST',{body:f.get('body'),anonymous:f.has('anonymous')});state=await call('home');active='wall';render();notice('Your request has been shared.');}catch(x){notice(x.message);}};
      p.querySelectorAll('[data-support]').forEach(b=>b.onclick=async()=>{try{await call(`wall/${b.dataset.support}/support`,b.dataset.supported==='1'?'DELETE':'POST');state=await call('home');active='wall';render();}catch(e){notice(e.message);}});
    } else if(active==='plans') {
      p.innerHTML=Object.entries(state.plans).map(([key,plan])=>card(`<h5 class="brandfont">${esc(plan.title)}</h5><div class="progress mb-3" style="height:7px"><div class="progress-bar" style="width:${plan.completed.length/plan.days.length*100}%"></div></div>${plan.days.map((d,i)=>`<label class="d-flex align-items-center gap-2 border-bottom py-2"><input type="checkbox" data-plan="${key}" data-day="${i+1}" ${plan.completed.includes(i+1)?'checked':''}><span class="flex-grow-1"><b>${esc(d.label)}</b><span class="d-block small text-muted">${esc(d.ref)}</span></span></label>`).join('')}`)).join('');
      p.querySelectorAll('[data-plan]').forEach(b=>b.onchange=async()=>{try{await call(`plans/${b.dataset.plan}/${b.dataset.day}/complete`,b.checked?'POST':'DELETE');state=await call('home');active='plans';render();}catch(e){notice(e.message);}});
    } else if(active==='partners') {
      p.innerHTML=card(`<h5 class="brandfont">Prayer partners</h5><p class="small text-muted">Invite someone you already know on KOIN. Requests must be accepted before you become prayer partners.</p><form id="sp-pform" class="d-flex gap-2"><input class="form-control" name="handle" placeholder="KOIN @handle" required><button class="btn btn-mcw">Invite</button></form><hr>${state.partners.map(x=>`<div class="d-flex justify-content-between align-items-center gap-2 border-bottom py-2"><div><b>${esc(x.name)}</b><div class="small text-muted">${esc(x.status)}</div></div>${x.status==='pending'&&x.is_recipient?`<button class="btn btn-sm btn-outline-success" data-partner="${x.id}">Accept</button>`:''}</div>`).join('')||'<p class="small text-muted">No prayer partners yet.</p>'}`);
      p.querySelector('#sp-pform').onsubmit=async e=>{e.preventDefault();try{await call('partners','POST',{handle:new FormData(e.target).get('handle')});state=await call('home');active='partners';render();notice('Invitation sent.');}catch(x){notice(x.message);}};
      p.querySelectorAll('[data-partner]').forEach(b=>b.onclick=async()=>{try{await call(`partners/${b.dataset.partner}/respond`,'POST',{accept:true});state=await call('home');active='partners';render();}catch(e){notice(e.message);}});
    }
  }
  async function loadSummary(){state=await call('home');render();}
  window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#/growth'))load();});
  if(location.hash.startsWith('#/growth'))load();
})();
