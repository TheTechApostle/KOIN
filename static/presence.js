// ---- KOIN: online status (green dot, "Active 5m ago", Online now)
const avp = (name, size, photo, id) => `<span class="avw" data-pid="${id}">${av(name, size, photo)}</span>`;
const pst = id => `<span class="pstat" data-pid="${id}"></span>`;
async function paintPresence(root = document) {
  const els = [...root.querySelectorAll("[data-pid]")], ids = [...new Set(els.map(e => e.dataset.pid))].slice(0, 60); if (!ids.length || !me.id) return;
  let st; try { st = await (await fetch("/api/presence?ids=" + ids.join(","))).json(); } catch (_) { return; }
  els.forEach(e => {
    const s = st[e.dataset.pid];
    if (e.classList.contains("avw")) { const d = e.querySelector(".odot"); if (s && s.online && !d) e.insertAdjacentHTML("beforeend", '<i class="odot"></i>'); else if (!(s && s.online) && d) d.remove(); }
    else e.innerHTML = !s ? "" : s.online ? '<span class="on"><i class="fa-solid fa-circle" style="font-size:7px"></i> Online</span>' : s.last ? (a => a === "just now" ? "Active just now" : "Active " + a + " ago")(ago(s.last)) : "";
  });
}
function renderOnline(r) {
  const box = $("#onl"); if (!box) return;
  box.innerHTML = !r.show ? '<div class="small text-muted mt-2">Turn on “Show when I’m online” in Settings to see who is active.</div>'
    : r.online.map(p => `<a class="d-flex gap-2 align-items-center text-decoration-none text-dark mt-2" href="#/profile/${p.id}"><span class="avw">${av(p.name, 34, p.photo)}<i class="odot"></i></span><span class="small fw-semibold">${esc(p.name)}</span></a>`).join("") || '<div class="small text-muted mt-2">No friends are online right now.</div>';
}
let lastPing = 0;
async function presenceTick(force) {
  if (!me.id || (!force && Date.now() - lastPing < 25000)) return; lastPing = Date.now();
  try { renderOnline(await (await fetch("/api/ping", {method: "POST"})).json()); } catch (_) {}
}
setInterval(() => { if (!document.hidden) presenceTick(true); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) presenceTick(); });
document.addEventListener("change", async e => {
  if (e.target.id !== "showon") return;
  try { await api("me/presence", "PUT", {show: e.target.checked}); } catch (_) { return; }
  await who(); presenceTick(true); note(e.target.checked ? "Your activity status is on." : "Your activity status is off.");
});
