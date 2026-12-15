let me = {id: null}, curGroup = null, curCommunity = null, scope = "all", kindF = "", ckind = "post", poll = null, pos = null, ccoord = {};
const KIND = {post: '<i class="fa-solid fa-pen"></i> Post', prayer: '<i class="fa-solid fa-hands-praying"></i> Prayer request', testimony: '<i class="fa-solid fa-star"></i> Testimony'};
const av = (n, s = 40, ph) => ph ? `<img class="av" src="${esc(ph)}" style="width:${s}px;height:${s}px" alt="">`
  : `<span class="av" style="width:${s}px;height:${s}px;font-size:${s / 2.5}px;background:hsl(${[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} 45% 42%)">${esc(n.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase())}</span>`;
const ago = t => { const m = Math.floor((Date.now() - new Date(t.replace(" ", "T") + "Z")) / 6e4); return m < 1 ? "just now" : m < 60 ? m + "m" : m < 1440 ? Math.floor(m / 60) + "h" : Math.floor(m / 1440) + "d"; };
const needLogin = '<div class="card p-4 text-center">Please log in to use this.</div>';
const km = (a, b, c, d) => { const r = x => x * Math.PI / 180, h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const mapQ = c => c.lat != null && c.lng != null ? `${c.lat},${c.lng}` : [c.name, c.address, c.city].filter(Boolean).join(", ");
const safeUrl = u => /^https?:\/\//i.test(u) ? u : "";

// ---- auth page
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("on", x === b));
  $("#lf").classList.toggle("d-none", b.dataset.tab !== "lf"); $("#rf").classList.toggle("d-none", b.dataset.tab !== "rf");
});
document.querySelectorAll("[data-eye]").forEach(b => b.onclick = () => { const i = $("#" + b.dataset.eye); i.type = i.type === "password" ? "text" : "password"; });
$("#rphoto").onchange = e => { const f = e.target.files[0]; if (!f) return; $("#rprev").src = URL.createObjectURL(f); $("#rprev").classList.remove("d-none"); };
$("#rp").oninput = e => { const v = e.target.value, sc = (v.length >= 8) + (/[A-Z]/.test(v)) + (/\d/.test(v)) + (/[^A-Za-z0-9]/.test(v)); $("#pwb").style.width = sc * 25 + "%"; $("#pwb").style.background = ["#ef4444", "#ef4444", "#f59e0b", "#84cc16", "#22c55e"][sc]; };
// instant feedback: disable the button and show progress while the server answers (returns an undo function)
const busy = (b, html) => { if (!b || b.disabled) return null; const old = b.innerHTML; b.disabled = true; b.innerHTML = html || '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span>'; return () => { b.disabled = false; b.innerHTML = old; }; };
async function authReq(url, body, errEl, label) {
  const btn = $(errEl).closest("form").querySelector("button:not([type=button])"), undo = busy(btn, `<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>${label}`);
  if (!undo) return false;
  try {
    const r = await fetch(url, {method: "POST", body, headers: body instanceof FormData ? {} : {"Content-Type": "application/json"}});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { $(errEl).textContent = j.error || "Something went wrong"; undo(); return false; }
    who().catch(() => {}); go(); return true;
  } catch (_) { $(errEl).textContent = "Network problem. Please try again."; undo(); return false; }
}
$("#lf").onsubmit = e => { e.preventDefault(); $("#aerr1").textContent = ""; authReq("/api/login", JSON.stringify({email: $("#le").value, password: $("#lp").value}), "#aerr1", "Signing in…"); };
$("#rf").onsubmit = e => {
  e.preventDefault(); const er = $("#aerr2"); er.textContent = "";
  if ($("#rp").value !== $("#rp2").value) return er.textContent = "Passwords do not match";
  if (!$("#rt").checked) return er.textContent = "Please accept the community promise";
  const fd = new FormData(); fd.append("name", $("#rn").value); fd.append("email", $("#re").value); fd.append("city", $("#rc").value); fd.append("password", $("#rp").value); fd.append("terms", "1");
  if ($("#rphoto").files[0]) fd.append("photo", $("#rphoto").files[0]);
  authReq("/api/register", fd, "#aerr2", "Creating your account…");
};

// ---- shell
const badge = (id, n) => { $(id).textContent = n; $(id).classList.toggle("d-none", !n); };
async function who() {
  me = await api("me"); document.body.classList.toggle("authed", !!me.id);
  if (!me.id) return;
  $("#umenu").innerHTML = av(me.name, 34, me.photo); $("#myprof").href = "#/profile/" + me.id; $("#cav").innerHTML = av(me.name, 42, me.photo);
  badge("#bm", me.msgs); badge("#ba", me.alerts); badge("#bf", me.reqs); badge("#bf2", me.reqs); badge("#ba2", me.alerts); if (window.safetyInit) safetyInit(); if (window.presenceTick) presenceTick();
  $("#left").innerHTML = `<div class="lcover"></div><div class="p-3 pt-0"><a href="#/profile/${me.id}" class="d-block text-center text-decoration-none text-dark mb-2"><div class="pav d-inline-block rounded-circle">${av(me.name, 76, me.photo)}</div><div class="fw-bold mt-1">${esc(me.name)}</div></a>
    <div class="lmenu"><a href="#/feed"><i class="fa-solid fa-house"></i> Home</a><a href="#/profile/${me.id}"><i class="fa-regular fa-user"></i> My profile</a><a href="#/friends"><i class="fa-solid fa-user-group"></i> Friends</a><a href="#/groups"><i class="fa-solid fa-users"></i> Groups</a><a href="#/bible"><i class="fa-solid fa-book-bible"></i> Bible</a><a href="#/churches"><i class="fa-solid fa-church"></i> Churches</a><a href="#/live"><i class="fa-solid fa-video"></i> Live fellowship</a><a href="#/war"><i class="fa-solid fa-shield-halved"></i> War room</a><a href="#/messages"><i class="fa-solid fa-comment-dots"></i> Messages</a><a href="#/settings"><i class="fa-solid fa-gear"></i> Settings &amp; privacy</a></div></div>`;
  if (window.trendLoad) trendLoad();
  const ps = await api("people");
  $("#ppl").innerHTML = ps.map(p => `<div class="d-flex gap-2 align-items-center mt-3">${av(p.name, 38, p.photo)}<a class="text-decoration-none text-dark flex-grow-1 small fw-semibold" href="#/profile/${p.id}">${esc(p.name)}<div class="text-muted fw-normal">${esc(p.city || "")}</div></a><button class="btn btn-sm btn-light" data-a="fadd" data-id="${p.id}" title="Add friend"><i class="fa-solid fa-user-plus"></i></button></div>`).join("") || '<div class="small text-muted mt-2">No suggestions yet.</div>';
}

