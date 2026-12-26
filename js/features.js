/* Product pages (pro-features.html, budget-features.html, freelance-features.html): people who already own a product see
   "open it" instead of a buy button. Buying itself is handled by js/gate.js ([data-buy]). */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const A = window.TEAuth;
  const swap = (b, href, text) => { b.removeAttribute("data-buy"); b.href = href; b.textContent = text; };

  async function apply() {
    if (!A.user) return;
    document.querySelectorAll("[data-buy='pro']").forEach((b) => {
      const plan = b.dataset.buy;
      if (A.hasPlan(plan)) swap(b, "pro.html", t("You have Pro: open it"));
    });
    const budget = document.querySelectorAll("[data-buy='budget']"), kit = document.querySelectorAll("[data-buy='freelance']"), bundles = document.querySelectorAll("[data-buy$='_kit']");
    if (!(budget.length || kit.length || bundles.length) || !A.client) return;
    const own = await A.sheets();
    if (own.includes("freelance")) kit.forEach((b) => swap(b, "freelance.html", t("You have it: open the kit")));
    bundles.forEach((b) => {   // has one part already: offer only the other one
      const plan = b.dataset.buy.split("_")[0], has = A.hasPlan(plan), kitToo = own.includes("freelance"), name = t("Pro");
      if (has && kitToo) return swap(b, "freelance.html", t("You have both: open the kit"));
      if (has) { b.dataset.buy = "freelance"; b.textContent = t("You have {plan}: add just the kit", { plan: name }); }
      else if (kitToo) { b.dataset.buy = plan; b.textContent = t("You have the kit: add just {plan}", { plan: name }); }
    });
    if (own.includes("budget")) budget.forEach((b) => swap(b, "budget.html", t(A.hasPlan("pro") ? "Included with your plan: open it" : "You have it: open the planner")));
  }
  window.addEventListener("te:auth", apply);
  A.ready.then(apply);
})();
