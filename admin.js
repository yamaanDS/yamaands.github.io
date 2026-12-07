/* Portfolio admin dashboard.
   Talks to Supabase with the logged-in user's session. Every write is
   checked again by the database's Row Level Security rules, so this file
   holds no secrets and cannot grant itself extra rights. */
(function () {
  "use strict";
  const CFG = window.PF_CONFIG || {};
  const S = window.ADMIN_SCHEMA;
  const BUCKET = CFG.MEDIA_BUCKET || "media";
  const SITE_ROOT = new URL("../", location.href).href;
  const IMG_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const MAX_IMG = 8 * 1024 * 1024, MAX_FILE = 10 * 1024 * 1024;

  const $ = (s, c) => (c || document).querySelector(s);
  const state = { sb: null, user: null, role: null, data: null, published: null, dirty: false, tab: "profile", open: {}, saving: false };

  /* ---------------- tiny DOM helper ---------------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v; // only used with trusted icon SVG
      else el.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((k) => k != null && k !== false && el.append(k.nodeType ? k : String(k)));
    return el;
  }
  const uid = (p) => `${p || "i"}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const getPath = (path) => path.split(".").reduce((o, k) => (o[k] = o[k] ?? (k === "profile" ? {} : [])), state.data);
  const src = (v) => (!v ? "" : /^(https?:|data:|blob:)/.test(v) ? v : SITE_ROOT + v.replace(/^\.?\//, ""));
  const fmtDate = (d) => new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const slug = (s) => String(s).toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "file";

  function toast(msg, kind) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show " + (kind || "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = "toast"), kind === "err" ? 6000 : 3000);
  }

  /* dialog: returns the value of the button pressed (or null) */
  function dialog(title, body, buttons) {
    const d = $("#dlg");
    $("#dlgTitle").textContent = title;
    const b = $("#dlgBody");
    b.innerHTML = "";
    if (typeof body === "string") b.append(h("p", {}, body));
    else if (body) b.append(body);
    const a = $("#dlgActions");
    a.innerHTML = "";
    buttons.forEach(([val, label, cls]) => a.append(h("button", { class: "btn " + (cls || ""), value: val }, label)));
    d.showModal();
    return new Promise((res) => d.addEventListener("close", () => res(d.returnValue || null), { once: true }));
  }

  /* ---------------- status / dirty ---------------- */
  function setDirty(v) {
    state.dirty = v;
    $("#saveBtn").disabled = !v || state.saving;
    updateStatus();
  }
  function updateStatus() {
    const dot = $("#statusDot"), txt = $("#statusText");
    const same = state.published && JSON.stringify(state.published) === JSON.stringify(state.data);
    if (state.dirty) { dot.className = "dot warn"; txt.textContent = "Unsaved changes"; }
    else if (!state.published) { dot.className = "dot warn"; txt.textContent = "Saved as draft · nothing published yet"; }
    else if (same) { dot.className = "dot ok"; txt.textContent = "Live site is up to date"; }
    else { dot.className = "dot info"; txt.textContent = "Draft saved · not published yet"; }
  }
  const changed = () => setDirty(true);

  /* ---------------- validation ---------------- */
  const SAFE_URL = /^(https?:\/\/|mailto:|tel:|#|\.{0,2}\/?[\w-])/i;
  function validateField(f, v) {
    const s = Array.isArray(v) ? v.join("\n") : v == null ? "" : String(v);
    if (f.required && !s.trim()) return `${f.label} is required.`;
    if (f.max && s.length > f.max) return `${f.label} is too long (${s.length}/${f.max}).`;
    if (s && (f.type === "url" || f.type === "image" || f.type === "file")) {
      if (/^\s*(javascript|data|vbscript):/i.test(s) || !SAFE_URL.test(s.trim())) return `${f.label} must be a web link (https://…) or a file path.`;
    }
    if (s && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return `${f.label} is not a valid email.`;
    return null;
  }
  function validateAll() {
    const errs = [];
    S.tabs.forEach((tab) => {
      if (tab.kind === "object") {
        tab.groups.forEach((g) => g.fields.forEach((f) => { const e = validateField(f, state.data.profile[f.key]); e && errs.push(`${tab.label}: ${e}`); }));
      } else if (tab.kind === "list") {
        getPath(tab.path).forEach((it, i) => tab.fields.forEach((f) => {
          const e = validateField(f, it[f.key]);
          e && errs.push(`${tab.label} #${i + 1} (${it[tab.titleKey] || "untitled"}): ${e}`);
        }));
      }
    });
    state.data.sections.forEach((s, i) => {
      if (s.type === "custom") {
        if (!String(s.title || "").trim()) errs.push(`Sections #${i + 1}: a custom section needs a title.`);
        (s.items || []).forEach((it, j) => S.customItem.forEach((f) => { const e = validateField(f, it[f.key]); e && errs.push(`Section “${s.title}” card ${j + 1}: ${e}`); }));
      }
    });
    if (JSON.stringify(state.data).length > 2500000) errs.push("The content is too large (over 2.5 MB). Remove some text.");
    return errs;
  }

  /* ---------------- backend ---------------- */
  async function loadContent() {
    const { data, error } = await state.sb.from("site_content").select("id,data,updated_at");
    if (error) throw error;
    const draft = data.find((r) => r.id === "draft"), pub = data.find((r) => r.id === "published");
    state.published = pub ? pub.data : null;
    if (draft) { state.data = draft.data; setDirty(false); return; }
    if (pub) { state.data = clone(pub.data); setDirty(false); return; }
    // first run: import the content bundled with the site
    if (!window.PF_SEED) throw new Error("Could not read content/site.js");
    state.data = clone(window.PF_SEED);
    setDirty(true);
    toast("Loaded your existing content. Save and publish to put it in the database.", "info");
  }

  async function save() {
    if (!state.dirty) return true;
    const errs = validateAll();
    if (errs.length) {
      await dialog("Fix these before saving", h("ul", { class: "errlist" }, errs.slice(0, 25).map((e) => h("li", {}, e))), [["ok", "OK", "primary"]]);
      return false;
    }
    state.saving = true;
    $("#saveBtn").textContent = "Saving…";
    $("#saveBtn").disabled = true;
    const { error } = await state.sb.from("site_content").upsert({ id: "draft", data: state.data });
    state.saving = false;
    $("#saveBtn").textContent = "Save draft";
    if (error) { toast("Couldn't save: " + error.message, "err"); setDirty(true); return false; }
    setDirty(false);
    toast("Draft saved", "ok");
    return true;
  }

  async function preview() {
    if (!(await save())) return;
    window.open(SITE_ROOT + "?preview=1", "_blank", "noopener");
  }

  async function publish() {
    if (state.role !== "admin") return toast("Only admins can publish.", "err");
    const note = h("input", { type: "text", maxlength: "200", placeholder: "What changed? (optional)", class: "inp" });
    const body = h("div", {}, h("p", {}, "This replaces what visitors see with your current draft. Earlier versions stay in History."), note);
    const ok = await dialog("Publish to your live site?", body, [["cancel", "Cancel"], ["go", "Publish now", "primary"]]);
    if (ok !== "go") return;
    if (!(await save())) return;
    $("#publishBtn").disabled = true;
    const { error } = await state.sb.rpc("publish_content", { note: note.value.trim() || null });
    $("#publishBtn").disabled = false;
    if (error) return toast("Publish failed: " + error.message, "err");
    state.published = clone(state.data);
    updateStatus();
    toast("Published! Your live site now shows these changes.", "ok");
    if (state.tab === "history") render();
  }

  /* ---------------- uploads ---------------- */
  async function shrinkImage(file) {
    if (file.type === "image/gif") return file;
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) return file;
    const max = 1800, r = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (r === 1 && file.size < 700 * 1024) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/webp", 0.84));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, ".webp"), { type: "image/webp" }) : file;
  }

  async function upload(file, field) {
    const isImg = IMG_TYPES.includes(file.type);
    const isAudio = (field.accept || "").includes("audio");
    const accept = field.type === "image" ? IMG_TYPES : isAudio ? ["audio/mpeg", "audio/mp3"] : (field.accept || "").includes("image") ? IMG_TYPES.concat("application/pdf") : ["application/pdf"];
    if (!accept.includes(file.type)) throw new Error(`That file type (${file.type || "unknown"}) isn't allowed here. Use ${field.type === "image" ? "JPG, PNG, WebP or GIF" : isAudio ? "an MP3 file" : "PDF" + (accept.length > 1 ? " or an image" : "")}.`);
    if (file.size > (isImg ? MAX_IMG : MAX_FILE)) throw new Error(`File is too big (max ${isImg ? 8 : 10} MB).`);
    if (isImg) file = await shrinkImage(file);
    const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${field.folder || "misc"}/${Date.now().toString(36)}-${slug(file.name)}.${ext}`;
    const { error } = await state.sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) throw error;
    return state.sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  /* ---------------- field widgets ---------------- */
  function fieldEl(f, obj, onChange) {
    const id = uid("f");
    const wrap = h("div", { class: "field" + (["textarea", "list", "image", "file", "icon"].includes(f.type) ? " full" : "") });
    const label = h("label", { for: id }, f.label, f.required ? h("span", { class: "req" }, " *") : "");
    const err = h("p", { class: "ferr" });
    const check = () => { const e = validateField(f, obj[f.key]); err.textContent = e || ""; wrap.classList.toggle("bad", !!e); };
    const set = (v) => { obj[f.key] = v; onChange && onChange(); changed(); };
    let input;

    switch (f.type) {
      case "textarea":
        input = h("textarea", { id, rows: f.rows || 3, maxlength: f.max });
        input.value = obj[f.key] || "";
        input.oninput = () => set(input.value);
        break;
      case "list":
        input = h("textarea", { id, rows: Math.max(3, (obj[f.key] || []).length + 1) });
        input.value = (obj[f.key] || []).join("\n");
        input.oninput = () => set(input.value.split("\n").map((x) => x.trim()).filter(Boolean));
        break;
      case "bool":
        input = h("input", { id, type: "checkbox", class: "switch" });
        input.checked = !!obj[f.key];
        input.onchange = () => set(input.checked);
        wrap.classList.add("inline");
        break;
      case "select":
        input = h("select", { id }, f.options.map(([v, l]) => h("option", { value: v }, l)));
        input.value = obj[f.key] || f.options[0][0];
        input.onchange = () => set(input.value);
        break;
      case "icon": {
        input = h("div", { class: "icon-pick", role: "radiogroup", "aria-label": f.label });
        Object.keys(window.PF_ICONS).filter((k) => !["linkedin", "github", "email", "facebook", "x", "phone", "arrow", "doc", "link"].includes(k)).forEach((k) => {
          const b = h("button", { type: "button", class: obj[f.key] === k ? "on" : "", title: k, "aria-label": k, html: window.pfIcon(k, 20) });
          b.onclick = () => { input.querySelectorAll("button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); set(k); };
          input.append(b);
        });
        break;
      }
      case "image":
      case "file": {
        const isImg = f.type === "image";
        const prev = h("div", { class: "media-prev" + (isImg ? "" : " doc") });
        const txt = h("input", { id, type: "text", placeholder: "Upload, or paste a link", value: obj[f.key] || "" });
        const fileIn = h("input", { type: "file", accept: isImg ? IMG_TYPES.join(",") : f.accept || "application/pdf", hidden: true });
        const upBtn = h("button", { type: "button", class: "btn sm" }, obj[f.key] ? "Replace" : "Upload");
        const rmBtn = h("button", { type: "button", class: "btn sm ghost" }, "Remove");
        const paint = () => {
          prev.innerHTML = "";
          const v = obj[f.key];
          if (!v) prev.append(h("span", { class: "muted" }, isImg ? "No image" : "No file"));
          else if (isImg || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(v)) prev.append(h("img", { src: src(v), alt: "" }));
          else if (/\.(mp3|m4a|ogg)(\?|$)/i.test(v)) prev.append(h("audio", { src: src(v), controls: true, preload: "none" }));
          else prev.append(h("a", { href: src(v), target: "_blank", rel: "noopener" }, "Open file ↗"));
          upBtn.textContent = v ? "Replace" : "Upload";
          rmBtn.hidden = !v;
        };
        txt.oninput = () => { set(txt.value.trim()); paint(); };
        upBtn.onclick = () => fileIn.click();
        rmBtn.onclick = () => { txt.value = ""; set(""); paint(); };
        fileIn.onchange = async () => {
          const file = fileIn.files[0];
          fileIn.value = "";
          if (!file) return;
          upBtn.disabled = true; upBtn.textContent = "Uploading…"; wrap.classList.add("busy");
          try {
            const u = await upload(file, f);
            txt.value = u; set(u); paint(); check();
            toast("Uploaded. Save draft to keep it.", "ok");
          } catch (e) {
            toast("Upload failed: " + (e.message || e), "err");
          } finally {
            upBtn.disabled = false; wrap.classList.remove("busy"); paint();
          }
        };
        paint();
        input = h("div", { class: "media-field" }, prev, h("div", { class: "media-ctrl" }, txt, h("div", { class: "row-btns" }, upBtn, rmBtn, fileIn)));
        txt.onblur = check;
        break;
      }
      default:
        input = h("input", { id, type: f.type === "email" ? "email" : f.type === "url" ? "url" : "text", maxlength: f.max, value: obj[f.key] || "" });
        input.oninput = () => set(input.value);
    }
    if (input.tagName && /INPUT|TEXTAREA|SELECT/.test(input.tagName)) input.addEventListener("blur", check);
    wrap.append(label, input);
    if (f.help) wrap.append(h("p", { class: "help" }, f.help));
    wrap.append(err);
    return wrap;
  }

  /* ---------------- generic list editor ---------------- */
  function listEditor(arr, cfg) {
    // cfg: {fields, titleKey, subKey, thumbKey, featureKey, newItem, openKey, label}
    const box = h("div", { class: "list" });
    const paint = () => {
      box.innerHTML = "";
      if (!arr.length) box.append(h("p", { class: "empty" }, "Nothing here yet."));
      arr.forEach((it, i) => {
        const isOpen = state.open[cfg.openKey] === it.id;
        const title = h("strong", {}, it[cfg.titleKey] || "Untitled");
        const sub = cfg.subKey ? h("small", {}, String(it[cfg.subKey] || "")) : "";
        const thumb = cfg.thumbKey ? h("span", { class: "thumb" }, it[cfg.thumbKey] ? h("img", { src: src(it[cfg.thumbKey]), alt: "" }) : "") : "";
        const move = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); paint(); };
        const head = h("div", { class: "item-head", draggable: "true" },
          h("span", { class: "grip", title: "Drag to reorder", "aria-hidden": "true" }, "⋮⋮"),
          thumb,
          h("button", { class: "item-title", type: "button", "aria-expanded": isOpen, onclick: () => { state.open[cfg.openKey] = isOpen ? null : it.id; paint(); } }, title, sub),
          h("div", { class: "row-btns" },
            cfg.featureKey ? h("button", { type: "button", class: "btn sm icon star" + (it[cfg.featureKey] ? " on" : ""), title: it[cfg.featureKey] ? "Featured (click to un-feature)" : "Feature this", "aria-pressed": !!it[cfg.featureKey],
              onclick: () => { it[cfg.featureKey] = !it[cfg.featureKey]; changed(); paint(); } }, "★") : "",
            h("button", { type: "button", class: "btn sm icon", title: "Move up", "aria-label": "Move up", disabled: i === 0, onclick: () => move(-1) }, "↑"),
            h("button", { type: "button", class: "btn sm icon", title: "Move down", "aria-label": "Move down", disabled: i === arr.length - 1, onclick: () => move(1) }, "↓"),
            h("button", { type: "button", class: "btn sm icon", title: "Duplicate", "aria-label": "Duplicate", onclick: () => { const c = clone(it); c.id = uid("i"); arr.splice(i + 1, 0, c); state.open[cfg.openKey] = c.id; changed(); paint(); } }, "⧉"),
            h("button", { type: "button", class: "btn sm icon danger", title: "Delete", "aria-label": "Delete", onclick: async () => {
              const ok = await dialog("Delete this item?", `“${it[cfg.titleKey] || "Untitled"}” will be removed from the draft. (It stays on the live site until you publish.)`, [["no", "Cancel"], ["yes", "Delete", "danger"]]);
              if (ok === "yes") { arr.splice(i, 1); changed(); paint(); }
            } }, "✕")
          )
        );
        // drag & drop reorder
        head.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", String(i)); head.parentElement.classList.add("dragging"); });
        head.addEventListener("dragend", () => head.parentElement.classList.remove("dragging"));
        const card = h("div", { class: "item" + (isOpen ? " open" : "") }, head);
        card.addEventListener("dragover", (e) => { e.preventDefault(); card.classList.add("over"); });
        card.addEventListener("dragleave", () => card.classList.remove("over"));
        card.addEventListener("drop", (e) => {
          e.preventDefault(); card.classList.remove("over");
          const from = +e.dataTransfer.getData("text/plain");
          if (Number.isNaN(from) || from === i) return;
          const [m] = arr.splice(from, 1); arr.splice(i, 0, m); changed(); paint();
        });
        if (isOpen) {
          const form = h("div", { class: "grid" });
          cfg.fields.forEach((f) => form.append(fieldEl(f, it, () => {
            if (f.key === cfg.titleKey) title.textContent = it[f.key] || "Untitled";
          })));
          card.append(h("div", { class: "item-body" }, form, h("div", { class: "item-foot" }, h("button", { type: "button", class: "btn sm", onclick: () => { state.open[cfg.openKey] = null; paint(); } }, "Done"))));
        }
        box.append(card);
      });
    };
    paint();
    const add = h("button", { type: "button", class: "btn", onclick: () => {
      const it = cfg.newItem(); arr.unshift(it); state.open[cfg.openKey] = it.id; changed(); paint();
      box.scrollIntoView({ behavior: "smooth", block: "start" });
    } }, `+ Add ${cfg.label || "item"}`);
    return { box, add };
  }

  const blankFrom = (fields) => {
    const o = { id: uid("i") };
    fields.forEach((f) => (o[f.key] = f.type === "list" ? [] : f.type === "bool" ? false : f.type === "select" ? f.options[0][0] : f.type === "icon" ? "spark" : ""));
    return o;
  };

  /* ---------------- panels ---------------- */
  function panelHead(title, intro, extra) {
    return h("div", { class: "phead" }, h("div", {}, h("h1", {}, title), intro ? h("p", { class: "muted" }, intro) : ""), extra || "");
  }

  const PANELS = {
    object(tab) {
      const obj = getPath(tab.path);
      return [panelHead(tab.label, tab.intro), ...tab.groups.map((g) => h("section", { class: "card" }, h("h2", {}, g.title), h("div", { class: "grid" }, g.fields.map((f) => fieldEl(f, obj)))))];
    },
    list(tab) {
      const arr = getPath(tab.path);
      const singular = tab.label.replace(/ies$/, "y").replace(/s$/, "").toLowerCase();
      const { box, add } = listEditor(arr, { fields: tab.fields, titleKey: tab.titleKey, subKey: tab.subKey, thumbKey: tab.thumbKey, featureKey: tab.featureKey, openKey: tab.id, label: singular, newItem: () => blankFrom(tab.fields) });
      return [panelHead(tab.label, tab.intro, add), box];
    },
    sections(tab) {
      const arr = state.data.sections;
      const box = h("div", { class: "list" });
      const paint = () => {
        box.innerHTML = "";
        arr.forEach((s, i) => {
          const isOpen = state.open.sections === s.id;
          const move = (d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); paint(); };
          const vis = h("input", { type: "checkbox", class: "switch", "aria-label": "Visible", title: "Show on site" });
          vis.checked = s.visible !== false;
          vis.onchange = () => { s.visible = vis.checked; changed(); card.classList.toggle("hidden-sec", !vis.checked); };
          const card = h("div", { class: "item" + (isOpen ? " open" : "") + (s.visible === false ? " hidden-sec" : "") },
            h("div", { class: "item-head" },
              h("label", { class: "vis" }, vis, h("span", { class: "sr" }, "Visible")),
              h("button", { class: "item-title", type: "button", "aria-expanded": isOpen, onclick: () => { state.open.sections = isOpen ? null : s.id; paint(); } },
                h("strong", {}, s.title || s.navLabel || S.sectionTypes[s.type]), h("small", {}, S.sectionTypes[s.type] || s.type)),
              h("div", { class: "row-btns" },
                h("button", { type: "button", class: "btn sm icon", "aria-label": "Move up", disabled: i === 0, onclick: () => move(-1) }, "↑"),
                h("button", { type: "button", class: "btn sm icon", "aria-label": "Move down", disabled: i === arr.length - 1, onclick: () => move(1) }, "↓"),
                s.type === "custom" ? h("button", { type: "button", class: "btn sm icon danger", "aria-label": "Delete section", onclick: async () => {
                  if ((await dialog("Delete this section?", `“${s.title}” and its cards will be removed from the draft.`, [["no", "Cancel"], ["yes", "Delete", "danger"]])) === "yes") { arr.splice(i, 1); changed(); paint(); }
                } }, "✕") : ""
              )));
          if (isOpen) {
            const fields = [
              { key: "title", label: "Heading", max: 80 },
              { key: "subtitle", label: "Sub-heading", type: "textarea", rows: 2, max: 300 },
              { key: "navLabel", label: "Menu label", max: 24 },
              { key: "showInNav", label: "Show in top menu", type: "bool" },
            ];
            if (s.type === "custom") fields.push({ key: "body", label: "Text", type: "textarea", rows: 5, max: 5000, help: "Leave an empty line between paragraphs." });
            const form = h("div", { class: "grid" }, fields.map((f) => fieldEl(Object.assign({ type: "text" }, f), s)));
            const body = h("div", { class: "item-body" }, form);
            if (s.type === "custom") {
              s.items = s.items || [];
              const { box: ib, add } = listEditor(s.items, { fields: S.customItem, titleKey: "title", thumbKey: "image", openKey: "custom_" + s.id, label: "card", newItem: () => blankFrom(S.customItem) });
              body.append(h("div", { class: "sub-head" }, h("h3", {}, "Cards"), add), ib);
            }
            if (s.type === "stats" || s.type === "contact") body.append(h("p", { class: "help" }, s.type === "stats" ? "Edit the numbers in “Stats strip”." : "Edit the heading and text in “Profile & hero → Contact section”."));
            card.append(body);
          }
          box.append(card);
        });
      };
      paint();
      const add = h("button", { class: "btn", type: "button", onclick: () => {
        const s = { id: uid("sec"), type: "custom", title: "New section", navLabel: "", subtitle: "", body: "", items: [], visible: true, showInNav: false };
        const ci = arr.findIndex((x) => x.type === "contact");
        arr.splice(ci < 0 ? arr.length : ci, 0, s);
        state.open.sections = s.id; changed(); paint();
      } }, "+ Add custom section");
      return [panelHead(tab.label, tab.intro, add), h("p", { class: "help" }, "The hero is always first. Untick a section to hide it from visitors without deleting anything."), box];
    },
    async media(tab) {
      const grid = h("div", { class: "media-grid" }, h("p", { class: "muted" }, "Loading…"));
      (async () => {
        const files = [];
        const { data: top, error } = await state.sb.storage.from(BUCKET).list("", { limit: 100 });
        if (error) { grid.innerHTML = ""; grid.append(h("p", { class: "ferr" }, error.message)); return; }
        for (const f of top) {
          if (f.id) files.push({ path: f.name, ...f });
          else {
            const { data: inner } = await state.sb.storage.from(BUCKET).list(f.name, { limit: 500, sortBy: { column: "created_at", order: "desc" } });
            (inner || []).filter((x) => x.id).forEach((x) => files.push({ path: `${f.name}/${x.name}`, ...x }));
          }
        }
        grid.innerHTML = "";
        if (!files.length) return grid.append(h("p", { class: "empty" }, "No uploads yet. Files you upload from any editor appear here."));
        const used = JSON.stringify(state.data);
        files.forEach((f) => {
          const url = state.sb.storage.from(BUCKET).getPublicUrl(f.path).data.publicUrl;
          const isImg = /\.(png|jpe?g|webp|gif)$/i.test(f.path);
          const inUse = used.includes(f.path);
          const tile = h("div", { class: "mtile" },
            isImg ? h("img", { src: url, alt: "", loading: "lazy" }) : h("div", { class: "mdoc" }, (f.path.split(".").pop() || "file").toUpperCase()),
            h("small", { title: f.path }, f.path.split("/").pop()),
            h("span", { class: "tag " + (inUse ? "ok" : "") }, inUse ? "in use" : "unused"),
            h("div", { class: "row-btns" },
              h("button", { class: "btn sm", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("Link copied", "ok"); } catch (e) { prompt("Copy this link:", url); } } }, "Copy link"),
              state.role === "admin" ? h("button", { class: "btn sm danger", type: "button", onclick: async () => {
                const msg = inUse ? "This file is used in your content. Deleting it will leave a broken image. Delete anyway?" : "Delete this file permanently? This can't be undone.";
                if ((await dialog("Delete file?", msg, [["no", "Cancel"], ["yes", "Delete", "danger"]])) !== "yes") return;
                const { error: e } = await state.sb.storage.from(BUCKET).remove([f.path]);
                if (e) return toast(e.message, "err");
                tile.remove(); toast("Deleted", "ok");
              } }, "Delete") : ""));
          grid.append(tile);
        });
      })();
      return [panelHead(tab.label, tab.intro), grid];
    },
    async history() {
      const list = h("div", { class: "list" }, h("p", { class: "muted" }, "Loading…"));
      (async () => {
        const { data, error } = await state.sb.from("content_versions").select("id,note,published_at").order("id", { ascending: false }).limit(60);
        list.innerHTML = "";
        if (error) return list.append(h("p", { class: "ferr" }, error.message));
        if (!data.length) return list.append(h("p", { class: "empty" }, "No versions yet. Each time you publish, a copy is kept here."));
        data.forEach((v, i) => list.append(h("div", { class: "item" }, h("div", { class: "item-head" },
          h("div", { class: "item-title static" }, h("strong", {}, fmtDate(v.published_at) + (i === 0 ? "  · live" : "")), h("small", {}, v.note || "No note")),
          h("div", { class: "row-btns" },
            h("button", { class: "btn sm", type: "button", onclick: async () => {
              const { data: row, error: e } = await state.sb.from("content_versions").select("data").eq("id", v.id).single();
              if (e) return toast(e.message, "err");
              download(row.data, `portfolio-version-${v.id}.json`);
            } }, "Download"),
            h("button", { class: "btn sm", type: "button", onclick: async () => {
              if (state.dirty && (await dialog("Discard unsaved changes?", "Restoring replaces your current draft.", [["no", "Cancel"], ["yes", "Restore", "primary"]])) !== "yes") return;
              const { error: e } = await state.sb.rpc("restore_version", { version_id: v.id });
              if (e) return toast(e.message, "err");
              await loadContent(); render(); toast("Version restored into your draft. Preview, then publish.", "ok");
            } }, "Restore to draft"))))));
      })();
      const imp = h("input", { type: "file", accept: "application/json", hidden: true });
      imp.onchange = async () => {
        const f = imp.files[0]; imp.value = "";
        if (!f) return;
        try {
          if (f.size > 3 * 1024 * 1024) throw new Error("File too large");
          const d = JSON.parse(await f.text());
          if (!d || typeof d !== "object" || !d.profile || !Array.isArray(d.sections)) throw new Error("This isn't a portfolio backup file.");
          state.data = d; changed(); render(); toast("Backup loaded into the draft. Save, preview, then publish.", "ok");
        } catch (e) { toast("Import failed: " + e.message, "err"); }
      };
      return [
        panelHead("History & backup", "Every publish is kept (latest 60). Restore any of them into your draft."),
        h("section", { class: "card" }, h("h2", {}, "Backup"),
          h("p", { class: "muted" }, "Download all your text content as one file. Keep it somewhere safe; you can load it back here at any time."),
          h("div", { class: "row-btns" },
            h("button", { class: "btn", type: "button", onclick: () => download(state.data, `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`) }, "Download backup (.json)"),
            h("button", { class: "btn", type: "button", onclick: () => imp.click() }, "Load a backup…"), imp,
            h("button", { class: "btn ghost", type: "button", onclick: async () => {
              if (!state.published) return toast("Nothing has been published yet.", "err");
              if ((await dialog("Throw away the draft?", "Your draft goes back to exactly what is live now.", [["no", "Cancel"], ["yes", "Reset draft", "danger"]])) !== "yes") return;
              state.data = clone(state.published); changed(); await save(); render();
            } }, "Reset draft to live version"))),
        h("section", { class: "card" }, h("h2", {}, "Published versions"), list),
      ];
    },
  };

  function download(obj, name) {
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })), download: name });
    document.body.append(a); a.click(); a.remove();
  }

  /* ---------------- shell ---------------- */
  function renderNav() {
    const nav = $("#sideNav");
    nav.innerHTML = "";
    S.tabs.forEach((t) => nav.append(h("button", { type: "button", class: t.id === state.tab ? "on" : "", "aria-current": t.id === state.tab ? "page" : null,
      onclick: () => { state.tab = t.id; document.body.classList.remove("side-open"); render(); $("#panel").focus(); } }, t.label)));
  }
  async function render() {
    renderNav();
    const tab = S.tabs.find((t) => t.id === state.tab);
    const panel = $("#panel");
    const nodes = await PANELS[tab.kind](tab);
    panel.innerHTML = "";
    nodes.forEach((n) => panel.append(n));
  }

  async function enterApp(session) {
    state.user = session.user;
    const { data: me, error } = await state.sb.from("admins").select("role").eq("user_id", state.user.id).maybeSingle();
    if (error || !me) {
      await state.sb.auth.signOut();
      showLogin("This account is not allowed to edit the site.");
      return;
    }
    state.role = me.role;
    $("#whoami").textContent = `${state.user.email} · ${me.role}`;
    if (me.role !== "admin") { $("#publishBtn").hidden = true; }
    $("#authScreen").hidden = true;
    $("#app").hidden = false;
    $("#panel").innerHTML = "<p class='muted'>Loading your content…</p>";
    try { await loadContent(); }
    catch (e) { $("#panel").innerHTML = ""; $("#panel").append(h("p", { class: "ferr" }, "Couldn't load content: " + (e.message || e))); return; }
    render();
  }

  function showLogin(msg) {
    $("#app").hidden = true;
    $("#authScreen").hidden = false;
    $("#loginForm").hidden = false;
    $("#resetForm").hidden = true;
    $("#loginMsg").textContent = msg || "";
    $("#loginBtn").disabled = false;
  }

  async function boot() {
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase) {
      $("#setupScreen").hidden = false;
      return;
    }
    state.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

    $("#loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("#loginEmail").value.trim(), password = $("#loginPassword").value;
      if (!email || !password) return ($("#loginMsg").textContent = "Enter your email and password.");
      $("#loginBtn").disabled = true; $("#loginMsg").textContent = "";
      const { data, error } = await state.sb.auth.signInWithPassword({ email, password });
      if (error) return showLogin(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      $("#loginPassword").value = "";
      enterApp(data.session);
    });
    $("#forgotBtn").onclick = async () => {
      const email = $("#loginEmail").value.trim();
      if (!email) return ($("#loginMsg").textContent = "Type your email above first.");
      const { error } = await state.sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
      $("#loginMsg").textContent = error ? error.message : "If that email has an account, a reset link is on its way.";
    };
    $("#resetForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pw = $("#newPassword").value;
      if (pw.length < 10) return ($("#resetMsg").textContent = "Use at least 10 characters.");
      const { error } = await state.sb.auth.updateUser({ password: pw });
      if (error) return ($("#resetMsg").textContent = error.message);
      const { data } = await state.sb.auth.getSession();
      enterApp(data.session);
    });
    state.sb.auth.onAuthStateChange((evt) => {
      if (evt === "PASSWORD_RECOVERY") {
        $("#app").hidden = true; $("#authScreen").hidden = false; $("#loginForm").hidden = true; $("#resetForm").hidden = false;
      }
      if (evt === "SIGNED_OUT") showLogin();
    });

    $("#saveBtn").onclick = save;
    $("#previewBtn").onclick = preview;
    $("#publishBtn").onclick = publish;
    $("#logoutBtn").onclick = async () => {
      if (state.dirty && (await dialog("Sign out with unsaved changes?", "Your unsaved edits will be lost.", [["no", "Stay"], ["yes", "Sign out", "danger"]])) !== "yes") return;
      state.dirty = false;
      await state.sb.auth.signOut();
    };
    $("#menuBtn").onclick = () => document.body.classList.toggle("side-open");
    $("#viewSite").href = SITE_ROOT;
    window.addEventListener("beforeunload", (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });
    document.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } });

    const { data } = await state.sb.auth.getSession();
    if (data.session && !location.hash.includes("type=recovery")) enterApp(data.session);
    else if (!location.hash.includes("type=recovery")) showLogin();
  }
  boot();
})();
