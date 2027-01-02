(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const YEARS = { 2026: window.TAX_DATA, 2027: window.TAX_DATA_2027 }, E = window.TaxEngine;
  let D = YEARS[2026];   // 2026 = the return people file next; the switch changes it
  const $ = (id) => document.getElementById(id);
  const money = (n, cents = false) => n.toLocaleString(LOC, {
    style: "currency", currency: "CAD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0,
  });
  const pct = (n) => (n * 100).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (LOC === "fr-CA" ? " %" : "%");
  const num = (el) => (window.NRnum ? window.NRnum(el.value) : parseFloat(el.value.replace(/[^0-9.\-]/g, ""))) || 0;

  // Province list, remembering the last choice.
  const sel = $("province");
  Object.entries(D.provinces)
    .sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC))
    .forEach(([code, p]) => sel.add(new Option(t(p.name), code)));
  // Province pages link here with #prov=ON (after "#" so Google does not see a new page each time; older links use "?").
  const link = new URLSearchParams(/[#&](prov|income|year)=/.test(location.hash) ? location.hash.slice(1) : location.search);
  const fromLink = link.get("prov");
  sel.value = (fromLink && D.provinces[fromLink.toUpperCase()]) ? fromLink.toUpperCase() : (localStorage.getItem("te-province") || "ON");
  // Salary pages also pass income=60000 to prefill the T4 income box.
  const incomeLink = Number(link.get("income"));
  // This tab remembers the numbers (sessionStorage, gone when the tab closes), so a reload or the EN/FR switch keeps them.
  const T4 = ["income", "withheld", "rpp", "rrsp"], KEEP = "nr-t4";
  let kept = {};
  try { kept = JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch (e) { /* private mode */ }
  if (incomeLink > 0 && incomeLink < 10000000) kept = { income: Math.round(incomeLink) };
  T4.forEach((id) => { if (kept[id]) $(id).value = Number(kept[id]).toLocaleString(LOC, { maximumFractionDigits: 2 }); });

  $("more").open = kept.rpp > 0 || kept.rrsp > 0;   // never hide a number that counts

  // Tax year switch. The bracket pages link here with #year=2027.
  const yearBtns = [...document.querySelectorAll("#yearSeg button")], KEEPYEAR = "nr-year";
  function setYear(y) {
    D = YEARS[y] || YEARS[2026];
    yearBtns.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.year === D.year)));
    try { sessionStorage.setItem(KEEPYEAR, D.year); } catch (e) { /* private mode */ }
  }
  const linkYear = link.get("year");
  let keptYear = null;
  try { keptYear = sessionStorage.getItem(KEEPYEAR); } catch (e) { /* private mode */ }
  setYear(+(linkYear || keptYear || 2026));
  // The link's values are in the boxes now. Drop them from the address so a reload keeps what the visitor typed since.
  if (fromLink || incomeLink || linkYear) history.replaceState(null, "", location.pathname);
  yearBtns.forEach((b) => b.addEventListener("click", () => { setYear(+b.dataset.year); render(); }));

  // 2027 only: what the new rates change for the same pay, compared with 2026.
  function compareYears(input) {
    const box = $("yearCompare");
    box.hidden = !(input && D.year === 2027);
    if (box.hidden) return;
    const diff = Math.round(E.estimate(input, D).takeHome - E.estimate(input, YEARS[2026]).takeHome);
    box.textContent = Math.abs(diff) < 1 ? t("Same pay as in 2026: your take-home stays about the same.")
      : t(diff > 0 ? "Same pay as in 2026: you'd keep about {amount} more in 2027." : "Same pay as in 2026: you'd keep about {amount} less in 2027.", { amount: money(Math.abs(diff)) });
  }

  function row(label, value, cls = "") {
    return `<dt class="${cls}">${label}</dt><dd class="${cls}">${value}</dd>`;
  }

  function render() {
    localStorage.setItem("te-province", sel.value);
    const ahead = D.year === 2027;
    $("yearNote").hidden = !ahead;
    $("provHint").textContent = t(ahead ? "where you'll live on Dec 31, 2027" : "where you lived on Dec 31");
    $("incomeHint").textContent = t(ahead ? "(your expected 2027 pay)" : "(whole year, T4 box 14)");
    $("withheldHint").textContent = t(ahead ? "(for all of 2027, if you know it)" : sel.value === "QC" ? "(T4 box 22 + RL-1 box E)" : "(T4 box 22)");
    $("rppHint").textContent = t(ahead ? "(optional, your part for the whole year)" : "(optional, T4 box 20)");
    const income = num($("income"));
    const input = { province: sel.value, income, withheld: num($("withheld")), rrsp: num($("rrsp")), rpp: num($("rpp")) };
    try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(T4.map((id) => [id, num($(id))])))); } catch (e) { /* private mode */ }
    const check = income > 0 ? window.UI.checkNumbers(income, input.withheld, input.rrsp, input.rpp) : null;
    const show = income > 0 && !check?.stop;
    const hasWithheld = $("withheld").value.trim() !== "" && !isNaN(window.NRnum($("withheld").value));   // a typed 0 counts
    const r = show ? E.estimate(input, D) : null;
    ["breakdown", "rates", "rrspBox", "moneyChart"].forEach((id) => ($(id).hidden = !show));
    const head = $("headline");
    window.UI.warn(head, check || (r && window.UI.quebecCheck(r, input.withheld)));
    compareYears(show ? input : null);
    window.ShowMath.show($("mathBox"), r, D, hasWithheld);
    $("resultNote").hidden = !show;
    if (!show) {
      if (check) return;
      head.className = "headline empty";
      head.innerHTML = `<span class="label">${t("Enter your income to see your estimate")}</span>`;
      return;
    }

    // Two things people miss: this is a yearly total, and low earners get more back than the refund line shows.
    const notes = [];
    if (!hasWithheld) notes.push(t("This is your total tax for the year, not a bill. Enter the income tax already deducted from your pay to see your refund."));
    const cwb = D.cwb ? E.benefits({ province: sel.value, netIncome: r.netIncome, spouseNetIncome: null, workingIncome: income }, D).cwb : 0;
    if (cwb >= 50) notes.push(t("With this income you could also get up to about {amount} from the Canada Workers Benefit when you file, if you're single without children. It isn't counted here.", { amount: money(cwb) }));
    $("resultNote").textContent = notes.join(" ");
    $("resultNote").hidden = !notes.length;
    if (!hasWithheld) {
      head.className = "headline";
      head.innerHTML = `<span class="label">${t("Estimated income tax for {year}", { year: D.year })}</span><span class="amount">${money(r.incomeTax)}</span>`;
    } else if (r.refund >= 0) {
      head.className = "headline refund";
      head.innerHTML = `<span class="label">${t("Estimated refund")}</span><span class="amount">${money(r.refund)}</span>`;
    } else {
      head.className = "headline owing";
      head.innerHTML = `<span class="label">${t("Estimated balance owing")}</span><span class="amount">${money(-r.refund)}</span>`;
    }

    let html = row(t("Employment income"), money(r.income));
    if (r.rpp) html += row(t("Workplace pension deduction"), "−" + money(r.rpp));
    if (r.rrsp) html += row(t("RRSP deduction"), "−" + money(r.rrsp));
    html += row(t("Federal tax"), money(r.federalTax, true));
    if (r.quebecAbatement) html += row(t("after Quebec abatement"), "−" + money(r.quebecAbatement, true), "sub");
    html += row(t("{prov} tax", { prov: t(D.provinces[r.province].name) }), money(r.provincialTax, true));
    if (r.ontarioSurtax) html += row(t("includes Ontario surtax"), money(r.ontarioSurtax, true), "sub");
    if (r.healthPremium) html += row(t("includes Ontario Health Premium"), money(r.healthPremium, true), "sub");
    if (r.provincialReduction) html += row(t("after low-income tax reduction"), "−" + money(r.provincialReduction, true), "sub");
    html += row(t("Total income tax"), money(r.incomeTax, true), "total");
    if (r.provincialCredits >= 0.005) html += row(t("Refundable {prov} credits", { prov: t(D.provinces[r.province].name) }), "−" + money(r.provincialCredits, true));
    if (hasWithheld) html += row(t("Tax already deducted"), money(r.withheld, true));
    html += row(t("{plan} contributions", { plan: t(r.pensionLabel) }), money(r.pension, true));
    html += row(t("EI premiums"), money(r.ei, true));
    if (r.qpip) html += row(t("QPIP premiums"), money(r.qpip, true));
    if (r.payrollTax) html += row(t("Territorial payroll tax (2% of pay)"), money(r.payrollTax, true));
    if (r.rpp) html += row(t("Put in your workplace pension"), money(r.rpp));
    if (r.rrsp) html += row(t("Put in your RRSP"), money(r.rrsp));
    html += row(t("Take-home pay (year)"), money(r.takeHome), "total");
    $("breakdown").innerHTML = html;
    window.UI.moneyBar($("moneyChart"), t("Where your {amount} goes", { amount: money(r.income) }), [
      { label: t("Take-home"), value: r.takeHome },
      { label: t("Federal tax"), value: r.federalTax },
      { label: t("{prov} tax", { prov: t(D.provinces[r.province].name) }), value: r.provincialTax },
      { label: t(r.pensionLabel), value: r.pension },
      { label: t("EI"), value: r.ei },
      r.payrollTax ? { label: t("Payroll tax"), value: r.payrollTax } : { label: t("QPIP"), value: r.qpip },   // never both
      { label: t("Workplace pension"), value: r.rpp },
      { label: t("RRSP"), value: r.rrsp },
    ]);

    $("avgRate").textContent = pct(r.averageRate);
    $("margRate").textContent = pct(r.marginalRate);
    updateRrsp(input);
  }

  let wanted = +$("rrspSlider").value;   // only the visitor's own move changes it
  function updateRrsp(input) {
    const slider = $("rrspSlider");
    const room = Math.max(0, input.income - input.rpp - input.rrsp);
    slider.max = Math.max(500, Math.min(35000, Math.round(room / 500) * 500));
    slider.value = Math.min(wanted, +slider.max);
    const amt = +slider.value;
    $("rrspAmt").textContent = money(amt);
    $("rrspSave").textContent = money(E.rrspSavings({ ...input, rrsp: undefined }, input.rrsp + amt, D) - E.rrspSavings(input, input.rrsp, D));
  }

  ["province", ...T4].forEach((id) => $(id).addEventListener("input", render));
  $("rrspSlider").addEventListener("input", () => { wanted = +$("rrspSlider").value; render(); });
  render();
  // Browsers can put old values back into the boxes after this script has run: work the result out again.
  window.addEventListener("pageshow", render);
})();
