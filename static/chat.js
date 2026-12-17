// ---- KOIN chat: emoji, voice notes, 1-to-1 voice calls (loaded after social.js)
const CH_EMOJI = {
  "Smileys": "😀 😃 😄 😁 😆 😅 😂 🤣 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤗 🤔 😌 😴 😢 😭 😤 😮 😱 🥺 😎 🤓 😬 🙄 😏 🤭 🥳".split(" "),
  "Faith": "🙏 ✝️ ⛪ 📖 🕊️ 🔥 ✨ 🌟 🙌 👏 🕯️ 🛐 🎶 🎵 🌈 ⭐ 💒 🍞 🌿 🕎".split(" "),
  "Hearts": "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💕 💖 💗 💝 💞 ❣️ 💔".split(" "),
  "Hands": "👍 👎 👌 🤝 🤲 ✌️ 🤞 💪 👋 🫶 🫂 ✋ 🙋 🙇 👀".split(" "),
  "Life": "🎉 🎂 🎁 🍽️ ☕ 🍎 🍇 🌍 🌅 🌸 🌻 🌧️ ☀️ 🏠 🚗 ✈️ 📞 💡 📅 ✅".split(" ")
};
const chRecent = () => { try { return JSON.parse(localStorage.getItem("koin_emoji") || "[]"); } catch (_) { return []; } };
const chFmt = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
const chOnlyEmoji = t => /^(?:\p{Extended_Pictographic}\uFE0F?){1,3}$/u.test(t.trim());

function chMsg(m) {
  if (m.kind === "call") return `<div class="callmsg"><i class="fa-solid fa-phone"></i> ${esc((m.body || "").replace(/^📞\s*/, ""))}</div>`;
  if (m.kind === "voice" && m.audio) return `<div class="bub voice ${m.mine ? "me" : ""}"><audio controls preload="metadata" src="${esc(m.audio)}"></audio><span class="vtime">${chFmt(m.secs || 0)}</span></div>`;
  return `<div class="bub ${m.mine ? "me" : ""} ${chOnlyEmoji(m.body || "") ? "big" : ""}">${esc(m.body)}</div>`;
}

async function chatThread(uid, u) {
  $("#thread").innerHTML = `<div class="card p-3 chatcard"><div class="d-flex gap-2 align-items-center mb-2">${avp(u.name, 36, u.photo, u.id)}<div class="min-w-0"><b>${esc(u.name)}</b><div>${pst(u.id)}</div></div><button class="btn btn-light btn-sm ms-auto" id="callbtn" title="Voice call"><i class="fa-solid fa-phone"></i><span class="d-none d-sm-inline ms-1">Call</span></button></div>
    <div id="tm"></div>
    <div class="emopick d-none" id="emopick"></div>
    <div class="chatbar" id="chatbar"><button type="button" class="cbtn" id="emobtn" aria-label="Emoji"><i class="fa-regular fa-face-smile"></i></button><input id="mi" class="form-control" placeholder="Write a message…" maxlength="1000" autocomplete="off"><button type="button" class="cbtn send" id="ms" aria-label="Record voice note"><i class="fa-solid fa-microphone"></i></button></div>
    <div class="recbar d-none" id="recbar"><button type="button" class="cbtn" id="rcancel" aria-label="Cancel recording"><i class="fa-solid fa-trash"></i></button><span class="recdot"></span><b id="rect">0:00</b><span class="small text-muted flex-grow-1">Recording…</span><button type="button" class="cbtn send" id="rsend" aria-label="Send voice note"><i class="fa-solid fa-paper-plane"></i></button></div></div>`;
  paintPresence();
  const box = $("#tm"), input = $("#mi"), sendBtn = $("#ms"); let last = 0;
  const load = async first => {
    const ms = await api(`messages/${uid}?after=${last}`); if (!$("#tm")) return;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    ms.forEach(m => { last = Math.max(last, m.id); box.insertAdjacentHTML("beforeend", chMsg(m)); });
    if (ms.length && (first || near || ms.some(m => m.mine))) box.scrollTop = box.scrollHeight;
  };
  const mode = () => { const typing = input.value.trim().length > 0; sendBtn.dataset.mode = typing ? "send" : "mic"; sendBtn.innerHTML = `<i class="fa-solid ${typing ? "fa-paper-plane" : "fa-microphone"}"></i>`; sendBtn.setAttribute("aria-label", typing ? "Send message" : "Record voice note"); };
  const sendText = async () => { const v = input.value.trim(); if (!v) return; input.value = ""; mode(); await api("messages/" + uid, "POST", {body: v}); load(); };
  input.oninput = mode; input.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText(); } };
  sendBtn.onclick = () => sendBtn.dataset.mode === "send" ? sendText() : chRecord(uid, load);
  $("#callbtn").onclick = () => chStartCall(uid, u);
  chEmoji(input, mode);
  await load(true); who(); poll = setInterval(() => { load(); paintPresence(); }, 4000);
}

