/* Is my raise worth it? (raise-calculator.html): a raise -> what the household keeps after income tax, CPP/EI and federal benefits.
   work() is pure maths (tested in tests.html); the rest only runs on the page. 2027 tax rules. Benefits use the latest published
   amounts (2026 income), because the ones based on 2027 income aren't out yet. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine, D = window.TAX_DATA_2027, BEN = window.TAX_DATA;

  /** One household at one salary. partner: their income, or null if single. rate: share of pay that goes to a workplace pension. */
  function at({ province, partner, kidsUnder6 = 0, kids6to17 = 0, rate = 0 }, salary) {
    const kids = { kidsUnder6, kids6to17 }, one = (n, rpp = 0) => ({ province, income: { employment: n }, deductions: { rpp } }), saved = salary * rate;
    const contrib = (r) => r.pension + r.ei + r.qpip + r.payrollTax;
    if (partner == null) {
      const r = E.estimateFull({ ...one(salary, saved), ...kids, credits: { eligibleDependant: kidsUnder6 + kids6to17 > 0 } }, D);
      const b = E.benefits({ province, netIncome: r.netIncome, spouseNetIncome: null, workingIncome: salary, ...kids }, BEN);
      return { tax: r.incomeTax - r.refundable, contrib: contrib(r), ben: b.total, ccb: b.ccb };
    }
    const c = E.couple(province, one(salary, saved), one(partner), kids, D);
    const b = E.benefits({ province, netIncome: c.a.netIncome, spouseNetIncome: c.b.netIncome, workingIncome: salary + partner,
      lowerWorkingIncome: Math.min(salary, partner), lowerNetIncome: salary < partner ? c.a.netIncome : c.b.netIncome, ...kids }, BEN);
    return { tax: c.a.incomeTax + c.b.incomeTax - c.a.refundable - c.b.refundable, contrib: contrib(c.a) + contrib(c.b), ben: b.total, ccb: b.ccb };
  }
  /** What the raise changes over a full year. inPay: more on the pay stubs, by payroll rules (family claims are settled on the return); keep: after benefits too. */
  function work(i) {
    const a = at(i, i.salary), b = at(i, i.salary + i.raise), tax = b.tax - a.tax, contrib = b.contrib - a.contrib, ben = b.ben - a.ben;
    const rpp = i.raise * (i.rate || 0), stub = (n) => E.payrollYear(i.province, n, D, { rpp: n * (i.rate || 0) }).incomeTax;
    return { raise: i.raise, tax, contrib, ben, rpp, ccb: b.ccb - a.ccb, keep: i.raise - rpp - tax - contrib + ben, inPay: i.raise - (stub(i.salary + i.raise) - stub(i.salary)) - contrib - rpp };
  }
  window.Raise = { work };

  const form = document.getElementById("raiseForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const signed = (n) => (Math.round(n) === 0 ? money(0) : (n < 0 ? "−" : "+") + money(Math.abs(n)));
  const num = (id) => { const n = window.NRnum($(id).value); return isNaN(n) ? 0 : n; };
  Object.entries(D.provinces).sort((x, y) => t(x[1].name).localeCompare(t(y[1].name), LOC)).forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  let saved = null;
  try { saved = localStorage.getItem("te-province"); } catch (e) { /* private mode */ }
  $("province").value = D.provinces[saved] ? saved : "ON";
  const row = (label, v, c = "") => `<dt class="${c}">${label}</dt><dd class="${c}">${v}</dd>`;

  function render() {
    const province = $("province").value, freq = +$("freq").value, salary = num("salary"), typed = num("raise"), unit = $("unit").value;
    try { localStorage.setItem("te-province", province); } catch (e) { /* private mode */ }
    $("partnerBox").hidden = !$("hasPartner").checked;
    const pct = window.NRnum($("rate").value.replace("%", "")), rate = pct > 0 ? pct / 100 : 0;
    const raise = unit === "2" ? salary * typed / 100 : unit === "3" ? typed * 2080 : typed;
    const blank = !$("salary").value.trim() || !$("raise").value.trim(), kid = (id) => Math.min(12, Math.max(0, Math.floor(num(id))));
    const partner = $("hasPartner").checked ? num("partner") : null, noPartner = $("hasPartner").checked && $("partner").value.trim() && isNaN(window.NRnum($("partner").value));
    const bad = blank ? "" : !(salary > 0) ? t("Enter your salary as a number above zero.") : salary > 10000000 || raise > 10000000 || partner > 10000000 ? t("That's more than this calculator handles.")
      : salary < 5000 ? t("Enter your pay for the whole year, not for one pay.") : !(raise > 0) ? t("Enter your raise as a number above zero.") : noPartner ? t("Enter your partner's pay as a number.") : partner < 0 ? t("Enter amounts without a minus sign.") : rate > 0.3 ? t("Enter your workplace pension as a percent of your pay, such as 9.") : "";
    const ok = !blank && !bad, head = $("headline"), unsure = ok && raise >= salary, tiny = ok && unit === "1" && raise < 100;
    $("raiseWarn").hidden = !bad && !unsure && !tiny; $("raiseWarn").textContent = bad || (unsure ? t("That raise is as big as your salary. Enter only the raise, not your new salary.") : tiny ? t("That's {raise} for the whole year. If you meant percent or dollars an hour, change it in the box beside your raise.", { raise: money(raise) }) : "");
    ["breakdown", "raiseBar", "notes", "fine"].forEach((id) => ($(id).hidden = !ok));
    if (!ok) { head.className = "headline empty"; head.innerHTML = `<span class="label">${t("Enter your salary and your raise")}</span>`; return; }
    const kids = { kidsUnder6: kid("kids5"), kids6to17: kid("kids17") }, r = work({ province, salary, raise, partner, rate, ...kids });
    const plan = t(province === "QC" ? "QPP, QPIP and EI" : "CPP and EI"), ben = Math.abs(r.ben) >= 1;
    head.className = "headline" + (r.keep >= 0 ? " refund" : " owing");
    head.innerHTML = `<span class="label">${t(r.keep > raise + 0.5 ? "With your {raise} raise, you come out ahead by about" : r.keep >= 0 ? "Of your {raise} raise, you keep about" : "With your {raise} raise, you'd have less by about", { raise: money(raise) })}</span><span class="amount">${money(Math.abs(r.keep))}</span>`;
    $("breakdown").innerHTML = row(t("Your raise, for a full year"), money(raise)) + row(t("Income tax"), signed(-r.tax)) + row(plan, signed(-r.contrib)) + (r.rpp ? row(t("Workplace pension"), signed(-r.rpp)) : "")
      + (ben ? row(t("Benefits, such as the child benefit"), signed(r.ben)) : "") + row(t("You keep, for the year"), money(r.keep), "total")
      + row(t("More on each pay"), money(r.inPay / freq));
    window.UI.moneyBar($("raiseBar"), t("Where your raise goes"), [
      { label: t("You keep"), value: r.keep }, { label: t("Income tax"), value: r.tax }, { label: plan, value: r.contrib }, { label: t("Workplace pension"), value: r.rpp }, { label: t("Lower benefits"), value: -r.ben }]);
    if (r.ben >= 1) $("raiseBar").hidden = true;   // benefits went up: the parts add up to more than the raise
    const say = [];
    if (r.ben <= -1) say.push(t("<b>The benefit change comes later.</b> Benefits are based on your last tax return, so a raise in 2027 lowers them in 2028, not right away."));
    if (r.ben >= 1) say.push(t("<b>Your raise also increases your benefits.</b> You'd see that in 2028, after you file your 2027 return."));
    if (kids.kidsUnder6 + kids.kids6to17) say.push(t("<b>Provincial child benefits aren't counted.</b> If you get one, a raise can lower it too."));
    $("notes").innerHTML = say.map((s) => `<li>${s}</li>`).join(""); $("notes").hidden = !say.length;
  }
  // "3%" or "$1.50/h" typed in the raise box: pick the matching unit.
  $("raise").addEventListener("input", () => { const v = $("raise").value; if (/%/.test(v)) $("unit").value = "2"; else if (/\/\s*h/i.test(v)) $("unit").value = "3"; });
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  render();
  window.addEventListener("pageshow", render);
})();
