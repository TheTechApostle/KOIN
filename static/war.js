// ---- war room: live prayer with shared points, a synced timer, a request wall and a 24-hour watch
let tick = null;
function warStop() { clearInterval(tick); tick = null; }
const fmtT = sec => { sec = Math.max(0, Math.round(sec)); return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); };
const offMin = -new Date().getTimezoneOffset();
const lm = h => (((h * 60 + offMin) % 1440) + 1440) % 1440;
const lbl = m => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});

async function warList() {
  const rs = await api("war");
  $("#v-war").innerHTML = `<div class="warhero card mb-3"><div class="p-4"><h3 class="brandfont mb-1"><i class="fa-solid fa-shield-halved me-2"></i>War Room</h3>
    <p class="mb-3 opacity-75">Stand in the gap together. Join a live prayer session with shared prayer points, a synced timer, a request wall and a 24-hour prayer watch.</p>
    <details><summary class="btn btn-light btn-sm fw-semibold"><i class="fa-solid fa-plus me-1"></i> Open a war room</summary>
     <input id="wT" class="form-control mt-3 mb-2" maxlength="80" placeholder="Name, e.g. Healing for our nation">
     <textarea id="wA" class="form-control mb-2" rows="2" placeholder="What are we standing for?"></textarea>
     <select id="wM" class="form-select mb-2"><option value="3">3 minutes per prayer point</option><option value="5" selected>5 minutes per prayer point</option><option value="10">10 minutes per prayer point</option><option value="15">15 minutes per prayer point</option></select>
     <textarea id="wP" class="form-control mb-2" rows="5" placeholder="Prayer points, one per line. Add a verse after a bar:&#10;Pray for healing in our homes | Jeremiah 17:14&#10;Pray for our leaders | 1 Timothy 2:1-2"></textarea>
     <button class="btn btn-warning fw-bold" id="wGo">Open room now</button></details></div></div>
    <h6 class="text-muted fw-bold">OPEN WAR ROOMS</h6>` +
    (rs.map(r => `<a href="#/war/${r.id}" class="card p-3 mb-2 d-flex flex-row gap-3 align-items-center text-decoration-none text-dark"><div class="cicon warico"><i class="fa-solid fa-shield-halved"></i></div><div class="flex-grow-1"><div class="fw-bold">${esc(r.title)}<span class="livebadge">LIVE</span></div><div class="small text-muted">${esc(r.about || "")}</div><div class="small text-muted"><i class="fa-solid fa-hands-praying"></i> ${r.here} praying now · ${r.np} prayer points · ${r.onwatch} on watch this hour · led by ${esc(r.host)}</div></div><span class="btn btn-sm btn-mcw">Join</span></a>`).join("") || '<p class="text-muted small">No war rooms are open. Open one and invite others.</p>');
  $("#wGo").onclick = async () => { const r = await api("war", "POST", {title: $("#wT").value, about: $("#wA").value, minutes: +$("#wM").value, points: $("#wP").value}); location.hash = "#/war/" + r.id; };
}

