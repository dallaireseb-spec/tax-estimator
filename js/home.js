/* Front page: a salary -> what you keep and where the rest goes, 2026. The numbers are never sent (js/track.js only counts that the calculator was used). The province is remembered, like on the other tools. */
(function () {
  "use strict";
  // This page was the refund calculator until 2026-12-25: old links that carry numbers (#prov=ON&income=60000) go to its new address.
  const old = [location.hash.slice(1), location.search.slice(1)].find((s) => /(^|&)(prov|income|year)=/.test(s));
  if (old) return location.replace("tax-refund-calculator.html#" + old);

  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", D = window.TAX_DATA, E = window.TaxEngine;
  const box = document.getElementById("payCalc"), input = document.getElementById("paySalary"), sel = document.getElementById("payProv");
  const bar = document.getElementById("payBar"), full = box.querySelector("a[data-full]");
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const put = (k, v) => { box.querySelector(`[data-out="${k}"]`).textContent = v; };
  Object.entries(D.provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC)).forEach(([code, p]) => sel.add(new Option(t(p.name), code)));
  let saved = null;
  try { saved = localStorage.getItem("te-province"); } catch (e) { /* private mode */ }
  sel.value = D.provinces[saved] ? saved : "ON";
  if (LOC === "fr-CA") input.value = (60000).toLocaleString(LOC);

  let typed = false;
  function render() {
    const n = window.NRnum(input.value), ok = n > 0 && n <= 10000000, prov = sel.value;
    const r = ok ? E.estimate({ province: prov, income: n }) : null;
    put("year", ok ? money(r.takeHome) : "—");
    put("month", ok ? money(r.takeHome / 12) : "—");
    put("two", ok ? money(r.takeHome / 26) : "—");
    put("raise", ok ? money(E.estimate({ province: prov, income: n + 1000 }).takeHome - r.takeHome) : "—");
    full.href = "tax-refund-calculator.html" + (ok && typed ? "#prov=" + prov + "&income=" + Math.round(n) : "");   // the example salary is not carried over
    bar.hidden = !ok;
    if (ok) window.UI.moneyBar(bar, t("Where your {amount} goes", { amount: money(n) }), [
      { label: t("Take-home"), value: r.takeHome },
      { label: t("Federal tax"), value: r.federalTax },
      { label: t("{prov} tax", { prov: t(D.provinces[prov].name) }), value: r.provincialTax },
      { label: t(r.pensionLabel), value: r.pension },
      { label: t("EI"), value: r.ei },
      r.payrollTax ? { label: t("Payroll tax"), value: r.payrollTax } : { label: t("QPIP"), value: r.qpip },   // never both
    ]);
  }
  input.addEventListener("input", () => { typed = true; render(); });
  input.addEventListener("focus", () => { if (!typed) input.select(); });
  sel.addEventListener("change", () => { try { localStorage.setItem("te-province", sel.value); } catch (e) { /* private mode */ } render(); });
  box.addEventListener("submit", (e) => { e.preventDefault(); render(); });
  render();
  window.addEventListener("pageshow", render);   // browsers can put an old value back after this ran
})();
