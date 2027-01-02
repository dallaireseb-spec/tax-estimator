/* Light / dark mode. Loaded in <head> (before the page draws) so there's no white flash.
   Choice is saved in this browser: localStorage "nr-theme" = "light" (default) | "dark" | "auto" (match the device).
   window.NRTheme.set(choice) changes it; the Account page has the setting. */
(function () {
  "use strict";
  const KEY = "nr-theme";
  const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const get = () => { try { return localStorage.getItem(KEY) || "light"; } catch (e) { return "light"; } };
  function apply() {
    const c = get();
    const dark = c === "dark" || (c === "auto" && !!mq && mq.matches);
    const html = document.documentElement;
    html.setAttribute("data-theme", dark ? "dark" : "light");
    html.style.colorScheme = dark ? "dark" : "light";
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", dark ? "#121816" : "#d52b1e");
  }
  apply();
  if (mq) {
    const onChange = () => { if (get() === "auto") apply(); };
    if (mq.addEventListener) mq.addEventListener("change", onChange); else if (mq.addListener) mq.addListener(onChange);
  }
  // Another tab changed the setting.
  window.addEventListener("storage", (e) => { if (e.key === KEY) apply(); });
  window.NRTheme = {
    get,
    set(choice) {
      try { localStorage.setItem(KEY, choice === "dark" || choice === "auto" ? choice : "light"); } catch (e) { /* private mode */ }
      apply();
      window.dispatchEvent(new Event("nr:prefs"));
    },
  };
})();

/* The menu of someone who is signed in, from the first moment: js/auth.js saves what the menu showed (localStorage "nr-nav":
   { id, pro, own: [pages] }) and it's put back while the page is still loading, so "Try Pro" and "Sign in" don't flash.
   Only labels and links: what an account can open is still decided by the server. */
(function () {
  "use strict";
  let nav = null;
  try {
    if (localStorage.getItem("sb-thfpjbhuokhqqlrzpvhs-auth-token")) nav = JSON.parse(localStorage.getItem("nr-nav")) || { id: null, pro: true, own: [] };   // signed in, first time here
    else localStorage.removeItem("nr-nav");
  } catch (e) { /* private mode */ }
  if (!nav || !Array.isArray(nav.own)) return;
  window.NRNav = nav;
  const fr = document.documentElement.lang.slice(0, 2) === "fr";
  const NAMES = { "budget.html": ["Budget", "Budget"], "freelance.html": ["Freelance", "Autonome"] };
  const watch = new MutationObserver(paint);
  let done = false;
  function paint() {
    const box = document.querySelector("header.top .nav"), account = box && box.querySelector("[data-account-link]"), cta = box && box.querySelector("a.cta");
    if (done || !account || !account.firstChild) return;   // the menu isn't fully there yet
    done = true; watch.disconnect();
    account.textContent = fr ? "Compte" : "Account";
    if (cta) { cta.textContent = nav.pro ? "Pro" : fr ? "Essayer Pro" : "Try Pro"; cta.setAttribute("href", nav.pro ? "pro.html" : "pro-features.html"); }
    nav.own.filter((p) => NAMES[p]).forEach((p) => {
      const a = document.createElement("a");
      a.href = p; a.textContent = NAMES[p][fr ? 1 : 0]; a.dataset.own = p;
      if (location.pathname.endsWith("/" + p)) a.className = "active";
      box.insertBefore(a, cta || account);
    });
  }
  watch.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => { paint(); watch.disconnect(); });
})();

/* Installable app: the browser offers its install prompt early, so keep it for the button in js/pwa.js. */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); window.NRInstall = e; window.dispatchEvent(new Event("nr:install"));
});

/* Maintenance mode (supabase/maintenance.sql). When the owner switches it on from the admin page, every page shows a
   "be right back" screen, including tabs that were already open (checked every minute). A browser where the owner
   (profiles.is_admin) has signed in still sees the site, with a ribbon. To sign in on another device meanwhile:
   account.html?staff. The screen is only a courtesy: the real stop on purchases is Stripe (functions/admin-sale). */
