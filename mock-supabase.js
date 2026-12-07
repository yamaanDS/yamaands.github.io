/* Test double for supabase-js, used only by the automated tests (not shipped).
   Mimics the calls admin.js makes and enforces the same roles as schema.sql. */
(function () {
  const LS = window.localStorage;
  const db = () => JSON.parse(LS.getItem("mockdb") || '{"content":{},"versions":[],"files":{}}');
  const put = (d) => LS.setItem("mockdb", JSON.stringify(d));
  const USERS = {
    "admin@x.com": { id: "u-admin", role: "admin", pw: "correct-horse" },
    "editor@x.com": { id: "u-editor", role: "editor", pw: "correct-horse" },
    "stranger@x.com": { id: "u-stranger", role: null, pw: "correct-horse" },
  };
  const me = () => JSON.parse(LS.getItem("mock-session") || "null");
  const roleOf = () => { const s = me(); if (!s) return null; const u = Object.values(USERS).find((x) => x.id === s.user.id); return u && u.role; };
  window.__calls = [];

  class Q {
    constructor(t) { this.t = t; this.f = {}; this.op = "select"; }
    select() { return this; } order() { return this; } limit() { return this; }
    eq(k, v) { this.f[k] = v; return this; }
    maybeSingle() { this.mode = "maybe"; return this; }
    single() { this.mode = "single"; return this; }
    upsert(row) { this.op = "upsert"; this.row = row; return this; }
    exec() {
      window.__calls.push([this.t, this.op]);
      const d = db(), role = roleOf();
      if (this.t === "admins") {
        const s = me(); const u = s && Object.values(USERS).find((x) => x.id === s.user.id);
        const row = u && u.role ? { role: u.role } : null;
        return { data: row, error: null };
      }
      if (this.t === "site_content") {
        if (this.op === "upsert") {
          if (!role || this.row.id !== "draft") return { data: null, error: { message: "new row violates row-level security policy" } };
          if (!this.row.data.profile || !this.row.data.sections) return { data: null, error: { message: "violates check constraint" } };
          d.content.draft = { id: "draft", data: this.row.data, updated_at: new Date().toISOString() }; put(d);
          return { data: null, error: null };
        }
        const rows = Object.values(d.content).filter((r) => r.id === "published" || role);
        return { data: JSON.parse(JSON.stringify(rows)), error: null };
      }
      if (this.t === "content_versions") {
        if (!role) return { data: [], error: null };
        let rows = d.versions.slice().reverse();
        if (this.f.id != null) rows = rows.filter((r) => r.id === this.f.id);
        return { data: this.mode === "single" ? rows[0] : rows, error: null };
      }
      return { data: null, error: { message: "unknown table " + this.t } };
    }
    then(res, rej) { return Promise.resolve(this.exec()).then(res, rej); }
  }

  const listeners = [];
  window.supabase = {
    createClient(url, key) {
      const base = url.replace(/\/$/, "");
      return {
        auth: {
          async getSession() { return { data: { session: me() } }; },
          async signInWithPassword({ email, password }) {
            const u = USERS[email];
            if (!u || u.pw !== password) return { data: {}, error: { message: "Invalid login credentials" } };
            const session = { user: { id: u.id, email }, access_token: "tok-" + u.id };
            LS.setItem("mock-session", JSON.stringify(session));
            LS.setItem("sb-mock-auth-token", JSON.stringify({ access_token: session.access_token }));
            return { data: { session }, error: null };
          },
          async signOut() { LS.removeItem("mock-session"); LS.removeItem("sb-mock-auth-token"); listeners.forEach((f) => f("SIGNED_OUT", null)); return { error: null }; },
          onAuthStateChange(f) { listeners.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
          async resetPasswordForEmail() { return { error: null }; },
          async updateUser() { return { error: null }; },
        },
        from: (t) => new Q(t),
        async rpc(name, args) {
          window.__calls.push(["rpc", name]);
          const d = db(), role = roleOf();
          if (name === "publish_content") {
            if (role !== "admin") return { error: { message: "Only admins can publish" } };
            d.content.published = { id: "published", data: d.content.draft.data, updated_at: new Date().toISOString() };
            d.versions.push({ id: d.versions.length + 1, note: args.note, published_at: new Date().toISOString(), data: d.content.draft.data });
            put(d); return { data: null, error: null };
          }
          if (name === "restore_version") {
            if (!role) return { error: { message: "Not allowed" } };
            const v = d.versions.find((x) => x.id === args.version_id);
            d.content.draft = { id: "draft", data: v.data }; put(d); return { error: null };
          }
          return { error: { message: "unknown rpc" } };
        },
        storage: {
          from(bucket) {
            return {
              async upload(path, file, opts) {
                if (!roleOf()) return { error: { message: "row-level security" } };
                const d = db(); d.files[path] = { size: file.size, type: opts.contentType }; put(d);
                window.__lastUpload = { path, size: file.size, type: opts.contentType };
                return { data: { path }, error: null };
              },
              getPublicUrl(path) { return { data: { publicUrl: `${base}/storage/v1/object/public/${bucket}/${path}` } }; },
              async list(prefix) {
                const d = db(); const paths = Object.keys(d.files);
                if (!prefix) {
                  const folders = [...new Set(paths.filter((p) => p.includes("/")).map((p) => p.split("/")[0]))];
                  return { data: folders.map((n) => ({ name: n, id: null })), error: null };
                }
                return { data: paths.filter((p) => p.startsWith(prefix + "/")).map((p) => ({ name: p.slice(prefix.length + 1), id: p })), error: null };
              },
              async remove(paths) {
                if (roleOf() !== "admin") return { error: { message: "not allowed" } };
                const d = db(); paths.forEach((p) => delete d.files[p]); put(d); return { error: null };
              },
            };
          },
        },
      };
    },
  };
})();