// ---- emoji picker (inserts at the cursor, remembers recent ones)
function chEmoji(input, onChange) {
  const pick = $("#emopick"); let tab = chRecent().length ? "Recent" : "Smileys";
  const paint = () => {
    const sets = Object.assign(chRecent().length ? {"Recent": chRecent()} : {}, CH_EMOJI);
    pick.innerHTML = `<div class="emotabs">${Object.keys(sets).map(k => `<button type="button" class="${k === tab ? "on" : ""}" data-t="${k}">${k}</button>`).join("")}</div><div class="emogrid">${(sets[tab] || []).map(e => `<button type="button" data-e="${e}">${e}</button>`).join("")}</div>`;
  };
  $("#emobtn").onclick = () => { pick.classList.toggle("d-none"); const open = !pick.classList.contains("d-none"); pick.closest(".chatcard").classList.toggle("pk", open); if (open) { paint(); const tm = $("#tm"); tm.scrollTop = tm.scrollHeight; } };
  pick.onclick = e => {
    const t = e.target.closest("[data-t]"); if (t) { tab = t.dataset.t; return paint(); }
    const b = e.target.closest("[data-e]"); if (!b) return;
    const s = input.selectionStart ?? input.value.length, en = input.selectionEnd ?? s;
    input.setRangeText(b.dataset.e, s, en, "end"); input.focus(); onChange();
    try { localStorage.setItem("koin_emoji", JSON.stringify([b.dataset.e, ...chRecent().filter(x => x !== b.dataset.e)].slice(0, 16))); } catch (_) {}
  };
}

