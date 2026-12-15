// ---- KOIN: mobile polish (bottom sheets, search, install, keyboard, offline)
if (window.bootstrap) bootstrap.Dropdown.Default.popperConfig = c => ({...c, strategy: "fixed"});

// dim the page behind dropdown sheets
document.body.insertAdjacentHTML("beforeend", '<div id="ddback"></div>');
document.addEventListener("show.bs.dropdown", () => document.body.classList.add("dd-open"));
document.addEventListener("hidden.bs.dropdown", () => document.body.classList.remove("dd-open"));

// search icon opens a full-width search row on phones
$("#qbtn").onclick = () => { const t = $(".topbar"); t.classList.toggle("qopen"); if (t.classList.contains("qopen")) $("#q").focus(); };
document.addEventListener("click", e => { if (!e.target.closest(".topbar")) $(".topbar").classList.remove("qopen"); });
addEventListener("hashchange", () => $(".topbar").classList.remove("qopen"));

// More sheet: close it when something inside is tapped
$("#moreSheet").addEventListener("click", e => { if (e.target.closest("a.tile, button.tile")) { const o = bootstrap.Offcanvas.getInstance($("#moreSheet")); if (o) o.hide(); } });


// hide the bottom bar while the on-screen keyboard is open
if (window.visualViewport) visualViewport.addEventListener("resize", () => document.body.classList.toggle("kb", visualViewport.height < innerHeight * 0.78));

// install as an app (Android/Chrome prompt, iPhone instructions) and offline notices
let dip = null; const tile = $("#tileinstall"), standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); dip = e; tile.classList.remove("d-none"); });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone) tile.classList.remove("d-none");
tile.onclick = async () => { if (dip) { dip.prompt(); await dip.userChoice; dip = null; tile.classList.add("d-none"); } else note("Tap the Share button, then “Add to Home Screen”."); };
addEventListener("appinstalled", () => tile.classList.add("d-none"));
addEventListener("offline", () => note("You’re offline. Some things won’t load."));
addEventListener("online", () => note("You’re back online."));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

// ---- right column as a pop-up "Discover" sheet on phones and tablets (it used to be hidden)
const discSet = on => document.body.classList.toggle("disc-open", on);
document.addEventListener("click", e => { const t = e.target.closest("[data-disc]"); if (t) discSet(t.dataset.disc === "open"); });
addEventListener("hashchange", () => discSet(false));
addEventListener("keydown", e => { if (e.key === "Escape") discSet(false); });
const rc = $("#rightcol"); if (rc) { let y0 = null; rc.addEventListener("touchstart", e => { y0 = rc.scrollTop <= 0 ? e.touches[0].clientY : null; }, {passive: true}); rc.addEventListener("touchend", e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) discSet(false); y0 = null; }); }
// sticky offsets follow the real top-bar height
const tbh = () => { const t = $(".topbar"); if (t) document.documentElement.style.setProperty("--tbh", t.offsetHeight + "px"); };
tbh(); addEventListener("resize", tbh); if (document.fonts && document.fonts.ready) document.fonts.ready.then(tbh);
