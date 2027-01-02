/*
 * Pro lock. Free visitors keep the full estimate and credit finder; the Pro tools are
 * shown blurred (and not clickable) with an unlock card until the account has the plan.
 * <body data-plan="pro"> says which plan this page needs.
 * The lock is a convenience, not security: the maths runs in the browser either way.
 */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const $ = (id) => document.getElementById(id);
  const plan = document.body.dataset.plan || "pro";
  const targets = document.body.dataset.lock ? document.body.dataset.lock.split(" ") : ["milBox", "moreBox", "opt", "linesCard", "benefitsCard", "instCard", "whatifCard", "actionsCard"];
  const card = $("unlockCard");
  const A = window.TEAuth;
  const params = new URLSearchParams(location.search);
  let polling = false;

  function apply() {
    const ok = A.hasPlan(plan);
    // Header badge "Pro preview": gone once the plan is unlocked.
    const tag = document.querySelector(".top .tag");
    if (tag) tag.hidden = ok;
    targets.forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.classList.toggle("locked", !ok);
      el.inert = !ok;
    });
    if (card) {
      card.hidden = ok && !params.has("paid");
      card.classList.toggle("done", ok); // just paid: keep only the thank-you line
    }
    if (ok && params.has("paid")) note(t("Payment received. Pro is unlocked. Thank you!"), "ok");
  }

  function note(text, kind) {
    const m = $("unlockMsg");
    if (!m) return;
    m.textContent = text;
    m.className = `msg ${kind || ""}`;
    m.hidden = !text;
  }

  // Back from Stripe: the webhook usually lands within seconds. Re-check the account a few times.
  async function waitForUnlock() {
    if (polling || !params.has("paid")) return;
    if (!A.user) return note(t("Payment received. Sign in with the account you paid from to use Pro."), "ok");
    if (A.hasPlan(plan)) return apply();
    polling = true;
    note(t("Payment received. Unlocking Pro…"), "ok");
    for (let i = 0; i < 15 && !A.hasPlan(plan); i++) {
      await new Promise((r) => setTimeout(r, 2000));
      await A.refreshProfile();
    }
    polling = false;
    if (!A.hasPlan(plan)) note(t("Your payment went through, but Pro hasn't switched on yet. Refresh in a minute; if it still says locked, contact us and we'll fix it."), "err");
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-buy]");
    if (!b) return;
    e.preventDefault();
    const want = b.dataset.buy;
    window.NRTrack?.("buy_click", "buy:" + want);
    if (!window.TE_CONFIG.stripeLinks?.[want]) return note(t("Payments aren't switched on yet. Check back soon."), "");
    location.href = `account.html?buy=${want}`;   // order review first (js/account.js), then Stripe
  });

  window.addEventListener("te:auth", () => { apply(); waitForUnlock(); });
  apply();
  // With no saved session auth.js never loads the SDK, so no te:auth event will come.
  A.ready.then(() => { if (!A.client) waitForUnlock(); });
})();
