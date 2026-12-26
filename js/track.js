/*
 * Anonymous visit counter. Sends one tiny row per page view to our own database:
 * a random id that is replaced every day, the page, and the site that linked here (host only).
 * No cookies, no names, no emails, no tax numbers, no third-party trackers.
 * Skipped when the browser asks not to be tracked (Global Privacy Control / Do Not Track),
 * on any browser the owner signed in on (js/auth.js), in Claude's test browser, for robots that say they are robots, and on localhost.
 * window.NRTrack(kind) logs an extra event, e.g. "buy_click".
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
    const fresh = crypto.randomUUID();
    localStorage.setItem("nr_vid", day + "|" + fresh);
    return fresh;
  }
  // Links we post ourselves end in ?from=reddit (or facebook, discord...): apps often hide where a visitor came from.
  function referrerHost() {
    const from = new URLSearchParams(location.search).get("from");
    if (/^[a-z0-9-]{2,30}$/.test(from || "")) return "post: " + from;
    try {
      const h = new URL(document.referrer).hostname;
      return h && h !== location.hostname ? h.slice(0, 120) : null;
    } catch { return null; }
  }
  function send(kind) {
    if (!C || off()) return;
    let path = location.pathname.replace(/^\/tax-estimator/, "") || "/";
    if (path.endsWith("/index.html")) path = path.slice(0, -10);
    fetch(C.supabaseUrl + "/rest/v1/visits", {
      method: "POST", keepalive: true,
      headers: { apikey: C.supabaseKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ visitor: visitor(), path: path.slice(0, 120), referrer: kind === "view" ? referrerHost() : null, kind }),
    }).catch(() => {});
  }
  window.NRTrack = send;
  send("view");
})();
