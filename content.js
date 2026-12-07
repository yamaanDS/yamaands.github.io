/* Loads the site's content.
   1. Published content from Supabase (normal visitors)
   2. Draft content from Supabase when the URL has ?preview=1 and you are
      logged in to /admin in the same browser
   3. Falls back to content/site.js if Supabase is not configured or
      cannot be reached, so the site never shows a blank page. */
(function () {
  const cfg = window.PF_CONFIG || {};
  const configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms)),
    ]);
  }

  function sessionToken() {
    try {
      const ref = new URL(cfg.SUPABASE_URL).hostname.split(".")[0];
      const raw = localStorage.getItem(`sb-${ref}-auth-token`);
      return raw ? JSON.parse(raw).access_token : null;
    } catch (e) {
      return null;
    }
  }

  async function fromSupabase(row, token) {
    const url = `${cfg.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/site_content?id=eq.${row}&select=data,updated_at`;
    const res = await withTimeout(
      fetch(url, {
        // apikey works with both the legacy "anon" key and the newer "publishable" key;
        // Authorization is only sent for previews (your logged-in session).
        headers: Object.assign({ apikey: cfg.SUPABASE_ANON_KEY }, token ? { Authorization: `Bearer ${token}` } : {}),
        cache: "no-store",
      }),
      7000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!rows.length) throw new Error(`no ${row} content yet`);
    return rows[0].data;
  }

  async function fromFile() {
    if (!window.PF_SEED) throw new Error("content/site.js missing");
    return window.PF_SEED;
  }

  window.PF_loadContent = async function () {
    const preview = new URLSearchParams(location.search).get("preview") === "1";
    if (configured) {
      if (preview) {
        const token = sessionToken();
        try {
          if (!token) throw new Error("not logged in");
          return { data: await fromSupabase("draft", token), source: "draft" };
        } catch (e) {
          console.warn("Preview unavailable:", e.message);
          const r = { data: await fromSupabase("published").catch(fromFile), source: "published" };
          r.previewError = "Preview needs you to be logged in to the admin dashboard in this browser.";
          return r;
        }
      }
      try {
        return { data: await fromSupabase("published"), source: "published" };
      } catch (e) {
        console.warn("Falling back to content/site.js:", e.message);
      }
    }
    return { data: await fromFile(), source: "file" };
  };
})();
