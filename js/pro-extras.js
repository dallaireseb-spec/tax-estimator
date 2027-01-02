/* Pro extras: benefits, instalments, what-if scenarios, PDF report, history. Listens to "pro:render" from pro.js. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const D = window.TAX_DATA, E = window.TaxEngine;
  const $ = (id) => document.getElementById(id);
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const signed = (n) => (n >= 0 ? "+" : "−") + money(Math.abs(n));
  const num = (s) => { const v = window.NRnum ? window.NRnum(s) : parseFloat(String(s).replace(/[^0-9.\-]/g, "")); return isNaN(v) ? 0 : v; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const row = (l, v, cls = "") => `<dt class="${cls}">${t(l)}</dt><dd class="${cls}">${v}</dd>`;
  const STORE = "te-pro-extras-2026";

  let last = { input: null, r: null, found: [] };

  // ---- persistence for this panel ----
  const keep = ["kidsUnder6", "kids6to17", "kids6", "disUnder6", "dis6to17", "wiRaise", "wiSide", "wiRrsp", "wiName"];
  const state = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  keep.forEach((id) => { if (state[id] != null) $(id).value = state[id]; });
  state.scenarios = state.scenarios || [];
  state.cmp = state.cmp || {};   // totals typed from another tax program
  const persist = () => { keep.forEach((id) => (state[id] = $(id).value)); localStorage.setItem(STORE, JSON.stringify(state)); };

  // After-tax cash: income received minus income tax and CPP/QPP/EI/QPIP.
  function afterTax(input, r) {
    const cash = Object.values(input.income).reduce((a, b) => a + b, 0);
    return cash - r.incomeTax - r.pension - r.ei - r.qpip - r.selfEmployedPension - r.qpipSelf - r.payrollTax - r.benefitRepay + r.qcChildcare + r.medicalSupplement + r.refundable;
  }

  function renderBenefits(input, r) {
    const b = E.singleBenefits(input, r);
    let h = "";
    if (b.ccb) h += row("Canada Child Benefit", money(b.ccb) + t("/yr"));
    if (b.cdb) h += row("Child Disability Benefit", money(b.cdb) + t("/yr"));
    h += row("Canada Groceries & Essentials Benefit", b.cgeb ? money(b.cgeb) + t("/yr") : "—");
    h += row("Canada Workers Benefit <small>(with your 2026 return)</small>", b.cwb ? money(b.cwb) : "—");
    h += row("Total", money(b.total), "total");
    $("benefitsOut").innerHTML = h;
    $("benefitsNote").hidden = !input.partner;
    return b;
  }

  function renderInstalments(r) {
    const i = E.instalments(r);
    const card = $("instCard");
    // With a job or pension and no tax entered, "you owe it all" would be false.
    if (!last.known && (r.pension || last.input.income.pension)) {
      card.hidden = false;
      $("instOut").innerHTML = `<p class="muted">${t("Enter the income tax already deducted (or 0) to see if you'd need to pay instalments.")}</p>`;
      return { ...i, likely: false };
    }
    card.hidden = !(i.owing > 0 || r.selfEmployedPension > 0);
    if (card.hidden) return i;
    $("instOut").innerHTML = i.likely
      ? `<p>${t("You owe about <strong>{a}</strong> with your return — over the {b} line. If you also owed more than that in 2025 or 2024, or will in 2027, CRA expects instalments.", { a: money(i.owing), b: money(i.threshold) })}</p>
         <p>${t("Paying <strong>{a}</strong> on each of {b} 2027 avoids instalment interest (if 2027 looks like 2026).", { a: money(i.quarterly), b: i.dueDates.map((d) => t(d)).join(", ") })}</p>`
      : `<p>${t("You owe about <strong>{a}</strong>, under the {b} instalment line. No instalments needed unless your 2027 income rises.", { a: money(i.owing), b: money(i.threshold) })}</p>`;
    return i;
  }

  function renderWhatIf(input, r) {
    const raise = num($("wiRaise").value), side = num($("wiSide").value), rrsp = num($("wiRrsp").value);
    if (!raise && !side && !rrsp) { $("wiOut").innerHTML = `<p class="muted">${t("Try a raise, side income or extra RRSP to see the difference.")}</p>`; return null; }
    const alt = JSON.parse(JSON.stringify(input));
    alt.income.employment += raise;
    alt.income.selfEmployment += side;
    alt.deductions.rrsp += rrsp;
    const ra = E.estimateFull(alt);
    const extra = raise + side;
    // The raise or side income on its own, so an RRSP deduction doesn't look like money kept from it.
    const pay = JSON.parse(JSON.stringify(alt)); pay.deductions.rrsp -= rrsp;
    const rp = E.estimateFull(pay);
    const keepAmt = afterTax(pay, rp) - afterTax(input, r), rrspSaves = rp.incomeTax + rp.benefitRepay - ra.incomeTax - ra.benefitRepay;
    const ben = (inp, res) => E.singleBenefits(inp, res).total;
    const benChange = ben(alt, ra) - ben(input, r) + ra.qcChildcare - r.qcChildcare + ra.medicalSupplement - r.medicalSupplement;
    const keepAll = keepAmt + ben(pay, rp) - ben(input, r);
    const res = { raise, side, rrsp, taxChange: ra.incomeTax + ra.selfEmployedPension + ra.benefitRepay - r.incomeTax - r.selfEmployedPension - r.benefitRepay, refund: last.known ? ra.refund : null, keepAmt: keepAll, extra };
    $("wiOut").innerHTML = `<dl class="breakdown">
      ${row("Income tax + self-employed CPP", signed(res.taxChange))}
      ${last.known ? row(ra.refund >= 0 ? "New refund" : "New balance owing", money(Math.abs(ra.refund))) : ""}
      ${rrsp && extra ? row("Tax saved by the RRSP", money(rrspSaves)) : ""}
      ${Math.abs(benChange) >= 1 ? row("Benefits (yearly)", signed(benChange)) : ""}
      ${extra ? row(t("You keep of the extra {a}", { a: money(extra) }), `${money(keepAll)} (${Math.round((keepAll / extra) * 100)}%)`, "total") : ""}
    </dl>${raise && last.known ? `<p class="muted small">${t("Your employer would normally deduct more tax on a raise, so your real balance should be better than this.")}</p>` : ""}`;
    return res;
  }

  function renderScenarios() {
    window.UI.setHTML($("wiList"), state.scenarios.map((s, i) =>
      `<li><span><strong>${esc(s.name)}</strong> — ${[s.raise && t("raise ") + money(s.raise), s.side && t("side ") + money(s.side), s.rrsp && t("RRSP ") + money(s.rrsp)].filter(Boolean).join(", ")}</span>
       <span>${s.refund == null ? "" : t(s.refund >= 0 ? "refund " : "owing ") + money(Math.abs(s.refund))} <button type="button" class="link" data-del="${i}" aria-label="${t("Delete scenario")}">✕</button></span></li>`).join(""));
  }

  // ---------- Your return, line by line (js/lines.js) ----------
  const RL = window.ReturnLines;
  const lines = () => RL.build(last.r, D, last.known, E.singleBenefits(last.input, last.r).cwb);
  let cmpFor = "";
  function renderLines(fresh) {
    const { r, known } = last, qc = r.province === "QC", b = lines(), keys = RL.keys(qc, known);
    const open = [...$("linesOut").querySelectorAll("details[open]")].map((d) => d.dataset.part);
    $("linesOut").innerHTML = RL.html(b, qc, open);
    if (fresh || cmpFor !== keys.join()) {
      cmpFor = keys.join();
      const names = Object.fromEntries(b.parts.flatMap((p) => p.rows.filter((x) => x.n && x.kind === "total").map((x) => [(p.id[0] === "q" ? "Q" : "") + x.n, x.label])));
      $("cmpFields").innerHTML = keys.map((k) => `<label>${RL.lineName(k)} <small>${esc(names[k] || (k === "42800" ? t("{prov} tax", { prov: t(D.provinces[r.province].name) }) : ""))}</small><div class="money"><input data-cmp="${k}" inputmode="decimal" value="${esc(state.cmp[k] || "")}"></div></label>`).join("");
    }
    const theirs = {};
    keys.forEach((k) => { const s = String(state.cmp[k] || "").trim(); if (/\d/.test(s)) theirs[k] = num(s); });
    $("cmpOut").innerHTML = RL.compareHtml(b, theirs, keys);
  }
  $("cmpFields").addEventListener("input", (e) => {
    const k = e.target.dataset.cmp;
    if (!k) return;
    e.stopPropagation();   // these boxes don't change the estimate
    state.cmp[k] = e.target.value;
    persist(); renderLines();
  });

  const hist = window.NRShared.history($("histOut"));

  function buildReport() {
    const { input, r, found } = last;
    if (!r) return;
    const b = renderBenefits(input, r), i = renderInstalments(r);
    const prov = t(D.provinces[r.province].name);
    $("report").innerHTML = `
      <h1>${t("2026 tax estimate — {prov}", { prov })}</h1>
      <p class="muted">${t("Prepared {d} · Estimate only, not tax advice.", { d: new Date().toLocaleDateString(LOC) })}</p>
      <h2>${last.known ? t(r.refund >= 0 ? "Estimated refund" : "Estimated balance owing") : t("Estimated income tax for {year}", { year: D.year })}${LOC === "fr-CA" ? "\u00a0" : ""}: ${money(last.known ? Math.abs(r.refund) : r.incomeTax)}</h2>
      <dl class="breakdown">
        ${row("Total income", money(r.totalIncome))}
        ${row("Deductions", money(r.deductions))}
        ${row("Taxable income", money(r.taxableIncome), "total")}
        ${row("Federal tax", money(r.federalTax))}
        ${row(t("{prov} tax", { prov }), money(r.provincialTax))}
        ${row("Total income tax", money(r.incomeTax), "total")}
        ${r.qcChildcare ? row("Quebec child care credit, paid to you", "−" + money(r.qcChildcare)) : ""}
        ${r.qcChildcareAdvance ? row("advance payments already received", money(r.qcChildcareAdvance), "sub") : ""}
        ${r.refundable ? row("Refundable credits, paid to you", "−" + money(r.refundable)) : ""}
        ${r.overpaid >= 1 ? row(t("Extra {plan} and EI, paid back to you", { plan: t(r.pensionLabel) }), "−" + money(r.overpaid)) : ""}
        ${r.medicalSupplement ? row("Refundable medical expense supplement, paid to you", "−" + money(r.medicalSupplement)) : ""}
        ${r.selfEmployedPension ? row("CPP/QPP on self-employment", money(r.selfEmployedPension)) : ""}
        ${r.oasRepay ? row("Old Age Security to pay back", money(r.oasRepay)) : ""}
        ${r.eiRepay ? row("EI benefits to pay back", money(r.eiRepay)) : ""}
        ${row("Tax already paid", last.known ? money(r.paid) : "—")}
        ${row("Average / marginal rate", [r.averageRate, r.marginalRate].map((x) => (x * 100).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (LOC === "fr-CA" ? " %" : "%")).join(" / "))}
      </dl>
      ${found && found.some((x) => x[1] > 0.5) ? `<h3>${t("Credits claimed")}</h3><ul>${found.filter((x) => x[1] > 0.5).map(([l, v]) => `<li>${t("{l}: saves {v}", { l, v: money(v) })}</li>`).join("")}</ul>` : ""}
      <h3>${t("Benefits (July 2027 – June 2028)")}</h3>
      <p>${t("Child benefit {a} · Groceries &amp; Essentials {b} · Workers Benefit {c}", { a: money(b.ccb + b.cdb), b: money(b.cgeb), c: money(b.cwb) })}</p>
      ${i.likely ? `<h3>${t("Instalments")}</h3><p>${t("About {a} on {b} 2027.", { a: money(i.quarterly), b: i.dueDates.map((d) => t(d)).join(", ") })}</p>` : ""}
      <h3>${t("Documents to gather before filing")}</h3>
      <ul class="check">${window.NRShared.checklist(input).map((x) => `<li>${x}</li>`).join("")}</ul>
      ${RL.report(lines(), r.province === "QC")}
      ${window.ShowMath.report(window.ShowMath.html(r, D, last.known, 4))}`;
  }

  window.addEventListener("pro:render", (e) => {
    last = e.detail;
    persist();
    const { input, r } = last;
    ["linesCard", "benefitsCard", "whatifCard", "actionsCard"].forEach((id) => ($(id).hidden = !r));
    if (!r) { $("instCard").hidden = true; return; }
    renderLines();
    renderBenefits(input, r);
    renderInstalments(r);
    renderWhatIf(input, r);
    renderScenarios();
    hist.render();
  });

  $("wiSave").addEventListener("click", () => {
    const res = last.r && renderWhatIf(last.input, last.r);
    if (!res) return;
    state.scenarios.push({ name: $("wiName").value.trim() || t("Scenario {n}", { n: state.scenarios.length + 1 }), ...res });
    persist(); renderScenarios();
  });
  $("wiList").addEventListener("click", (e) => {
    const i = e.target.dataset.del;
    if (i != null) { state.scenarios.splice(+i, 1); persist(); renderScenarios(); }
  });
  $("histBtn").addEventListener("click", () => {
    if (!last.r) return;
    const r = last.r;
    // One entry per tax year: replaces this year's.
    hist.save({ year: D.year, saved: new Date().toISOString(), province: r.province, totalIncome: r.totalIncome, incomeTax: r.incomeTax, refund: last.known ? r.refund : null });
  });
  $("printBtn").addEventListener("click", () => { buildReport(); window.print(); });
  window.addEventListener("beforeprint", buildReport);

  // Re-read saved panel answers (used when the account copy arrives).
  window.ProExtras = {
    reload() {
      let s; try { s = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { s = {}; }
      keep.forEach((id) => { $(id).value = s[id] ?? ""; });
      state.scenarios = s.scenarios || [];
      state.cmp = s.cmp || {}; cmpFor = "";
      document.dispatchEvent(new Event("input"));
    },
  };

  // pro.js rendered before this file loaded: ask it to render again.
  document.dispatchEvent(new Event("input"));
})();
