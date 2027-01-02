/* January paycheque (january-paycheque.html): one salary -> the last pay of 2026 next to the first pay of 2027, why they differ,
   and when the pay goes back up. pays() and compare() are pure maths (tested in tests.html); the rest only runs on the page.
   Contributions per pay follow the CRA payroll formulas (T4127): each stops for the year once its maximum is reached. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine;
  const OLD = window.TAX_DATA, NEW = window.TAX_DATA_2027;

  // Payroll of July to December 2026: these provinces changed their rates mid-year, and employers catch up in the last six months
  // (CRA T4127, 123rd edition, July 1, 2026). The tax return uses the yearly rates in tax-data-2026.js.
  const P = OLD.provinces, DEC = { ...OLD, provinces: { ...P,
    BC: { ...P.BC, creditRate: 0.0614, brackets: P.BC.brackets.map((b, i) => (i ? b : [b[0], 0.0614])), taxReduction: { ...P.BC.taxReduction, max: 805 } },
    NL: { ...P.NL, bpa: 15000 },
    PE: { ...P.PE, brackets: P.PE.brackets.map((b) => (b[0] === Infinity ? [b[0], 0.21] : b)) } } };

  /** Every pay of the year for one job at a steady salary: [{ cpp, cpp2, ei, qpip, tax, payroll, rpp, net }].
   *  freq: pays a year. rpp: workplace pension contributions for the year. mission: tax-free mission pay for the year (military.js). */
  function pays(D, province, salary, freq, rpp = 0, mission = 0) {
    const qc = province === "QC", C = qc ? D.qpp : D.cpp, g = salary / freq;
    const r = E.payrollYear(province, salary, D, { rpp, mission }), enhanced = 1 - C.baseRate / C.rate;
    const sum = { gross: 0, cpp: 0, cpp2: 0, ei: 0, qpip: 0 };
    const cut = (k, due, max) => { const x = Math.max(0, Math.min(due, max - sum[k])); sum[k] += x; return x < 0.005 ? 0 : x; };
    return Array.from({ length: freq }, () => {
      const before = sum.gross; sum.gross += g;
      const cpp = cut("cpp", (g - C.exemption / freq) * C.rate, (C.ympe - C.exemption) * C.rate);
      const cpp2 = cut("cpp2", (sum.gross - Math.max(before, C.ympe)) * C.rate2, (C.yampe - C.ympe) * C.rate2);
      const ei = cut("ei", g * (qc ? D.ei.rateQC : D.ei.rate), D.ei.maxInsurable * (qc ? D.ei.rateQC : D.ei.rate));
      const qpip = qc ? cut("qpip", g * D.qpip.rate, D.qpip.maxInsurable * D.qpip.rate) : 0;
      // Payroll treats this pay's enhanced contributions as if they went on all year, so the tax moves a little when they stop.
      const tax = Math.max(0, (r.incomeTax - r.marginalRate * (freq * (cpp * enhanced + cpp2) - r.payrollDeduction)) / freq);
      const payroll = g * (D.provinces[province].payrollTax || 0);
      return { cpp, cpp2, ei, qpip, tax, payroll, rpp: rpp / freq, net: g - rpp / freq - cpp - cpp2 - ei - qpip - tax - payroll };
    });
  }

  /** The pays of a year where something stops or starts. */
  function stepsOf(b) {
    const steps = [];
    b.forEach((p, i) => {
      if (!i) return;
      const q = b[i - 1], what = [];
      ["cpp", "ei", "qpip", "cpp2"].forEach((k) => { if (q[k] && !p[k]) what.push(k + "-"); });
      if (p.cpp2 && !q.cpp2) what.push("cpp2+");
      if (!what.length) return;
      // Changes on back-to-back pays are one step: the pay in between is only partly changed.
      const s = steps[steps.length - 1], join = s && i + 1 - s.pay <= 1;
      if (join) { s.what.push(...what); s.pay = i + 1; s.net = p.net; } else steps.push({ pay: i + 1, what, net: p.net });
    });
    const ORDER = ["ei-", "cpp-", "cpp2+", "cpp2-", "qpip-"];
    steps.forEach((s) => { s.what = ORDER.filter((w) => s.what.includes(w) && !(w === "cpp2+" && s.what.includes("cpp2-"))); });
    return steps;
  }

  /** Last pay of 2026 against the first of 2027, and the steps of 2027. */
  function compare({ province, salary, freq, rpp = 0 }) {
    const a = pays(DEC, province, salary, freq, rpp), b = pays(NEW, province, salary, freq, rpp);
    const last = a[freq - 1], first = b[0], steps = stepsOf(b);
    return { last, first, steps, change: first.net - last.net, year: E.estimate({ province, income: salary, rpp }, NEW).takeHome - E.estimate({ province, income: salary, rpp }, OLD).takeHome };
  }
  // The month of pay number n (0 = January), for a pay in the middle of each period.
  const monthOf = (n, freq) => (freq === 12 ? n - 1 : freq === 24 ? Math.floor((n - 1) / 2) : new Date(Date.UTC(2027, 0, 1 + Math.floor((n - 0.5) * 364 / freq))).getUTCMonth());
  window.January = { pays, steps: stepsOf, compare, monthOf };

  const form = document.getElementById("janForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const signed = (n) => (Math.round(n) === 0 ? money(0) : (n < 0 ? "−" : "+") + money(Math.abs(n)));
  const month = (m) => new Date(2027, m, 15).toLocaleDateString(LOC, { month: "long" });
  Object.entries(NEW.provinces).sort((x, y) => t(x[1].name).localeCompare(t(y[1].name), LOC)).forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  let saved = null;
  try { saved = localStorage.getItem("te-province"); } catch (e) { /* private mode */ }
  $("province").value = NEW.provinces[saved] ? saved : "ON";

  const row = (label, v, c = "") => `<dt class="${c}">${label}</dt><dd class="${c}">${v}</dd>`;
  function render() {
    const province = $("province").value, freq = +$("freq").value, salary = window.NRnum($("salary").value), blank = !$("salary").value.trim();
    const typed = window.NRnum($("rpp").value), rpp = (typed > 0 ? typed : 0) * freq;
    try { localStorage.setItem("te-province", province); } catch (e) { /* private mode */ }
    const bad = blank ? "" : !(salary > 0) ? t("Enter your salary as a number above zero.") : salary > 10000000 ? t("That's more than this calculator handles.")
      : salary < 5000 ? t("Enter your pay for the whole year, not for one pay.") : rpp > salary * 0.3 ? t("That's a lot for a workplace pension. Enter the amount taken off one pay.") : "";
    const ok = !blank && !bad, head = $("headline");
    $("janWarn").hidden = !bad; $("janWarn").textContent = bad;
    ["breakdown", "back", "fine"].forEach((id) => ($(id).hidden = !ok));
    if (!ok) { head.className = "headline empty"; head.innerHTML = `<span class="label">${t("Enter your yearly salary")}</span>`; return; }
    const r = compare({ province, salary, freq, rpp }), { last, first } = r, d = r.change, same = Math.abs(d) < 5;
    const plan = t(province === "QC" ? "QPP" : "CPP"), names = { cpp: plan, cpp2: t("Second {plan}", { plan }), ei: t("EI"), qpip: t("QPIP") };
    head.className = "headline" + (same ? "" : d < 0 ? " owing" : " refund");
    head.innerHTML = `<span class="label">${t(same ? "Your first pay of 2027 should be about the same. Difference:" : d < 0 ? "Your first pay of 2027 is smaller by about" : "Your first pay of 2027 should be bigger by about")}</span><span class="amount">${money(Math.abs(d))}</span>`;

    let html = row(t("Last pay of 2026, after deductions"), money(last.net));
    const line = (label, was, now) => { if (Math.abs(was - now) >= 0.5) html += row(t(!was && now ? "{name} starts again" : "Change in {name}", { name: label }), signed(was - now)); };
    line(plan, last.cpp + last.cpp2, first.cpp + first.cpp2);
    line(t("EI"), last.ei, first.ei);
    line(t("QPIP"), last.qpip, first.qpip);
    line(t("income tax"), last.tax, first.tax);
    html += row(t("First pay of 2027, after deductions"), money(first.net), "total");
    $("breakdown").innerHTML = html;

    const say = (w) => t(w.endsWith("+") ? "{name} starts" : "{name} stops", { name: names[w.slice(0, -1)] });
    $("backRows").innerHTML = [`<tr><td>${month(0)}</td><td>${t("Everything starts again")}</td><td>${money(first.net)}</td></tr>`]
      .concat(r.steps.map((s) => `<tr><td>${month(monthOf(s.pay, freq))}</td><td>${s.what.map(say).join("<br>")}</td><td>${money(s.net)}</td></tr>`)).join("");
    $("backTable").hidden = !r.steps.length;
    $("backNote").textContent = r.steps.length ? t("Months are approximate. The new amount is for one full pay, before any raise.")
      : t("At this salary, these deductions stay on your pay until the end of 2027. If your own pay changed differently, look at the other reasons below.");
    $("yearNote").textContent = t(r.year >= 0 ? "Over all of 2027, you keep about {amount} more than in 2026 at the same salary." : "Over all of 2027, you keep about {amount} less than in 2026 at the same salary.", { amount: money(Math.abs(r.year)) });
  }
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  render();
  window.addEventListener("pageshow", render);
})();
