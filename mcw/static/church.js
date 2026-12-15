// ---- KOIN: church pages and the Church Studio
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const PKIND = {service: ["fa-church", "Service"], prayer: ["fa-hands-praying", "Prayer"], study: ["fa-book-bible", "Bible study"], youth: ["fa-bolt", "Youth"], kids: ["fa-child", "Children"], outreach: ["fa-hand-holding-heart", "Outreach"], other: ["fa-calendar-day", "Gathering"]};
const SOCIAL = {facebook: "fa-facebook-f", instagram: "fa-instagram", youtube: "fa-youtube", x: "fa-x-twitter", tiktok: "fa-tiktok", whatsapp: "fa-whatsapp"};
const CHCOLORS = ["#6d3fd0", "#0f766e", "#1d4ed8", "#be123c", "#b7791f", "#334155", "#7c3aed", "#047857"];
const tm = t => new Date(2000, 0, 1, +t.slice(0, 2), +t.slice(3)).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
const endTime = (t, m) => { const x = +t.slice(0, 2) * 60 + +t.slice(3) + m; return tm(String(Math.floor(x / 60) % 24).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0")); };
const atUtc = s => new Date(s.replace(" ", "T") + ":00Z");
const ytId = u => (String(u || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^ ]*&)?v=|live\/|embed\/|shorts\/))([A-Za-z0-9_-]{11})/) || [])[1];
const goodHref = u => /^https?:\/\//i.test(u || "") ? u : "";
const upl = async (url, fd, method = "POST") => { const r = await fetch("/api/" + url, {method, body: fd}), j = await r.json().catch(() => ({})); if (!r.ok) { note(j.error || "Something went wrong"); throw new Error(j.error); } return j; };
let CP = null, ctab = "home";

function nextGathering(progs, tz) {
  if (!progs.length) return null;
  let n; try { n = new Date(new Date().toLocaleString("en-US", {timeZone: tz || undefined})); } catch (_) { n = new Date(); }
  const now = n.getDay() * 1440 + n.getHours() * 60 + n.getMinutes(); let best = null;
  progs.forEach(p => { let d = p.day * 1440 + +p.start.slice(0, 2) * 60 + +p.start.slice(3) - now; if (d < -p.minutes) d += 10080; if (!best || d < best.d) best = {p, d}; });
  return best;
}
const inText = d => d <= 0 ? "Happening now" : d < 60 ? `Starts in ${d} min` : d < 1440 ? `Starts in ${Math.floor(d / 60)}h ${d % 60}m` : `In ${Math.floor(d / 1440)} day${d >= 2880 ? "s" : ""}`;
const evRow = e => { const d = atUtc(e.starts); return `<div class="evcard py-2"><div class="evdate"><b>${d.getDate()}</b><small>${d.toLocaleString([], {month: "short"})}</small></div><div class="flex-grow-1"><div class="fw-bold">${esc(e.title)}</div><div class="small text-muted">${d.toLocaleString([], {weekday: "short", hour: "numeric", minute: "2-digit"})}${e.place ? " · " + esc(e.place) : ""}</div></div></div>`; };

