// ---- @mentions, #hashtags, suggestions, trending topics, post and topic pages
const rich = s => esc(s)
  .replace(/(^|[\s(])@([a-z0-9_]{3,20})\b/gi, (m, a, h) => `${a}<a href="#/u/${h.toLowerCase()}" class="mention">@${h}</a>`)
  .replace(/(^|[\s(])#([\p{L}\p{N}_]{2,30})/gu, (m, a, t) => /^\d+$/.test(t) ? m : `${a}<a href="#/tag/${encodeURIComponent(t.toLowerCase())}" class="htag">#${t}</a>`);

// suggestion box while typing @ or #
let sg = {el: null, items: [], i: 0, trig: "", tokenLen: 0}, sgTimer = null;
document.body.insertAdjacentHTML("beforeend", '<div id="sugg" class="sugg d-none"></div>');
const sgClose = () => { $("#sugg").classList.add("d-none"); sg.items = []; };
const paintSg = () => $("#sugg").innerHTML = sg.items.map((it, i) => `<div class="sg ${i === sg.i ? "on" : ""}" data-i="${i}">${it.html}</div>`).join("");
document.addEventListener("input", e => {
  const el = e.target; if (!el.matches || !el.matches("#ptext, .cin")) return;
  const m = el.value.slice(0, el.selectionStart).match(/(^|[\s(])([@#])([\p{L}\p{N}_]*)$/u);
  if (!m) return sgClose();
  clearTimeout(sgTimer);
  sgTimer = setTimeout(async () => {
    const trig = m[2], q = m[3]; let items;
    try {
      items = trig === "@"
        ? (await api("mention?q=" + encodeURIComponent(q))).map(u => ({v: u.handle, html: `${av(u.name, 28, u.photo)}<div class="ms-2"><b>${esc(u.name)}</b> <small class="text-muted">@${esc(u.handle)}</small></div>`}))
        : (await api("tags?q=" + encodeURIComponent(q))).map(t => ({v: t.tag, html: `<i class="fa-solid fa-hashtag text-primary me-2"></i><b>${esc(t.tag)}</b><small class="text-muted ms-2">${t.n} ${t.n === 1 ? "post" : "posts"}</small>`}));
    } catch (_) { return sgClose(); }
    if (trig === "#" && q && !/^\d+$/.test(q) && !items.some(i => i.v === q.toLowerCase())) items.unshift({v: q.toLowerCase(), html: `<i class="fa-solid fa-hashtag text-primary me-2"></i><b>${esc(q.toLowerCase())}</b><small class="text-muted ms-2">new topic</small>`});
    if (!items.length) return sgClose();
    sg = {el, items, i: 0, trig, tokenLen: trig.length + q.length};
    const r = el.getBoundingClientRect(), box = $("#sugg"), vv = window.visualViewport, vw = innerWidth, w = Math.min(Math.max(240, r.width), vw - 16);
    paintSg(); box.classList.remove("d-none"); box.style.width = w + "px"; box.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + "px";
    const h2 = box.offsetHeight, limit = vv ? vv.offsetTop + vv.height : innerHeight;
    box.style.top = (r.bottom + 4 + h2 > limit - 8 ? Math.max(8, r.top - h2 - 4) : r.bottom + 4) + "px";
  }, 150);
});
function sgPick(i) {
  const it = sg.items[i], el = sg.el; if (!it) return;
  const pos = el.selectionStart, before = el.value.slice(0, pos - sg.tokenLen) + sg.trig + it.v + " ";
  el.value = before + el.value.slice(pos); el.setSelectionRange(before.length, before.length); el.focus();
  sgClose(); el.dispatchEvent(new Event("input", {bubbles: true}));
}
$("#sugg").addEventListener("mousedown", e => { const d = e.target.closest(".sg"); if (d) { e.preventDefault(); sgPick(+d.dataset.i); } });
document.addEventListener("keydown", e => {
  if ($("#sugg").classList.contains("d-none") || !sg.items.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sg.i = (sg.i + (e.key === "ArrowDown" ? 1 : sg.items.length - 1)) % sg.items.length; paintSg(); }
  else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); sgPick(sg.i); }
  else if (e.key === "Escape") sgClose();
}, true);
document.addEventListener("click", e => { if (!e.target.closest("#sugg")) sgClose(); });

// trending topics (right column)
async function trendLoad() {
  const ts = await api("tags");
  $("#trend").innerHTML = ts.map(t => `<a class="trow" href="#/tag/${encodeURIComponent(t.tag)}"><span><i class="fa-solid fa-hashtag text-primary"></i> ${esc(t.tag)}</span><small class="text-muted">${t.n}</small></a>`).join("") || '<div class="small text-muted">Add a # to a post to start a topic.</div>';
}

// pages: a topic, a single post, a person by @handle
async function tagPage(t) {
  t = decodeURIComponent(t).toLowerCase();
  $("#v-post").innerHTML = `<div class="card p-3 mb-3 d-flex flex-row align-items-center gap-3"><div class="cicon"><i class="fa-solid fa-hashtag"></i></div><div><h5 class="mb-0 brandfont">#${esc(t)}</h5><div class="small text-muted">Posts about this topic</div></div></div><div id="tfeed"></div>`;
  render("#tfeed", "tag=" + encodeURIComponent(t));
}
function postPage(id) {
  $("#v-post").innerHTML = '<a href="#/feed" class="small text-decoration-none d-inline-block mb-2"><i class="fa-solid fa-chevron-left"></i> Back to feed</a><div id="tfeed"></div>';
  render("#tfeed", "post=" + encodeURIComponent(id));
}
async function userByHandle(h) { const u = await api("u/" + encodeURIComponent(h)); location.replace("#/profile/" + u.id); }

// search box: #topics as well as people and @handles
const oldQ = $("#q").oninput;
$("#q").oninput = async e => {
  const v = e.target.value.trim(); if (!v.startsWith("#")) return oldQ(e);
  const r = $("#qres"); if (v.length < 2) return r.classList.add("d-none");
  const ts = await api("tags?q=" + encodeURIComponent(v.slice(1)));
  r.innerHTML = ts.map(t => `<a class="list-group-item list-group-item-action" href="#/tag/${encodeURIComponent(t.tag)}"><i class="fa-solid fa-hashtag text-primary me-1"></i>${esc(t.tag)} <small class="text-muted">${t.n}</small></a>`).join("")
    || `<a class="list-group-item list-group-item-action" href="#/tag/${encodeURIComponent(v.slice(1).toLowerCase())}">Open #${esc(v.slice(1))}</a>`;
  r.classList.remove("d-none");
};
