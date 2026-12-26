/*
 * Saves this year's answers to the signed-in account and restores them on any device.
 * Signed out: everything stays in this browser only (localStorage).
 * Synced keys: Pro answers, Pro extras (household, what-if inputs).
 */
(function () {
  "use strict";
  const YEAR = window.TE_CONFIG.taxYear;
  const KEYS = ["te-pro-2026", "te-pro-extras-2026"];
  // Set while typed answers haven't reached the account yet: { u: user id, t: time }. Kept in localStorage, so closing
  // the page before the save goes through (or having no network) can't bring back an older copy on the next visit.
  const UNSAVED = "nr-unsaved";
  let timer = null, applying = false, started = false, enabled = false, edits = 0;
  const early = new Map();   // boxes changed before the account copy arrived

  const unsaved = () => { try { return JSON.parse(localStorage.getItem(UNSAVED)); } catch (e) { return null; } };

  const snapshot = () => Object.fromEntries(KEYS.map((k) => [k, localStorage.getItem(k)]).filter(([, v]) => v != null));

  async function pull() {
    const A = window.TEAuth;
    const { data, error } = await A.client.from("returns").select("inputs, updated_at").eq("tax_year", YEAR).maybeSingle();
    if (error) { console.warn("Could not load saved answers", error.message); return; }
    const mine = unsaved();
    if (data?.inputs && mine && mine.u === A.user.id && mine.t > Date.parse(data.updated_at)) {
      await push(null, data.inputs);   // this browser has newer answers than the account
    } else if (data?.inputs && Object.keys(data.inputs).length) {
      // Account copy wins: apply it to this browser and redraw the page.
      applying = true;
      Object.entries(data.inputs).forEach(([k, v]) => { if (KEYS.includes(k) && typeof v === "string") localStorage.setItem(k, v); });
      window.ProApp?.reload();
      applying = false;
      localStorage.removeItem(UNSAVED);   // an older marker, or another person's: this browser now holds this account's copy
    } else {
      // First sign-in: upload what this browser already has. Dated at sign-up, because typing done before buying
      // must not count as "used" in the refund check (supabase/refund-check.sql looks at updated_at).
      await push(window.TEAuth.user?.created_at);
    }
  }

  async function push(when, base) {
    clearTimeout(timer); timer = null;
    const at = edits;
    const A = window.TEAuth;
    if (!A.user) return;
    const inputs = { ...base, ...snapshot() };
    if (!Object.keys(inputs).length) return;
    const { error } = await A.client.from("returns").upsert({ user_id: A.user.id, tax_year: YEAR, inputs, updated_at: when || new Date().toISOString() });
    if (!error && at === edits) localStorage.removeItem(UNSAVED);
    setStatus(error ? "Couldn't save to your account — your answers are still in this browser." : "Saved to your account");
  }

  function setStatus(text) {
    document.querySelectorAll("[data-sync-status]").forEach((el) => { el.textContent = text; el.hidden = false; });
  }

  function schedule(e) {
    if (applying) return;
    if (!enabled) {
      const el = e?.target;
      if (e?.isTrusted && el?.matches?.("input, select") && el.closest("form, main")) early.set(el, el.type === "checkbox" ? el.checked : el.value);
      return;
    }
    edits++;
    try { localStorage.setItem(UNSAVED, JSON.stringify({ u: window.TEAuth.user.id, t: Date.now() })); } catch (err) { /* private mode */ }
    clearTimeout(timer);
    setStatus("Saving…");
    timer = setTimeout(() => push(), 1200);
  }

  window.addEventListener("te:auth", async (e) => {
    const signedIn = !!e.detail.user;
    if (signedIn && !started) {
      started = true;
      await pull();
      enabled = true;   // only now: an edit made during the load must not mark this browser's older copy as newer
      if (!unsaved()) setStatus("Saved to your account");
      if (early.size) {   // what was typed during the load goes back on top, and is saved
        early.forEach((v, el) => { if (el.type === "checkbox") el.checked = v; else el.value = v; });
        [...early.keys()].forEach((el) => el.dispatchEvent(new Event("input", { bubbles: true })));
        early.clear();
      }
      // "Use in my tax estimate" in the Freelancer Kit: put the profit in, now that the saved answers are on the page.
      const kit = window.ProApp && sessionStorage.getItem("nr-kit-profit");
      if (kit) {
        sessionStorage.removeItem("nr-kit-profit");
        const { v, prov } = JSON.parse(kit), el = document.querySelector('[data-k="income.selfEmployment"]'), p = document.getElementById("province");
        if (p && prov) p.value = prov;
        el.value = (window.NR_LANG === "fr" ? String(v).replace(".", ",") : v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.scrollIntoView({ block: "center" });
      }
    }
    if (!signedIn) { started = enabled = false; document.querySelectorAll("[data-sync-status]").forEach((el) => (el.hidden = true)); }
  });
  document.addEventListener("input", schedule);
  document.addEventListener("change", schedule);
  document.addEventListener("click", (e) => { if (e.target.closest("#wiSave, #histBtn, [data-del], [data-hdel]")) schedule(); });
  // Leaving or hiding the page: send a waiting save now.
  const flush = () => { if (timer && enabled) push(); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
})();
