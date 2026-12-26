/* Admin analytics. The numbers come from the admin_stats() database function, which refuses
   anyone whose profile isn't marked is_admin. Hiding this page is not the protection; that check is. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const A = window.TEAuth;
  const PRICE = { pro: 9.99, budget: 4.99, freelance: 14.99, pro_kit: 19.99, codes1: 9.99, codes2: 17.98, codes3: 23.98, codes5: 34.97 };
  const WHAT = { pro: "Pro", budget: "Budget Planner", freelance: "Freelancer Kit", pro_kit: "Pro + kit", codes1: "1 Pro code", codes2: "2 Pro codes", codes3: "3 Pro codes", codes5: "5 Pro codes" };
  const num = (n) => (n ?? 0).toLocaleString("en-CA");
  const money = (n) => n.toLocaleString("en-CA", { style: "currency", currency: "CAD" });
  const pct = (n) => (n == null ? "—" : `${n}%`);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const day = (d, o = { month: "short", day: "numeric" }) => new Date(d + (String(d).length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-CA", o);
  let days = 30;

  function state(html) { $("state").hidden = false; $("state").innerHTML = html; $("dash").hidden = true; }

  async function load() {
    // Anyone who isn't the signed-in owner never sees this page: straight back to the home page.
    if (!A.user || !A.isAdmin()) return location.replace("index.html");
    document.body.classList.remove("hide-until-admin");
    // The numbers need a two-step sign-in (the database checks this too).
    if (A.aal?.currentLevel !== "aal2") return state('Turn on <strong>two-step sign-in</strong> on your <a href="account.html">Account page</a> to open analytics. After that you\'ll enter a 6-digit code each time you sign in.');
    const { data, error } = await A.client.rpc("admin_stats", { p_days: days });
    if (error) return state("Couldn't load the numbers: " + esc(error.message));
    $("state").hidden = true; $("dash").hidden = false;
    render(data);
    loadMaintenance();
    loadCodes();
    loadSales();
    loadAutoSales();
    loadSharing();
    loadBackups();
    loadBlocked();
    loadRefunds();
    loadRefundAsks();
    loadHoliday();
    loadFeedback();
  }

  // ---- Possible account sharing (admin_sharing, supabase/devices.sql) ----
  async function loadSharing() {
    const { data, error } = await A.client.rpc("admin_sharing", { p_days: days });
    if (error) return ($("sharing").innerHTML = `<tbody><tr><td class="muted">Couldn't load: ${esc(error.message)}</td></tr></tbody>`);
    if (!data.length) return ($("sharing").innerHTML = `<tbody><tr><td class="muted">No signs of sharing.</td></tr></tbody>`);
    $("sharing").innerHTML = table(["Email", "Plan", "Devices", "Pushed out", "Last used"], data.map((r) => [
      esc(r.email || ""), esc(r.plan), num(r.devices), num(r.kicked), day(r.last_seen.slice(0, 10)),
    ]));
  }

  // ---- Refund check (admin_refund_check, supabase/refund-check.sql): 14 days and not used ----
  async function loadRefunds() {
    const { data, error } = await A.client.rpc("admin_refund_check");
    if (error) return ($("refunds").innerHTML = `<tbody><tr><td class="muted">Couldn't load: ${esc(error.message)}</td></tr></tbody>`);
    const names = WHAT;
    $("refunds").innerHTML = table(["Bought", "Email", "What", "Used since buying", "Refund?"], data.map((r) => [
      day(r.bought_at, { year: "numeric", month: "short", day: "numeric" }) + (r.test ? ' <span class="test-tag">test</span>' : ""),
      esc(r.email || ""), esc(names[r.what] || r.what),
      r.used ? `Yes, last ${day(r.last_used, { month: "short", day: "numeric" })}` : "No",
      r.refunded ? "Already refunded" : r.eligible ? "<b>Yes</b>, within policy" : r.used ? "No, used" : "No, over 14 days",
    ]));
  }

  // ---- Refund requests (supabase/refund-bot.sql + the refund-request Edge Function) ----
  async function loadRefundAsks() {
    const [q, on] = await Promise.all([A.client.rpc("admin_refund_requests"), A.client.rpc("admin_auto_refunds")]);
    if (q.error) return ($("raMsg").textContent = `Couldn't load: ${q.error.message}`);
    const names = WHAT;
    $("refundAsks").innerHTML = table(["Asked", "Email", "What", "Reason", "Status"], q.data.map((r) => [
      day(r.asked_at), esc(r.email || ""), esc(names[r.what] || r.what), esc(r.reason || "None given"),
      r.status === "refunded" ? (r.automatic ? "Refunded automatically" : "Refunded") : r.status === "closed" ? "Closed, not refunded"
        : `${esc(r.why)}<br><button type="button" class="btn small" data-refund="${esc(r.payment)}">Refund</button> <button type="button" class="btn small" data-close-refund="${Number(r.id)}">Close</button>`,
    ]));
    $("arOn").checked = !!on.data;
    $("arMsg").textContent = on.error ? `Couldn't load: ${on.error.message}` : on.data ? "On." : "Off: every request waits for you.";
  }
  $("refundAsks")?.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (!confirm(b.dataset.refund ? "Refund this purchase in full? This can't be undone." : "Close this request without a refund? Answer the customer by email first.")) return;
    b.disabled = true; $("raMsg").textContent = "One moment…";
    let msg = "";
    if (b.dataset.refund) {
      const { error } = await A.client.functions.invoke("refund-request", { body: { action: "approve", payment: b.dataset.refund } });
      if (error) { msg = error.message; try { msg = (await error.context.json()).error || msg; } catch { /* not JSON */ } }
    } else msg = (await A.client.rpc("admin_close_refund", { p_id: Number(b.dataset.closeRefund) })).error?.message || "";
    $("raMsg").textContent = msg ? `Didn't work: ${msg}` : "Done.";
    b.disabled = false;
    if (!msg) { loadRefundAsks(); loadRefunds(); }
  });
  $("arOn")?.addEventListener("change", async (e) => {
    const on = e.target.checked;
    const { error } = await A.client.rpc("admin_auto_refunds", { p_on: on });
    if (error) { e.target.checked = !on; return ($("arMsg").textContent = `Couldn't save: ${error.message}`); }
    $("arMsg").textContent = on ? "On." : "Off: every request waits for you.";
  });

  function tile(label, value, sub, icon) {
    return `<div class="card kpi"><div class="kpi-label"><i data-icon="${icon}"></i>${label}</div><div class="kpi-value">${value}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</div>`;
  }

  function render(d) {
    const s = d.sales;
    const packs = Object.entries(s.packs || {}), packN = packs.reduce((a, [, n]) => a + n, 0);   // everything but Pro
    const kitN = s.packs?.freelance || 0, budN = s.packs?.budget || 0, bunN = s.packs?.pro_kit || 0;
    const live = s.pro + packN;
    const revenue = s.pro * PRICE.pro + packs.reduce((a, [k, n]) => a + n * (PRICE[k] || 0), 0);
    const conv = d.visitors ? Math.round((1000 * s.in_period) / d.visitors) / 10 : null;
    $("kpis").innerHTML = [
      tile("Visitors", num(d.visitors), `${num(d.visitors_today)} today · ${num(d.views)} page views · someone who comes back another day counts again`, "users"),
      tile("Sales", num(live), `${num(s.pro)} Pro · ${num(budN)} budget · ${num(kitN)} kit · ${num(bunN)} bundles · ${num(packN - kitN - budN - bunN)} code packs${s.test ? ` · ${s.test} test` : ""}`, "coins"),
      tile("Revenue (all time)", money(revenue), "list price, before fees", "wallet"),
      tile("Buy clicks", num(d.buy_clicks), `${num(s.in_period)} sales in this period · ${pct(conv)} of visitors bought`, "receipt"),
      tile("Accounts", num(d.accounts), `${num(d.accounts_new)} new in this period${d.gifted ? ` · ${num(d.gifted)} on free codes` : ""}`, "lock"),
    ].join("");
    window.UI?.paintIcons($("kpis"));
    chart(d.daily);
    $("pages").innerHTML = rank([...d.pages].sort((a, b) => b.visitors - a.visitors || b.views - a.views).map((p) => {
      const [name, sub] = pageName(p.path);
      return { name, sub, n: p.visitors, right: `<b>${num(p.visitors)}</b> ${p.visitors === 1 ? "person" : "people"}<small>opened ${num(p.views)}×</small>` };
    }), "No visits yet in this period.");
    $("refs").innerHTML = rank(d.referrers.map((r) => {
      const [name, sub] = sourceName(r.source);
      return { name, sub, n: r.visitors, right: `<b>${num(r.visitors)}</b> ${r.visitors === 1 ? "person" : "people"}` };
    }), "No visitors yet in this period.");
    $("sales").innerHTML = table(["Date", "Plan", "Email"], d.recent_sales.map((r) => [
      r.at ? day(r.at, { year: "numeric", month: "short", day: "numeric" }) : "—",
      esc(WHAT[r.plan] || r.plan) + (r.test ? ' <span class="test-tag">test</span>' : ""),
      esc(r.email),
    ]));
  }

  // Friendlier names for the "Most visited pages" and "How people found the site" lists.
  const PAGE_NAMES = {
    "": "Home page", "index.html": "Home page", "tax-refund-calculator.html": "Refund estimate", "account.html": "Account page",
    "paycheque-check.html": "Paycheque check", "january-paycheque.html": "January pay", "raise-calculator.html": "Raise calculator", "military-pay.html": "Military pay", "us-package-cost.html": "US package cost", "missed-credits.html": "Missed credits check", "freelance-tax-calculator.html": "Freelance tax", "budget-calculator.html": "Budget calculator (free)", "owe-tax-two-jobs.html": "Guide: Why you owe tax with two jobs", "freelance-tax-how-much-to-save.html": "Guide: How much to save for freelance tax", "duty-on-us-orders.html": "Guide: Duty on orders from the US", "claim-missed-tax-credits.html": "Guide: How to claim credits you missed", "free-tools.html": "Free tools", "pro.html": "Pro estimator", "pro-features.html": "Pro: what you get",
    "budget.html": "Budget planner", "freelance.html": "Freelancer Kit", "budget-features.html": "Budget planner: what you get", "freelance-features.html": "Freelancer Kit: what you get", "gift-codes.html": "Codes for family and friends", "about.html": "About",
    "privacy.html": "Privacy policy", "terms.html": "Terms", "refunds.html": "Refund policy", "contact.html": "Contact",
    "tax-brackets-2026.html": "2026 tax brackets", "tax-brackets-2027.html": "2027 tax brackets", "income-tax-pei.html": "Income tax: PEI", "404.html": "Page not found (broken link)",
  };
  function pageName(path) {
    const fr = /^\/fr(\/|$)/.test(path);
    let file = path.replace(/^\/fr/, "").replace(/^\//, "");
    let name = PAGE_NAMES[file];
    if (!name) {
      const m = file.match(/^(?:income-tax|impot)-([a-z-]+)\.html$/);
      name = m ? `Income tax: ${m[1].split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ")}` : file.replace(/\.html$/, "").replace(/-/g, " ") || "Home page";
      name = name[0].toUpperCase() + name.slice(1);
    }
    return [fr ? `${name} (French)` : name, path];
  }
  function sourceName(src) {
    const s = String(src || "").toLowerCase();
    if (!s || /direct|unknown/.test(s)) return ["Came straight to the site", "typed the address, a bookmark, or a link from an app like Discord or texts"];
    const known = [[/google\./, "Google search"], [/bing\./, "Bing search"], [/duckduckgo/, "DuckDuckGo search"], [/yahoo\./, "Yahoo search"],
      [/stripe\.com/, "Back from Stripe checkout", "after paying or closing the payment page"], [/facebook|fb\.com/, "Facebook"],
      [/instagram/, "Instagram"], [/reddit/, "Reddit"], [/discord/, "Discord"], [/t\.co$|twitter|x\.com/, "X (Twitter)"],
      [/tiktok/, "TikTok"], [/linkedin/, "LinkedIn"], [/youtube/, "YouTube"], [/northrefund/, "Another NorthRefund page"]];
    for (const [re, name, sub] of known) if (re.test(s)) return [name, sub || s];
    return [s.replace(/^www\./, ""), "another website linked to you"];
  }
  function rank(rows, empty) {
    if (!rows.length) return `<p class="muted">${empty}</p>`;
    const max = Math.max(...rows.map((r) => r.n), 1);
    return rows.map((r) => `<div class="rank-row"><div class="rank-main"><div class="rank-name">${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</div><div class="rank-bar"><span style="width:${Math.max(3, Math.round((100 * r.n) / max))}%"></span></div></div><div class="rank-num">${r.right}</div></div>`).join("");
  }

  function table(head, rows) {
    if (!rows.length) return `<tbody><tr><td class="muted">Nothing yet.</td></tr></tbody>`;
    return `<thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${esc(head[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody>`;   // data-label: shown on phones (styles.css)
  }

  function chart(daily) {
    const max = Math.max(1, ...daily.map((x) => x.visitors));
    const step = Math.ceil(daily.length / 6);
    $("chart").setAttribute("aria-label", `Visitors per day, highest ${max}`);
    $("chart").innerHTML = `<div class="vmax">${num(max)}</div><div class="vbars">${daily.map((x, i) =>
      `<div class="vcol" data-tip="${esc(day(x.day, { weekday: "short", month: "short", day: "numeric" }))}: ${num(x.visitors)} visitors, ${num(x.views)} views">
         <div class="vbar" style="height:${(100 * x.visitors) / max}%"></div>
         <span class="vlab">${i % step === 0 || i === daily.length - 1 ? esc(day(x.day)) : ""}</span></div>`).join("")}</div>`;
    $("chartTable").innerHTML = table(["Day", "Visitors", "Views"], daily.slice().reverse().map((x) => [day(x.day), num(x.visitors), num(x.views)]));
  }


  // ---- Lifetime codes (supabase/codes.sql + admin-tools.sql; every function checks admin + two-step) ----
  const when = (t) => (t ? day(t, { year: "numeric", month: "short", day: "numeric" }) : "—");
  let kind = "one";
  const openUses = new Set();

  async function loadCodes() {
    const { data, error } = await A.client.rpc("admin_list_codes");
    if (error) return ($("codeList").innerHTML = `<tbody><tr><td class="muted">Couldn't load codes: ${esc(error.message)}</td></tr></tbody>`);
    $("codeList").innerHTML = table(["Code", "Plan", "For", "Status", "Made", ""], data.map((c) => {
      let status, actions = "";
      if (c.reusable) {
        status = `<span class="st ${c.status === "revoked" ? "revoked" : "reusable"}">${c.status === "revoked" ? "Revoked" : "Reusable"}</span>
          <span class="muted">used by ${c.uses} ${c.uses === 1 ? "person" : "people"}${c.uses !== c.active_uses ? `, ${c.active_uses} still active` : ""}</span>
          ${c.uses ? `<button class="btn small" data-uses="${esc(c.code)}">${openUses.has(c.code) ? "Hide" : "Show"} who</button>` : ""}
          <div class="uses" data-uses-for="${esc(c.code)}" hidden></div>`;
        if (c.status !== "revoked") actions = `<button class="btn small" data-revoke="${esc(c.code)}" data-keep="1">Stop new uses</button>`;
        if (c.active_uses) actions += ` <button class="btn danger small" data-revoke="${esc(c.code)}" data-n="${c.active_uses}">Revoke for everyone</button>`;
      } else {
        status = `<span class="st ${esc(c.status)}">${c.status === "used" ? "Used" : c.status === "revoked" ? "Revoked" : "Not used yet"}</span>` +
          (c.redeemed_email || c.redeemed_at ? ` <span class="muted">${esc(c.redeemed_email || "deleted account")}, ${when(c.redeemed_at)}</span>` : "");
        if (c.status === "unused") actions = `<button class="btn danger small" data-revoke="${esc(c.code)}">Cancel</button>`;
        if (c.status === "used") actions = `<button class="btn danger small" data-revoke="${esc(c.code)}" data-who="${esc(c.redeemed_email || "")}">Revoke</button>`;
      }
      return [`<code>${esc(c.code)}</code>`, "Pro", esc(c.note || "—"), status, when(c.created_at), actions];
    }));
    openUses.forEach((code) => showUses(code));
  }

  async function showUses(code) {
    const box = document.querySelector(`[data-uses-for="${CSS.escape(code)}"]`);
    if (!box) return;
    box.hidden = false;
    const { data, error } = await A.client.rpc("admin_code_uses", { p_code: code });
    if (error) return (box.textContent = "Couldn't load: " + error.message);
    box.innerHTML = data.map((u) => `<div><span>${esc(u.email || "deleted account")} <span class="muted">· ${when(u.used_at)}${u.removed_at ? " · access removed" : ""}</span></span>
      ${u.removed_at ? "" : `<button class="btn small" data-remove-use="${esc(code)}" data-user="${esc(u.user_id)}" data-email="${esc(u.email || "")}">Remove</button>`}</div>`).join("") || '<span class="muted">Nobody yet.</span>';
  }

  $("cmKind").addEventListener("click", (e) => {
    const b = e.target.closest("[data-kind]");
    if (!b) return;
    kind = b.dataset.kind;
    $("cmKind").querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-selected", x === b));
    document.querySelectorAll("[data-kind-one]").forEach((x) => (x.hidden = kind !== "one"));
    document.querySelectorAll("[data-kind-multi]").forEach((x) => (x.hidden = kind !== "multi"));
    $("cmGo").textContent = kind === "one" ? "Make code" : "Make reusable code";
  });

  $("codeMake").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("cmGo"); btn.disabled = true; $("cmMsg").textContent = "";
    const note = $("cmNote").value.trim() || null;
    const { data, error } = kind === "one"
      ? await A.client.rpc("admin_create_codes", { p_plan: $("cmPlan").value, p_count: Math.min(25, Math.max(1, +$("cmCount").value || 1)), p_note: note })
      : await A.client.rpc("admin_create_reusable_code", { p_plan: $("cmPlan").value, p_code: $("cmCode").value.trim() || null, p_note: note });
    btn.disabled = false;
    if (error) return ($("cmMsg").textContent = "Couldn't make the code: " + error.message);
    const codes = Array.isArray(data) ? data : [data];
    $("cmNew").hidden = false;
    $("cmNew").innerHTML = `<strong>New ${kind === "multi" ? "reusable " : ""}code${codes.length > 1 ? "s" : ""}, ready to send:</strong>` +
      codes.map((c) => `<div class="nc"><code>${esc(c)}</code><button class="btn" type="button" data-copy="${esc(c)}">Copy</button></div>`).join("");
    $("cmNote").value = ""; $("cmCode").value = "";
    loadCodes();
  });

  // ---- Sales (supabase/functions/admin-sale makes the Stripe discount; admin_list_sales lists them) ----
  const toLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const whenTime = (t) => new Date(t).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const PLAN_NAME = { pro: "Pro", budget: "Budget Planner", freelance: "Freelancer Kit", pro_kit: "Pro + kit" };
  {
    const now = new Date(); now.setSeconds(0, 0);
    $("smStart").value = toLocal(now);
    $("smEnd").value = toLocal(new Date(now.getTime() + 7 * 864e5));
  }

  async function loadSales() {
    const { data, error } = await A.client.rpc("admin_list_sales");
    if (error) return ($("saleList").innerHTML = `<tbody><tr><td class="muted">Couldn't load sales: ${esc(error.message)}</td></tr></tbody>`);
    if (!data.length) return ($("saleList").innerHTML = '<tbody><tr><td class="muted">No sales yet.</td></tr></tbody>');
    const label = { live: "Running now", scheduled: "Scheduled", ended: "Ended", cancelled: "Cancelled" };
    $("saleList").innerHTML = table(["Discount", "On", "From", "Until", "Status", ""], data.map((s) => [
      `<b>${s.percent}% off</b>`, s.plans.map((p) => PLAN_NAME[p]).filter(Boolean).join(", "), whenTime(s.starts_at), whenTime(s.ends_at),
      `<span class="st ${s.status === "cancelled" ? "revoked" : s.status === "ended" ? "" : s.status}">${label[s.status]}</span>`,
      s.status === "live" || s.status === "scheduled" ? `<button class="btn danger small" data-cancel-sale="${s.id}">${s.status === "live" ? "End now" : "Cancel"}</button>` : "",
    ]));
  }

  // ---- Maintenance mode (supabase/maintenance.sql + functions/admin-sale) ----
  let maintOn = null, payOn = true;
  async function loadMaintenance() {
    try { localStorage.setItem("nr-owner", "1"); } catch (e) { /* private mode */ }   // this browser keeps seeing the site
    const { data, error } = await A.client.rpc("site_status");
    if (error || !data) return ($("mtMsg").textContent = "Couldn't check: " + (error?.message || "no answer"));
    maintOn = !!data.m;
    $("mtPill").textContent = maintOn ? "in maintenance" : "open";
    $("mtPill").classList.toggle("on", maintOn);
    $("mtGo").textContent = maintOn ? "Open the site again" : "Turn on maintenance mode";
    $("mtGo").classList.toggle("primary", maintOn);
    $("mtGo").classList.toggle("danger", !maintOn);
    $("mtGo").disabled = false;
    if (data.msg) $("mtText").value = data.msg;
    payOn = !data.p;
    $("payPill").textContent = payOn ? "on" : "off";
    $("payPill").classList.toggle("on", !payOn);   // "on" = the warning colour
    $("payGo").textContent = payOn ? "Turn payments off" : "Turn payments on";
    $("payGo").classList.toggle("primary", !payOn);
    $("payGo").classList.toggle("danger", payOn);
    $("payGo").disabled = false;
  }
  $("payGo")?.addEventListener("click", async () => {
    const on = !payOn;
    if (!confirm(on ? "Turn payments back on? People will be able to buy again." : "Turn payments off? Nobody can buy anything until you turn them back on.")) return;
    $("payGo").disabled = true; $("payMsg").textContent = "One moment…";
    const { data, error } = await A.client.functions.invoke("admin-sale", { body: { action: "payments", on } });
    let msg;
    if (error) {
      msg = error.message;
      try { msg = (await error.context.json()).error || msg; } catch (e) { /* not JSON */ }
    } else msg = on ? (data.checkout === "maintenance" ? "Payments are on, but checkout opens only when you end maintenance mode." : "Payments are on.")
      : data.checkout === "paused" ? "Payments are off. Nobody can buy anything." : "The site shows payments as off, but Stripe checkout could NOT be switched off: " + data.stripe;
    await loadMaintenance();
    $("payMsg").textContent = msg;
  });
  $("mtGo")?.addEventListener("click", async () => {
    const on = !maintOn;
    if (on && !confirm("Close the site to visitors and pause checkout until you open it again?")) return;
    $("mtGo").disabled = true;
    $("mtMsg").textContent = on ? "Closing the site…" : "Opening the site…";
    const text = $("mtText").value.trim();
    const { data, error } = await A.client.functions.invoke("admin-sale", { body: { action: "maintenance", on, msg: text } });
    let msg;
    if (error) {
      msg = error.message;
      try { msg = (await error.context.json()).error || msg; } catch (e) { /* not JSON */ }
    } else if (on) {
      msg = data.checkout === "paused" ? "The site is closed and checkout is paused."
        : "The site is closed, but Stripe checkout could NOT be paused: " + data.stripe;
    } else msg = data.checkout === "paused" ? "The site is open. Payments are still off." : "The site is open and checkout is back on.";
    await loadMaintenance();
    $("mtMsg").textContent = msg;
    $("mtGo").disabled = false;
  });

  async function loadBackups() {
    const { data, error } = await A.client.rpc("admin_list_backups");
    const list = $("bupList");
    if (error) return (list.innerHTML = `<p class="muted">Couldn't load backups: ${esc(error.message)}</p>`);
    if (!data.length) return (list.innerHTML = '<p class="muted">No backups yet.</p>');
    list.innerHTML = data.map((b) => `<div class="bk-row"><span>${esc(new Date(b.made_at).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }))}
      <span class="muted">· ${b.rows} rows · ${Math.max(1, b.size_kb)} KB</span></span>
      <button type="button" class="btn small" data-bk="${b.id}" data-when="${esc(b.made_at.slice(0, 10))}">Download</button></div>`).join("");
  }
  $("bupList")?.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-bk]");
    if (!b) return;
    b.disabled = true;
    const { data, error } = await A.client.rpc("admin_get_backup", { p_id: +b.dataset.bk });
    b.disabled = false;
    if (error || !data) return ($("bupMsg").textContent = "Couldn't download: " + (error?.message || "not found"));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `northrefund-backup-${b.dataset.when}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  $("bupNow")?.addEventListener("click", async () => {
    $("bupNow").disabled = true; $("bupMsg").textContent = "Making a backup…";
    const { error } = await A.client.rpc("admin_backup_now");
    $("bupNow").disabled = false;
    $("bupMsg").textContent = error ? "Couldn't make a backup: " + error.message : "Backup made.";
    loadBackups();
  });

  async function loadFeedback() {
    const { data, error } = await A.client.rpc("admin_list_feedback");
    const list = $("fbList");
    if (error) return (list.innerHTML = `<p class="muted">Couldn't load feedback: ${esc(error.message)}</p>`);
    if (!data.length) list.innerHTML = '<p class="muted">No feedback yet.</p>';
    else list.innerHTML = data.map((f) => `<div class="fb-item${f.done ? " done" : ""}">
      <label class="q"><input type="checkbox" data-fb="${f.id}" ${f.done ? "checked" : ""}> <span>Dealt with</span></label>
      <p>${esc(f.message).replace(/\n/g, "<br>")}</p>
      <p class="muted small">#${f.id} · ${f.topic ? `<b>${esc(f.topic)}</b> · ` : ""}${whenTime(f.created_at)} · ${esc(f.page || "")}${f.lang === "fr" ? " · French" : ""}${f.email ? ` · <a href="mailto:${esc(f.email)}">${esc(f.email)}</a>` : " · no email left"}</p>
      ${f.reply ? `<p class="small"><b>You answered ${whenTime(f.replied_at)}:</b><br>${esc(f.reply).replace(/\n/g, "<br>")}</p>`
        : f.email && !f.done ? `<details><summary>Answer by email</summary><form data-answer="${f.id}" data-to="${esc(f.email)}">
        <textarea rows="7" maxlength="4000" aria-label="Your answer" required>${esc((f.lang === "fr" ? "Bonjour,\n\n" : "Hi,\n\n") + (f.suggested || "") + "\n\nNorthRefund")}</textarea>
        <button class="btn primary small" type="submit">Send answer</button> <span class="muted small" role="status"></span></form></details>` : ""}
    </div>`).join("");
    const r = await A.client.rpc("admin_reminder_count");
    if (!r.error) $("remindCount").textContent = `${r.data.on} ${r.data.on === 1 ? "person gets" : "people get"} deadline reminder emails.`;
  }
  $("fbList")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = f.querySelector("[role=status]"), btn = f.querySelector("button");
    btn.disabled = true; out.textContent = "Sending…";
    const { data, error } = await A.client.functions.invoke("support", { body: { action: "reply", id: Number(f.dataset.answer), text: f.querySelector("textarea").value } });
    if (error || data?.result !== "sent") {
      let why = error?.message || "unknown error";
      try { why = (await error.context.json()).error || why; } catch (x) { /* no details */ }
      btn.disabled = false; return (out.textContent = "Couldn't send: " + why);
    }
    loadFeedback();
  });
  $("fbList")?.addEventListener("change", async (e) => {
    const id = e.target.dataset.fb;
    if (!id) return;
    const { error } = await A.client.rpc("admin_feedback_done", { p_id: Number(id), p_done: e.target.checked });
    if (error) { e.target.checked = !e.target.checked; return alert(`Couldn't save: ${error.message}`); }
    e.target.closest(".fb-item").classList.toggle("done", e.target.checked);
  });

  async function loadAutoSales() {
    const box = $("asOn");
    if (!box) return;
    const { data, error } = await A.client.rpc("admin_get_auto_sales");
    if (error) return ($("asMsg").textContent = `Couldn't load: ${error.message}`);
    box.checked = !!data?.on;
    $("asMsg").textContent = data?.on ? "On." : "Off: no holiday sales will be made.";
  }
  $("asOn")?.addEventListener("change", async (e) => {
    const on = e.target.checked;
    const { error } = await A.client.rpc("admin_set_auto_sales", { p_on: on });
    if (error) { e.target.checked = !on; return ($("asMsg").textContent = `Couldn't save: ${error.message}`); }
    $("asMsg").textContent = on ? "On." : "Off: no holiday sales will be made.";
  });

  async function saleCall(body) {
    const { data, error } = await A.client.functions.invoke("admin-sale", { body });
    if (error) {
      let msg = error.message;
      try { msg = (await error.context.json()).error || msg; } catch { /* not JSON */ }
      throw new Error(msg);
    }
    return data;
  }

  $("saleMake").addEventListener("submit", async (e) => {
    e.preventDefault();
    const plans = [...document.querySelectorAll(".sm-plans input:checked")].map((x) => x.value);
    const starts = new Date($("smStart").value), ends = new Date($("smEnd").value);
    const pctOff = +$("smPct").value;
    if (!plans.length) return ($("smMsg").textContent = "Pick at least one product.");
    if (!(ends > starts)) return ($("smMsg").textContent = "The end must be after the start.");
    if (!confirm(`${pctOff}% off ${plans.map((p) => PLAN_NAME[p]).join(", ")}, from ${whenTime(starts)} until ${whenTime(ends)}?`)) return;
    $("smGo").disabled = true; $("smMsg").textContent = "Setting up the discount in Stripe…";
    try {
      await saleCall({ action: "create", percent: pctOff, plans, starts: starts.toISOString(), ends: ends.toISOString() });
      $("smMsg").textContent = starts > new Date() ? "Sale scheduled. It starts by itself." : "Sale is running now.";
    } catch (err) {
      $("smMsg").textContent = "Couldn't start the sale: " + err.message;
    }
    $("smGo").disabled = false;
    loadSales();
  });

  document.addEventListener("click", async (e) => {
    const cp = e.target.closest("[data-copy]");
    if (cp) {
      await navigator.clipboard?.writeText(cp.dataset.copy).catch(() => {});
      cp.textContent = "Copied"; setTimeout(() => (cp.textContent = "Copy"), 1500);
      return;
    }
    const us = e.target.closest("[data-uses]");
    if (us) {
      const code = us.dataset.uses;
      if (openUses.has(code)) { openUses.delete(code); document.querySelector(`[data-uses-for="${CSS.escape(code)}"]`).hidden = true; us.textContent = "Show who"; }
      else { openUses.add(code); us.textContent = "Hide who"; showUses(code); }
      return;
    }
    const rm = e.target.closest("[data-remove-use]");
    if (rm) {
      if (!confirm(`Take the plan back from ${rm.dataset.email || "this account"}? Anything they paid for stays.`)) return;
      const { error } = await A.client.rpc("admin_remove_code_use", { p_code: rm.dataset.removeUse, p_user: rm.dataset.user });
      if (error) $("cmMsg").textContent = "Couldn't remove: " + error.message;
      return loadCodes();
    }
    const rv = e.target.closest("[data-revoke]");
    if (rv) {
      const code = rv.dataset.revoke, keep = !!rv.dataset.keep;
      const q = keep ? `Stop ${code} from working for anyone new? People who already used it keep their plan.`
        : rv.dataset.n ? `Revoke ${code} for everyone? ${rv.dataset.n} account(s) lose the plan (anything they paid for stays).`
        : rv.dataset.who !== undefined ? `Revoke ${code}? ${rv.dataset.who || "That account"} loses the plan (anything they paid for stays).`
        : `Cancel ${code}? Nobody will be able to use it.`;
      if (!confirm(q)) return;
      const { error } = await A.client.rpc("admin_revoke_code", { p_code: code, p_remove_access: !keep });
      if (error) $("cmMsg").textContent = "Couldn't revoke: " + error.message;
      return loadCodes();
    }
    const cs = e.target.closest("[data-cancel-sale]");
    if (cs) {
      if (!confirm("End this sale? Prices go back to normal right away.")) return;
      try { await saleCall({ action: "cancel", id: +cs.dataset.cancelSale }); $("smMsg").textContent = "Sale ended."; }
      catch (err) { $("smMsg").textContent = "Couldn't end the sale: " + err.message; }
      loadSales();
    }
  });

  // ---- Blocked accounts (supabase/block-accounts.sql) ----
  async function loadBlocked() {
    const { data, error } = await A.client.rpc("admin_list_blocked");
    if (error) return ($("blockList").innerHTML = `<tbody><tr><td class="muted">Couldn't load: ${esc(error.message)}</td></tr></tbody>`);
    if (!data.length) return ($("blockList").innerHTML = '<tbody><tr><td class="muted">Nobody is blocked.</td></tr></tbody>');
    $("blockList").innerHTML = table(["Email", "Reason", "Blocked", "Account", ""], data.map((b) => [
      esc(b.email), esc(b.reason || "—"), whenTime(b.blocked_at), b.has_account ? "Banned" : "No account",
      `<button class="btn small" data-unblock="${esc(b.email)}">Unblock</button>`,
    ]));
  }

  $("blockMake").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("bkEmail").value.trim();
    if (!email) return;
    if (!confirm(`Block ${email}? If it has an account, it's signed out and can't sign in. The address can't sign up again until you unblock it.`)) return;
    $("bkGo").disabled = true;
    const { data, error } = await A.client.rpc("admin_block_email", { p_email: email, p_reason: $("bkReason").value });
    $("bkGo").disabled = false;
    if (error) return ($("bkMsg").textContent = "Couldn't block: " + error.message);
    $("bkMsg").textContent = data === "blocked" ? `${email} is blocked and signed out.` : `${email} is blocked. It has no account, so it can't create one.`;
    $("bkEmail").value = ""; $("bkReason").value = "";
    loadBlocked();
  });

  $("blockList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-unblock]");
    if (!b || !confirm(`Unblock ${b.dataset.unblock}? They can sign in or sign up again.`)) return;
    const { error } = await A.client.rpc("admin_unblock_email", { p_email: b.dataset.unblock });
    $("bkMsg").textContent = error ? "Couldn't unblock: " + error.message : `${b.dataset.unblock} is unblocked.`;
    loadBlocked();
  });

  // Hover / focus tooltip for the bars.
  let tip;
  document.addEventListener("pointerover", (e) => {
    const c = e.target.closest?.(".vcol");
    if (!c) { tip?.remove(); tip = null; return; }
    tip ??= document.body.appendChild(Object.assign(document.createElement("div"), { className: "tip" }));
    tip.textContent = c.dataset.tip;
    const r = c.getBoundingClientRect();
    tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + "px";
    tip.style.top = r.top - tip.offsetHeight - 8 + "px";
  });

  document.querySelector(".range").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-days]");
    if (!b) return;
    days = +b.dataset.days;
    document.querySelectorAll(".range button").forEach((x) => x.setAttribute("aria-selected", x === b));
    load();
  });

  const nt = $("notrack");
  nt.addEventListener("change", () => (nt.checked ? localStorage.setItem("nr_notrack", "1") : localStorage.setItem("nr_notrack", "0")));

  A.ready.then(() => {
    // js/auth.js switches this on for every browser the admin account signs in on.
    nt.checked = localStorage.getItem("nr_notrack") === "1";
    load();
  });
  window.addEventListener("te:auth", (e) => { if (e.detail.event !== "INITIAL") load(); });

  // ---- Holiday decorations (supabase/site-theme.sql + js/holiday.js) ----
  const HD = window.NR_HOLIDAYS || {};
  const hdName = (k) => (HD[k] ? `${HD[k].icon || HD[k].items[0]} ${HD[k].en.replace(/ from NorthRefund!|!$/g, "")}` : k);
  const localInput = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  function hdShowMode() {
    const m = document.querySelector('input[name="hdMode"]:checked')?.value;
    $("hdManual").hidden = m !== "manual";
    const k = m === "manual" ? $("hdTheme").value : (window.NRHolidaySchedule?.(1)[0] || [])[0] || "christmas";
    $("hdPreview").href = `index.html?holiday=${encodeURIComponent(k)}`;
  }
  async function loadHoliday() {
    $("hdTheme").innerHTML = Object.keys(HD).map((k) => `<option value="${k}">${esc(hdName(k))}</option>`).join("");
    const { data, error } = await A.client.rpc("current_site_theme");
    if (error) { $("hdMsg").textContent = "Run supabase/site-theme.sql in the Supabase SQL editor first (" + error.message + "). Until then the site follows the automatic calendar."; }
    const s = data || { mode: "auto" };
    document.querySelectorAll('input[name="hdMode"]').forEach((r) => { r.checked = r.value === s.mode; });
    if (s.theme) $("hdTheme").value = s.theme;
    const now = new Date();
    $("hdStart").value = localInput(s.starts_at || now);
    $("hdEnd").value = localInput(s.ends_at || new Date(now.getTime() + 7 * 864e5));
    const cur = window.NRHolidayPick ? window.NRHolidayPick(s) : null;
    $("hdNow").textContent = cur ? hdName(cur) : "nothing";
    const sched = window.NRHolidaySchedule ? window.NRHolidaySchedule(10) : [];
    const d = (x) => x.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    $("hdSchedule").innerHTML = table(["Coming up", "From", "To", ""], sched.map(([k, a, b]) => [
      esc(hdName(k)), d(a), d(b), `<a href="index.html?holiday=${k}" target="_blank" rel="noopener">Preview</a>`]));
    hdShowMode();
  }
  document.querySelectorAll('input[name="hdMode"]').forEach((r) => r.addEventListener("change", hdShowMode));
  $("hdTheme").addEventListener("change", hdShowMode);
  $("hdSave").addEventListener("click", async () => {
    const mode = document.querySelector('input[name="hdMode"]:checked')?.value;
    if (!mode) return ($("hdMsg").textContent = "Pick a mode first.");
    const args = { p_mode: mode, p_theme: null, p_starts: null, p_ends: null };
    if (mode === "manual") {
      const a = new Date($("hdStart").value), b = new Date($("hdEnd").value);
      if (isNaN(a) || isNaN(b) || b <= a) return ($("hdMsg").textContent = "The end must be after the start.");
      Object.assign(args, { p_theme: $("hdTheme").value, p_starts: a.toISOString(), p_ends: b.toISOString() });
    }
    $("hdSave").disabled = true; $("hdMsg").textContent = "Saving…";
    const { error } = await A.client.rpc("admin_set_site_theme", args);
    $("hdSave").disabled = false;
    $("hdMsg").textContent = error ? "Couldn't save: " + error.message : "Saved. Visitors see it on their next page load.";
    if (!error) loadHoliday();
  });
})();
