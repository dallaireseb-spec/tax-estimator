/* Paycheque check (paycheque-check.html): one pay stub -> what the April return will look like, and the extra
   tax to ask for per pay. plan() is pure maths (tested in tests.html); the rest only runs on the page. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine;
  const YEARS = { 2026: window.TAX_DATA, 2027: window.TAX_DATA_2027 };
  const DAY = 86400000;

  // Pay dates in the year of this pay: how many up to and including it, and how many after it. date: "YYYY-MM-DD"; freq: pays a year (52, 26, 24 or 12).
  function payCount(date, freq) {
    const [y, m, d] = date.split("-").map(Number);
    if (freq === 12) return { done: m, left: 12 - m };
    if (freq === 24) { const first = d < 16; return { done: 2 * m - (first ? 1 : 0), left: 2 * (12 - m) + (first ? 1 : 0) }; }
    const step = freq === 52 ? 7 : 14, now = Date.UTC(y, m - 1, d);
    return { done: Math.floor((now - Date.UTC(y, 0, 1)) / DAY / step) + 1, left: Math.floor((Date.UTC(y, 11, 31) - now) / DAY / step) };
  }

  /** jobs: [{ freq, pay, tax, ytd, ytdTax, saved, union }] per pay; ytd / ytdTax null = same pay since January. */
  function plan(i) {
    const D = YEARS[+i.date.slice(0, 4)];
    const jobs = i.jobs.map((j) => {
      const n = payCount(i.date, j.freq), known = j.ytd != null;
      const ytd = known ? j.ytd : n.done * j.pay;
      const ytdTax = j.ytdTax != null ? j.ytdTax : j.pay > 0 ? j.tax * ytd / j.pay : 0;
      return { ...j, left: n.left, assumed: !known, income: ytd + n.left * j.pay, ytdTax, toCome: n.left * j.tax, year: j.freq };
    });
    const run = (list, side, rrsp, full) => {
      const inc = (j) => (full ? j.year * j.pay : j.income), sum = (f) => list.reduce((a, j) => a + f(j), 0);
      const share = (k) => sum((j) => (j.pay > 0 ? inc(j) * (j[k] || 0) / j.pay : 0));
      return E.estimateFull({ province: i.province, withheld: sum((j) => (full ? j.year * j.tax : j.ytdTax + j.toCome)),
        income: { employment: sum(inc), selfEmployment: side }, job2: list[1] ? inc(list[1]) : 0,
        deductions: { rrsp: rrsp + share("saved"), unionDues: share("union") }, credits: i.credits }, D);
    };
    const side = i.side || 0, rrsp = i.rrsp || 0, r = run(jobs, side, rrsp), year = run(jobs, side, rrsp, true);
    const left = jobs[0].left, owing = Math.max(0, -r.refund), yearOwing = Math.max(0, -year.refund);
    return {
      D, r, jobs, left, owing,
      income: jobs.reduce((a, j) => a + j.income, 0),
      paid: jobs.reduce((a, j) => a + j.ytdTax, 0), toCome: jobs.reduce((a, j) => a + j.toCome, 0),
      extra: left ? Math.ceil(owing / left) : 0,
      job2Effect: jobs[1] ? r.refund - run([jobs[0]], side, rrsp).refund : 0,
      sideEffect: side ? r.refund - run(jobs, 0, rrsp).refund : 0,
      usualTax: run([jobs[0]], 0, 0, true).incomeTax / jobs[0].year,
      yearOwing, yearExtra: Math.ceil(yearOwing / jobs[0].year),
    };
  }
  window.Paycheque = { plan, payCount };

  const form = document.getElementById("payForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const typed = (id) => { const n = window.NRnum($(id).value); return isNaN(n) ? null : n; };
  const KEEP = "nr-pay", FIELDS = [...form.querySelectorAll("input, select")];

  Object.entries(YEARS[2026].provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC))
    .forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  const now = new Date(), two = (n) => String(n).padStart(2, "0");
  $("payDate").value = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  $("province").value = localStorage.getItem("te-province") || "ON";
  // This tab remembers the numbers (gone when the tab closes), so a reload or the EN/FR switch keeps them.
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP)) || {};
    FIELDS.forEach((f) => { if (f.id in kept) { if (f.type === "checkbox") f.checked = kept[f.id]; else f.value = kept[f.id]; } });
  } catch (e) { /* private mode */ }

  const job = (s) => ({ freq: +$("freq" + s).value, pay: typed("pay" + s) || 0, tax: typed("tax" + s) || 0, ytd: typed("ytd" + s), ytdTax: typed("ytdTax" + s),
    saved: s ? 0 : typed("saved") || 0, union: s ? 0 : typed("union") || 0 });
  const row = (a, b, c = "") => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`;
  const signed = (n) => (n < 0 ? "−" : "+") + money(Math.abs(n));

  // Typing mistakes that would give a confident wrong answer.
  function problem(jobs, date) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !YEARS[+date.slice(0, 4)]) return t("Choose a pay date in 2026 or 2027.");
    if ([...form.querySelectorAll(".money input")].some((el) => el.offsetParent && window.NRnum(el.value) < 0)) return t("Enter amounts without a minus sign.");
    for (const j of jobs) {
      // A yearly salary typed as one pay: over a million a year, or a big pay with almost no tax.
      if (j.pay * j.freq > 1000000 || (j.pay >= 15000 && j.tax < j.pay * 0.1)) return t("That's a lot for one pay. Enter the pay for this pay period only, not for the whole year.");
      if (j.tax >= j.pay) return t("The tax is as much as or more than the pay. Check that the two boxes aren't swapped.");
      if (j.saved + j.union >= j.pay) return t("The amounts taken off are as much as or more than the pay. Enter them for one pay, not for the year.");
      if (j.ytd != null && j.ytd < j.pay * 0.99) return t("The total so far this year is less than this one pay. It should include this pay.");
      if (j.ytdTax != null && j.ytd != null && j.ytdTax >= j.ytd && j.ytd > 0) return t("The tax so far this year is as much as or more than the pay so far. Check that the two boxes aren't swapped.");
      if (j.ytdTax != null && j.ytdTax < j.tax * 0.99) return t("The tax so far this year is less than the tax on this one pay. It should include this pay.");
    }
    return "";
  }

  // Only one of the two can be claimed: ticking one clears the other.
  [["spouse", "single"], ["single", "spouse"]].forEach(([a, b]) => $(a).addEventListener("change", () => { if ($(a).checked) $(b).checked = false; }));

  function render() {
    localStorage.setItem("te-province", $("province").value);
    try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f.id, f.type === "checkbox" ? f.checked : f.value])))); } catch (e) { /* private mode */ }
    const qc = $("province").value === "QC", two2 = $("hasJob2").checked;
    $("job2").hidden = !two2;
    document.querySelectorAll("[data-tax-hint]").forEach((el) => { el.textContent = t(qc ? "federal and Quebec tax added together" : "income tax only, not CPP or EI"); });
    $("spouseBox").hidden = !$("spouse").checked;
    const jobs = [job("")], second = two2 ? job("2") : null, date = $("payDate").value;
    if (second && second.pay > 0) jobs.push(second);
    const minus = jobs[0].pay < 0, half = !!jobs[1] && $("tax2").value.trim() === "";
    const head = $("headline"), ready = minus || (jobs[0].pay > 0 && $("tax").value.trim() !== "" && !half);
    const bad = ready ? problem(jobs, date) : "";
    $("peek").hidden = true;
    ["breakdown", "advice", "fine"].forEach((id) => ($(id).hidden = !ready || !!bad));
    $("payWarn").hidden = !bad; $("payWarn").textContent = bad;
    $("leftNote").textContent = "";
    if (YEARS[+date.slice(0, 4)]) {
      const n = payCount(date, +$("freq").value).left;
      $("leftNote").textContent = n === 0 ? t("This is the last pay of the year.") : n === 1 ? t("1 more pay this year after this one.") : t("{n} more pays this year after this one.", { n });
    }
    if (!ready || bad) {
      head.className = "headline empty";
      head.innerHTML = `<span class="label">${bad ? t("Check your numbers to see your estimate") : t(half && jobs[0].pay > 0 ? "Enter the tax taken off your second job's pay" : "Enter your pay and the tax taken off it")}</span>`;
      return;
    }
    const p = plan({ date, province: $("province").value, jobs, side: typed("side") || 0, rrsp: typed("rrsp") || 0, credits: {
      spouseNet: $("spouse").checked ? typed("spouseNet") || 0 : null, eligibleDependant: $("single").checked,
      age65: $("age65").checked, disability: $("disability").checked, tuition: typed("tuition") || 0 } });
    const { r, D } = p, year = D.year, even = Math.abs(r.refund) < 100;
    head.className = "headline" + (even ? "" : r.refund > 0 ? " refund" : " owing");
    head.innerHTML = `<span class="label">${t(even ? (r.refund >= 0 ? "Right on track for {year}: a refund of only" : "Right on track for {year}: owing only") : r.refund > 0 ? "On track for a {year} refund of about" : "On track to owe for {year}: about", { year })}</span><span class="amount">${money(Math.abs(r.refund))}</span>`;

    // On a phone the answer is far below the boxes: repeat it right under the pay stub.
    $("peek").hidden = false;
    $("peek").textContent = t(r.refund >= 0 ? "Refund of about {amount}. See why" : "You'd owe about {amount}. See why", { amount: money(Math.abs(r.refund)) });
    const plan2 = t(r.pensionLabel), guess = jobs.some((j) => j.ytd == null || j.ytdTax == null);
    let html = row(t("Expected pay for {year}", { year }), money(p.income));
    if (typed("side")) html += row(t("Side income"), money(typed("side")));
    html += row(t("Income tax for the year"), money(r.incomeTax));
    if (r.selfEmployedPension + r.qpipSelf > 0) html += row(t("{plan} on your side income", { plan: plan2 }), money(r.selfEmployedPension + r.qpipSelf));
    html += row(t(guess ? "Tax taken off so far (our guess)" : "Tax taken off so far"), money(p.paid));
    if (p.toCome) html += row(t("Tax still to come off this year"), money(p.toCome));
    if (r.refundable >= 1) html += row(t("Refundable {prov} credits", { prov: t(D.provinces[r.province].name) }), money(r.refundable));
    if (r.overpaid >= 1) html += row(t("{plan} and EI overpaid, which you get back", { plan: plan2 }), money(r.overpaid));
    html += row(t(r.refund >= 0 ? "Estimated refund" : "Estimated balance owing"), money(Math.abs(r.refund)), "total");
    $("breakdown").innerHTML = html;

    const say = [], li = (s) => say.push(`<li>${s}</li>`), form1 = qc ? t("the TD1 and Quebec's TP-1015.3-V") : t("the TD1");
    const gap = p.usualTax - jobs[0].tax;
    if (Math.abs(gap) > Math.max(15, p.usualTax * 0.12)) li(t(gap > 0 ? "<b>Your pay has less tax taken off than usual.</b> For this pay all year, about {usual} is typical, and yours is {tax}. Check the credits you claimed on {form}." : "<b>Your pay has more tax taken off than usual.</b> For this pay all year, about {usual} is typical, and yours is {tax}. Overtime, a bonus or credits you never claimed can explain it.", { usual: money(p.usualTax), tax: money(jobs[0].tax), form: form1 }));
    if (p.job2Effect <= -50) li(t("<b>Your second job adds about {amount} to what you owe.</b> Each employer works out your tax as if it were your only job. On the second job's TD1, check the box for more than one employer and enter 0 on line 13.", { amount: money(-p.job2Effect) }) + (qc ? " " + t("Do the same on Quebec's TP-1015.3-V.") : ""));
    if (p.sideEffect <= -50) li(t("<b>Your side income adds about {amount}.</b> No tax is taken off it, so set that money aside.", { amount: money(-p.sideEffect) }));
    if (!even && p.owing) {
      if (!p.left) li(t("<b>There's no pay left in {year} to fix it.</b> Set aside about {amount} for when you file in spring {next}.", { year, amount: money(p.owing), next: year + 1 }));
      else if (p.extra > jobs[0].pay * 0.2) li(t("<b>It's late to fix this through your pay.</b> It would take {extra} more off each of your {n} remaining pays, so you may prefer to set aside about {amount} for when you file in spring {next}.", { extra: money(p.extra), n: p.left, amount: money(p.owing), next: year + 1 }));
      else li(t("<b>To owe nothing, ask for {extra} more tax off each pay.</b> Give your employer a new form ({form}) and put it in the box for additional tax. That covers your {n} remaining pays.", { extra: money(p.extra), form: form1, n: p.left }));
    }
    if (p.left <= 6 && p.yearOwing >= 100) li(t("<b>For a full year at this pay</b>, you'd be short about {amount}. Asking for {extra} more off each pay from January would cover it.", { amount: money(p.yearOwing), extra: money(p.yearExtra) }));
    if (!even && r.refund > 0) li(t("<b>A refund is your own money coming back.</b> If it's large every year, check that you've claimed your credits on {form}, or ask the CRA to approve less tax on your pay with form T1213.", { form: form1 }));
    if (even) li(t("<b>Nothing to change.</b> Check again if your pay changes or you start a side job."));
    if (two2 && !jobs[1]) li(t("<b>Your second job isn't counted yet.</b> Enter its pay and the tax taken off it."));
    if (guess) li(t("<b>We assumed the same pay and tax since January.</b> If you started later or your pay changed, enter both year-to-date amounts from your stub."));
    $("advice").innerHTML = say.join("");
  }
  $("peek").addEventListener("click", () => document.querySelector(".result").scrollIntoView({ behavior: "instant", block: "start" }));
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  render();
  window.addEventListener("pageshow", render);
})();