async function warRoom(id) {
  warStop();
  let s = await api("war/" + id), off = s.now - Date.now() / 1000, last = 0, sig = {};
  const host = s.host_id === me.id, st0 = s.status;
  const audio = `https://${s.jitsi}/${s.slug}#config.prejoinPageEnabled=false&config.startAudioOnly=true&config.startWithVideoMuted=true&config.startWithAudioMuted=${host ? "false" : "true"}&userInfo.displayName=${encodeURIComponent(JSON.stringify(me.name))}`;
  $("#v-war").innerHTML = `<a href="#/war" class="small text-decoration-none d-inline-block mb-2"><i class="fa-solid fa-chevron-left"></i> All war rooms</a><div class="row g-3"><div class="col-lg-8">
    <div class="card warhero p-3 mb-3"><div class="d-flex flex-wrap gap-2 align-items-center"><div class="cicon warico"><i class="fa-solid fa-shield-halved"></i></div><div class="flex-grow-1"><h5 class="mb-0 brandfont">${esc(s.title)}${s.status === "live" ? '<span class="livebadge">LIVE</span>' : ""}</h5><div class="small opacity-75">${esc(s.about || "")}</div><div class="small opacity-75"><i class="fa-solid fa-hands-praying"></i> <span id="whr">${s.here}</span> praying now · led by ${esc(s.host)}</div></div>
      <button class="btn btn-light btn-sm" data-a="gcopy" data-link="${esc(location.origin + "/#/war/" + id)}" data-name="${esc(s.title)}"><i class="fa-solid fa-share-nodes me-1"></i>Invite</button>${host && s.status === "live" ? `<button class="btn btn-danger btn-sm" data-a="rend" data-id="${id}">Close room</button>` : ""}</div></div>
    <div id="wnow"></div>
    ${s.status === "live" ? `<div class="card p-3 mb-3"><b class="mb-2"><i class="fa-solid fa-headphones me-1"></i> Live prayer audio</b><div class="rounded-4 overflow-hidden bg-dark" style="height:260px"><iframe src="${esc(audio)}" allow="microphone; fullscreen; autoplay" title="Prayer audio"></iframe></div><div class="small text-muted mt-2">Mics start muted. Unmute to pray aloud. <a target="_blank" rel="noopener" href="${esc(audio)}">Open audio in a new tab</a></div></div>` : ""}
    <div class="card p-3 mb-3"><b class="mb-2"><i class="fa-solid fa-list-check me-1"></i> Prayer points</b><div id="wpts"></div>
      ${host ? '<details class="mt-2"><summary class="small fw-semibold">Edit prayer points</summary><textarea id="wpe" class="form-control my-2" rows="6" placeholder="One point per line. Add a verse after a bar: Pray for peace | Psalm 122:6"></textarea><button class="btn btn-mcw btn-sm" data-w="savepts">Save points</button></details>' : ""}</div></div>
    <div class="col-lg-4"><div class="card p-3"><div class="pills mb-3" id="wtabs"><button class="on" data-w="tab" data-t="chat">Chat</button><button data-w="tab" data-t="reqs">Requests</button><button data-w="tab" data-t="watch">Watch</button></div>
      <div id="wt-chat"><div id="wchat" class="lchat"></div><div class="input-group input-group-sm mt-2"><input id="wmsg" class="form-control rounded-start-pill" placeholder="Say something…" maxlength="300"><button class="btn btn-mcw" id="wsend"><i class="fa-solid fa-paper-plane"></i></button></div>
        <button class="btn btn-light btn-sm mt-2" id="wamen"><i class="fa-solid fa-hands-praying text-primary me-1"></i> Amen</button></div>
      <div id="wt-reqs" class="d-none"><textarea id="wrq" class="form-control form-control-sm mb-2" rows="2" maxlength="300" placeholder="Add a prayer request for the room…"></textarea>
        <div class="d-flex align-items-center gap-2 mb-3"><label class="small"><input type="checkbox" id="wur"> Urgent</label><button class="btn btn-mcw btn-sm ms-auto" data-w="sendreq">Add request</button></div><div id="wreqs"></div></div>
      <div id="wt-watch" class="d-none"><p class="small text-muted">Keep watch around the clock. Take an hour and pray at that time each day. Times show in your time zone.</p><div id="wwatch"></div></div></div></div></div>`;
  if (host) $("#wpe").value = s.points.map(p => p.text + (p.ref ? " | " + p.ref : "")).join("\n");

  const drawTimer = () => {
    const t = $("#tmr"); if (!t) return;
    if (!s.ends) { t.textContent = "--:--"; return; }
    const left = s.ends - (Date.now() / 1000 + off);
    t.textContent = left > 0 ? fmtT(left) : "Time. Amen"; t.classList.toggle("done", left <= 0);
    $("#tbar").style.width = Math.min(100, Math.max(0, 100 - left / s.plen * 100)) + "%";
  };
  const paintNow = () => {
    const n = s.points.length, p = s.points[s.cur - 1]; let b;
    if (s.status !== "live") b = '<div class="py-4"><i class="fa-solid fa-circle-check fa-2x mb-2"></i><h5>This war room has closed</h5></div>';
    else if (!s.cur) b = `<div class="py-4"><i class="fa-solid fa-hourglass-start fa-2x mb-2"></i><h5>${n ? "Waiting for the leader to begin" : "No prayer points yet"}</h5><div class="small opacity-75">Join the audio and stand ready.</div></div>`;
    else if (s.cur > n) b = '<div class="py-4"><i class="fa-solid fa-hands-praying fa-2x mb-2"></i><h4 class="brandfont">Amen. Every point has been prayed.</h4></div>';
    else b = `<div class="small opacity-75 fw-semibold">PRAYER POINT ${s.cur} OF ${n}</div><div class="ptnow">${esc(p.text)}</div>${p.ref ? `<span class="chip">${esc(p.ref)}</span>` : ""}<div class="tmr" id="tmr">--:--</div><div class="progress mt-2" style="height:6px"><div id="tbar" class="progress-bar bg-warning" style="width:0"></div></div>`;
    const ctl = host && s.status === "live" ? `<div class="d-flex gap-2 mt-3 flex-wrap justify-content-center"><button class="btn btn-light btn-sm" data-w="step" data-to="prev" ${s.cur ? "" : "disabled"}><i class="fa-solid fa-backward-step"></i> Previous</button><button class="btn btn-warning btn-sm fw-bold" data-w="step" data-to="next" ${s.cur > n || !n ? "disabled" : ""}>${s.cur ? (s.cur >= n ? "Finish" : "Next point") : "Begin praying"} <i class="fa-solid fa-forward-step"></i></button><button class="btn btn-light btn-sm" data-w="step" data-to="restart" ${s.cur && s.cur <= n ? "" : "disabled"}><i class="fa-solid fa-rotate-right"></i> Restart timer</button></div>` : "";
    $("#wnow").innerHTML = `<div class="card warnow p-4 mb-3 text-center">${b}${ctl}</div>`; drawTimer();
  };
  const paintPts = () => $("#wpts").innerHTML = s.points.map((p, i) => `<div class="pt ${i + 1 === s.cur ? "cur" : i + 1 < s.cur ? "past" : ""}" ${host && s.status === "live" ? `data-w="goto" data-i="${i + 1}" style="cursor:pointer"` : ""}><span class="pn">${i + 1}</span><div class="flex-grow-1">${esc(p.text)}${p.ref ? ` <span class="chip">${esc(p.ref)}</span>` : ""}</div>${i + 1 < s.cur ? '<i class="fa-solid fa-check text-success"></i>' : ""}</div>`).join("") || '<p class="small text-muted mb-0">No prayer points yet.</p>';
  const paintReqs = () => $("#wreqs").innerHTML = s.requests.map(q => `<div class="card p-2 mb-2 ${q.urgent ? "urg" : ""}"><div class="d-flex gap-2">${av(q.name, 30, q.photo)}<div class="flex-grow-1 small"><b>${esc(q.name)}</b>${q.urgent ? ' <span class="badge text-bg-danger">Urgent</span>' : ""}<div>${esc(q.body)}</div></div></div>
    <div class="d-flex gap-1 mt-1"><button class="btn btn-sm ${q.mine ? "btn-success" : "btn-light"}" data-w="wpray" data-id="${q.id}"><i class="fa-solid fa-hands-praying me-1"></i>${q.mine ? "Praying" : "I’m praying"} · ${q.n}</button>${host ? `<button class="btn btn-sm btn-light" data-w="wpoint" data-id="${q.id}" title="Add as a prayer point"><i class="fa-solid fa-bullseye"></i></button>` : ""}${q.uid === me.id || host ? `<button class="btn btn-sm btn-light" data-w="wdelreq" data-id="${q.id}" title="Remove"><i class="fa-regular fa-trash-can"></i></button>` : ""}</div></div>`).join("") || '<p class="small text-muted">No requests yet.</p>';
  const paintWatch = () => $("#wwatch").innerHTML = s.watch.slice().sort((a, b) => lm(a.hour) - lm(b.hour)).map(w => { const mine = w.users.some(u => u.id === me.id), nowH = w.hour === s.utc_hour;
    return `<div class="wrow ${nowH ? "wnow" : ""}"><div class="wt">${lbl(lm(w.hour))}${nowH ? '<span class="livebadge">NOW</span>' : ""}</div><div class="flex-grow-1 small text-truncate">${w.users.map(u => esc(u.name)).join(", ") || '<span class="text-muted">open</span>'}</div><button class="btn btn-sm ${mine ? "btn-success" : "btn-light"}" data-w="watch" data-h="${w.hour}">${mine ? "On watch" : "Take"}</button></div>`; }).join("");
  const paint = force => {
    const a = JSON.stringify([s.cur, s.ends, s.status, s.points]), b = JSON.stringify(s.requests), c = JSON.stringify([s.watch, s.utc_hour]);
    if (force || a !== sig.a) { paintNow(); paintPts(); } if (force || b !== sig.b) paintReqs(); if (force || c !== sig.c) paintWatch();
    sig = {a, b, c}; $("#whr").textContent = s.here;
  };
  const refresh = async () => { s = await api("war/" + id); off = s.now - Date.now() / 1000; if (s.status !== st0) return go(); paint(); };

  // chat (shared room chat)
  const box = $("#wchat");
  const msg = x => x.kind === "amen" ? `<div class="text-center small text-muted my-1"><i class="fa-solid fa-hands-praying text-primary"></i> ${esc(x.name)} said Amen</div>`
    : `<div class="d-flex gap-2 my-2">${av(x.name, 28, x.photo)}<div class="${x.kind === "prayer" ? "prq" : "bg-light"} rounded-4 px-3 py-1 small"><b>${esc(x.name)}</b><div>${esc(x.body)}</div></div></div>`;
  const pull = async () => {
    const first = last === 0, c = await api(`rooms/${id}/chat?after=${last}`), near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    c.msgs.forEach(x => { last = x.id; box.insertAdjacentHTML("beforeend", msg(x)); });
    if (c.msgs.length && (near || first)) box.scrollTop = box.scrollHeight;
  };
  const send = async (kind, body) => { await api(`rooms/${id}/chat`, "POST", {kind, body}); pull(); };
  $("#wsend").onclick = async () => { const v = $("#wmsg").value.trim(); if (!v) return; $("#wmsg").value = ""; await send("chat", v); };
  $("#wmsg").onkeydown = e => { if (e.key === "Enter") $("#wsend").click(); };
  $("#wamen").onclick = () => send("amen", "");

  $("#v-war").onclick = async e => {
    const t = e.target.closest("[data-w]"); if (!t) return; const d = t.dataset;
    if (d.w === "tab") { document.querySelectorAll("#wtabs button").forEach(x => x.classList.toggle("on", x === t)); ["chat", "reqs", "watch"].forEach(k => $("#wt-" + k).classList.toggle("d-none", k !== d.t)); return; }
    try {
      if (d.w === "step") await api(`war/${id}/step`, "POST", {to: d.to});
      else if (d.w === "goto") await api(`war/${id}/step`, "POST", {to: +d.i});
      else if (d.w === "wpray") await api(`war/req/${d.id}/pray`, "POST");
      else if (d.w === "wpoint") await api(`war/req/${d.id}/topoint`, "POST");
      else if (d.w === "wdelreq") await api(`war/req/${d.id}`, "DELETE");
      else if (d.w === "watch") await api(`war/${id}/watch`, "POST", {hour: +d.h});
      else if (d.w === "savepts") { await api(`war/${id}/points`, "POST", {points: $("#wpe").value}); note("Prayer points saved."); }
      else if (d.w === "sendreq") { const v = $("#wrq").value.trim(); if (!v) return; await api(`war/${id}/requests`, "POST", {body: v, urgent: $("#wur").checked}); $("#wrq").value = ""; $("#wur").checked = false; }
    } catch (_) { return; }
    await refresh();
  };
  paint(true); await pull();
  poll = setInterval(async () => { try { await refresh(); await pull(); } catch (_) {} }, 3000);
  tick = setInterval(drawTimer, 500);
}
