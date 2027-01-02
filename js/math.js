/* "Show the math": turns one estimate into the steps behind it, with the line numbers of the tax forms.
   steps() is pure (tested in tests.html): in each step the "add" rows add up to the step's total.
   Line numbers: 2025 T1 return, 2025 forms 428 and Quebec's TP-1 (2025), read 2026-12-22. Update when the 2026 forms come out. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const money = (n) => (n < -0.004 ? "−" : "") + Math.abs(n).toLocaleString(LOC, { style: "currency", currency: "CAD" });
  const whole = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const pct = (n) => (n * 100).toLocaleString(LOC, { maximumFractionDigits: 3 }) + (LOC === "fr-CA" ? "\u00a0%" : "%");

  // [label, federal line, provincial form 428 line]
  const CREDITS = {
    basic: ["Basic personal amount", 30000, 58040], spouse: ["Spouse or partner amount", 30300, 58120], dependant: ["Eligible dependant amount", 30400, 58160],
    age: ["Age amount", 30100, 58080], pension: ["Pension income amount", 31400, 58360], disability: ["Disability amount", 31600, 58440], caregiver: ["Caregiver amount", 30450],
    childDis: ["Amounts for a child with a disability"], cpp: ["{plan} from your pay, base part", 30800, 58240], cppSelf: ["{plan} on self-employment, base part", 31000, 58280],
    ei: ["EI premiums", 31200, 58300], qpip: ["QPIP premiums"], employment: ["Canada employment amount", 31260], home: ["Home buyers' amount", 31270], volunteer: ["Volunteer firefighter or rescuer amount", 31220],
    adoption: ["Adoption expenses", 31300], tuition: ["Tuition", 32300], loan: ["Student loan interest", 31900], access: ["Home accessibility expenses", 31285], medical: ["Medical expenses, after the minimum", 33200], transfer: ["Amounts from your spouse or partner", 32600, 58640],
    children: ["Amounts for children"], family: ["Family tax benefit"], own: ["Other provincial amounts"],
  };

  /** r: estimate() or estimateFull() result. known: the tax already paid was entered. Returns [{ title, rows: [{ label, value, line, kind }] }], kind "add", "info" or "total". */
  function steps(r, D, known, movedTax = 0) {
    const m = r.math, code = r.province, qc = code === "QC", prov = D.provinces[code], plan = t(r.pensionLabel), name = t(prov.name), out = [];
    const step = (title) => {
      const rows = [], g = { title, rows };
      out.push(g);
      return {
        add: (label, value, line) => { if (Math.abs(value) > 0.004) rows.push({ label, value, line, kind: "add" }); },
        info: (label, value, line) => { if (Math.abs(value) > 0.004) rows.push({ label, value, line, kind: "info" }); },
        // Whatever is left between the rows and the real result (e.g. credits bigger than the tax) gets its own row.
        total: (label, value, line, gap) => {
          const adds = () => rows.filter((x) => x.kind === "add"), left = value - adds().reduce((a, x) => a + x.value, 0);
          if (Math.abs(left) > 0.02) rows.push({ label: gap, value: left, kind: "add" });
          // Round to cents so the column adds up exactly as shown: a leftover cent goes to the row whose rounding was the closest call.
          const list = adds().map((x) => ({ x, exact: x.value * 100 }));
          list.forEach((r) => { r.c = Math.round(r.exact); });
          let off = Math.round(value * 100) - list.reduce((a, r) => a + r.c, 0);
          for (let k = 0; off && k < 9 && list.length; k++) {
            const up = Math.sign(off), pick = list.reduce((m, r) => ((r.exact - r.c) * up > (m.exact - m.c) * up ? r : m));
            pick.c += up; off -= up;
          }
          list.forEach((r) => { r.x.value = r.c / 100; });
          rows.push({ label, value: Math.round(value * 100) / 100, line, kind: "total" });
        },
      };
    };
    const brackets = (s, income, list) => {
      let low = 0;
      for (const [to, rate] of list) {
        if (income <= low) break;
        const part = Math.min(income, to) - low;
        s.add(t(low ? "{rate} on the next {amount}" : "{rate} on the first {amount}", { rate: pct(rate), amount: whole(part) }), part * rate);
        low = to;
      }
    };
    const credits = (s, side, col) => {
      side.items.forEach(([k, v]) => { const c = CREDITS[k]; s.info(t(c[0], { plan }), v, col === 2 && qc ? (k === "basic" ? "350" : null) : c[col]); });
      s.add(t("Credits: {rate} of these amounts ({amount})", { rate: pct(side.rate), amount: whole(Math.round(side.amount * 100) / 100) }), -side.amount * side.rate);
    };

    // 1. Taxable income
    const { inc, ded, c } = m, a = step(t("Taxable income"));
    a.add(t("Employment income"), inc.employment, 10100);
    a.add(t("Self-employment, after expenses"), inc.selfEmployment, 13500);
    a.add(t("Interest"), inc.interest, 12100);
    a.add(t("Dividends, with the gross-up"), m.grossEligible + m.grossNonEligible, 12000);
    a.add(t("Half of your capital gains"), inc.capitalGains * D.capitalGainsInclusion, 12700);
    a.add(t("Rental income, after expenses"), inc.rental, 12600);
    a.add(t("Pension income"), inc.pension, 11500);
    a.add(t(m.split < 0 ? "Pension income moved to your spouse" : "Pension income moved from your spouse"), m.split, m.split < 0 ? 21000 : 11600);
    a.add(t("EI benefits"), inc.eiBenefits, 11900);
    a.add(t("CPP or QPP benefits"), inc.governmentPensions, 11400);
    a.add(t("Old Age Security"), inc.oas, 11300);
    const L = m.lump, sum = L.severance + L.pensionRefund + L.rrspOut + L.support;
    a.add(t("Severance"), L.severance, 13000);
    a.add(t("Pension contributions refunded to you"), L.pensionRefund, 13000);
    a.add(t("RRSP withdrawals"), L.rrspOut, 12900);
    a.add(t("Support received"), L.support, 12800);
    a.add(t("Other income"), inc.other - sum, 13000);
    a.add(t("Benefits that aren't taxed"), inc.nontaxable, 14700);
    a.add(t("Workplace pension"), -ded.rpp, 20700);
    a.add(t("RRSP"), -ded.rrsp, 20800);
    a.add(t("FHSA"), -ded.fhsa, 20805);
    a.add(t("Union dues"), -ded.unionDues, 21200);
    a.add(t("Child care, after the yearly limits"), -m.childcare, 21400);
    a.add(t("Moving expenses"), -ded.moving, 21900);
    a.add(t("Employment expenses"), -ded.employmentExpenses, 22900);
    a.add(t("Support paid"), -ded.support, 22000);
    a.add(t("Investment costs"), -ded.carrying, 22100);
    a.add(t("Legal fees"), -ded.legal, 23200);
    a.add(t("Other deductions"), -ded.other, 23200);
    a.add(t("Enhanced part of your {plan}", { plan }), -c.emp.enhanced, 22215);
    a.add(t("{plan} on self-employment, deductible part", { plan }), -(c.se.enhanced + c.se.employerHalf), 22200);
    a.add(t("QPIP on self-employment, deductible part"), -c.qpipSelf * D.qpip.selfDeductible, 22300);
    a.add(t("Benefits you pay back"), -(m.eiRepay + m.oasRepay), 23500);
    a.add(t("Mission pay deduction (T4 box 43)"), -m.mission, 24400);
    a.add(t("Benefits that aren't taxed, taken back out"), -m.exempt, 25000);
    a.add(t("Capital losses from earlier years"), -m.capLoss, 25300);
    a.add(t("Northern residents deduction"), -m.northern, 25500);
    a.total(t("Taxable income"), m.taxable, 26000, t("Deductions you can't use"));

    // 2. Federal tax
    const f = step(t("Federal tax"));
    brackets(f, m.taxable, D.federal.brackets);
    credits(f, m.fed, 1);
    f.add(t("Donation credit"), -m.fed.donation, 34900);
    f.add(t("Dividend tax credit"), -m.fed.dividend, 40425);
    f.add(t("Top-up tax credit"), -m.fed.topUp, 34990);
    const wasted = m.fed.amount * m.fed.rate + m.fed.donation + m.fed.dividend + m.fed.topUp - m.fed.gross;
    f.add(t("Credits you can't use (tax can't go below zero)"), Math.max(0, wasted));
    if (wasted <= 0.004) f.add(t("Quebec abatement ({rate})", { rate: pct(D.federal.quebecAbatement) }), -m.fed.abatement, 44000);
    f.total(t("Federal tax"), r.federalTax, qc ? null : 42000, t("Rounding"));

    // 3. Provincial or territorial tax
    const P = m.prov, p = step(t("{prov} tax", { prov: name }));
    if (qc) {
      p.info(t("Federal taxable income"), m.taxable);
      p.info(t("Deduction for workers"), -Math.min(P.workers, m.taxable), 201);
      p.info(t("Amounts Quebec doesn't deduct, such as union dues"), P.taxable - m.taxable + Math.min(P.workers, m.taxable));
      p.info(t("Quebec taxable income"), P.taxable, 299);
    }
    brackets(p, P.taxable, prov.brackets);
    credits(p, P, 2);
    p.add(t("Donation credit"), -P.donation, qc ? 395 : 58969);
    p.add(t("Quebec's own credits and amounts from your spouse"), -P.own);
    p.add(t("Credits you can't use (tax can't go below zero)"), P.basic - (P.gross - P.amount * P.rate - P.donation - P.own));
    p.add(t("Ontario surtax"), P.surtax);
    const dividend = Math.min(P.dividend, P.basic + P.surtax);
    p.add(t("Dividend tax credit"), -dividend, qc ? 415 : 61520);
    p.add(t("Alberta supplemental tax credit"), -P.topUp, 61545);
    p.add(t("Low-income tax reduction"), -P.reduction);
    p.add(t("Ontario Health Premium"), P.healthPremium);
    p.total(t("{prov} tax", { prov: name }), r.provincialTax, qc ? null : 42800, t("Rounding"));

    // 4. CPP and EI from pay
    if (inc.employment > 0) {
      const w = step(t("{plan} and EI from your pay", { plan })), k = qc ? D.qpp : D.cpp, eiRate = qc ? D.ei.rateQC : D.ei.rate;
      const between = (rate, lo, hi) => t("{plan}: {rate} of your pay between {a} and {b}", { plan, rate: pct(rate), a: whole(lo), b: whole(Math.min(hi, inc.employment)) });
      if (m.job2) w.add(t("{plan}, both jobs together", { plan }), c.emp.total);
      else {
        w.add(between(k.rate, k.exemption, k.ympe), c.emp.total - c.emp.second);
        w.add(between(k.rate2, k.ympe, k.yampe), c.emp.second);
      }
      w.add(t("EI: {rate} of your pay up to {a}", { rate: pct(eiRate), a: whole(Math.min(D.ei.maxInsurable, inc.employment)) }), c.ei);
      w.add(t("QPIP: {rate} of your pay up to {a}", { rate: pct(D.qpip.rate), a: whole(Math.min(D.qpip.maxInsurable, inc.employment)) }), c.qpip);
      w.add(t("Territorial payroll tax (2% of pay)"), r.payrollTax);
      w.total(t("Taken off your pay"), r.pension + r.ei + r.qpip + r.payrollTax, null, t("Rounding"));
    }

    // 5. Refund or balance owing. Quebec files two returns, so the federal line numbers don't fit there.
    if (known) {
      const line = (n) => (qc ? null : n), e = step(t(r.refund >= 0 ? "Your refund" : "What you owe"));
      e.add(t("Income tax already deducted"), m.withheld - movedTax, line(43700));
      e.add(t("Tax deducted that moves with the pension split"), movedTax);
      e.add(t("Instalments paid"), m.instalments, line(47600));
      e.add(t("{plan} and EI overpaid", { plan }), c.over);
      e.add(t("Quebec child care credit"), r.qcChildcare - r.qcChildcareAdvance);
      e.add(t("Refundable medical expense supplement"), r.medicalSupplement, line(45200));
      e.add(t("Refundable credits"), r.refundable - r.provincialCredits);
      e.add(t("Refundable {prov} credits", { prov: name }), r.provincialCredits, line(47900));
      e.add(t("Federal tax"), -r.federalTax);
      e.add(t("{prov} tax", { prov: name }), -r.provincialTax);
      e.add(t("{plan} on self-employment", { plan }), -r.selfEmployedPension, line(42100));
      e.add(t("QPIP on self-employment"), -r.qpipSelf);
      e.add(t("Benefits you pay back"), -r.benefitRepay, line(42200));
      e.total(t(r.refund >= 0 ? "Estimated refund" : "Estimated balance owing"), r.refund, line(r.refund >= 0 ? 48400 : 48500), t("Rounding"));
    }
    return out;
  }

  const NOTE = "Line numbers are from the 2025 tax forms, the latest published (form TP-1 for Quebec tax).";
  /** The steps as HTML. h: heading level of each step. */
  function html(r, D, known, h = 3, movedTax = 0) {
    const row = (x) => { const cls = x.kind === "info" ? "sub" : x.kind === "total" ? "total" : "";
      return `<dt class="${cls}">${x.label}${x.line ? ` <small>${t("line {n}", { n: x.line })}</small>` : ""}</dt><dd class="${cls}">${money(x.label === t("Estimated balance owing") ? -x.value : x.value)}</dd>`; };
    return `<div class="math">${steps(r, D, known, movedTax).map((g, i) => `<div class="math-step"><h${h}>${i + 1}. ${g.title}</h${h}><dl class="breakdown">${g.rows.map(row).join("")}</dl></div>`).join("")}</div>`;
  }
  function show(box, r, D, known) {
    box.hidden = !r;
    if (r) box.querySelector(".math").outerHTML = html(r, D, known);
  }

  /** For the printed reports. */
  const report = (inner) => `<section class="math-print"><h3>${t("The math, step by step")}</h3>${inner}<p class="muted">${t(NOTE)}</p></section>`;
  window.ShowMath = { steps, show, html, report };
})();