// ---- nested comments
const openSet = new Set();
function cnode(c, kids, depth, pid) {
  const rs = kids[c.id] || [], open = openSet.has("c" + c.id), lk = "class=\"text-muted fw-semibold text-decoration-none\"";
  return `<div class="mt-2 ${depth && depth < 3 ? "rep" : ""}"><div class="d-flex gap-2">${av(c.name, depth ? 26 : 30, c.photo)}<div class="flex-grow-1">
    <div class="bg-light rounded-4 px-3 py-1 small"><b>${esc(c.name)}</b> ${rich(c.body)}</div>
    <div class="small ps-2"><a href="#" ${lk} data-a="reply" data-id="${c.id}">Reply</a>${rs.length ? ` · <a href="#" ${lk} data-a="toggle" data-id="c${c.id}">${open ? "Hide" : "View"} ${rs.length} ${rs.length > 1 ? "replies" : "reply"}</a>` : ""}${c.own ? ` · <a href="#" class="text-muted text-decoration-none" data-a="delc" data-id="${c.id}">Delete</a>` : ` · <a href="#" class="text-muted text-decoration-none" data-s="report" data-k="comment" data-id="${c.id}" data-u="${c.uid}" data-n="${esc(c.name)}">Report</a>`}</div>
    <div class="input-group input-group-sm mt-1 d-none" id="rb${c.id}"><input class="form-control rounded-start-pill cin" id="r${c.id}" placeholder="Reply to ${esc(c.name)}…"><button class="btn btn-light rounded-end-pill" data-a="rp" data-id="${c.id}" data-pid="${pid}"><i class="fa-solid fa-paper-plane"></i></button></div>
  </div></div>${open ? rs.map(r => cnode(r, kids, depth + 1, pid)).join("") : ""}</div>`;
}
function thread(p, full) {
  const kids = {}, top = [];
  p.comments.forEach(c => c.parent ? (kids[c.parent] = kids[c.parent] || []).push(c) : top.push(c));
  const shown = full ? top : top.slice(-2);
  return (!full && top.length > 2 ? `<a href="#/post/${p.id}" class="viewall">View all ${p.comments.length} comments</a>` : "") + shown.map(c => cnode(c, kids, 0, p.id)).join("");
}

// ---- posts
const post = (p, full) => `<div class="card p-3 mb-3 ${(p.body || "").startsWith("[[KOIN_DEVOTIONAL]]") ? "post-devotional" : ""}" data-post-card="${p.id}" data-body="${esc(p.body)}">
  <div class="d-flex gap-2 align-items-center">${av(p.name, 42, p.photo)}<div>${p.uid ? `<a href="#/profile/${p.uid}" class="fw-semibold text-decoration-none text-dark">${esc(p.name)}</a>` : `<b>Anonymous</b>`}${p.cgrp ? ` <small class="text-muted"><i class="fa-solid fa-caret-right"></i> <a href="#/g/${p.cid}" class="text-decoration-none">${esc(p.cgrp)}</a></small>` : ""}${p.grp ? ` <small class="text-muted"><i class="fa-solid fa-caret-right"></i> <a href="#/group/${p.gid}" class="text-decoration-none">${esc(p.grp)}</a></small>` : ""}
    <div class="small text-muted"><a href="#/post/${p.id}" class="text-muted text-decoration-none">${ago(p.created)}</a> · ${KIND[p.kind]}${p.urgent ? ' · <span class="text-danger fw-bold"><i class="fa-solid fa-circle-exclamation"></i> Urgent</span>' : ""}</div></div>
    <div class="dropdown ms-auto"><button class="btn btn-sm text-muted" data-bs-toggle="dropdown" aria-label="More"><i class="fa-solid fa-ellipsis"></i></button><ul class="dropdown-menu dropdown-menu-end">${p.own ? `<li><button class="dropdown-item" data-a="edit" data-id="${p.id}" data-body="${esc(p.body)}"><i class="fa-regular fa-pen-to-square me-2"></i>Edit post</button></li><li><hr class="dropdown-divider"></li><li><button class="dropdown-item text-danger" data-a="del" data-id="${p.id}"><i class="fa-regular fa-trash-can me-2"></i>Delete post</button></li>` : `<li><button class="dropdown-item" data-s="report" data-k="post" data-id="${p.id}" data-u="${p.uid || 0}" data-n="${esc(p.name)}"><i class="fa-regular fa-flag me-2"></i>Report post</button></li>${p.uid ? `<li><button class="dropdown-item" data-s="mute" data-id="${p.uid}"><i class="fa-regular fa-bell-slash me-2"></i>Mute ${esc(p.name)}</button></li><li><button class="dropdown-item text-danger" data-s="block" data-id="${p.uid}" data-n="${esc(p.name)}"><i class="fa-solid fa-ban me-2"></i>Block ${esc(p.name)}</button></li>` : ""}`}</ul></div></div>
  ${postBody(p)}
  <div class="postcount"><span><i class="fa-regular fa-thumbs-up"></i> ${p.likes}${p.kind === "prayer" ? ` · <i class="fa-solid fa-dove"></i> ${p.praying} praying` : ""}</span>${full ? `<span>${p.comments.length} comment${p.comments.length === 1 ? "" : "s"}</span>` : `<a href="#/post/${p.id}">${p.comments.length} comment${p.comments.length === 1 ? "" : "s"}</a>`}</div>
  <div class="postacts">
    <button class="act ${p.liked ? "on" : ""}" data-a="like" data-id="${p.id}"><i class="fa-${p.liked ? "solid" : "regular"} fa-thumbs-up"></i> Like</button>
    <button class="act" data-a="cmopen" data-id="${p.id}"><i class="fa-regular fa-comment"></i> Comment</button>
    ${p.kind === "prayer" ? `<button class="act ${p.mine ? "ok" : ""}" data-a="pray" data-id="${p.id}"><i class="fa-solid fa-dove"></i> ${p.mine ? "Praying" : "I’ll pray"}</button>` : ""}
    <button class="act" data-a="share" data-txt="${esc(p.body)}"><i class="fa-solid fa-share-nodes"></i> Share</button></div>
  <div class="cthread">${thread(p, full)}</div>
  <div class="cform ${full || openSet.has("f" + p.id) ? "" : "d-none"}" id="cf${p.id}">${av(me.name, 32, me.photo)}<div class="input-group input-group-sm"><input class="form-control rounded-start-pill cin" id="c${p.id}" placeholder="Write a comment…" autocomplete="off"><button class="btn btn-light rounded-end-pill" data-a="cm" data-id="${p.id}" aria-label="Send comment"><i class="fa-solid fa-paper-plane"></i></button></div></div></div>`;