function contactCard(d) {
  const c = d.church, s = c.social || {}, links = Object.keys(SOCIAL).filter(k => goodHref(s[k]));
  return `<div class="card p-3 mb-3"><b class="mb-2">Visit &amp; contact</b><ul class="info mb-2">
    <li><i class="fa-solid fa-location-dot"></i><span>${esc([c.address, c.city].filter(Boolean).join(", ") || "Address coming soon")}</span></li>
    ${c.phone ? `<li><i class="fa-solid fa-phone"></i><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></li>` : ""}${c.email ? `<li><i class="fa-regular fa-envelope"></i><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ""}
    ${goodHref(c.website) ? `<li><i class="fa-solid fa-globe"></i><a href="${esc(c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a></li>` : ""}</ul>
    ${links.length ? `<div class="sociallinks mb-3">${links.map(k => `<a href="${esc(s[k])}" target="_blank" rel="noopener" aria-label="${k}"><i class="fa-brands ${SOCIAL[k]}"></i></a>`).join("")}</div>` : ""}
    <div class="ratio ratio-16x9 rounded-4 overflow-hidden mb-3"><iframe src="https://www.google.com/maps?q=${encodeURIComponent(mapQ(c))}&z=15&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Map"></iframe></div>
    <a class="btn btn-ch" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQ(c))}"><i class="fa-solid fa-route me-1"></i>Get directions</a></div>`;
}
const ctabs = {
  home(d) {
    const c = d.church, nx = nextGathering(d.programs, c.tz), k = nx && PKIND[nx.p.kind];
    return `${nx ? `<div class="nextcard mb-3"><div class="small opacity-75 fw-bold">NEXT GATHERING</div><div class="d-flex align-items-center gap-3 mt-1"><i class="fa-solid ${k[0]}" style="font-size:28px"></i><div class="flex-grow-1"><div class="fs-5 fw-bold">${esc(nx.p.title)}</div><div class="opacity-75">${DAYS[nx.p.day]} · ${tm(nx.p.start)}</div></div><span class="chip" style="background:rgba(255,255,255,.18);color:#fff">${inText(nx.d)}</span></div>${goodHref(nx.p.link) ? `<a class="btn btn-light btn-sm mt-3" href="${esc(nx.p.link)}" target="_blank" rel="noopener"><i class="fa-solid fa-video me-1"></i>Join online</a>` : ""}</div>` : ""}
    ${c.welcome ? `<div class="card p-3 mb-3"><div class="small text-muted fw-bold mb-1"><i class="fa-solid fa-quote-left me-1"></i> A WORD OF WELCOME</div><div class="brandfont" style="font-size:18px;white-space:pre-wrap">${esc(c.welcome)}</div></div>` : ""}
    ${c.about || c.mission || c.languages ? `<div class="card p-3 mb-3">${c.about ? `<b>About us</b><p style="white-space:pre-wrap" class="mb-2">${esc(c.about)}</p>` : ""}${c.mission ? `<b>Our mission</b><p style="white-space:pre-wrap" class="mb-2">${esc(c.mission)}</p>` : ""}${c.languages ? `<div><i class="fa-solid fa-language text-muted me-1"></i>${esc(c.languages)}</div>` : ""}</div>` : ""}
    ${d.events.length ? `<div class="card p-3 mb-3"><b class="mb-1">Coming up</b>${d.events.slice(0, 2).map(evRow).join("")}<a href="#" class="small" data-ch="tab" data-t="events">See all events</a></div>` : ""}
    ${goodHref(c.give_url) ? `<div class="card p-3 mb-3 d-flex flex-row align-items-center gap-3"><i class="fa-solid fa-hand-holding-heart" style="font-size:26px;color:var(--ch)"></i><div class="flex-grow-1"><b>Support this church</b><div class="small text-muted">Opens the church’s own giving page.</div></div><a class="btn btn-ch btn-sm" href="${esc(c.give_url)}" target="_blank" rel="noopener">Give</a></div>` : ""}
    ${contactCard(d)}`;
  },
  programs(d) {
    const byDay = DAYS.map((n, i) => [n, d.programs.filter(p => p.day === i)]).filter(x => x[1].length);
    return `<div class="card p-3 mb-3"><b class="mb-1">Weekly programs</b>${byDay.map(([n, ps]) => `<div class="mt-2 small fw-bold text-muted text-uppercase">${n}</div>${ps.map(p => `<div class="progrow"><div class="pt">${tm(p.start)}<div class="fw-normal text-muted">${endTime(p.start, p.minutes)}</div></div><div class="flex-grow-1"><div class="fw-bold">${esc(p.title)} <span class="chip"><i class="fa-solid ${PKIND[p.kind][0]}"></i> ${PKIND[p.kind][1]}</span></div>${p.note ? `<div class="small text-muted">${esc(p.note)}</div>` : ""}${goodHref(p.link) ? `<a class="small" href="${esc(p.link)}" target="_blank" rel="noopener"><i class="fa-solid fa-video me-1"></i>Join online</a>` : ""}</div></div>`).join("")}`).join("") || '<p class="text-muted small mb-0">No programs added yet.</p>'}${d.church.tz ? `<div class="small text-muted mt-3"><i class="fa-regular fa-clock me-1"></i>Times are in the church’s local time (${esc(d.church.tz.replace("_", " "))}).</div>` : ""}</div>`;
  },
  events(d) {
    const card = (e, past) => { const x = atUtc(e.starts); return `<div class="card p-3 mb-3 ${past ? "opacity-75" : ""}">${e.image ? `<img class="evimg" src="${esc(e.image)}" alt="">` : ""}<div class="evcard"><div class="evdate"><b>${x.getDate()}</b><small>${x.toLocaleString([], {month: "short"})}</small></div><div class="flex-grow-1"><div class="fw-bold">${esc(e.title)}</div><div class="small text-muted">${x.toLocaleString([], {weekday: "long", hour: "numeric", minute: "2-digit"})}${e.place ? " · " + esc(e.place) : ""}</div>${e.about ? `<p class="small mb-2 mt-1" style="white-space:pre-wrap">${esc(e.about)}</p>` : ""}${past ? "" : `<button class="btn btn-sm ${e.mine ? "btn-success" : "btn-ch"} mt-1" data-ch="rsvp" data-id="${e.id}">${e.mine ? '<i class="fa-solid fa-check me-1"></i>You’re going' : "I’m going"}</button> <span class="small text-muted ms-1">${e.going} going</span>`}</div></div></div>`; };
    return (d.events.map(e => card(e, false)).join("") || '<div class="card p-4 text-center text-muted">No upcoming events yet.</div>') + (d.recent.length ? `<h6 class="text-muted fw-bold mt-3">RECENT</h6>${d.recent.map(e => card(e, true)).join("")}` : "");
  },
  sermons(d) {
    return d.sermons.map(s => { const id = ytId(s.link); return `<div class="card p-3 mb-3">${id ? `<div class="sermthumb mb-2" id="sm${s.id}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt=""><button data-ch="play" data-id="${s.id}" data-y="${id}" aria-label="Play"><i class="fa-solid fa-play"></i></button></div>` : ""}
      <div class="fw-bold">${esc(s.title)}</div><div class="small text-muted">${esc(s.speaker || "")}${s.speaker ? " · " : ""}${new Date(s.day + "T12:00:00").toLocaleDateString([], {day: "numeric", month: "long", year: "numeric"})}</div>
      ${s.audio ? `<audio class="w-100 mt-2" src="${esc(s.audio)}" controls preload="none"></audio>` : ""}${!id && goodHref(s.link) ? `<a class="btn btn-light btn-sm mt-2" href="${esc(s.link)}" target="_blank" rel="noopener"><i class="fa-solid fa-arrow-up-right-from-square me-1"></i>Open</a>` : ""}</div>`; }).join("") || '<div class="card p-4 text-center text-muted">No sermons shared yet.</div>';
  },
  gallery(d) { return d.photos.length ? `<div class="card p-3 mb-3"><div class="gal">${d.photos.map(p => `<img src="${esc(p.url)}" alt="${esc(p.caption || "")}" data-ch="zoom" data-src="${esc(p.url)}">`).join("")}</div></div>` : '<div class="card p-4 text-center text-muted">No photos yet.</div>'; },
  team(d) { return d.team.length ? `<div class="row g-2">${d.team.map(t => `<div class="col-6"><div class="card p-3 tmcard h-100">${t.photo ? `<img src="${esc(t.photo)}" alt="">` : '<div class="ph"><i class="fa-solid fa-user"></i></div>'}<div class="fw-bold">${esc(t.name)}</div><div class="small text-muted">${esc(t.role || "")}</div>${t.bio ? `<div class="small mt-1">${esc(t.bio)}</div>` : ""}</div></div>`).join("")}</div>` : '<div class="card p-4 text-center text-muted">No team members added yet.</div>'; },
};

async function churchOpen(id) {
  const d = await api("church/" + id); if (!CP || CP.church.id !== d.church.id) ctab = "home"; CP = d;
  const c = d.church, col = /^#[0-9a-f]{6}$/i.test(c.color || "") ? c.color : "#6d3fd0";
  const tabs = [["home", "fa-house", "Home"], ["programs", "fa-calendar-week", "Programs", d.programs.length], ["events", "fa-calendar-days", "Events", d.events.length], ["sermons", "fa-microphone-lines", "Sermons", d.sermons.length], ["gallery", "fa-images", "Gallery", d.photos.length], ["team", "fa-people-group", "Team", d.team.length], ["posts", "fa-comments", "Posts"]]
    .filter(t => t[3] === undefined || t[3] || d.can_edit);
  $("#ghead").innerHTML = `<div class="chpage" style="--ch:${col}"><div class="card mb-3 overflow-hidden"><div class="chcover" style="${c.cover ? `background-image:url('${esc(c.cover)}')` : `background:linear-gradient(135deg,${col},#24115c)`}"></div>
    <div class="p-3 pt-0"><div class="d-flex align-items-end gap-3 chhead"><div class="chlogo">${c.logo ? `<img src="${esc(c.logo)}" alt="">` : '<i class="fa-solid fa-church"></i>'}</div>
      <div class="flex-grow-1 pb-1" style="min-width:0"><h4 class="mb-0 brandfont">${esc(c.name)} ${c.verified ? '<i class="fa-solid fa-circle-check text-primary fs-6" title="Verified church"></i>' : ""}</h4><div class="small text-muted">${esc(c.tagline || "")}</div></div></div>
      <div class="mt-2">${c.denom ? `<span class="chip">${esc(c.denom)}</span>` : ""}<span class="chip"><i class="fa-solid fa-location-dot"></i> ${esc(c.city || "")}</span><span class="chip"><i class="fa-solid fa-users"></i> ${d.n} members</span></div>
      <div class="d-flex flex-wrap gap-2 mt-3"><button class="btn ${d.joined ? "btn-light" : "btn-ch"}" data-a="join" data-id="${c.id}">${d.joined ? '<i class="fa-solid fa-check me-1"></i>Joined' : '<i class="fa-solid fa-plus me-1"></i>Join'}</button>
        <a class="btn btn-light" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQ(c))}"><i class="fa-solid fa-route me-1"></i>Directions</a>
        ${c.phone ? `<a class="btn btn-light" href="tel:${esc(c.phone)}"><i class="fa-solid fa-phone"></i></a>` : ""}
        <button class="btn btn-light" data-a="gcopy" data-link="${esc(location.origin + "/#/group/" + c.id)}" data-name="${esc(c.name)}" aria-label="Share"><i class="fa-solid fa-share-nodes"></i></button>
        ${d.can_edit ? `<a class="btn btn-dark" href="#/cstudio/${c.id}"><i class="fa-solid fa-sliders me-1"></i>Manage page</a>` : `<button class="btn btn-light" data-s="report" data-k="church" data-id="${c.id}" data-u="${c.owner_id || 0}" data-n="${esc(c.name)}" aria-label="Report"><i class="fa-regular fa-flag"></i></button>`}</div></div></div>
    ${c.announcement ? `<div class="chbar"><i class="fa-solid fa-bullhorn"></i><span>${esc(c.announcement)}</span></div>` : ""}
    <div class="chtabs" id="chtabs">${tabs.map(t => `<button data-ch="tab" data-t="${t[0]}" class="${t[0] === ctab ? "on" : ""}"><i class="fa-solid ${t[1]} me-1"></i>${t[2]}</button>`).join("")}</div><div id="ctabbody"></div></div>`;
  $("#ghead").onclick = async e => {
    const b = e.target.closest("[data-ch]"); if (!b) return; e.preventDefault(); const k = b.dataset;
    if (k.ch === "tab") return showCTab(k.t);
    if (k.ch === "zoom") { document.body.insertAdjacentHTML("beforeend", `<div id="lightbox"><img src="${esc(k.src)}" alt=""></div>`); $("#lightbox").onclick = () => $("#lightbox").remove(); return; }
    if (k.ch === "play") { $("#sm" + k.id).innerHTML = `<iframe src="${esc(embedUrl("yt:" + k.y))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="width:100%;height:100%;border:0" title="Sermon"></iframe>`; return; }
    if (k.ch === "rsvp") { try { await api("church/event/" + k.id + "/rsvp", "POST"); } catch (_) { return; } CP = await api("church/" + CP.church.id); return showCTab("events"); }
  };
  showCTab(ctab);
}
function showCTab(t) {
  ctab = t; const posts = t === "posts";
  document.querySelectorAll("#chtabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t));
  $("#composer").classList.toggle("d-none", !(posts && CP.joined)); $("#feed").classList.toggle("d-none", !posts);
  $("#ctabbody").innerHTML = !posts ? ctabs[t](CP) : CP.joined ? "" : '<div class="alert alert-light"><i class="fa-solid fa-lock me-1"></i>Join this church to post in its community feed.</div>';
}

// ---- Church Studio: where a church team customises its page
const STUDIO_ID = () => CP && CP.church.id;
async function studioPage(id) {
  const d = await api("church/" + id), box = $("#v-cstudio"); CP = d;
  if (!d.can_edit) return box.innerHTML = '<div class="card p-4 text-center">Only this church’s team can edit this page.</div>';
  const c = d.church, s = c.social || {}, tz = c.tz || Intl.DateTimeFormat().resolvedOptions().timeZone, col = c.color || "#6d3fd0";
  const fi = (k, label, v, o = {}) => `<div class="mb-2"><label class="small text-muted">${label}</label><input class="form-control" id="s_${k}" type="${o.type || "text"}" value="${esc(v || "")}" placeholder="${o.ph || ""}" maxlength="${o.max || 200}"></div>`;
  const ta = (k, label, v, rows, max) => `<div class="mb-2"><label class="small text-muted">${label}</label><textarea class="form-control" id="s_${k}" rows="${rows}" maxlength="${max}">${esc(v || "")}</textarea></div>`;
  const card = (title, icon, body) => `<div class="card p-3 mb-3"><h6 class="mb-3"><i class="fa-solid ${icon} me-2 text-primary"></i>${title}</h6>${body}</div>`;
  const del = (act, id) => `<button class="btn btn-sm btn-light text-danger" data-cs="${act}" data-id="${id}" aria-label="Delete"><i class="fa-regular fa-trash-can"></i></button>`;
  box.innerHTML = `<div class="d-flex align-items-center gap-2 mb-3"><a href="#/group/${id}" class="btn btn-light btn-sm"><i class="fa-solid fa-chevron-left me-1"></i>View page</a><h5 class="brandfont mb-0 flex-grow-1">Church Studio</h5></div>
  ${card("Branding", "fa-palette", `<div class="cvprev mb-2" style="${c.cover ? `background-image:url('${esc(c.cover)}');background-size:cover;background-position:center` : `background:linear-gradient(135deg,${col},#24115c)`}"></div>
    <div class="d-flex gap-2 flex-wrap align-items-center mb-3"><label class="btn btn-light btn-sm mb-0"><i class="fa-regular fa-image me-1"></i>Cover photo<input type="file" accept="image/*" hidden data-csf="cover"></label>
      <label class="btn btn-light btn-sm mb-0"><i class="fa-solid fa-church me-1"></i>Logo<input type="file" accept="image/*" hidden data-csf="logo"></label>${c.logo ? `<img src="${esc(c.logo)}" width="36" height="36" style="border-radius:10px;object-fit:cover" alt="">` : ""}
      ${c.cover || c.logo ? `<button class="btn btn-sm btn-light text-danger" data-cs="rmimg" data-id="${c.cover ? "cover" : "logo"}">Remove ${c.cover ? "cover" : "logo"}</button>` : ""}</div>
    ${fi("name", "Church name", c.name, {max: 80})}${fi("tagline", "Tagline", c.tagline, {ph: "e.g. A family where everyone belongs", max: 120})}
    <label class="small text-muted">Accent colour</label><div class="d-flex gap-2 align-items-center flex-wrap mb-3" id="swc">${CHCOLORS.map(x => `<button type="button" class="swc ${x === col ? "on" : ""}" style="background:${x}" data-cs="color" data-id="${x}"></button>`).join("")}<input type="color" id="s_color" value="${col}" aria-label="Custom colour"></div>
    <button class="btn btn-mcw btn-sm" data-cs="brand">Save branding</button>`)}
  ${card("About your church", "fa-circle-info", `${ta("welcome", "A word of welcome (from your pastor)", c.welcome, 3, 800)}${ta("about", "About us", c.about, 4, 1500)}${ta("mission", "Our mission", c.mission, 2, 500)}${fi("announcement", "Announcement bar (shows at the top of your page)", c.announcement, {max: 160})}${fi("languages", "Languages", c.languages, {ph: "English, Yorùbá, Pidgin", max: 100})}${fi("denom", "Denomination", c.denom, {max: 40})}<button class="btn btn-mcw btn-sm" data-cs="about">Save</button>`)}
  ${card("Contact & links", "fa-address-book", `${fi("address", "Street address", c.address, {max: 160})}<div class="row g-2"><div class="col-6">${fi("city", "City", c.city, {max: 60})}</div><div class="col-6">${fi("phone", "Phone", c.phone, {max: 40})}</div><div class="col-6">${fi("email", "Email", c.email, {type: "email"})}</div><div class="col-6">${fi("website", "Website", c.website, {ph: "https://"})}</div></div>
    ${fi("give_url", "Giving page link (your own online giving page)", c.give_url, {ph: "https://"})}<div class="row g-2">${["facebook", "instagram", "youtube", "x", "tiktok"].map(k => `<div class="col-6">${fi("so_" + k, k[0].toUpperCase() + k.slice(1) + " link", s[k], {ph: "https://"})}</div>`).join("")}<div class="col-6">${fi("so_whatsapp", "WhatsApp number", (s.whatsapp || "").replace("https://wa.me/", ""), {ph: "2348012345678"})}</div></div>
    ${fi("tz", "Church time zone (used for your program times)", tz, {max: 60})}<button class="btn btn-light btn-sm mb-2" data-cs="pin"><i class="fa-solid fa-location-crosshairs me-1"></i>${c.lat != null ? "Update map pin to where I am now" : "Drop map pin where I am now"}</button><br><button class="btn btn-mcw btn-sm" data-cs="contact">Save contact details</button>`)}
  ${card("Weekly programs", "fa-calendar-week", `${d.programs.map(p => `<div class="d-flex align-items-center gap-2 py-1 border-bottom"><div class="flex-grow-1 small"><b>${DAYS[p.day]} ${tm(p.start)}</b> · ${esc(p.title)} <span class="text-muted">${PKIND[p.kind][1]}</span></div>${del("delprog", p.id)}</div>`).join("") || '<p class="small text-muted">No programs yet.</p>'}
    <div class="row g-2 mt-1"><div class="col-6"><select id="p_day" class="form-select">${DAYS.map((n, i) => `<option value="${i}">${n}</option>`).join("")}</select></div><div class="col-6"><input id="p_start" type="time" class="form-control" value="09:00"></div>
    <div class="col-12"><input id="p_title" class="form-control" placeholder="e.g. Sunday Worship Service" maxlength="60"></div><div class="col-6"><select id="p_kind" class="form-select">${Object.entries(PKIND).map(([k, v]) => `<option value="${k}">${v[1]}</option>`).join("")}</select></div>
    <div class="col-6"><select id="p_min" class="form-select">${[60, 90, 120, 150, 180].map(m => `<option value="${m}" ${m === 90 ? "selected" : ""}>${m} minutes</option>`).join("")}</select></div>
    <div class="col-12"><input id="p_note" class="form-control" placeholder="Note (optional)" maxlength="160"></div><div class="col-12"><input id="p_link" class="form-control" placeholder="Online link (optional)"></div></div><button class="btn btn-mcw btn-sm mt-2" data-cs="addprog">Add program</button>`)}
  ${card("Events", "fa-calendar-days", `${d.events.map(e => `<div class="d-flex align-items-center gap-2 py-1 border-bottom"><div class="flex-grow-1 small"><b>${esc(e.title)}</b> · ${atUtc(e.starts).toLocaleString([], {dateStyle: "medium", timeStyle: "short"})} · ${e.going} going</div>${del("delev", e.id)}</div>`).join("") || '<p class="small text-muted">No upcoming events.</p>'}
    <div class="row g-2 mt-1"><div class="col-12"><input id="e_title" class="form-control" placeholder="Event title" maxlength="80"></div><div class="col-6"><input id="e_when" type="datetime-local" class="form-control"></div><div class="col-6"><input id="e_place" class="form-control" placeholder="Place" maxlength="120"></div>
    <div class="col-12"><textarea id="e_about" class="form-control" rows="2" placeholder="Details" maxlength="600"></textarea></div><div class="col-12"><input id="e_img" type="file" accept="image/*" class="form-control"></div></div><button class="btn btn-mcw btn-sm mt-2" data-cs="addev">Publish event</button><div class="small text-muted mt-1">Members get a notification.</div>`)}
  ${card("Sermons", "fa-microphone-lines", `${d.sermons.map(x => `<div class="d-flex align-items-center gap-2 py-1 border-bottom"><div class="flex-grow-1 small"><b>${esc(x.title)}</b> <span class="text-muted">${esc(x.speaker || "")}</span></div>${del("delserm", x.id)}</div>`).join("") || '<p class="small text-muted">No sermons yet.</p>'}
    <div class="row g-2 mt-1"><div class="col-12"><input id="m_title" class="form-control" placeholder="Sermon title" maxlength="100"></div><div class="col-6"><input id="m_speaker" class="form-control" placeholder="Speaker" maxlength="60"></div><div class="col-6"><input id="m_day" type="date" class="form-control"></div>
    <div class="col-12"><input id="m_link" class="form-control" placeholder="YouTube or other link (optional)"></div><div class="col-12"><label class="small text-muted">Or upload audio (up to 10 MB)</label><input id="m_audio" type="file" accept="audio/*" class="form-control"></div></div><button class="btn btn-mcw btn-sm mt-2" data-cs="addserm">Add sermon</button>`)}
  ${card("Photo gallery", "fa-images", `<div class="d-flex flex-wrap gap-2 mb-2">${d.photos.map(p => `<div class="position-relative"><img src="${esc(p.url)}" width="84" height="84" style="object-fit:cover;border-radius:12px" alt=""><button class="btn btn-sm btn-dark rounded-circle position-absolute top-0 end-0 m-1 p-0" style="width:24px;height:24px" data-cs="delphoto" data-id="${p.id}"><i class="fa-solid fa-xmark" style="font-size:11px"></i></button></div>`).join("") || '<p class="small text-muted">No photos yet.</p>'}</div>
    <input id="g_files" type="file" accept="image/*" multiple class="form-control mb-2"><button class="btn btn-mcw btn-sm" data-cs="addphoto">Upload photos</button><span class="small text-muted ms-2">up to 24, six at a time</span>`)}
  ${card("Leadership team", "fa-people-group", `${d.team.map(t => `<div class="d-flex align-items-center gap-2 py-1 border-bottom"><div class="flex-grow-1 small"><b>${esc(t.name)}</b> <span class="text-muted">${esc(t.role || "")}</span></div>${del("delteam", t.id)}</div>`).join("") || '<p class="small text-muted">No team members yet.</p>'}
    <div class="row g-2 mt-1"><div class="col-6"><input id="t_name" class="form-control" placeholder="Name" maxlength="60"></div><div class="col-6"><input id="t_role" class="form-control" placeholder="Role, e.g. Senior Pastor" maxlength="60"></div><div class="col-12"><input id="t_bio" class="form-control" placeholder="Short bio" maxlength="240"></div><div class="col-12"><input id="t_photo" type="file" accept="image/*" class="form-control"></div></div><button class="btn btn-mcw btn-sm mt-2" data-cs="addteam">Add team member</button>`)}
  ${card("Page managers", "fa-user-shield", `<p class="small text-muted">Managers can edit this page. ${d.is_owner || d.site_admin ? "" : "Only the owner can add or remove managers."}</p>${d.admins.map(a => `<div class="d-flex align-items-center gap-2 py-1">${av(a.name, 30, a.photo)}<div class="flex-grow-1 small">${esc(a.name)} <span class="text-muted">@${esc(a.handle || "")}</span></div>${d.is_owner || d.site_admin ? del("deladmin", a.id) : ""}</div>`).join("") || '<p class="small text-muted">No extra managers.</p>'}
    ${d.is_owner || d.site_admin ? `<div class="input-group input-group-sm mt-2"><input id="a_handle" class="form-control" placeholder="@handle of a member"><button class="btn btn-mcw" data-cs="addadmin">Add manager</button></div>` : ""}`)}
  ${d.is_owner || d.site_admin || d.site_mod ? card("Ownership & verification", "fa-certificate", `${d.site_mod ? `<button class="btn btn-sm ${c.verified ? "btn-success" : "btn-light"} mb-2" data-cs="verify">${c.verified ? '<i class="fa-solid fa-circle-check me-1"></i>Verified (tap to remove)' : "Mark as verified church"}</button><br>` : ""}
    ${d.is_owner || d.site_admin ? `<div class="input-group input-group-sm mb-2"><input id="o_handle" class="form-control" placeholder="Transfer ownership to @handle"><button class="btn btn-light" data-cs="owner">Transfer</button></div><button class="btn btn-sm btn-outline-danger" data-cs="delchurch">Delete this church page</button>` : ""}`) : ""}`;
}
const studioAct = {
  brand: id => api(`church/${id}`, "PUT", {name: $("#s_name").value, tagline: $("#s_tagline").value, color: $("#s_color").value}),
  about: id => api(`church/${id}`, "PUT", {welcome: $("#s_welcome").value, about: $("#s_about").value, mission: $("#s_mission").value, announcement: $("#s_announcement").value, languages: $("#s_languages").value, denom: $("#s_denom").value}),
  contact: id => api(`church/${id}`, "PUT", {address: $("#s_address").value, city: $("#s_city").value, phone: $("#s_phone").value, email: $("#s_email").value, website: $("#s_website").value, give_url: $("#s_give_url").value, tz: $("#s_tz").value,
    social: Object.fromEntries(["facebook", "instagram", "youtube", "x", "tiktok", "whatsapp"].map(k => [k, $("#s_so_" + k).value]))}),
  pin: id => new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok(api(`church/${id}`, "PUT", {lat: p.coords.latitude, lng: p.coords.longitude})), () => { note("Allow location access to drop a pin."); no(); }) : (note("Location isn’t available on this device."), no())),
  color: (id, v) => { $("#s_color").value = v; document.querySelectorAll("#swc .swc").forEach(b => b.classList.toggle("on", b.dataset.id === v)); return null; },
  rmimg: (id, v) => api(`church/${id}/image/${v}`, "DELETE"),
  addprog: id => api(`church/${id}/programs`, "POST", {day: +$("#p_day").value, start: $("#p_start").value, minutes: +$("#p_min").value, title: $("#p_title").value, kind: $("#p_kind").value, note: $("#p_note").value, link: $("#p_link").value}),
  delprog: (id, v) => api(`church/program/${v}`, "DELETE"),
  addev: id => { const fd = new FormData(), w = $("#e_when").value; fd.append("title", $("#e_title").value); fd.append("starts", w ? new Date(w).toISOString().slice(0, 16).replace("T", " ") : ""); fd.append("place", $("#e_place").value); fd.append("about", $("#e_about").value); if ($("#e_img").files[0]) fd.append("image", $("#e_img").files[0]); return upl(`church/${id}/events`, fd); },
  delev: (id, v) => api(`church/event/${v}`, "DELETE"),
  addserm: id => { const fd = new FormData(); fd.append("title", $("#m_title").value); fd.append("speaker", $("#m_speaker").value); fd.append("day", $("#m_day").value); fd.append("link", $("#m_link").value); if ($("#m_audio").files[0]) fd.append("audio", $("#m_audio").files[0]); return upl(`church/${id}/sermons`, fd); },
  delserm: (id, v) => api(`church/sermon/${v}`, "DELETE"),
  addphoto: id => { const fd = new FormData(); [...$("#g_files").files].slice(0, 6).forEach(f => fd.append("file", f)); return upl(`church/${id}/photos`, fd); },
  delphoto: (id, v) => api(`church/photo/${v}`, "DELETE"),
  addteam: id => { const fd = new FormData(); fd.append("name", $("#t_name").value); fd.append("role", $("#t_role").value); fd.append("bio", $("#t_bio").value); if ($("#t_photo").files[0]) fd.append("photo", $("#t_photo").files[0]); return upl(`church/${id}/team`, fd); },
  delteam: (id, v) => api(`church/team/${v}`, "DELETE"),
  addadmin: id => api(`church/${id}/admins`, "POST", {handle: $("#a_handle").value}),
  deladmin: (id, v) => api(`church/${id}/admins/${v}`, "DELETE"),
  verify: id => api(`church/${id}/verify`, "POST", {verified: !CP.church.verified}),
  owner: id => api(`church/${id}/owner`, "POST", {handle: $("#o_handle").value}),
  delchurch: async id => { if (!confirm("Delete this church page, its photos, events and its community feed? This can’t be undone.")) return null; await api(`church/${id}`, "DELETE"); location.hash = "#/churches"; return "gone"; },
};
$("#v-cstudio").onclick = async e => {
  const b = e.target.closest("[data-cs]"); if (!b) return; const id = STUDIO_ID(), act = b.dataset.cs, y = scrollY;
  try { const r = await studioAct[act](id, b.dataset.id); if (r === "gone") return; if (act === "color") return; note(act.startsWith("add") || ["brand", "about", "contact", "pin"].includes(act) ? "Saved." : "Done."); } catch (_) { return; }
  await studioPage(id); scrollTo(0, y);
};
$("#v-cstudio").onchange = async e => {
  const f = e.target.closest("[data-csf]"); if (!f || !f.files[0]) return; const id = STUDIO_ID(), fd = new FormData(), y = scrollY;
  fd.append("kind", f.dataset.csf); fd.append("file", f.files[0]);
  try { await upl(`church/${id}/image`, fd); note("Photo updated."); } catch (_) { return; }
  await studioPage(id); scrollTo(0, y);
};
