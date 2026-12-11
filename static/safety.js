// ---- KOIN: report, block, mute, settings & privacy, moderation
const REASONS = [["spam", "Spam or misleading"], ["harassment", "Harassment or bullying"], ["hate", "Hate or abuse toward a group"], ["sexual", "Nudity or sexual content"], ["violence", "Threats or violence"],
  ["selfharm", "Someone may be in danger or hurting themselves"], ["scam", "Scam or fraud"], ["misinfo", "False or harmful information"], ["other", "Something else"]];
document.body.insertAdjacentHTML("beforeend", '<div class="modal fade" id="reportModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content p-3" id="reportForm"></div></div></div>');
let rp = {};
function safetyInit() {
  const mod = ["mod", "admin"].includes(me.role);
  $("#modlink").classList.toggle("d-none", !mod); $("#moremod").classList.toggle("d-none", !mod); badge("#bm2", me.msgs);
  $("#moreUser").innerHTML = `<a href="#/profile/${me.id}" class="d-flex gap-3 align-items-center text-decoration-none text-dark">${av(me.name, 48, me.photo)}<div><div class="fw-bold">${esc(me.name)}</div><div class="small text-muted">@${esc(me.handle || "")} · View profile</div></div></a>`;
}
function openReport(kind, id, uid, name) {
  rp = {kind, id, uid: uid || 0, name: name || ""};
  $("#reportForm").innerHTML = `<div class="d-flex mb-2"><h5 class="brandfont mb-0"><i class="fa-regular fa-flag me-2"></i>Report</h5><button class="btn-close ms-auto" data-bs-dismiss="modal"></button></div>
    <div class="small text-muted mb-2">What’s wrong? Your report is private.</div>
    ${REASONS.map(([k, t]) => `<label class="d-flex gap-2 py-1"><input type="radio" name="rr" value="${k}"> ${t}</label>`).join("")}
    <textarea id="rnote" class="form-control my-2" rows="2" maxlength="300" placeholder="Anything else we should know? (optional)"></textarea><button class="btn btn-mcw" id="rsend" type="button">Send report</button>`;
  $("#rsend").onclick = async () => {
    const r = document.querySelector("input[name=rr]:checked"); if (!r) return note("Choose a reason first.");
    try { await api("report", "POST", {kind: rp.kind, id: rp.id, reason: r.value, note: $("#rnote").value}); } catch (_) { return; }
    $("#reportForm").innerHTML = `<div class="text-center p-2"><i class="fa-solid fa-circle-check text-success fa-2x mb-2"></i><h5>Thank you</h5><p class="text-muted small">Our moderators will review this.</p>
      ${r.value === "selfharm" ? '<div class="alert alert-warning small text-start">If someone is in immediate danger, please contact your local emergency services or someone you trust right now. Moderators review reports but cannot respond instantly.</div>' : ""}
      ${rp.uid ? `<div class="d-flex gap-2 justify-content-center mb-2"><button class="btn btn-light btn-sm" data-s="mute" data-id="${rp.uid}">Mute ${esc(rp.name || "them")}</button><button class="btn btn-light btn-sm text-danger" data-s="block" data-id="${rp.uid}" data-n="${esc(rp.name)}">Block</button></div>` : ""}
      <button class="btn btn-mcw" data-bs-dismiss="modal">Done</button></div>`;
  };
  bootstrap.Modal.getOrCreateInstance($("#reportModal")).show();
}
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-s]"); if (!t) return; e.preventDefault();
  const {s, id, k, u, n} = t.dataset; if (!me.id) return;
  try {
    if (s === "report") return openReport(k, +id, +u, n);
    if (s === "block" && !confirm(`Block ${n || "this person"}? You won’t see each other’s posts or messages, and any friendship ends.`)) return;
    if (s === "block") await api("block/" + id, "POST");
    else if (s === "unblock") await api("block/" + id, "DELETE");
    else if (s === "mute") await api("mute/" + id, "POST");
    else if (s === "unmute") await api("mute/" + id, "DELETE");
    else if (s === "delacct") {
      const pw = prompt("Type your password to permanently delete your KOIN account, including your posts, messages and Lamps. This cannot be undone."); if (!pw) return;
      await api("me", "DELETE", {password: pw}); location.hash = "#/feed"; return who();
    } else return;
    const m = bootstrap.Modal.getInstance($("#reportModal")); if (m) m.hide();
    note(s === "block" ? "Blocked." : s === "mute" ? "Muted. You won’t see their posts." : "Done.");
  } catch (_) { return; }
  await who(); go();
});

