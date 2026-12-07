/* Space background, drawn on one fixed <canvas> behind the page.
   - A Milky-Way-style nebula band in the site's palette (ember orange,
     crimson, gold and a touch of deep plum), painted once off-screen
   - Three layers of twinkling stars with scroll and mouse parallax
   - Occasional shooting stars and a slow-blooming "nova"
   Pauses when the tab is hidden; draws a still frame for visitors who
   prefer reduced motion. */
(function () {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.className = "space";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const NEB = [[255, 90, 31], [224, 38, 26], [242, 201, 76], [125, 11, 5], [92, 22, 70], [255, 140, 60]];
  const STAR = [[255, 255, 255], [255, 244, 214], [255, 214, 170], [255, 232, 190], [230, 236, 255]];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  let W = 0, H = 0, dpr = 1, stars = [], neb = null, shooters = [], novas = [];
  let mx = 0, my = 0, tmx = 0, tmy = 0, nextShoot = 0, nextNova = 0, raf = 0;

  function buildNebula() {
    // painted at half resolution, 1.6x screen height so it can drift with scroll
    const s = 0.5, w = Math.ceil(W * s), h = Math.ceil(H * 1.6 * s);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.globalCompositeOperation = "lighter";
    // diagonal band from bottom-left to top-right, gently curved
    const pts = 120;
    for (let i = 0; i < pts; i++) {
      const t = i / (pts - 1);
      const x = w * (-0.1 + 1.2 * t) + Math.sin(t * 5.2) * w * 0.05;
      const y = h * (0.86 - 0.72 * t) + Math.cos(t * 4.1) * h * 0.06;
      const r = rnd(0.07, 0.2) * Math.max(w, h);
      const col = pick(NEB);
      const a = rnd(0.07, 0.17) * (0.55 + 0.45 * Math.sin(t * Math.PI));
      const grad = g.createRadialGradient(x + rnd(-40, 40), y + rnd(-40, 40), 0, x, y, r);
      grad.addColorStop(0, `rgba(${col},${a})`);
      grad.addColorStop(0.5, `rgba(${col},${a * 0.35})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // a few bright cores (the glowing knots in the reference photo)
    for (let i = 0; i < 7; i++) {
      const t = rnd(0.15, 0.9);
      const x = w * (-0.1 + 1.2 * t), y = h * (0.86 - 0.72 * t);
      const r = rnd(0.03, 0.07) * w;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(255,230,180,0.42)");
      grad.addColorStop(0.4, "rgba(255,130,60,0.16)");
      grad.addColorStop(1, "rgba(255,90,31,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // dust lanes: soft darker patches cut through the band
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 26; i++) {
      const t = Math.random();
      const x = w * (-0.1 + 1.2 * t) + rnd(-0.05, 0.05) * w, y = h * (0.86 - 0.72 * t) + rnd(-0.05, 0.05) * h;
      const r = rnd(0.02, 0.06) * w;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(0,0,0,0.5)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // dense star dust inside the band
    g.globalCompositeOperation = "lighter";
    const dust = Math.round(w * h / 140);
    for (let i = 0; i < dust; i++) {
      const t = Math.random();
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.22; // clustered near the band
      const x = w * (-0.1 + 1.2 * t) + spread * w * 0.5;
      const y = h * (0.86 - 0.72 * t) + spread * h * 0.5;
      const col = pick(STAR);
      g.fillStyle = `rgba(${col},${rnd(0.25, 0.75)})`;
      g.fillRect(x, y, rnd(0.6, 1.3), rnd(0.6, 1.3));
    }
    neb = c;
  }

  function buildStars() {
    const n = Math.min(1000, Math.round((W * H) / 1600));
    stars = Array.from({ length: n }, () => {
      const z = Math.random() < 0.6 ? 1 : Math.random() < 0.75 ? 2 : 3; // depth layer
      return {
        x: Math.random() * W, y: Math.random() * H, z,
        r: z === 1 ? rnd(0.35, 0.9) : z === 2 ? rnd(0.7, 1.4) : rnd(1.1, 2.2),
        c: pick(STAR), ph: Math.random() * 6.28, sp: rnd(0.6, 2.2), base: rnd(0.35, 0.95),
      };
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildNebula(); buildStars();
    if (reduce) draw(0);
  }

  function spawnShooter() {
    const fromLeft = Math.random() < 0.5;
    shooters.push({ x: fromLeft ? rnd(0, W * 0.5) : rnd(W * 0.5, W), y: rnd(0, H * 0.45), vx: (fromLeft ? 1 : -1) * rnd(7, 11), vy: rnd(2.5, 4.5), life: 1 });
  }
  function spawnNova() {
    novas.push({ x: rnd(W * 0.1, W * 0.9), y: rnd(H * 0.1, H * 0.9), t: 0, max: rnd(18, 34), c: pick([[255, 214, 150], [255, 150, 80], [255, 240, 210]]) });
  }

  function draw(now) {
    const sy = window.scrollY || 0;
    mx += (tmx - mx) * 0.04; my += (tmy - my) * 0.04;
    ctx.fillStyle = "#0b0b0b";
    ctx.fillRect(0, 0, W, H);

    // nebula with slow parallax and a gentle breathing drift
    if (neb) {
      const nh = neb.height / 0.5, travel = nh - H;
      const off = -((sy * 0.12) % Math.max(1, travel));
      ctx.globalAlpha = 1;
      ctx.drawImage(neb, mx * -8 + Math.sin(now / 9000) * 10, off + my * -8, W, nh);
      ctx.globalAlpha = 1;
    }

    // darken the middle column a little so the page text stays readable
    const scrim = ctx.createLinearGradient(0, 0, W, 0);
    scrim.addColorStop(0, "rgba(11,11,11,0)");
    scrim.addColorStop(0.25, "rgba(11,11,11,.45)");
    scrim.addColorStop(0.75, "rgba(11,11,11,.45)");
    scrim.addColorStop(1, "rgba(11,11,11,0)");
    ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H);

    // stars
    for (const s of stars) {
      const par = s.z === 1 ? 0.03 : s.z === 2 ? 0.08 : 0.16;
      let y = (s.y - sy * par) % H; if (y < 0) y += H;
      const x = s.x + mx * s.z * -6;
      const tw = reduce ? s.base : s.base * (0.55 + 0.45 * Math.sin(now / 1000 * s.sp + s.ph));
      ctx.fillStyle = `rgba(${s.c},${tw})`;
      ctx.beginPath(); ctx.arc(x, y + my * s.z * -6, s.r, 0, 6.283); ctx.fill();
      if (s.z === 3 && tw > 0.7) { // soft halo on the closest, brightest stars
        ctx.fillStyle = `rgba(${s.c},${(tw - 0.7) * 0.25})`;
        ctx.beginPath(); ctx.arc(x, y + my * s.z * -6, s.r * 3.2, 0, 6.283); ctx.fill();
      }
    }
    if (reduce) return;

    // shooting stars
    if (now > nextShoot) { spawnShooter(); nextShoot = now + rnd(4500, 10000); }
    shooters = shooters.filter((m) => m.life > 0);
    for (const m of shooters) {
      const tail = 16;
      const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail);
      grad.addColorStop(0, `rgba(255,240,215,${0.9 * m.life})`);
      grad.addColorStop(0.3, `rgba(255,150,80,${0.45 * m.life})`);
      grad.addColorStop(1, "rgba(255,90,31,0)");
      ctx.strokeStyle = grad; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail); ctx.stroke();
      m.x += m.vx; m.y += m.vy; m.life -= 0.016;
      if (m.x < -200 || m.x > W + 200 || m.y > H + 200) m.life = 0;
    }

    // nova: a star that blooms, flares four rays, then fades
    if (now > nextNova) { spawnNova(); nextNova = now + rnd(7000, 14000); }
    novas = novas.filter((n) => n.t < 1);
    for (const n of novas) {
      n.t += 0.006;
      const k = Math.max(0, Math.sin(Math.min(1, n.t) * Math.PI)); // 0 → 1 → 0
      const r = n.max * k;
      if (r < 0.5) continue;
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 2.2);
      g.addColorStop(0, `rgba(255,255,245,${0.85 * k})`);
      g.addColorStop(0.15, `rgba(${n.c},${0.5 * k})`);
      g.addColorStop(1, `rgba(${n.c},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(n.x, n.y, r * 2.2, 0, 6.283); ctx.fill();
      ctx.strokeStyle = `rgba(255,236,200,${0.55 * k})`; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(n.x - r * 3, n.y); ctx.lineTo(n.x + r * 3, n.y);
      ctx.moveTo(n.x, n.y - r * 3); ctx.lineTo(n.x, n.y + r * 3);
      ctx.stroke();
    }
  }

  function loop(now) {
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  window.addEventListener("resize", () => { clearTimeout(resize._t); resize._t = setTimeout(resize, 150); });
  window.addEventListener("pointermove", (e) => { tmx = e.clientX / W - 0.5; tmy = e.clientY / H - 0.5; }, { passive: true });
  if (reduce) window.addEventListener("scroll", () => draw(0), { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (reduce) return;
    if (document.hidden) cancelAnimationFrame(raf);
    else raf = requestAnimationFrame(loop);
  });

  resize();
  nextShoot = performance.now() + 2500;
  nextNova = performance.now() + 4000;
  if (!reduce) raf = requestAnimationFrame(loop);
})();
