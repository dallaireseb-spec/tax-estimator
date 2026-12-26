/* Free budget calculator (budget-calculator.html): salary -> monthly take-home pay in your province -> needs, wants, savings and
   what's left. takeHome() and plan() are pure maths (tested in tests.html); the rest only runs on the page. Nothing is sent. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine;
  const YEARS = { 2026: window.TAX_DATA, 2027: window.TAX_DATA_2027 };

  // One employee, salary only, basic credits: what's left after income tax, CPP/QPP, EI and QPIP, for the year.
  function takeHome(year, province, salary) {
    const r = E.estimateFull({ province, withheld: 0, income: { employment: salary } }, YEARS[year]);
    return salary - r.incomeTax - r.pension - r.ei - r.qpip - r.payrollTax;
  }
  // Monthly amounts. Guide: 50% needs, 30% wants, 20% savings and debt.
  function plan({ income, needs, wants, save }) {
    const spent = needs + wants + save, share = (x) => (income > 0 ? Math.round((100 * x) / income) : 0);
    return { income, spent, left: income - spent, share: { needs: share(needs), wants: share(wants), save: share(save) },
      guide: { needs: income * 0.5, wants: income * 0.3, save: income * 0.2 } };
  }
  window.BudgetCalc = { takeHome, plan };

  const form = document.getElementById("budForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id), KEEP = "nr-bud", FIELDS = [...form.querySelectorAll("input, select")];
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const pct = (n) => n + (LOC === "fr-CA" ? "\u00a0%" : "%");
  const num = (el) => { const n = window.NRnum(el.value); return isNaN(n) ? 0 : n; };
  const sum = (g) => [...form.querySelectorAll(`[data-g="${g}"]`)].reduce((a, el) => a + num(el), 0);
  const row = (a, b, c = "") => `<dt class="${c}">${a}</dt><dd class="${c}">${b}</dd>`;

  Object.entries(YEARS[2026].provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC))
    .forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  $("province").value = localStorage.getItem("te-province") || "ON";
  const now = new Date().getFullYear();
  $("year").value = YEARS[now] ? now : 2027;
  // This tab remembers the numbers (gone when the tab closes), so a reload or the EN/FR switch keeps them.
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP)) || {};
    FIELDS.forEach((f) => { if (f.id in kept) f.value = kept[f.id]; });
  } catch (e) { /* private mode */ }
  // Opened from a salary page: #prov=AB&income=100000 (older links use "?")
  const q = new URLSearchParams(/[#&](prov|income)=/.test(location.hash) ? location.hash.slice(1) : location.search), qi = Number(q.get("income"));
  if (YEARS[2026].provinces[q.get("prov")]) $("province").value = q.get("prov");
  if (qi > 0 && qi <= 10000000) { $("salary").value = qi.toLocaleString(LOC); $("net").value = ""; }
  if (location.search || q.has("prov") || q.has("income")) history.replaceState(null, "", location.pathname);   // so a reload keeps what was typed since

  function render() {
    const year = +$("year").value, salary = num($("salary")), net = num($("net")), extra = num($("extra"));
    const bad = FIELDS.some((f) => f.tagName === "INPUT" && window.NRnum(f.value) < 0);
    const pay = net > 0 ? net : salary > 0 && !bad ? takeHome(year, $("province").value, salary) / 12 : 0;
    const needs = sum("needs"), wants = sum("wants"), save = sum("save"), P = plan({ income: Math.round(pay + extra), needs, wants, save });
    const yearly = net > 0 && salary > 0 && net > salary / 12, ready = !bad && !yearly && P.income > 0, head = $("headline");
    localStorage.setItem("te-province", $("province").value);
    try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f.id, f.value])))); } catch (e) { /* private mode */ }
    // A monthly pay that is more than a year's salary could give: probably a yearly amount in the monthly box.
    const warn = bad ? t("Enter amounts without a minus sign.") : yearly ? t("That take-home pay is more than your salary for one month. Enter it for one month, after tax.")
      : net >= 25000 ? t("That's a lot for one month. Check that you didn't enter your pay for the whole year.") : "";
    $("budWarn").hidden = !warn; $("budWarn").textContent = warn;
    ["bar", "breakdown", "advice", "fine", "peek"].forEach((id) => ($(id).hidden = !ready));
    if (!ready) { head.className = "headline empty"; head.innerHTML = `<span class="label">${t(bad || yearly ? "Check your numbers to see your budget" : "Enter your salary or your take-home pay")}</span>`; return; }

    const over = P.left < 0, none = P.spent === 0;
    head.className = "headline " + (over ? "owing" : "refund");
    head.innerHTML = `<span class="label">${t(none ? "You have to plan with, each month" : over ? "Over budget each month by" : "Left over each month")}</span><span class="amount">${money(Math.abs(P.left))}</span>`;
    $("peek").textContent = over ? t("Over by {a} a month. See why", { a: money(-P.left) }) : t("{a} left a month. See the details", { a: money(P.left) });
    $("bar").innerHTML = [["needs", needs], ["wants", wants], ["save", save], ["left", Math.max(0, P.left)]].filter((x) => x[1] > 0).map(([k, v]) => `<i class="s-${k}" style="flex:${v}"></i>`).join("");
    const line = (k, name, v) => row(`<span class="sw s-${k}"></span> ${name} <small>${t("{p} of your income, guide {g}", { p: pct(P.share[k]), g: money(P.guide[k]) })}</small>`, money(v));
    $("breakdown").innerHTML = row(net > 0 ? t("Take-home pay") : t("Take-home pay, after tax and deductions"), money(Math.round(pay))) + (extra ? row(t("Other money coming in"), money(extra)) : "")
      + line("needs", t("Needs"), needs) + line("wants", t("Wants"), wants) + line("save", t("Savings and debt"), save) + row(t(over ? "Over budget" : "Left over"), money(Math.abs(P.left)), "total");

    const say = [];
    if (over) say.push(t("<b>You'd spend {a} more than you bring in.</b> Start with the biggest amounts, and with the wants.", { a: money(-P.left) }));
    if (!none && P.share.needs > 60) say.push(t("<b>Needs take {p} of your income.</b> The guide is 50%, but rent alone can push it past that in many cities. Then wants and savings have to share what's left.", { p: pct(P.share.needs) }));
    if (!none && !over && P.left > 0) say.push(t("<b>Give the {a} a job.</b> If you put it all in savings, that's {b} in a year.", { a: money(P.left), b: money(P.left * 12) }));
    if (!none && !over && save === 0) say.push(t("<b>Nothing is set for savings or debt.</b> Even a small amount on payday helps when a surprise bill comes."));
    if (none) say.push(t("<b>Add what you spend in a normal month.</b> A starting point: {a} for needs, {b} for wants and {c} for savings and debt.", { a: money(P.guide.needs), b: money(P.guide.wants), c: money(P.guide.save) }));
    if (net > 0 && salary > 0) say.push(t("<b>We used your take-home pay</b>, not the salary. Clear it to work from the salary."));
    $("advice").hidden = !say.length; $("advice").innerHTML = say.map((s) => `<li>${s}</li>`).join("");
    $("fine").hidden = net > 0;
  }
  $("peek").addEventListener("click", () => $("budResult").scrollIntoView({ behavior: "instant", block: "start" }));
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render); form.addEventListener("change", render);
  render();
  window.addEventListener("pageshow", render);
})();