// ---- settings & privacy
async function settingsPage() {
  const b = await api("blocks");
  const row = (p, act, label) => `<div class="d-flex align-items-center gap-2 mb-2">${av(p.name, 34, p.photo)}<div class="flex-grow-1">${esc(p.name)} <small class="text-muted">@${esc(p.handle || "")}</small></div><button class="btn btn-light btn-sm" data-s="${act}" data-id="${p.id}">${label}</button></div>`;
  $("#v-settings").innerHTML = `<div class="card p-3 mb-3"><h5 class="brandfont mb-3"><i class="fa-solid fa-gear me-2"></i>Settings &amp; privacy</h5>
    <b class="mb-2">Blocked people</b>${b.blocked.map(p => row(p, "unblock", "Unblock")).join("") || '<p class="small text-muted">You haven’t blocked anyone.</p>'}
    <b class="mb-2 mt-2">Muted people</b>${b.muted.map(p => row(p, "unmute", "Unmute")).join("") || '<p class="small text-muted">You haven’t muted anyone.</p>'}</div>
    <div class="card p-3 mb-3"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="showon" ${me.show_online ? "checked" : ""}><label class="form-check-label fw-semibold" for="showon">Show when I’m online</label></div><div class="small text-muted mt-1">Friends and people you follow or message can see when you’re active. If you turn this off, they won’t see it, and you won’t see when they are.</div></div>
    <div class="card p-3 mb-3"><b class="mb-2">Your data</b><p class="small text-muted">Download a copy of your profile, posts, comments, Lamps, messages and connections.</p><div><a class="btn btn-light btn-sm" href="/api/me/export"><i class="fa-solid fa-download me-1"></i>Download my data</a></div></div>
    <div class="card p-3 mb-3"><b class="mb-2">About KOIN</b><div class="small"><a href="/legal/guidelines" target="_blank">Community Guidelines</a> · <a href="/legal/terms" target="_blank">Terms of Use</a> · <a href="/legal/privacy" target="_blank">Privacy Policy</a></div></div>
    <div class="card p-3"><b class="mb-2 text-danger">Delete account</b><p class="small text-muted">This permanently removes your profile and everything you posted. It can’t be undone.</p><div><button class="btn btn-outline-danger btn-sm" data-s="delacct">Delete my account</button></div></div>`;
}

