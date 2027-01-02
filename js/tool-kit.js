/*
 * Shared plumbing for the spreadsheet web tools (budget.html, ...).
 *  - Who can use it: Pro accounts (free), or whoever bought it (budget: $4.99, lifetime; kit: per tax year; until refunded). Admin always.
 *    Everyone else sees the tool filled with example numbers (preview, nothing saved).
 *  - Saving: owners' work is saved to their account (table sheet_data) and kept in this browser too.
 *  - Downloads: the Excel/PDF versions come from the private "sheets" storage bucket via short signed links.
 * Database rules: supabase/sheets.sql, sheet-data.sql, sheets-pro.sql.
 *
 * Two devices: coming back to the page loads what another device saved. With merge: true (Freelancer Kit) work done on both is put
 *    together: "base" is the copy both started from, so an entry added on either side stays and a removed one stays removed.
 *
 * NRTool.start({ sheet, example(), render(data, api), blank(), banner(), files, merge, years(list) })  api = { save(), owner, setStatus(text) }
 * blank() = what an owner starts with (default: the example); banner() = the preview message; files: false = no Excel download.
 * years(list) = tax years this account bought (Freelancer Kit; null = couldn't tell), called before anything is drawn.
 */
window.NRTool = (function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Three-way merge of plain data: lists by content, objects key by key, single values: mine if I changed it, else theirs.
  function merge(base, mine, theirs) {
    const obj = (x) => x && typeof x === "object" && !Array.isArray(x);
    const key = (x) => JSON.stringify(x, (k, v) => (obj(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));   // the database gives fields back in another order
    const same = (a, b) => key(a) === key(b);
    if (same(mine, theirs)) return mine;
    if (Array.isArray(mine) && Array.isArray(theirs)) {
      const count = (l) => (l || []).reduce((m, x) => { const k = key(x); return m.set(k, (m.get(k) || 0) + 1); }, new Map());
      const b = count(Array.isArray(base) ? base : []), m = count(mine), o = count(theirs), left = new Map(), out = [];
      new Set([...m.keys(), ...o.keys()]).forEach((k) => {
        const n = b.get(k) || 0, dm = (m.get(k) || 0) - n, dt = (o.get(k) || 0) - n;
        left.set(k, n + (dm > 0 && dt > 0 ? Math.max(dm, dt) : dm < 0 && dt < 0 ? Math.min(dm, dt) : dm + dt));   // the same change on both sides counts once
      });
      [...theirs, ...mine].forEach((x) => { const k = key(x), n = left.get(k); if (n > 0) { out.push(x); left.set(k, n - 1); } });
      return out;
    }
    if (obj(mine) && obj(theirs)) {
      const b = obj(base) ? base : {}, out = {};
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach((k) => {
        if (!(k in mine)) { if (!(k in b)) out[k] = theirs[k]; } else if (!(k in theirs)) { if (!(k in b)) out[k] = mine[k]; } else out[k] = merge(b[k], mine[k], theirs[k]);
      });
      return out;
    }
    return base !== undefined && same(mine, base) ? theirs : mine;
  }

  function start(cfg) {
    const A = window.TEAuth, S = window.NR_SHEETS;
    const LOCAL = `nr-sheet-${cfg.sheet}`, UNSAVED = `${LOCAL}-unsaved`, BASE = `${LOCAL}-base`;   // UNSAVED: { u, t } while changes haven't reached the account
    let data = null, owner = false, timer = null, started = false, edits = 0, failed = false;
    let seen;   // time stamp of the account's copy we last read or wrote; undefined = the account couldn't be read
    let base;   // that copy itself (merge only)
    const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
    const row = (cols) => A.client.from("sheet_data").select(cols).eq("sheet", cfg.sheet).maybeSingle();
    const stamp = (r) => (r ? Date.parse(r.updated_at) : 0);
    function synced(at, copy) {
      seen = at;
      if (!cfg.merge) return;
      base = JSON.parse(JSON.stringify(copy));
      try { localStorage.setItem(BASE, JSON.stringify({ u: A.user.id, data: base })); } catch { /* full or private: merging still works while the page is open */ }
    }
    const api = { save, setStatus, get owner() { return owner; } };

    function setStatus(s) { const el = $("[data-tool-status]"); if (el) el.textContent = t(s); }

    function banner() {
      const b = $("[data-tool-banner]");
      if (!b) return;
      if (owner) { b.hidden = true; return; }
      if (cfg.banner) { b.hidden = false; b.innerHTML = cfg.banner(A); return; }
      const p = S.byId[cfg.sheet];
      const price = LOC === "fr-CA" ? p.price.toFixed(2).replace(".", ",") + "\u00a0$" : "$" + p.price.toFixed(2);
      b.hidden = false;
      b.innerHTML = A.user
        ? t("<b>Preview with example numbers.</b> Only the Dashboard is open. <a href=\"#\" data-buy-sheet=\"{s}\">Get it for {p}, one payment</a>, or get <a href=\"pro-features.html\">Pro</a> and it's included free. <a href=\"budget-features.html\">See everything it does</a>.", { s: esc(cfg.sheet), p: price })
        : t("<b>Preview with example numbers.</b> Only the Dashboard is open. <a href=\"account.html?next={n}\">Sign in</a> to use your own: free with <a href=\"pro-features.html\">Pro</a>, or {p} once, no subscription. <a href=\"budget-features.html\">See everything it does</a>.", { n: encodeURIComponent(location.pathname.split("/").pop()), p: price });
    }

    async function downloads() {
      const box = $("[data-tool-downloads]");
      if (!box || cfg.files === false) return;
      const files = S.SHEETS[cfg.sheet].files;
      if (!owner) { box.innerHTML = `<span class="muted small">${t("The Excel version (works in Excel, Google Sheets, Numbers) comes with the sheet.")}</span>`; return; }
      box.innerHTML = files.map((f) => `<button type="button" class="btn" data-dl="${esc(f)}">${t("Download")} ${/\.pdf$/i.test(f) ? "PDF" : "Excel"}${files.length > 2 ? ": " + esc(f.replace(/^NorthRefund_|\.(xlsx|pdf)$/g, "").replace(/_/g, " ")) : ""}</button>`).join(" ");
    }

    async function owns() {
      failed = false;
      if (!A.user || !A.client) return false;
      const { data: rows, error } = await A.client.rpc("my_sheets");
      failed = !!error;
      if (error) { console.warn(error.message); return false; }
      const yes = (rows || []).some((r) => (typeof r === "string" ? r : r.my_sheets) === cfg.sheet);
      if (yes && cfg.years) { const { data: y, error: e } = await A.client.rpc("my_kit_years"); cfg.years(e ? null : y); }
      return yes;
    }

    async function load() {
      owner = await owns();
      data = null; seen = undefined; base = undefined;
      if (owner) {
        let { data: r, error } = await row("data, updated_at");
        if (error) { await new Promise((ok) => setTimeout(ok, 1500)); ({ data: r, error } = await row("data, updated_at")); }
        const mark = read(UNSAVED), kept = mark?.u === A.user.id ? read(LOCAL) : null;   // work that never reached the account
        const saved = r?.data && Object.keys(r.data).length ? r.data : null;
        if (error) {
          data = read(LOCAL); base = read(BASE)?.data;
          if (!data) {   // nothing to show safely: starting empty here could replace the real copy
            owner = false; data = cfg.example(); failed = true;
          }
        } else {
          data = saved;
          synced(stamp(r), saved || {});
          if (kept && saved && cfg.merge) { const b = read(BASE); base = b?.u === A.user.id ? b.data : undefined; data = merge(base, kept, saved); base = JSON.parse(JSON.stringify(saved)); push(); }
          else if (kept && (!saved || mark.t > stamp(r))) { data = kept; push(); }   // this browser is ahead
          if (!data) data = read(LOCAL);
        }
        if (owner) setStatus(error ? "Couldn't reach your account. Changes stay in this browser for now." : "Saved to your account");
      }
      if (!owner) setStatus(failed ? "Couldn't reach your account. Reload the page to see your own numbers." : "");
      if (!data) data = owner && cfg.blank ? cfg.blank() : cfg.example();
      banner();
      downloads();
      cfg.render(data, api);
    }

    // leaving: the page is closing, so there's only time for one request (no look at the account's copy first).
    async function push(leaving) {
      timer = null;
      const at = edits, fail = () => setStatus("Couldn't save to your account. Your changes are still in this browser.");
      if (leaving === true) { if (seen === undefined) return; }
      else {
        const { data: r, error } = await row(cfg.merge ? "data, updated_at" : "updated_at");
        if (error) return fail();
        if (at !== edits) return;   // typed meanwhile: the next save does it all
        if (cfg.merge && r && stamp(r) !== seen) {   // another device saved since: put both together
          data = merge(base, data, r.data);
          localStorage.setItem(LOCAL, JSON.stringify(data));
          cfg.render(data, api);
        }
      }
      const now = new Date(), copy = cfg.merge ? JSON.parse(JSON.stringify(data)) : null;
      const { error } = await A.client.from("sheet_data").upsert({ user_id: A.user.id, sheet: cfg.sheet, data, updated_at: now.toISOString() });
      if (error) return fail();
      synced(+now, copy);
      if (at === edits) { localStorage.removeItem(UNSAVED); setStatus("Saved to your account"); }
    }
    // Back on the page or online again: send what couldn't be sent, or load what another device saved.
    async function back() {
      if (!owner || timer || !A.user) return;
      if (read(UNSAVED)) return push();
      const { data: r, error } = await row("updated_at");
      if (!error && r && seen !== undefined && stamp(r) !== seen && !timer && !read(UNSAVED)) load();
    }
    function save() {
      if (!owner) return;
      edits++;
      localStorage.setItem(LOCAL, JSON.stringify(data));
      localStorage.setItem(UNSAVED, JSON.stringify({ u: A.user.id, t: Date.now() }));
      setStatus("Saving…");
      clearTimeout(timer);
      timer = setTimeout(push, 900);
    }
    // Leaving or hiding the page: send a pending save now instead of waiting (it would otherwise be lost).
    const flush = () => { if (timer && owner) { clearTimeout(timer); push(true); } };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); else back(); });
    window.addEventListener("online", back);

    document.addEventListener("click", async (e) => {
      const dl = e.target.closest("[data-dl]");
      if (dl) {
        const { data: u, error } = await A.client.storage.from("sheets").createSignedUrl(`${cfg.sheet}/${dl.dataset.dl}`, 60, { download: dl.dataset.dl });
        if (error) return setStatus("That download isn't ready yet. Please try again later.");
        location.href = u.signedUrl;
      }
      const buy = e.target.closest("[data-buy-sheet]");
      if (buy) {
        e.preventDefault();
        window.NRTrack?.("buy_click", "buy:" + cfg.sheet);
        if (!window.TE_CONFIG.stripeLinks?.[cfg.sheet]) return setStatus("Checkout for this sheet isn't switched on yet. Check back soon.");
        location.href = `account.html?buy=${encodeURIComponent(cfg.sheet)}`;
      }
    });

    // Back from Stripe (?paid=1): the webhook unlocks the sheet within seconds, so check a few times.
    async function afterPay() {
      if (!new URLSearchParams(location.search).has("paid") || owner) return;
      setStatus("Payment received. Unlocking…");
      for (let i = 0; i < 12 && !owner; i++) { await new Promise((r) => setTimeout(r, 2000)); owner = await owns(); }
      if (owner) load(); else setStatus("Payment received. Refresh in a minute if it's still locked.");
    }
    // Reload only when the signed-in person changes. Token refreshes also fire te:auth, and reloading then
    // would replace edits that are still waiting to be saved with the older copy from the account.
    let loadedFor;
    window.addEventListener("te:auth", async (e) => {
      const who = e.detail?.user?.id || null;
      if (started && who === loadedFor) return;
      const first = !started; started = true; loadedFor = who;
      flush();
      await load();
      if (first) afterPay();
    });
    // Signed-out visitors: auth.js never loads Supabase, so there's no te:auth event. Show the preview.
    // If sign-in can't start (old iPhone/browser, no network) or is slow, still show the tool after a few seconds.
    // A later te:auth for a signed-in person reloads it with their own data (loadedFor stays undefined here).
    const fallback = () => { if (!started) { started = true; load().catch((e) => console.warn(e)); } };
    A.ready.then(() => { if (!started && !A.client) load(); }, fallback);
    setTimeout(fallback, 6000);
  }

  return { start, esc, merge };
})();
