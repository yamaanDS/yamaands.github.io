/* Motion, modelled on the reference animation:
   - hero text rises out of a blur, line by line, after a short loader
   - section titles carry an outlined "echo" copy that slides as you scroll
   - photo stack fans out when it enters the screen
   - cards fade/slide up in a stagger
   - list rows light up as they pass the middle of the screen
   All of it switches off for visitors who ask for reduced motion. */
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

  function init() {
    if (init.done) return; init.done = true;
    const loader = document.getElementById("loader");
    const start = () => {
      loader.classList.add("done");
      document.body.classList.add("intro");
    };
    // With music switched on, the loader becomes an "Enter" screen (js/sound.js)
    // and the page opens when the visitor clicks it.
    const pr = (window.PF_DATA && window.PF_DATA.profile) || {};
    window.PF_GATE = pr.soundEnabled !== false && !!pr.music;
    if (window.PF_GATE) document.addEventListener("pf:enter", start, { once: true });
    else reduce ? start() : setTimeout(start, 650);

    // reveal on enter
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );
    $$("[data-reveal], [data-fan], [data-row]").forEach((el) => (reduce ? el.classList.add("in") : io.observe(el)));

    const nav = document.getElementById("nav");
    const hero = document.querySelector(".hero");
    const echoes = $$(".echo");
    const parallax = document.querySelector("[data-parallax]");
    const rows = $$("[data-row]");
    const navLinks = $$("#navLinks a, #mobileMenu a");
    const sections = $$("section[id]");
    let ticking = false;

    function frame() {
      ticking = false;
      const vh = window.innerHeight, y = window.scrollY;
      nav.classList.toggle("solid", y > (hero ? hero.offsetHeight - 90 : 40));

      if (!reduce) {
        if (parallax && y < vh * 1.2) parallax.style.transform = `translate3d(0, ${y * 0.18}px, 0)`;
        echoes.forEach((h) => {
          const r = h.getBoundingClientRect();
          if (r.bottom < -100 || r.top > vh + 100) return;
          const p = 1 - (r.top + r.height / 2) / vh; // 0 at bottom of screen, 1 at top
          h.style.setProperty("--p", Math.max(-0.2, Math.min(1.2, p)).toFixed(3));
        });
      }
      // active row = closest to middle of screen
      let best = null, bestD = Infinity;
      rows.forEach((r) => {
        const b = r.getBoundingClientRect();
        const d = Math.abs(b.top + b.height / 2 - vh * 0.5);
        if (b.bottom > 0 && b.top < vh && d < bestD) { best = r; bestD = d; }
      });
      rows.forEach((r) => r.classList.toggle("active", r === best));

      // nav highlight
      let cur = "top";
      sections.forEach((s) => { if (s.offsetTop - 160 <= y) cur = s.id; });
      navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + cur));
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    frame();
  }
  // content may already be on the page (e.g. opened by double-click, where it loads instantly)
  if (window.PF_RENDERED) init();
  else document.addEventListener("pf:rendered", init);
  // safety net: never leave the loading screen up
  setTimeout(() => {
    if (window.PF_GATE) return; // the Enter screen handles this
    document.getElementById("loader")?.classList.add("done");
    document.body.classList.add("intro");
  }, 4000);
})();