const render = async (sel, qs) => { const ps = await api("feed?" + qs); $(sel).innerHTML = ps.map(p => post(p, String(qs || "").startsWith("post="))).join("") || '<p class="text-muted text-center py-4"><i class="fa-regular fa-comments fa-2x d-block mb-2"></i>Nothing here yet. Be the first to share.</p>'; };
const loadFeed = () => { const q = new URLSearchParams({scope, kind: kindF}); if (curGroup) q.set("group", curGroup.id); if (curCommunity) q.set("community", curCommunity.id); if (window.lampsLoad) lampsLoad(!curGroup && !curCommunity); return render("#feed", q); };
$("#kinds").onclick = e => { const b = e.target.closest("button"); if (!b) return; ckind = b.dataset.k; document.querySelectorAll("#kinds button").forEach(x => x.classList.toggle("on", x === b)); $("#popts").classList.toggle("d-none", ckind !== "prayer"); $("#ptext").placeholder = {post: "What’s on your heart?", prayer: "How can we pray for you?", testimony: "Share what God has done…"}[ckind]; };
$("#ftabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; scope = b.dataset.s || "all"; kindF = b.dataset.k || ""; document.querySelectorAll("#ftabs button").forEach(x => x.classList.toggle("on", x === b)); loadFeed(); };
$("#ppost").onclick = async () => {
  const fd = new FormData(); fd.append("body", $("#ptext").value); fd.append("kind", ckind);
  fd.append("urgent", $("#purg").checked ? 1 : 0); fd.append("anon", $("#panon").checked ? 1 : 0);
  if (curGroup) fd.append("group", curGroup.id); if (curCommunity) fd.append("community", curCommunity.id); if ($("#pimg").files[0]) fd.append("image", $("#pimg").files[0]);
  const r = await fetch("/api/posts", {method: "POST", body: fd}), j = await r.json().catch(() => ({}));
  if (!r.ok) return note(j.error || "Could not post");
  $("#ptext").value = ""; $("#pimg").value = ""; loadFeed();
};

// ---- post editor
if (!document.getElementById("postEditModal")) document.body.insertAdjacentHTML("beforeend", `
<div class="modal fade" id="postEditModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><div class="modal-content border-0 rounded-4 shadow"><div class="modal-header border-0"><div><h5 class="modal-title fw-bold">Edit your post</h5><div class="small text-muted">Update what you shared with the KOIN community.</div></div><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div><div class="modal-body pt-0"><textarea id="postEditBody" class="form-control rounded-3" rows="7" maxlength="12000" placeholder="Write your post..."></textarea><div id="postEditError" class="small text-danger mt-2"></div></div><div class="modal-footer border-0"><button type="button" class="btn btn-light rounded-pill px-3" data-bs-dismiss="modal">Cancel</button><button type="button" class="btn btn-primary rounded-pill px-4" id="postEditSave"><i class="fa-regular fa-floppy-disk me-1"></i> Save changes</button></div></div></div></div>`);
let editingPostId = null;
function openPostEditor(id) {
  const card = document.querySelector(`[data-post-card="${id}"]`);
  const body = card?.dataset.body || "";
  editingPostId = id;
  $("#postEditBody").value = body;
  $("#postEditError").textContent = "";
  bootstrap.Modal.getOrCreateInstance($("#postEditModal")).show();
}
$("#postEditSave").onclick = async () => {
  if (!editingPostId) return;
  const body = $("#postEditBody").value.trim();
  if (!body) { $("#postEditError").textContent = "Post content cannot be empty."; return; }
  const btn = $("#postEditSave"); btn.disabled = true;
  try {
    await api(`posts/${editingPostId}`, "PUT", {body});
    bootstrap.Modal.getInstance($("#postEditModal")).hide();
    await go(); note("Post updated successfully.");
  } catch (e) { $("#postEditError").textContent = e.message || "Could not update post."; }
  finally { btn.disabled = false; }
};

// ---- clicks
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-a]"); if (!t) return;
  const {a, id, pid} = t.dataset; if (t.tagName === "A") e.preventDefault();
  if (a === "edit") { openPostEditor(id); return; }
  if (a === "share") { const tx = t.dataset.txt + "\n— shared from KOIN"; if (navigator.share) { navigator.share({text: tx, url: location.origin}).catch(() => {}); return; } if (navigator.clipboard) navigator.clipboard.writeText(tx); return note("Copied. Paste it anywhere to share."); }
  if (a === "gcopy") { const l = t.dataset.link; if (navigator.share) navigator.share({title: t.dataset.name, text: "Join us on KOIN", url: l}).catch(() => {}); else { if (navigator.clipboard) navigator.clipboard.writeText(l); note("Link copied. Paste it to share."); } return; }
  if (a === "reply") { const b = $("#rb" + id); b.classList.toggle("d-none"); if (!b.classList.contains("d-none")) $("#r" + id).focus(); return; }
  if (a === "cmopen") { if (location.hash.startsWith("#/post/")) { const i = $("#c" + id); if (i) i.focus(); return; } openSet.add("f" + id); const f = $("#cf" + id); if (f) { f.classList.remove("d-none"); const i = $("#c" + id); if (i) i.focus(); } return; }
  if (a === "toggle") { openSet.has(id) ? openSet.delete(id) : openSet.add(id); return go(); }
  if (a === "more") {
    const copy = document.getElementById("feed-copy-" + id);
    if (!copy) return;
    const expanded = copy.classList.toggle("feed-copy-collapsed") === false;
    t.setAttribute("aria-expanded", String(expanded));
    t.innerHTML = expanded ? 'Show less <i class="fa-solid fa-chevron-up ms-1"></i>' : 'Read more <i class="fa-solid fa-chevron-down ms-1"></i>';
    return;
  }
  const PEND = {fadd: '<i class="fa-solid fa-check me-1"></i>Request sent', facc: '<i class="fa-solid fa-check me-1"></i>Accepted', follow: '<i class="fa-solid fa-check me-1"></i>Following', join: '<i class="fa-solid fa-check me-1"></i>Joined', gjoin: '<i class="fa-solid fa-check me-1"></i>Joined', fdec: null, gleave: null, greset: null, rstart: null, rend: null};
  const undo = a in PEND ? busy(t, PEND[a]) : null;
  if (a in PEND && !undo) return;
  try {
    if (a === "logout") await api("logout", "POST");
    else if (a === "like") await api(`posts/${id}/like`, "POST");
    else if (a === "pray") await api(`posts/${id}/pray`, "POST");
    else if (a === "del") { if (!confirm("Delete this post? This cannot be undone.")) return; await api(`posts/${id}`, "DELETE"); }
    else if (a === "cm") await api(`posts/${id}/comments`, "POST", {body: $("#c" + id).value});
    else if (a === "rp") { await api(`posts/${pid}/comments`, "POST", {body: $("#r" + id).value, parent: id}); openSet.add("c" + id); }
    else if (a === "delc") await api("comments/" + id, "DELETE");
    else if (a === "fadd") await api(`friends/${id}`, "POST");
    else if (a === "facc") await api(`friends/${id}/accept`, "POST");
    else if (a === "fdec") await api(`friends/${id}/decline`, "POST");
    else if (a === "fdel") { if (!confirm("Remove this friend?")) return; await api(`friends/${id}`, "DELETE"); }
    else if (a === "gjoin") await api(`groups/${id}/join`, "POST");
    else if (a === "gleave") await api(`groups/${id}/leave`, "POST");
    else if (a === "gdel") { if (!confirm("Delete this group and all its posts?")) return; await api(`groups/${id}`, "DELETE"); location.hash = "#/groups"; }
    else if (a === "greset") await api(`groups/${id}/reset-link`, "POST");
    else if (a === "ginv") { const r = await api(`invite/${id}/accept`, "POST"); await who(); location.hash = "#/g/" + r.id; return; }
    else if (a === "rstart") await api(`rooms/${id}/start`, "POST");
    else if (a === "rend") await api(`rooms/${id}/end`, "POST");
    else if (a === "follow") await api(`users/${id}/follow`, "POST");
    else if (a === "join") await api(`churches/${id}/join`, "POST");
  } catch (_) { if (undo) undo(); return; }
  who().catch(() => {}); go();
});

