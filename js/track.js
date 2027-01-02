/*
 * Anonymous visit counter. Sends one tiny row per page view to our own database:
 * a random id that is replaced every day, the page, and the site that linked here (host only).
 * No cookies, no names, no emails, no tax numbers, no third-party trackers.
 * Skipped when the browser asks not to be tracked (Global Privacy Control / Do Not Track),
 * on any browser the owner signed in on (js/auth.js), in Claude's test browser, for robots that say they are robots, and on localhost.
 * window.NRTrack(kind, label) logs an extra event, e.g. "buy_click". "tool_use" = somebody used a calculator marked data-count-use:
 * at most once per page load, and never what they typed. "click" = a link or a named button: where it goes ("menu:pro.html") or its
 * name in our code ("page:button/peek"), never its text. Each one once per page load, 12 at most. The database refuses anything else.
 */
(function () {
  "use strict";
  const C = window.TE_CONFIG;
  const off = () =>
    navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" ||
    localStorage.getItem("nr_notrack") === "1" || / Claude\//.test(navigator.userAgent) ||
    navigator.webdriver === true || /bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent.replace(/cubot/i, "")) ||   // search engines and other robots aren't visitors
    (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]track=1/.test(location.search));

  function visitor() {
    // Stored as "day|id". A new day (or the old permanent id) gets a new id, so days can't be linked together.
    const day = new Date().toLocaleDateString("en-CA");
    const [d, id] = (localStorage.getItem("nr_vid") || "").split("|");
    if (d === day && /^[0-9a-f-]{36}$/.test(id || "")) return id;
    // Older phones have no randomUUID: same kind of id, made by hand.
    const fresh = crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
    localStorage.setItem("nr_vid", day + "|" + fresh);
    return fresh;
  }
  // Links we post ourselves end in ?from=reddit (or facebook, discord...): apps often hide where a visitor came from.
  function referrerHost() {
    const from = window.NRFrom || new URLSearchParams(location.search).get("from");
    if (/^[a-z0-9-]{2,30}$/.test(from || "")) return "post: " + from;
    try {
      const h = new URL(document.referrer).hostname;
      return h && h !== location.hostname ? h.slice(0, 120) : null;
    } catch { return null; }
  }
  function send(kind, label) {
    if (!C || off()) return;
    let path = location.pathname.replace(/^\/tax-estimator/, "") || "/";
    if (path.endsWith("/index.html")) path = path.slice(0, -10);
    fetch(C.supabaseUrl + "/rest/v1/visits", {
      method: "POST", keepalive: true,
      headers: { apikey: C.supabaseKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ visitor: visitor(), path: path.slice(0, 120), referrer: kind === "view" ? referrerHost() : null, kind, ...(label ? { label } : {}) }),
    }).catch(() => {});
  }
  window.NRTrack = send;
  send("view");

  const calc = document.querySelector("[data-count-use]");
  function used(e) {
    if (!e.isTrusted) return;   // a script filling in a box is not a person
    ["input", "change"].forEach((ev) => calc.removeEventListener(ev, used));
    if (calc.dataset.used) return;
    calc.dataset.used = "1";
    send("tool_use");
  }
  if (calc) ["input", "change"].forEach((ev) => calc.addEventListener(ev, used));
  if (calc) calc.addEventListener("click", (e) => { if (e.isTrusted && e.target.closest?.("[data-fill]") && !calc.dataset.used) used(e); });   // an amount button is an answer too

  const clicked = new Set();
  function clickName(el) {
    const where = el.closest("header.top") ? "menu:" : el.closest("footer") ? "foot:" : "page:";
    if (el.tagName !== "A") return where + "button/" + el.id;
    if (el.matches("a.lang")) return where + "lang";
    const href = el.getAttribute("href");
    if (href.startsWith("#")) return where + href;
    const u = new URL(el.href);
    if (!/^https?:$/.test(u.protocol)) return where + u.protocol.slice(0, -1);   // mailto, blob (a download)
    if (u.host !== location.host) return where + "site/" + u.hostname;
    return where + (u.pathname.replace(/^\/tax-estimator(?=\/)/, "").replace(/^\/(fr\/)?(index\.html$)?/, "") || "home");
  }
  document.addEventListener("click", (e) => {
    if (!e.isTrusted || clicked.size >= 12) return;
    const el = e.target.closest?.("a[href], button[id]");
    if (!el || el.matches("[data-buy], [data-buy-sheet]")) return;   // buy buttons report themselves
    let name; try { name = clickName(el); } catch { return; }
    if (clicked.has(name) || !/^(menu|page|foot):[A-Za-z0-9_./#-]{1,70}$/.test(name)) return;
    clicked.add(name);
    send("click", name);
  }, true);
})();
