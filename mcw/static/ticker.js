// ---- KOIN: verse of the week marquee
function verseLayout() {
  const tr = $("#vttrack"), g = $("#vtgroup"), view = $(".vtview");
  if (!tr || !g || !g.textContent.trim() || !g.offsetWidth || !view.offsetWidth) return;       // hidden or not loaded yet
  tr.querySelectorAll(".vtclone").forEach(x => x.remove());
  const unit = g.offsetWidth, k = Math.max(1, Math.ceil(view.offsetWidth / unit));              // enough copies to fill the strip twice over
  for (let i = 1; i < k * 2; i++) {
    const c = g.cloneNode(true); c.removeAttribute("id"); c.classList.add("vtclone"); c.setAttribute("aria-hidden", "true");
    c.querySelectorAll("[id]").forEach(e => e.removeAttribute("id")); tr.appendChild(c);
  }
  tr.style.setProperty("--vtdur", Math.max(18, (unit * k) / 55) + "s");                         // about 55 pixels per second
}
let vtTimer = null;
addEventListener("resize", () => { clearTimeout(vtTimer); vtTimer = setTimeout(verseLayout, 200); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(verseLayout);
$(".vtview").onclick = () => $("#vttrack").classList.toggle("paused");