document.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && e.target.classList && e.target.classList.contains("cin") && (!$("#sugg") || $("#sugg").classList.contains("d-none"))) { const b = e.target.parentElement.querySelector("button[data-a]"); if (b) { e.preventDefault(); b.click(); } } });

// ---- search
$("#q").oninput = async e => {
  const v = e.target.value.trim(), r = $("#qres"); if (v.length < 2) return r.classList.add("d-none");
  const ps = await api("people?q=" + encodeURIComponent(v));
  r.innerHTML = ps.map(p => `<a class="list-group-item list-group-item-action d-flex gap-2 align-items-center" href="#/profile/${p.id}">${av(p.name, 28, p.photo)}${esc(p.name)} <small class="text-muted">${esc(p.city || "")}</small></a>`).join("") || '<div class="list-group-item small">No one found</div>';
  r.classList.remove("d-none");
};
document.addEventListener("click", e => { if (!e.target.closest("#qres,#q")) $("#qres").classList.add("d-none"); });

// ---- profile
async function profile(id) {
  if (!id) return $("#v-profile").innerHTML = needLogin;
  const [u, rel] = await Promise.all([api("users/" + id), api("friends/with/" + id)]), mine = u.id === me.id;
  const fb = {none: `<button class="btn btn-mcw btn-sm" data-a="fadd" data-id="${u.id}"><i class="fa-solid fa-user-plus me-1"></i>Add friend</button>`,
    sent: `<button class="btn btn-light btn-sm" data-a="fdec" data-id="${u.id}"><i class="fa-regular fa-clock me-1"></i>Cancel request</button>`,
    received: `<button class="btn btn-mcw btn-sm" data-a="facc" data-id="${u.id}">Confirm request</button> <button class="btn btn-light btn-sm" data-a="fdec" data-id="${u.id}">Delete</button>`,
    friends: `<button class="btn btn-light btn-sm" data-a="fdel" data-id="${u.id}"><i class="fa-solid fa-user-check me-1 text-success"></i>Friends</button>`}[rel.state];
  $("#v-profile").innerHTML = `<div class="card mb-3 text-center"><div class="pcover"></div><div class="p-3 pt-0"><div class="pav d-inline-block rounded-circle">${avp(u.name, 96, u.photo, u.id)}</div><h4 class="mt-2 mb-0 brandfont">${esc(u.name)}</h4><div class="text-muted small">@${esc(u.handle || "")}</div><div class="small">${pst(u.id)}</div>
    <div class="text-muted small">${u.city ? `<i class="fa-solid fa-location-dot"></i> ${esc(u.city)}` : ""}</div><p class="mt-2">${esc(u.bio || "")}</p>
    <div class="small mb-3"><b>${rel.count}</b> friends · <b>${u.followers}</b> followers · <b>${u.following}</b> following</div>
    ${mine ? '<button class="btn btn-light btn-sm" id="editp"><i class="fa-solid fa-pen me-1"></i>Edit profile</button> <label class="btn btn-light btn-sm mb-0"><i class="fa-solid fa-camera me-1"></i>Change photo<input type="file" id="newph" accept="image/*" hidden></label>'
    : `<div class="d-flex gap-2 justify-content-center flex-wrap">${fb}<button class="btn btn-light btn-sm" data-a="follow" data-id="${u.id}">${u.fol ? "Following" : "Follow"}</button><a class="btn btn-light btn-sm" href="#/messages/${u.id}"><i class="fa-solid fa-comment-dots me-1"></i>Message</a><div class="dropdown"><button class="btn btn-light btn-sm" data-bs-toggle="dropdown" aria-label="More"><i class="fa-solid fa-ellipsis"></i></button><ul class="dropdown-menu"><li><button class="dropdown-item" data-s="report" data-k="user" data-id="${u.id}" data-u="${u.id}" data-n="${esc(u.name)}"><i class="fa-regular fa-flag me-2"></i>Report</button></li><li><button class="dropdown-item" data-s="mute" data-id="${u.id}"><i class="fa-regular fa-bell-slash me-2"></i>Mute</button></li><li><button class="dropdown-item text-danger" data-s="block" data-id="${u.id}" data-n="${esc(u.name)}"><i class="fa-solid fa-ban me-2"></i>Block</button></li></ul></div></div>`}</div></div><div id="pfeed"></div>`;
  if (mine) {
    $("#editp").onclick = async () => { const bio = prompt("About you", u.bio || ""); if (bio === null) return; const city = prompt("Your city", u.city || ""); const handle = prompt("Your @handle (letters, numbers, underscore)", u.handle || ""); await api("me/profile", "PUT", {bio, city: city || "", handle: handle || ""}); await who(); go(); };
    $("#newph").onchange = async e => { const fd = new FormData(); fd.append("photo", e.target.files[0]); const r = await fetch("/api/me/photo", {method: "POST", body: fd}); if (!r.ok) note((await r.json().catch(() => ({}))).error || "Upload failed"); await who(); go(); };
  }
  paintPresence();
  render("#pfeed", "user=" + id);
}

// ---- messages
async function openMsgs(uid) {
  const cs = await api("messages");
  $("#v-messages").innerHTML = `<div class="row g-2"><div class="col-md-4"><div class="card overflow-hidden">${cs.map(c => `<a class="d-flex gap-2 align-items-center p-2 border-bottom text-decoration-none text-dark" href="#/messages/${c.id}">${avp(c.name, 38, c.photo, c.id)}<div class="min-w-0"><b>${esc(c.name)}</b>${c.unread ? ` <span class="badge text-bg-danger">${c.unread}</span>` : ""}<div class="small text-muted text-truncate">${esc(c.body)}</div></div></a>`).join("") || '<div class="p-3 small text-muted">No chats yet. Open a profile and tap Message.</div>'}</div></div><div class="col-md-8" id="thread"></div></div>`;
  paintPresence();
  if (!uid) return;
  const u = await api("users/" + uid);
  $("#thread").innerHTML = `<div class="card p-3"><div class="d-flex gap-2 align-items-center mb-2">${avp(u.name, 36, u.photo, u.id)}<div><b>${esc(u.name)}</b><div>${pst(u.id)}</div></div></div><div id="tm"></div><div class="input-group mt-2"><input id="mi" class="form-control rounded-start-pill" placeholder="Write a message…"><button class="btn btn-mcw rounded-end-pill" id="ms"><i class="fa-solid fa-paper-plane"></i></button></div></div>`;
  paintPresence();
  const load = async () => { const ms = await api("messages/" + uid), box = $("#tm"); if (!box) return; box.innerHTML = ms.map(m => `<div class="bub ${m.mine ? "me" : ""}">${esc(m.body)}</div>`).join(""); box.scrollTop = box.scrollHeight; };
  $("#ms").onclick = async () => { const v = $("#mi").value.trim(); if (!v) return; await api("messages/" + uid, "POST", {body: v}); $("#mi").value = ""; load(); };
  $("#mi").onkeydown = e => { if (e.key === "Enter") $("#ms").click(); };
  await load(); who(); poll = setInterval(() => { load(); paintPresence(); }, 8000);
}

