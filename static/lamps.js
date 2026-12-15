// ---- KOIN: colour blends, photo/video/audio posts, and Lamps (24-hour posts)
const BL = {dawn: ["#ff7e5f", "#b24592"], ocean: ["#1565c0", "#00bcd4"], royal: ["#41295a", "#6d3fd0"], grace: ["#d4508b", "#8e44ad"], ember: ["#c0392b", "#f39c12"],
  forest: ["#134e5e", "#2e8b57"], night: ["#0f2027", "#2c5364"], amethyst: ["#6d3fd0", "#ec4899"], gold: ["#b7791f", "#f2b84b"], rose: ["#be123c", "#fb7185"]};
const AUTO = {post: "amethyst", prayer: "night", testimony: "dawn"};
const parseBlend = id => BL[id] || (/^c:#[0-9a-f]{6},#[0-9a-f]{6}$/i.test(id || "") ? id.slice(2).split(",") : null);
const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const blendCss = id => { const c = parseBlend(id); return c ? `linear-gradient(135deg,${c[0]},${c[1]})` : ""; };
const blendInk = id => { const c = parseBlend(id); return c && (lum(c[0]) + lum(c[1])) / 2 > 0.62 ? "#1d1630" : "#fff"; };
const timeBlend = () => { const h = new Date().getHours(); return h < 12 ? "dawn" : h < 18 ? "ocean" : "night"; };
const LIM = {image: 8e6, video: 25e6, audio: 10e6};

function postBody(p) {
  const plain = !p.image && !p.video && !p.audio, css = p.bg && plain ? blendCss(p.bg) : "";
  const rawBody = p.body || "";
  const isDevotional = rawBody.startsWith("[[KOIN_DEVOTIONAL]]\n");
  const devotionalParts = isDevotional ? rawBody.slice("[[KOIN_DEVOTIONAL]]\n".length).split("\n\n") : [];
  // Scripture references keep "1 Corinthians 15:51-58" together but may wrap after , or ; so they can never run off the right edge.
  const refHtml = r => esc(r).replace(/ /g, "\u00a0").replace(/([,;])\u00a0/g, "$1 <wbr>");
  const devotionalHtml = isDevotional ? `<div class="koin-devotional-feed"><span class="koin-devotional-kicker"><i class="fa-solid fa-book-open"></i> Daily devotional</span><strong class="koin-devotional-title">${esc(devotionalParts[0] || "")}</strong>${devotionalParts[1] ? `<span class="koin-devotional-reference"><i class="fa-solid fa-book-bible"></i><span>${refHtml(devotionalParts[1])}</span></span>` : ""}${devotionalParts.slice(2).map(part => `<p>${esc(part)}</p>`).join("")}</div>` : "";
  const displayBody = isDevotional ? devotionalParts.join("\n\n") : rawBody;
  const longText = displayBody.length > 420;
  const bodyHtml = css
    ? `<div class="cbpost" style="background:${css};color:${blendInk(p.bg)}"><div>${rich(rawBody)}</div></div>`
    : p.body ? `<div class="feed-post-copy ${longText ? "feed-copy-collapsed" : ""}" ${longText ? `id="feed-copy-${p.id}"` : ""}>${isDevotional ? devotionalHtml : rich(rawBody)}</div>` : "";
  const more = longText && !css ? `<button type="button" class="feed-more" data-a="more" data-id="${p.id}" aria-expanded="false" aria-controls="feed-copy-${p.id}">Read more <i class="fa-solid fa-chevron-down ms-1"></i></button>` : "";
  return bodyHtml + more +
    (p.image ? `<img src="${esc(p.image)}" class="post-img rounded-4 mb-2" alt="">` : "") +
    (p.video ? `<video class="post-img rounded-4 mb-2 bg-dark" src="${esc(p.video)}" controls playsinline preload="metadata"></video>` : "") +
    (p.audio ? `<div class="audcard mb-2"><i class="fa-solid fa-music"></i><audio src="${esc(p.audio)}" controls preload="none"></audio></div>` : "");
}

// colour-blend picker (used by the post box and the Lamp maker)
function blendBar(el, get, set) {
  const sel = get(), cur = parseBlend(sel) || BL.royal;
  el.innerHTML = `<button type="button" class="sw ${!sel ? "on" : ""}" data-b="" title="Plain">Aa</button><button type="button" class="sw ${sel === "auto" ? "on" : ""}" data-b="auto" title="Auto blend"><i class="fa-solid fa-wand-magic-sparkles"></i></button>` +
    Object.entries(BL).map(([k, c]) => `<button type="button" class="sw ${sel === k ? "on" : ""}" data-b="${k}" style="background:linear-gradient(135deg,${c[0]},${c[1]})" title="${k}"></button>`).join("") +
    `<span class="custom" title="Make your own blend"><i class="fa-solid fa-palette"></i><input type="color" data-c="0" value="${cur[0]}"><input type="color" data-c="1" value="${cur[1]}"></span>`;
  el.onclick = e => { const b = e.target.closest("[data-b]"); if (b) { set(b.dataset.b); blendBar(el, get, set); } };
  el.oninput = e => { if (e.target.dataset.c !== undefined) { const v = [...el.querySelectorAll("[data-c]")].map(i => i.value); set("c:" + v[0] + "," + v[1]); } };
}

// ---- media helpers
function checkDur(file, max, cb) {
  const el = document.createElement(file.type.startsWith("video") ? "video" : "audio"); el.preload = "metadata";
  el.onloadedmetadata = () => { URL.revokeObjectURL(el.src); cb(!isFinite(el.duration) || el.duration <= max + 0.5); };
  el.onerror = () => cb(true); el.src = URL.createObjectURL(file);
}
function validFile(type, file, cb) {
  if (file.size > LIM[type]) return note(`That ${type} is too large (maximum ${LIM[type] / 1e6} MB).`);
  if (type === "video") return checkDur(file, 30, ok => ok ? cb() : note("Videos can be 30 seconds at most. Please trim it and try again."));
  if (type === "audio") return checkDur(file, 180, ok => ok ? cb() : note("Audio can be 3 minutes at most."));
  cb();
}
let rec = null;
async function recordAudio(btn, onFile, maxSec) {
  if (rec) { rec.stop(); return; }
  if (typeof MediaRecorder === "undefined") return note("Recording isn’t supported in this browser. Upload an audio file instead.");
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); } catch (_) { return note("Allow microphone access to record."); }
  const mt = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
  const mr = new MediaRecorder(stream, mt ? {mimeType: mt} : {}), chunks = [], label = btn.innerHTML; let n = 0, t;
  const show = () => btn.innerHTML = `<i class="fa-solid fa-stop me-1"></i> Stop · ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  mr.ondataavailable = e => chunks.push(e.data);
  mr.onstop = () => { clearInterval(t); stream.getTracks().forEach(x => x.stop()); btn.innerHTML = label; btn.classList.remove("rec"); rec = null;
    const type = mr.mimeType || mt || "audio/webm"; onFile(new File(chunks, "recording." + (type.includes("mp4") ? "m4a" : "webm"), {type})); };
  mr.start(); rec = mr; btn.classList.add("rec"); show();
  t = setInterval(() => { n++; show(); if (n >= maxSec) mr.stop(); }, 1000);
}

// ---- post box: media + colour blends
let cm = {type: null, file: null}, cbg = "";
function paintPrev() {
  const p = $("#cprev"); if (!cm.file) { p.innerHTML = ""; return; }
  const u = URL.createObjectURL(cm.file);
  p.innerHTML = `<div class="position-relative d-inline-block mw-100 mb-2">${cm.type === "image" ? `<img src="${u}" class="rounded-4" style="max-height:220px;max-width:100%">` : cm.type === "video" ? `<video src="${u}" class="rounded-4" style="max-height:240px;max-width:100%" controls playsinline></video>` : `<audio src="${u}" controls></audio>`}<button class="btn btn-sm btn-dark rounded-circle position-absolute top-0 end-0 m-1" id="cclear" type="button"><i class="fa-solid fa-xmark"></i></button></div>`;
  $("#cclear").onclick = () => setMedia(null, null);
}
function setMedia(type, file) { cm = file ? {type, file} : {type: null, file: null}; paintPrev(); syncBlend(); }
let blOpen = false;
function syncBlend() {
  const ta = $("#ptext"), ok = !cm.file && ta.value.length <= 220, id = ok ? (cbg === "auto" ? AUTO[ckind] : cbg) : "";
  $("#bltoggle").classList.toggle("d-none", !ok); $("#bltoggle").classList.toggle("on", !!id);
  $("#blends").classList.toggle("d-none", !(ok && blOpen));
  ta.style.background = id ? blendCss(id) : ""; ta.style.color = id ? blendInk(id) : ""; ta.classList.toggle("cbta", !!id);
  if (ok && blOpen && !$("#blends").childElementCount) blendBar($("#blends"), () => cbg, v => { cbg = v; syncBlend(); });
}
const pick = (sel, type) => $(sel).onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) validFile(type, f, () => setMedia(type, f)); };
pick("#pimg", "image"); pick("#pvid", "video"); pick("#paud", "audio");
$("#prec").onclick = () => recordAudio($("#prec"), f => setMedia("audio", f), 180);
$("#ptext").addEventListener("input", syncBlend);
$("#bltoggle").onclick = () => { blOpen = !blOpen; syncBlend(); };
const KL = {post: ["fa-pen", "Post"], prayer: ["fa-hands-praying", "Prayer"], testimony: ["fa-star", "Testimony"]};
$("#kinds").addEventListener("click", () => { const k = KL[ckind]; $("#kindlbl").innerHTML = `<i class="fa-solid ${k[0]}"></i><span class="d-none d-sm-inline"> ${k[1]}</span>`; });
$("#kinds").addEventListener("click", () => setTimeout(syncBlend, 0));
$("#ppost").onclick = async () => {
  if (!me.id) return;
  const body = $("#ptext").value.trim(), fd = new FormData();
  fd.append("body", body); fd.append("kind", ckind); fd.append("urgent", $("#purg").checked ? 1 : 0); fd.append("anon", $("#panon").checked ? 1 : 0);
  if (curGroup) fd.append("group", curGroup.id); if (curCommunity) fd.append("community", curCommunity.id);
  if (cm.file) fd.append(cm.type, cm.file); else if (cbg && body.length <= 220) fd.append("bg", cbg === "auto" ? AUTO[ckind] : cbg);
  $("#ppost").disabled = true;
  const r = await fetch("/api/posts", {method: "POST", body: fd}), j = await r.json().catch(() => ({}));
  $("#ppost").disabled = false;
  if (!r.ok) return note(j.error || "Could not post");
  $("#ptext").value = ""; cbg = ""; blOpen = false; $("#blends").innerHTML = ""; setMedia(null, null); loadFeed();
};
syncBlend();

// ---- Lamps: the tray
let LG = [], vg = 0, vi = 0, vt = null, vel = null, vdone = false, vT0 = 0, vDur = 6000, vPaused = false, vPauseAt = 0;
async function lampsLoad(show) {
  const box = $("#lamps"); box.classList.toggle("d-none", !show); if (!show) return;
  LG = await api("lamps");
  box.innerHTML = `<div class="card p-3"><div class="lamprow"><button class="lamp" data-l="new"><span class="lring"><span class="lplus">${av(me.name, 58, me.photo)}<i class="fa-solid fa-plus"></i></span></span><small>New Lamp</small></button>` +
    LG.map((g, i) => `<button class="lamp" data-l="open" data-i="${i}"><span class="lring ${g.unseen ? "unseen" : ""}">${av(g.name, 58, g.photo)}</span><small>${g.uid === me.id ? "Your Lamp" : esc(g.name.split(" ")[0])}</small></button>`).join("") + `</div></div>`;
}
$("#lamps").onclick = e => { const b = e.target.closest("[data-l]"); if (!b) return; b.dataset.l === "new" ? lampMaker() : openLamps(+b.dataset.i); };

// ---- Lamps: the viewer
document.body.insertAdjacentHTML("beforeend", `<div id="lampView" class="d-none"><div class="vbg" id="vbg"></div><div class="vwrap"><div class="vbars" id="vbars"></div>
  <div class="vhead"><span id="vav"></span><div class="flex-grow-1"><b id="vname"></b><div class="small opacity-75" id="vtime"></div></div><button class="vbtn" id="vflag" title="Report"><i class="fa-regular fa-flag"></i></button><button class="vbtn" id="vdel" title="Delete"><i class="fa-regular fa-trash-can"></i></button><button class="vbtn" id="vx" title="Close"><i class="fa-solid fa-xmark"></i></button></div>
  <div class="vstage" id="vstage"></div><div class="vzone l" id="vprev"></div><div class="vzone r" id="vnext"></div><div class="vfoot" id="vfoot"></div></div></div>`);
function imgBlend(img) {
  try { const c = document.createElement("canvas"); c.width = c.height = 2; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 2, 2); const d = x.getImageData(0, 0, 2, 2).data;
    const avg = (a, b) => [0, 1, 2].map(i => Math.round((d[a * 4 + i] + d[b * 4 + i]) / 2 * 0.6)).join(",");
    return `linear-gradient(180deg,rgb(${avg(0, 1)}),rgb(${avg(2, 3)}))`; } catch (_) { return "#111"; }
}
function openLamps(i) { vg = i; vi = Math.max(0, LG[i].lamps.findIndex(l => !l.seen)); $("#lampView").classList.remove("d-none"); document.body.style.overflow = "hidden"; showLamp(); }
function closeLamps() { clearInterval(vt); if (vel) { vel.pause(); vel = null; } $("#lampView").classList.add("d-none"); document.body.style.overflow = ""; lampsLoad(true); }
function nextLamp() { if (vdone) return; vdone = true; if (vi < LG[vg].lamps.length - 1) { vi++; showLamp(); } else if (vg < LG.length - 1) { vg++; vi = Math.max(0, LG[vg].lamps.findIndex(l => !l.seen)); showLamp(); } else closeLamps(); }
function prevLamp() { if (vi > 0) vi--; else if (vg > 0) { vg--; vi = 0; } showLamp(); }
function showLamp() {
  clearInterval(vt); if (vel) { vel.pause(); vel = null; } vdone = false; vPaused = false;
  const g = LG[vg], l = g.lamps[vi], own = g.uid === me.id, st = $("#vstage"), a = ago(l.created);
  $("#vbars").innerHTML = g.lamps.map((_, i) => `<span><i style="width:${i < vi ? 100 : 0}%"></i></span>`).join("");
  $("#vav").innerHTML = av(g.name, 38, g.photo); $("#vname").textContent = g.name; $("#vtime").textContent = a === "just now" ? a : a + " ago"; $("#vdel").classList.toggle("d-none", !own); $("#vflag").classList.toggle("d-none", own);
  const bgId = l.bg && l.bg !== "auto" ? l.bg : (l.kind === "text" || l.kind === "audio" ? "royal" : "");
  $("#vbg").style.background = bgId ? blendCss(bgId) : "#111";
  let html = "", dur = 6000;
  if (l.kind === "text") { html = `<div class="vtext" style="color:${blendInk(bgId)}">${esc(l.body)}</div>`; dur = Math.min(12000, 4000 + l.body.length * 60); }
  else if (l.kind === "image") html = `<img id="vimg" src="${esc(l.media)}" alt="">`;
  else if (l.kind === "video") html = `<video id="vmed" src="${esc(l.media)}" playsinline autoplay></video>`;
  else html = `<div class="vaud"><i class="fa-solid fa-music"></i><div class="eq"><i></i><i></i><i></i><i></i><i></i></div></div><audio id="vmed" src="${esc(l.media)}" autoplay></audio>`;
  if (l.body && l.kind !== "text") html += `<div class="vcap">${esc(l.body)}</div>`;
  st.innerHTML = html;
  const im = $("#vimg"); if (im && l.bg === "auto") im.onload = () => { $("#vbg").style.background = imgBlend(im); };
  vel = $("#vmed"); vT0 = Date.now(); vDur = dur;
  if (vel) { vel.onended = nextLamp; vel.onerror = () => setTimeout(nextLamp, 1500); const p = vel.play(); if (p && p.catch) p.catch(() => note("Tap the screen to play.")); }
  vt = setInterval(() => {
    if (vPaused || vdone) return;
    const p = vel ? (vel.duration && isFinite(vel.duration) ? vel.currentTime / vel.duration : 0) : (Date.now() - vT0) / vDur, bar = $("#vbars").children[vi];
    if (bar) bar.firstChild.style.width = Math.min(100, p * 100) + "%"; if (p >= 1) nextLamp();
  }, 100);
  $("#vfoot").innerHTML = own
    ? `<div id="vpanel"></div><button class="vbtn wide" id="vviews"><i class="fa-regular fa-eye me-1"></i> ${l.views} ${l.views === 1 ? "view" : "views"} · <i class="fa-solid fa-hands-praying"></i> ${l.amens}</button>`
    : `<div class="d-flex gap-2 align-items-center"><input id="vreply" class="form-control rounded-pill" placeholder="Reply to ${esc(g.name.split(" ")[0])}…" maxlength="500"><button class="vbtn ${l.amen ? "on" : ""}" id="vamen" title="Amen"><i class="fa-solid fa-hands-praying"></i></button><button class="vbtn" id="vsend" title="Send"><i class="fa-solid fa-paper-plane"></i></button></div>`;
  if (!l.seen) { l.seen = 1; api("lamps/" + l.id + "/view", "POST").catch(() => {}); }
  const inp = $("#vreply");
  if (inp) {
    inp.onfocus = () => { vPaused = true; vPauseAt = Date.now(); if (vel) vel.pause(); };
    inp.onblur = () => { vT0 += Date.now() - vPauseAt; vPaused = false; if (vel) vel.play().catch(() => {}); };
    const send = async () => { const v = inp.value.trim(); if (!v) return; inp.value = ""; await api("lamps/" + l.id + "/reply", "POST", {body: v}); note("Reply sent."); };
    inp.onkeydown = e => { if (e.key === "Enter") send(); }; $("#vsend").onclick = send;
    $("#vamen").onclick = async () => { await api("lamps/" + l.id + "/amen", "POST"); l.amen = l.amen ? 0 : 1; $("#vamen").classList.toggle("on", !!l.amen); };
  } else $("#vviews").onclick = async () => {
    vPaused = true; vPauseAt = Date.now(); const ps = await api("lamps/" + l.id + "/viewers");
    $("#vpanel").innerHTML = `<div class="vpanel">${ps.map(p => `<div class="d-flex gap-2 align-items-center mb-1">${av(p.name, 26, p.photo)}${esc(p.name)}</div>`).join("") || "No one has viewed this yet."}</div>`;
  };
}
$("#vflag").onclick = () => { const g = LG[vg]; vPaused = true; vPauseAt = Date.now(); if (vel) vel.pause();
  $("#reportModal").addEventListener("hidden.bs.modal", () => { if (vPaused) { vT0 += Date.now() - vPauseAt; vPaused = false; if (vel) vel.play().catch(() => {}); } }, {once: true});
  openReport("lamp", g.lamps[vi].id, g.uid, g.name); };
$("#vx").onclick = closeLamps; $("#vnext").onclick = nextLamp; $("#vprev").onclick = prevLamp;
$("#vdel").onclick = async () => {
  if (!confirm("Delete this Lamp?")) return; const g = LG[vg], l = g.lamps[vi]; await api("lamps/" + l.id, "DELETE");
  g.lamps.splice(vi, 1); if (!g.lamps.length) { LG.splice(vg, 1); if (!LG.length) return closeLamps(); vg = Math.min(vg, LG.length - 1); vi = 0; } else vi = Math.min(vi, g.lamps.length - 1);
  vdone = false; showLamp();
};
addEventListener("keydown", e => { if ($("#lampView").classList.contains("d-none")) return; if (e.key === "Escape") closeLamps(); if (e.key === "ArrowRight") nextLamp(); if (e.key === "ArrowLeft") prevLamp(); });

// ---- Lamps: the maker
document.body.insertAdjacentHTML("beforeend", `<div class="modal fade" id="lampModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-fullscreen-sm-down"><div class="modal-content p-3" id="lampForm"></div></div></div>`);
let ld = {kind: "text", file: null, bg: "auto", vis: "friends", body: ""};
function lampMaker() { ld = {kind: "text", file: null, bg: "auto", vis: "friends", body: ""}; lampForm(); bootstrap.Modal.getOrCreateInstance($("#lampModal")).show(); }
function lampForm() {
  const k = ld.kind, tabs = [["text", "fa-font", "Text"], ["image", "fa-image", "Photo"], ["video", "fa-video", "Video"], ["audio", "fa-music", "Audio"]];
  const u = ld.file ? URL.createObjectURL(ld.file) : "";
  const prev = !ld.file ? "" : k === "image" ? `<img src="${u}" class="rounded-4 mb-2" style="max-height:200px;max-width:100%">` : k === "video" ? `<video src="${u}" class="rounded-4 mb-2" style="max-height:220px;max-width:100%" controls playsinline></video>` : `<audio src="${u}" controls class="mb-2"></audio>`;
  const pickers = k === "image" ? `<label class="btn btn-light"><i class="fa-regular fa-image text-success me-1"></i>Choose photo<input type="file" id="lfile" accept="image/*" hidden></label>`
    : k === "video" ? `<label class="btn btn-light"><i class="fa-solid fa-video text-danger me-1"></i>Choose video (30 sec max)<input type="file" id="lfile" accept="video/*" hidden></label>`
    : k === "audio" ? `<label class="btn btn-light"><i class="fa-solid fa-music text-primary me-1"></i>Upload audio<input type="file" id="lfile" accept="audio/*" hidden></label> <button type="button" class="btn btn-light" id="lrec"><i class="fa-solid fa-microphone text-danger me-1"></i>Record</button>` : "";
  const id = ld.bg === "auto" ? (k === "text" || k === "audio" ? timeBlend() : "") : ld.bg;
  $("#lampForm").innerHTML = `<div class="d-flex align-items-center mb-2"><h5 class="brandfont mb-0"><i class="fa-solid fa-fire-flame-curved text-warning me-2"></i>Light a Lamp</h5><button class="btn-close ms-auto" data-bs-dismiss="modal"></button></div>
    <div class="small text-muted mb-2">A Lamp shines for 24 hours, then goes out.</div>
    <div class="pills mb-3" id="lt">${tabs.map(([t, i, n]) => `<button type="button" class="${t === k ? "on" : ""}" data-t="${t}"><i class="fa-solid ${i}"></i> ${n}</button>`).join("")}</div>
    ${k === "text" ? `<textarea id="lbody" class="form-control lbig mb-2" maxlength="200" rows="4" placeholder="Share a thought, a verse or a praise…" style="${id ? `background:${blendCss(id)};color:${blendInk(id)}` : ""}">${esc(ld.body)}</textarea>`
      : `<div class="mb-2">${pickers}</div>${prev}<input id="lbody" class="form-control mb-2" maxlength="200" placeholder="Add a caption (optional)" value="${esc(ld.body)}">`}
    <div class="small text-muted mb-1">Colour blend${k === "image" ? " (Auto matches your photo)" : ""}</div><div class="blends mb-3" id="lbl"></div>
    <div class="d-flex gap-2"><select id="lvis" class="form-select"><option value="friends" ${ld.vis === "friends" ? "selected" : ""}>Friends &amp; followers</option><option value="public" ${ld.vis === "public" ? "selected" : ""}>Everyone</option></select><button class="btn btn-mcw px-4" id="lgo" type="button">Share</button></div>`;
  blendBar($("#lbl"), () => ld.bg, v => { ld.bg = v; ld.body = $("#lbody").value; if (k === "text") { const i2 = v === "auto" ? timeBlend() : v, ta = $("#lbody"); ta.style.background = i2 ? blendCss(i2) : ""; ta.style.color = i2 ? blendInk(i2) : ""; } });
  const keep = () => { ld.body = $("#lbody").value; ld.vis = $("#lvis").value; };
  $("#lt").onclick = e => { const b = e.target.closest("button"); if (!b) return; keep(); ld.kind = b.dataset.t; ld.file = null; lampForm(); };
  if ($("#lfile")) $("#lfile").onchange = e => { const f = e.target.files[0]; if (f) validFile(k, f, () => { keep(); ld.file = f; lampForm(); }); };
  if ($("#lrec")) $("#lrec").onclick = () => recordAudio($("#lrec"), f => { keep(); ld.file = f; lampForm(); }, 60);
  $("#lgo").onclick = async () => {
    keep(); if (k !== "text" && !ld.file) return note("Choose a file first.");
    const fd = new FormData(); fd.append("kind", k); fd.append("body", ld.body); fd.append("vis", ld.vis);
    const bg = ld.bg === "auto" ? (k === "image" ? "auto" : k === "video" ? "night" : timeBlend()) : (ld.bg || (k === "text" ? "royal" : ""));
    if (bg) fd.append("bg", bg); if (ld.file) fd.append("media", ld.file);
    $("#lgo").disabled = true; const r = await fetch("/api/lamps", {method: "POST", body: fd}), j = await r.json().catch(() => ({})); $("#lgo").disabled = false;
    if (!r.ok) return note(j.error || "Could not share your Lamp");
    bootstrap.Modal.getOrCreateInstance($("#lampModal")).hide(); lampsLoad(true);
  };
}
