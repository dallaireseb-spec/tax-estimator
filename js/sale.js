/* Site-wide sale (set by the owner on the admin page; see supabase/admin-tools.sql + functions/admin-sale).
   Asks the database for the sale running now, shows a banner, marks prices ([data-price="pro|budget|freelance"])
   and gives auth.js the Stripe promotion code, which goes into the checkout link so Stripe charges the sale price. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const C = window.TE_CONFIG;
  const PAUSE = "nr-paused", FORCED = C.salesPaused;
  try { if (localStorage.getItem(PAUSE)) C.salesPaused = true; } catch (e) { /* private mode */ }   // as last seen: no flash of prices
  const BASE = { pro: 9.99, budget: 4.99, freelance: 14.99, pro_kit: 19.99 };
  const NAMES = { pro: t("Pro"), budget: t("the Budget Planner"), freelance: t("the Freelancer Kit"), pro_kit: "Pro + " + t("Freelancer Kit") };
  const money = (n) => (LOC === "fr-CA" ? n.toFixed(2).replace(".", ",") + " $" : "$" + n.toFixed(2));

  // Refer-a-friend: ?ref=FRIEND-XXXXXX on any page keeps the friend's code for 60 days; auth.js puts it into
  // checkout (20% off) unless a bigger sale is running. A small note tells the visitor it's saved.
  const refIn = (new URLSearchParams(location.search).get("ref") || "").toUpperCase();
  if (/^FRIEND-[A-Z0-9]{6}$/.test(refIn)) {
    try { localStorage.setItem("nr-ref", JSON.stringify({ code: refIn, t: Date.now() })); } catch (e) { /* private mode */ }
    const note = () => {
      if (C.salesPaused) return;   // kept for later: nothing can be bought right now
      const bar = document.createElement("div");
      bar.className = "ref-bar";
      bar.textContent = t("A friend sent you 20% off. It's applied automatically at checkout. It doesn't add up with a sale: you get the bigger discount.");
      document.querySelector(".top")?.after(bar);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", note); else note();
  }
  window.NRRef = () => {
    try {
      const r = JSON.parse(localStorage.getItem("nr-ref") || "null");
      return r && Date.now() - r.t < 60 * 864e5 ? r.code : null;
    } catch (e) { return null; }
  };

  // Draw the last known sale straight away so the page doesn't jump when the answer arrives; the database then
  // confirms, changes or removes it.
  const CACHE = "nr-sale";
  const live = (s) => !!s && !!s.percent && Array.isArray(s.plans) && (s.plans = s.plans.filter((p) => p in BASE)).length > 0 && Date.parse(s.ends_at) > Date.now();
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  let drawn = "";
  const sig = (s) => (s ? [s.percent, s.plans.join(), s.ends_at].join("|") : "");
  // The bar is always at the top. Its X keeps it hidden for good for this sale; a new sale shows again.
  const HIDE = "nr-sale-hide";
  const hiddenSale = (s) => { try { return localStorage.getItem(HIDE) === sig(s); } catch (e) { return false; } };
  function use(s) {
    window.NRSale = s;
    ready(() => { if (sig(window.NRSale) !== drawn) { clear(); if (window.NRSale) show(window.NRSale); drawn = sig(window.NRSale); } sums(); });
  }
  // What a bundle's parts cost on their own right now: <span data-sum="pro freelance">.
  function sums() {
    document.querySelectorAll("[data-sum]").forEach((el) => { el.textContent = money(el.dataset.sum.split(" ").reduce((a, p) => a + (window.NRSalePrice?.(p) ?? BASE[p]), 0)); });
  }
  function clear() {
    document.querySelector(".sale-bar")?.remove();
    document.querySelectorAll("[data-price].on-sale").forEach((el) => { el.textContent = money(BASE[el.dataset.price]); el.classList.remove("on-sale"); });
  }
  window.NRSale = null;
  // Payments switched off (admin page > Payments, read by js/theme.js): no sale, no prices marked down, just a notice.
  let pauseBar = null;
  function setPaused(on) {
    const was = C.salesPaused;
    C.salesPaused = on;
    try { if (on) { localStorage.setItem(PAUSE, "1"); localStorage.removeItem(CACHE); } else localStorage.removeItem(PAUSE); } catch (e) { /* private mode */ }
    if (on) use(null);
    ready(() => {
      // Only where something is sold: the free pages stay calm.
      const sells = document.querySelector("[data-buy]") || /\/(budget|freelance)(\.html)?$/.test(location.pathname);
      if (C.salesPaused && !pauseBar && sells) {
        pauseBar = document.createElement("div");
        pauseBar.className = "ref-bar"; pauseBar.setAttribute("role", "status");
        pauseBar.textContent = t("Purchases are paused for now. You can still use the free tools, create an account and enter a code.");
        document.querySelector(".top")?.after(pauseBar);
      } else if (!C.salesPaused && pauseBar) { pauseBar.remove(); pauseBar = null; }
    });
    if (was !== on) window.dispatchEvent(new Event("nr:paused"));
  }
  window.addEventListener("nr:status", () => setPaused(FORCED || window.NRPaused));
  if (C.salesPaused) setPaused(true);
  else if (window.NRPaused != null) setPaused(window.NRPaused);
  if (!C.salesPaused) try { const c = JSON.parse(localStorage.getItem(CACHE)); if (live(c)) use(c); } catch (e) { /* nothing cached */ }
  const saleAsk = fetch(`${C.supabaseUrl}/rest/v1/rpc/current_sale`, {
    method: "POST",
    headers: { apikey: C.supabaseKey, "Content-Type": "application/json" },
    body: "{}",
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!live(s) || C.salesPaused) s = null;
      try { if (s) localStorage.setItem(CACHE, JSON.stringify(s)); else localStorage.removeItem(CACHE); } catch (e) { /* private mode */ }
      use(s);
      return s;
    })
    .catch(() => null);
  // Both answers: is there a sale, and can anything be bought at all?
  window.NRSaleReady = Promise.all([saleAsk, window.NRStatusReady]).then(() => window.NRSale);

  // Sale price as Stripe works it out (percent off, rounded to the cent).
  window.NRSalePrice = (plan) => {
    const s = window.NRSale;
    if (!s || !s.plans.includes(plan)) return null;
    return Math.round(BASE[plan] * (100 - s.percent)) / 100;
  };

  // What Google reads (JSON-LD): the price and "in stock" follow the sale and the Payments switch, like the page itself.
  function syncOffers() {
    const el = document.querySelector('script[type="application/ld+json"]');
    let d; try { d = JSON.parse(el.textContent); } catch (e) { return; }
    if (d["@type"] !== "Product") return;
    [].concat(d.offers).forEach((o) => {
      if (!BASE[o.sku]) return;
      const p = window.NRSalePrice(o.sku);
      o.price = (p == null ? BASE[o.sku] : p).toFixed(2);
      if (p == null) delete o.priceValidUntil; else o.priceValidUntil = new Date(Date.parse(window.NRSale.ends_at) - 1000).toISOString();
      // Google asks for the sale's start beside its end; outside a sale neither date is given.
      if (p == null || !window.NRSale.starts_at) delete o.validFrom; else o.validFrom = new Date(window.NRSale.starts_at).toISOString();
      o.availability = "https://schema.org/" + (C.salesPaused ? "OutOfStock" : "InStock");
    });
    el.textContent = JSON.stringify(d);
  }
  window.NRSaleReady.then(() => ready(syncOffers));
  window.addEventListener("nr:paused", () => ready(syncOffers));

  function show(s) {
    // The parts of a bundle are named already: "their bundles" keeps the bar short.
    const solo = s.plans.filter((p) => !/_kit$/.test(p)), short = ["pro", "freelance"].every((p) => solo.includes(p)) && solo.length < s.plans.length;
    const list = short ? [...solo.map((p) => NAMES[p]), t("their bundles")] : s.plans.map((p) => NAMES[p]);
    const what = list.length > 1 ? list.slice(0, -1).join(", ") + t(" and ") + list[list.length - 1] : list[0];
    const all = Object.keys(BASE).every((p) => s.plans.includes(p));   // everything is on sale: no need to list it
    const endD = new Date(s.ends_at);
    const lastD = new Date(endD - 1000);   // a sale that ends at midnight: name its last day, not the day after
    const end = lastD.toLocaleDateString(LOC, { month: "long", day: "numeric" });
    const endShort = lastD.toLocaleDateString(LOC, { month: "short", day: "numeric" });
    const go = s.plans.includes("pro") ? "pro-features.html" : s.plans.includes("budget") ? "budget-features.html" : "freelance-features.html";
    const here = location.pathname.split("/").pop() === go;
    if (!hiddenSale(s) && !window.NRCalm) {
      const bar = document.createElement("div");
      bar.className = "sale-bar";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", t("Sale"));
      bar.innerHTML = `<p><b>${t("{pct}% off", { pct: s.percent })}</b> ${all ? t("through {end}", { end }) : t("{what} through {end}", { what, end })}
        ${here ? "" : `<a href="${go}">${t("See the deal")}</a>`}</p><button type="button" aria-label="${t("Close")}" title="${t("Close")}">×</button>`;
      bar.querySelector("button").addEventListener("click", () => {
        try { localStorage.setItem(HIDE, sig(s)); } catch (e) { /* private mode: closed for this page */ }
        bar.remove();
        window.NRHolidayHide?.();   // closing it also stops the falling snow
      });
      const top = document.querySelector("header.top");
      if (top) top.after(bar); else document.body.prepend(bar);
    }
    window.dispatchEvent(new Event("nr:sale-bar"));   // holiday.js: no greeting during a sale, even when the bar is closed
    document.querySelectorAll("[data-price]").forEach((el) => {
      const p = window.NRSalePrice(el.dataset.price);
      if (p == null) return;
      // The regular price is shown as what comes next, not as a crossed-out "was" price: a "was" price has to have been
      // the usual price for a good while (Competition Act, ordinary selling price). Can go back to <s> from July 2027.
      el.innerHTML = `${money(p)}<span class="sale-then"> ${t("until {end}, then {price}", { end: endShort, price: money(BASE[el.dataset.price]) })}</span>`;
      el.classList.add("on-sale");
    });
  }
})();
