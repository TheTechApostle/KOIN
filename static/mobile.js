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

// keep the verse of the week at the top of the feed on phones, and in the side column on large screens
const wk = $(".wk"), wkHome = wk.parentElement, wkNext = wk.nextElementSibling, wkMq = matchMedia("(max-width: 991.98px)");
const placeWk = () => wkMq.matches ? $("#v-feed").prepend(wk) : wkHome.insertBefore(wk, wkNext);
wkMq.addEventListener("change", placeWk); placeWk();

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
