/* Freelance tax page (freelance-tax-calculator.html): what to set aside from self-employment income, and whether it's time
   to register for GST/HST. setAside(), healthFund() and gstCheck() are pure (tested in tests.html); the rest only runs on the page. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine;
  const YEARS = { 2026: window.TAX_DATA, 2027: window.TAX_DATA_2027 };
  const LIMIT = 30000;   // small supplier limit, same since 1991 (canada.ca, memorandum 2-2, June 2026)

  // Quebec health services fund, individuals: 2026 amounts (Finances Québec, bulletin 2025-8, page 10). Employment income doesn't count.
  // RECHECK EACH YEAR: 2027 still uses the 2026 thresholds.
  const HSF = { from: 18500, first: 150, second: 64355, max: 1000 };
  const healthFund = (net) => (net <= HSF.second ? Math.max(0, Math.min(HSF.first, (net - HSF.from) * 0.01)) : Math.min(HSF.max, HSF.first + (net - HSF.second) * 0.01));

  /** What the freelance profit adds to the April bill, on top of a job whose own tax is assumed to come off its pay. */
  function setAside(i) {
    const D = YEARS[i.year], profit = i.income - i.expenses, salary = i.salary || 0, qc = i.province === "QC";
    const run = (se, withheld) => E.estimateFull({ province: i.province, withheld, income: { employment: salary, selfEmployment: se } }, D);
    const job = run(0, 0), r = run(profit, job.incomeTax);
    // The health fund counts business income after the deductible part of QPP and QPIP (within $1 of Revenu Québec's own 2025 table).
    const c = r.math.c, tax = r.incomeTax - job.incomeTax, health = qc ? healthFund(profit - c.se.enhanced - c.qpipSelf * D.qpip.selfDeductible) : 0;
    const total = Math.round((tax + r.selfEmployedPension + r.qpipSelf + health) * 100) / 100;
    return { profit, tax, pension: r.selfEmployedPension, qpip: r.qpipSelf, health, total, plan: r.pensionLabel,
      rate: i.income > 0 ? Math.max(0, total / i.income) : 0, instalments: E.instalments(r, D) };
  }

  // The calendar quarter of a date and the four before it, oldest first: { y, q } with q from 0 to 3.
  function quarters(date) {
    const n = date.getFullYear() * 4 + Math.floor(date.getMonth() / 3);
    return [4, 3, 2, 1, 0].map((k) => ({ y: Math.floor((n - k) / 4), q: (n - k) % 4 }));
  }
  // Last day of the month after a quarter ends.
  const stopDate = (x) => new Date(x.y, x.q * 3 + 4, 0);

  /**
   * Small supplier test. sales: taxable sales of the four finished quarters (oldest first) and of the current one so far.
   * status: "taxi" (from day one), "single" (one quarter over the limit: from the sale that crossed it), "four" (over it across four
   * quarters: from the first sale after `stop`), "ok" (room = what can still be sold before crossing it). `at` = index of that quarter.
   */
  function gstCheck(sales, date, taxi) {
    if (taxi) return { status: "taxi" };
    const qs = quarters(date);
    let four = null;
    for (let k = 0; k < 5; k++) {
      // Crossing it inside one quarter counts at once, unless the four-quarter rule already ended the exemption before that quarter.
      if (sales[k] > LIMIT && !(four && four.stop < new Date(qs[k].y, qs[k].q * 3, 1))) return { status: "single", at: k, quarter: qs[k], also: four && four.stop };
      const sum = sales.slice(Math.max(0, k - 3), k + 1).reduce((a, b) => a + b, 0);
      if (!four && sum > LIMIT) four = { status: "four", at: k, quarter: qs[k], stop: stopDate(qs[k]), sum };
    }
    if (four) return { ...four, passed: date >= new Date(four.stop.getFullYear(), four.stop.getMonth() + 1, 1) };
    const sum = sales.slice(1).reduce((a, b) => a + b, 0);
    return { status: "ok", sum, room: LIMIT - sum };
  }
  window.Freelance = { setAside, healthFund, gstCheck, quarters, LIMIT };

  const form = document.getElementById("freeForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id), KEEP = "nr-freelance";
  const FIELDS = [...document.querySelectorAll("#freeForm input, #freeForm select, #gstForm input")];
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const pct = (n) => n + (LOC === "fr-CA" ? "\u00a0%" : "%");
  const val = (id) => { const n = window.NRnum($(id).value); return isNaN(n) ? 0 : n; };
  const day = (d) => d.toLocaleDateString(LOC, { day: "numeric", month: "long", year: "numeric" });
  const month = (y, m) => new Date(y, m, 1).toLocaleDateString(LOC, { month: "long" });
  const quarterName = (x) => t("{a} to {b} {year}", { a: month(x.y, x.q * 3), b: month(x.y, x.q * 3 + 2), year: x.y });
  const row = (a, b, c = "") => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`;
  const today = new Date(), QS = quarters(today);

  Object.entries(YEARS[2026].provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC))
    .forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  $("province").value = localStorage.getItem("te-province") || "ON";
  $("year").value = YEARS[today.getFullYear()] ? today.getFullYear() : 2027;
  QS.forEach((x, k) => { $("q" + k + "Name").textContent = quarterName(x); });
  // This tab remembers the numbers (gone when the tab closes), so a reload or the EN/FR switch keeps them.
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP)) || {};
    FIELDS.forEach((f) => { if (f.id in kept) { if (f.type === "checkbox") f.checked = kept[f.id]; else f.value = kept[f.id]; } });
  } catch (e) { /* private mode */ }

  const minus = (box) => [...box.querySelectorAll(".money input")].some((el) => window.NRnum(el.value) < 0);
  const list = (el, items) => { el.hidden = !items.length; el.innerHTML = items.map((s) => `<li>${s}</li>`).join(""); };
  const empty = (head, text) => { head.className = "headline empty"; head.innerHTML = `<span class="label">${text}</span>`; };
  const warn = (el, text) => { el.hidden = !text; el.textContent = text; };

  function renderTax(qc) {
    const income = val("income"), year = +$("year").value, bad = minus(form), ready = income > 0 && !bad;
    warn($("freeWarn"), bad ? t("Enter amounts without a minus sign.") : "");
    ["breakdown", "advice", "fine"].forEach((id) => ($(id).hidden = !ready));
    $("peek").hidden = !ready;
    const head = $("headline");
    if (!ready) return empty(head, t(bad ? "Check your numbers to see your estimate" : "Enter your freelance income"));
    const i = { year, province: $("province").value, income, expenses: val("expenses"), salary: val("salary") }, r = setAside(i), saved = val("saved");
    const exact = r.total;
    r.total = [r.tax, r.pension, r.qpip, r.health].reduce((a, b) => a + Math.round(b), 0);   // so the rows add up on screen
    const plan = t(r.plan), rate = Math.ceil(r.rate * 100 - 1e-9), left = r.total - saved, none = r.total < 1;
    head.className = "headline" + (none ? "" : " owing");
    head.innerHTML = none ? `<span class="label">${t("Nothing to set aside for {year}", { year })}</span><span class="amount">${money(0)}</span>`
      : `<span class="label">${t("Set aside for {year}: about", { year })}</span><span class="amount">${money(r.total)}</span>`;
    $("peek").textContent = none ? t("Nothing to set aside. See why") : t("Set aside about {rate} of what you're paid. See why", { rate: pct(rate) });

    let h = row(t("Freelance profit, after expenses"), money(r.profit));
    h += row(t("Income tax it adds"), money(r.tax));
    if (r.pension) h += row(t("{plan}, your part and the employer's part", { plan }), money(r.pension));
    if (r.qpip) h += row(t("Parental insurance (QPIP)"), money(r.qpip));
    if (r.health >= 0.5) h += row(t("Quebec health services fund"), money(r.health));
    h += row(t("Total to set aside"), money(Math.max(0, r.total)), "total");
    if (saved && !none) h += row(t("Already set aside or paid"), money(saved)) + row(t(left >= 0 ? "Still to set aside" : "More than you need"), money(Math.abs(left)), "total");
    $("breakdown").innerHTML = h;

    const say = [];
    if (r.profit < 0) say.push(r.tax <= -1 ? t("<b>Your expenses are more than your income.</b> A real business loss could take about {a} off the tax on your job.", { a: money(-r.tax) }) : t("<b>Your expenses are more than your income.</b> There's no profit to tax."));
    else if (none) say.push(t("<b>At this income you'd owe nothing.</b> Check again if you earn more: tax and {plan} start quickly once you pass their limits.", { plan }));
    else {
      say.push(t("<b>Move {rate} of every payment to a separate account</b>, the day it arrives. On a {a} invoice, that's {b}.", { rate: pct(rate), a: money(1000), b: money(rate * 10) }));
      const more = setAside({ ...i, income: income + 1000 }).total - exact;
      say.push(t("<b>Your next {a} of profit adds about {b}.</b> If you end up earning more than you entered, set aside that share of the extra.", { a: money(1000), b: money(more) }));
    }
    if (!none) say.push(year === 2026 ? t("<b>Pay by April 30, 2027.</b> You have until June 15 to file, but interest on what you owe starts after April 30.") : t("<b>Pay by the end of April 2028.</b> You get until mid-June to file, but interest on what you owe starts right after the payment date."));
    if (r.instalments.likely) say.push(t("<b>You may be asked to pay in four instalments.</b> That happens when you owe more than {a} this year and in one of the two years before. The government sends a reminder.", { a: money(r.instalments.threshold) }));
    if (i.salary) say.push(t("<b>We assume your job takes the right tax off your pay.</b> The <a href=\"paycheque-check.html\">paycheque check</a> tells you if it does."));
    if (qc && r.profit > 0) say.push(t("<b>Covered by Quebec's public drug plan?</b> Its premium is paid with your return too, and isn't counted here."));
    list($("advice"), say);
  }

  function renderGst(qc) {
    const code = $("province").value, box = $("gstForm"), taxi = $("taxi").checked, bad = minus(box);
    const sales = [0, 1, 2, 3, 4].map((k) => val("q" + k)), any = taxi || sales.some((x) => x > 0), ready = any && !bad;
    const tax = t(qc ? "GST and QST" : "GST/HST"), head = $("gstHead"), say = [];
    warn($("gstWarn"), bad ? t("Enter amounts without a minus sign.") : "");
    if (!ready) { list($("gstAdvice"), []); return empty(head, t(bad ? "Check your numbers to see your estimate" : "Enter what you billed in each quarter")); }
    const g = gstCheck(sales, today, taxi), must = g.status !== "ok";
    const show = (label, amount) => { head.className = "headline" + (must ? " owing" : " refund"); head.innerHTML = `<span class="label">${label}</span><span class="amount small">${amount}</span>`; };
    if (g.status === "taxi") {
      show(t("Taxi and ride-share drivers"), t("Register now"));
      say.push(t("<b>The {limit} limit doesn't cover rides.</b> You register and charge {tax} from your first ride.", { limit: money(LIMIT), tax }));
    } else if (g.status === "single") {
      show(t("You passed {limit} in one quarter", { limit: money(LIMIT) }), t("Register now"));
      say.push(t("<b>You charge {tax} from the sale that took you over {limit}</b> in {quarter}, that sale included.", { tax, limit: money(LIMIT), quarter: quarterName(g.quarter) }));
      if (g.also) say.push(t("<b>Or from your first sale after {date}</b>, if that came first: your last four quarters had already passed the limit.", { date: day(g.also) }));
    } else if (g.status === "four") {
      show(t("You passed {limit} over four quarters", { limit: money(LIMIT) }), g.passed ? t("Register now") : t("Register soon"));
      say.push(t(g.passed ? "<b>Your exemption ended on {date}.</b> You should charge {tax} from your first sale after that day." : "<b>Your exemption ends on {date}.</b> You charge {tax} from your first sale after that day.", { date: day(g.stop), tax }));
      if (!g.passed) say.push(t("<b>If you bill more than {limit} in a single quarter before then</b>, it starts right away, with the sale that crosses the limit.", { limit: money(LIMIT) }));
    } else {
      show(t("You don't have to register yet. Room left this quarter:"), money(g.room));
      say.push(t("<b>You've billed {a} over the last four quarters</b>, this one included. You have to register once that passes {limit}.", { a: money(g.sum), limit: money(LIMIT) }));
      if (g.room < 6000) say.push(t("<b>You're close.</b> Check again before you send a big invoice."));
      say.push(t("<b>You can register early if you want to.</b> You'd charge {tax} and claim back the {tax} you pay on business expenses.", { tax }));
    }
    if (must) {
      say.push(t("<b>You have 29 days to register</b> once you have to start charging. Past that date? Register as soon as you can: you still owe the tax you should have charged."));
      say.push(qc ? t("<b>In Quebec, one registration covers both.</b> You register with <a href=\"https://www.revenuquebec.ca/en/businesses/consumption-taxes/gsthst-and-qst/registering-for-the-gst-and-qst/\" rel=\"noopener\">Revenu Québec</a>.") : t("<b>You register online</b>, through your <a href=\"https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/when-register-charge.html\" rel=\"noopener\">CRA account</a>."));
      say.push(t("<b>The {tax} money you collect isn't yours.</b> Keep it apart from the amount above.", { tax }));
    }
    if (["BC", "MB", "SK"].includes(code)) say.push(t("<b>Your province also has its own sales tax (PST)</b>, with its own rules on who has to charge it."));
    list($("gstAdvice"), say);
  }

  function render() {
    localStorage.setItem("te-province", $("province").value);
    try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f.id, f.type === "checkbox" ? f.checked : f.value])))); } catch (e) { /* private mode */ }
    const qc = $("province").value === "QC";
    renderTax(qc); renderGst(qc);
  }
  $("peek").addEventListener("click", () => $("taxResult").scrollIntoView({ behavior: "instant", block: "start" }));
  [form, $("gstForm")].forEach((f) => { f.addEventListener("submit", (e) => e.preventDefault()); f.addEventListener("input", render); f.addEventListener("change", render); });
  render();
  window.addEventListener("pageshow", render);
})();
