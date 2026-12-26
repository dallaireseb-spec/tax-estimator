/* Freelancer Kit (freelance.html). The numbers come from js/kit-math.js (data layout described there); saving and access from js/tool-kit.js.
   Tabs: overview, income, expenses, car and home, tax time. Bank CSV import: js/budget-import.js, through window.NRBudget below. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", fr = LOC === "fr-CA", K = window.KitMath, { esc } = window.NRTool, num = K.num;
  const $ = (s) => document.querySelector(s);
  const money = (n, c = 0) => { const s = Math.abs(n).toLocaleString(LOC, { minimumFractionDigits: c, maximumFractionDigits: c }), neg = Math.abs(n) >= (c ? 0.005 : 0.5) && n < 0 ? "−" : ""; return fr ? `${neg}${s}\u00a0$` : `${neg}$${s}`; };
  const pct = (x) => Math.round(x * 100) + (fr ? "\u00a0%" : "%");
  const box = (v) => { if (v == null || v === "") return ""; const x = num(v); return x.toLocaleString(LOC, { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 }).replace("−", "-"); };
  const dec = (v) => (fr ? String(v ?? "").replace(".", ",") : String(v ?? ""));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const MON = Array.from({ length: 12 }, (_, i) => cap(new Date(2026, i, 1).toLocaleDateString(LOC, { month: "long" })));
  const MON_S = Array.from({ length: 12 }, (_, i) => cap(new Date(2026, i, 1).toLocaleDateString(LOC, { month: "short" })).replace(/\.$/, ""));
  const day = (d) => d.toLocaleDateString(LOC, { day: "numeric", month: "long", year: "numeric" });
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const ALL = [2026, 2027], today = new Date(), CATS = [...K.LINES, ...K.SPECIAL], SHOW = 150, OTHER = "other";
  let YEARS = ALL;   // the ones this account bought
  const FROM = "2024-01-01", TO = `${ALL[ALL.length - 1]}-12-31`, real = (d) => d >= FROM && d <= TO, shown = (d) => YEARS.includes(+String(d).slice(0, 4));   // older invoices count for the GST/HST check
  const nameOf = (c) => t(CATS.find((x) => x[0] === c)?.[1] || "");

  let D, api, tab = "overview", month = "", query = "", all = false, undo = null;
  const blank = () => ({ year: YEARS.includes(today.getFullYear()) ? today.getFullYear() : YEARS[YEARS.length - 1], inc: [], exp: [], trips: [], sets: {} });
  // A new year starts with what usually stays the same from the year before.
  const newYear = () => { const p = D.sets[D.year - 1]; if (!p) return {}; const h = p.home || {}; return { prov: p.prov, reg: p.reg, taxi: p.taxi, ok: p.ok, home: { area: h.area, total: h.total, time: h.time } }; };
  const sets = () => { const s = D.sets[D.year] || (D.sets[D.year] = newYear()); s.car = s.car || {}; s.home = s.home || {}; s.prov = s.prov || localStorage.getItem("te-province") || "ON"; return s; };

  // Example numbers for visitors: a designer with a part-time job.
  function example() {
    const y = 2026, x = blank(), end = today.getFullYear() === y ? today.getMonth() : 11, d = (m, q) => `${y}-${String(m + 1).padStart(2, "0")}-${q}`;
    x.year = y;
    for (let m = Math.max(0, end - 7); m <= end; m++) {
      x.inc.push({ d: d(m, "05"), w: t("Studio Boreal"), a: 1800, t: "", p: 1 });
      if (m % 2) x.inc.push({ d: d(m, "18"), w: t("Lakeside Cafe"), a: 650 + 50 * m, t: "", p: m < end ? 1 : 0 });
      x.exp.push({ d: d(m, "03"), w: t("Design software"), c: "8811", a: 45.99, t: "", s: "" }, { d: d(m, "12"), w: t("Phone plan"), c: "9220", a: 60, t: "", s: 50 }, { d: d(m, "20"), w: t("Gas"), c: "car", a: 72.4, t: "", s: "" });
      if (m % 3 === 0) x.exp.push({ d: d(m, "14"), w: t("Lunch with a client"), c: "8523", a: 58.3, t: "", s: "" });
      x.trips.push({ d: d(m, "16"), w: t("Client visits"), k: 140 });
    }
    x.sets[y] = { prov: localStorage.getItem("te-province") || "ON", salary: 28000, saved: 2500, car: { total: 9000, other: 1400 }, home: { area: 12, total: 80, other: 9600 } };
    return x;
  }

  /* ---------- pieces ---------- */
  const kpi = (label, value, sub, tone) => `<div class="bp-kpi"><div class="bp-kpi-l">${label}</div><div class="bp-kpi-v"${tone ? ` style="color:var(${tone})"` : ""}>${value}</div><div class="bp-kpi-s">${sub || "&nbsp;"}</div></div>`;
  const row = (a, b, c = "") => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`;
  const yearPick = () => `<select id="kYear" class="fk-year" aria-label="${t("Tax year")}">${YEARS.map((y) => `<option ${y === +D.year ? "selected" : ""}>${y}</option>`).join("")}</select>`;
  // A setting: data-set is its place in sets[year], such as "car.total".
  const field = (key, label, hint, o = {}) => {
    const v = key.split(".").reduce((a, k) => a?.[k], sets()), inp = `<input data-set="${key}" inputmode="decimal" value="${esc(o.money ? box(v) : dec(v))}"${o.ph ? ` placeholder="${o.ph}"` : ""}>`;
    return `<label>${label} <small>${hint || ""}</small>${o.money ? `<div class="money">${inp}</div>` : inp}</label>`;
  };
  const check = (key, label) => `<label class="q"><input type="checkbox" data-set="${key}" ${sets()[key] ? "checked" : ""}> ${label}</label>`;
  const undoBar = () => (undo ? `<p class="fk-undo" role="status">${t("Removed.")} <button type="button" class="link" id="kUndo">${t("Undo")}</button></p>` : "");
  const cell = (label, html, c = "") => `<label class="fk-c ${c}"><span>${label}</span>${html}</label>`;

  function chart() {
    const m = K.months(D, D.year), top = Math.max(1, ...m.map((x) => Math.max(x.inc, x.exp))), h = (v) => Math.max(0, v / top * 100);
    return `<div class="bp-chart" role="img" aria-label="${t("Earned and spent, month by month")}"><div class="bp-cols">${m.map((x, i) => `<div class="bp-col" title="${MON[i]}: ${t("Earned")} ${money(x.inc)}, ${t("Spent")} ${money(x.exp)}">
      <span class="fk-pair"><i class="s-save" style="height:${h(x.inc)}%"></i><i class="s-wants" style="height:${h(x.exp)}%"></i></span><span class="bp-x">${MON_S[i]}</span></div>`).join("")}</div></div>
      <ul class="bp-legend inline"><li><span class="sw s-save"></span>${t("Earned")}</li><li><span class="sw s-wants"></span>${t("Spent")}</li></ul>
      <details class="bp-table"><summary>${t("Show as a table")}</summary><table class="ttable"><thead><tr><th>${t("Month")}</th><th>${t("Earned")}</th><th>${t("Spent")}</th></tr></thead><tbody>${m.map((x, i) => `<tr><td>${MON[i]}</td><td>${money(x.inc, 2)}</td><td>${money(x.exp, 2)}</td></tr>`).join("")}</tbody></table></details>`;
  }

  function dates(P) {
    const y = +D.year, list = [];
    if (P.instalments?.likely) [[2, 15], [5, 15], [8, 15], [11, 15]].forEach(([m, d]) => list.push([new Date(y, m, d), t("Tax instalment, if the government asked you for one")]));
    list.push([new Date(y + 1, 3, 30), t("Pay your {y} tax", { y })], [new Date(y + 1, 5, 15), t("File your {y} tax return", { y })]);
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return list.filter(([d]) => d >= from).sort((a, b) => a[0] - b[0]).slice(0, 4);
  }

  function gstCard(T) {
    const s = sets(), tax = t(s.prov === "QC" ? "GST and QST" : "GST/HST");
    if (s.reg) return `<h3>${t("{tax} this year", { tax })}</h3><dl class="breakdown">${row(t("Charged to your clients"), money(T.charged, 2))}${row(t("Paid on expenses, to claim back"), money(-T.itc, 2))}${row(t(T.gst < 0 ? "The government owes you" : "To send to the government"), money(Math.abs(T.gst), 2), "total")}</dl>
      <p class="muted small">${t("Keep this money apart: it isn't part of your income. If you use the quick method, the amount to send is different.")}</p>`;
    const g = K.gst(D, D.year, today), lim = money(window.Freelance.LIMIT);
    const older = !D.inc.some((x) => +String(x.d).slice(0, 4) < today.getFullYear()) && g.status === "ok" ? `<p class="muted small">${t("Did you bill anything last year? Add those invoices too, so this check is right.")}</p>` : "";
    const say = g.status === "taxi" ? t("<b>Register now.</b> Taxi and ride-share drivers charge {tax} from the first ride.", { tax })
      : g.status === "single" ? t("<b>Register now.</b> You billed more than {limit} in one quarter, so you charge {tax} from the sale that crossed it.", { limit: lim, tax })
      : g.status === "four" ? t(g.passed ? "<b>Register now.</b> You passed {limit} over four quarters. You should charge {tax} from your first sale after {date}." : "<b>Register soon.</b> You passed {limit} over four quarters. You charge {tax} from your first sale after {date}.", { limit: lim, tax, date: day(g.stop) })
      : t("<b>You don't have to register yet.</b> You can bill {a} more this quarter before you pass {limit}.", { a: money(g.room), limit: lim });
    return `<h3>${t("Do you have to register for {tax}?", { tax })}</h3><p>${say}</p>${g.status === "ok" ? `<div class="bp-meter"><i style="width:${Math.min(100, g.sum / window.Freelance.LIMIT * 100)}%"></i></div>` : ""}${older}`;
  }

  /* ---------- tabs ---------- */
  const where = () => t("{p}, {y}", { p: t(window.TAX_DATA.provinces[sets().prov].name), y: D.year });
  function settingsCard() {
    const s = sets(), opts = Object.entries(window.TAX_DATA.provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC)).map(([c, p]) => `<option value="${c}" ${c === s.prov ? "selected" : ""}>${t(p.name)}</option>`).join("");
    return `<details class="bp-card fk-set" id="kSet" ${s.ok || !api.owner ? "" : "open"}><summary>${t("Your situation")} <small id="kWhere">${where()}</small></summary><div class="fields two">
      <label>${t("Province or territory")} <small>${t("where you live on Dec 31")}</small><select data-set="prov">${opts}</select></label>
      ${field("salary", t("Pay from a job"), t("before deductions, for the whole year (optional)"), { money: 1 })}
      ${field("expect", t("Profit you expect this year"), t("optional: empty = we go by your pace so far"), { money: 1 })}
      ${field("saved", t("Already set aside"), t("with any instalments paid (optional)"), { money: 1 })}</div>
      ${check("reg", t("I'm registered for GST/HST (or QST) and claim back the tax on my expenses"))}${check("taxi", t("I drive a taxi or for a ride-share app"))}</details>`;
  }

  const viewOverview = () => `<div class="bp-top"><h3 class="bp-h">${t("Your {y} so far", { y: yearPick() })}</h3></div>${settingsCard()}<div id="kOver">${results()}</div>`;
  function results() {
    const T = K.totals(D, D.year), P = K.plan(D, D.year, today), s = sets(), owed = T.unpaid.reduce((a, x) => a + num(x.a) + num(x.t), 0);
    const parts = [[t("Income tax"), P.parts.tax], [t("{plan}, both halves", { plan: t(P.plan) }), P.parts.pension], [t("Parental insurance (QPIP)"), P.parts.qpip], [t("Quebec health services fund"), P.parts.health]].filter((x) => Math.abs(x[1]) >= 0.5);
    if (P.now) { P.now = parts.reduce((a, x) => a + Math.round(x[1]), 0); P.left = P.now - P.saved; }   // the rows add up on screen
    return `<div class="bp-kpis">${kpi(t("Earned"), money(T.gross), T.unpaid.length ? t("{a} not paid yet", { a: money(owed) }) : "")}${kpi(t("Spent"), money(T.all), t("the part you can deduct"))}
      ${kpi(t("Profit"), money(T.net), t(T.net < 0 ? "nothing for now" : "what you're taxed on"), T.net < 0 ? "--bad" : "")}${kpi(t("Set aside by now"), money(P.now), P.now >= 1 ? t("about {p} of your profit", { p: pct(P.rate) }) : t("nothing for now"))}</div>
      ${T.unsorted ? `<p class="msg err">${t(T.unsorted === 1 ? "{n} expense has no category, so it isn't counted." : "{n} expenses have no category, so they aren't counted.", { n: T.unsorted })} <button type="button" class="link" data-go="expenses">${t("Sort them")}</button></p>` : ""}
      <div class="bp-2"><section class="bp-card"><h3>${t("Tax to have put away")}</h3>
        ${T.net > 0 ? `<dl class="breakdown">${parts.map((x) => row(x[0], money(x[1]))).join("")}${row(t("Total for your profit so far"), money(P.now), "total")}${P.saved ? row(t("Already set aside or paid"), money(P.saved)) + row(t(P.left >= 0 ? "Still to set aside" : "More than you need"), money(Math.abs(P.left)), "total") : ""}</dl>
        <p class="muted small">${t("Based on a profit of {a} for the whole year.", { a: money(P.basis) })} ${num(s.salary) ? t("Tax on your job is assumed to come off your pay.") : ""}</p>` : `<p class="muted">${t(T.net < 0 ? "<b>Your expenses are more than your income.</b> There's no profit to tax." : "Add your income and expenses, and this shows how much to put away.")}</p>`}</section>
      <section class="bp-card">${gstCard(T)}</section></div>
      <div class="bp-2"><section class="bp-card"><h3>${t("Month by month")}</h3>${chart()}</section>
      <section class="bp-card"><h3>${t("Next dates")}</h3><ul class="bp-recent fk-dates">${dates(P).map(([d, w]) => `<li><span>${w}</span><b>${day(d)}</b></li>`).join("")}</ul>
      ${T.unpaid.length ? `<h3 class="bp-sub">${t("Waiting to be paid")}</h3><ul class="bp-recent fk-dates">${T.unpaid.slice().sort((a, b) => String(a.d).localeCompare(b.d)).slice(0, 5).map((x) => `<li><span>${esc(x.w || t("No name"))} · ${esc(x.d)}</span><b>${money(num(x.a) + num(x.t), 2)}</b></li>`).join("")}</ul>` : ""}</section></div>`;
  }

  const pick = (sel) => `<option value="">${t("Pick…")}</option>` + CATS.map(([c, n]) => `<option value="${c}" ${c === sel ? "selected" : ""}>${t(n)}</option>`).join("");
  const LISTS = { income: "inc", expenses: "exp", car: "trips" };
  function found(kind) {
    const q = query.toLowerCase();
    return D[kind].map((x, i) => ({ x, i })).filter(({ x }) => (month === OTHER ? !shown(x.d) : !x.d || (x.d.slice(0, 4) === String(D.year) && (month === "" || +x.d.slice(5, 7) === +month + 1))) && (!q || `${x.w} ${kind === "exp" ? nameOf(x.c) : ""}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.x.d || "9").localeCompare(String(a.x.d || "9")) || b.i - a.i);
  }
  function sums(kind) {
    const l = found(kind).map((o) => o.x), s = sets(), sh = K.shares(D, D.year), add = (f) => l.reduce((a, x) => a + f(x), 0);
    return kind === "inc" ? `<span>${t(l.length === 1 ? "{n} entry" : "{n} entries", { n: l.length })}</span><span>${t("Earned")} <b>${money(add((x) => num(x.a)), 2)}</b></span>${s.reg ? `<span>${t("Tax charged")} <b>${money(add((x) => num(x.t)), 2)}</b></span>` : ""}`
      : `<span>${t(l.length === 1 ? "{n} entry" : "{n} entries", { n: l.length })}</span><span>${t("Paid")} <b>${money(add((x) => num(x.a)), 2)}</b></span>${month === OTHER ? "" : `<span>${t("You can deduct")} <b>${money(add((x) => K.expense(x, s.reg, sh).ded), 2)}</b></span>`}`;
  }
  function list(kind) {
    const f = found(kind), s = sets(), amt = (i, k, v, label, c) => cell(label, `<div class="money"><input data-row="${i}" data-f="${k}" inputmode="decimal" value="${esc(box(v))}"></div>`, c);
    const rows = f.slice(0, all ? 1e9 : SHOW).map(({ x, i }) => `<div class="bp-line fk fk-${kind}${s.reg ? " reg" : ""}">
      ${cell(t("Date"), `<input type="date" data-row="${i}" data-f="d" value="${esc(x.d)}">`, "d")}
      ${cell(t(kind === "inc" ? "Client" : "What"), `<input data-row="${i}" data-f="w" value="${esc(x.w)}">`, "w")}
      ${kind === "exp" ? cell(t("Category"), `<select data-row="${i}" data-f="c"${K.KNOWN.has(x.c) ? "" : ' class="warn"'}>${pick(x.c)}</select>`, "c") : ""}
      ${amt(i, "a", x.a, t("Amount"), "a")}${s.reg ? amt(i, "t", x.t, t("Sales tax"), "t") : ""}
      ${kind === "exp" ? cell(t("Business %"), `<input data-row="${i}" data-f="s" inputmode="decimal" value="${esc(dec(x.s))}" placeholder="100"${["car", "home"].includes(x.c) ? ` disabled title="${t("Set in the Car and home tab")}"` : ""}>`, "s") : `<label class="q fk-p"><input type="checkbox" data-row="${i}" data-f="p" ${x.p ? "checked" : ""}> ${t("Paid")}</label>`}
      <button type="button" class="bp-x-btn" data-del="${i}" aria-label="${t("Remove")}">×</button></div>`).join("");
    return undoBar() + (rows || `<p class="muted bp-empty">${query || month !== "" ? t("No matches.") : t(kind === "inc" ? "No income yet. Add your first invoice or payment above." : "No expenses yet. Add one above or import from your bank.")}</p>`)
      + (f.length > SHOW && !all ? `<p><button type="button" class="btn small" id="kAll">${t("Show all {n}", { n: f.length })}</button></p>` : "");
  }
  function monthOptions(kind) {
    const old = D[kind].filter((x) => !shown(x.d)).length;
    return `<option value="">${t("Whole year")}</option>${MON.map((m, i) => `<option value="${i}" ${String(i) === String(month) ? "selected" : ""}>${m}</option>`).join("")}${old || month === OTHER ? `<option value="${OTHER}" ${month === OTHER ? "selected" : ""}>${t("Other years ({n})", { n: old })}</option>` : ""}`;
  }
  function viewList(kind) {
    const s = sets(), inc = kind === "inc", hasTax = s.reg, last = iso(today).slice(0, 4) === String(D.year) ? iso(today) : `${D.year}-01-01`;
    return `<div class="bp-top"><h3 class="bp-h">${t(inc ? "Income in {y}" : "Expenses in {y}", { y: yearPick() })}</h3><div class="bp-actions"><button type="button" class="btn small" id="importBank">${t("Import from my bank (CSV)")}</button></div></div>
      <p class="muted small">${t(inc ? "Enter what you billed, before sales tax, on the day you billed it. The tax return counts it from that day, even if you're paid later." : hasTax ? "Enter what you paid, tax included, and the GST/HST in it. The tax comes off the expense, because you claim it back." : "Enter what you paid, tax included. Half of meals is counted for you. For things you also use yourself, such as your phone, enter the share for work.")}</p>
      <div id="importPanel"></div>
      <form class="bp-quick fk-add fk-${kind}${hasTax ? " reg" : ""}" data-add="${kind}" autocomplete="off">
        ${cell(t("Date"), `<input type="date" name="d" value="${last}" min="${inc ? FROM : YEARS[0] + "-01-01"}" max="${TO}" required>`, "d")}${cell(t(inc ? "Client" : "What"), `<input name="w" placeholder="${t(inc ? "Client or project" : "What was it?")}">`, "w")}
        ${inc ? "" : cell(t("Category"), `<select name="c" required>${pick("")}</select>`, "c")}${cell(t("Amount"), `<div class="money"><input name="a" inputmode="decimal" required></div>`, "a")}
        ${hasTax ? cell(t("Sales tax"), `<div class="money"><input name="t" inputmode="decimal"></div>`, "t") : ""}${inc ? "" : cell(t("Business %"), `<input name="s" inputmode="decimal" placeholder="100">`, "s")}
        <button type="submit" class="btn primary">${t("Add")}</button></form>
      <div class="bp-filter"><input type="search" id="kSearch" placeholder="${t("Search")}" aria-label="${t("Search")}" value="${esc(query)}"><select id="kMonth" aria-label="${t("Month")}">${monthOptions(kind)}</select></div>
      <p class="bp-totals small" id="kSums">${sums(kind)}</p><div id="kList">${list(kind)}</div>`;
  }

  function carOut() {
    const T = K.totals(D, D.year), sh = T.shares;
    return `<dl class="breakdown">${row(t("Km for work"), Math.round(sh.km).toLocaleString(LOC))}${row(t("Share for work"), pct(sh.car))}${row(t("Car costs, with those in Expenses"), money(T.carCost, 2))}${row(t("You can deduct, parking included"), money(T.car, 2), "total")}</dl>${sh.over ? `<p class="msg err">${t("Your log has more km than the car's total for the year. Check both numbers.")}</p>` : ""}`;
  }
  function homeOut() {
    const T = K.totals(D, D.year);
    return `<dl class="breakdown">${row(t("Share for work"), pct(T.shares.home))}${row(t("Home costs, with those in Expenses"), money(T.homeCost, 2))}${row(t("You can deduct"), money(T.home, 2), "total")}</dl>${T.shares.homeOver ? `<p class="msg err">${t("The work space can't be bigger than the home. Check both sizes.")}</p>` : ""}${T.homeNext > 0 ? `<p class="muted small">${t("{a} is kept for next year: a home office can't create a loss.", { a: money(T.homeNext, 2) })}</p>` : ""}`;
  }
  const trips = () => { const l = D.trips.map((x, i) => ({ x, i })).filter(({ x }) => !x.d || x.d.slice(0, 4) === String(D.year)).sort((a, b) => String(b.x.d).localeCompare(String(a.x.d)) || b.i - a.i);
    return undoBar() + (l.map(({ x, i }) => `<div class="bp-line fk fk-trips">${cell(t("Date"), `<input type="date" data-row="${i}" data-f="d" value="${esc(x.d)}">`, "d")}${cell(t("Where and why"), `<input data-row="${i}" data-f="w" value="${esc(x.w)}">`, "w")}${cell("Km", `<input data-row="${i}" data-f="k" inputmode="decimal" value="${esc(dec(x.k))}">`, "a")}<button type="button" class="bp-x-btn" data-del="${i}" aria-label="${t("Remove")}">×</button></div>`).join("") || `<p class="muted bp-empty">${t("No trips yet.")}</p>`); };
  function viewCar() {
    const left = D.sets[D.year - 1] ? K.totals(D, D.year - 1).homeNext : 0;
    return `<div class="bp-top"><h3 class="bp-h">${t("Car and home in {y}", { y: yearPick() })}</h3></div><div class="bp-2"><section class="bp-card"><h3>${t("Car")}</h3><div class="fields two">
        ${field("car.total", t("Km driven in the year"), t("work and personal together"))}${field("car.other", t("Other car costs"), t("not already in Expenses"), { money: 1 })}</div>
        <p class="muted small">${t("Counts: gas, insurance, registration, repairs, lease and car loan interest. Leases and loans on expensive cars have limits. The price of the car itself isn't a cost here.")}</p><div id="kCar">${carOut()}</div></section>
      <section class="bp-card"><h3>${t("Home office")}</h3><div class="fields two">${field("home.area", t("Size of your work space"), t("square feet or metres"))}${field("home.total", t("Size of your home"), t("same unit"))}
        ${field("home.other", t("Home costs for the year"), t("not already in Expenses"), { money: 1 })}${field("home.time", t("Time used for work, %"), t("100 if it's only for work"), { ph: "100" })}${field("home.carry", t("Left over from last year"), left > 0 ? t("{a} was left in {y}", { a: money(left, 2), y: D.year - 1 }) : t("optional"), { money: 1 })}</div>
        <p class="muted small">${t("Counts: rent, heating, electricity, home insurance, property tax and mortgage interest. It has to be your main place of work, or a space used only for work where you regularly meet clients.")}</p><div id="kHome">${homeOut()}</div></section></div>
      <section class="bp-card"><h3>${t("Km log")}</h3><p class="muted small">${t("One line per work trip. The government can ask to see this log.")}</p>
        <form class="bp-quick fk-add fk-trips" data-add="trips" autocomplete="off">${cell(t("Date"), `<input type="date" name="d" value="${iso(today).slice(0, 4) === String(D.year) ? iso(today) : D.year + "-01-01"}" min="${YEARS[0]}-01-01" max="${TO}" required>`, "d")}${cell(t("Where and why"), `<input name="w" placeholder="${t("Client visit, supplies…")}">`, "w")}${cell("Km", `<input name="k" inputmode="decimal" required>`, "a")}<button type="submit" class="btn primary">${t("Add")}</button></form>
        <div id="kList">${trips()}</div></section>`;
  }

  // T2125 totals: on screen, and the same table on paper (#report, see @media print).
  function summary() {
    const T = K.totals(D, D.year), L = (c, n, v, b) => `<tr${b ? ' class="tot"' : ""}><td>${c}</td><td>${n}</td><td>${money(v, 2)}</td></tr>`;
    return `<table class="ttable fk-t"><thead><tr><th>${t("Line")}</th><th>${t("Form T2125")}</th><th>${t("Amount")}</th></tr></thead><tbody>
      ${L("", t("Sales, commissions or fees, without sales tax"), T.gross, 1)}${T.lines.filter((l) => l.v).map((l) => L(l.c, t(l.name), l.v)).join("")}
      ${T.car ? L("9281", t("Car, work share"), T.car) : ""}${T.cca ? L("9936", t("Write-off of big purchases (CCA)"), T.cca) : ""}
      ${L("", t("Total expenses"), T.spent, 1)}${L("9369", t("Net income before adjustments"), T.before, 1)}${T.home ? L("9945", t("Home office"), T.home) : ""}${L("9946", t("Your net income"), T.net, 1)}</tbody></table>`;
  }
  function viewTax() {
    const T = K.totals(D, D.year), s = sets(), qc = s.prov === "QC", open = +D.year === window.TE_CONFIG.taxYear, notes = [];
    if (T.unsorted) notes.push(t(T.unsorted === 1 ? "{n} expense has no category, so it isn't counted." : "{n} expenses have no category, so they aren't counted.", { n: T.unsorted }));
    if (T.big) notes.push(t("<b>You have {a} of big purchases.</b> They aren't deducted all at once: a part is written off each year (CCA). Enter this year's part below, or ask an accountant.", { a: money(T.big) }));
    if (T.homeNext) notes.push(t("<b>Write down {a} of home office costs</b> for next year's return.", { a: money(T.homeNext, 2) }));
    if (T.unpaid.length) notes.push(t("<b>Unpaid invoices are counted.</b> Income goes on the return for the year you billed it. If a client will never pay, add it to your expenses as a bad debt."));
    if (!T.shares.car && T.carCost) notes.push(t("<b>Your car costs aren't counted</b> until you fill in the km in the Car and home tab."));
    if (!T.shares.home && T.homeCost) notes.push(t("<b>Your home costs aren't counted</b> until you fill in the sizes in the Car and home tab."));
    if (qc) notes.push(t("<b>In Quebec, you also file form TP-80.</b> The totals are similar, but it has its own rules."));
    return `<div class="bp-top"><h3 class="bp-h">${t("Tax time: {y}", { y: yearPick() })}</h3><div class="bp-actions"><button type="button" class="btn small" id="kPrint">${t("Print or save as PDF")}</button><button type="button" class="btn small" id="kCsv">${t("Download everything (CSV)")}</button></div></div>
      ${notes.length ? `<ul class="pay-advice">${notes.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
      <div class="bp-2"><section class="bp-card"><h3>${t("For your tax return")}</h3><div id="kSummary">${summary()}</div></section>
      <section><div class="bp-card"><h3>${t("Big purchases")}</h3><div class="fields">${field("cca", t("Write-off for this year (CCA)"), t("optional, line 9936"), { money: 1 })}</div></div>
        ${s.reg ? `<div class="bp-card">${gstCard(T)}</div>` : ""}
        <div class="bp-card"><h3>${t("See your refund or balance")}</h3><p>${open ? t("Puts your profit of {a} in the full estimator, with your other income and credits.", { a: money(T.net) }) : t("The full estimator covers {y} for now. The {z} version comes later.", { y: window.TE_CONFIG.taxYear, z: D.year })}</p>${open ? `<button type="button" class="btn primary" id="kUse">${t("Use in my tax estimate")}</button>` : ""}</div></section></div>`;
  }

  function viewLocked() {
    const WHAT = { income: ["Track each invoice: client, amount, paid or not", "See who still owes you money", "Bring in deposits from your bank's CSV file"],
      expenses: ["Categories that match the tax form", "Import your bank's CSV file and pick only the work expenses", "Work share for your phone, and half of meals, counted for you"],
      car: ["Km log with the share for work", "Home office share, with the rule that it can't create a loss"], tax: ["Every T2125 line filled in", "Print it, or download everything", "Send your profit to the tax estimate"] }[tab];
    const link = window.TE_CONFIG.stripeLinks?.freelance;
    return `<div class="tool-lock"><h3>${t("This tab comes with the Freelancer Kit")}</h3><ul class="tool-lock-list">${WHAT.map((w) => `<li>${t(w)}</li>`).join("")}</ul>
      <p>${link ? `<a href="#" class="btn primary" data-buy-sheet="freelance">${t("Get the kit")}</a>` : `<b>${t("Coming soon.")}</b>`} <a class="btn" href="freelance-tax-calculator.html">${t("Try the free calculator")}</a></p></div>`;
  }

  /* ---------- drawing and editing ---------- */
  function draw() {
    document.querySelectorAll("[data-tab]").forEach((b) => { b.setAttribute("aria-selected", b.dataset.tab === tab); b.classList.toggle("is-locked", !api.owner && b.dataset.tab !== "overview"); });
    $("#toolBody").innerHTML = !api.owner && tab !== "overview" ? viewLocked() : { overview: viewOverview, income: () => viewList("inc"), expenses: () => viewList("exp"), car: viewCar, tax: viewTax }[tab]();
  }
  const go = (x) => { tab = x; undo = null; query = ""; month = ""; all = false; draw(); };
  const relist = () => { $("#kList").innerHTML = tab === "car" ? trips() : list(LISTS[tab]); refresh(); };
  // Redraw after the click that ended the typing, or the button under the mouse would be replaced before it's let go.
  let down = false;
  const settle = (f) => (down ? window.addEventListener("pointerup", () => setTimeout(f, 0), { once: true }) : setTimeout(f, 0));
  window.addEventListener("pointerdown", () => { down = true; }, true); ["pointerup", "pointercancel"].forEach((x) => window.addEventListener(x, () => { down = false; }, true));
  function refresh() {   // totals only: the box being typed in is left alone
    if ($("#kSums")) $("#kSums").innerHTML = sums(LISTS[tab]);
    if ($("#kOver")) { $("#kOver").innerHTML = results(); $("#kWhere").textContent = where(); }
    if ($("#kCar")) { $("#kCar").innerHTML = carOut(); $("#kHome").innerHTML = homeOut(); }
    if ($("#kSummary")) $("#kSummary").innerHTML = summary();
  }

  function wire() {
    const body = $("#toolBody");
    document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => go(b.dataset.tab)));
    body.addEventListener("input", (e) => { if (e.target.id === "kSearch") { query = e.target.value; undo = null; relist(); } });
    body.addEventListener("change", (e) => {
      const el = e.target;
      if (el.id === "kYear") { D.year = +el.value; month = ""; undo = null; api.save(); return draw(); }
      if (el.id === "kMonth") { month = el.value; undo = null; return relist(); }
      if (el.dataset.set) {
        const s = sets(), keys = el.dataset.set.split("."), last = keys.pop(), o = keys.reduce((a, k) => a[k], s), v = el.value.trim();
        o[last] = el.type === "checkbox" ? (el.checked ? 1 : 0) : el.tagName === "SELECT" ? el.value : v === "" || isNaN(window.NRnum(v)) ? "" : Math.max(0, num(v));
        if (el.type !== "checkbox" && el.tagName !== "SELECT") el.value = el.closest(".money") ? box(o[last]) : dec(o[last]);   // shows what was understood
        if (last === "prov") localStorage.setItem("te-province", el.value);
        api.save();
        s.ok = 1;
        return settle(refresh);
      }
      if (el.dataset.row != null) {
        const kind = LISTS[tab], x = D[kind][+el.dataset.row], f = el.dataset.f; if (!x) return;
        if (f === "p") x.p = el.checked ? 1 : 0;
        else if (["a", "t", "s", "k"].includes(f)) {
          const v = el.value.trim(), n = window.NRnum(v);
          x[f] = v === "" || isNaN(n) ? "" : f === "s" ? Math.min(100, Math.max(0, n)) : f === "k" ? Math.max(0, n) : n;
          el.value = f === "s" || f === "k" ? dec(x[f]) : box(x[f]);
        } else if (f === "d") { if (!real(el.value)) return; x.d = el.value; }   // half-typed or emptied: the old date stays (put back on leaving)
        else x[f] = el.value;
        if (f === "c") { el.classList.toggle("warn", !K.KNOWN.has(x.c)); const s = el.closest(".fk").querySelector('[data-f="s"]'); s.disabled = ["car", "home"].includes(x.c); }
        api.save(); refresh();
      }
    });
    body.addEventListener("focusout", (e) => {
      const el = e.target, x = el.dataset.f === "d" && D[LISTS[tab]]?.[+el.dataset.row]; if (x && el.value !== x.d) el.value = x.d || "";
    });
    body.addEventListener("submit", (e) => {
      const f = e.target, kind = f.dataset.add; e.preventDefault(); if (!kind) return;
      const amt = kind === "trips" ? f.k : f.a, n = window.NRnum(amt.value); if (isNaN(n) || !n || (kind === "trips" && n < 0)) { amt.value = ""; amt.focus(); return; }
      const opt = (k) => { const v = f[k]?.value ?? ""; return v.trim() === "" || isNaN(window.NRnum(v)) ? "" : num(v); };
      D[kind].push(kind === "trips" ? { d: f.d.value, w: f.w.value.trim(), k: n } : kind === "inc" ? { d: f.d.value, w: f.w.value.trim(), a: n, t: opt("t"), p: 1 } : { d: f.d.value, w: f.w.value.trim(), c: f.c.value, a: n, t: opt("t"), s: opt("s") === "" ? "" : Math.min(100, Math.max(0, opt("s"))) });
      undo = null; query = ""; api.save();
      const y = +f.d.value.slice(0, 4), m = +f.d.value.slice(5, 7) - 1;
      if (month !== "" && (month === OTHER || m !== +month)) month = "";
      if ($("#kSearch")) $("#kSearch").value = ""; if ($("#kMonth")) { $("#kMonth").innerHTML = monthOptions(kind); $("#kMonth").value = month; }
      relist();
      if (y !== +D.year) { const p = document.createElement("p"); p.className = "msg ok"; p.textContent = t(YEARS.includes(y) ? "Saved in {y}. Change the year above to see it." : "Saved. To see {y}, pick Other years in the month list. It only counts for the GST/HST check.", { y }); $("#kList").prepend(p); }
      [f.w, f.a, f.t, f.k].forEach((x) => { if (x) x.value = ""; }); f.w.focus();
    });
    body.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const kind = LISTS[tab];
      if (b.dataset.del) { const i = +b.dataset.del; undo = { kind, i, x: D[kind].splice(i, 1)[0] }; api.save(); relist(); $("#kUndo").focus({ preventScroll: true }); }
      else if (b.id === "kUndo" && undo) { D[undo.kind].splice(undo.i, 0, undo.x); undo = null; api.save(); relist(); }
      else if (b.id === "kAll") { all = true; relist(); }
      else if (b.dataset.go) go(b.dataset.go);
      else if (b.id === "kPrint") print_();
      else if (b.id === "kCsv") csv();
      else if (b.id === "kUse") { sessionStorage.setItem("nr-kit-profit", JSON.stringify({ v: K.totals(D, D.year).net, prov: sets().prov })); location.href = "pro.html"; }
    });
  }
  function print_() {
    const T = K.totals(D, D.year), s = sets();
    $("#report").innerHTML = `<h1>${t("Freelance income and expenses, {y}", { y: D.year })}</h1><p>${t(window.TAX_DATA.provinces[s.prov].name)} · ${day(today)}</p>${summary()}
      ${s.reg ? gstCard(T) : ""}<h3>${t("How the shares were worked out")}</h3><p>${t("Car: {a} km for work out of {b} km.", { a: Math.round(T.shares.km).toLocaleString(LOC), b: num(s.car.total).toLocaleString(LOC) })} ${t("Home office: {p} of the home.", { p: pct(T.shares.home) })}</p>
      ${T.homeNext ? `<p>${t("Home office costs to carry to next year: {a}.", { a: money(T.homeNext, 2) })}</p>` : ""}${T.big ? `<p>${t("Big purchases, not deducted above: {a}.", { a: money(T.big, 2) })}</p>` : ""}<p class="muted">${t("Made with NorthRefund from the numbers you entered. An estimate, not tax advice. Keep your receipts for six years.")}</p>`;
    window.print();
  }
  function csv() {
    const sep = fr ? ";" : ",", y = String(D.year), s = sets(), sh = K.shares(D, D.year), N = (v) => (v === "" || v == null ? "" : fr ? String(K.r2(num(v))).replace(".", ",") : K.r2(num(v)));
    const q = (v) => { const x = String(v ?? ""); return `"${(/^[=+@\t]|^-(?![\d.,]+$)/.test(x) ? "'" + x : x).replace(/"/g, '""')}"`; };   // a description can't become a formula
    const line = (...c) => c.map(q).join(sep), of = (k) => D[k].filter((x) => String(x.d).startsWith(y)).sort((a, b) => a.d.localeCompare(b.d));
    const out = [line(...["Type", "Date", "Client or description", "Category", "T2125 line", "Amount", "Sales tax", "Business %", "Deductible", "Paid"].map((x) => t(x))),
      ...of("inc").map((x) => line(t("Income"), x.d, x.w, "", "", N(x.a), N(x.t), "", "", t(x.p ? "Yes" : "No"))),
      ...of("exp").map((x) => line(t("Expense"), x.d, x.w, nameOf(x.c), { car: 9281, park: 9281, home: 9945, cap: 9936 }[x.c] || x.c, N(x.a), N(x.t), x.c === "car" ? N(sh.car * 100) : x.c === "home" ? N(sh.home * 100) : x.s === "" || x.s == null ? 100 : N(x.s), N(K.expense(x, s.reg, sh).ded), "")),
      ...of("trips").map((x) => line(t("Trip"), x.d, x.w, "Km", "", N(x.k), "", "", "", ""))];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + out.join("\r\n")], { type: "text/csv" })); a.download = `NorthRefund_freelance_${y}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // What js/budget-import.js needs to know about this tool.
  const IN = t("Income"), code = Object.fromEntries(CATS.map(([c, n]) => [t(n), c]));
  window.NRBudget = {
    get data() { return { cats: [{ n: IN }, ...CATS.map(([, n]) => ({ n: t(n) }))], tx: [...D.inc.map((x) => ({ d: x.d, t: x.w, a: x.a })), ...D.exp.map((x) => ({ d: x.d, t: x.w, a: x.a }))] }; },
    inCat: IN, already: t("(already in your kit)"),
    get note() { return t("A bank file has personal spending in it too, so only the lines that look like work are ticked. Tick the others you need.") + (sets().reg ? ` <b>${t("Bank amounts include sales tax. After adding, enter each deposit without its tax, and type the tax in its own box.")}</b>` : ""); },
    keep: (p) => (p.isIn ? p.d >= FROM : shown(p.d)) && real(p.d) && !!p.c && p.c !== t("Phone and utilities") && (!p.isIn || /stripe|paypal|square|e-?transfer|virement|interac|invoice|facture|upwork|fiverr|etsy|shopify/i.test(p.t)),
    rules: [[/facebook|meta ads|google ?ads|adwords|vistaprint|canva|linkedin/i, ["Advertising"]], [/adobe|microsoft|figma|github|dropbox|zoom|notion|openai|godaddy|namecheap|staples|bureau en gros/i, ["Supplies"]],
      [/canada post|postes canada|purolator|fedex|\bups\b|canpar/i, ["Delivery and shipping"]], [/account(ant|ing)|comptab|notar|avocat|lawyer|legal/i, ["Professional fees"]],
      [/service charge|monthly fee|frais mensuel|frais de service|stripe fee|paypal fee/i, ["Interest and bank fees"]], [/indigo park|impark|green ?p|parking|stationnement/i, ["Business parking"]]],
    add(rows) { rows.forEach((x) => { const c = code[x.c] || ""; if (x.c === IN) D.inc.push({ d: x.d, w: x.t, a: x.in ? x.a : -x.a, t: "", p: 1 }); else D.exp.push({ d: x.d, w: x.t, c, a: x.in ? -x.a : x.a, t: "", s: "" }); }); api.save(); },
    show(y) { if (YEARS.includes(y)) D.year = y; month = YEARS.includes(y) ? "" : OTHER; query = ""; undo = null; draw(); },
  };

  wire();
  window.NRTool.start({ sheet: "freelance", example, blank, files: false, merge: true,
    years(list) { const y = ALL.filter((x) => list?.includes(x)); YEARS = y.length ? y : ALL; },
    banner: (A) => t(window.TE_CONFIG.stripeLinks?.freelance ? "<b>Preview with example numbers.</b> <a href=\"#\" data-buy-sheet=\"freelance\">Get the Freelancer Kit</a> to use your own, or <a href=\"freelance-features.html\">see everything it does</a>." : "<b>Preview with example numbers.</b> The Freelancer Kit isn't on sale yet. The <a href=\"freelance-tax-calculator.html\">free calculator</a> works today."),
    render(data, a) { D = Object.assign(blank(), data); Object.assign(data, D); D = data; api = a; if (!YEARS.includes(+D.year)) D.year = blank().year; draw(); } });
})();
