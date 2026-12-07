/* Sound layer
   - Background music is part of the experience: the loading screen ends with
     an "Enter" button and the music starts when it's clicked. (Browsers never
     let a page play sound before the visitor's first click, so this is how
     music is made unavoidable.) It loops quietly and swells a little while
     the visitor scrolls.
   - Soft interface sounds: a light tick on hover, a gentle pop on click and an
     airy swoosh when a project opens, synthesised with Web Audio (no files). */
(function () {
  "use strict";

  function start(D) {
    const p = (D && D.profile) || {};
    if (p.soundEnabled === false || !p.music) return;
    const base = Math.min(0.5, Math.max(0.02, parseFloat(p.musicVolume) || 0.12));
    const swell = Math.min(0.6, base * 1.6);
    const uiOn = p.uiSounds !== false;
    let entered = false, ctx = null, fadeRAF = 0, idleTimer = 0, lastTick = 0;

    const audio = new Audio();
    window.__pfAudio = audio;
    audio.src = p.music;
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0;

    function fadeTo(v, ms) {
      cancelAnimationFrame(fadeRAF);
      const from = audio.volume, t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        audio.volume = Math.max(0, Math.min(1, from + (v - from) * k));
        if (k < 1) fadeRAF = requestAnimationFrame(step);
      };
      fadeRAF = requestAnimationFrame(step);
    }

    /* ---------- Enter screen ---------- */
    const loader = document.getElementById("loader");
    function enter() {
      if (entered) return;
      entered = true;
      audio.play().catch(() => {});
      fadeTo(base, 2500);
      ac();
      document.dispatchEvent(new CustomEvent("pf:enter"));
      ["pointerdown", "keydown", "touchstart"].forEach((ev) => window.removeEventListener(ev, keepAlive, true));
    }
    function showGate() {
      loader.classList.add("gate");
      loader.setAttribute("aria-hidden", "false");
      loader.innerHTML = `<span class="loader-mark">${(p.logoMark || "").slice(0, 2)}</span>
        <p class="gate-name"></p><p class="gate-sub"></p>
        <button class="enter-btn" type="button">Enter ✦</button>
        <p class="gate-note">Best with sound on</p>`;
      loader.querySelector(".gate-name").textContent = p.name || "";
      loader.querySelector(".gate-sub").textContent = (p.role || "").replace(/\s*\|\s*/g, " · ");
      const btn = loader.querySelector(".enter-btn");
      btn.addEventListener("click", enter);
      btn.focus();
      document.addEventListener("keydown", (e) => { if (!entered && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); enter(); } });
    }
    // If the browser already allows sound (returning visitor), skip the gate.
    audio.play().then(() => { setTimeout(enter, 650); }).catch(showGate);

    // if music was paused by the system (e.g. headphones unplugged), resume on next interaction
    function keepAlive() { if (entered && audio.paused) audio.play().catch(() => {}); }
    ["pointerdown", "keydown", "touchstart"].forEach((ev) => window.addEventListener(ev, keepAlive, true));
    document.addEventListener("visibilitychange", () => {
      if (!entered) return;
      if (document.hidden) audio.pause(); else audio.play().catch(() => {});
    });

    /* ---------- swell while scrolling ---------- */
    window.addEventListener("scroll", () => {
      if (!entered) return;
      if (audio.paused) audio.play().catch(() => {});
      fadeTo(swell, 700);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => fadeTo(base, 1800), 1600);
    }, { passive: true });

    /* ---------- UI sounds (Web Audio) ---------- */
    function ac() {
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }
    function blip(freq, dur, vol, type, glideTo) {
      const c = ac(); if (!c) return;
      const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    }
    function swoosh() {
      const c = ac(); if (!c) return;
      const len = 0.42, t = c.currentTime;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; f.type = "bandpass"; f.Q.value = 0.9;
      f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(2600, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(f).connect(g).connect(c.destination);
      src.start(t);
    }
    const HOVER = "a, button, .proj, .blog, .svc, .act, .cert, .gold-card, .row-head, .filters button";
    document.addEventListener("pointerover", (e) => {
      if (!uiOn || !entered || e.pointerType === "touch") return;
      const el = e.target.closest(HOVER);
      if (!el || el.contains(e.relatedTarget)) return;
      const n = performance.now(); if (n - lastTick < 70) return; lastTick = n;
      blip(2100, 0.045, 0.018, "sine", 1500);
    });
    document.addEventListener("click", (e) => {
      if (!uiOn || !entered) return;
      if (e.target.closest("[data-project], .blog, .proj")) swoosh();
      else if (e.target.closest(HOVER)) { blip(620, 0.09, 0.05, "sine", 380); blip(1240, 0.05, 0.015, "triangle"); }
    });
  }

  if (window.PF_RENDERED) start(window.PF_DATA);
  else document.addEventListener("pf:rendered", () => start(window.PF_DATA));
})();