// ---- moderation (moderators and admins)
let modCur = "reports";
async function modPage() {
  if (!["mod", "admin"].includes(me.role)) return $("#v-mod").innerHTML = '<div class="card p-4 text-center">Moderators only.</div>';
  $("#v-mod").innerHTML = '<div class="pills mb-3" id="mtabs"><button class="on" data-m="reports">Reports</button><button data-m="people">People</button><button data-m="log">Activity</button></div><div id="mbody"></div>';
  $("#mtabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; document.querySelectorAll("#mtabs button").forEach(x => x.classList.toggle("on", x === b)); modTab(b.dataset.m); };
  modTab("reports");
}
async function modTab(t) {
  modCur = t; const box = $("#mbody"), rl = Object.fromEntries(REASONS);
  if (t === "reports") {
    const rs = await api("mod/reports");
    box.innerHTML = rs.map(r => `<div class="card p-3 mb-3"><div class="d-flex gap-2 align-items-center"><span class="badge text-bg-danger">${r.n} ${r.n === 1 ? "report" : "reports"}</span><b class="text-capitalize">${r.kind}</b><small class="text-muted ms-auto">${ago(r.last)}</small></div>
      <div class="small text-muted mt-1">${r.reasons.split(",").map(x => rl[x] || x).join(" · ")}</div>
      <div class="p-2 my-2 rounded-3 bg-light small" style="white-space:pre-wrap">${esc(r.snap || "(content no longer available)")}</div>${r.media ? `<a href="${esc(r.media)}" target="_blank" rel="noopener" class="small d-block mb-1">View attached media</a>` : ""}
      <div class="small">${r.author ? `By <a href="#/profile/${r.author.id}">${esc(r.author.name)}</a> <span class="text-muted">@${esc(r.author.handle || "")}${r.author.status !== "active" ? " · " + r.author.status : ""}</span>` : "Author unknown"}</div>
      <div class="d-flex gap-1 flex-wrap mt-2">${[["dismiss", "Dismiss", "light"], ["warn", "Warn", "light"], ["remove", "Remove", "light"], ["suspend", "Suspend", "warning"], ["ban", "Ban", "danger"]].filter(a => !(r.kind === "user" && a[0] === "remove")).map(a => `<button class="btn btn-${a[2]} btn-sm" data-mod="${a[0]}" data-k="${r.kind}" data-r="${r.ref_id}">${a[1]}</button>`).join("")}</div></div>`).join("")
      || '<p class="text-muted text-center py-4"><i class="fa-solid fa-circle-check fa-2x d-block mb-2"></i>No open reports.</p>';
  } else if (t === "people") {
    box.innerHTML = '<input id="mq" class="form-control mb-3" placeholder="Search by name or @handle"><div id="mppl"></div>';
    const load = async () => { const ps = await api("mod/users?q=" + encodeURIComponent($("#mq").value));
      $("#mppl").innerHTML = ps.map(p => `<div class="card p-2 mb-2 d-flex flex-row align-items-center gap-2">${av(p.name, 36, p.photo)}<div class="flex-grow-1"><a href="#/profile/${p.id}">${esc(p.name)}</a> <small class="text-muted">@${esc(p.handle || "")}</small><div class="small text-muted">${p.role}${p.status !== "active" ? " · " + p.status + (p.until ? " until " + p.until : "") : ""}</div></div>
        <div class="d-flex gap-1 flex-wrap justify-content-end">${p.role === "user" || (p.role === "mod" && me.role === "admin") ? `<button class="btn btn-light btn-sm" data-mu="suspend" data-id="${p.id}">Suspend</button><button class="btn btn-light btn-sm text-danger" data-mu="ban" data-id="${p.id}">Ban</button>${p.status !== "active" ? `<button class="btn btn-light btn-sm" data-mu="restore" data-id="${p.id}">Restore</button>` : ""}` : ""}
        ${me.role === "admin" && p.role !== "admin" ? `<button class="btn btn-light btn-sm" data-mu="${p.role === "mod" ? "removemod" : "makemod"}" data-id="${p.id}">${p.role === "mod" ? "Remove mod" : "Make mod"}</button>` : ""}</div></div>`).join(""); };
    $("#mq").oninput = load; load();
  } else {
    const ls = await api("mod/log");
    box.innerHTML = '<div class="card">' + (ls.map(l => `<div class="p-2 border-bottom small"><b>${esc(l.mod)}</b> · ${esc(l.action)} · ${l.kind} #${l.ref_id}${l.target ? " · " + esc(l.target) : ""}${l.note ? ` <span class="text-muted">“${esc(l.note)}”</span>` : ""}<span class="text-muted float-end">${ago(l.created)}</span></div>`).join("") || '<div class="p-3 text-muted">No actions yet.</div>') + "</div>";
  }
}
$("#v-mod").onclick = async e => {
  const b = e.target.closest("[data-mod],[data-mu]"); if (!b) return; const d = b.dataset;
  try {
    if (d.mod) {
      let days = 0, msg = "";
      if (d.mod === "suspend") { days = +prompt("Suspend for how many days? (1 to 90)", "7"); if (!days) return; }
      if (d.mod === "ban" && !confirm("Permanently ban this person? The reported content will also be removed.")) return;
      if (d.mod === "remove" && !confirm("Remove this content?")) return;
      if (d.mod === "warn" || d.mod === "remove") { const m = prompt("Message to the person (optional)", ""); msg = m === null ? "" : m; }
      await api("mod/act", "POST", {kind: d.k, ref_id: +d.r, action: d.mod, days, note: msg});
    } else if (d.mu === "suspend") { const days = +prompt("Suspend for how many days? (1 to 90)", "7"); if (!days) return; await api(`mod/users/${d.id}/status`, "POST", {status: "suspended", days}); }
    else if (d.mu === "ban") { if (!confirm("Permanently ban this person?")) return; await api(`mod/users/${d.id}/status`, "POST", {status: "banned"}); }
    else if (d.mu === "restore") await api(`mod/users/${d.id}/status`, "POST", {status: "active"});
    else await api(`mod/users/${d.id}/role`, "POST", {role: d.mu === "makemod" ? "mod" : "user"});
    note("Done.");
  } catch (_) { return; }
  modTab(modCur);
};
