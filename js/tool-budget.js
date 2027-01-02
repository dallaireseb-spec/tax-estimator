/* Canadian Budget Planner, web version of NorthRefund_Budget_Planner.xlsx.
   data = { year, cats: [{ n: name, g: group, a: monthly budget }], tx: [{ d: "yyyy-mm-dd", c: category, t: note, a: amount }] }
   Charts are plain HTML (no library). Series colours follow the group, everywhere: Needs blue, Wants orange,
   Savings aqua, left over gray (validated colour-blind-safe order). Hover or focus any bar for the numbers. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const { esc } = window.NRTool;
  const tr = t;
  const $ = (s) => document.querySelector(s);
  const GROUPS = ["Income", "Needs", "Wants", "Savings & Debt"];
  const SPEND = ["Needs", "Wants", "Savings & Debt"];
  const SER = { Needs: "needs", Wants: "wants", "Savings & Debt": "save", Income: "inc", Left: "left" };
  const LABEL = { Needs: t("Needs"), Wants: t("Wants"), "Savings & Debt": t("Savings & debt"), Left: t("Left over"), Income: t("Income") };
  const AIM = { Needs: 50, Wants: 30, "Savings & Debt": 20 };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const MONTHS = Array.from({ length: 12 }, (_, i) => cap(new Date(2026, i, 1).toLocaleDateString(LOC, { month: "long" })));
  const MONTHS_S = Array.from({ length: 12 }, (_, i) => cap(new Date(2026, i, 1).toLocaleDateString(LOC, { month: "short" })).replace(/\.$/, ""));
  const fr = LOC === "fr-CA";
  const r2 = (n) => Math.round(n * 100) / 100 || 0;   // cents only: sums like 13.70 + 986.44 pick up tiny errors
  const fmt = (n) => Math.abs(n) >= 0.005 && Math.abs(n) < 1 ? fmt2(n) : !Math.round(n) ? (fr ? "0\u00a0$" : "$0") : fr ? (n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString(LOC) + "\u00a0$" : (n < 0 ? "−$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-CA");
  const fmt2 = (n) => fr ? (n < 0 ? "−" : "") + Math.abs(n).toLocaleString(LOC, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "\u00a0$" : (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (v) => { if (typeof v === "number") return v; const x = window.NRnum ? window.NRnum(v) : parseFloat(String(v).replace(/[^0-9.\-]/g, "")); return isFinite(x) ? x : 0; };
  const shown = (v) => (fr ? String(v ?? "").replace(".", ",") : v);   // amount inside a box: "18,99" in French
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

  function example() {
    const y = new Date().getFullYear();
    const cats = [
      ["Paycheque", "Income", 4800], ["Side income", "Income", 400], ["Canada Child Benefit", "Income", 0], ["GST/HST credit", "Income", 0],
      ["Rent / Mortgage", "Needs", 1800], ["Hydro & utilities", "Needs", 150], ["Home / Tenant insurance", "Needs", 35], ["Groceries", "Needs", 600],
      ["Gas", "Needs", 160], ["Car insurance", "Needs", 170], ["Phone", "Needs", 60], ["Internet", "Needs", 75], ["Prescriptions & dental", "Needs", 40],
      ["Dining out", "Wants", 200], ["Coffee runs", "Wants", 50], ["Entertainment", "Wants", 80], ["Streaming & subscriptions", "Wants", 40],
      ["Shopping", "Wants", 150], ["Travel", "Wants", 100], ["Gifts", "Wants", 50],
      ["TFSA", "Savings & Debt", 300], ["RRSP", "Savings & Debt", 200], ["FHSA", "Savings & Debt", 0], ["Emergency fund", "Savings & Debt", 100],
    ].map(([n, g, a]) => ({ n: t(n), g, a }));
    const now = new Date().getMonth();
    const tx = [];
    // A few months of history so the charts have something to show.
    for (let back = 3; back >= 0; back--) {
      const mi = now - back;
      if (mi < 0) continue;
      const m = String(mi + 1).padStart(2, "0"), w = 1 + ((mi * 7) % 5) / 20; // a little month-to-month variation
      [["02", "Paycheque", "Pay 1", 2400], ["16", "Paycheque", "Pay 2", 2400], ["20", "Side income", "Side gig", Math.round(150 * w)],
        ["01", "Rent / Mortgage", "Rent", 1800], ["05", "Groceries", "Grocery store", +(142.35 * w).toFixed(2)], ["12", "Groceries", "Grocery store", +(168.9 * w).toFixed(2)],
        ["19", "Groceries", "Grocery store", +(121.4 * w).toFixed(2)], ["08", "Hydro & utilities", "Hydro bill", +(131.2 * w).toFixed(2)], ["10", "Phone", "Phone plan", 60],
        ["11", "Internet", "Internet", 75], ["14", "Dining out", "Dinner with friends", +(86.4 * w * w).toFixed(2)], ["15", "Coffee runs", "Coffee", +(23.75 * w).toFixed(2)],
        ["18", "Gas", "Fill-up", +(71.6 * w).toFixed(2)], ["22", "Shopping", "Clothes", +(64.99 * w * w).toFixed(2)], ["24", "Streaming & subscriptions", "Streaming", 18.99],
        ["03", "TFSA", "Auto-transfer", 300], ["03", "RRSP", "Auto-transfer", 200],
      ].forEach(([d, c, note, a]) => tx.push({ d: `${y}-${m}-${d}`, c: t(c), t: t(note) + t(" (example)"), a }));
    }
    return { year: y, cats, tx };
  }

  let D, api, month = new Date().getMonth(), tab = "dashboard";
  let txQuery = "", txCat = "", allCats = false;

  const groupOf = (cat) => D.cats.find((c) => c.n === cat)?.g || null;
  const inMonth = (t, i) => { const [y, m] = (t.d || "").split("-").map(Number); return y === +D.year && (i === null || m - 1 === i); };
  function stats(i) { // month index, or null for the whole year
    const byCat = {}, g = { Income: 0, Needs: 0, Wants: 0, "Savings & Debt": 0 };
    let unassigned = 0, count = 0;
    D.tx.forEach((t) => {
      if (!inMonth(t, i)) return;
      count++;
      const grp = groupOf(t.c);
      if (!grp) { unassigned++; return; }
      byCat[t.c] = (byCat[t.c] || 0) + num(t.a);
      g[grp] += num(t.a);
    });
    for (const o of [g, byCat]) for (const k in o) o[k] = r2(o[k]);
    const spent = r2(g.Needs + g.Wants);
    return { byCat, g, inc: g.Income, spent, save: g["Savings & Debt"], left: r2(g.Income - spent - g["Savings & Debt"]), unassigned, count };
  }
  const planned = (g) => r2(D.cats.filter((c) => c.g === g).reduce((s, c) => s + num(c.a), 0));
  // Bank imports know the direction (in: 1 or 0). A refund lowers its spending category; money out of an income category lowers income.
  function applySign(t) {
    const g = groupOf(t.c);
    if (t.in == null || !g) return;
    t.a = Math.abs(num(t.a)) * ((g === "Income") === !!t.in ? 1 : -1);
  }

  /* ---------- Shared pieces ---------- */

  function stepper() {
    return `<div class="bp-step" role="group" aria-label="${t("Month")}">
      <button type="button" class="bp-arrow" data-step="-1" aria-label="${t("Previous month")}">‹</button>
      <select id="bMonth" aria-label="${t("Month")}">${MONTHS.map((m, i) => `<option value="${i}" ${i === month ? "selected" : ""}>${m} ${esc(D.year)}</option>`).join("")}</select>
      <button type="button" class="bp-arrow" data-step="1" aria-label="${t("Next month")}">›</button></div>`;
  }

  function kpi(label, value, sub, bar, tone) {
    return `<div class="bp-kpi"><div class="bp-kpi-l">${label}</div>
      <div class="bp-kpi-v"${tone ? ` style="color:var(${tone})"` : ""}>${value}</div>
      ${bar == null ? "" : `<div class="bp-meter" aria-hidden="true"><i style="width:${Math.min(100, bar)}%"${bar > 100 ? ' class="over"' : ""}></i></div>`}
      <div class="bp-kpi-s">${sub}</div></div>`;
  }
  function kpiRow(s, planInc, planSpend, planSave) {
    return `<div class="bp-kpis">
      ${kpi(t("Income"), fmt(s.inc), planInc ? t("{p}% of the {a} expected", { p: pct(s.inc, planInc), a: fmt(planInc) }) : "&nbsp;", planInc ? pct(s.inc, planInc) : null)}
      ${kpi(t("Spent"), fmt(s.spent), planSpend ? (s.spent > planSpend ? `<b class="bad">⚠ ${t("{a} over budget", { a: fmt(s.spent - planSpend) })}</b>` : t("{a} left of {b}", { a: fmt(planSpend - s.spent), b: fmt(planSpend) })) : t("Needs + wants"), planSpend ? pct(s.spent, planSpend) : null)}
      ${kpi(t("Saved &amp; debt paid"), fmt(s.save), s.inc ? t("{p}% of income", { p: pct(s.save, s.inc) }) : "&nbsp;", planSave ? pct(s.save, planSave) : null)}
      ${kpi(t("Left over"), fmt(s.left), s.left < 0 ? t("⚠ More out than in") : t("Not spent or saved yet"), null, s.left < 0 ? "--bad" : "--good")}
    </div>`;
  }

  // One bar = all the money in. Segments: needs, wants, savings, and what's left. Hover for the numbers.
  function splitBar(vals, base, what) {
    const keys = ["Needs", "Wants", "Savings & Debt"];
    const out = r2(keys.reduce((s, k) => s + vals[k], 0));
    const total = Math.max(base, out);
    if (total <= 0) return `<p class="muted small">${t("Nothing to show yet. Add your income and spending first.")}</p>`;
    const parts = keys.map((k) => ({ k, v: vals[k] })).concat(base > out ? [{ k: "Left", v: base - out }] : []).filter((p) => p.v > 0);
    const segs = parts.map((p) => `<i class="s-${SER[p.k]}" style="flex-grow:${p.v}" tabindex="0"
      data-tip="<b>${LABEL[p.k]}</b><br>${t("{a} · {p}% of {what}", { a: fmt(p.v), p: pct(p.v, base || out), what: t(what) })}"></i>`).join("");
    const legend = parts.map((p) => `<li><span class="sw s-${SER[p.k]}"></span><span>${LABEL[p.k]}</span>
      <b>${fmt(p.v)}</b><span class="muted">${pct(p.v, base || out)}${fr ? "\u00a0%" : "%"}${AIM[p.k] ? ` <span class="aim">${t("· aim {p}%", { p: AIM[p.k] })}</span>` : ""}</span></li>`).join("");
    return `<div class="bp-split" role="img" aria-label="${parts.map((p) => `${LABEL[p.k]} ${fmt(p.v)}`).join(", ")}">${segs}</div>
      ${out > base && base > 0 ? `<p class="bad small">⚠ ${t("{a} more went out than came in.", { a: fmt(out - base) })}</p>` : ""}
      <ul class="bp-legend">${legend}</ul>`;
  }

  // 12 columns: needs / wants / savings stacked, with a dark tick for income. Click a month to open it.
  function yearChart(tall) {
    const ms = MONTHS.map((_, i) => stats(i));
    const top = Math.max(1, ...ms.map((s) => Math.max(s.inc, s.spent + s.save)));
    const step = 10 ** Math.floor(Math.log10(top)), max = Math.ceil(top / step) * step;
    const cols = ms.map((s, i) => {
      const out = s.spent + s.save, h = (out / max) * 100;
      const segs = SPEND.filter((k) => s.g[k] > 0).map((k) => `<i class="s-${SER[k]}" style="flex-grow:${s.g[k]}"></i>`).join("");
      const tip = `<b>${MONTHS[i]}</b><br>${t("Income")} ${fmt(s.inc)}<br>${t("Needs")} ${fmt(s.g.Needs)} · ${t("Wants")} ${fmt(s.g.Wants)}<br>${t("Saved")} ${fmt(s.save)}<br>${t("Left over")} ${fmt(s.left)}`;
      return `<button type="button" class="bp-col${i === month ? " on" : ""}" data-month="${i}" data-tip="${esc(tip)}"
          aria-label="${t("{m}: income {a}, spent {b}, saved {c}", { m: MONTHS[i], a: fmt(s.inc), b: fmt(s.spent), c: fmt(s.save) })}">
        <span class="bp-stack" style="height:${h}%">${segs}</span>
        ${s.inc > 0 ? `<span class="bp-inc" style="bottom:${(s.inc / max) * 100}%"></span>` : ""}
        <span class="bp-x">${MONTHS_S[i]}</span></button>`;
    }).join("");
    return `<div class="bp-chart${tall ? " tall" : ""}">
        <div class="bp-grid-l" style="bottom:100%"><span>${fmt(max)}</span></div>
        <div class="bp-grid-l" style="bottom:50%"><span>${fmt(max / 2)}</span></div>
        <div class="bp-cols">${cols}</div></div>
      <ul class="bp-legend inline">${SPEND.map((k) => `<li><span class="sw s-${SER[k]}"></span>${LABEL[k]}</li>`).join("")}
        <li><span class="sw tick"></span>${t("Income")}</li></ul>`;
  }

  /* ---------- Tabs ---------- */

  function viewDashboard() {
    const s = stats(month);
    const spendCats = D.cats.filter((c) => c.n && c.g !== "Income")
      .map((c) => ({ c, act: s.byCat[c.n] || 0, p: num(c.a) }))
      .filter((x) => x.act || x.p)
      .sort((a, b) => (b.act > b.p) - (a.act > a.p) || b.act - a.act || b.p - a.p);
    const shown = allCats ? spendCats : spendCats.slice(0, 7);
    const catRows = shown.map(({ c, act, p }) => {
      const over = act > p && c.g !== "Savings & Debt";
      const w = p ? Math.min(100, (act / p) * 100) : act ? 100 : 0;
      return `<button type="button" class="bp-cat-row" data-filtercat="${esc(c.n)}" title="${t("See {c} transactions", { c: esc(c.n) })}">
        <span class="bp-cat-n"><span class="sw s-${SER[c.g]}"></span>${esc(c.n)}</span>
        <span class="bp-cat-a">${fmt(act)} <span class="muted">${t("of {a}", { a: fmt(p) })}</span></span>
        <span class="bp-track"><i class="s-${SER[c.g]}" style="width:${w}%"></i></span>
        <span class="bp-cat-s ${over ? "bad" : "muted"}">${over ? `⚠ ${t("Over by {a}", { a: fmt(act - p) })}` : p ? (c.g === "Savings & Debt" ? t("{p}% of goal", { p: pct(act, p) }) : t("{a} left", { a: fmt(p - act) })) : t("No budget set")}</span></button>`;
    }).join("");
    const recent = D.tx.map((t, i) => ({ t, i })).filter(({ t }) => inMonth(t, month))
      .sort((a, b) => (b.t.d || "").localeCompare(a.t.d || "")).slice(0, 5);
    return `<div class="bp-top">${stepper()}<span class="muted small">${t(s.count === 1 ? "{n} transaction this month" : "{n} transactions this month", { n: s.count })}</span></div>
      ${kpiRow(s, planned("Income"), planned("Needs") + planned("Wants"), planned("Savings & Debt"))}
      ${s.unassigned ? `<p class="msg err">⚠ ${t("{n} transaction(s) have a category that isn't on your Budget tab, so they aren't counted.", { n: s.unassigned })}</p>` : ""}
      <section class="bp-card">
        <div class="bp-card-h"><h3>${t("Where your income went")}</h3><span class="muted small">${t("Rule of thumb: 50% needs, 30% wants, 20% savings")}</span></div>
        ${splitBar(s.g, s.inc, "income")}
      </section>
      <div class="bp-2">
        <section class="bp-card">
          <div class="bp-card-h"><h3>${t("Spending by category")}</h3><span class="muted small">${t("Click one to see its transactions")}</span></div>
          ${catRows || `<p class="muted small">${t("No spending yet this month.")}</p>`}
          ${spendCats.length > 7 ? `<button type="button" class="link" id="allCats">${allCats ? t("Show fewer") : t("Show all {n}", { n: spendCats.length })}</button>` : ""}
        </section>
        <section class="bp-card">
          <div class="bp-card-h"><h3>${t("Month by month")}</h3><span class="muted small">${t("Click a month to open it")}</span></div>
          ${yearChart(false)}
          <h3 class="bp-sub">${t("Latest this month")}</h3>
          ${recent.length ? `<ul class="bp-recent">${recent.map(({ t }) => {
            const inc = groupOf(t.c) === "Income";
            return `<li><span class="bp-date">${esc((t.d || "").slice(5).replace("-", "/"))}</span><span class="bp-desc">${esc(t.t || t.c || "—")}</span>
              <span class="${inc ? "good" : ""}">${inc ? "+" : ""}${fmt2(num(t.a))}</span></li>`;
          }).join("")}</ul>` : `<p class="muted small">${t("Nothing yet.")}</p>`}
          <button type="button" class="link" data-goto="tx">${t("All transactions →")}</button>
        </section>
      </div>`;
  }

  function viewBudget() {
    const left = r2(planned("Income") - SPEND.reduce((t, g) => t + planned(g), 0));
    const groups = GROUPS.map((g) => {
      const rows = D.cats.map((c, i) => ({ c, i })).filter(({ c }) => c.g === g).map(({ c, i }) => `<div class="bp-line">
        <input data-cat="${i}" data-f="n" value="${esc(c.n)}" placeholder="${t("Category name")}" aria-label="${t("Category name")}">
        <div class="money"><input data-cat="${i}" data-f="a" inputmode="decimal" value="${esc(shown(c.a))}" aria-label="${t("{c} monthly amount", { c: esc(c.n) })}"></div>
        <button type="button" class="bp-x-btn" data-delcat="${i}" aria-label="${t("Remove {c}", { c: esc(c.n) })}">×</button></div>`).join("");
      return `<section class="bp-card bp-group">
        <div class="bp-card-h"><h3><span class="sw s-${SER[g]}"></span>${LABEL[g]}</h3><b>${fmt(planned(g))}<span class="muted small"> ${t("/ month")}</span></b></div>
        ${rows}<button type="button" class="link" data-addcat="${g}">${t(g === "Income" ? "+ Add income" : "+ Add a category")}</button></section>`;
    }).join("");
    return `<div class="bp-top"><label class="bp-year">${t("Budget year")} <input id="bYear" type="number" min="2020" max="2100" value="${esc(D.year)}"></label></div>
      <section class="bp-card">
        <div class="bp-card-h"><h3>${t("Your monthly plan")}</h3>
          <span class="bp-left ${left < 0 ? "bad" : left > 0 ? "" : "good"}">${left === 0 ? t("✓ Every dollar has a job") : left > 0 ? t("{a} left to assign", { a: fmt(left) }) : `⚠ ${t("{a} over your income", { a: fmt(-left) })}`}</span></div>
        ${splitBar({ Needs: planned("Needs"), Wants: planned("Wants"), "Savings & Debt": planned("Savings & Debt") }, planned("Income"), "expected income")}
      </section>
      <div class="bp-groups">${groups}</div>`;
  }

  function txList() {
    const q = txQuery.toLowerCase();
    const list = D.tx.map((t, i) => ({ t, i }))
      .filter(({ t }) => (!t.d || inMonth(t, month)) && (!txCat || t.c === txCat) && (!q || `${t.t} ${t.c}`.toLowerCase().includes(q)))
      .sort((a, b) => (b.t.d || "9").localeCompare(a.t.d || "9"));
    const opts = (sel) => `<option value="">${t("Pick…")}</option>` + GROUPS.map((g) => `<optgroup label="${LABEL[g]}">${D.cats.filter((c) => c.n && c.g === g)
      .map((c) => `<option ${c.n === sel ? "selected" : ""}>${esc(c.n)}</option>`).join("")}</optgroup>`).join("");
    let tin = 0, tout = 0;
    const rows = list.map(({ t, i }) => {
      const g = groupOf(t.c);
      if (g === "Income") tin += num(t.a); else if (g) tout += num(t.a);
      return `<div class="bp-tx${g === "Income" ? " in" : ""}">
        <span class="sw ${g ? "s-" + SER[g] : "none"}" title="${esc(g ? LABEL[g] : tr("No category"))}"></span>
        <input type="date" data-tx="${i}" data-f="d" value="${esc(t.d)}" aria-label="${tr("Date")}">
        <input data-tx="${i}" data-f="t" value="${esc(t.t)}" placeholder="${tr("Description")}" aria-label="${tr("Description")}">
        <select data-tx="${i}" data-f="c" aria-label="${tr("Category")}"${t.c && !g ? ' class="warn"' : ""}>${opts(t.c)}</select>
        <div class="money"><input data-tx="${i}" data-f="a" inputmode="decimal" value="${esc(shown(t.a))}" aria-label="${tr("Amount")}"></div>
        <button type="button" class="bp-x-btn" data-deltx="${i}" aria-label="${tr("Remove")}">×</button></div>`;
    }).join("");
    return `<p class="bp-totals small"><span>${t("{n} shown", { n: list.length })}</span><span class="good">${t("In")} ${fmt2(tin)}</span><span>${t("Out, savings included")} ${fmt2(tout)}</span>
        ${txCat || txQuery ? `<button type="button" class="link" id="txClear">${t("Clear filters")}</button>` : ""}</p>
      ${rows || `<p class="muted bp-empty">${txCat || txQuery ? t("No matches.") : t("Nothing for {m} yet. Add one above or import from your bank.", { m: MONTHS[month] })}</p>`}`;
  }

  function viewTx() {
    const today = new Date(), d = today.getFullYear() === +D.year && today.getMonth() === month ? today.getDate() : 1;
    const def = `${D.year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const catOpts = GROUPS.map((g) => `<optgroup label="${LABEL[g]}">${D.cats.filter((c) => c.n && c.g === g).map((c) => `<option>${esc(c.n)}</option>`).join("")}</optgroup>`).join("");
    return `<div class="bp-top">${stepper()}
        <div class="bp-actions">
          <button type="button" class="btn small" id="importBank">${t("Import from my bank (CSV)")}</button>
          <button type="button" class="btn small" id="csv">${t("Export CSV")}</button>
          ${D.tx.some((x) => /\((example|exemple)\)$/.test(x.t)) ? `<button type="button" class="btn small" id="clearEx">${t("Remove the examples")}</button>` : ""}
        </div></div>
      <div id="importPanel"></div>
      <form class="bp-quick" id="quickAdd" autocomplete="off">
        <input type="date" name="d" value="${def}" aria-label="${t("Date")}" required>
        <input name="t" placeholder="${t("What was it? e.g. Groceries at Metro")}" aria-label="${t("Description")}">
        <select name="c" aria-label="${t("Category")}" required><option value="">${t("Category…")}</option>${catOpts}</select>
        <div class="money"><input name="a" inputmode="decimal" placeholder="${fr ? "0,00" : "0.00"}" aria-label="${t("Amount")}" required></div>
        <button type="submit" class="btn primary">${t("Add")}</button>
      </form>
      <div class="bp-filter">
        <input type="search" id="txSearch" placeholder="${t("Search this month")}" value="${esc(txQuery)}" aria-label="${t("Search transactions")}">
        <select id="txCat" aria-label="${t("Filter by category")}"><option value="">${t("All categories")}</option>${D.cats.filter((c) => c.n).map((c) => `<option ${c.n === txCat ? "selected" : ""}>${esc(c.n)}</option>`).join("")}</select>
      </div>
      <div id="txList">${txList()}</div>`;
  }

  function viewYear() {
    const s = stats(null);
    const rows = MONTHS.map((m, i) => {
      const a = stats(i);
      return `<tr><td><button type="button" class="link" data-month="${i}">${m}</button></td><td>${fmt(a.inc)}</td><td>${fmt(a.spent)}</td><td>${fmt(a.save)}</td>
        <td class="${a.left < 0 ? "bad" : ""}">${fmt(a.left)}</td><td>${a.inc ? pct(a.save, a.inc) + (fr ? "\u00a0%" : "%") : "–"}</td></tr>`;
    }).join("");
    // Compare with the budget for the months you've actually used so far, not all 12.
    const used = Math.max(1, MONTHS.filter((_, i) => stats(i).count > 0).length);
    return `<div class="bp-top"><h3 class="bp-h">${t("{y} at a glance", { y: esc(D.year) })}</h3>
        <span class="muted small">${t(used === 1 ? "Budget figures cover the {n} month with entries" : "Budget figures cover the {n} months with entries", { n: used })}</span></div>
      ${kpiRow(s, planned("Income") * used, (planned("Needs") + planned("Wants")) * used, planned("Savings & Debt") * used)}
      <section class="bp-card"><div class="bp-card-h"><h3>${t("Month by month")}</h3><span class="muted small">${t("Click a month to open its dashboard")}</span></div>${yearChart(true)}</section>
      <section class="bp-card"><div class="bp-card-h"><h3>${t("Where the year's income went")}</h3></div>${splitBar(s.g, s.inc, "income")}</section>
      <details class="bp-card bp-table"><summary>${t("Show as a table")}</summary>
        <table class="ttable"><thead><tr><th>${t("Month")}</th><th>${t("Income")}</th><th>${t("Spent")}</th><th>${t("Saved &amp; debt")}</th><th>${t("Left over")}</th><th>${t("Savings rate")}</th></tr></thead>
        <tbody>${rows}<tr><td><b>${t("Total")}</b></td><td><b>${fmt(s.inc)}</b></td><td><b>${fmt(s.spent)}</b></td><td><b>${fmt(s.save)}</b></td><td><b>${fmt(s.left)}</b></td><td><b>${s.inc ? pct(s.save, s.inc) + (fr ? "\u00a0%" : "%") : "–"}</b></td></tr></tbody></table></details>`;
  }

  // Not bought yet: only the Dashboard (with example numbers) is open, to show what it does.
  const NAMES = { budget: t("Budget"), tx: t("Transactions"), year: t("Year") };
  function viewLocked() {
    const p = fr ? window.NR_SHEETS.byId.budget.price.toFixed(2).replace(".", ",") + "\u00a0$" : "$" + window.NR_SHEETS.byId.budget.price.toFixed(2);
    const WHAT = {
      budget: ["Set an amount for each category: income, needs, wants, savings", "Canadian categories ready to go: CCB, TFSA, RRSP, FHSA, hydro", "Rename, add or remove any category"],
      tx: ["Quick-add a purchase in seconds", "Import your bank's CSV file (RBC, TD, BMO, Scotiabank, CIBC, Tangerine and more)", "Search and filter by category"],
      year: ["All 12 months side by side", "Your savings rate for the year", "Download an Excel copy"],
    }[tab];
    return `<div class="tool-lock"><h3>${t("The {x} tab comes with the planner", { x: NAMES[tab] })}</h3>
      <ul class="tool-lock-list">${WHAT.map((w) => `<li>${t(w)}</li>`).join("")}</ul>
      <p class="muted">${t("Everything saves to your account.")}</p>
      <p><a href="#" class="btn primary" data-buy-sheet="budget">${t("Get it for {p}, one payment", { p })}</a>
      <a href="pro-features.html" class="btn">${t("Free with Pro ($9.99)")}</a></p>
      <p class="small"><a href="budget-features.html">${t("See everything the planner does, with examples")}</a></p></div>`;
  }

  function draw() {
    document.querySelectorAll("[data-tab]").forEach((b) => {
      b.setAttribute("aria-selected", b.dataset.tab === tab);
      b.classList.toggle("is-locked", !api.owner && b.dataset.tab !== "dashboard");
    });
    hideTip();
    $("#toolBody").innerHTML = !api.owner && tab !== "dashboard" ? viewLocked()
      : { dashboard: viewDashboard, budget: viewBudget, tx: viewTx, year: viewYear }[tab]();
  }
  function changed(redraw) { api.save(); if (redraw) draw(); }
  function setMonth(i) {
    if (i < 0) { D.year = +D.year - 1; i = 11; api.save(); }
    if (i > 11) { D.year = +D.year + 1; i = 0; api.save(); }
    month = i;
    draw();
  }

  /* ---------- Hover / focus tooltip ---------- */
  let tip;
  function showTip(el, x, y) {
    if (!tip) { tip = document.createElement("div"); tip.className = "bp-tip"; tip.setAttribute("role", "tooltip"); document.body.appendChild(tip); }
    tip.innerHTML = el.dataset.tip; // built only from our own formatted numbers and escaped names
    tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const px = x ?? r.left + r.width / 2, py = y ?? r.top;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, px - w / 2)) + "px";
    tip.style.top = Math.max(8, py - h - 12) + scrollY + "px";
  }
  function hideTip() { if (tip) tip.hidden = true; }

  function wire() {
    const body = $("#toolBody");
    document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; draw(); }));
    body.addEventListener("mousemove", (e) => { const el = e.target.closest("[data-tip]"); el ? showTip(el, e.clientX, e.clientY) : hideTip(); });
    body.addEventListener("mouseleave", hideTip);
    body.addEventListener("focusin", (e) => { const el = e.target.closest("[data-tip]"); el ? showTip(el) : hideTip(); });
    body.addEventListener("focusout", hideTip);

    body.addEventListener("input", (e) => {
      if (e.target.id === "txSearch") { txQuery = e.target.value; $("#txList").innerHTML = txList(); }
    });
    body.addEventListener("change", (e) => {
      const el = e.target;
      if (el.id === "bMonth") return setMonth(+el.value);
      if (el.id === "txCat") { txCat = el.value; $("#txList").innerHTML = txList(); return; }
      if (el.id === "bYear") { D.year = +el.value || D.year; return changed(true); }
      if (el.dataset.cat != null) {
        const c = D.cats[+el.dataset.cat], f = el.dataset.f;
        if (f === "n") { const old = c.n; c.n = el.value.trim() || old; if (old) D.tx.forEach((t) => { if (t.c === old) t.c = c.n; }); }   // a new category starts unnamed: leave uncategorised rows alone
        else c[f] = num(el.value);
        return changed(true);
      }
      if (el.dataset.tx != null) {
        const t = D.tx[+el.dataset.tx], f = el.dataset.f;
        t[f] = f === "a" ? num(el.value) : el.value;
        if (f === "a") delete t.in; else if (f === "c") applySign(t);   // a typed amount is kept as typed
        changed(false);
        if (f === "c" || f === "d" || f === "a") $("#txList").innerHTML = txList();
      }
    });
    body.addEventListener("submit", (e) => {
      if (e.target.id !== "quickAdd") return;
      e.preventDefault();
      const f = e.target, a = num(f.a.value);
      if (!a) { f.a.focus(); return; }
      D.tx.push({ d: f.d.value, c: f.c.value, t: f.t.value.trim(), a });
      const [y, m] = f.d.value.split("-").map(Number);
      changed(false);
      if (y === +D.year && m - 1 !== month) { month = m - 1; draw(); return; }
      $("#txList").innerHTML = txList();
      f.t.value = ""; f.a.value = ""; f.t.focus(); // keep date + category for the next one
    });
    body.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.step) setMonth(month + +b.dataset.step);
      else if (b.dataset.month) { month = +b.dataset.month; if (tab === "year") tab = "dashboard"; draw(); }
      else if (b.dataset.filtercat) { txCat = b.dataset.filtercat; txQuery = ""; tab = "tx"; draw(); }
      else if (b.dataset.goto) { tab = b.dataset.goto; draw(); }
      else if (b.id === "allCats") { allCats = !allCats; draw(); }
      else if (b.id === "txClear") { txCat = ""; txQuery = ""; draw(); }
      else if (b.dataset.addcat) {
        D.cats.push({ n: "", g: b.dataset.addcat, a: 0 }); changed(true);
        body.querySelector(`[data-cat="${D.cats.length - 1}"]`)?.focus();
      } else if (b.dataset.delcat) { D.cats.splice(+b.dataset.delcat, 1); changed(true); }
      else if (b.dataset.deltx) { D.tx.splice(+b.dataset.deltx, 1); changed(false); $("#txList").innerHTML = txList(); }
      else if (b.id === "clearEx") { D.tx = D.tx.filter((x) => !/\((example|exemple)\)$/.test(x.t)); changed(true); }
      else if (b.id === "csv") {
        const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const csv = [t("Date,Category,Group,Description,Amount"), ...D.tx.map((t) => [t.d, t.c, groupOf(t.c) || "", t.t, num(t.a)].map(q).join(","))].join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = `NorthRefund_budget_transactions_${D.year}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
      }
    });
  }

  wire();
  // Used by js/budget-import.js (bank CSV import).
  window.NRBudget = {
    get data() { return D; },
    groups: GROUPS,
    add(rows) { rows.forEach(applySign); D.tx.push(...rows); changed(false); },
    show(y, m) { if (y && y !== +D.year) { D.year = y; api.save(); } month = m; txCat = ""; txQuery = ""; tab = "tx"; draw(); },
  };
  window.NRTool.start({ sheet: "budget", example, render(data, a) { D = data; api = a;
    // A new calendar year: open the saved budget on this year (older months stay one click back, nothing is lost).
    const thisYear = new Date().getFullYear();
    if (+D.year < thisYear) { D.year = thisYear; api.save?.(); }
    draw(); } });
})();
