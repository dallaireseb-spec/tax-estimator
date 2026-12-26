/* Small calculator on the province tax pages: one salary -> take-home pay and rates for that province, 2026. Nothing is sent or saved. */
(function () {
  "use strict";
  const box = document.getElementById("provCalc");
  if (!box) return;
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine, prov = box.dataset.prov;
  const input = box.querySelector("input"), link = box.querySelector("a[data-full]");
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const pct = (n) => (n * 100).toLocaleString(LOC, { maximumFractionDigits: 1 }) + (LOC === "fr-CA" ? "\u00a0%" : "%");
  const put = (k, v) => { box.querySelector(`[data-out="${k}"]`).textContent = v; };
  function render() {
    const n = window.NRnum(input.value), ok = n > 0 && n <= 10000000;
    const r = ok ? E.estimate({ province: prov, income: n }) : null;
    put("take", ok ? money(r.takeHome) : "—");
    put("month", ok ? money(r.takeHome / 12) : "—");
    put("tax", ok ? money(r.incomeTax) : "—");
    put("avg", ok ? pct(r.averageRate) : "—");
    put("marg", ok ? pct(r.marginalRate) : "—");
    link.href = "tax-refund-calculator.html#prov=" + prov + (ok ? "&income=" + Math.round(n) : "");
  }
  input.addEventListener("input", render);
  box.addEventListener("submit", (e) => { e.preventDefault(); render(); });
  render();
})();