// ---- voice notes
let REC = null;
async function chRecord(uid, reload) {
  if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") return note("Voice notes aren’t supported in this browser.");
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); } catch (_) { return note("Allow microphone access to record a voice note."); }
  const mt = ["audio/webm", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t)) || "";
  const mr = new MediaRecorder(stream, mt ? {mimeType: mt} : {}), chunks = []; let t0 = Date.now(), tick, cancelled = false, sending = false;
  const ui = on => { $("#chatbar").classList.toggle("d-none", on); $("#recbar").classList.toggle("d-none", !on); $("#emopick").classList.add("d-none"); };
  const cleanup = () => { clearInterval(tick); stream.getTracks().forEach(x => x.stop()); REC = null; if ($("#recbar")) ui(false); };
  mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  mr.onstop = async () => {
    const secs = Math.round((Date.now() - t0) / 1000), type = mr.mimeType || mt || "audio/webm";
    cleanup(); if (cancelled || !sending) return;
    if (secs < 1) return note("Hold on a little longer to record a voice note.");
    const fd = new FormData(); fd.append("audio", new File(chunks, "voice." + (type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm"), {type})); fd.append("secs", secs);
    try { const r = await fetch(`/api/messages/${uid}/voice`, {method: "POST", body: fd}), j = await r.json().catch(() => ({})); if (!r.ok) return note(j.error || "Couldn’t send the voice note."); reload(); } catch (_) { note("Network problem. Voice note not sent."); }
  };
  REC = mr; mr.start(); ui(true); $("#rect").textContent = "0:00";
  tick = setInterval(() => { const s = (Date.now() - t0) / 1000; $("#rect").textContent = chFmt(s); if (s >= 120) $("#rsend").click(); }, 250);
  $("#rcancel").onclick = () => { cancelled = true; mr.state !== "inactive" && mr.stop(); };
  $("#rsend").onclick = () => { sending = true; $("#rsend").disabled = true; mr.state !== "inactive" && mr.stop(); };
}

// ---- voice calls (signalling in calls.py, audio through LiveKit)
let CALL = null, LKMOD = null, ringTimer = null, ringCtx = null;
const chLoadLK = () => LKMOD || (LKMOD = import("https://cdn.jsdelivr.net/npm/livekit-client/dist/livekit-client.esm.mjs").catch(e => { LKMOD = null; throw e; }));
function chTone(on, incoming) {
  clearInterval(ringTimer); ringTimer = null; if (!on) return;
  const beep = () => { try { ringCtx = ringCtx || new (window.AudioContext || window.webkitAudioContext)(); const t = ringCtx.currentTime; [440, 480].forEach(f => { const o = ringCtx.createOscillator(), g = ringCtx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + .05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1); o.connect(g); g.connect(ringCtx.destination); o.start(t); o.stop(t + 1.05); }); if (incoming && navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (_) {} };
  beep(); ringTimer = setInterval(beep, incoming ? 2500 : 3200);
}
function chCallUI(show, name, photo, status) {
  let el = $("#callui");
  if (!el) { document.body.insertAdjacentHTML("beforeend", `<div id="callui" class="callui d-none" role="dialog" aria-label="Voice call"><div class="callcard"><div class="callav" id="callav"></div><div class="callname" id="callname"></div><div class="callstat" id="callstat"></div><div class="callbtns"><button type="button" class="cround" id="cmute" aria-label="Mute"><i class="fa-solid fa-microphone"></i></button><button type="button" class="cround end" id="cend" aria-label="Hang up"><i class="fa-solid fa-phone-slash"></i></button></div></div></div>`); el = $("#callui"); $("#cend").onclick = () => chEnd(); $("#cmute").onclick = chMute; }
  el.classList.toggle("d-none", !show); if (!show) return;
  $("#callav").innerHTML = avp(name, 96, photo, 0); $("#callname").textContent = name; if (status) $("#callstat").textContent = status;
}
async function chConnect(url, token) {
  const LK = await chLoadLK(), room = new LK.Room();
  room.on(LK.RoomEvent.TrackSubscribed, t => { if (t.kind === "audio") { const el = t.attach(); el.dataset.call = "1"; document.body.appendChild(el); } });
  room.on(LK.RoomEvent.TrackUnsubscribed, t => t.detach().forEach(e => e.remove()));
  await room.connect(url, token); await room.localParticipant.setMicrophoneEnabled(true); try { await room.startAudio(); } catch (_) {}
  CALL.room = room;
}
function chMute() { if (!CALL || !CALL.room) return; CALL.muted = !CALL.muted; CALL.room.localParticipant.setMicrophoneEnabled(!CALL.muted); $("#cmute").classList.toggle("on", CALL.muted); $("#cmute").innerHTML = `<i class="fa-solid ${CALL.muted ? "fa-microphone-slash" : "fa-microphone"}"></i>`; }
function chConnected() { if (!CALL || CALL.t0) return; chTone(false); CALL.t0 = Date.now(); CALL.timer = setInterval(() => { const s = $("#callstat"); if (s) s.textContent = chFmt((Date.now() - CALL.t0) / 1000); }, 500); $("#callstat").textContent = "0:00"; }
function chCleanup(msg) {
  if (!CALL) return; const c = CALL; CALL = null; chTone(false);
  clearInterval(c.timer); clearInterval(c.poll); try { c.room && c.room.disconnect(); } catch (_) {}
  document.querySelectorAll("audio[data-call]").forEach(e => e.remove());
  if (msg) { $("#callstat") && ($("#callstat").textContent = msg); setTimeout(() => chCallUI(false), 1200); } else chCallUI(false);
}
async function chEnd() { if (!CALL) return; const id = CALL.id; chCleanup("Call ended"); fetch(`/api/calls/${id}/end`, {method: "POST"}).catch(() => {}); }
function chWatch() {
  CALL.poll = setInterval(async () => {
    if (!CALL) return;
    try {
      const r = await fetch(`/api/calls/${CALL.id}`), j = await r.json();
      if (!r.ok) return chCleanup("Call ended");
      if (j.status === "active") chConnected();
      else if (j.status !== "ringing") chCleanup(({declined: "Call declined", missed: "No answer", ended: "Call ended"})[j.status] || "Call ended");
    } catch (_) {}
  }, 2000);
}
async function chStartCall(uid, u) {
  if (CALL) return note("You are already on a call.");
  try { await chLoadLK(); } catch (_) { return note("Calling couldn’t load. Check your connection and try again."); }
  let r; try { r = await api("calls", "POST", {to: uid}); } catch (_) { return; }
  CALL = {id: r.id, role: "caller"}; chCallUI(true, u.name, u.photo, "Calling…"); chTone(true, false);
  try { await chConnect(r.url, r.token); } catch (e) { note("Couldn’t start the call. Check your microphone permission."); return chEnd(); }
  chWatch();
}
// incoming calls: check every few seconds while the app is open
let inShown = null;
function chIncomingUI(c) {
  let el = $("#incoming");
  if (!el) { document.body.insertAdjacentHTML("beforeend", `<div id="incoming" class="incoming d-none" role="alertdialog" aria-label="Incoming call"><div id="inav"></div><div class="flex-grow-1 min-w-0"><b id="inname" class="d-block text-truncate"></b><span class="small">Incoming voice call…</span></div><button type="button" class="cround end sm" id="indec" aria-label="Decline"><i class="fa-solid fa-phone-slash"></i></button><button type="button" class="cround ok sm" id="inacc" aria-label="Answer"><i class="fa-solid fa-phone"></i></button></div>`); el = $("#incoming"); }
  if (!c) { el.classList.add("d-none"); chTone(false); inShown = null; return; }
  if (inShown === c.id) return; inShown = c.id;
  $("#inav").innerHTML = avp(c.name, 44, c.photo, 0); $("#inname").textContent = c.name; el.classList.remove("d-none"); chTone(true, true);
  $("#indec").onclick = () => { chIncomingUI(null); fetch(`/api/calls/${c.id}/decline`, {method: "POST"}).catch(() => {}); };
  $("#inacc").onclick = async () => {
    chIncomingUI(null);
    try { await chLoadLK(); } catch (_) { return note("Calling couldn’t load. Check your connection."); }
    let r; try { r = await api(`calls/${c.id}/answer`, "POST"); } catch (_) { return; }
    CALL = {id: c.id, role: "callee"}; chCallUI(true, c.name, c.photo, "Connecting…");
    try { await chConnect(r.url, r.token); } catch (_) { note("Couldn’t join the call. Check your microphone permission."); return chEnd(); }
    chConnected(); chWatch();
  };
}
async function chCheckIncoming() {
  if (CALL || typeof me === "undefined" || !me || !me.id) return;
  try { const r = await fetch("/api/calls/incoming"); if (!r.ok) return; const c = await r.json(); chIncomingUI(c && c.id ? c : null); } catch (_) {}
}
setInterval(chCheckIncoming, 3500);
addEventListener("beforeunload", () => { if (CALL) navigator.sendBeacon && navigator.sendBeacon(`/api/calls/${CALL.id}/end`); });