// ---- notifications
async function alerts() {
  const [ns, mi] = await Promise.all([api("notifs"), api("meet-invites")]);
  const invitations = (mi.invitations || []).map(x => `<div class="p-3 border-bottom"><div class="fw-semibold">${esc(x.host)} invited you to a KOIN meeting</div><div class="brandfont mt-1">${esc(x.title)}</div><div class="small text-muted mb-2">${esc(x.about || "A fellowship gathering")}</div><div class="d-flex gap-2"><button class="btn btn-mcw btn-sm" data-meet-action="yes" data-id="${x.id}">Yes, I'd like to join</button><button class="btn btn-light btn-sm" data-meet-action="no" data-id="${x.id}">No, thank you</button></div><div class="small text-muted mt-2">Your YES sends a request to the host. It does not automatically join you.</div></div>`).join("");
  const requests = (mi.requests || []).map(x => `<div class="p-3 border-bottom"><div><b>${esc(x.person)}</b> would like to join your meeting</div><div class="brandfont mt-1">${esc(x.title)}</div><button class="btn btn-mcw btn-sm mt-2" data-meet-approve="${x.id}">Approve request</button></div>`).join("");
  $("#v-alerts").innerHTML = `${invitations || requests ? `<div class="card mb-3"><div class="p-3 fw-bold"><i class="fa-solid fa-video me-2"></i>Meeting invitations & requests</div>${invitations}${requests}</div>` : ""}
    <div class="card overflow-hidden">${ns.map(n => `<a class="d-flex gap-3 align-items-center p-3 border-bottom text-decoration-none text-dark ${n.seen ? "" : "bg-light fw-semibold"}" href="${esc(n.link)}"><span class="cicon" style="width:38px;height:38px;font-size:15px"><i class="fa-solid fa-bell"></i></span><span class="flex-grow-1">${esc(n.text)}</span><small class="text-muted">${ago(n.created)}</small></a>`).join("") || '<div class="p-4 text-muted text-center">No notifications yet.</div>'}</div>`;
  $("#v-alerts").onclick = async e => {
    const action = e.target.closest("[data-meet-action]");
    const approve = e.target.closest("[data-meet-approve]");
    try {
      if (action) await api(`meet-invites/${action.dataset.id}/respond`, "POST", {action: action.dataset.meetAction});
      else if (approve) await api(`meet-invites/${approve.dataset.meetApprove}/approve`, "POST");
      else return;
      await alerts();
    } catch (err) { note(err.message || "Could not update meeting request."); }
  };
  await api("notifs/seen", "POST"); who();
}

// ---- churches + Google Maps
async function churches() {
  let cs = await api("churches?q=" + encodeURIComponent($("#csearch").value));
  if (pos) { cs.forEach(c => c.d = c.lat != null ? km(pos.lat, pos.lng, c.lat, c.lng) : 1e9); cs.sort((a, b) => a.d - b.d); }
  $("#clist").innerHTML = cs.map(c => `<article class="chrow"><a class="chrow-logo" href="#/group/${c.id}" aria-label="${esc(c.name)}">${c.logo ? `<img src="${esc(c.logo)}" alt="">` : '<i class="fa-solid fa-church"></i>'}</a>
    <div><a href="#/group/${c.id}" class="chrow-name">${esc(c.name)}</a>${c.verified ? ' <i class="fa-solid fa-circle-check text-primary small" title="Verified"></i>' : ""}
    <div class="chrow-meta">${c.denom ? `<span class="chip">${esc(c.denom)}</span>` : ""}<span><i class="fa-solid fa-location-dot"></i> ${esc([c.address, c.city].filter(Boolean).join(", "))}</span>${pos && c.d < 1e9 ? `<b class="text-body">${c.d < 10 ? c.d.toFixed(1) : Math.round(c.d)} km away</b>` : ""}</div>
    ${c.tagline || c.times ? `<div class="chrow-times"><i class="fa-regular fa-clock"></i>${esc(c.tagline || c.times || "")}</div>` : ""}</div>
    <div class="chrow-act"><a class="btn btn-sm btn-light" href="#/group/${c.id}">Details</a><button class="btn btn-sm ${c.joined ? "btn-light" : "btn-mcw"}" data-a="join" data-id="${c.id}">${c.joined ? '<i class="fa-solid fa-check me-1"></i>Joined' : "Join"}</button></div></article>`).join("") || '<p class="text-muted text-center py-4">No churches found. Add yours below.</p>';
}
$("#csearch").oninput = churches;
$("#near").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { pos = {lat: p.coords.latitude, lng: p.coords.longitude}; churches(); }, () => note("Allow location access to sort by distance.")) : note("Location is not supported on this device.");
$("#loc").onclick = () => navigator.geolocation && navigator.geolocation.getCurrentPosition(p => { ccoord = {lat: p.coords.latitude, lng: p.coords.longitude}; $("#loc").innerHTML = '<i class="fa-solid fa-circle-check text-success me-1"></i> Map pin saved'; }, () => note("Allow location access to drop a pin."));
$("#cadd").onclick = async () => {
  const r = await api("churches", "POST", {name: $("#cn").value, city: $("#cc").value, address: $("#ca").value, times: $("#ct").value, phone: $("#cph").value, website: $("#cw").value, about: $("#cab").value, denom: $("#cd").value, ...ccoord});
  document.querySelectorAll("#v-churches details input, #v-churches details textarea, #v-churches details select").forEach(x => x.value = ""); ccoord = {}; location.hash = "#/cstudio/" + r.id;
};
const churchCard = c => `<div class="card mb-3 overflow-hidden"><div class="chero"><i class="fa-solid fa-church"></i></div><div class="p-3">
  <div class="d-flex flex-wrap gap-2 align-items-start"><div class="flex-grow-1"><h4 class="mb-1 brandfont">${esc(c.name)}</h4>${c.denom ? `<span class="chip">${esc(c.denom)}</span>` : ""}<span class="chip"><i class="fa-solid fa-users"></i> ${c.n} members</span></div>
  <button class="btn ${c.joined ? "btn-light" : "btn-mcw"}" data-a="join" data-id="${c.id}">${c.joined ? '<i class="fa-solid fa-check me-1"></i>Joined' : '<i class="fa-solid fa-plus me-1"></i>Join church'}</button></div>
  <p class="mt-3 mb-2">${esc(c.about || "")}</p>
  <ul class="info"><li><i class="fa-solid fa-location-dot"></i><span>${esc([c.address, c.city].filter(Boolean).join(", "))}</span></li><li><i class="fa-regular fa-clock"></i><span>${esc(c.times || "Service times not added yet")}</span></li>
  ${c.phone ? `<li><i class="fa-solid fa-phone"></i><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></li>` : ""}
  ${safeUrl(c.website) ? `<li><i class="fa-solid fa-globe"></i><a href="${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a></li>` : ""}</ul>
  <div class="ratio ratio-16x9 rounded-4 overflow-hidden mb-3"><iframe src="https://www.google.com/maps?q=${encodeURIComponent(mapQ(c))}&z=15&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen title="Map"></iframe></div>
  <a class="btn btn-mcw" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQ(c))}"><i class="fa-solid fa-route me-1"></i> Get directions</a>
  <a class="btn btn-light" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ(c))}"><i class="fa-solid fa-map-location-dot me-1"></i> Open in Google Maps</a></div></div>`;