document.documentElement.classList.add("js");   // styles.css: the phone menu replaces the row of links
(function () {
  "use strict";
  if (/\/owner-|\/tests\.html/.test(location.pathname)) return;
  const API = "https://thfpjbhuokhqqlrzpvhs.supabase.co/rest/v1/rpc/site_status";
  const KEY = "sb_publishable_6pS8-rOCmbrs6CwdmM9W8Q_OqnTKcQ1";
  const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const save = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* private mode */ } };
  const fr = document.documentElement.lang.slice(0, 2) === "fr";
  let staff = new URLSearchParams(location.search).has("staff") && /\/account(\.html)?$/.test(location.pathname);
  let box = null, bar = null, title = "", muted = [], last = null, hide = null, watch = null;

  // It was on at the last visit: keep the page hidden until we know, so the site doesn't flash.
  if (read("nr-maint") && !read("nr-owner") && !staff) {
    hide = document.createElement("style");
    hide.textContent = "body{visibility:hidden}";
    document.head.appendChild(hide);
  }

  function clear() {
    if (hide) { hide.remove(); hide = null; }
    if (bar) { bar.remove(); bar = null; }
    if (box) {
      watch.disconnect(); watch = null;
      box.remove(); box = null;
      muted.forEach((c) => { c.inert = false; });
      muted = [];
      document.documentElement.classList.remove("maint-on");
      document.title = title;
    }
  }
  function show(msg) {
    if (box) { setMsg(msg); return; }
    clear();
    const t = fr
      ? ["Nous revenons bientôt", "NorthRefund est en maintenance pendant que nous faisons des améliorations. Revenez dans un petit moment. Tout ce que vous avez enregistré dans votre compte est en sécurité.", "Une question? "]
      : ["We'll be right back", "NorthRefund is down for maintenance while we make some improvements. Please check back in a little while. Everything saved in your account is safe.", "Questions? "];
    box = document.createElement("div");
    box.className = "maint";
    box.setAttribute("role", "alert");
    box.innerHTML = `<div class="maint-card"><img src="/favicon.svg" alt="" width="52" height="52"><p class="maint-brand">NorthRefund</p>
      <h1></h1><p class="maint-text"></p><p class="maint-extra" hidden></p>
      <p class="maint-contact"><span></span><a href="mailto:support@northrefund.ca">support@northrefund.ca</a></p></div>`;
    box.querySelector("h1").textContent = t[0];
    box.querySelector(".maint-text").textContent = t[1];
    box.querySelector(".maint-contact span").textContent = t[2];
    setMsg(msg);
    document.body.appendChild(box);
    const mute = () => [...document.body.children].forEach((c) => { if (c !== box && !c.inert) { c.inert = true; muted.push(c); } });
    mute();
    watch = new MutationObserver(mute);   // banners that arrive later (sale, holiday, feedback)
    watch.observe(document.body, { childList: true });
    document.documentElement.classList.add("maint-on");
    title = document.title;
    document.title = t[0] + " | NorthRefund";
  }
  function setMsg(msg) {
    const x = box.querySelector(".maint-extra");
    x.textContent = msg || ""; x.hidden = !msg;
  }
  function ribbon() {
    if (bar) return;
    clear();
    bar = document.createElement("div");
    bar.className = "maint-ribbon";
    bar.textContent = "Maintenance mode is on. Visitors see the \"be right back\" screen; only you see the site.";
    document.body.prepend(bar);
  }
  function apply() {
    if (!last) return;
    window.NRMaintenance = last.m;
    if (!last.m) clear();
    else if (read("nr-owner")) ribbon();
    else if (staff) clear();
    else show(last.msg);
  }
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn());

  function check() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    return fetch(API, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: "{}", signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then((s) => {
        const wasOn = !!box;
        last = { m: !!(s && s.m), msg: s && s.msg };
        window.NRPaused = !!(s && s.p);   // payments switched off by the owner: js/sale.js shows the notice
        window.dispatchEvent(new Event("nr:status"));
        save("nr-maint", last.m ? "1" : null);
        // Maintenance just ended: reload so the visitor gets the updated site.
        if (wasOn && !last.m) return location.reload();
        ready(apply);
      })
      // No answer: go by what we knew last (a site that was fine stays up).
      .catch(() => { if (!last) { last = { m: !!read("nr-maint"), msg: "" }; ready(apply); } })
      .finally(() => clearTimeout(timer));
  }
  window.NRStatusReady = check();
  setInterval(() => { if (!document.hidden) check(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });

  // js/auth.js announces who is signed in.
  window.addEventListener("te:auth", (e) => {
    const d = e.detail || {};
    if (d.profile && d.profile.is_admin) save("nr-owner", "1");
    else if (d.user && d.profile) { save("nr-owner", null); staff = false; }
    ready(apply);
  });
})();

/* Somebody who just tapped a link under one of our TikTok videos (?from=tiktok-...) sees that first page without the sale bar,
   the holiday decorations and the feedback button (js/sale.js, holiday.js, feedback.js). Nothing is stored: the next page is normal. */
window.NRFrom = new URLSearchParams(location.search).get("from");   // kept for js/track.js: some pages clean their address before it runs
window.NRCalm = /^tiktok-/.test(window.NRFrom || "");
if (window.NRCalm) document.documentElement.classList.add("calm");
