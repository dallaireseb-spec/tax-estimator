/* "Your return, line by line" (Pro): one estimate laid out in the order of the real returns, with the line numbers, where each amount comes
   from, and a check against another tax program's totals. Own layout and wording; never a copy of a government form.
   build() is pure (tested in tests.html). Every amount is rounded to the cent, as on a return, so a total is exactly the sum of its lines.
   Line numbers: 2025 T1 and forms 428 (PDFs read 2026-12-27); TP-1: 2026 guide index (drtax.ca) and a 2025 sample return on canada.ca. Recheck when the 2026 forms come out. */
(function () {
  "use strict";
  const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s);
  const t = (s, v) => (LOC === "fr-CA" && FR[s] ? fill(FR[s], v) : (window.NRt || fill)(s, v));
  const LOC = window.NR_LOCALE || "en-CA";
  const c2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const money = (n) => (n < -0.004 ? "−" : "") + Math.abs(n).toLocaleString(LOC, { style: "currency", currency: "CAD" });
  const whole = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const pct = (n) => (n * 100).toLocaleString(LOC, { maximumFractionDigits: 3 }) + (LOC === "fr-CA" ? "\u00a0%" : "%");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** @returns { parts: [{ id, title, end, rows: [{ n, label, value, from, kind }] }], v: { "26000": amount, "Q299": amount }, refund, cwb }
   *  kind: "" (an amount), "sub" (how it was worked out), "total". n: line number, or null where the form has none. */
  function build(r, D, known, cwb = 0) {
    const m = r.math, { inc, ded, c, raw } = m, code = r.province, qc = code === "QC", prov = D.provinces[code], pc = D.provincialCredits[code] || {}, P = m.prov, F = m.fed;
    const plan = t(r.pensionLabel), name = t(prov.name), parts = [], v = {};
    const part = (id, title, q = "") => {
      const p = { id, title, rows: [], end: 0 };
      parts.push(p);
      const put = (n, label, value, from, kind) => { const x = c2(value); if (n) v[q + n] = c2((kind === "total" ? 0 : v[q + n] || 0) + x); p.rows.push({ n: n || null, label, value: x, from: from || "", kind }); return x; };
      return {
        line: (n, label, value, from) => (Math.abs(value) < 0.005 ? 0 : put(n, label, value, from, "")),
        sub: (label, value, n) => { if (Math.abs(value) >= 0.005) p.rows.push({ n: n || null, label, value: c2(value), from: "", kind: "sub" }); },
        total: (n, label, value, from) => { p.end = put(n, label, value, from, "total"); return p.end; },
      };
    };
    const brackets = (s, income, list) => {
      let low = 0;
      for (const [to, rate] of list) {
        if (income <= low) break;
        const x = Math.min(income, to) - low;
        s.sub(t(low ? "{rate} on the next {amount}" : "{rate} on the first {amount}", { rate: pct(rate), amount: whole(c2(x)) }), x * rate);
        low = to;
      }
    };
    const item = (side, k) => side.items.find((x) => x[0] === k)?.[1] || 0;
    const L = m.lump, gains = inc.capitalGains * D.capitalGainsInclusion, other = inc.other - L.severance - L.pensionRefund - L.rrspOut - L.support;
    const selfPlan = c.se.enhanced + c.se.employerHalf, selfQpip = c.qpipSelf * D.qpip.selfDeductible, repay = m.eiRepay + m.oasRepay;

    // ---------- Federal return ----------
    let s = part("income", t("Total income")), sum = 0;
    sum += s.line(10100, t("Employment income"), inc.employment, t("T4 box 14"));
    sum += s.line(11300, t("Old Age Security"), inc.oas, t("T4A(OAS) box 18"));
    sum += s.line(11400, t("CPP or QPP benefits"), inc.governmentPensions, t("T4A(P) box 20"));
    sum += s.line(11500, t("Pension income"), inc.pension, t("T4A box 16, or T4RIF box 16"));
    sum += s.line(11600, t("Pension income moved from your spouse"), Math.max(0, m.split), t("Form T1032"));
    sum += s.line(11900, t("EI benefits"), inc.eiBenefits, t("T4E box 14"));
    sum += s.line(12000, t("Dividends, with the gross-up"), m.grossEligible + m.grossNonEligible, t("T5 boxes 11 and 25"));
    s.sub(t("of which other than eligible"), m.grossNonEligible, 12010);
    sum += s.line(12100, t("Interest"), inc.interest, t("T5 box 13, and interest without a slip"));
    sum += s.line(12600, t("Rental income, after expenses"), inc.rental, t("Form T776"));
    sum += s.line(12700, t("Taxable capital gains"), gains, t("Schedule 3: half of your gains"));
    sum += s.line(12800, t("Support received"), L.support, t("The taxable part, from your agreement or court order"));
    sum += s.line(12900, t("RRSP withdrawals"), L.rrspOut, t("T4RSP box 22"));
    sum += s.line(13000, t("Severance"), L.severance, t("T4 boxes 66 and 67"));
    sum += s.line(13000, t("Pension contributions refunded to you"), L.pensionRefund, t("T4A box 18"));
    sum += s.line(13000, t("Other income"), other, t("The other amounts you entered; some slips use their own line"));
    sum += s.line(13500, t("Self-employment, after expenses"), inc.selfEmployment, t("Form T2125; line 13700 or 13900 for professionals and commissions"));
    sum += s.line(14700, t("Benefits that aren't taxed"), inc.nontaxable, t("T5007 boxes 10 and 11 (lines 14400 and 14500)"));
    const total = s.total(15000, t("Total income"), sum, t("Everything above, added up"));

    s = part("net", t("Net income")); sum = 0;
    sum += s.line(20700, t("Workplace pension"), ded.rpp, t("T4 box 20"));
    sum += s.line(20800, t("RRSP"), ded.rrsp, t("Contribution receipts and Schedule 7"));
    sum += s.line(20805, t("FHSA"), ded.fhsa, t("T4FHSA slip and Schedule 15"));
    sum += s.line(21000, t("Pension income moved to your spouse"), Math.max(0, -m.split), t("Form T1032"));
    sum += s.line(21200, t("Union dues"), ded.unionDues, t("T4 box 44, and receipts"));
    sum += s.line(21400, t("Child care, after the yearly limits"), m.childcare, t("Form T778"));
    sum += s.line(21900, t("Moving expenses"), ded.moving, t("Form T1-M"));
    sum += s.line(22000, t("Support paid"), ded.support, t("The deductible part, from your agreement or court order"));
    sum += s.line(22100, t("Investment costs"), ded.carrying, t("Your receipts"));
    sum += s.line(22200, t("{plan} on self-employment, deductible part", { plan }), selfPlan, t("Schedule 8"));
    sum += s.line(22215, t("Enhanced part of your {plan}", { plan }), c.emp.enhanced, t("Schedule 8, worked out from your pay"));
    sum += s.line(22300, t("QPIP on self-employment, deductible part"), selfQpip, t("Schedule 10"));
    sum += s.line(22900, t("Employment expenses"), ded.employmentExpenses, t("Form T777, with a signed T2200"));
    sum += s.line(23200, t("Legal fees"), ded.legal, t("Your receipts"));
    sum += s.line(23200, t("Other deductions"), ded.other, t("The other amounts you entered"));
    if (sum) sum = s.total(23300, t("Total deductions"), sum, t("Everything above, added up"));
    const before = s.total(23400, t("Net income before adjustments"), total - sum, t("Line {a} minus line {b}", { a: 15000, b: 23300 }));
    const back = s.line(23500, t("Benefits you pay back"), repay, t("EI or Old Age Security, because of your income"));
    const net = s.total(23600, t("Net income"), Math.max(0, before - back), t("Used for credits and benefits"));

    s = part("taxable", t("Taxable income")); sum = 0;
    sum += s.line(24400, t("Mission pay deduction (T4 box 43)"), m.mission, t("T4 box 43"));
    sum += s.line(25000, t("Benefits that aren't taxed, taken back out"), m.exempt, t("Same amount as line {a}", { a: 14700 }));
    sum += s.line(25300, t("Capital losses from earlier years"), m.capLoss, t("Your notice of assessment; never more than line {a}", { a: 12700 }));
    sum += s.line(25500, t("Northern residents deduction"), m.northern, t("Form T2222"));
    if (sum) sum = s.total(25700, t("Total of these deductions"), sum, t("Everything above, added up"));
    const taxable = s.total(26000, t("Taxable income"), Math.max(0, net - sum), t("The amount your tax is worked out on"));

    // The tuition line only takes what brings the tax down to zero; the rest is kept for later years (Schedule 11).
    const tuitionUsed = (amount, tuition, income, gross, rate, first) => Math.min(tuition, Math.max(0, (income <= first ? income : gross / rate) - amount));
    s = part("credits", t("Federal credits")); sum = 0;
    const fi = (k) => item(F, k);
    sum += s.line(30000, t("Basic personal amount"), fi("basic"), t("Everyone gets this; a little less at high incomes"));
    sum += s.line(30100, t("Age amount"), fi("age"), t("65 or older; shrinks as net income rises"));
    sum += s.line(30300, t("Spouse or partner amount"), fi("spouse"), t("Schedule 5, from your partner's line 23600"));
    sum += s.line(30400, t("Eligible dependant amount"), fi("dependant"), t("Schedule 5"));
    sum += s.line(30450, t("Caregiver amount"), fi("caregiver"), t("Schedule 5"));
    sum += s.line(30500, t("Caregiver amount for children under 18"), raw.kidCaregiver, t("Schedule 5"));
    sum += s.line(30800, t("{plan} from your pay, base part", { plan }), fi("cpp"), t("T4 box 16 or 17, through Schedule 8"));
    sum += s.line(31000, t("{plan} on self-employment, base part", { plan }), fi("cppSelf"), t("Schedule 8"));
    sum += s.line(31200, t("EI premiums"), fi("ei"), t("T4 box 18, up to the year's maximum"));
    sum += s.line(31205, t("QPIP premiums"), c.qpip, t("T4 box 55"));
    sum += s.line(31215, t("QPIP premiums on self-employment"), fi("qpip") - c.qpip, t("Schedule 10"));
    sum += s.line(31220, t("Volunteer firefighter or rescuer amount"), fi("volunteer"), t("Line 31240 for search and rescue"));
    sum += s.line(31260, t("Canada employment amount"), fi("employment"), t("Everyone with a job gets this"));
    sum += s.line(31270, t("Home buyers' amount"), fi("home"), t("First home bought in the year"));
    sum += s.line(31285, t("Home accessibility expenses"), fi("access"), t("Your receipts"));
    sum += s.line(31300, t("Adoption expenses"), fi("adoption"), t("Your receipts"));
    sum += s.line(31400, t("Pension income amount"), fi("pension"), t("On eligible pension income"));
    sum += s.line(31600, t("Disability amount"), fi("disability"), t("Needs an approved form T2201"));
    sum += s.line(31800, t("Disability amount from a child"), raw.kidDisability, t("Needs an approved form T2201 for the child"));
    const upTo101 = sum;
    sum += s.line(31900, t("Student loan interest"), fi("loan"), t("Statement from your student loan"));
    const tu = tuitionUsed(upTo101, fi("tuition"), taxable, F.gross, F.rate, D.federal.brackets[0][0]);
    sum += s.line(32300, t("Tuition"), tu, t("T2202, through Schedule 11"));
    s.sub(t("Tuition you don't need this year: kept for later, or moved to family"), fi("tuition") - tu);
    sum += s.line(32600, t("Amounts from your spouse or partner"), fi("transfer"), t("Schedule 2"));
    if (raw.medical) s.sub(t("Medical expenses you paid"), raw.medical, 33099);
    sum += s.line(33200, t("Medical expenses, after the minimum"), fi("medical"), t("Your receipts, minus 3% of net income or the yearly minimum"));
    const amounts = s.total(33500, t("Total credit amounts"), sum, t("Everything above, added up"));
    const at = s.line(33800, t("Credit amounts times {rate}", { rate: pct(F.rate) }), amounts * F.rate, t("Line {a} × {rate}", { a: 33500, rate: pct(F.rate) }));
    if (raw.donations) s.sub(t("Donations that count"), raw.donations, 34000);
    const gift = s.line(34900, t("Donation credit"), F.donation, t("Schedule 9"));
    const topUp = s.line(34990, t("Top-up tax credit"), D.federal.topUpRate * Math.max(0, amounts + Math.min(raw.donations, D.credits.donationFirst) - D.federal.brackets[0][0]), t("Only with very large credits"));
    const credits = s.total(35000, t("Total federal credits"), at + gift + topUp, t("These come straight off your tax"));

    s = part("federal", t("Federal tax"));
    brackets(s, taxable, D.federal.brackets);
    const gross = s.line(40400, t("Tax on your taxable income"), F.gross, t("The brackets above, added up"));
    s.line(35000, t("Total federal credits"), -credits, t("From the part above")); v[35000] = credits;
    const dtc = s.line(40425, t("Dividend tax credit"), -F.dividend, t("T5 boxes 12 and 26")); if (dtc) v[40425] = -dtc;
    const basic = s.total(42900, t("Basic federal tax"), Math.max(0, gross - credits + dtc), t("Never below zero"));
    const fed = s.total(42000, t("Net federal tax"), basic, qc ? t("The Quebec abatement comes off later, on line {a}", { a: 44000 }) : t("Same as line {a} unless you have less common credits", { a: 42900 }));

    // ---------- Provincial tax, outside Quebec ----------
    let provTax = 0;
    if (!qc) {
      const form = t("form {f}", { f: code + "428" }), pi = (k) => item(P, k);
      s = part("prov", t("{prov} tax ({form})", { prov: name, form })); sum = 0;
      brackets(s, taxable, prov.brackets);
      const pGross = s.line(null, t("Tax on your taxable income"), P.gross, t("The {prov} brackets above, added up", { prov: name }));
      sum += s.line(58040, t("Basic personal amount"), pi("basic"), t("{prov}'s own amount", { prov: name }));
      sum += s.line(58080, t("Age amount"), pi("age") - raw.senior, t("65 or older; shrinks as net income rises"));
      sum += s.line(58120, t("Spouse or partner amount"), pi("spouse"), t("From your partner's net income"));
      sum += s.line(58160, t("Eligible dependant amount"), pi("dependant"), t("From the dependant's net income"));
      sum += s.line(raw.infirm ? 58200 : { ON: 58185, BC: 58175, YT: 58180 }[code] || 58400, t("Caregiver amount"), pi("caregiver"), raw.infirm ? t("This line also raises Manitoba's family tax benefit") : { ON: 1, BC: 1, YT: 1 }[code] ? "" : t("Line 58200 instead if they don't live with you"));
      sum += s.line(58189, t("Caregiver amount for children under 18"), raw.provKidCaregiver, t("Same amount as line {a}", { a: 30500 }));
      sum += s.line(58210, t("Amount for each child"), code === "SK" ? pi("children") : 0, t("Children under 18"));
      sum += s.line(58220, t("Senior supplement"), raw.senior, t("65 or older"));
      sum += s.line(58230, t("Amount for young children"), code === "SK" ? 0 : pi("children"), t("Children under 6"));
      sum += s.line(58240, t("{plan} from your pay, base part", { plan }), pi("cpp"), t("Same amount as line {a}", { a: 30800 }));
      sum += s.line(58280, t("{plan} on self-employment, base part", { plan }), pi("cppSelf"), t("Same amount as line {a}", { a: 31000 }));
      sum += s.line(58300, t("EI premiums"), pi("ei"), t("Same amount as line {a}", { a: 31200 }));
      sum += s.line(58310, t("Canada employment amount"), pi("employment"), t("Same amount as line {a}", { a: 31260 }));
      sum += s.line(58315, t("Volunteer firefighter or rescuer amount"), raw.provVolunteer, t("Line 58316 for search and rescue"));
      sum += s.line(58320, t("Child care amount"), raw.provChildcare, t("Same amount as line {a}", { a: 21400 }));
      sum += s.line(58330, t("Adoption expenses"), raw.provAdoption, t("Your receipts"));
      sum += s.line(58357, t("Home buyers' amount"), pi("home"), t("First home bought in the year"));
      sum += s.line(58360, t("Pension income amount"), pi("pension"), t("On eligible pension income"));
      sum += s.line(58440, t("Disability amount"), pi("disability"), t("Needs an approved form T2201"));
      sum += s.line(58480, t("Disability amount from a child"), pi("childDis") - raw.provKidCaregiver, t("Needs an approved form T2201 for the child"));
      const upTo = sum;
      sum += s.line(58520, t("Student loan interest"), raw.loan, t("Same amount as line {a}", { a: 31900 }));
      const pt = tuitionUsed(upTo, pi("tuition"), taxable, P.gross, P.rate, prov.brackets[0][0]);
      sum += s.line(58560, t("Tuition"), pt, t("Schedule {f}", { f: code + "(S11)" }));
      s.sub(t("Tuition you don't need this year: kept for later, or moved to family"), pi("tuition") - pt);
      sum += s.line(58640, t("Amounts from your spouse or partner"), pi("transfer"), t("Schedule {f}", { f: code + "(S2)" }));
      sum += s.line(61470, t("Family tax benefit"), pi("family"), t("Schedule {f}", { f: "MB428-A" }));
      sum += s.line(58769, t("Medical expenses, after the minimum"), pi("medical"), t("Same receipts as line {a}, with {prov}'s own minimum", { a: 33099, prov: name }));
      const pAmounts = s.total(58800, t("Total credit amounts"), sum, t("Everything above, added up"));
      const pAt = s.line(58840, t("Credit amounts times {rate}", { rate: pct(P.rate) }), pAmounts * P.rate, t("Line {a} × {rate}", { a: 58800, rate: pct(P.rate) }));
      const pGift = s.line(58969, t("Donation credit"), P.donation, t("Same donations as Schedule 9, at {prov}'s rates", { prov: name }));
      const pCredits = s.total(61500, t("Total {prov} credits", { prov: name }), pAt + pGift, t("These come straight off your tax"));
      let left = s.total(null, t("Tax after these credits"), Math.max(0, pGross - pCredits), t("Never below zero"));
      const off = (n, label, amount, from) => { const x = Math.min(left, c2(amount)); s.line(n, label, -x, from); if (n && x) v[n] = x; left = c2(left - x); };
      left = c2(left + s.line(null, t("Ontario surtax"), P.surtax, t("An extra tax on higher Ontario tax")));
      off(61520, t("Dividend tax credit"), P.dividend, t("At {prov}'s rates", { prov: name }));
      off(61545, t("Alberta supplemental tax credit"), P.topUp, t("Only with very large credits"));
      off(62290, t("Volunteer firefighter or rescuer credit"), P.cuts.volunteer || 0, t("A fixed amount off the tax"));
      off(null, code === "ON" ? t("Ontario tax reduction") : t("{prov} tax reduction", { prov: name }), P.cuts.basic || 0, t("For lower incomes"));
      off(null, t("Low-income tax reduction"), P.cuts.lowIncome || 0, t("For lower family incomes"));
      off(62140, t("Ontario credit for low-income workers (LIFT)"), P.cuts.lift || 0, t("Schedule {f}", { f: "ON428-A" }));
      off(null, t("Age tax credit"), P.cuts.senior || 0, t("65 or older with a low taxable income"));
      left = c2(left + s.line(null, t("Ontario Health Premium"), P.healthPremium, t("Based on taxable income")));
      provTax = s.total(42800, t("{prov} tax", { prov: name }), left, t("Goes on line 42800 of your federal return"));
    }

    // ---------- What the federal return adds up to ----------
    const over = { cpp: c2(c.overCpp), ei: c2(c.overEi), qpip: c2(c.overQpip) }, paid = m.withheld + m.instalments;
    s = part("end", qc ? t("Federal total") : known ? t(r.refund >= 0 ? "Your refund" : "What you owe") : t("Total payable")); sum = 0;
    sum += s.line(42000, t("Net federal tax"), fed, t("From the part above")); v[42000] = fed;
    if (!qc) sum += s.line(42100, t("{plan} on self-employment", { plan }), r.selfEmployedPension, t("Schedule 8, both halves"));
    sum += s.line(42200, t("Benefits you pay back"), repay, t("Same amount as line {a}", { a: 23500 }));
    if (provTax) { sum += s.line(42800, t("{prov} tax", { prov: name }), provTax, t("From the part above")); v[42800] = provTax; }
    const payable = s.total(43500, t("Total payable"), sum, t("Everything above, added up")); sum = 0;
    if (!qc && known) {
      sum += s.line(43700, t("Income tax already deducted"), m.withheld, t("Box 22 of all your slips"));
    }
    if (qc) sum += s.line(44000, t("Quebec abatement ({rate})", { rate: pct(D.federal.quebecAbatement) }), basic * D.federal.quebecAbatement, t("Line {a} × {rate}", { a: 42900, rate: pct(D.federal.quebecAbatement) }));
    if (!qc) sum += s.line(44800, t("CPP overpaid"), over.cpp, t("More than the year's maximum came off your pay"));
    sum += s.line(45000, t("EI overpaid"), over.ei, t("More than the year's maximum came off your pay"));
    sum += s.line(45200, t("Refundable medical expense supplement"), r.medicalSupplement, t("For workers with lower incomes"));
    sum += s.line(45350, t("Canada training credit"), raw.training, t("Schedule 11"));
    sum += s.line(45355, t("Multigenerational home renovation credit"), raw.multigen, t("Schedule 12"));
    sum += s.line(46900, t("Teacher school supplies credit"), raw.educator, t("25% of your receipts, up to $1,000"));
    if (!qc) sum += s.line(47900, t("Refundable {prov} credits", { prov: name }), raw.prov, t("Form {f}", { f: `${code}${code === "PE" ? "428" : "479"}` }));
    if (!qc && known) sum += s.line(47600, t("Instalments paid"), m.instalments, t("Your payments to the CRA"));
    const fedBack = sum || known ? s.total(48200, qc || !known ? t("Credits paid to you") : t("Total credits and tax paid"), sum, t("Everything above, added up")) : 0;
    let refund = c2(fedBack - payable);
    parts.at(-1).end = qc ? -refund : payable;   // shown on the closed section; the refund line below replaces it
    if (!qc && known) s.total(refund >= 0 ? 48400 : 48500, t(refund >= 0 ? "Estimated refund" : "Estimated balance owing"), Math.abs(refund), t("Line {a} minus line {b}", refund >= 0 ? { a: 48200, b: 43500 } : { a: 43500, b: 48200 }));

    // ---------- Quebec return ----------
    if (qc) {
      const q = P.qc, qs = r.math.qSplit;
      s = part("qnet", t("Quebec return: net income"), "Q"); sum = 0;
      sum += s.line(101, t("Employment income"), inc.employment, t("RL-1 box A"));
      sum += s.line(111, t("EI benefits"), inc.eiBenefits, t("T4E box 14; line 110 for QPIP benefits"));
      sum += s.line(114, t("Old Age Security"), inc.oas, t("T4A(OAS) box 18"));
      sum += s.line(119, t("CPP or QPP benefits"), inc.governmentPensions, t("T4A(P) box 20, or your RL-2"));
      sum += s.line(122, t("Pension income"), inc.pension, t("RL-2 boxes A and B"));
      sum += s.line(123, t("Pension income moved from your spouse"), Math.max(0, qs), t("Schedule {f}", { f: "Q" }));
      sum += s.line(128, t("Dividends, with the gross-up"), m.grossEligible + m.grossNonEligible, t("RL-3 box B"));
      sum += s.line(130, t("Interest"), inc.interest, t("RL-3 box D"));
      sum += s.line(136, t("Rental income, after expenses"), inc.rental, t("Same amount as line {a}", { a: 12600 }));
      sum += s.line(139, t("Taxable capital gains"), gains, t("Schedule {f}", { f: "G" }));
      sum += s.line(142, t("Support received"), L.support, t("Same amount as line {a}", { a: 12800 }));
      sum += s.line(148, t("Benefits that aren't taxed"), inc.nontaxable, t("RL-5; line 147 for social assistance"));
      sum += s.line(154, t("RRSP withdrawals"), L.rrspOut, t("RL-2; some boxes go on line 122"));
      sum += s.line(154, t("Severance"), L.severance, t("RL-1 box O"));
      sum += s.line(154, t("Pension contributions refunded to you"), L.pensionRefund, t("RL-2; some boxes go on line 122"));
      sum += s.line(154, t("Other income"), other, t("The other amounts you entered; some slips use their own line"));
      sum += s.line(164, t("Self-employment, after expenses"), inc.selfEmployment, t("Same amount as line {a}", { a: 13500 }));
      const qt = s.total(199, t("Total income"), sum, t("Everything above, added up")); sum = 0;
      sum += s.line(201, t("Deduction for workers"), P.workers, t("{rate} of your work income, up to a maximum", { rate: pct(prov.workerDeduction.rate) }));
      sum += s.line(205, t("Workplace pension"), ded.rpp, t("RL-1 box D"));
      sum += s.line(207, t("Employment expenses"), ded.employmentExpenses, t("Same amount as line {a}", { a: 22900 }));
      sum += s.line(214, t("RRSP"), ded.rrsp, t("Same amount as line {a}", { a: 20800 }));
      sum += s.line(215, t("FHSA"), ded.fhsa, t("Same amount as line {a}", { a: 20805 }));
      sum += s.line(225, t("Support paid"), ded.support, t("Same amount as line {a}", { a: 22000 }));
      sum += s.line(228, t("Moving expenses"), ded.moving, t("Same amount as line {a}", { a: 21900 }));
      sum += s.line(231, t("Investment costs"), ded.carrying, t("Same amount as line {a}", { a: 22100 }));
      sum += s.line(236, t("Northern residents deduction"), m.northern, t("Same amount as line {a}", { a: 25500 }));
      sum += s.line(245, t("Pension income moved to your spouse"), Math.max(0, -qs), t("Schedule {f}", { f: "Q" }));
      sum += s.line(248, t("QPP and QPIP deduction"), c.emp.enhanced + selfPlan + selfQpip, t("Same amounts as lines 22200, 22215 and 22300"));
      sum += s.line(250, t("Benefits you pay back"), repay, t("Same amount as line {a}", { a: 23500 }));
      sum += s.line(250, t("Legal fees"), ded.legal, t("Same amount as line {a}", { a: 23200 }));
      sum += s.line(250, t("Other deductions"), ded.other, t("The other amounts you entered"));
      if (sum) sum = s.total(254, t("Total deductions"), sum, t("Everything above, added up"));
      const add = s.line(260, t("Investment costs added back"), raw.investBack, t("Costs count only up to your investment income"));
      const qn = s.total(275, t("Net income"), Math.max(0, qt - sum + add), t("Used for Quebec's credits and benefits"));

      s = part("qtaxable", t("Quebec return: taxable income"), "Q"); sum = 0;
      sum += s.line(290, t("Capital losses from earlier years"), m.capLoss, t("Same amount as line {a}", { a: 25300 }));
      sum += s.line(295, t("Benefits that aren't taxed, taken back out"), m.exempt, t("Same amount as line {a}", { a: 14700 }));
      sum += s.line(297, t("Mission pay deduction (T4 box 43)"), m.mission, t("Same amount as line {a}", { a: 24400 }));
      if (sum) sum = s.total(298, t("Total of these deductions"), sum, t("Everything above, added up"));
      const qx = s.total(299, t("Taxable income"), Math.max(0, qn - sum), t("The amount your Quebec tax is worked out on"));

      s = part("qcredits", t("Quebec return: credits"), "Q"); sum = 0;
      sum += s.line(350, t("Basic personal amount"), item(P, "basic"), t("Everyone gets this"));
      sum += s.line(361, t("Age, living alone and retirement income"), q.senior, t("Schedule {f}", { f: "B" }));
      sum += s.line(376, t("Disability amount"), q.disability, t("Needs Quebec's own approved form"));
      sum = s.total(377, t("Total credit amounts"), sum, t("Everything above, added up"));
      let qc1 = s.line("377.1", t("Credit amounts times {rate}", { rate: pct(P.rate) }), sum * P.rate, t("Line {a} × {rate}", { a: 377, rate: pct(P.rate) }));
      s.sub(t("Medical expenses, after 3% of family income"), q.medical, 381); s.sub(t("Student loan interest"), q.loan, 385);
      qc1 += s.line(389, t("Medical and student loan credit"), q.medical * q.medicalRate + q.loan * 0.2, t("{rate} of lines {a} and {b}", { rate: pct(q.medicalRate), a: 381, b: 385 }));
      qc1 += s.line(390, t("Volunteer firefighter or rescuer credit"), q.volunteer, t("{rate} of Quebec's fixed amount", { rate: pct(P.rate) }));
      qc1 += s.line(391, t("Career extension credit"), q.career, t("For workers 65 or older"));
      qc1 += s.line(395, t("Donation credit"), P.donation, t("Schedule {f}", { f: "V" }));
      qc1 += s.line(396, t("Home buyers' credit"), q.home, t("First home bought in the year"));
      qc1 += s.line(397, t("Union dues credit"), q.dues, t("RL-1 box F, at {rate}", { rate: pct(prov.ownCredits.duesRate) }));
      qc1 += s.line(398, t("Tuition credit"), q.tuition, t("Schedule {f}", { f: "T" }));
      const qcr = s.total(399, t("Total Quebec credits"), qc1, t("These come straight off your tax"));

      s = part("qtax", t("Quebec return: tax"), "Q");
      brackets(s, qx, prov.brackets);
      const qg = s.line(401, t("Tax on your taxable income"), P.gross, t("The Quebec brackets above, added up"));
      s.line(406, t("Total Quebec credits"), -qcr, t("From the part above"));
      const q413 = s.total(413, t("Tax after these credits"), Math.max(0, qg - qcr), t("Never below zero"));
      const qd = s.line(415, t("Dividend tax credit"), -Math.min(q413, P.dividend), t("RL-3 box C"));
      const q430 = c2(q413 + qd), tr = c2(Math.max(0, P.own - q.career - q.home - (q.medical * q.medicalRate + q.loan * 0.2 + q.tuition + q.dues + q.volunteer + (q.senior + q.disability) * P.rate)));
      const qm = s.line(431, t("Credits moved from your spouse"), -Math.min(q430, tr), t("From your spouse's Quebec return"));
      sum = s.total(432, t("Quebec tax"), q430 + qm, t("Before contributions and advance payments")); const qTax = sum;
      sum += s.line(439, t("QPIP on self-employment"), r.qpipSelf, t("Schedule {f}", { f: "R" }));
      sum += s.line(441, t("Child care credit received in advance"), r.qcChildcareAdvance, t("RL-19 slip"));
      sum += s.line(445, t("QPP on self-employment"), r.selfEmployedPension, t("Both halves"));
      const qPay = s.total(450, t("Quebec tax and contributions"), sum, t("Everything above, added up")); sum = 0;
      sum += s.line(452, t("QPP overpaid"), over.cpp, t("More than the year's maximum came off your pay"));
      sum += s.line(455, t("Quebec child care credit"), r.qcChildcare, t("Schedule {f}", { f: "C" }));
      sum += s.line(457, t("QPIP overpaid"), over.qpip, t("More than the year's maximum came off your pay"));
      const qBack = c2(sum);

      s = part("both", known ? t(r.refund >= 0 ? "Both returns together: your refund" : "Both returns together: what you owe") : t("Both returns together")); sum = 0;
      s.line(null, t("Federal total"), refund, t("Line {a} minus line {b}", { a: 48200, b: 43500 }));
      s.line(null, t("Quebec tax and contributions"), -qPay, t("Line {a} of the Quebec return", { a: 450 }));
      s.line(null, t("Quebec credits paid to you"), qBack, t("Lines 452, 455 and 457"));
      if (known) {
        s.line(null, t("Income tax already deducted"), m.withheld, t("T4 box 22 goes on line 43700 (federal); RL-1 box E goes on line 451 (Quebec)"));
        s.line(null, t("Instalments paid"), m.instalments, t("Line 47600 (federal) and line 453 (Quebec)"));
      }
      refund = c2(refund - qPay + qBack + (known ? paid : 0));
      if (known) s.total(null, t(refund >= 0 ? "Estimated refund" : "Estimated balance owing"), Math.abs(refund), t("Each return has its own refund or balance"));
      else s.total(null, t("Total payable"), -refund, t("Before the tax already taken off your pay"));
      v.Q432 = qTax;
    }
    return { parts, v, refund, cwb: c2(cwb) };
  }

  const WARN = "Estimate only. Don't send this to the CRA or Revenu Québec. File with certified software.";
  const NOTE = "Lines that would be zero are left out. Line numbers are from the 2025 federal and provincial forms and the 2026 Quebec guide; we check them again when the 2026 forms are out.";
  const LEFT = "Not worked out here: split income tax, minimum tax, foreign tax credits, political donations, investment tax credits, the lifetime capital gains exemption, and provincial credits for rent, property tax, children's activities or care at home. If one applies to you, your real return will differ on those lines.";
  const LEFTQ = "Not worked out here: split income tax, minimum tax, foreign tax credits, political donations, the lifetime capital gains exemption, Quebec's drug plan premium (line 447), health services fund (line 446) and work premium (line 456). If one applies to you, your real return will differ on those lines.";
  const cwbText = (b) => (b.cwb ? `<p class="small">${t("You may also get about {a} from the Canada Workers Benefit (line 45300). It isn't counted in the total above, but tax software will add it to line 48200.", { a: money(b.cwb) })}</p>` : "");
  const table = (p) => `<table><thead><tr><th scope="col">${t("Line")}</th><th scope="col">${t("What it is")}</th><th scope="col">${t("Amount")}</th></tr></thead><tbody>${p.rows.map((x) =>
    `<tr class="${x.kind}"><td>${x.n || ""}</td><td>${esc(x.label)}${x.from ? `<small>${esc(x.from)}</small>` : ""}</td><td>${money(x.value)}</td></tr>`).join("")}</tbody></table>`;
  const foot = (b, qc) => `${cwbText(b)}<p class="small muted">${t(qc ? LEFTQ : LEFT)}</p><p class="small muted">${t(NOTE)}</p>`;

  /** On screen: one section per part, closed until opened. open: ids that stay open. */
  function html(b, qc, open = []) {
    return b.parts.map((p) => `<details class="ret-part" data-part="${p.id}"${open.includes(p.id) ? " open" : ""}><summary><span>${esc(p.title)}</span><b>${money(p.end)}</b></summary>${table(p)}</details>`).join("") + foot(b, qc);
  }
  /** For the PDF report. */
  const report = (b, qc) => `<section class="ret-print"><h3>${t("Your return, line by line")}</h3><p><strong>${t(WARN)}</strong></p>${b.parts.map((p) => `<div class="ret-block"><h4>${esc(p.title)}</h4>${table(p)}</div>`).join("")}${foot(b, qc)}</section>`;

  // ---------- Check against another program ----------
  const KEYS = { all: ["15000", "23600", "26000", "35000", "42000", "42800", "43500", "48200"], qc: ["15000", "23600", "26000", "35000", "42000", "Q199", "Q275", "Q299", "Q399", "Q450"] };
  const HINTS = {
    15000: "An income amount is missing or typed differently. Compare each slip in the first part.",
    23600: "A deduction is missing or different: RRSP, workplace pension, union dues, child care.",
    26000: "Look at capital losses, the northern deduction and benefits that aren't taxed.",
    35000: "A credit is missing on one side. Open Federal credits and compare the lines.",
    42000: "The credits match, so look at dividends and less common credits.",
    42800: "Check the province, then compare its credits one by one.",
    43500: "Look at CPP on self-employment and benefits you pay back.",
    48200: "Compare the tax deducted, instalments and credits paid to you. The Canada Workers Benefit isn't counted here.",
    Q199: "An income amount is missing or typed differently on the Quebec side.",
    Q275: "A deduction is missing or different on the Quebec side.",
    Q299: "Look at capital losses and benefits that aren't taxed.",
    Q399: "A Quebec credit is missing on one side. Open Quebec return: credits and compare.",
    Q450: "Look at the drug plan premium (line 447) and the health services fund, which we don't work out.",
  };
  const keys = (qc, known) => KEYS[qc ? "qc" : "all"].filter((k) => k !== "48200" || known);
  const lineName = (k) => (k[0] === "Q" ? t("Quebec line {n}", { n: k.slice(1) }) : t("Line {n}", { n: k }));
  /** theirs: { key: number }. The first total that is off by more than $1 is where to look; later ones usually follow from it. */
  function compare(b, theirs, list) {
    const rows = list.filter((k) => theirs[k] != null).map((k) => ({ k, ours: b.v[k] || 0, theirs: theirs[k], diff: c2(theirs[k] - (b.v[k] || 0)) }));
    return { rows, first: rows.find((x) => Math.abs(x.diff) > 1) || null };
  }
  function compareHtml(b, theirs, list) {
    const { rows, first } = compare(b, theirs, list);
    if (!rows.length) return "";
    if (!first) return `<p class="ret-ok"><b>${t("Everything you typed matches, within $1.")}</b></p>`;
    return `<p class="ret-off"><b>${t("The first difference is on {line}: they have {a}, we have {b}.", { line: lineName(first.k).replace(/^L/, "l"), a: money(first.theirs), b: money(first.ours) })}</b> ${t(HINTS[first.k])} ${t("Fix this one first: the lines after it usually follow.")}</p>`;
  }

  // French for this tool only; words shared with other pages are in js/i18n.js.
  const FR = {
    "25% of your receipts, up to $1,000": "25 % de vos reçus, jusqu'à 1 000 $",
    "65 or older": "65 ans ou plus",
    "65 or older; shrinks as net income rises": "65 ans ou plus; diminue quand le revenu net augmente",
    "A Quebec credit is missing on one side. Open Quebec return: credits and compare.": "Il manque un crédit du Québec d'un côté. Ouvrez Déclaration du Québec : crédits et comparez.",
    "A credit is missing on one side. Open Federal credits and compare the lines.": "Il manque un crédit d'un côté. Ouvrez Crédits fédéraux et comparez les lignes.",
    "A deduction is missing or different on the Quebec side.": "Il manque une déduction, ou elle est différente, du côté du Québec.",
    "A deduction is missing or different: RRSP, workplace pension, union dues, child care.": "Il manque une déduction, ou elle est différente : REER, régime de pension, cotisations syndicales, frais de garde.",
    "A fixed amount off the tax": "Un montant fixe retiré de l'impôt",
    "Age, living alone and retirement income": "Âge, personne vivant seule et revenus de retraite",
    "Amount for each child": "Montant pour chaque enfant",
    "Amount for young children": "Montant pour jeunes enfants",
    "An extra tax on higher Ontario tax": "Un impôt de plus quand l'impôt de l'Ontario est élevé",
    "An income amount is missing or typed differently on the Quebec side.": "Il manque un revenu, ou il est entré différemment, du côté du Québec.",
    "An income amount is missing or typed differently. Compare each slip in the first part.": "Il manque un revenu, ou il est entré différemment. Comparez chaque feuillet dans la première partie.",
    "At {prov}'s rates": "Aux taux de votre province ou territoire",
    "Based on taxable income": "Selon le revenu imposable",
    "Basic federal tax": "Impôt fédéral de base",
    "Before contributions and advance payments": "Avant les cotisations et les versements anticipés",
    "Before the tax already taken off your pay": "Avant l'impôt déjà retenu sur votre paie",
    "Both halves": "Les deux moitiés",
    "Both returns together": "Les deux déclarations ensemble",
    "Both returns together: what you owe": "Les deux déclarations ensemble : ce que vous devez",
    "Both returns together: your refund": "Les deux déclarations ensemble : votre remboursement",
    "Box 22 of all your slips": "Case 22 de tous vos feuillets",
    "CPP overpaid": "RPC payé en trop",
    "Career extension credit": "Crédit pour prolongation de carrière",
    "Caregiver amount for children under 18": "Montant pour aidant naturel, enfants de moins de 18 ans",
    "Check the province, then compare its credits one by one.": "Vérifiez la province, puis comparez ses crédits un par un.",
    "Child care amount": "Montant pour frais de garde d'enfants",
    "Child care credit received in advance": "Crédit pour frais de garde reçu à l'avance",
    "Children under 18": "Enfants de moins de 18 ans",
    "Children under 6": "Enfants de moins de 6 ans",
    "Compare the tax deducted, instalments and credits paid to you. The Canada Workers Benefit isn't counted here.": "Comparez l'impôt retenu, les acomptes et les crédits qui vous sont versés. L'Allocation canadienne pour les travailleurs n'est pas comptée ici.",
    "Contribution receipts and Schedule 7": "Reçus de cotisation et annexe 7",
    "Costs count only up to your investment income": "Les frais comptent seulement jusqu'à vos revenus de placement",
    "Credit amounts times {rate}": "Montants multipliés par {rate}",
    "Credits moved from your spouse": "Crédits transférés de votre conjoint",
    "Credits paid to you": "Crédits qui vous sont versés",
    "Disability amount from a child": "Montant pour personnes handicapées, pour un enfant",
    "Donations that count": "Dons admissibles",
    "EI or Old Age Security, because of your income": "AE ou Sécurité de la vieillesse, à cause de votre revenu",
    "EI overpaid": "AE payée en trop",
    "Each return has its own refund or balance": "Chaque déclaration a son propre remboursement ou solde",
    "Estimate only. Don't send this to the CRA or Revenu Québec. File with certified software.": "Estimation seulement. N'envoyez pas ceci à l'ARC ni à Revenu Québec. Produisez votre déclaration avec un logiciel certifié.",
    "Everyone gets this": "Tout le monde y a droit",
    "Everyone gets this; a little less at high incomes": "Tout le monde y a droit; un peu moins si le revenu est élevé",
    "Everyone with a job gets this": "Toute personne qui a un emploi y a droit",
    "Everything above, added up": "Total des lignes ci-dessus",
    "Everything you typed matches, within $1.": "Tout ce que vous avez entré concorde, à 1 $ près.",
    "Federal credits": "Crédits fédéraux",
    "Federal total": "Total fédéral",
    "First home bought in the year": "Première habitation achetée dans l'année",
    "Fix this one first: the lines after it usually follow.": "Corrigez celle-ci en premier : les lignes suivantes en dépendent souvent.",
    "For lower family incomes": "Pour les revenus familiaux plus bas",
    "For lower incomes": "Pour les revenus plus bas",
    "For workers 65 or older": "Pour les travailleurs de 65 ans ou plus",
    "For workers with lower incomes": "Pour les travailleurs à plus faible revenu",
    "Form T1-M": "Formulaire T1-M",
    "Form T1032": "Formulaire T1032",
    "Form T2125; line 13700 or 13900 for professionals and commissions": "Formulaire T2125; ligne 13700 ou 13900 pour les professions libérales et les commissions",
    "Form T2222": "Formulaire T2222",
    "Form T776": "Formulaire T776",
    "Form T777, with a signed T2200": "Formulaire T777, avec un T2200 signé",
    "Form T778": "Formulaire T778",
    "From the dependant's net income": "Selon le revenu net de la personne à charge",
    "From the part above": "De la partie ci-dessus",
    "From your partner's net income": "Selon le revenu net de votre conjoint",
    "From your spouse's Quebec return": "De la déclaration du Québec de votre conjoint",
    "Goes on line 42800 of your federal return": "À reporter à la ligne 42800 de votre déclaration fédérale",
    "Home buyers' credit": "Crédit pour l'achat d'une habitation",
    "Investment costs added back": "Frais de placement rajoutés",
    "Line 31240 for search and rescue": "Ligne 31240 pour la recherche et le sauvetage",
    "Line 47600 (federal) and line 453 (Quebec)": "Ligne 47600 (fédéral) et ligne 453 (Québec)",
    "Line 58200 instead if they don't live with you": "Plutôt la ligne 58200 si la personne n'habite pas avec vous",
    "Line 58316 for search and rescue": "Ligne 58316 pour la recherche et le sauvetage",
    "Line {a} minus line {b}": "Ligne {a} moins ligne {b}",
    "Line {a} of the Quebec return": "Ligne {a} de la déclaration du Québec",
    "Line {a} × {rate}": "Ligne {a} × {rate}",
    "Line {n}": "Ligne {n}",
    "Lines 452, 455 and 457": "Lignes 452, 455 et 457",
    "Lines that would be zero are left out. Line numbers are from the 2025 federal and provincial forms and the 2026 Quebec guide; we check them again when the 2026 forms are out.": "Les lignes qui seraient à zéro ne sont pas affichées. Les numéros de ligne viennent des formulaires fédéraux et provinciaux de 2025 et du guide du Québec de 2026; nous les vérifierons de nouveau à la sortie des formulaires de 2026.",
    "Look at CPP on self-employment and benefits you pay back.": "Regardez le RPC sur le travail autonome et les prestations à rembourser.",
    "Look at capital losses and benefits that aren't taxed.": "Regardez les pertes en capital et les prestations non imposables.",
    "Look at capital losses, the northern deduction and benefits that aren't taxed.": "Regardez les pertes en capital, la déduction pour régions éloignées et les prestations non imposables.",
    "Look at the drug plan premium (line 447) and the health services fund, which we don't work out.": "Regardez la prime d'assurance médicaments (ligne 447) et le Fonds des services de santé, que nous ne calculons pas.",
    "Medical and student loan credit": "Crédit pour frais médicaux et prêt étudiant",
    "Medical expenses you paid": "Frais médicaux payés",
    "Medical expenses, after 3% of family income": "Frais médicaux, après 3 % du revenu familial",
    "More than the year's maximum came off your pay": "Plus que le maximum annuel a été retenu sur votre paie",
    "Multigenerational home renovation credit": "Crédit pour la rénovation d'habitations multigénérationnelles",
    "Needs Quebec's own approved form": "Exige le formulaire approuvé du Québec",
    "Needs an approved form T2201": "Exige un formulaire T2201 approuvé",
    "Needs an approved form T2201 for the child": "Exige un formulaire T2201 approuvé pour l'enfant",
    "Net federal tax": "Impôt fédéral net",
    "Net income": "Revenu net",
    "Net income before adjustments": "Revenu net avant rajustements",
    "Never below zero": "Jamais sous zéro",
    "Not worked out here: split income tax, minimum tax, foreign tax credits, political donations, investment tax credits, the lifetime capital gains exemption, and provincial credits for rent, property tax, children's activities or care at home. If one applies to you, your real return will differ on those lines.": "Non calculés ici : l'impôt sur le revenu fractionné, l'impôt minimum, les crédits pour impôt étranger, les contributions politiques, les crédits d'impôt à l'investissement, l'exonération cumulative des gains en capital et les crédits provinciaux pour le loyer, l'impôt foncier, les activités des enfants ou les soins à domicile. Si l'un d'eux vous concerne, votre vraie déclaration sera différente à ces lignes.",
    "Not worked out here: split income tax, minimum tax, foreign tax credits, political donations, the lifetime capital gains exemption, Quebec's drug plan premium (line 447), health services fund (line 446) and work premium (line 456). If one applies to you, your real return will differ on those lines.": "Non calculés ici : l'impôt sur le revenu fractionné, l'impôt minimum, les crédits pour impôt étranger, les contributions politiques, l'exonération cumulative des gains en capital, et, au Québec, la prime d'assurance médicaments (ligne 447), le Fonds des services de santé (ligne 446) et la prime au travail (ligne 456). Si l'un d'eux vous concerne, votre vraie déclaration sera différente à ces lignes.",
    "On eligible pension income": "Sur le revenu de pension admissible",
    "Only with very large credits": "Seulement si les crédits sont très élevés",
    "Ontario credit for low-income workers (LIFT)": "Crédit de l'Ontario pour les travailleurs à faible revenu",
    "Ontario tax reduction": "Réduction de l'impôt de l'Ontario",
    "QPIP overpaid": "RQAP payé en trop",
    "QPIP premiums on self-employment": "Cotisations au RQAP sur le travail autonome",
    "QPP and QPIP deduction": "Déduction pour le RRQ et le RQAP",
    "QPP on self-employment": "RRQ sur le travail autonome",
    "QPP overpaid": "RRQ payé en trop",
    "Quebec credits paid to you": "Crédits du Québec qui vous sont versés",
    "Quebec line {n}": "Ligne {n} du Québec",
    "Quebec return: credits": "Déclaration du Québec : crédits",
    "Quebec return: net income": "Déclaration du Québec : revenu net",
    "Quebec return: tax": "Déclaration du Québec : impôt",
    "Quebec return: taxable income": "Déclaration du Québec : revenu imposable",
    "Quebec tax": "Impôt du Québec",
    "Quebec tax and contributions": "Impôt et cotisations du Québec",
    "RL-1 box A": "Relevé 1, case A",
    "RL-1 box D": "Relevé 1, case D",
    "RL-1 box F, at {rate}": "Relevé 1, case F, à {rate}",
    "RL-1 box O": "Relevé 1, case O",
    "RL-19 slip": "Relevé 19",
    "RL-2 boxes A and B": "Relevé 2, cases A et B",
    "RL-2; some boxes go on line 122": "Relevé 2; certaines cases vont à la ligne 122",
    "RL-3 box B": "Relevé 3, case B",
    "RL-3 box C": "Relevé 3, case C",
    "RL-3 box D": "Relevé 3, case D",
    "RL-5; line 147 for social assistance": "Relevé 5; ligne 147 pour l'aide sociale",
    "Same amount as line {a}": "Même montant qu'à la ligne {a}",
    "Same amounts as lines 22200, 22215 and 22300": "Mêmes montants qu'aux lignes 22200, 22215 et 22300",
    "Same as line {a} unless you have less common credits": "Comme à la ligne {a}, sauf si vous avez des crédits moins courants",
    "Same donations as Schedule 9, at {prov}'s rates": "Mêmes dons qu'à l'annexe 9, aux taux de votre province ou territoire",
    "Same receipts as line {a}, with {prov}'s own minimum": "Mêmes reçus qu'à la ligne {a}, avec le minimum de votre province ou territoire",
    "Schedule 10": "Annexe 10",
    "Schedule 11": "Annexe 11",
    "Schedule 12": "Annexe 12",
    "Schedule 2": "Annexe 2",
    "Schedule 3: half of your gains": "Annexe 3 : la moitié de vos gains",
    "Schedule 5": "Annexe 5",
    "Schedule 5, from your partner's line 23600": "Annexe 5, selon la ligne 23600 de votre conjoint",
    "Schedule 8": "Annexe 8",
    "Schedule 8, both halves": "Annexe 8, les deux moitiés",
    "Schedule 8, worked out from your pay": "Annexe 8, calculé à partir de votre paie",
    "Schedule 9": "Annexe 9",
    "Schedule {f}": "Annexe {f}",
    "Senior supplement": "Supplément pour aînés",
    "Statement from your student loan": "Relevé de votre prêt étudiant",
    "T2202, through Schedule 11": "T2202, au moyen de l'annexe 11",
    "T4 box 14": "T4, case 14",
    "T4 box 16 or 17, through Schedule 8": "T4, case 16 ou 17, au moyen de l'annexe 8",
    "T4 box 18, up to the year's maximum": "T4, case 18, jusqu'au maximum annuel",
    "T4 box 20": "T4, case 20",
    "T4 box 22 goes on line 43700 (federal); RL-1 box E goes on line 451 (Quebec)": "La case 22 du T4 va à la ligne 43700 (fédéral); la case E du relevé 1 va à la ligne 451 (Québec)",
    "T4 box 43": "T4, case 43",
    "T4 box 44, and receipts": "T4, case 44, et reçus",
    "T4 box 55": "T4, case 55",
    "T4 boxes 66 and 67": "T4, cases 66 et 67",
    "T4A box 16, or T4RIF box 16": "T4A, case 16, ou T4RIF, case 16",
    "T4A box 18": "T4A, case 18",
    "T4A(OAS) box 18": "T4A(OAS), case 18",
    "T4A(P) box 20": "T4A(P), case 20",
    "T4A(P) box 20, or your RL-2": "T4A(P), case 20, ou votre relevé 2",
    "T4E box 14": "T4E, case 14",
    "T4E box 14; line 110 for QPIP benefits": "T4E, case 14; ligne 110 pour les prestations du RQAP",
    "T4FHSA slip and Schedule 15": "Feuillet T4FHSA et annexe 15",
    "T4RSP box 22": "T4RSP, case 22",
    "T5 box 13, and interest without a slip": "T5, case 13, et intérêts sans feuillet",
    "T5 boxes 11 and 25": "T5, cases 11 et 25",
    "T5 boxes 12 and 26": "T5, cases 12 et 26",
    "T5007 boxes 10 and 11 (lines 14400 and 14500)": "T5007, cases 10 et 11 (lignes 14400 et 14500)",
    "Tax after these credits": "Impôt après ces crédits",
    "Tax on your taxable income": "Impôt sur votre revenu imposable",
    "Taxable capital gains": "Gains en capital imposables",
    "Teacher school supplies credit": "Crédit pour fournitures scolaires d'éducateur",
    "The Quebec abatement comes off later, on line {a}": "L'abattement du Québec est retiré plus loin, à la ligne {a}",
    "The Quebec brackets above, added up": "Total des paliers du Québec ci-dessus",
    "The amount your Quebec tax is worked out on": "Le montant qui sert à calculer votre impôt du Québec",
    "The amount your tax is worked out on": "Le montant qui sert à calculer votre impôt",
    "The brackets above, added up": "Total des paliers ci-dessus",
    "The credits match, so look at dividends and less common credits.": "Regardez les dividendes et les crédits moins courants.",
    "The deductible part, from your agreement or court order": "La partie déductible, selon votre entente ou jugement",
    "The first difference is on {line}: they have {a}, we have {b}.": "La première différence est à la {line} : l'autre logiciel a {a}, nous avons {b}.",
    "The other amounts you entered": "Les autres montants entrés",
    "The other amounts you entered; some slips use their own line": "Les autres montants entrés; certains feuillets ont leur propre ligne",
    "The taxable part, from your agreement or court order": "La partie imposable, selon votre entente ou jugement",
    "The {prov} brackets above, added up": "Total des paliers ci-dessus",
    "These come straight off your tax": "Ces montants réduisent directement votre impôt",
    "Total Quebec credits": "Total des crédits du Québec",
    "Total credit amounts": "Total des montants",
    "Total credits and tax paid": "Total des crédits et de l'impôt payé",
    "Total deductions": "Total des déductions",
    "Total federal credits": "Total des crédits fédéraux",
    "Total of these deductions": "Total de ces déductions",
    "Total payable": "Total à payer",
    "Total {prov} credits": "Total des crédits provinciaux ou territoriaux",
    "Tuition credit": "Crédit pour frais de scolarité",
    "Tuition you don't need this year: kept for later, or moved to family": "Frais de scolarité non utilisés cette année : à reporter, ou à transférer à la famille",
    "Union dues credit": "Crédit pour cotisations syndicales",
    "Used for Quebec's credits and benefits": "Sert aux crédits et prestations du Québec",
    "Used for credits and benefits": "Sert aux crédits et aux prestations",
    "Volunteer firefighter or rescuer credit": "Crédit pour pompiers ou sauveteurs volontaires",
    "What it is": "Description",
    "Line": "Ligne",
    "Amount": "Montant",
    "Severance": "Indemnité de départ",
    "This line also raises Manitoba's family tax benefit": "Cette ligne augmente aussi l'avantage fiscal pour les familles du Manitoba",
    "Age tax credit": "Crédit d'impôt en raison de l'âge",
    "65 or older with a low taxable income": "65 ans ou plus avec un faible revenu imposable",
    "Refundable {prov} credits": "Crédits remboursables de votre province ou territoire",
    "Form {f}": "Formulaire {f}",
    "You may also get about {a} from the Canada Workers Benefit (line 45300). It isn't counted in the total above, but tax software will add it to line 48200.": "Vous pourriez aussi recevoir environ {a} de l'Allocation canadienne pour les travailleurs (ligne 45300). Ce montant n'est pas compté dans le total ci-dessus, mais un logiciel d'impôt l'ajoutera à la ligne 48200.",
    "Your notice of assessment; never more than line {a}": "Votre avis de cotisation; jamais plus que la ligne {a}",
    "Your payments to the CRA": "Vos paiements à l'ARC",
    "Your receipts": "Vos reçus",
    "Your receipts, minus 3% of net income or the yearly minimum": "Vos reçus, moins 3 % du revenu net ou le minimum annuel",
    "Your return, line by line": "Votre déclaration, ligne par ligne",
    "form {f}": "formulaire {f}",
    "of which other than eligible": "dont dividendes non déterminés",
    "{prov} tax ({form})": "Impôt de votre province ou territoire ({form})",
    "{prov} tax reduction": "Réduction d'impôt pour faible revenu",
    "{prov}'s own amount": "Montant propre à votre province ou territoire",
    "{rate} of Quebec's fixed amount": "{rate} du montant fixe du Québec",
    "{rate} of lines {a} and {b}": "{rate} des lignes {a} et {b}",
    "{rate} of your work income, up to a maximum": "{rate} de votre revenu de travail, jusqu'à un maximum",
  };

  window.ReturnLines = { build, html, report, compare, compareHtml, keys, lineName, WARN };
})();