// ---- friends
async function friendsPage() {
  const d = await api("friends");
  const row = (p, btns) => `<div class="card p-3 mb-2 d-flex flex-row gap-3 align-items-center">${avp(p.name, 52, p.photo, p.id)}<div class="flex-grow-1"><a href="#/profile/${p.id}" class="fw-bold text-decoration-none text-dark">${esc(p.name)}</a><div class="small text-muted">${esc(p.city || "")} ${pst(p.id)}</div></div><div class="d-flex gap-1">${btns}</div></div>`;
  const h = t => `<h6 class="text-muted fw-bold mt-3">${t}</h6>`;
  $("#v-friends").innerHTML =
    (d.incoming.length ? h("FRIEND REQUESTS") + d.incoming.map(p => row(p, `<button class="btn btn-mcw btn-sm" data-a="facc" data-id="${p.id}">Confirm</button><button class="btn btn-light btn-sm" data-a="fdec" data-id="${p.id}">Delete</button>`)).join("") : "") +
    h(`YOUR FRIENDS (${d.friends.length})`) + (d.friends.map(p => row(p, `<a class="btn btn-light btn-sm" href="#/messages/${p.id}"><i class="fa-solid fa-comment-dots"></i></a>`)).join("") || '<p class="text-muted small">No friends yet. Add people below.</p>') +
    (d.outgoing.length ? h("REQUESTS YOU SENT") + d.outgoing.map(p => row(p, `<button class="btn btn-light btn-sm" data-a="fdec" data-id="${p.id}">Cancel</button>`)).join("") : "") +
    h("PEOPLE YOU MAY KNOW") + (d.suggestions.map(p => row(p, `<button class="btn btn-mcw btn-sm" data-a="fadd" data-id="${p.id}"><i class="fa-solid fa-user-plus me-1"></i>Add friend</button>`)).join("") || '<p class="text-muted small">No suggestions right now.</p>');
  paintPresence();
}

// ---- groups + invite links
const inviteLink = g => location.origin + "/#/invite/" + g.token;
const gicon = g => g.privacy === "private" ? "fa-lock" : "fa-earth-africa";
const groupCard = g => `<div class="card mb-3 overflow-hidden"><div class="gcover"><i class="fa-solid fa-users"></i></div><div class="p-3">
  <div class="d-flex flex-wrap gap-2 align-items-start"><div class="flex-grow-1"><h4 class="mb-1 brandfont">${esc(g.name)}</h4><span class="chip"><i class="fa-solid ${gicon(g)}"></i> ${g.privacy === "private" ? "Private" : "Public"} group</span><span class="chip"><i class="fa-solid fa-users"></i> ${g.n} members</span></div>
  ${g.joined ? (g.role === "admin" ? `<button class="btn btn-light btn-sm" data-a="gdel" data-id="${g.id}" title="Delete group"><i class="fa-regular fa-trash-can"></i></button>` : `<button class="btn btn-light" data-a="gleave" data-id="${g.id}">Leave</button>`) : g.privacy === "public" ? `<button class="btn btn-mcw" data-a="gjoin" data-id="${g.id}">Join group</button>` : ""}</div>
  <p class="mt-3 mb-2">${esc(g.about || "")}</p>
  ${g.locked ? '<div class="alert alert-light mb-0"><i class="fa-solid fa-lock me-1"></i> This group is private. Ask a member for the invite link to join.</div>'
    : `<div class="d-flex mb-3 ps-2">${g.members.map(m => `<a href="#/profile/${m.id}" class="cmem" title="${esc(m.name)}">${av(m.name, 34, m.photo)}</a>`).join("")}</div>`}
  ${g.token ? `<div class="input-group input-group-sm"><input class="form-control" readonly value="${esc(inviteLink(g))}"><button class="btn btn-mcw" data-a="gcopy" data-link="${esc(inviteLink(g))}" data-name="${esc(g.name)}"><i class="fa-solid fa-link me-1"></i> Share invite link</button><a class="btn btn-success" target="_blank" rel="noopener" title="Share on WhatsApp" href="https://wa.me/?text=${encodeURIComponent("Join " + g.name + " on KOIN: " + inviteLink(g))}"><i class="fa-brands fa-whatsapp"></i></a></div>${g.role === "admin" ? '<a href="#" class="small text-muted" data-a="greset" data-id="' + g.id + '">Reset invite link</a>' : ""}` : ""}
</div></div>`;
async function groupsPage() {
  const gs = await api("groups?q=" + encodeURIComponent($("#gsearch").value));
  const card = g => `<div class="card p-3 mb-2 d-flex flex-row gap-3 align-items-center"><div class="cicon"><i class="fa-solid fa-users"></i></div><div class="flex-grow-1"><a href="#/g/${g.id}" class="fw-bold text-decoration-none text-dark">${esc(g.name)}</a> <i class="fa-solid ${gicon(g)} small text-muted"></i><div class="small text-muted">${g.n} members${g.about ? " · " + esc(g.about.slice(0, 70)) : ""}</div></div><a class="btn btn-sm ${g.joined ? "btn-light" : "btn-mcw"}" href="#/g/${g.id}">${g.joined ? "Open" : "View"}</a></div>`;
  const mine = gs.filter(g => g.joined), rest = gs.filter(g => !g.joined), h = t => `<h6 class="text-muted fw-bold mt-3">${t}</h6>`;
  $("#glist").innerHTML = (mine.length ? h("YOUR GROUPS") + mine.map(card).join("") : "") + h("DISCOVER") + (rest.map(card).join("") || '<p class="text-muted small">No groups to discover yet. Create the first one.</p>');
}
$("#gsearch").oninput = groupsPage;
$("#gnew").onclick = async () => { const g = await api("groups", "POST", {name: $("#gnm").value, about: $("#gab").value, privacy: $("#gpv").value}); location.hash = "#/g/" + g.id; };
async function invitePage(token) {
  const g = await api("invite/" + token);
  $("#v-invite").innerHTML = `<div class="card text-center overflow-hidden"><div class="gcover"><i class="fa-solid fa-envelope-open-text"></i></div><div class="p-4"><div class="text-muted">You’re invited to join</div><h3 class="brandfont">${esc(g.name)}</h3><p class="text-muted">${esc(g.about || "")}</p><p class="small"><i class="fa-solid ${gicon(g)}"></i> ${g.privacy === "private" ? "Private" : "Public"} group · ${g.n} members</p>
    ${g.joined ? `<a class="btn btn-mcw" href="#/g/${g.id}">Open group</a>` : `<button class="btn btn-mcw btn-lg" data-a="ginv" data-id="${esc(token)}">Accept invitation</button>`}</div></div>`;
}

