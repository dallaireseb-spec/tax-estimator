/* Shared UI: line icons and the "where your money goes" segmented bar. */
(function (global) {
  "use strict";

  const P = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    shield: '<path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5v-4z"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>',
    receipt: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6M8 11h6"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    users: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><path d="M16 3.1a4 4 0 0 1 0 7.8M22 21v-2a4 4 0 0 0-3-3.9"/>',
    piggy: '<path d="M19 9c1.1 0 2 .9 2 2v2h-2l-1.4 2.8A2 2 0 0 1 15.8 17H15v3h-3v-3H9v3H6v-3.3A7 7 0 0 1 11 5h3a6 6 0 0 1 5 4z"/><circle cx="15.5" cy="10" r=".6" fill="currentColor"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 15l2 2 4-4"/>',
    sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15v4M17 17h4M5 3v3M3.5 4.5h3"/>',
    family: '<circle cx="7" cy="6" r="3"/><circle cx="17" cy="6" r="3"/><circle cx="12" cy="14" r="2"/><path d="M3 21v-4a4 4 0 0 1 4-4M21 21v-4a4 4 0 0 0-4-4M9 21v-1a3 3 0 0 1 6 0v1"/>',
    coins: '<circle cx="9" cy="9" r="6"/><path d="M15.1 9.6A6 6 0 1 1 9.6 15.1"/><path d="M9 6v6M7 8h3a1 1 0 0 1 0 2H8a1 1 0 0 0 0 2h3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    device: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12z"/>',
    box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4z"/><path d="m3 7 9 4 9-4M12 11v10M7.5 5l9 4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  };
  const svg = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ""}</svg>`;
  function paintIcons(root = document) {
    root.querySelectorAll("i[data-icon]").forEach((el) => { el.outerHTML = svg(el.dataset.icon); });
  }

  // ---- Segmented bar: one whole (gross income) split into where it goes ----
  // Site look v3 palette (pine, lake, ochre, plum, clay, slate), validated 2026-12-21 for colour-blind separation
  // and contrast in this order; text ink chosen per fill for contrast (values are also in the legend).
  const SLOTS = [
    ["var(--series-1)", "#14211f"], ["var(--series-2)", "#fff"], ["var(--series-3)", "#14211f"],
    ["var(--series-4)", "#fff"], ["var(--series-5)", "#fff"], ["var(--series-6)", "#fff"],
    ["var(--series-7)", "#14211f"], ["var(--series-8)", "#fff"],
  ];
  const fmt = (n) => n.toLocaleString(window.NR_LOCALE || "en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  let tip;
  function showTip(e, text) {
    if (!tip) { tip = document.createElement("div"); tip.className = "tip"; document.body.append(tip); }
    tip.textContent = text; tip.hidden = false;
    const r = e.currentTarget.getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + "px";
    tip.style.top = r.top - tip.offsetHeight - 8 + "px";
  }
  const hideTip = () => tip && (tip.hidden = true);

  /** parts: [{ label, value }] in a fixed order (colour follows the part, never its rank). */
  function moneyBar(el, title, parts) {
    const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
    if (!total) { el.hidden = true; return; }
    el.hidden = false;
    const blocks = parts.map((p, i) => {
      const v = Math.max(0, p.value), share = v / total;
      if (!v) return "";
      const [bg, ink] = SLOTS[i % SLOTS.length];
      const pct = Math.round(share * 100);
      const desc = `${p.label}: ${fmt(v)} (${pct}%)`;
      return `<div class="part" tabindex="0" role="img" aria-label="${desc}" data-tip="${desc}"
        style="flex:${v} 1 0;background:${bg};color:${ink}">${share >= 0.08 ? pct + "%" : ""}</div>`;
    }).join("");
    const legend = parts.map((p, i) => p.value > 0
      ? `<li><i style="background:${SLOTS[i % SLOTS.length][0]}"></i>${p.label} <b>${fmt(p.value)}</b></li>` : "").join("");
    el.innerHTML = `<h3>${title}</h3>
      <div class="segbar" role="group" aria-label="${title}: ${parts.filter((p) => p.value > 0).map((p) => `${p.label} ${fmt(p.value)}`).join(", ")}">${blocks}</div>
      <ul class="legend">${legend}</ul>`;
    el.querySelectorAll(".part").forEach((b) => {
      b.addEventListener("mouseenter", (e) => showTip(e, b.dataset.tip));
      b.addEventListener("focus", (e) => showTip(e, b.dataset.tip));
      b.addEventListener("mouseleave", hideTip);
      b.addEventListener("blur", hideTip);
    });
  }

  // Read a typed amount in either language: "60,000", "60 000", "60 000,50", "$1,234.56", "−500", "60k", "(500)", "30000+12000".
  // Answers are saved as typed, so a page can meet the other language's format (EN/FR switch, synced accounts):
  // one comma or dot followed by 1 or 2 digits is a decimal; anything else is a thousands separator.
  const FR = (window.NR_LOCALE || document.documentElement.lang || "").slice(0, 2) === "fr";
  function readOne(part) {
    const k = /\d[\s.,]*k/i.test(part), neg = /^[^\d]*[-−(]/.test(part);
    let s = part.replace(/[^0-9.,]/g, "").replace(/[.,]+$/, "");
    if (!/\d/.test(s)) return NaN;
    const at = Math.max(s.lastIndexOf(","), s.lastIndexOf(".")), tail = s.length - at - 1;
    const sep = s[at], once = at >= 0 && s.indexOf(sep) === at;
    const decimal = at >= 0 && once && (tail <= 2 || (tail > 3 && sep === ".") || (tail >= 3 && at > 3 && !/[.,]/.test(s.slice(0, at))) || (k && tail <= 3) || /^0?$/.test(s.slice(0, at)) || /[.,]/.test(s.slice(0, at)));
    s = decimal ? s.slice(0, at).replace(/[.,]/g, "") + "." + s.slice(at + 1) : s.replace(/[.,]/g, "");
    return parseFloat(s) * (k ? 1000 : 1) * (neg ? -1 : 1);
  }
  global.NRnum = (str) => {
    const parts = String(str).split("+").map(readOne).filter((n) => !isNaN(n));
    return parts.length ? parts.reduce((x, y) => x + y, 0) : NaN;
  };

  // Numbers that can't be right on a real slip: say so instead of showing a confident answer.
  // Returns { stop, text }: stop = don't show a refund at all.
  function checkNumbers(income, withheld, rrsp, rpp) {
    const t = window.NRt || ((x) => x);
    if (withheld > 0 && withheld >= income) return { stop: true, text: t("The tax deducted is as much as or more than the income. Check that box 14 and box 22 aren't swapped and that no digits are missing.") };
    if (withheld > income * 0.55) return { stop: false, text: t("That's a lot of tax for this income: more than Canada's highest tax rate. Double-check the tax deducted.") };
    if (rpp > income * 0.25) return { stop: false, text: t("That's a lot for a workplace pension. Use T4 box 20 (what was taken off your pay), not box 52 (the pension adjustment).") };
    if (rrsp > income) return { stop: false, text: t("The RRSP amount is more than the income, so only part of it is counted.") };
    if (income > 0 && income < 1000) return { stop: false, text: t("That's very low for a whole year. Enter your pay for the full year, before tax, not per hour or per week.") };
    if (income > 2000000) return { stop: false, text: t("That's a very high income. Check for an extra zero.") };
    return null;
  }
  // Quebec: two slips. People often enter only the federal tax (T4 box 22) and see a big false balance owing.
  function quebecCheck(r, withheld) {
    if (r.province !== "QC" || !(withheld > 0) || !r.pension || r.refund - (r.qcChildcare || 0) >= 0 || withheld > r.federalTax * 1.3 || r.provincialTax < 300) return null;
    return { stop: false, text: (window.NRt || ((x) => x))("Did you add your Quebec tax? In Quebec, the tax deducted is on two slips: T4 box 22 (federal) plus RL-1 box E (Quebec). Enter the total of both.") };
  }
  // "Of these children, how many…" boxes can't hold more than the group they belong to. Checked when a box is left, not while typing.
  function tidyKids() {
    // A box showing 0: select it, so typing 2 gives 2 and not 20.
    ["focusin", "click"].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target.matches?.('input[type="number"]') && e.target.value === "0") e.target.select(); }));
    const groups = [["kidsUnder6", "disUnder6"], ["kids6to17", "kids6"], ["kids6to17", "dis6to17"]], n = (id) => Math.max(0, parseInt(document.getElementById(id).value, 10) || 0);
    document.addEventListener("change", () => groups.forEach(([all, part]) => { if (n(part) > n(all)) document.getElementById(part).value = n(all); }));
  }
  function warn(head, c) {
    let el = document.getElementById("numWarn");
    if (!el) { el = document.createElement("p"); el.id = "numWarn"; el.className = "num-warn"; el.setAttribute("role", "status"); head.before(el); }
    el.hidden = !c; el.textContent = c ? c.text : "";
    if (c && c.stop) {
      head.className = "headline empty";
      head.innerHTML = `<span class="label">${(window.NRt || ((x) => x))("Check your numbers to see your estimate")}</span>`;
    }
  }

  // Money fields: show thousands separators once the user leaves the field (keeps a leading minus).
  const MAX = 999999999;
  // data-exact: a rate such as 1.4395, which must not be rounded to cents.
  function formatMoneyField(el) {
    if ("exact" in el.dataset) return;
    if (!el.value.trim()) return;
    const n = global.NRnum(el.value);
    el.value = isNaN(n) ? "" : Math.max(-MAX, Math.min(MAX, n)).toLocaleString(window.NR_LOCALE || "en-CA", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).replace("−", "-");
  }
  // While editing, show plain digits ("60000"): changing one digit of "60,000" must never turn it into 60.
  function plainMoneyField(el) {
    if ("exact" in el.dataset) return;
    const n = global.NRnum(el.value);
    if (isNaN(n)) return;
    const txt = String(n).replace(".", FR ? "," : ".");
    if (txt === el.value) return;
    const all = el.selectionEnd > el.selectionStart && el.selectionEnd - el.selectionStart === el.value.length;
    el.value = txt;
    if (all) el.select();
  }
  document.addEventListener("focusin", (e) => { if (e.target.matches(".money input")) plainMoneyField(e.target); });
  document.addEventListener("focusout", (e) => {
    if (e.target.matches(".money input")) formatMoneyField(e.target);
  });
  // Format restored values too (pages restore saved answers on load).
  window.addEventListener("load", () => document.querySelectorAll(".money input").forEach(formatMoneyField));

  // Replace a list only when it changed, so a click on its buttons isn't lost when a field loses focus.
  const setHTML = (el, html) => { if (el._html !== html) { el._html = html; el.innerHTML = html; } };
  /* Phones: a calculator's answer stays at the bottom of the screen until the answer itself is in view.
     answerBar(result).show(text, button, href): an empty text hides it. */
  function answerBar(result) {
    const bar = document.createElement("div");
    bar.className = "miss-bar"; bar.hidden = true;
    document.body.append(bar);
    if (window.IntersectionObserver) new IntersectionObserver((list) => { const e = list[list.length - 1]; bar.classList.toggle("off", e.isIntersecting || e.boundingClientRect.top < 0); }).observe(result);
    return { show(text, button, href) { bar.hidden = !text; setHTML(bar, text ? `<p>${text}</p><a class="btn primary" href="${href}">${button}</a>` : ""); } };
  }
  // Every free calculator with the usual result card gets one by itself (missed-credits.html steers its own).
  document.addEventListener("DOMContentLoaded", () => {
    const head = document.getElementById("headline"), card = head && head.closest(".card.result");
    if (!card || !document.querySelector("form[data-count-use]") || document.getElementById("missForm")) return;
    if (!card.id) card.id = "resultCard";
    const bar = answerBar(card), esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const sync = () => {
      const label = head.querySelector(".label")?.textContent.trim() || "", amount = head.querySelector(".amount")?.textContent.trim() || "";
      bar.show(head.classList.contains("empty") ? "" : esc(label) + (amount ? ` <b>${esc(amount)}</b>` : ""), FR ? "Voir le détail" : "See details", "#" + card.id);
    };
    new MutationObserver(sync).observe(head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
    sync();
  });
  global.UI = { svg, paintIcons, moneyBar, checkNumbers, quebecCheck, warn, setHTML, tidyKids, answerBar };
  // Feedback button (js/feedback.js), loaded on every public page except the admin page.
  if (!document.documentElement.hasAttribute("data-no-holiday")) {
    const fb = document.createElement("script");
    const me = document.currentScript?.src || "";
    fb.src = me.replace(/ui\.js(\?.*)?$/, "feedback.js$1");
    fb.defer = true;
    if (/feedback\.js/.test(fb.src)) document.head.appendChild(fb);
    const app = document.createElement("script");   // installable app + offline
    app.src = me.replace(/ui\.js(\?.*)?$/, "pwa.js$1"); app.defer = true;
    if (/pwa\.js/.test(app.src)) document.head.appendChild(app);
  }
  document.addEventListener("DOMContentLoaded", () => paintIcons());

  /* Header menu: light/dark, holiday effects and language behind one small button. The plain EN/FR link stays in the
     page's HTML (search engines, no JavaScript) and is moved into the menu here. */
  (function prefsMenu() {
    const nav = document.querySelector("header.top .nav");
    if (!nav || !window.NRTheme) return;
    const T = (en, fr) => (FR ? fr : en);
    const link = nav.querySelector("a.lang"), pages = [...nav.querySelectorAll("a:not(.lang):not(.cta)")];
    const box = document.createElement("div");
    box.className = "prefs";
    box.innerHTML = `<button type="button" class="prefs-btn" aria-expanded="false" aria-controls="prefsMenu" aria-label="${T("Menu, display and language", "Menu, affichage et langue")}">
        <span class="when-phone">${svg("menu")}Menu</span>
        <span class="when-light">${svg("sun")}</span><span class="when-dark">${svg("moon")}</span><span class="prefs-lang" aria-hidden="true">${FR ? "FR" : "EN"}</span></button>
      <div class="prefs-menu" id="prefsMenu" hidden>
        <div class="menu-links"></div>
        <div class="prefs-modes" role="group" aria-label="${T("Light or dark", "Clair ou sombre")}">
          <button type="button" data-theme-set="light">${svg("sun")}${T("Light", "Clair")}</button>
          <button type="button" data-theme-set="dark">${svg("moon")}${T("Dark", "Sombre")}</button>
          <button type="button" data-theme-set="auto">${svg("device")}${T("Auto", "Auto")}</button>
        </div>
        <button type="button" class="prefs-row" role="switch" data-fx><span>${T("Holiday effects", "Effets des fêtes")}</span><i class="prefs-switch" aria-hidden="true"></i></button>
      </div>`;
    if (link) link.before(box); else nav.insertBefore(box, nav.querySelector("[data-account-link]"));
    const btn = box.querySelector(".prefs-btn"), menu = box.querySelector(".prefs-menu"), fx = box.querySelector("[data-fx]");
    pages.forEach((a) => box.querySelector(".menu-links").append(a.cloneNode(true)));   // phones: the page links live in the menu
    if (link) { link.textContent = link.lang === "fr" ? "Français" : "English"; link.classList.add("prefs-row"); menu.append(link); }
    if (document.documentElement.hasAttribute("data-no-holiday")) fx.hidden = true;
    const sync = () => {
      box.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === window.NRTheme.get())));
      if (window.NREffects) fx.setAttribute("aria-checked", String(window.NREffects.on()));
    };
    const open = (on) => { if (on) sync(); menu.hidden = !on; btn.setAttribute("aria-expanded", String(on)); };
    btn.addEventListener("click", () => open(menu.hidden));
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-theme-set]");
      if (b) window.NRTheme.set(b.dataset.themeSet);
      else if (e.target.closest("[data-fx]")) window.NREffects?.set(fx.getAttribute("aria-checked") !== "true");
    });
    window.addEventListener("nr:prefs", sync);
    document.addEventListener("click", (e) => { if (!menu.hidden && !box.contains(e.target)) open(false); });
    box.addEventListener("focusout", (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) open(false); });
    box.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });
  })();
  if (document.readyState !== "loading") paintIcons();
})(window);

// Links such as tax-brackets-2027.html#on open that province's section.
(() => {
  const open = () => {
    const box = /^#[a-z]{2}$/.test(location.hash) && document.querySelector("details.year-prov" + location.hash);
    if (box) { box.open = true; box.scrollIntoView({ behavior: "instant" }); }
  };
  window.addEventListener("hashchange", open);
  open();
})();
