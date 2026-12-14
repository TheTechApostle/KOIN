/* Loads the official LiveKit browser SDK and exposes KOIN's custom meeting UI. */
window.KOINMeetReady = import('https://cdn.jsdelivr.net/npm/livekit-client/dist/livekit-client.esm.mjs')
  .then(mod => window.KOINMeet = createKoinMeet(mod))
  .catch(err => { console.error('KOIN Meet SDK failed to load', err); window.KOINMeetError = err; throw err; });

function createKoinMeet(LK) {
  let activeRoom = null, activeContainer = null, activeId = null, activeOptions = null, heartbeatTimer = null;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function request(url, method='GET', body) {
    const res = await fetch(url, {method, headers:{'Content-Type':'application/json'}, body:body ? JSON.stringify(body) : undefined, credentials:'same-origin'});
    const data = await res.json().catch(()=>({}));
    if (!res.ok) throw new Error(data.error || 'Meeting request failed');
    return data;
  }
  function stop() { if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;} if (activeRoom) { activeRoom.disconnect(); activeRoom = null; } if (activeContainer) activeContainer.innerHTML=''; activeContainer=null; }
  function participantTile(p, local=false) {
    const name = p.name || p.identity || 'Participant';
    return `<div class="km-tile ${local?'km-local':''}" data-identity="${esc(p.identity)}"><div class="km-video" data-video></div><div class="km-screen" data-screen></div><div class="km-avatar">${esc(name.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase())}</div><div class="km-name">${esc(name)}${local?' · You':''}</div><span class="km-muted d-none" data-muted><i class="fa-solid fa-microphone-slash"></i></span></div>`;
  }
  function mount(selector, roomId, options={}) {
    return window.KOINMeetReady.then(()=>mountReady(selector,roomId,options));
  }
  async function mountReady(selector, roomId, options={}) {
    stop(); const root=typeof selector==='string'?document.querySelector(selector):selector;
    if (!root) throw new Error('Meeting stage not found'); activeContainer=root; activeId=roomId; activeOptions=options;
    root.innerHTML = `<div class="km-shell"><div class="km-top"><div><b><i class="fa-solid fa-video me-2"></i>KOIN Meet</b><div class="small opacity-75">${esc(options.title || 'Live meeting')}</div></div><div class="km-topright"><span class="km-live"><i></i> LIVE</span><span id="km-count">1 participant</span></div></div><div class="km-grid" id="km-grid"><div class="km-loading"><div class="spinner-border spinner-border-sm me-2"></div>Connecting to KOIN Meet…</div></div><div class="km-toolbar">${options.viewerOnly?'':`<button type="button" class="km-control off" data-km="mic"><i class="fa-solid fa-microphone-slash"></i><span>Unmute</span></button>`}${(options.audioOnly||options.viewerOnly)?'':`<button type="button" class="km-control off" data-km="camera"><i class="fa-solid fa-video-slash"></i><span>Start video</span></button><button type="button" class="km-control" data-km="share"><i class="fa-solid fa-display"></i><span>Share screen</span></button>`}${options.host?'<button type="button" class="km-control" data-km="record"><i class="fa-solid fa-circle-dot"></i><span>Record</span></button><button type="button" class="km-control" data-km="invite"><i class="fa-solid fa-user-plus"></i><span>Invite</span></button><button type="button" class="km-control" data-km="recordings"><i class="fa-solid fa-folder-open"></i><span>Recordings</span></button>':''}<button type="button" class="km-control km-leave" data-km="leave"><i class="fa-solid fa-phone-slash"></i><span>Leave</span></button></div><div class="km-status" id="km-status" aria-live="polite"></div></div>`;
    const grid=root.querySelector('#km-grid'), status=root.querySelector('#km-status');
    const say=t=>{status.textContent=t;};
    let creds;
    try { creds=await request(`/api/rooms/${roomId}/meet-token`,'POST',options.guest?{invite:options.invite,name:options.name}:{}); }
    catch(e) { grid.innerHTML=`<div class="km-error"><i class="fa-solid fa-circle-exclamation fa-2x mb-2"></i><b>Unable to join meeting</b><p>${esc(e.message)}</p></div>`; return; }
    if (activeContainer!==root) return;
    const room = new LK.Room({adaptiveStream:true,dynacast:true,videoCaptureDefaults:{resolution:LK.VideoPresets.h720},publishDefaults:{videoEncoding:{maxBitrate:1_500_000,maxFramerate:24},screenShareEncoding:{maxBitrate:2_500_000,maxFramerate:15}}});
    activeRoom=room;
    heartbeatTimer=setInterval(()=>{fetch(`/api/rooms/${roomId}/meet-heartbeat`,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(options.guest?{invite:options.invite,identity:creds.identity}:{})}).catch(()=>{});},10000);
    const render=()=>{
      if(activeRoom!==room || !root.isConnected) return;
      const parts=[{p:room.localParticipant,local:true},...Array.from(room.remoteParticipants.values()).map(p=>({p,local:false}))];
      grid.innerHTML=parts.map(x=>participantTile(x.p,x.local)).join('') || '<div class="km-loading">Waiting for participants…</div>';
      root.querySelector('#km-count').textContent=parts.length+' participant'+(parts.length===1?'':'s');
      for(const x of parts){
        const tile=grid.querySelector(`[data-identity="${CSS.escape(x.p.identity)}"]`); if(!tile) continue;
        const v=tile.querySelector('[data-video]'), screen=tile.querySelector('[data-screen]'); v.innerHTML=''; screen.innerHTML=''; tile.querySelectorAll('audio').forEach(a=>a.remove()); let hasVideo=false, hasScreen=false, muted=true;
        for(const pub of x.p.trackPublications.values()){
          if(pub.track && pub.kind===LK.Track.Kind.Video && pub.source===LK.Track.Source.ScreenShare){ pub.track.attach(screen); hasScreen=true; } else if(pub.track && pub.kind===LK.Track.Kind.Video){ pub.track.attach(v); hasVideo=true; }
          if(pub.kind===LK.Track.Kind.Audio && pub.track && !x.local){const a=pub.track.attach(); a.autoplay=true; a.style.display='none'; tile.appendChild(a);}
          if(pub.kind===LK.Track.Kind.Audio && pub.isMuted===false) muted=false;
        }
        tile.querySelector('.km-avatar').classList.toggle('d-none',hasVideo || hasScreen);
        tile.querySelector('[data-muted]').classList.toggle('d-none',!muted);
      }
    };
    room.on(LK.RoomEvent.ParticipantConnected,render).on(LK.RoomEvent.ParticipantDisconnected,render)
      .on(LK.RoomEvent.TrackSubscribed,render).on(LK.RoomEvent.TrackUnsubscribed,render)
      .on(LK.RoomEvent.LocalTrackPublished,render).on(LK.RoomEvent.LocalTrackUnpublished,render)
      .on(LK.RoomEvent.Disconnected,()=>{if(activeRoom===room)say('You have disconnected from this meeting.');});
    try {
      await room.connect(creds.url,creds.token,{autoSubscribe:true});
      await room.localParticipant.setMicrophoneEnabled(false);
      if(!options.audioOnly && !options.viewerOnly) await room.localParticipant.setCameraEnabled(false);
      render(); say('Connected securely.');
    } catch(e) { if(heartbeatTimer){clearInterval(heartbeatTimer);heartbeatTimer=null;} room.disconnect(); if(activeRoom===room) activeRoom=null; grid.innerHTML=`<div class="km-error"><b>Connection failed</b><p>${esc(e.message)}</p><button class="btn btn-light btn-sm" onclick="location.reload()">Try again</button></div>`; return; }
    const mic=root.querySelector('[data-km="mic"]'); if(mic) mic.onclick=async e=>{const button=e.currentTarget; const on=room.localParticipant.isMicrophoneEnabled; await room.localParticipant.setMicrophoneEnabled(!on); button.classList.toggle('off',on); button.querySelector('span').textContent=on?'Unmute':'Mute'; button.querySelector('i').className=on?'fa-solid fa-microphone-slash':'fa-solid fa-microphone';};
    const cam=root.querySelector('[data-km="camera"]'); if(cam) cam.onclick=async e=>{const button=e.currentTarget; const on=room.localParticipant.isCameraEnabled; await room.localParticipant.setCameraEnabled(!on); button.classList.toggle('off',on); button.querySelector('span').textContent=on?'Start video':'Stop video'; button.querySelector('i').className=on?'fa-solid fa-video-slash':'fa-solid fa-video';};
    const share=root.querySelector('[data-km="share"]'); if(share) share.onclick=async e=>{const button=e.currentTarget; try{const on=room.localParticipant.isScreenShareEnabled; await room.localParticipant.setScreenShareEnabled(!on); button.classList.toggle('off',on); button.querySelector('span').textContent=on?'Share screen':'Stop sharing';}catch(err){say(err.message||'Screen sharing is not available.');}};
    const rec=root.querySelector('[data-km="record"]'); if(rec) rec.onclick=async e=>{const button=e.currentTarget; try{const active=button.dataset.active==='1'; if(!active && !confirm('Start recording this meeting? Please ensure participants are informed and have consented.')) return; await request(`/api/rooms/${roomId}/recording/${active?'stop':'start'}`,'POST',{}); button.dataset.active=active?'0':'1'; button.classList.toggle('recording',!active); button.querySelector('span').textContent=active?'Record':'Stop recording'; say(active?'Recording is being saved.':'Recording started. Please notify all participants.');}catch(err){say(err.message);}};
    const inv=root.querySelector('[data-km="invite"]'); if(inv) inv.onclick=async()=>{try{const r=await request(`/api/rooms/${roomId}/invite`); await navigator.clipboard.writeText(r.url); say('Guest invitation link copied.');}catch(e){say(e.message);}};
    const recs=root.querySelector('[data-km="recordings"]'); if(recs) recs.onclick=async()=>{try{const rows=await request(`/api/rooms/${roomId}/recordings`); const old=root.querySelector('.km-recording-list'); if(old) old.remove(); const box=document.createElement('div'); box.className='km-recording-list'; const drive=await request('/api/google-drive/status'); box.innerHTML=`<div class="km-recording-row"><b>Recording destination:</b> ${drive.connected?`Google Drive connected (${esc(drive.email||'account')}) <button type="button" class="km-drive-disconnect">Disconnect</button>`:'<button type="button" class="km-drive-connect">Connect Google Drive</button>'}</div>`+(rows.length?rows.map(x=>`<div class="km-recording-row"><span>${esc(x.created||'')} · ${esc(x.status)}</span>${x.drive_url?`<a href="${esc(x.drive_url)}" target="_blank" rel="noopener">Open in Google Drive</a>`:''}${x.download_url?`<a href="${esc(x.download_url)}" target="_blank" rel="noopener">Download</a>`:''}${x.status==='saved'?`<button type="button" class="km-delete-recording" data-recording-id="${Number(x.id)}">Delete</button>`:''}${x.drive_upload_error?`<small>${esc(x.drive_upload_error)}</small>`:''}</div>`).join(''):'<div>No recordings yet.</div>'); root.querySelector('.km-shell').appendChild(box); const connect=box.querySelector('.km-drive-connect'); if(connect) connect.onclick=async()=>{try{const a=await request('/api/google-drive/connect'); location.href=a.url;}catch(e){say(e.message);}}; const disconnect=box.querySelector('.km-drive-disconnect'); if(disconnect) disconnect.onclick=async()=>{if(!confirm('Disconnect Google Drive?'))return;try{await request('/api/google-drive/disconnect','DELETE');say('Google Drive disconnected.');}catch(e){say(e.message);}}; box.querySelectorAll('[data-recording-id]').forEach(btn=>btn.onclick=async()=>{if(!confirm('Permanently delete this recording?'))return;try{await request(`/api/rooms/${roomId}/recordings/${btn.dataset.recordingId}`,'DELETE');btn.closest('.km-recording-row').remove();say('Recording deleted.');}catch(e){say(e.message);}}); say('Recording history · '+rows.length+' item(s)');}catch(e){say(e.message);}};
    root.querySelector('[data-km="leave"]').onclick=()=>{room.disconnect(); if(options.guest){location.href='/';} else {location.hash='#/live';}};
    return room;
  }
  return {mount,stop};
}
