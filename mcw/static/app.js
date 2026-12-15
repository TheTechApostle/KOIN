const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
async function api(p, m = "GET", b) {
  const r = await fetch("/api/" + p, {method: m, headers: {"Content-Type": "application/json"}, body: b ? JSON.stringify(b) : undefined});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { note(j.error || "Something went wrong"); throw new Error(j.error); }
  return j;
}
function note(t) { const m = $("#msg"); m.textContent = t; m.classList.remove("d-none"); setTimeout(() => m.classList.add("d-none"), 4000); }

// ---- voice
const VC = {en: "en-US", pcm: "en-NG", yo: "yo-NG", ig: "ig-NG", ha: "ha-NG", sw: "sw-KE", es: "es-ES"};
const tts = "speechSynthesis" in window;
function speak(text, lang, stat, o = {}) {
  if (!tts) { stat.textContent = "Audio is not supported in this browser."; return; }
  const u = new SpeechSynthesisUtterance(text), b = lang.split("-")[0];
  const v = speechSynthesis.getVoices().find(x => x.lang.replace("_", "-") === lang) || speechSynthesis.getVoices().find(x => x.lang.startsWith(b));
  u.lang = lang; u.rate = o.rate || 1;
  if (v) u.voice = v; else stat.textContent = "No " + lang + " voice on this device, so a default voice is used.";
  u.onstart = o.start; u.onend = o.end; speechSynthesis.speak(u);
}

// ---- verse of the week
(async () => {
  const w = await api("week");
  $("#wtxt").textContent = "“" + w.text + "”"; $("#wref").textContent = w.ref + " · KJV";
  $("#wplay").onclick = () => { speechSynthesis.cancel(); speak(w.ref + ". " + w.text, "en-US", $("#wref")); };
  if (window.verseLayout) verseLayout();
})();

// ---- Bible reader
let books = [], bi = 18, ch = 23, tok = 0, verses = [];
const opts = (a, sel) => a.map(([v, t]) => `<option value="${v}" ${v == sel ? "selected" : ""}>${esc(t)}</option>`).join("");
let au = null, bed = null;
const stopAudio = () => { tok++; if (tts) speechSynthesis.cancel(); if (au) { au.pause(); au = null; } if (bed) { bed.pause(); bed = null; } document.querySelectorAll(".vl").forEach(x => x.classList.remove("on")); };
async function read() {
  stopAudio(); $("#bstat").textContent = "";
  $("#book").innerHTML = opts(books.map((b, i) => [i, b.name]), bi);
  $("#chap").innerHTML = opts(Array.from({length: books[bi].chapters}, (_, i) => [i + 1, "Chapter " + (i + 1)]), ch);
  verses = await api(`bible/${encodeURIComponent(books[bi].name)}/${ch}?lang=${$("#lang").value}`);
  $("#verse").innerHTML = opts([[0, "All verses"]].concat(verses.map(v => [v.verse, "Verse " + v.verse])), 0);
  $("#bh").textContent = books[bi].name + " " + ch;
  $("#btxt").innerHTML = verses.length ? verses.map((v, i) => `<p class="vl" id="v${i}"><b>${v.verse}</b>${esc(v.text)}</p>`).join("")
    : '<p class="text-muted">This chapter isn’t loaded in this language yet. Import it with seed.py (see data/README.txt).</p>';
}
$("#book").onchange = e => { bi = +e.target.value; ch = 1; read(); };
$("#chap").onchange = e => { ch = +e.target.value; read(); };
$("#lang").onchange = read;
$("#verse").onchange = e => { const i = verses.findIndex(v => v.verse == e.target.value); document.querySelectorAll(".vl").forEach((x, k) => x.classList.toggle("on", k === i)); if (i >= 0) $("#v" + i).scrollIntoView({block: "center", behavior: "smooth"}); };
$("#next").onclick = () => { if (ch < books[bi].chapters) ch++; else if (bi < 65) { bi++; ch = 1; } read(); };
$("#prev").onclick = () => { if (ch > 1) ch--; else if (bi > 0) { bi--; ch = books[bi].chapters; } read(); };
$("#stop").onclick = stopAudio;
$("#play").onclick = () => {
  if (!verses.length) { $("#bstat").textContent = "No text loaded for this chapter yet."; return; }
  stopAudio(); const id = tok, rate = +$("#rate").value, lang = VC[$("#lang").value];
  let k = Math.max(0, verses.findIndex(v => v.verse == $("#verse").value));
  const go = () => {
    if (id !== tok) return; if (k >= verses.length) { stopAudio(); return; }
    speak(verses[k].text, lang, $("#bstat"), {rate,
      start: () => { document.querySelectorAll(".vl").forEach((x, i) => x.classList.toggle("on", i === k)); $("#v" + k).scrollIntoView({block: "center", behavior: "smooth"}); },
      end: () => { k++; go(); }});
  };
  go();
};

(async () => { books = await api("bible/books"); read(); })();
