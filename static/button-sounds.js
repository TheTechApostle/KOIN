/* KOIN interaction sound: a soft, original two-note confirmation click. */
(() => {
  let audioContext = null, lastPlayed = 0;
  function playKoinClick() {
    const ms = Date.now(); if (ms - lastPlayed < 65) return; lastPlayed = ms;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!audioContext) audioContext = new AC();
      if (audioContext.state === "suspended") audioContext.resume();
      const now = audioContext.currentTime, master = audioContext.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.12, now + 0.008);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      master.connect(audioContext.destination);
      const a = audioContext.createOscillator(), ag = audioContext.createGain();
      a.type = "sine"; a.frequency.setValueAtTime(740, now);
      a.frequency.exponentialRampToValueAtTime(590, now + 0.045);
      ag.gain.setValueAtTime(0.72, now); ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      a.connect(ag); ag.connect(master); a.start(now); a.stop(now + 0.06);
      const b = audioContext.createOscillator(), bg = audioContext.createGain();
      b.type = "sine"; b.frequency.setValueAtTime(1046.5, now + 0.025);
      b.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      bg.gain.setValueAtTime(0.0001, now); bg.gain.setValueAtTime(0.42, now + 0.025);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
      b.connect(bg); bg.connect(master); b.start(now + 0.025); b.stop(now + 0.11);
    } catch (_) { /* Audio is optional and must never interrupt the app. */ }
  }
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null; if (!target) return;
    const control = target.closest('button, a, [role="button"], label.ctool, label.avpick, .act, .ib, .tile, .kindbtn, .vtbtn');
    if (!control || control.matches(':disabled, [aria-disabled="true"]') || control.closest('[data-no-click-sound]')) return;
    playKoinClick();
  }, true);
})();