// ---- live: conferences, broadcasts, chat
const LK = {prayer: ["fa-hands-praying", "Prayer meeting"], fellowship: ["fa-people-group", "Fellowship"], worship: ["fa-music", "Worship"], study: ["fa-book-bible", "Bible study"], war: ["fa-shield-halved", "War room"]};
const MODE = {conference: ["fa-video", "Conference"], broadcast: ["fa-tower-broadcast", "Broadcast"]};
const when = s => s ? new Date(s.replace(" ", "T") + ":00Z").toLocaleString([], {weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "";
const embedUrl = s => { if (!s) return ""; const t = s.slice(0, 2), v = s.slice(3);
  if (t === "yt" && /^[\w-]{11}$/.test(v)) return `https://www.youtube.com/embed/${v}?autoplay=1&rel=0`;
  if (t === "fb" && /^https:\/\//.test(v)) return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(v)}&show_text=false&autoplay=true`; return ""; };
async function liveList() {
  const rs = (await api("rooms")).filter(r => r.kind !== "war"), md = r => MODE[r.mode || "conference"];
  const card = r => `<a href="#/live/${r.id}" class="card p-3 mb-2 d-flex flex-row gap-3 align-items-center text-decoration-none text-dark"><div class="cicon"><i class="fa-solid ${md(r)[0]}"></i></div><div class="flex-grow-1"><div class="fw-bold">${esc(r.title)}${r.status === "live" ? '<span class="livebadge">LIVE</span>' : ""}</div><div class="small text-muted">${md(r)[1]} · ${LK[r.kind][1]} · ${esc(r.host)}${r.status === "live" ? ` · <i class="fa-solid fa-user-group"></i> ${r.here} ${r.mode === "broadcast" ? "watching" : "here"}` : ` · <i class="fa-regular fa-clock"></i> ${esc(when(r.starts))}`}</div></div><span class="btn btn-sm btn-mcw">${r.status === "live" ? (r.mode === "broadcast" ? "Watch" : "Join") : "View"}</span></a>`;
  const live = rs.filter(r => r.status === "live"), sec = (t, a, e) => `<h6 class="text-muted fw-bold mt-3">${t}</h6>${a.map(card).join("") || `<p class="text-muted small">${e}</p>`}`;
  $("#v-live").innerHTML = `<div class="card p-3 mb-3"><h5 class="brandfont mb-1"><i class="fa-solid fa-video text-primary me-2"></i>Live</h5><p class="small text-muted mb-2">Watch a live broadcast, or join a conference where everyone can pray, speak and worship together.</p>
    <details><summary class="btn btn-mcw btn-sm"><i class="fa-solid fa-plus me-1"></i> Start or schedule</summary>
      <input id="lvT" class="form-control mt-3 mb-2" placeholder="Title, e.g. Sunday service or Evening prayer" maxlength="80">
      <div class="row g-2 mb-2"><div class="col-6"><select id="lvM" class="form-select"><option value="conference">Conference (everyone can speak)</option><option value="broadcast">Broadcast (people watch)</option></select></div>
        <div class="col-6"><select id="lvK" class="form-select">${Object.entries(LK).filter(([k]) => k !== "war").map(([k, v]) => `<option value="${k}">${v[1]}</option>`).join("")}</select></div></div>
      <div id="lvUw" class="d-none mb-2"><input id="lvU" class="form-control" placeholder="YouTube or Facebook live link (optional)"><div class="small text-muted mt-1">Already streaming your service? Paste the video link. Leave it empty to broadcast from here with your camera.</div></div>
      <textarea id="lvA" class="form-control mb-2" rows="2" placeholder="What is this gathering about?"></textarea>
      <label class="small text-muted">Leave the time empty to go live now</label><input id="lvS" type="datetime-local" class="form-control mb-2">
      <button class="btn btn-mcw" id="lvGo">Create</button></details></div>` +
    sec("LIVE BROADCASTS · WATCH", live.filter(r => r.mode === "broadcast"), "No broadcasts right now.") +
    sec("LIVE CONFERENCES · JOIN AND SPEAK", live.filter(r => r.mode !== "broadcast"), "No conferences right now. Start one.") +
    sec("UPCOMING", rs.filter(r => r.status !== "live"), "Nothing scheduled yet.");
  $("#lvM").onchange = () => $("#lvUw").classList.toggle("d-none", $("#lvM").value !== "broadcast");
  $("#lvGo").onclick = async () => {
    const s = $("#lvS").value, r = await api("rooms", "POST", {title: $("#lvT").value, kind: $("#lvK").value, mode: $("#lvM").value, stream: $("#lvU").value, about: $("#lvA").value, starts: s ? new Date(s).toISOString().slice(0, 16).replace("T", " ") : ""});
    location.hash = "#/live/" + r.id;
  };
}
async function liveRoom(id) {
  const r = await api("rooms/" + id); if (r.kind === "war") { location.hash = "#/war/" + id; return; }
  const host = r.host_id === me.id, k = LK[r.kind], cast = r.mode === "broadcast", emb = embedUrl(r.stream);
  const stage = r.status === "live"
    ? (emb ? `<div class="ratio ratio-16x9 rounded-4 overflow-hidden bg-dark"><iframe src="${esc(emb)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen title="External broadcast"></iframe></div>` : `<div id="koinMeetStage"></div>`)
    : `<div class="ratio ratio-16x9 rounded-4 bg-dark text-white"><div class="d-flex flex-column align-items-center justify-content-center text-center p-3"><i class="fa-solid ${r.status === "ended" ? "fa-circle-check" : "fa-hourglass-half"} fa-2x mb-2"></i><b>${r.status === "ended" ? "This gathering has ended" : "Starts " + esc(when(r.starts))}</b></div></div>`;
  const m = MODE[r.mode || "conference"];
  $("#v-live").innerHTML = `<a href="#/live" class="small text-decoration-none d-inline-block mb-2"><i class="fa-solid fa-chevron-left"></i> All live</a><div class="row g-3"><div class="col-lg-8"><div class="card p-3">
    <div class="d-flex flex-wrap gap-2 align-items-center mb-2"><div class="cicon"><i class="fa-solid ${m[0]}"></i></div><div class="flex-grow-1"><h5 class="mb-0 brandfont">${esc(r.title)}${r.status === "live" ? '<span class="livebadge">LIVE</span>' : ""}</h5><div class="small text-muted">${m[1]} · ${k[1]} · hosted by <a href="#/profile/${r.host_id}">${esc(r.host)}</a> · <i class="fa-solid fa-user-group"></i> <span id="here">${r.here}</span> ${cast ? "watching" : "here"}</div></div>
    ${host && r.status === "scheduled" ? `<button class="btn btn-mcw btn-sm" data-a="rstart" data-id="${r.id}">Go live</button>` : ""}${host && r.status === "live" ? `<button class="btn btn-danger btn-sm" data-a="rend" data-id="${r.id}">End</button>` : ""}
    <button class="btn btn-light btn-sm" data-a="gcopy" data-link="${esc(location.origin + "/#/live/" + r.id)}" data-name="${esc(r.title)}"><i class="fa-solid fa-share-nodes me-1"></i>Share</button></div>
    ${stage}${r.about ? `<p class="mt-2 mb-1">${esc(r.about)}</p>` : ""}
    ${r.status === "live" ? `<div class="small text-muted mt-2">${emb ? "You are watching an external stream. Chat with everyone beside it." : cast ? "KOIN Meet broadcast. The host shares video and audio; use the chat to take part." : "Welcome to KOIN Meet. Choose your microphone and camera controls below."}</div>` : ""}</div></div>
    <div class="col-lg-4"><div class="card p-3"><b class="mb-2"><i class="fa-regular fa-comments me-1"></i> Live chat</b><div id="lchat" class="lchat"></div>
      <div class="pills my-2" id="lk"><button class="on" data-k="chat">Chat</button><button data-k="prayer">Prayer request</button></div>
      <div class="input-group input-group-sm"><input id="lmsg" class="form-control rounded-start-pill" placeholder="Say something…" maxlength="300"><button class="btn btn-mcw" id="lsend"><i class="fa-solid fa-paper-plane"></i></button></div>
      <button class="btn btn-light btn-sm mt-2" id="lamen"><i class="fa-solid fa-hands-praying text-primary me-1"></i> Amen</button></div></div></div>`;
  if (r.status === "live" && !emb) { try { await window.KOINMeetReady; await window.KOINMeet.mount("#koinMeetStage", id, {host, title:r.title, audioOnly:false, viewerOnly:cast && !host}); } catch(e) { const st=$("#koinMeetStage"); if(st) st.innerHTML=`<div class="alert alert-warning">KOIN Meet could not load: ${esc(e.message)}</div>`; } }
  let last = 0, lkind = "chat"; const box = $("#lchat");
  const msg = x => x.kind === "amen" ? `<div class="text-center small text-muted my-1"><i class="fa-solid fa-hands-praying text-primary"></i> ${esc(x.name)} said Amen</div>`
    : `<div class="d-flex gap-2 my-2">${av(x.name, 28, x.photo)}<div class="${x.kind === "prayer" ? "prq" : "bg-light"} rounded-4 px-3 py-1 small"><b>${esc(x.name)}</b>${x.kind === "prayer" ? ' <span class="chip">Prayer request</span>' : ""}<div>${esc(x.body)}</div></div></div>`;
  const pull = async () => {
    const first = last === 0, c = await api(`rooms/${id}/chat?after=${last}`), near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    c.msgs.forEach(x => { last = x.id; box.insertAdjacentHTML("beforeend", msg(x)); });
    if (c.msgs.length && (near || first)) box.scrollTop = box.scrollHeight;
    $("#here").textContent = c.here; if (c.status !== r.status) go();
  };
  const send = async (kind, body) => { await api(`rooms/${id}/chat`, "POST", {kind, body}); pull(); };
  $("#lsend").onclick = async () => { const v = $("#lmsg").value.trim(); if (!v) return; $("#lmsg").value = ""; await send(lkind, v); };
  $("#lmsg").onkeydown = e => { if (e.key === "Enter") $("#lsend").click(); };
  $("#lamen").onclick = () => send("amen", "");
  $("#lk").onclick = e => { const b = e.target.closest("button"); if (!b) return; lkind = b.dataset.k; document.querySelectorAll("#lk button").forEach(x => x.classList.toggle("on", x === b)); $("#lmsg").placeholder = lkind === "prayer" ? "Share a prayer request…" : "Say something…"; };
  await pull(); poll = setInterval(pull, 2500);
}

// ---- router
async function go() {
  clearInterval(poll); if (window.KOINMeet) window.KOINMeet.stop(); if (window.warStop) warStop();
  if (!location.hash.startsWith("#/live")) $("#v-live").innerHTML = "";
  if (!location.hash.startsWith("#/war")) $("#v-war").innerHTML = "";
  const [v, a] = (location.hash.slice(2) || "feed").split("/"), vv = v === "group" || v === "g" ? "feed" : v === "tag" ? "post" : v === "u" ? "profile" : v;
  document.querySelectorAll(".view").forEach(x => x.classList.toggle("d-none", x.id !== "v-" + vv));
  document.querySelectorAll(".ib,#bnav a").forEach(x => x.classList.toggle("on", x.dataset.v === vv));
  { const dp = $(".discpill"); if (dp) dp.classList.toggle("d-none", v !== "feed"); }
  { const t = $("#vticker"); if (t) { t.classList.toggle("d-none", v !== "feed"); if (v === "feed" && window.verseLayout) verseLayout(); } }
  curGroup = null; curCommunity = null; $("#ghead").innerHTML = ""; $("#ftabs").classList.remove("d-none"); $("#composer").classList.remove("d-none"); $("#feed").classList.remove("d-none");
  if (v === "group") { curGroup = await api("churches/" + a); $("#ftabs").classList.add("d-none"); scope = "all"; kindF = ""; churchOpen(a); }
  if (v === "g") {
    curCommunity = await api("groups/" + a); $("#ftabs").classList.add("d-none"); scope = "all"; kindF = ""; $("#ghead").innerHTML = groupCard(curCommunity);
    if (!curCommunity.joined) $("#composer").classList.add("d-none");
    if (curCommunity.locked) $("#feed").classList.add("d-none");
  }
  if (vv === "feed") { if (!(curCommunity && curCommunity.locked)) loadFeed(); } else if (v === "messages") openMsgs(a); else if (v === "alerts") alerts();
  else if (v === "profile") profile(a || me.id); else if (v === "churches") churches(); else if (v === "live") a ? liveRoom(a) : liveList();
  else if (v === "friends") friendsPage(); else if (v === "groups") groupsPage(); else if (v === "invite") invitePage(a); else if (v === "war") a ? warRoom(a) : warList();
  else if (v === "post") postPage(a); else if (v === "tag") tagPage(a); else if (v === "u") userByHandle(a);
  else if (v === "settings") settingsPage(); else if (v === "cstudio") studioPage(a); else if (v === "mod") modPage();
}
addEventListener("hashchange", () => me.id && go());
(async () => { await who(); if (me.id) go(); })();

// ---- narrated audio (your voice) with browser-voice fallback
const ttsPlay = $("#play").onclick;
$("#play").onclick = async () => {
  stopAudio();
  const a = await api(`audio/${encodeURIComponent(books[bi].name)}/${ch}?lang=${$("#lang").value}`);
  if (!a.url) return ttsPlay();
  const mine = a.url; au = new Audio(mine); au.playbackRate = +$("#rate").value;
  document.querySelectorAll(".vl").forEach(x => x.classList.add("on"));
  $("#bstat").textContent = "Playing narrated audio";
  au.onended = () => { stopAudio(); $("#bstat").textContent = ""; };
  au.play().catch(() => note("Tap Play again to allow audio."));
  if (a.bed && $("#bedon").checked) { bed = new Audio(a.bed); bed.loop = true; bed.volume = 0.12; bed.play().catch(() => {}); }
};
api("audio/Genesis/1").then(a => { if (a.bed) $("#bedwrap").classList.remove("d-none"); }).catch(() => {});

