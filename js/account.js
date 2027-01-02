/* Account page: sign in / sign up / reset password / manage data. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const $ = (id) => document.getElementById(id);
  const YEAR = window.TE_CONFIG.taxYear;
  const PACKS = { codes1: [1, 9.99], codes2: [2, 17.98], codes3: [3, 23.98], codes5: [5, 34.97] };   // same prices as in Stripe
  const LOCAL_KEYS = ["te-pro-2026", "te-pro-extras-2026", "te-history", "nr-sheet-budget", "nr-unsaved", "nr-sheet-budget-unsaved", "nr-sheet-freelance", "nr-sheet-freelance-unsaved", "nr-sheet-freelance-base", "nr-ref-mine"];
  let mode = "signin", recovering = /type=recovery/.test(location.hash + location.search);

  const say = (id, text, ok) => { const el = $(id); el.textContent = text; el.className = "msg " + (ok ? "ok" : text ? "err" : ""); };
  const busy = (form, on) => form.querySelectorAll("button, input").forEach((el) => (el.disabled = on));
  const friendly = (e) => {
    const m = (e && e.message) || String(e);
    if (/invalid login/i.test(m)) return t("That email and password don't match.");
    if (/database error saving new user|cannot be used/i.test(m)) return t("This email address can't be used to sign up. If you think that's a mistake, email support@northrefund.ca.");
    if (/banned/i.test(m)) return t("This account has been blocked. If you think that's a mistake, email support@northrefund.ca.");
    if (/captcha/i.test(m)) return t("The quick bot check didn't finish. Wait a few seconds and try again.");
    if (/email not confirmed/i.test(m)) return t("Please confirm your email first — check your inbox for the link.");
    if (/too many tries/i.test(m)) return t("Too many code tries. Wait an hour and try again.");
    if (/rate limit|too many|security purposes/i.test(m)) return t("Please wait a minute before trying again. If you just signed up, check your email (and spam folder) for the confirmation link.");
    if (/already registered/i.test(m)) return t("There's already an account with that email. Try signing in.");
    if (/current.?password/i.test(m)) return t("Your current password isn't right.");
    if (/weak|pwned|guess/i.test(m)) return t("That password is too easy to guess. Use at least 10 characters with letters and numbers.");
    if (/invalid.*(totp|code)|code.*(invalid|expired)/i.test(m)) return t("That code didn't work. Check the code in your app and try again.");
    if (/aal2|assurance/i.test(m)) return t("Enter your 6-digit code first.");
    return m;
  };

  let langSynced = false;
  function setMode(m) {
    mode = m;
    document.querySelectorAll(".seg [data-mode]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === m)));
    $("authSubmit").textContent = t(m === "signup" ? "Create account" : m === "forgot" ? "Send reset link" : "Sign in");
    $("pwWrap").hidden = m === "forgot";
    $("pwHint").hidden = m !== "signup";
    $("signupTerms").hidden = m !== "signup";
    $("password").autocomplete = m === "signup" ? "new-password" : "current-password";
    $("forgotBtn").textContent = t(m === "forgot" ? "Back to sign in" : "Forgot your password?");
    say("authMsg", "");
  }

  // Device limit (supabase/devices.sql): show which devices are signed in right now.
  async function listDevices(A) {
    const limit = t(A.isAdmin() ? "(no limit)" : A.profile?.pro ? "(up to 2)" : "");
    const { data } = await A.client.from("devices").select("session_id, label, last_seen").is("kicked_at", null).order("last_seen", { ascending: false });
    const now = (await A.client.auth.getSession()).data.session;
    if (!now) return;   // signed out while the list was loading
    const sid = JSON.parse(atob(now.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id;
    $("devicesBox").hidden = !limit || !data?.length;
    $("devLimit").textContent = limit;
    $("devList").replaceChildren(...(data || []).map((d) => {
      const li = document.createElement("li");
      li.textContent = t("{label} · last used {date}", { label: d.label || t("Browser"), date: new Date(d.last_seen).toLocaleDateString(LOC, { month: "short", day: "numeric" }) }) + (d.session_id === sid ? t(" (this device)") : "");
      return li;
    }));
  }

  let nextText = null;   // the "sign in first" line, put back when payments are switched on again
  async function show() {
    const A = window.TEAuth;
    const plan = new URLSearchParams(location.search).get("buy");
    const pack = PACKS[plan];   // 1, 2, 3 or 5 Pro codes for other people (gift-codes.html)
    document.querySelectorAll("[data-order]").forEach((o) => (o.hidden = o.dataset.order !== (pack ? "codes" : plan)));
    const ordering = !!(pack || document.querySelector(`[data-order="${CSS.escape(plan || "-")}"]`)) && !recovering;
    if (pack) {
      $("packName").textContent = t(pack[0] === 1 ? "1 Pro code, 2026 tax year" : "{n} Pro codes, 2026 tax year", { n: pack[0] });
      $("packPrice").textContent = pack[1].toLocaleString(LOC, { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol" });
    }
    $("orderCard").hidden = !ordering || (!!A.user && A.needsCode);
    $("orderNext").hidden = !!A.user;
    $("orderPay").hidden = !A.user;
    if (nextText == null) nextText = $("orderNext").innerHTML; else $("orderNext").innerHTML = nextText;
    if (ordering && window.TE_CONFIG.salesPaused) {   // nothing can be bought right now: say so, no payment button
      $("orderNext").hidden = false; $("orderPay").hidden = true;
      $("orderNext").textContent = t("Purchases are paused for now, so this can't be bought today. Please check back later.");
    }
    $("orderFr").href = `fr/account.html?buy=${encodeURIComponent(plan || "")}`;
    document.querySelectorAll("[data-en-only]").forEach((el) => (el.hidden = window.NR_LANG === "fr"));
    $("loading").hidden = true;
    $("authCard").hidden = !!A.user || recovering;
    const needCode = !!A.user && A.needsCode;   // also after a reset link: the code first, then the new password
    $("resetCard").hidden = !recovering || needCode;
    $("codeCard").hidden = !needCode;
    $("manage").hidden = !A.user || recovering || needCode;
    if (needCode) { $("codeInput").focus(); return; }
    // Emails (confirm, reset, change email) are sent in the language of the site the person last used here.
    const lang = window.NR_LANG || "en";
    if (A.user && !langSynced && (A.user.user_metadata?.lang || "en") !== lang) { langSynced = true; A.client.auth.updateUser({ data: { lang } }); }
    $("remindCard").hidden = !window.TE_CONFIG.seller.address;   // no reminder emails without a mailing address (anti-spam law)
    if (A.user && !recovering && !$("remindCard").hidden) window.NRReminders?.(A, lang);
    $("refCard").hidden = !(A.user && !recovering && (A.profile?.pro || A.profile?.is_admin));
    if (!$("refCard").hidden) window.NRReferral?.(A, lang);
    $("title").innerHTML = t(A.user && !recovering ? "Your <em>account</em>" : "Save your <em>estimates</em> everywhere");
    if (!A.user && new URLSearchParams(location.search).get("kicked"))
      say("authMsg", t("You were signed out because this account was signed in on another device. Each account works on up to 2 devices at once."));
    if (!A.user && new URLSearchParams(location.search).get("paid") === "codes")
      say("authMsg", t("Payment received. Sign in with the account you paid from to see your codes."), true);
    if (!A.user || recovering) return;
    $("meEmail").textContent = A.user.email;
    if (A.isAdmin()) $("mePlan").innerHTML = `${t("Admin: everything unlocked")} · <a href="owner-bd16ee35ca78.html">${t("Open analytics")}</a>`;
    else {
      const { all, ...paid } = A.profile?.years || {};
      $("mePlan").textContent = [all && "Pro" + t(", free (gift)"),
        ...(all ? [] : Object.keys(paid).sort().reverse().map((y) => `Pro (${y})`)),
        (await A.sheets()).includes("freelance") && t("Freelancer Kit")].filter(Boolean).join(" · ") || t("Free");
    }
    // Codes unlock Pro or the Freelancer Kit, so the box stays for members. Opens straight away when the link was ?gift=NR-...
    $("redeemBox").hidden = A.isAdmin();
    const linkCode = new URLSearchParams(location.search).get("gift");
    if (linkCode && !$("redeemBox").hidden) { $("redeemBox").open = true; $("redeemInput").value = linkCode.slice(0, 30); }
    // Came here from a "Buy" button: show only the order (the button below goes to Stripe). Already owned: open it.
    if (ordering) {
      const bundle = /^(pro)_kit$/.exec(plan)?.[1];
      if (bundle) {   // already has one part: order only the other one
        const has = A.hasPlan(bundle), kit = (await A.sheets()).includes("freelance");
        if (has && kit) { location.replace("freelance.html"); return; }
        if (has || kit) { location.replace(`account.html?buy=${has ? "freelance" : bundle}&part=1`); return; }
      }
      if (new URLSearchParams(location.search).get("part")) say("orderMsg", t("You already have part of that bundle, so this order is only for the rest."), true);
      const owned = !pack && (A.hasPlan(plan) || (["budget", "freelance"].includes(plan) && (await A.sheets()).includes(plan)));
      if (owned) { location.replace(plan === "budget" || plan === "freelance" ? plan + ".html" : "pro.html"); return; }
      $("manage").hidden = true;
      $("title").innerHTML = t("Review your <em>order</em>");
      return;
    }
    // Came here from a "Sign in" link on another page (e.g. the budget planner): go back there.
    const back = new URLSearchParams(location.search).get("next");
    if (back && /^[\w-]+\.html$/.test(back) && !A.needsCode) { location.replace(back); return; }
    renderMfa();
    window.NRPurchases?.(A);
    window.NRCodes?.(A);
    $("meSince").textContent = new Date(A.profile?.created_at || A.user.created_at).toLocaleDateString(LOC, { year: "numeric", month: "long", day: "numeric" });
    await listDevices(A);
    await listData();
  }

  $("orderGo").addEventListener("click", async () => {
    const plan = new URLSearchParams(location.search).get("buy");
    $("orderGo").disabled = true;
    await Promise.race([window.NRSaleReady, new Promise((r) => setTimeout(r, 1500))]);
    const url = window.TEAuth.checkoutUrl(plan);
    if (url) location.href = url; else say("orderMsg", t("Payments aren't switched on yet. Check back soon."));
    setTimeout(() => ($("orderGo").disabled = false), 3000);   // back from Stripe: usable again
  });

  async function listData() {
    const db = window.TEAuth.client;
    const [r, h, b] = await Promise.all([
      db.from("returns").select("tax_year, updated_at, inputs"),
      db.from("history").select("tax_year"),
      db.from("sheet_data").select("sheet, updated_at"),
    ]);
    const L = [];
    (r.data || []).forEach((x) => {
      L.push(t("{year} answers — last saved {when}", { year: x.tax_year, when: new Date(x.updated_at).toLocaleString(LOC) }));
      let n = 0; try { n = (JSON.parse(x.inputs["te-pro-extras-2026"] || "{}").scenarios || []).length; } catch {}
      if (n) L.push(t(n > 1 ? "{n} saved what-if scenarios" : "{n} saved what-if scenario", { n }));
    });
    if (h.data?.length) L.push(t("History for {years}", { years: h.data.map((x) => x.tax_year).sort().join(", ") }));
    (b.data || []).forEach((x) => L.push(t(x.sheet === "freelance" ? "Freelancer Kit — last saved {when}" : "Budget Planner — last saved {when}", { when: new Date(x.updated_at).toLocaleString(LOC) })));
    $("dataList").innerHTML = L.length ? L.map((x) => `<li>${x}</li>`).join("") : `<li>${t("Nothing saved yet. Fill in Pro while signed in and it saves automatically.")}</li>`;
  }

  // ---- Sign in / up / forgot ----
  document.querySelector(".seg").addEventListener("click", (e) => { const m = e.target.dataset.mode; if (m) setMode(m); });
  $("forgotBtn").addEventListener("click", () => setMode(mode === "forgot" ? "signin" : "forgot"));

  // Must match Supabase Auth settings: at least 10 characters, with letters and digits.
  const weak = (pw) => pw.length < 10 ? t("Use at least 10 characters.") : !/[a-z]/i.test(pw) || !/\d/.test(pw) ? t("Use both letters and numbers.") : "";

  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const auth = window.TEAuth.client.auth, email = $("email").value.trim(), password = $("password").value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return say("authMsg", t("Please enter a valid email."));
    if (mode === "signin" && !password) return say("authMsg", t("Please enter your password."));
    if (mode === "signup" && weak(password)) return say("authMsg", weak(password));
    busy(e.target, true);
    try {
      // Bot check (js/turnstile.js). Undefined when it's switched off.
      const captchaToken = await window.NRCaptcha?.token();
      if (captchaToken === "") throw new Error("captcha: not finished");
      if (mode === "signin") {
        const { error } = await auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error) throw error;
      } else if (mode === "signup") {
        const { data, error } = await auth.signUp({ email, password, options: { captchaToken, data: { lang: window.NR_LANG || "en" }, emailRedirectTo: new URL("account.html" + location.search, location.href).href } });
        if (error) throw error;
        if (!data.session) showCheckEmail(email);
      } else {
        const { error } = await auth.resetPasswordForEmail(email, { captchaToken, redirectTo: new URL("account.html", location.href).href });
        if (error) throw error;
        say("authMsg", t("If there's an account for {email}, a reset link is on its way. Don't see it? Check your spam or junk folder.", { email }), true);
      }
    } catch (err) { say("authMsg", friendly(err)); }
    window.NRCaptcha?.reset();
    busy(e.target, false);
  });

  // After sign-up: replace the form with one clear next step, so nobody clicks again.
  function showCheckEmail(email) {
    $("authForm").hidden = true;
    document.querySelector(".seg").hidden = true;
    $("orderCard").hidden = true;
    $("checkEmail").hidden = false;
    $("checkEmailTo").textContent = email;
    say("authMsg", "");
    $("authMsg").hidden = true;
  }
  $("checkEmailBack").addEventListener("click", () => {
    $("checkEmail").hidden = true;
    $("authForm").hidden = false;
    document.querySelector(".seg").hidden = false;
    $("authMsg").hidden = false;
    setMode("signin");
  });

  // ---- New password after reset link ----
  $("resetForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = $("newPassword").value;
    if (weak(password)) return say("resetMsg", weak(password));
    busy(e.target, true);
    const { error } = await window.TEAuth.client.auth.updateUser({ password });
    busy(e.target, false);
    if (error) return say("resetMsg", friendly(error));
    recovering = false;
    history.replaceState(null, "", "account.html");
    show();
  });

  $("pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const current = $("pwCurrent").value, password = $("pwNew").value;
    if (!current) return say("pwMsg", t("Enter your current password."));
    if (weak(password)) return say("pwMsg", weak(password));
    busy(e.target, true);
    // Supabase is set to require the current password, so a stolen session can't change it.
    const { error } = await window.TEAuth.client.auth.updateUser({ password, current_password: current });
    busy(e.target, false);
    say("pwMsg", error ? friendly(error) : t("Password updated."), !error);
    if (!error) $("pwCurrent").value = $("pwNew").value = "";
  });

  // ---- Gift codes: redeem_code() checks the code, uses it up and unlocks the plan, all in the database ----
  $("redeemForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("redeemInput").value.trim();
    if (!code) return say("redeemMsg", t("Enter your code."));
    busy(e.target, true);
    const { data, error } = await window.TEAuth.client.rpc("redeem_code", { p_code: code });
    busy(e.target, false);
    if (error) return say("redeemMsg", friendly(error));
    if (String(data).startsWith("error:")) return say("redeemMsg", String(data).slice(6));
    $("redeemInput").value = "";
    await window.TEAuth.refreshProfile();
    await show();
    if (data === "freelance") {
      say("redeemMsg", t("Unlocked: the Freelancer Kit, free. Enjoy!") + " ", true);
      $("redeemMsg").append(Object.assign(document.createElement("a"), { href: "freelance.html", textContent: t("Open the Freelancer Kit") }));
    } else say("redeemMsg", t("Unlocked: Pro, free. Enjoy!"), true);
  });

  // ---- Two-step sign-in (TOTP authenticator app) ----
  const mfa = () => window.TEAuth.client.auth.mfa;
  let pendingFactor = null;
  async function totpFactor() {
    const { data } = await mfa().listFactors();
    return (data?.totp || []).find((f) => f.status === "verified") || null;
  }
  async function renderMfa() {
    const f = await totpFactor();
    $("mfaState").textContent = t(f ? "On" : "Off");
    $("mfaStart").hidden = !!f || !!pendingFactor;
    $("mfaOff").hidden = !f;
    $("mfaSetup").hidden = !pendingFactor;
  }
  $("mfaStart").addEventListener("click", async () => {
    say("mfaMsg", "");
    // Clear any half-finished setup first.
    const { data: list } = await mfa().listFactors();
    for (const f of list?.all || []) if (f.status !== "verified") await mfa().unenroll({ factorId: f.id });
    const { data, error } = await mfa().enroll({ factorType: "totp", friendlyName: "NorthRefund " + new Date().toISOString().slice(0, 16) });
    if (error) return say("mfaMsg", friendly(error));
    pendingFactor = data.id;
    $("mfaQr").src = data.totp.qr_code;
    $("mfaSecret").textContent = data.totp.secret;
    renderMfa();
    $("mfaCode").focus();
  });
  $("mfaForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("mfaCode").value.trim();
    if (!/^\d{6}$/.test(code)) return say("mfaMsg", t("Enter the 6 digits from your app."));
    busy(e.target, true);
    const { error } = await mfa().challengeAndVerify({ factorId: pendingFactor, code });
    busy(e.target, false);
    if (error) return say("mfaMsg", friendly(error));
    pendingFactor = null; $("mfaCode").value = ""; $("mfaQr").removeAttribute("src"); $("mfaSecret").textContent = "";
    await window.TEAuth.checkAal();
    say("mfaMsg", t("Two-step sign-in is on. You'll be asked for a code each time you sign in."), true);
    renderMfa();
  });
  $("mfaOff").addEventListener("click", async () => {
    if (!confirm(t("Turn off two-step sign-in? Your account will only be protected by your password."))) return;
    const f = await totpFactor();
    if (!f) return renderMfa();
    const { error } = await mfa().unenroll({ factorId: f.id });
    if (!error) { await window.TEAuth.client.auth.refreshSession(); await window.TEAuth.checkAal(); }   // step back down straight away
    say("mfaMsg", error ? friendly(error) : t("Two-step sign-in is off."), !error);
    renderMfa();
  });
  $("codeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("codeInput").value.trim();
    if (!/^\d{6}$/.test(code)) return say("codeMsg", t("Enter the 6 digits from your app."));
    const f = await totpFactor();
    if (!f) return say("codeMsg", t("No authenticator found on this account. Sign out and back in."));
    busy(e.target, true);
    const { error } = await mfa().challengeAndVerify({ factorId: f.id, code });
    busy(e.target, false);
    if (error) return say("codeMsg", friendly(error));
    $("codeInput").value = "";
    await window.TEAuth.checkAal();
    await window.TEAuth.refreshProfile();
    const next = new URLSearchParams(location.search).get("next");
    if (next && /^[\w-]+\.html$/.test(next)) location.replace(next);
  });
  $("codeSignOut").addEventListener("click", () => window.TEAuth.client.auth.signOut());

  // ---- Manage ----
  $("signOutBtn").addEventListener("click", async () => {
    await window.TEAuth.client.rpc("release_device"); // frees this device's slot right away
    await window.TEAuth.client.auth.signOut({ scope: "local" }); // only this device; others stay signed in
    LOCAL_KEYS.forEach((k) => localStorage.removeItem(k)); // shared computers: don't leave numbers behind
  });

  $("exportBtn").addEventListener("click", async () => {
    // Everything held about this account, collected by the database (supabase/audit-2026-12.sql).
    const { data, error } = await window.TEAuth.client.rpc("export_my_data");
    if (error) return say("dataMsg", friendly(error));
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), ...data }, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `northrefund-data-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); URL.revokeObjectURL(a.href);
  });

  $("wipeBtn").addEventListener("click", async () => {
    if (!confirm(t("Delete all saved answers, scenarios, history and your budget from your account? This can't be undone."))) return;
    const { error: err } = await window.TEAuth.client.rpc("delete_my_saved_data");
    if (!err) LOCAL_KEYS.forEach((k) => localStorage.removeItem(k));
    say("dataMsg", err ? friendly(err) : t("Your saved data was deleted."), !err);
    listData();
  });

  $("deleteBtn").addEventListener("click", async () => {
    const packs = document.querySelector("#codesList li") ? " " + t("Codes you bought keep working, but you won't be able to see them again. Save the unused ones first.") : "";
    if (!confirm(t("Permanently delete your account and everything saved in it? This can't be undone.") + packs)) return;
    const { error } = await window.TEAuth.client.rpc("delete_my_account");
    if (error) return say("dataMsg", friendly(error));
    LOCAL_KEYS.forEach((k) => localStorage.removeItem(k));
    await window.TEAuth.client.auth.signOut({ scope: "local" });
    say("authMsg", t("Your account was deleted."), true);
  });

  window.addEventListener("te:auth", (e) => {
    if (e.detail.event === "PASSWORD_RECOVERY") recovering = true;
    show();
  });
  // The owner switched payments off or on while an order is open.
  window.addEventListener("nr:paused", () => { if (new URLSearchParams(location.search).get("buy")) window.TEAuth.ready.then(show).catch(() => {}); });
  setMode("signin");
  window.TEAuth.ready.then(show).catch((err) => { $("loading").textContent = /browser version/.test(err?.message || "") || /version de navigateur/.test(err?.message || "") ? err.message : t("Couldn't reach the account service. Check your connection and refresh."); console.error(err); });
})();

// Appearance (light / dark / match device): js/theme.js keeps the choice in this browser.
(function () {
  const pick = document.querySelectorAll('#themeCard input[name="theme"]');
  if (!pick.length || !window.NRTheme) return;
  const deco = document.getElementById("decoToggle");
  const sync = () => {
    pick.forEach((r) => { r.checked = r.value === window.NRTheme.get(); });
    if (deco && window.NREffects) deco.checked = window.NREffects.on();
  };
  deco?.addEventListener("change", () => window.NREffects?.set(deco.checked));
  pick.forEach((r) => r.addEventListener("change", () => { if (r.checked) window.NRTheme.set(r.value); }));
  window.addEventListener("nr:prefs", sync);   // the header menu changes the same settings
  sync();
})();

// Tax deadline reminder emails: one row in reminder_prefs (sent by the send-reminders function).
(function () {
  const box = document.getElementById("remindToggle");
  if (!box) return;
  const t = window.NRt || ((s) => s);
  let A = null, lang = "en", loadedFor = null;
  const msg = (s) => { document.getElementById("remindMsg").textContent = s; };
  window.NRReminders = async (auth, l) => {
    A = auth; lang = l === "fr" ? "fr" : "en";
    if (loadedFor === A.user.id) return;
    loadedFor = A.user.id;
    const { data } = await A.client.from("reminder_prefs").select("opted_in, lang").eq("user_id", A.user.id).maybeSingle();
    box.checked = !!data?.opted_in;
    if (data?.opted_in && data.lang !== lang) A.client.from("reminder_prefs").update({ lang, updated_at: new Date().toISOString() }).eq("user_id", A.user.id);
  };
  box.addEventListener("change", async () => {
    if (!A?.user) return;
    const on = box.checked;
    const { error } = await A.client.from("reminder_prefs")
      .upsert({ user_id: A.user.id, opted_in: on, lang, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) { box.checked = !on; return msg(t("Couldn't save. Please try again.")); }
    msg(on ? t("Done. We'll email you before each deadline.") : t("Reminders are off."));
  });
})();

// Refer-a-friend: the referral Edge Function makes (or returns) this member's Stripe code; friends get 20% off.
(function () {
  const btn = document.getElementById("refGet");
  if (!btn) return;
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const $ = (id) => document.getElementById(id);
  let A = null, lang = "en", asked = false;
  async function fetchCode() {
    btn.disabled = true; $("refMsg").textContent = t("One moment…");
    const { data, error } = await A.client.functions.invoke("referral", { body: {} });
    btn.disabled = false;
    if (error || !data?.code) {
      let m = error?.message || "";
      try { m = (await error.context.json()).error || m; } catch (e) { /* not JSON */ }
      return ($("refMsg").textContent = t("Couldn't get your link: {m}", { m }));
    }
    $("refMsg").textContent = "";
    const page = lang === "fr" ? "fr/pro-features.html" : "pro-features.html";
    $("refLink").value = `https://northrefund.ca/${page}?ref=${data.code}`;
    $("refCode").textContent = data.code;
    $("refUses").textContent = data.uses === 1 ? t("1 friend has used it") : t("{n} friends have used it", { n: data.uses });
    $("refBox").hidden = false; btn.hidden = true;
    try { localStorage.setItem("nr-ref-mine", A.user.id); } catch (e) { /* ignore */ }
  }
  window.NRReferral = (auth, l) => {
    A = auth; lang = l === "fr" ? "fr" : "en";
    // Members who already made a code see it straight away; others press the button first.
    let mine = null; try { mine = localStorage.getItem("nr-ref-mine"); } catch (e) { /* ignore */ }
    if (!asked && mine === A.user.id) { asked = true; fetchCode(); }
  };
  btn.addEventListener("click", () => { asked = true; fetchCode(); });
  $("refCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("refLink").value); $("refCopy").textContent = t("Copied!"); }
    catch (e) { $("refLink").select(); }
    setTimeout(() => { $("refCopy").textContent = t("Copy"); }, 2000);
  });
})();

