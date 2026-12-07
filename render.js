/* Renders every section from the content object (see content/site.js
   for its shape). Design lives in css/site.css; motion in js/motion.js.
   Nothing here holds portfolio text: it all comes from the content. */
(function () {
  "use strict";
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nl2br = (s) => esc(s).replace(/\n/g, "<br>");
  const paras = (s) => String(s || "").split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${nl2br(p.trim())}</p>`).join("");
  // only allow safe link schemes
  const safeUrl = (u) => {
    u = String(u || "").trim();
    if (!u) return "";
    if (/^(https?:|mailto:|tel:|#)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return ""; // javascript:, data:, etc.
    return u; // relative path
  };
  const icon = (n, s) => window.pfIcon(n, s);
  const list = (a) => (Array.isArray(a) ? a.filter((x) => String(x).trim()) : []);
  const img = (src, alt, cls, eager) =>
    src ? `<img src="${esc(safeUrl(src))}" alt="${esc(alt)}" class="${cls || ""}" ${eager ? "" : 'loading="lazy"'} decoding="async" onerror="this.classList.add('broken')">` : "";
  const linkLabel = (u) => (/github\.com/i.test(u) ? "GitHub" : /drive\.google/i.test(u) ? "Drive folder" : "Open link");

  let D = null;

  /* ---------------- header / nav ---------------- */
  function renderNav() {
    const p = D.profile;
    $("#logo").textContent = (p.logoMark || p.name || "·").slice(0, 2);
    $(".loader-mark").textContent = $("#logo").textContent;
    const links = [`<a href="#top">Home</a>`]
      .concat(visibleSections().filter((s) => s.showInNav && s.navLabel).map((s) => `<a href="#${esc(s.id)}">${esc(s.navLabel)}</a>`))
      .join("");
    $("#navLinks").innerHTML = links;
    $("#mobileMenu").innerHTML = links;
    const burger = $("#burger"), menu = $("#mobileMenu");
    const setOpen = (o) => {
      burger.setAttribute("aria-expanded", o);
      document.body.classList.toggle("menu-open", o);
      if (o) menu.hidden = false;
      else setTimeout(() => !document.body.classList.contains("menu-open") && (menu.hidden = true), 350);
    };
    burger.onclick = () => setOpen(burger.getAttribute("aria-expanded") !== "true");
    menu.onclick = (e) => e.target.closest("a") && setOpen(false);
  }

  const visibleSections = () => (D.sections || []).filter((s) => s.visible !== false);

  /* ---------------- hero ---------------- */
  function heroHTML() {
    const p = D.profile;
    const stats = visibleSections().find((s) => s.type === "stats") && list(D.stats).length;
    return `
    <section class="hero ${stats ? "has-stats" : ""}" aria-label="Introduction">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="embers" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${6 + (i * 7) % 9}s;--w:${(i * 53) % 9}s;--s:${2 + (i % 4)}px;--dx:${((i * 29) % 60) - 30}px"></i>`).join("")}</div>
      ${p.heroPhoto ? `<div class="hero-photo ${["blend", "cutout"].includes(p.heroPhotoMode) ? p.heroPhotoMode : "natural"}" data-parallax>${img(p.heroPhoto, p.name, "", true)}</div>` : ""}
      <div class="hero-inner">
        <div class="hero-copy">
          <p class="hero-hey" data-intro="1">${esc(p.greeting)}</p>
          <h1 class="hero-name" aria-label="${esc(p.name)}">
            <span class="line" data-intro="2">${esc(p.heroLine1)}</span>
            ${p.heroLine2 ? `<span class="line" data-intro="3">${esc(p.heroLine2)}</span>` : ""}
            ${p.heroLine3 ? `<span class="line" data-intro="3">${esc(p.heroLine3)}</span>` : ""}
          </h1>
          <p class="hero-sub" data-intro="4">${nl2br(p.heroSubtitle)}</p>
          ${p.ctaLabel ? `<a class="pill-btn" data-intro="5" href="${esc(safeUrl(p.ctaLink) || "#contact")}">${esc(p.ctaLabel)}</a>` : ""}
        </div>
        ${p.heroTagline ? `<p class="hero-tagline" data-intro="4">${nl2br(p.heroTagline)}</p>` : ""}
      </div>
    </section>
    ${stats ? statsHTML() : ""}`;
  }

  function statsHTML() {
    return `<section class="stats" id="stats" aria-label="Highlights"><div class="stats-inner" style="--n:${list(D.stats).length}">
      ${list(D.stats).map((s, i) => `<div class="stat" data-reveal style="--i:${i}"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join("")}
    </div></section>`;
  }

  /* ---------------- generic section shell ---------------- */
  const head = (s, extra) =>
    s.title
      ? `<div class="sec-head" data-reveal>
           <h2 class="echo" data-text="${esc(s.title)}"><span>${esc(s.title)}</span></h2>
           ${s.subtitle ? `<p class="sec-sub">${nl2br(s.subtitle)}</p>` : ""}${extra || ""}
         </div>`
      : "";
  const shell = (s, body, cls) => `<section class="sec ${cls || ""}" id="${esc(s.id)}" aria-label="${esc(s.title || s.navLabel || s.type)}"><div class="wrap">${head(s)}${body}</div></section>`;

  /* ---------------- sections ---------------- */
  const R = {};

  R.about = (s) => {
    const p = D.profile;
    const photos = [p.photo].concat(list(D.activities).map((a) => a.image)).filter(Boolean).slice(0, 3);
    return shell(s, `
      <div class="about">
        <div class="fan" data-fan aria-hidden="${photos.length ? "false" : "true"}">
          ${photos.map((src, i) => `<figure class="fan-card" style="--k:${i}">${img(src, i === 0 ? p.name : "Activity photo")}</figure>`).join("")}
        </div>
        <div class="about-copy" data-reveal>
          <div class="prose lead">${paras(p.bio || p.summary)}</div>
          ${p.careerGoals ? `<h3 class="mini">Where I'm headed</h3><div class="prose">${paras(p.careerGoals)}</div>` : ""}
          ${p.philosophy ? `<blockquote class="quote">${nl2br(p.philosophy)}</blockquote>` : ""}
          <div class="about-meta">
            ${p.department ? `<span>${esc(p.department)}</span>` : ""}
            ${p.university ? `<span>${esc(p.university)}</span>` : ""}
            ${p.location ? `<span>${esc(p.location)}</span>` : ""}
          </div>
          ${p.cv ? `<a class="pill-btn solid" href="${esc(safeUrl(p.cv))}" target="_blank" rel="noopener">Download CV</a>` : ""}
        </div>
      </div>`);
  };

  R.focus = (s) =>
    shell(s, `<div class="svc-grid">${list(D.focus).map((f, i) => `
      <article class="svc" data-reveal style="--i:${i % 4}">
        <span class="svc-ico">${icon(f.icon, 26)}</span>
        <h3>${esc(f.title)}</h3>
        ${f.description ? `<p>${nl2br(f.description)}</p>` : ""}
      </article>`).join("")}</div>`);

  const rowItem = (title, org, when, where, bodyHTML, i) => `
    <li class="row" data-row style="--i:${i}">
      <button class="row-head" aria-expanded="false">
        <span class="row-idx">${String(i + 1).padStart(2, "0")}</span>
        <span class="row-title"><strong>${esc(title)}</strong><em>${esc(org)}</em></span>
        <span class="row-when">${esc(when)}${where ? `<small>${esc(where)}</small>` : ""}</span>
        <span class="row-plus" aria-hidden="true"></span>
      </button>
      <div class="row-body"><div class="row-body-inner">${bodyHTML}</div></div>
    </li>`;
  const bullets = (a) => (list(a).length ? `<ul class="ticks">${list(a).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  const chips = (a) => (list(a).length ? `<div class="chips">${list(a).map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "");
  const range = (a, b) => [a, b].filter(Boolean).join(" – ");

  R.experience = (s) =>
    shell(s, `<ol class="rows" data-rows>${list(D.experience).map((e, i) =>
      rowItem(e.title, [e.organization, e.type].filter(Boolean).join(" · "), range(e.start, e.end), e.location,
        `${e.image ? `<div class="row-media">${img(e.image, e.organization)}</div>` : ""}
         <div>${list(e.responsibilities).length ? `<h4 class="mini">What I did</h4>${bullets(e.responsibilities)}` : ""}
         ${list(e.achievements).length ? `<h4 class="mini">Outcomes</h4>${bullets(e.achievements)}` : ""}${chips(e.skills)}</div>`, i)).join("")}</ol>`);

  R.education = (s) =>
    shell(s, `<ol class="rows" data-rows>${list(D.education).map((e, i) =>
      rowItem(e.degree, e.institution, range(e.start, e.end), [e.grade, e.location].filter(Boolean).join(" · "),
        `<div>${paras(e.description)}${list(e.coursework).length ? `<h4 class="mini">Coursework</h4>${chips(e.coursework)}` : ""}</div>`, i)).join("")}</ol>`);

  R.activities = (s) =>
    shell(s, `<div class="act-grid">${list(D.activities).map((a, i) => `
      <article class="act" data-reveal style="--i:${i % 3}">
        <div class="act-media">${img(a.image, a.title) || `<span class="ph">${icon("users", 34)}</span>`}</div>
        <div class="act-copy">
          <p class="eyebrow">${esc([a.organization, a.date].filter(Boolean).join(" · "))}</p>
          ${a.status ? `<span class="status ${/complete/i.test(a.status) ? "done" : "live"}">${/complete/i.test(a.status) ? icon("check", 13) : "<i></i>"}${esc(a.status)}</span>` : ""}
          <h3>${esc(a.title)}</h3>
          ${a.role ? `<p class="act-role">${esc(a.role)}</p>` : ""}
          <p>${nl2br(a.description)}</p>
          ${chips(a.skills)}
          <div class="links">
            ${a.certificate ? `<a href="${esc(safeUrl(a.certificate))}" target="_blank" rel="noopener">Certificate ${icon("arrow", 14)}</a>` : ""}
            ${a.link ? `<a href="${esc(safeUrl(a.link))}" target="_blank" rel="noopener">Open link ${icon("arrow", 14)}</a>` : ""}
          </div>
        </div>
      </article>`).join("")}</div>`);

  R.featured = (s) => {
    const items = list(D.projects).filter((p) => p.featured);
    if (!items.length) return "";
    return shell(s, `<div class="blog-row">${items.map((p, i) => `
      <article class="blog ${p.image ? "" : "no-img"}" data-reveal style="--i:${i % 4}">
        ${img(p.image, p.title)}
        <div class="blog-copy">
          <p class="eyebrow">${esc(p.category)}</p>
          <h3>${esc(p.title)}</h3>
        </div>
        <button class="round-arrow" data-project="${esc(p.id)}" aria-label="Open ${esc(p.title)}">${icon("arrow", 18)}</button>
      </article>`).join("")}</div>`, "sec-featured");
  };

  R.projects = (s) => {
    const items = list(D.projects);
    const cats = [...new Set(items.map((p) => p.category).filter(Boolean))];
    return shell(s, `
      ${cats.length > 1 ? `<div class="filters" role="toolbar" aria-label="Filter projects">
        <button class="on" data-filter="*">All</button>${cats.map((c) => `<button data-filter="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}
      <div class="proj-grid">${items.map((p, i) => `
        <article class="proj" data-cat="${esc(p.category)}" data-reveal style="--i:${i % 3}">
          <div class="proj-media">${img(p.image, p.title) || `<span class="ph">${icon("chart", 34)}</span>`}</div>
          <div class="proj-copy">
            <p class="eyebrow">${esc([p.category, p.date].filter(Boolean).join(" · "))}</p>
            <h3>${esc(p.title)}</h3>
            <p class="clamp">${esc(p.description)}</p>
          </div>
          <button class="round-arrow" data-project="${esc(p.id)}" aria-label="Open ${esc(p.title)}">${icon("arrow", 18)}</button>
        </article>`).join("")}</div>`);
  };

  R.skills = (s) =>
    shell(s, `<div class="svc-grid skills">${list(D.skillGroups).map((g, i) => `
      <article class="svc" data-reveal style="--i:${i % 3}">
        <h3>${esc(g.category)} <small>${list(g.skills).length}</small></h3>
        <ul class="chips" aria-label="${esc(g.category)}">${list(g.skills).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      </article>`).join("")}</div>`);

  const certCard = (c, i) => `
        <article class="cert" data-reveal style="--i:${i % 3}">
          <div class="cert-media">${img(c.image, c.name) || `<span class="ph">${icon("award", 28)}</span>`}</div>
          <div class="cert-copy">
            <h3>${esc(c.name)}</h3>
            <p class="eyebrow">${esc([c.issuer, c.date].filter(Boolean).join(" · "))}</p>
            ${c.credentialId ? `<p class="cred">ID ${esc(c.credentialId)}</p>` : ""}
          </div>
          ${c.verifyLink ? `<a class="round-arrow" href="${esc(safeUrl(c.verifyLink))}" target="_blank" rel="noopener" aria-label="Verify ${esc(c.name)}">${icon("arrow", 18)}</a>` : ""}
        </article>`;
  const goldCard = (c, i) => `
        <article class="gold-card" data-reveal style="--i:${i}">
          <div class="gold-inner">
            ${c.image ? `<a class="gold-media" href="${esc(safeUrl(c.image))}" target="_blank" rel="noopener" aria-label="View ${esc(c.name)} certificate">${img(c.image, c.name + " certificate")}</a>` : ""}
            <div class="gold-copy">
              <span class="gold-badge">${icon("award", 15)} Key certification</span>
              <h3>${esc(c.name)}</h3>
              <p class="gold-meta">${esc([c.issuer, c.date].filter(Boolean).join(" · "))}</p>
              ${c.credentialId ? `<p class="cred">Certificate No. ${esc(c.credentialId)}</p>` : ""}
              ${c.verifyLink ? `<a class="pill-btn gold-btn" href="${esc(safeUrl(c.verifyLink))}" target="_blank" rel="noopener">Verify ${icon("arrow", 15)}</a>` : ""}
            </div>
          </div>
        </article>`;

  R.recognition = (s) => {
    const certs = list(D.certifications);
    const key = certs.filter((c) => c.highlight), rest = certs.filter((c) => !c.highlight);
    return shell(s, `
      ${key.length ? `<div class="gold-grid ${key.length === 1 ? "one" : ""}">${key.map(goldCard).join("")}</div>` : ""}
      ${list(D.achievements).length ? `<h3 class="sub-title" data-reveal>Achievements</h3><div class="ach-grid">${list(D.achievements).map((a, i) => `
        <article class="ach ${a.image ? "" : "no-media"}" data-reveal style="--i:${i}">
          ${a.image ? `<div class="ach-media">${img(a.image, a.title)}</div>` : ""}
          <div class="ach-copy">
            <span class="svc-ico">${icon("award", 22)}</span>
            <p class="eyebrow">${esc([a.organization, a.date].filter(Boolean).join(" · "))}</p>
            <h3>${esc(a.title)}</h3>${a.description ? `<p>${nl2br(a.description)}</p>` : ""}
            ${a.link ? `<a class="text-link" href="${esc(safeUrl(a.link))}" target="_blank" rel="noopener">View ${icon("arrow", 14)}</a>` : ""}
          </div>
        </article>`).join("")}</div>` : ""}
      ${rest.length ? `<h3 class="sub-title" data-reveal>${key.length ? "More certifications" : "Certifications"}</h3>
      <div class="cert-grid">${rest.map(certCard).join("")}</div>` : ""}`);
  };

  R.contact = (s) => {
    const p = D.profile;
    return `<section class="sec contact" id="${esc(s.id)}" aria-label="Contact"><div class="wrap">
      <h2 class="contact-big echo" data-text="${esc(p.contactHeading || s.title)}" data-reveal><span>${esc(p.contactHeading || s.title)}</span></h2>
      ${p.contactIntro ? `<p class="contact-intro" data-reveal>${nl2br(p.contactIntro)}</p>` : ""}
      <div class="contact-grid">
        <div class="contact-links" data-reveal>
          ${p.email ? `<a class="contact-mail" href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ""}
          ${p.phone ? `<a class="contact-phone" href="tel:${esc(p.phone.replace(/\s/g, ""))}">${esc(p.phone)}</a>` : ""}
          <div class="socials">${socialsHTML()}</div>
          ${p.cv ? `<a class="pill-btn" href="${esc(safeUrl(p.cv))}" target="_blank" rel="noopener">Download CV</a>` : ""}
        </div>
        ${p.email ? `<form class="contact-form" id="contactForm" data-reveal novalidate>
          <div class="f"><label for="cf-name">Name</label><input id="cf-name" name="name" required maxlength="120" autocomplete="name"></div>
          <div class="f"><label for="cf-email">Email</label><input id="cf-email" name="email" type="email" required maxlength="200" autocomplete="email"></div>
          <div class="f full"><label for="cf-msg">Message</label><textarea id="cf-msg" name="message" required maxlength="4000" rows="5"></textarea></div>
          <button class="pill-btn solid" type="submit">Send message</button>
          <p class="form-note" id="formNote" role="status"></p>
        </form>` : ""}
      </div></div></section>`;
  };

  R.custom = (s) =>
    shell(s, `${s.body ? `<div class="prose custom-body" data-reveal>${paras(s.body)}</div>` : ""}
      ${list(s.items).length ? `<div class="svc-grid${s.items.length < 4 ? " few" : ""}" style="--n:${s.items.length}">${s.items.map((it, i) => `
        <article class="svc" data-reveal style="--i:${i % 4}">
          ${it.image ? `<div class="svc-img">${img(it.image, it.title)}</div>` : `<span class="svc-ico">${icon(it.icon || "spark", 26)}</span>`}
          <h3>${esc(it.title)}</h3>${it.text ? `<p>${nl2br(it.text)}</p>` : ""}
          ${it.link ? `<a class="text-link" href="${esc(safeUrl(it.link))}" target="_blank" rel="noopener">Open ${icon("arrow", 14)}</a>` : ""}
        </article>`).join("")}</div>` : ""}`);

  function socialsHTML() {
    return list(D.social)
      .filter((s) => s.url)
      .map((s) => {
        const u = safeUrl(s.url);
        return `<a href="${esc(u)}" ${/^mailto:/.test(u) ? "" : 'target="_blank" rel="noopener"'} aria-label="${esc(s.label)}" title="${esc(s.label)}">${icon(s.icon || "link", 20)}</a>`;
      })
      .join("");
  }

  function renderFooter() {
    const p = D.profile;
    $("#footer").innerHTML = `<div class="wrap footer-inner">
      <a href="#top" class="logo small" aria-label="Back to top">${esc((p.logoMark || "").slice(0, 2))}</a>
      <div><strong>${esc(p.name)}</strong><span>${esc([p.department, p.university].filter(Boolean).join(" · "))}</span></div>
      <div class="socials">${socialsHTML()}</div>
      <small>&copy; ${new Date().getFullYear()} ${esc(p.name)}</small></div>`;
  }

  /* ---------------- project modal ---------------- */
  function openProject(id, opener) {
    const p = list(D.projects).find((x) => x.id === id);
    if (!p) return;
    const block = (t, v) => (v ? `<h4 class="mini">${t}</h4><div class="prose">${paras(v)}</div>` : "");
    $("#modalBody").innerHTML = `
      ${p.image ? `<div class="modal-media">${img(p.image, p.title, "", true)}</div>` : ""}
      <p class="eyebrow">${esc([p.category, p.date].filter(Boolean).join(" · "))}</p>
      <h2 id="modalTitle">${esc(p.title)}</h2>
      <div class="prose lead">${paras(p.description)}</div>
      ${block("Problem", p.problem)}${block("My contribution", p.contribution)}
      ${block("Methodology", p.methodology)}${block("Results", p.results)}
      ${list(p.tools).length ? `<h4 class="mini">Tools</h4>${chips(p.tools)}` : ""}
      <div class="modal-links">
        ${p.report ? `<a class="pill-btn solid" href="${esc(safeUrl(p.report))}" target="_blank" rel="noopener">Report ${icon("doc", 16)}</a>` : ""}
        ${p.github ? `<a class="pill-btn" href="${esc(safeUrl(p.github))}" target="_blank" rel="noopener">${linkLabel(p.github)} ${icon("arrow", 16)}</a>` : ""}
        ${p.demo ? `<a class="pill-btn" href="${esc(safeUrl(p.demo))}" target="_blank" rel="noopener">Live demo ${icon("arrow", 16)}</a>` : ""}
      </div>`;
    const m = $("#modal");
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add("open"));
    document.body.classList.add("no-scroll");
    $(".modal-panel", m).focus();
    const close = () => {
      m.classList.remove("open");
      document.body.classList.remove("no-scroll");
      setTimeout(() => (m.hidden = true), 300);
      document.removeEventListener("keydown", onKey);
      opener && opener.focus();
    };
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    $$("[data-close]", m).forEach((b) => (b.onclick = close));
  }

  /* ---------------- interactions ---------------- */
  function wire() {
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-project]");
      if (b) return openProject(b.dataset.project, b);
      const card = e.target.closest(".blog, .proj");
      if (card && !e.target.closest("a")) {
        const btn = $("[data-project]", card);
        if (btn) openProject(btn.dataset.project, btn);
      }
      const rh = e.target.closest(".row-head");
      if (rh) {
        const open = rh.getAttribute("aria-expanded") !== "true";
        rh.setAttribute("aria-expanded", open);
        rh.parentElement.classList.toggle("open", open);
      }
      const f = e.target.closest("[data-filter]");
      if (f) {
        $$("[data-filter]").forEach((x) => x.classList.toggle("on", x === f));
        $$(".proj").forEach((c) => {
          const show = f.dataset.filter === "*" || c.dataset.cat === f.dataset.filter;
          c.classList.toggle("hide", !show);
        });
      }
    });
    const form = $("#contactForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const note = $("#formNote");
        const name = form.name.value.trim(), email = form.email.value.trim(), msg = form.message.value.trim();
        if (!name || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          note.textContent = "Please fill in your name, a valid email and a message.";
          note.className = "form-note err";
          return;
        }
        const body = encodeURIComponent(`${msg}\n\n${name}\n${email}`);
        location.href = `mailto:${D.profile.email}?subject=${encodeURIComponent("Portfolio message from " + name)}&body=${body}`;
        note.textContent = "Opening your email app to send the message.";
        note.className = "form-note ok";
      });
    }
  }

  /* ---------------- machine-readable profile (recruiter tools, Google) ---------------- */
  function writeMeta() {
    const p = D.profile;
    const skills = list(D.skillGroups).flatMap((g) => list(g.skills));
    const desc = [p.role, p.bio || p.summary].filter(Boolean).join(". ").replace(/\s+/g, " ").slice(0, 300);
    const setMeta = (name, content) => {
      let m = document.querySelector(`meta[name="${name}"]`);
      if (!m) { m = document.createElement("meta"); m.name = name; document.head.appendChild(m); }
      m.content = content;
    };
    setMeta("description", desc);
    setMeta("keywords", skills.join(", "));
    const abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
    const ld = {
      "@context": "https://schema.org",
      "@type": "Person",
      name: p.name,
      jobTitle: (p.role || "").split("|")[0].trim(),
      description: desc,
      email: p.email ? "mailto:" + p.email : undefined,
      image: p.photo ? abs(p.photo) : undefined,
      address: p.location ? { "@type": "PostalAddress", addressLocality: p.location, addressCountry: "BD" } : undefined,
      alumniOf: list(D.education).map((e) => ({ "@type": "EducationalOrganization", name: e.institution })),
      knowsAbout: skills,
      hasCredential: list(D.certifications).map((c) => ({ "@type": "EducationalOccupationalCredential", name: c.name, recognizedBy: c.issuer ? { "@type": "Organization", name: c.issuer } : undefined, url: c.verifyLink || undefined })),
      award: list(D.achievements).map((a) => a.title),
      sameAs: list(D.social).map((x) => x.url).filter((u) => /^https?:/.test(u || "")),
    };
    let tag = document.getElementById("ld-person");
    if (!tag) { tag = document.createElement("script"); tag.type = "application/ld+json"; tag.id = "ld-person"; document.head.appendChild(tag); }
    tag.textContent = JSON.stringify(ld);
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    let res;
    try {
      res = await window.PF_loadContent();
    } catch (e) {
      $("#app").innerHTML = `<div class="fatal"><h1>Sorry, the portfolio couldn't load.</h1><p>Please refresh the page in a moment.</p></div>`;
      $("#loader").classList.add("done");
      return;
    }
    D = res.data;
    window.PF_DATA = D;
    if (res.source === "draft" || res.previewError) {
      const bar = $("#previewBar");
      bar.hidden = false;
      bar.textContent = res.previewError || "Preview: you are seeing the unpublished draft. Visitors still see the published version.";
      bar.classList.toggle("warn", !!res.previewError);
    }
    document.title = `${D.profile.name} | ${(D.profile.role || "Portfolio").split("|")[0].trim()} Portfolio`;
    writeMeta();
    renderNav();
    $("#app").innerHTML =
      heroHTML() +
      visibleSections()
        .filter((s) => s.type !== "stats")
        .map((s) => (R[s.type] ? R[s.type](s) : ""))
        .join("");
    renderFooter();
    wire();
    if (location.hash) setTimeout(() => { const t = document.getElementById(location.hash.slice(1)); t && t.scrollIntoView(); }, 50);
    window.PF_RENDERED = true;
    document.dispatchEvent(new CustomEvent("pf:rendered"));
  }
  boot();
})();
