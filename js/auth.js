/*
 * Accounts (Supabase). The Supabase library is only downloaded when it's needed:
 * on the account page, or when this browser already has a signed-in session.
 * Anonymous visitors don't load it (the only thing sent for them is the anonymous visit count, js/track.js).
 *
 * window.TEAuth: { ready: Promise, client, user, profile, load() }
 * Fires window event "te:auth" with { user, profile } whenever sign-in state changes.
 */
(function () {
  "use strict";
  // Remember the site language: French pages set it, and the EN/FR switch updates it. Stripe sends buyers back to
  // the English page after paying, so someone who uses the French site is moved to the same French page.
  try {
    if (window.NR_LANG === "fr") localStorage.setItem("nr-lang", "fr");
    document.addEventListener("click", (e) => { const l = e.target.closest("a.lang"); if (l) localStorage.setItem("nr-lang", l.lang); });
    const page = location.pathname.split("/").pop() || "index.html";
    if (window.NR_LANG !== "fr" && localStorage.getItem("nr-lang") === "fr" && new URLSearchParams(location.search).has("paid")
        && document.querySelector('a.lang[lang="fr"]')) location.replace("fr/" + page + location.search);
  } catch { /* storage blocked: stay put */ }
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const C = window.TE_CONFIG;
  const ref = new URL(C.supabaseUrl).hostname.split(".")[0];
  const SESSION_KEY = `sb-${ref}-auth-token`;
  // Our own pinned copy of @supabase/supabase-js 2.120.1 (UMD build from the npm registry, checked
  // against npm's sha512). Served from this site so no outside CDN can change the code we run.
  const SDK = new URL("vendor/supabase-2.120.1.js", document.currentScript.src).href;
  const loadSdk = () => window.supabase?.createClient ? Promise.resolve(window.supabase) : new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = SDK; s.onload = () => window.supabase?.createClient ? ok(window.supabase) : fail(new Error(t("Sign-in doesn't work in this browser version. Please update your phone or browser and try again."))); s.onerror = () => fail(new Error(t("Couldn't load the sign-in library")));
    document.head.appendChild(s);
  });

  const A = (window.TEAuth = { client: null, user: null, profile: null });
  let loading = null;

  // Until the account has answered, keep the menu js/theme.js put back from the last visit (window.NRNav).
  let settled = false;
  const saved = () => (window.NRNav && (!A.user || !window.NRNav.id || window.NRNav.id === A.user.id) ? window.NRNav : null);
  function saveNav(list) {
    const nav = A.user && !A.needsCode ? { id: A.user.id, pro: !!(A.profile?.pro || A.isAdmin()), own: list } : null;
    window.NRNav = nav;
    try { if (nav) localStorage.setItem("nr-nav", JSON.stringify(nav)); else localStorage.removeItem("nr-nav"); } catch (e) { /* private mode */ }
  }

  function updateNav() {
    if (!settled && saved()) return;
    document.querySelectorAll("[data-account-link]").forEach((a) => {
      a.textContent = A.user ? t("Account") : t("Sign in");
    });
    // Accounts that already have Pro see "Pro", not the "Try Pro" sales label.
    // Everyone else is sent to the "what you get" page first (pro-features.html).
    document.querySelectorAll(".nav a.cta").forEach((a) => {
      const has = A.profile?.pro || A.isAdmin?.();
      a.textContent = has ? "Pro" : t("Try Pro");
      a.href = has ? "pro.html" : "pro-features.html";
    });
    ownerLinks();
  }

  // Budget lives behind "Try Pro". People who have it get a direct link in the menu.
  let own = { id: null, list: [] };   // tools this account can open (my_sheets): the Budget Planner, the Freelancer Kit
  A.sheets = async () => {
    const id = A.user?.id;
    if (!id || !A.client) return [];
    const { data, error } = await A.client.rpc("my_sheets");
    const list = (data || []).map((r) => (typeof r === "string" ? r : r.my_sheets));
    if (!error && A.user?.id === id) own = { id, list };
    return list;
  };
  function ownerLinks() {
    const known = !!A.user && own.id === A.user.id;   // the list of bought tools arrives a moment after the profile
    const has = (s) => (known ? own.list.includes(s) : !!A.user && !!saved()?.own.includes(s + ".html"));
    const pro = !!A.user && !!A.hasPlan?.("pro");
    const want = [["budget.html", t("Budget"), pro || has("budget")], ["freelance.html", t("Freelance"), has("freelance")]];
    document.querySelectorAll("header.top .nav, header.top .menu-links").forEach((box) => {
      want.forEach(([href, text, on]) => {
        let a = box.querySelector(`:scope > a[data-own="${href}"]`);
        if (!on) return a?.remove();
        if (!a) {
          a = Object.assign(document.createElement("a"), { href, textContent: text });
          a.dataset.own = href;
          if (location.pathname.endsWith("/" + href)) a.className = "active";
          box.insertBefore(a, box.querySelector(":scope > a.cta") || box.querySelector(":scope > [data-account-link]"));
        }
      });
    });
    if (settled && (known || !A.user)) saveNav(want.filter(([, , on]) => on).map(([href]) => href));
  }
  async function checkSheets() {
    if (!A.user || A.needsCode || own.id === A.user.id) return;
    await A.sheets(); ownerLinks();
  }

  // Two-step sign-in: an account with an authenticator app is only fully signed in (aal2)
  // after the 6-digit code. Until then the database refuses its data, so ask for the code.
  async function checkAal() {
    A.aal = null; A.needsCode = false;
    if (!A.user) return;
    const { data } = await A.client.auth.mfa.getAuthenticatorAssuranceLevel();
    A.aal = data || null;
    A.needsCode = !!data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
    if (A.needsCode && !/account\.html$/.test(location.pathname)) location.replace("account.html?code=1&next=" + encodeURIComponent(location.pathname.split("/").pop() || "index.html"));
  }
  A.checkAal = checkAal;

  // Device limit (supabase/devices.sql): register this sign-in before reading paid data.
  // If another device pushed this one out, sign out here and explain why on the account page.
  function deviceLabel() {
    const u = navigator.userAgent;
    const b = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Browser";
    const o = /iPhone|iPad/.test(u) ? "iPhone/iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "";
    return o ? `${b} on ${o}` : b;
  }
  let lastClaim = 0;
  async function claimDevice() {
    if (!A.user) return true;
    lastClaim = Date.now();
    const { data, error } = await A.client.rpc("claim_device", { p_label: deviceLabel() });
    if (error || data !== "kicked") return true;
    await A.client.auth.signOut({ scope: "local" });
    A.user = null; A.profile = null;
    location.replace("account.html?kicked=1");
    return false;
  }
  A.claimDevice = claimDevice;
  // Re-check when the tab comes back into view (at most once a minute).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && A.user && A.client && Date.now() - lastClaim > 60000) claimDevice();
  });

  async function fetchProfile() {
    if (!A.user) return (A.profile = null);
    if (A.needsCode) return (A.profile = { pro: false });
    if (!(await claimDevice())) return (A.profile = null);
    const [{ data }, { data: years }] = await Promise.all([
      A.client.from("profiles").select("pro, plan, pro_since, created_at, is_admin, gift_code").eq("id", A.user.id).maybeSingle(),
      A.client.rpc("my_plan_years"),
    ]);
    A.profile = data || { pro: false };
    // Plan per tax year, e.g. {"2026": "pro", "all": "couple"} ("all" = lifetime gift code). If it can't be read, this year only.
    A.profile.years = years || (A.profile.pro ? { [C.taxYear]: A.profile.plan || "pro" } : {});
    // The owner's own browsing doesn't count as visits (js/track.js), on any browser the admin account signs in on.
    // "0" = the owner turned counting back on for this browser (admin page).
    try { if (A.profile.is_admin && localStorage.getItem("nr_notrack") == null) localStorage.setItem("nr_notrack", "1"); } catch (e) { /* private mode */ }
    return A.profile;
  }

  function announce(event) {
    settled = true;
    updateNav(); checkSheets().catch(() => {});
    window.dispatchEvent(new CustomEvent("te:auth", { detail: { user: A.user, profile: A.profile, event } }));
  }

  A.refreshProfile = async function () { own.id = null; await fetchProfile(); announce("PROFILE"); return A.profile; };
  // Admins (profiles.is_admin, set only in the database) get every plan.
  A.isAdmin = () => !!A.profile?.is_admin;
  // A paid plan counts for the tax year it was bought for; a gift code counts for every year.
  A.hasPlan = (plan, year = C.taxYear) => {
    const y = A.profile?.years || {}, own = [y[year], y.all];
    return A.isAdmin() || own.includes("couple") || (plan !== "couple" && own.includes("pro"));
  };
  // Stripe Payment Link for the signed-in user. Stripe returns the user id to our webhook.
  A.checkoutUrl = function (plan) {
    if (C.salesPaused) return null;
    const base = C.stripeLinks?.[plan];
    if (!base || !A.user) return null;
    const u = new URL(base);
    u.searchParams.set("client_reference_id", A.user.id);
    if (A.user.email) u.searchParams.set("prefilled_email", A.user.email);
    // A sale is running (js/sale.js): its Stripe promotion code makes checkout charge the sale price.
    if (/^codes/.test(plan)) { if (window.NR_LANG === "fr") u.searchParams.set("locale", "fr-CA"); return u.toString(); }   // packs: no other discount
    const sale = window.NRSale;
    const saleOn = sale?.code && sale.plans?.includes(plan);
    const ref = window.NRRef?.();
    // Only one code fits: a friend's 20% unless the sale gives more.
    if (ref && !(saleOn && sale.percent >= 20)) u.searchParams.set("prefilled_promo_code", ref);
    else if (saleOn) u.searchParams.set("prefilled_promo_code", sale.code);
    // Stripe shows its payment page in French for visitors on the French site.
    if (window.NR_LANG === "fr") u.searchParams.set("locale", "fr-CA");
    return u.toString();
  };

  A.load = function load() {
    if (loading) return loading;
    loading = loadSdk().then(async ({ createClient }) => {
      A.client = createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, detectSessionInUrl: true } });
      const { data } = await A.client.auth.getSession();
      A.user = data.session?.user || null;
      await checkAal();
      await fetchProfile();
      announce("INITIAL");
      A.client.auth.onAuthStateChange((event, session) => {
        const was = A.user?.id;
        A.user = session?.user || null;
        // Don't run queries inside the callback itself (library recommendation): defer.
        setTimeout(async () => {
          if (A.user?.id !== was || event === "MFA_CHALLENGE_VERIFIED" || event === "TOKEN_REFRESHED") await checkAal();
          if (A.user?.id !== was || event === "PASSWORD_RECOVERY" || event === "USER_UPDATED" || event === "MFA_CHALLENGE_VERIFIED") await fetchProfile();
          announce(event);
        }, 0);
      });
      return A;
    });
    return loading;
  };

  const hasSession = !!localStorage.getItem(SESSION_KEY);
  // Recovery / confirmation links land with tokens in the URL.
  const fromEmailLink = /access_token|code=|type=recovery|type=signup/.test(location.hash + location.search);
  A.ready = hasSession || fromEmailLink || window.TE_NEED_AUTH || document.documentElement.hasAttribute("data-need-auth") ? A.load() : Promise.resolve(A);

  document.addEventListener("DOMContentLoaded", updateNav);
  if (document.readyState !== "loading") updateNav();
})();