// Purchases and refund requests: the refund-request Edge Function decides (supabase/refund-bot.sql).
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$("buysCard")) return;
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const NAMES = { pro: "NorthRefund Pro", budget: "Budget Planner", freelance: "Freelancer Kit", pro_kit: "Pro + Freelancer Kit", codes1: "1 Pro code", codes2: "2 Pro codes", codes3: "3 Pro codes", codes5: "5 Pro codes" };
  let A = null, picked = null;
  const say = (text, ok) => { $("rfMsg").textContent = text; $("rfMsg").className = "msg " + (ok ? "ok" : text ? "err" : ""); };
  async function list() {
    const { data, error } = await A.client.rpc("my_purchases");
    $("buysCard").hidden = !!error || !data?.length;
    if (error || !data) return;
    $("buysList").replaceChildren(...data.map((b) => {
      const li = document.createElement("li"), text = document.createElement("span");
      const date = new Date(b.bought_at).toLocaleDateString(window.NR_LOCALE || "en-CA", { year: "numeric", month: "long", day: "numeric" });
      text.textContent = t("{what}, bought {date}", { what: t(NAMES[b.what] || b.what) + (b.what === "freelance" && b.tax_year === 2026 ? " " + t("2026 and 2027") : b.tax_year && !/_kit$/.test(b.what) ? ` ${b.tax_year}` : ""), date });
      li.append(text);
      const state = b.refunded ? "Refunded" : b.request === "closed" ? "Refund request closed" : b.request ? "Refund request received" : "";
      if (state) { const s = document.createElement("span"); s.className = "muted small"; s.textContent = t(state); li.append(s); }
      else {
        const go = Object.assign(document.createElement("button"), { type: "button", className: "btn small", textContent: t("Ask for a refund") });
        go.addEventListener("click", () => {
          picked = b; say("");
          $("rfWhat").textContent = text.textContent;
          $("rfNote").textContent = t(/^codes/.test(b.what) ? (b.in_policy
            ? "Once refunded, these codes stop working."
            : "One of these codes was used, or they were bought more than 14 days ago, so a person will look at your request. If something doesn't work, tell us what happened.")
            : b.in_policy
            ? "Once refunded, the paid tools from this purchase are switched off. Your saved answers stay in your account."
            : "This purchase was used or is more than 14 days old, so a person will look at your request. If something doesn't work, tell us what happened.");
          $("rfForm").hidden = false; $("rfReason").focus();
        });
        li.append(go);
      }
      return li;
    }));
  }
  window.NRPurchases = (auth) => { A = auth; return list(); };
  $("rfCancel").addEventListener("click", () => { $("rfForm").hidden = true; $("rfReason").value = ""; });
  $("rfForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btns = $("rfForm").querySelectorAll("button, textarea");
    btns.forEach((b) => (b.disabled = true)); say(t("One moment…"), true);
    const { data, error } = await A.client.functions.invoke("refund-request", { body: { payment: picked.payment, reason: $("rfReason").value.trim() } });
    btns.forEach((b) => (b.disabled = false));
    if (error || !data?.result) return say(t("Couldn't send your request. Please email support@northrefund.ca."));
    $("rfForm").hidden = true; $("rfReason").value = "";
    if (data.result === "refunded") { await A.refreshProfile(); window.NRCodes?.(A); } else await list();
    say(t(data.result === "refunded" ? "Refunded in full. Your bank can take 5 to 10 business days to show it."
      : data.result === "closed" ? "This request is closed. If you have a question, email support@northrefund.ca."
      : "Request received. A person will look at it and answer by email."), true);
  });
})();

