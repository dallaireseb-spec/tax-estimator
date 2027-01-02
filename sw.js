/* Installable app + offline (2026-12-21). Registered by js/pwa.js. build.sh keeps V equal to the site version.
   Pages: network first, saved copy when offline. Versioned files (?v=): saved copy first. Nothing else is touched:
   Supabase, Stripe and the owner page always go straight to the network, and no personal data is ever stored here. */
const V = "20270101o";
const CACHE = "nr-" + V;
const PAGES = ["index.html", "tax-refund-calculator.html", "paycheque-check.html", "january-paycheque.html", "raise-calculator.html", "us-package-cost.html", "free-tools.html", "missed-credits.html", "tax-slip-checklist.html", "freelance-tax-calculator.html", "budget-calculator.html", "pro.html", "pro-features.html", "budget.html", "budget-features.html", "freelance.html", "freelance-features.html", "account.html", "tax-brackets-2026.html", "tax-brackets-2027.html",
  "how-we-calculate.html", "about.html", "terms.html", "privacy.html"];
const JS = ["theme", "i18n", "ui", "tax-data-2026", "tax-data-2027", "engine", "prov-calc", "math", "lines", "home", "app", "t4-reader", "paycheque", "january", "raise", "military", "package", "missed", "slips", "freelance", "config", "holiday", "sale", "track", "auth", "sync", "gate", "pro", "pro-shared", "pro-extras",
  "sheets", "tool-kit", "tool-budget", "kit-math", "tool-freelance", "budget-import", "account", "turnstile", "feedback", "pwa", "features"];
const FILES = [
  ...PAGES.map((p) => "/" + p), ...PAGES.map((p) => "/fr/" + p), "/offline.html", "/favicon.svg", "/manifest.webmanifest", "/fr/manifest.webmanifest",
  "/img/icon-192.png", "/js/vendor/supabase-2.120.1.js", "/styles.css?v=" + V, ...JS.map((f) => `/js/${f}.js?v=${V}`),
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("nr-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const pageKey = (path) => path.replace(/\/$/, "/index.html");
async function page(req, url) {
  try { return await fetch(req); } catch (err) {
    const c = await caches.open(CACHE);   // offline
    return (await c.match(pageKey(url.pathname))) || (await c.match("/offline.html")) || Response.error();
  }
}
async function file(req) {
  const c = await caches.open(CACHE);
  return (await c.match(req)) || fetch(req);
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/owner-")) return;
  if (e.request.mode === "navigate") e.respondWith(page(e.request, url));
  else if (url.searchParams.get("v") === V || /^\/(favicon\.svg|img\/icon-|js\/vendor\/)/.test(url.pathname)) e.respondWith(file(e.request));
});