// Codes bought for family and friends (my_codes, supabase/code-packs.sql). Right after paying (?paid=codes) the payment can take
// a few seconds to reach us, so look again for a while.
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$("codesCard")) return;
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const LABEL = { unused: "Not used yet", used: "Used {date}", off: "No longer works" };
  let waiting = false;
  function copy(btn, text) {
    btn.addEventListener("click", async () => {
      const was = btn.textContent;
      try { await navigator.clipboard.writeText(text); btn.textContent = t("Copied!"); }
      catch (e) { window.prompt(t("Copy this:"), text); }
      setTimeout(() => { btn.textContent = was; }, 2000);
    });
    return btn;
  }
  const button = (text) => Object.assign(document.createElement("button"), { type: "button", className: "btn small", textContent: t(text) });
  function draw(rows) {
    $("codesList").replaceChildren(...rows.map((c) => {
      const li = document.createElement("li"), left = document.createElement("span"), state = document.createElement("span");
      left.append(Object.assign(document.createElement("code"), { textContent: c.code }));
      state.className = "muted small";
      state.textContent = ` Pro ${c.tax_year} · ` + t(LABEL[c.status], { date: c.used_at ? new Date(c.used_at).toLocaleDateString(LOC, { month: "short", day: "numeric" }) : "" });
      left.append(state); li.append(left);
      if (c.status === "unused") {
        const box = document.createElement("span"); box.className = "code-btns";
        box.append(copy(button("Copy code"), c.code), copy(button("Copy link"), `https://northrefund.ca/${window.NR_LANG === "fr" ? "fr/" : ""}account.html?gift=${c.code}`));
        li.append(box);
      }
      return li;
    }));
  }
  window.NRCodes = async (A) => {
    if (waiting) return;
    const paid = new URLSearchParams(location.search).get("paid") === "codes";
    const load = async () => (await A.client.rpc("my_codes")).data || [];
    const fresh = (rows) => rows.some((c) => Date.now() - Date.parse(c.bought_at) < 15 * 60e3);
    let rows = await load();
    $("codesCard").hidden = !rows.length && !paid;
    draw(rows);
    if (!paid) return;
    $("codesCard").scrollIntoView({ block: "center" });
    waiting = true;
    $("codesMsg").textContent = t("Payment received. Getting your codes…");
    for (let i = 0; i < 15 && !fresh(rows); i++) { await new Promise((r) => setTimeout(r, 2000)); rows = await load(); }
    waiting = false;
    draw(rows);
    $("codesMsg").textContent = t(fresh(rows) ? "Thank you! Your codes are ready. We also emailed them to you."
      : "Your payment went through, but your codes aren't here yet. Refresh in a minute. If they still don't show, email support@northrefund.ca.");
    if (fresh(rows)) { history.replaceState(null, "", "account.html"); window.NRPurchases?.(A); }
  };
})();
