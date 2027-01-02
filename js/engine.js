/*
 * Tax maths engine, one tax year. Pure functions; no DOM.
 * estimate()     : free version (employment income only)
 * estimateFull() : Pro (all income types, deductions, credits)
 * optimise()     : Pro RRSP / FHSA optimiser
 */
(function (global) {
  "use strict";

  const r2 = (n) => Math.round(n * 100) / 100;
  const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
  const pos = (n) => Math.max(0, +n || 0);
  const val = (n) => +n || 0;
  const NORTH = 11;   // northern residents deduction, dollars a day (CRA line 25500, 2025)
  const kidsN = (n) => Math.min(12, Math.floor(pos(n)));

  function bracketTax(income, brackets) {
    let tax = 0, lower = 0;
    for (const [upper, rate] of brackets) {
      if (income <= lower) break;
      tax += (Math.min(income, upper) - lower) * rate;
      lower = upper;
    }
    return tax;
  }

  function topRate(brackets) { return brackets[brackets.length - 1][1]; }

  // CPP/QPP employee contributions: base part (credit) and enhanced part (deduction).
  function pension(income, p) {
    const tier1Earnings = clamp(income - p.exemption, 0, p.ympe - p.exemption);
    const tier2Earnings = clamp(income - p.ympe, 0, p.yampe - p.ympe);
    const tier1 = tier1Earnings * p.rate;
    const tier2 = tier2Earnings * p.rate2;
    const base = tier1Earnings * p.baseRate;
    return { total: tier1 + tier2, base, enhanced: tier1 - base + tier2, second: tier2 };
  }

  // Two employers: each takes contributions as if it were the only job. What was taken beyond the year's requirement comes
  // back; if less was taken, the credit and deduction use what was really taken (Schedule 8, Part 3).
  function pensionTwoJobs(a, b, need) {
    const A = [a.base + b.base, a.enhanced - a.second + b.enhanced - b.second, a.second + b.second];
    const R = [need.base, need.enhanced - need.second, need.second], d = A.map((x, k) => x - R[k]);
    const over = d[0] + d[1] + d[2];
    if (over >= 0) return { emp: need, over };
    const spare = d.map((x) => Math.max(0, x));
    const used = R.map((need1, k) => {
      let short = Math.max(0, -d[k]);
      for (let m = 0; m < 3 && short > 0; m++) { const x = Math.min(short, spare[m]); spare[m] -= x; short -= x; }
      return need1 - short;
    });
    return { emp: { total: used[0] + used[1] + used[2], base: used[0], enhanced: used[1] + used[2], second: used[2] }, over: 0 };
  }

  function federalBpa(netIncome, b) {
    if (netIncome <= b.phaseStart) return b.max;
    if (netIncome >= b.phaseEnd) return b.min;
    return b.max - (b.max - b.min) * (netIncome - b.phaseStart) / (b.phaseEnd - b.phaseStart);
  }

  function ontarioHealthPremium(taxable, tiers) {
    let p = 0;
    for (const [from, , base, rate, cap] of tiers) {
      if (taxable > from) p = Math.min(base + rate * (taxable - from), cap);
    }
    return p;
  }

  function normalise(input) {
    const i = input || {};
    const ded = i.deductions || {}, I = i.income || {};
    // Fully taxable amounts with no CPP or EI: severance (T4 boxes 66 and 67), pension contributions refunded (T4A box 18), RRSP withdrawals, taxable support.
    const lump = { severance: pos(I.severance), pensionRefund: pos(I.pensionRefund), rrspOut: pos(I.rrspOut), support: pos(I.support) };
    const cr = i.credits || {};
    return {
      province: i.province,
      job2: Math.min(pos(i.job2), pos(i.income?.employment)),   // part of the employment income paid by a second employer
      withheld: pos(i.withheld),
      instalments: pos(i.instalments),
      income: {
        employment: pos(i.income?.employment),
        selfEmployment: val(i.income?.selfEmployment),   // net, may be a loss
        interest: pos(i.income?.interest),
        eligibleDividends: pos(i.income?.eligibleDividends),
        nonEligibleDividends: pos(i.income?.nonEligibleDividends),
        capitalGains: pos(i.income?.capitalGains),
        rental: val(i.income?.rental),                   // net, may be a loss
        pension: pos(i.income?.pension),                 // eligible for the pension amount
        eiBenefits: pos(i.income?.eiBenefits),
        governmentPensions: pos(i.income?.governmentPensions), // CPP/QPP benefits
        oas: pos(i.income?.oas),                         // OAS: partly paid back at higher incomes
        other: pos(i.income?.other) + lump.severance + lump.pensionRefund + lump.rrspOut + lump.support,
        nontaxable: pos(I.nontaxable),   // workers' compensation, social assistance (T5007): in net income, not taxed (lines 14700 and 25000)
      },
      lump,
      paidCpp: pos(i.paidCpp), paidEi: pos(i.paidEi),   // what really came off (T4 boxes 16, 16A or 17, 17A, and 18): anything over the year's amount comes back
      deductions: {
        legal: pos(ded.legal), support: pos(ded.support), carrying: pos(ded.carrying),   // lines 23200, 22000, 22100
        capLoss: pos(ded.capLoss), northA: Math.min(365, pos(ded.northA)), northB: Math.min(365 - Math.min(365, pos(ded.northA)), pos(ded.northB)),   // line 25300; days in a northern (A) or intermediate (B) zone, line 25500
        rrsp: pos(ded.rrsp), rpp: pos(ded.rpp), fhsa: pos(ded.fhsa), childcare: pos(ded.childcare), moving: pos(ded.moving),
        unionDues: pos(ded.unionDues), employmentExpenses: pos(ded.employmentExpenses), other: pos(ded.other),
        mission: pos(ded.mission),   // military and police missions abroad, T4 box 43: lowers taxable income only, not net income
      },
      credits: {
        age65: !!cr.age65, disability: !!cr.disability,
        caregiver: !!cr.caregiver, caregiverDependantIncome: pos(cr.caregiverDependantIncome),
        tuition: pos(cr.tuition), medical: pos(cr.medical), donations: pos(cr.donations),
        homeBuyer: !!cr.homeBuyer, volunteer: !!cr.volunteer, adoption: pos(cr.adoption),
        spouseNet: cr.spouseNet == null ? null : pos(cr.spouseNet),   // set by couple mode
        transferFed: pos(cr.transferFed), transferProv: pos(cr.transferProv),   // partner's unused amounts (Schedule 2)
        transferQC: pos(cr.transferQC),                  // Quebec: partner's unused credits, in dollars of tax
        partnerAge: !!cr.partnerAge, partnerDisability: !!cr.partnerDisability,   // Manitoba family benefit
        eligibleDependant: !!cr.eligibleDependant, dependantIncome: pos(cr.dependantIncome),   // single parents, line 30400
        // Quebec child care credit: costs that count (not subsidized care), and advance payments already received
        childcareQC: cr.childcareQC == null ? pos(pos(ded.childcare) - pos(cr.childcareSubsidized)) : pos(cr.childcareQC),
        childcareAdvance: pos(cr.childcareAdvance),
        childDisability: cr.childDisability !== false,   // off only to show what the credit is worth
        studentLoan: pos(cr.studentLoan), educator: pos(cr.educator), trainingLimit: pos(cr.trainingLimit), homeAccess: pos(cr.homeAccess), multigen: pos(cr.multigen), northSole: !!cr.northSole,
        livesAlone: !!cr.livesAlone,                     // Quebec only
        eiRepeat: !!cr.eiRepeat,                         // regular EI also in the last 10 years: repayment can apply
      },
      kidsUnder6: kidsN(i.kidsUnder6), kids6to17: kidsN(i.kids6to17), kids6: Math.min(kidsN(i.kids6), kidsN(i.kids6to17)),   // kids6: how many of the older group are 6
      disUnder6: Math.min(kidsN(i.disUnder6), kidsN(i.kidsUnder6)), dis6to17: Math.min(kidsN(i.dis6to17), kidsN(i.kids6to17)),   // of each group, with the disability tax credit
      // Couple mode: { net: partner's net income, claims: this partner makes the family's claims, reductionLeft: unused by the other }
      family: i.family || null,
      // Pension income split: positive = received from spouse, negative = given to spouse
      pensionSplit: val(i.pensionSplit),
      splitQC: i.splitQC !== false,   // Quebec: only a giver aged 65 or older can split
    };
  }

  // Yearly child care limit: children under 7, older ones, and any age with the disability tax credit. n: normalised input.
  function careLimit(n, young, older, disabled) {
    const dis = n.disUnder6 + n.dis6to17, six = Math.max(0, n.kids6 - n.dis6to17);   // unclear cases: the 6-year-olds are the ones with the credit (lower limit)
    const y = n.kidsUnder6 - n.disUnder6 + six;
    return disabled * dis + young * y + older * (n.kidsUnder6 + n.kids6to17 - dis - y);
  }

  function contributions(D, code, inc, job2 = 0, paidCpp = 0, paidEi = 0) {
    const isQC = code === "QC";
    const P = isQC ? D.qpp : D.cpp;
    let emp = pension(inc.employment, P), over = 0;
    if (job2) ({ emp, over } = pensionTwoJobs(pension(inc.employment - job2, P), pension(job2, P), emp));
    // Self-employed: pay both halves on earnings above what employment already covered.
    let se = { total: 0, employerHalf: 0, base: 0, enhanced: 0 };
    if (inc.selfEmployment > 0) {
      const both = pension(inc.employment + inc.selfEmployment, P);
      const half = { total: both.total - emp.total, base: both.base - emp.base, enhanced: both.enhanced - emp.enhanced };
      se = { total: 2 * half.total, employerHalf: half.total, base: half.base, enhanced: half.enhanced };
    }
    const ei = Math.min(inc.employment, D.ei.maxInsurable) * (isQC ? D.ei.rateQC : D.ei.rate);
    const qpip = isQC ? Math.min(inc.employment, D.qpip.maxInsurable) * D.qpip.rate : 0;
    const cut = (max, rate) => (job2 ? (Math.min(job2, max) + Math.min(inc.employment - job2, max) - Math.min(inc.employment, max)) * rate : 0);
    if (paidCpp) over = Math.max(0, paidCpp - emp.total);
    const overEi = paidEi ? Math.max(0, paidEi - ei) : cut(D.ei.maxInsurable, isQC ? D.ei.rateQC : D.ei.rate), overQpip = isQC ? cut(D.qpip.maxInsurable, D.qpip.rate) : 0, overCpp = over;
    // Insurable pay of $2,000 or less: the EI premiums come back with the return (T1 guide, line 45000), phased out just above it.
    const eiBack = overEi + clamp(2000 + ei - inc.employment, 0, ei);
    over += eiBack + overQpip;
    const qpipSelf = isQC ? Math.min(pos(inc.selfEmployment), Math.max(0, D.qpip.maxInsurable - inc.employment)) * D.qpip.rateSelf : 0;
    return {
      emp, se, ei, qpip, qpipSelf, over, overCpp, overEi: eiBack, overQpip,
      pensionTotal: emp.total + se.total,
      creditBase: emp.base + se.base,                    // pension contributions eligible for the credit
      deduction: emp.enhanced + se.enhanced + se.employerHalf + qpipSelf * D.qpip.selfDeductible,
    };
  }

  function core(D, n) {
    const code = n.province;
    const prov = D.provinces[code];
    if (!prov) throw new Error("Unknown province: " + code);
    const isQC = code === "QC";
    const inc = n.income, ded = n.deductions, cr = n.credits, C = D.credits, dv = D.dividends;
    const c = contributions(D, code, inc, n.job2, n.paidCpp, n.paidEi);

    const grossEligible = inc.eligibleDividends * (1 + dv.eligibleGrossUp);
    const grossNonEligible = inc.nonEligibleDividends * (1 + dv.nonEligibleGrossUp);
    const totalIncome = inc.employment + inc.selfEmployment + inc.interest + grossEligible + grossNonEligible
      + inc.capitalGains * D.capitalGainsInclusion + inc.rental + inc.pension + inc.eiBenefits
      + inc.governmentPensions + inc.oas + inc.other + inc.nontaxable + n.pensionSplit;
    // Child care: two-thirds of work income, and $8,000 (up to age 6) / $5,000 / $11,000 (disability tax credit) per child when the children were entered (T778).
    const kids = n.kidsUnder6 + n.kids6to17;
    const childcare = Math.min(ded.childcare, kids ? careLimit(n, 8000, 5000, 11000) : Infinity, (inc.employment + pos(inc.selfEmployment)) * 2 / 3);
    const deductionTotal = ded.rrsp + ded.rpp + ded.fhsa + childcare + ded.moving + ded.unionDues
      + ded.employmentExpenses + ded.other + ded.legal + ded.support + ded.carrying + c.deduction;
    // Line 23500: EI repayment first, then OAS on what's left. Both are owed and also deducted.
    const before = Math.max(0, totalIncome - deductionTotal), rp = D.repay;
    const eiRepay = cr.eiRepeat ? rp.eiRate * Math.min(inc.eiBenefits, Math.max(0, before - rp.eiStart)) : 0;
    const oasRepay = Math.min(inc.oas, rp.oasRate * Math.max(0, before - eiRepay - rp.oasStart));
    const repay = eiRepay + oasRepay;
    const net = Math.max(0, before - repay);
    const mission = Math.min(ded.mission, inc.employment);   // line 24400, Quebec line 297
    const exempt = Math.min(inc.nontaxable, net), capLoss = Math.min(ded.capLoss, inc.capitalGains * D.capitalGainsInclusion);
    const northern = Math.min((ded.northA * NORTH + ded.northB * NORTH / 2) * (cr.northSole ? 2 : 1), 0.2 * net);
    const taxable = Math.max(0, net - mission - exempt - capLoss - northern);
    // Canada training credit: up to half the fees and your limit. It's paid even with no tax, and lowers the tuition left for the federal credit.
    const training = Math.min(cr.trainingLimit, cr.tuition / 2), tuition = cr.tuition - training;
    const refundable = training + 0.25 * Math.min(1000, cr.educator) + D.federal.creditRate * Math.min(50000, cr.multigen);   // lines 45350, 46900, 45355

    // Quebec net income (line 275): union dues and child care aren't deducted there, the deduction for workers is.
    const wd = prov.workerDeduction, qSplit = n.splitQC ? n.pensionSplit : 0;
    const qcNet = wd ? Math.max(0, totalIncome - n.pensionSplit + qSplit - (deductionTotal - ded.unionDues - childcare) - repay
      - Math.min(wd.rate * (inc.employment + pos(inc.selfEmployment)), wd.max)
      + Math.max(0, ded.carrying - inc.interest - grossEligible - grossNonEligible - inc.capitalGains * D.capitalGainsInclusion) - northern) : net;   // investment costs count only up to investment income (line 260); northern residents deduction: line 236

    // Federal credit amounts
    const age = cr.age65 ? Math.max(0, C.age.amount - C.age.rate * Math.max(0, net - C.age.threshold)) : 0;
    const pensionAmt = Math.min(C.pension, Math.max(0, inc.pension + n.pensionSplit));
    const disability = cr.disability ? C.disability : 0;
    const caregiver = cr.caregiver
      ? Math.max(0, C.caregiverInfirm.amount - Math.max(0, cr.caregiverDependantIncome - C.caregiverInfirm.threshold)) : 0;
    const medical = Math.max(0, cr.medical - Math.min(0.03 * net, C.medicalCap));
    const medicalProv = Math.max(0, cr.medical - Math.min(0.03 * net, D.provincialCredits[code]?.medicalCap ?? C.medicalCap));
    const donations = Math.min(cr.donations, 0.75 * net);
    // Children under 18 with the disability tax credit (lines 31800 and 30500), assuming the child has no income to use it. One parent claims
    // it; parents can share it, so what the claimant can't use may move like the other amounts. Child care is spread evenly over the children.
    const kidsDis = cr.childDisability && (!n.family || n.family.claims) ? n.disUnder6 + n.dis6to17 : 0;
    const carePerKid = kids ? (childcare + (n.family ? pos(n.family.childcare) : 0)) / kids : 0;
    const kidAmount = (base, [extra, floor]) => kidsDis * (base + Math.max(0, extra - Math.max(0, carePerKid - floor)));
    const kidFed = kidsDis ? kidAmount(C.disability, C.childSupplement) + kidsDis * C.caregiverChild : 0;
    const sharedCredits = age + pensionAmt + disability + caregiver + medical + kidFed;

    // ---------- Federal ----------
    const fedBpa = federalBpa(net, D.federal.bpa);
    const fedOnlyAmounts = Math.min(D.federal.canadaEmploymentAmount, inc.employment) + tuition + cr.studentLoan + Math.min(20000, cr.homeAccess)
      + (cr.homeBuyer ? C.homeBuyers : 0) + (cr.volunteer ? C.volunteer : 0) + Math.min(cr.adoption, C.adoptionMax);
    // One claim at most: spouse (couple mode) or eligible dependant (single parent).
    const supported = cr.spouseNet != null ? cr.spouseNet : cr.eligibleDependant && !n.family ? cr.dependantIncome : null;
    const supportedFed = supported == null ? 0 : Math.max(0, fedBpa - supported);
    const spouseFed = cr.spouseNet == null ? 0 : supportedFed;
    const qpipCredit = c.qpip + c.qpipSelf * (1 - D.qpip.selfDeductible);
    const fedCreditAmount = fedBpa + supportedFed + c.creditBase + c.ei + qpipCredit + sharedCredits + fedOnlyAmounts + cr.transferFed;
    const fr = D.federal.creditRate;
    const above200 = Math.max(0, donations - C.donationFirst);
    const at33 = Math.min(above200, Math.max(0, taxable - C.donationHighThreshold));
    const fedDonation = Math.min(donations, C.donationFirst) * fr + at33 * 0.33 + (above200 - at33) * 0.29;
    const fedDtc = grossEligible * dv.federal.eligible + grossNonEligible * dv.federal.nonEligible;
    const fedCredits = fedCreditAmount * fr + fedDonation + fedDtc;
    const fedGross = bracketTax(taxable, D.federal.brackets);
    // Top-up tax credit, line 34990 (2025 to 2030): credit amounts over the first bracket keep the old 15% rate. The first $200 of donations counts.
    const fedTopUp = D.federal.topUpRate * Math.max(0, fedCreditAmount + Math.min(donations, C.donationFirst) - D.federal.brackets[0][0]);
    let federal = Math.max(0, fedGross - fedCredits - fedTopUp);
    let abatement = 0;
    if (isQC) { abatement = federal * D.federal.quebecAbatement; federal -= abatement; }

    // ---------- Provincial / territorial ----------
    let provBpa = prov.bpa;
    if (prov.bpaFollowsFederal) provBpa = fedBpa;
    if (prov.bpaPhaseOut) {
      const { start, end } = prov.bpaPhaseOut;
      provBpa = prov.bpa * (1 - clamp((net - start) / (end - start), 0, 1));
    }
    // Quebec: no credit for QPP/EI/QPIP (they're inside its basic amount); its own credits are worked out below.
    const pc = isQC ? null : D.provincialCredits[code];
    const pAge = pc && cr.age65 ? Math.max(0, pc.age[0] - C.age.rate * Math.max(0, net - pc.age[1])) + (pc.senior || 0) : 0;
    const pPension = pc ? Math.min(pc.pension, Math.max(0, inc.pension + n.pensionSplit)) : 0;
    const pDisability = pc && cr.disability ? pc.disability : 0;
    const pKid = pc && kidsDis ? kidAmount(pc.disability, pc.childSupplement) + (code === "YT" ? kidsDis * C.caregiverChild : 0) : 0;
    let pCaregiver = pc && cr.caregiver ? Math.max(0, pc.caregiver[0] - Math.max(0, cr.caregiverDependantIncome - pc.caregiver[1])) : 0;
    const pTuition = pc?.tuition ? cr.tuition : 0;
    const [sMax, sFree] = pc?.spouse || [provBpa, 0];
    const supportedProv = supported == null || isQC ? 0 : clamp(sMax + sFree - supported, 0, sMax);
    // Saskatchewan: amount per child, for the lower-income partner; a child claimed as eligible dependant doesn't count.
    const fam = n.family, kidsHere = !fam || fam.claims ? Math.max(0, kids - (supported != null && !fam ? 1 : 0)) : 0;
    const pChild = pc?.child ? pc.child * (fam ? (fam.claims ? 0 : kids) : kidsHere) : 0;
    const young = pc?.youngChild && !(fam && fam.claims) ? Math.min(n.kidsUnder6, kids - (supported != null && !fam && code !== "PE" ? 1 : 0)) : 0;
    const pYoung = young > 0 ? pc.youngChild * young : 0;   // NS, PE, NU: lower-income partner; not the child claimed as eligible dependant (PE has no such rule)
    const pOwn = pc ? (cr.volunteer ? pc.volunteer || 0 : 0) + Math.min(cr.adoption, pc.adoption || 0) + (pc.childcare ? childcare : 0) + cr.studentLoan : 0;
    const pHome = pc?.homeBuyer && cr.homeBuyer ? pc.homeBuyer : 0;
    const provEmployment = prov.employmentAmount ? Math.min(D.federal.canadaEmploymentAmount, inc.employment) : 0;   // Yukon only
    const fb = prov.familyBenefit;   // Manitoba
    let pFamily = 0, infirm = false;
    const fbSum = !fb ? 0 : fb.amount * (1 + (supportedProv > 0 ? 1 : 0) + (cr.age65 ? 1 : 0)) + (cr.disability ? fb.disability : 0) + kidsDis * fb.disability
      + (cr.partnerAge ? fb.amount : 0) + (cr.partnerDisability ? fb.disability : 0) + fb.child * kidsHere - fb.rate * net;
    if (fb) {
      pFamily = Math.max(0, fbSum);
      // An infirm adult with a low income can go on line 58200 instead of 58400: that adds them to the family benefit (MB428-A line 8).
      const low = cr.caregiver ? clamp(pc.infirm[0] + pc.infirm[1] - cr.caregiverDependantIncome, 0, pc.infirm[0]) : 0;
      const withInfirm = Math.max(0, fbSum + fb.disability);
      if (low > 0 && low + withInfirm >= pCaregiver + pFamily) { pCaregiver = low; pFamily = withInfirm; infirm = true; }
    }
    const provCreditAmount = provBpa + supportedProv + provEmployment + pAge + pPension + pDisability + pKid + pCaregiver + pTuition + pChild + pYoung + pOwn + pHome + pFamily
      + (isQC ? 0 : c.creditBase + c.ei + medicalProv + cr.transferProv);
    const provTaxable = Math.max(0, qcNet - mission - exempt - capLoss - (wd ? 0 : northern));   // same as federal outside Quebec
    const [d1, d2] = D.provincialDonations[code] || [prov.creditRate, topRate(prov.brackets)];
    const [topAt, topR] = D.donationTop?.[code] || [Infinity, d2];
    const atTop = Math.min(above200, Math.max(0, provTaxable - topAt));
    const provDonation = Math.min(donations, C.donationFirst) * d1 + atTop * topR + (above200 - atTop) * d2;
    const [pe, pn] = dv.provincial[code];
    const provDtc = grossEligible * pe + grossNonEligible * pn;
    const provBefore = bracketTax(provTaxable, prov.brackets);
    // Quebec's own credits, in dollars of tax. qcOwn can go to the spouse (line 431); qcKeep (career extension, first home) can't.
    const q = prov.ownCredits;
    let qcParts = null, qcOwn = 0, qcKeep = 0, qcMedical = 0, qcSenior = 0, qcCare = 0;   // qcCare: refundable, kept apart from the tax
    if (q) {
      const famQC = qcNet + (fam ? fam.netQC : 0), work = inc.employment + pos(inc.selfEmployment);
      qcSenior = (cr.age65 ? q.age : 0) + Math.min(q.retirement, q.retirementFactor * Math.max(0, inc.pension + qSplit));
      const senior = !fam ? qcSenior + (cr.livesAlone ? q.alone : 0) : fam.claims ? qcSenior + fam.seniorQC : 0;
      if (!fam || fam.claims) {
        qcCare = Math.min(cr.childcareQC, careLimit(n, q.childcare.under7, q.childcare.other, q.childcare.disabled)) * q.childcare.rates.find(([to]) => famQC <= to)[1];
      }
      qcMedical = Math.max(0, cr.medical - q.medicalFloor * famQC);
      qcOwn = prov.creditRate * (Math.max(0, senior - q.reduceRate * Math.max(0, famQC - q.threshold)) + (cr.disability ? q.disability : 0) + (cr.volunteer ? q.volunteer : 0))
        + q.medicalRate * qcMedical + 0.2 * cr.studentLoan + q.tuitionRate * cr.tuition + q.duesRate * ded.unionDues;
      qcParts = { senior: Math.max(0, senior - q.reduceRate * Math.max(0, famQC - q.threshold)), disability: cr.disability ? q.disability : 0, volunteer: cr.volunteer ? prov.creditRate * q.volunteer : 0,
        medical: qcMedical, medicalRate: q.medicalRate, loan: cr.studentLoan, tuition: q.tuitionRate * cr.tuition, dues: q.duesRate * ded.unionDues, home: cr.homeBuyer ? prov.creditRate * q.homeBuyer : 0 };
      qcKeep = (cr.homeBuyer ? prov.creditRate * q.homeBuyer : 0)
        + (cr.age65 ? Math.max(0, prov.creditRate * Math.min(q.career.max, Math.max(0, work - q.career.exclusion)) - q.career.reduceRate * Math.max(0, qcNet - q.career.threshold)) : 0);
    }
    if (qcParts) qcParts.career = qcKeep - qcParts.home;
    // Ontario works out the surtax before the dividend tax credit (form ON428); elsewhere the order doesn't matter.
    let provincial = Math.max(0, provBefore - provCreditAmount * prov.creditRate - provDonation - qcOwn - qcKeep - cr.transferQC);
    const provBasic = provincial;

    let surtax = 0, reduction = 0, healthPremium = 0, reductionLeft = 0, provTopUp = 0;
    if (prov.surtax) {
      const basic = provincial;
      for (const [threshold, rate] of prov.surtax) surtax += Math.max(0, basic - threshold) * rate;
      provincial += surtax;
    }
    provincial = Math.max(0, provincial - provDtc);
    if (prov.topUpRate) {   // Alberta's supplemental tax credit, line 61545: the same idea, without donations and tuition
      provTopUp = Math.min(provincial, prov.topUpRate * Math.max(0, provCreditAmount - prov.brackets[0][0]));
      provincial -= provTopUp;
    }
    const cuts = {}, reduce = (amount, key) => { const x = clamp(amount, 0, provincial); reduction += x; provincial -= x; cuts[key] = (cuts[key] || 0) + x; return amount - x; };
    if (pc?.volunteerCredit && cr.volunteer) reduce(pc.volunteerCredit, "volunteer");   // Nunavut: a flat credit
    const familyNet = net + (fam ? fam.net : 0), paired = fam || supported != null;
    if (prov.taxReductionBasic) reduce(2 * (prov.taxReductionBasic + prov.taxReductionChild * (!fam || fam.claims ? kids + kidsDis + (pCaregiver > 0 ? 1 : 0) : 0)) - provincial, "basic");   // every child counts, also one claimed as eligible dependant; a dependant with an impairment counts too, a disabled child twice (CRA guide 5006-PC, lines 75 and 76)
    if (prov.taxReduction) reduce(prov.taxReduction.max - Math.max(0, net - prov.taxReduction.threshold) * prov.taxReduction.rate, "basic");
    if (prov.lowIncome) {   // NL, PE, NS, NB: one claim per family, on family income
      const l = prov.lowIncome;
      if (!fam || fam.claims) {
        const max = l.basic + (paired ? l.spouse : 0) + (l.child || 0) * kidsHere + (l.age || 0) * ((cr.age65 ? 1 : 0) + (fam?.age65 ? 1 : 0));
        const left = reduce(Math.max(0, max - l.rate * Math.max(0, familyNet - (paired && l.thresholdFamily || l.threshold))), "lowIncome");
        reductionLeft = l.shared ? Math.max(0, left) : 0;
      } else reduce(pos(fam.reductionLeft), "lowIncome");
    }
    if (prov.lift) {
      const l = prov.lift, over = Math.max(net - l.single, fam ? familyNet - l.family : 0, 0);
      reduce(Math.max(0, Math.min(l.max, l.rate * inc.employment) - l.reduceRate * over), "lift");
    }
    if (prov.seniorCredit && cr.age65 && taxable < prov.seniorCredit.under) reduce(prov.seniorCredit.amount, "senior");   // Nova Scotia
    if (code === "ON") {
      healthPremium = ontarioHealthPremium(taxable, D.ontarioHealthPremium);
      provincial += healthPremium;
    }

    // Refundable provincial credits (forms 479, line 47900) that follow from what was entered. One claim per family where the form says so.
    let provRefund = 0;
    const back = prov.refund;
    if (back) {
      const one = !fam || fam.claims;
      if (back.volunteer && cr.volunteer) provRefund += back.volunteer;
      if (back.sales && one) provRefund += Math.max(0, back.sales.amount * (fam ? 2 : 1) - back.sales.rate * Math.max(0, familyNet - (fam ? back.sales.couple : back.sales.single)));
      if (back.personal && one) {
        const p = back.personal;
        provRefund += Math.max(0, p.basic * (1 + (fam || supportedProv > 0 ? 1 : 0)) + p.age * ((cr.age65 ? 1 : 0) + (fam?.age65 ? 1 : 0)) + p.disability * ((cr.disability ? 1 : 0) + kidsDis)
          + (infirm ? p.infirm : 0) + p.child * kidsHere - p.rate * familyNet);
      }
      if (back.living) {
        const l = back.living, basic = (n) => Math.min(l.max, bracketTax(Math.max(0, n), l.brackets)), adj = net - mission - exempt;
        provRefund += basic(adj);
        if (l.supplement && one) provRefund += Math.max(0, l.supplement * (fam ? 2 : 1) - basic(adj) - (fam ? basic(fam.net) : 0));
        if (l.parentMax && !fam && kids) provRefund += clamp((adj - l.parentFrom) * l.parentRate, 0, l.parentMax);   // single parents
      }
    }

    // Refundable medical expense supplement, line 45200: for people with work income and a low family income. Paid even with no tax to pay.
    const M = D.medicalSupplement, workNet = Math.max(0, inc.employment - ded.rpp - ded.unionDues - ded.employmentExpenses) + pos(inc.selfEmployment);
    const medSupp = medical > 0 && workNet >= M.minWork ? Math.max(0, Math.min(M.max, M.rate * medical) - M.reduceRate * Math.max(0, familyNet - M.threshold)) : 0;

    // Amounts a partner could take over: Schedule 2 (age, pension, disability, tuition) and Schedule 11 (tuition, $5,000 cap).
    const movable = age + pensionAmt + disability + kidFed;
    const fedOwn = fedBpa + c.creditBase + c.ei + qpipCredit + caregiver + fedOnlyAmounts - tuition;
    const tuitionUsed = Math.min(tuition, Math.max(0, taxable - fedOwn - movable));
    const tuitionLeft = Math.max(0, Math.min(tuition, 5000) - tuitionUsed);
    const provOwn = provBpa + provEmployment + c.creditBase + c.ei + pCaregiver + pHome + pOwn + pFamily + (code === "NU" ? 0 : pYoung);   // NS and PE: the young-child amount can't be transferred
    const pMovable = pAge + pPension + pDisability + pKid + pChild + (code === "NU" ? pYoung : 0);
    const provLeft = Math.max(0, taxable - provOwn);
    const pTuitionLeft = Math.max(0, Math.min(pTuition, 5000) - Math.min(pTuition, Math.max(0, taxable - provOwn - pMovable)));
    const unused = {
      fed: Math.max(0, movable + tuitionLeft - Math.max(0, taxable - fedOwn - tuitionUsed)),
      prov: isQC ? 0 : Math.max(0, pMovable - Math.max(0, taxable - provOwn)) + pTuitionLeft,
      qc: isQC ? Math.max(0, provCreditAmount * prov.creditRate + provDonation + qcOwn + provDtc - provBefore) : 0,
      tuition: tuitionLeft,
      // Manitoba family benefit: the partner's age / disability counts when part of that amount is transferred (MB428-A lines 5 and 6).
      age: pAge > provLeft, disability: pDisability > 0 && pMovable > provLeft,
    };

    // Every piece of the calculation, for "Show the math" (js/math.js). Nothing here changes a result.
    const single = cr.spouseNet == null;
    const math = {
      inc, ded, childcare, c, job2: n.job2, grossEligible, grossNonEligible, split: n.pensionSplit, qSplit, eiRepay, oasRepay, net, taxable, mission, exempt, capLoss, northern, totalIncome, before: totalIncome - deductionTotal, lump: n.lump,
      // For the line-by-line view (js/lines.js)
      raw: { medical: cr.medical, donations, tuition: cr.tuition, training, educator: 0.25 * Math.min(1000, cr.educator), multigen: D.federal.creditRate * Math.min(50000, cr.multigen), prov: provRefund, infirm, loan: cr.studentLoan,
        kidDisability: kidsDis ? kidAmount(C.disability, C.childSupplement) : 0, kidCaregiver: kidsDis * C.caregiverChild,
        senior: pc && cr.age65 ? pc.senior || 0 : 0, provKidCaregiver: pc && code === "YT" ? kidsDis * C.caregiverChild : 0, provVolunteer: pc && cr.volunteer ? pc.volunteer || 0 : 0, provAdoption: pc ? Math.min(cr.adoption, pc.adoption || 0) : 0, provChildcare: pc?.childcare ? childcare : 0,
        investBack: wd ? Math.max(0, ded.carrying - inc.interest - grossEligible - grossNonEligible - inc.capitalGains * D.capitalGainsInclusion) : 0 }, refundable: refundable + provRefund, withheld: n.withheld, instalments: n.instalments,
      fed: { gross: fedGross, rate: fr, amount: fedCreditAmount, donation: fedDonation, dividend: fedDtc, topUp: fedTopUp, abatement,
        items: [["basic", fedBpa], [single ? "dependant" : "spouse", supportedFed], ["age", age], ["pension", pensionAmt], ["disability", disability], ["caregiver", caregiver], ["childDis", kidFed],
          ["cpp", c.emp.base], ["cppSelf", c.se.base], ["ei", c.ei], ["qpip", qpipCredit], ["employment", Math.min(D.federal.canadaEmploymentAmount, inc.employment)], ["home", cr.homeBuyer ? C.homeBuyers : 0],
          ["volunteer", cr.volunteer ? C.volunteer : 0], ["adoption", Math.min(cr.adoption, C.adoptionMax)], ["tuition", tuition], ["loan", cr.studentLoan], ["access", Math.min(20000, cr.homeAccess)], ["medical", medical], ["transfer", cr.transferFed]] },
      prov: { taxable: provTaxable, gross: provBefore, rate: prov.creditRate, amount: provCreditAmount, donation: provDonation, dividend: provDtc, basic: provBasic, own: qcOwn + qcKeep + cr.transferQC,
        workers: wd ? Math.min(wd.rate * (inc.employment + pos(inc.selfEmployment)), wd.max) : 0, surtax, topUp: provTopUp, reduction, cuts, healthPremium, net: qcNet, qc: qcParts,
        items: [["basic", provBpa], [single ? "dependant" : "spouse", supportedProv], ["age", pAge], ["pension", pPension], ["disability", pDisability], ["caregiver", pCaregiver], ["childDis", pKid],
          ["cpp", isQC ? 0 : c.emp.base], ["cppSelf", isQC ? 0 : c.se.base], ["ei", isQC ? 0 : c.ei], ["employment", provEmployment], ["home", pHome], ["children", pChild + pYoung], ["family", pFamily], ["own", pOwn],
          ["tuition", pTuition], ["medical", isQC ? 0 : medicalProv], ["transfer", isQC ? 0 : cr.transferProv]] },
    };

    return {
      math, refundable: refundable + provRefund, medSupp, qcNet, qcSenior, qcCare, qcCareAdvance: q && (!fam || fam.claims) ? cr.childcareAdvance : 0, unused, reductionLeft, repay, eiRepay, oasRepay, childcare, c, totalIncome, deductionTotal, net, taxable, federal, abatement, provincial, surtax, reduction, healthPremium,
      fedDtc, provDtc, fedDonation, provDonation,
      creditAmounts: { spouse: spouseFed, dependant: supportedFed - spouseFed, age, pension: pensionAmt, disability, childDisability: kidFed, caregiver, medical, donations, tuition: cr.tuition, medicalProv: isQC ? qcMedical : medicalProv,
        homeBuyer: cr.homeBuyer ? C.homeBuyers : 0, volunteer: cr.volunteer ? C.volunteer : 0,
        adoption: Math.min(cr.adoption, C.adoptionMax) },
    };
  }

  function estimateFull(input, D = global.TAX_DATA) {
    const n = normalise(input);
    const t = core(D, n);
    const incomeTax = t.federal + t.provincial;
    const payRate = n.income.employment > 0 ? D.provinces[n.province].payrollTax || 0 : 0;   // NT and NU: a tax on wages, apart from the income tax return
    // Self-employed CPP is paid with the return, so it adds to the amount owing.
    const owedWithReturn = incomeTax + t.c.se.total + t.c.qpipSelf + t.repay;
    const paid = n.withheld + n.instalments;

    // Marginal rate on the next $100 of fully taxable income (employment if any, else other income).
    const bump = JSON.parse(JSON.stringify(n));
    if (n.income.employment > 0) bump.income.employment += 100; else bump.income.other += 100;
    const tb = core(D, bump);
    const marginalRate = (tb.federal + tb.provincial + tb.repay - t.repay + tb.c.pensionTotal + tb.c.ei + tb.c.qpip
      - incomeTax - t.c.pensionTotal - t.c.ei - t.c.qpip) / 100 + payRate;
    const marginalIncomeTaxRate = (tb.federal + tb.provincial + tb.repay - incomeTax - t.repay) / 100;

    const grossCash = Object.values(n.income).reduce((a, b) => a + b, 0);
    return {
      province: n.province,
      totalIncome: r2(t.totalIncome),
      deductions: r2(t.deductionTotal),
      payrollDeduction: r2(t.c.deduction),
      netIncome: r2(t.net),
      taxableIncome: r2(t.taxable),
      missionDeduction: r2(t.math.mission), nontaxable: r2(t.math.exempt), capLossUsed: r2(t.math.capLoss), northernDeduction: r2(t.math.northern),
      federalTax: r2(t.federal),
      quebecAbatement: r2(t.abatement),
      provincialTax: r2(t.provincial),
      ontarioSurtax: r2(t.surtax),
      provincialReduction: r2(t.reduction),
      healthPremium: r2(t.healthPremium),
      dividendCredit: r2(t.fedDtc + t.provDtc),
      donationCredit: r2(t.fedDonation + t.provDonation),
      incomeTax: r2(incomeTax),
      pension: r2(t.c.emp.total),
      selfEmployedPension: r2(t.c.se.total),
      pensionLabel: n.province === "QC" ? "QPP" : "CPP",
      ei: r2(t.c.ei),
      qpip: r2(t.c.qpip),
      qpipSelf: r2(t.c.qpipSelf),
      payrollTax: r2(payRate * n.income.employment),
      oasRepay: r2(t.oasRepay), eiRepay: r2(t.eiRepay), benefitRepay: r2(t.repay),
      childcareUsed: r2(t.childcare),
      instalmentsPaid: r2(n.instalments),
      paid: r2(paid),
      qcChildcare: r2(t.qcCare), qcChildcareAdvance: r2(t.qcCareAdvance),   // Quebec's refundable child care credit, not part of incomeTax
      medicalSupplement: r2(t.medSupp),   // refundable, not part of incomeTax
      overpaid: r2(t.c.over),   // CPP/QPP, EI and QPIP taken twice by two employers
      refund: r2(paid - owedWithReturn + t.c.over + t.qcCare - t.qcCareAdvance + t.medSupp + t.refundable),
      refundable: r2(t.refundable),   // training, educator, multigenerational home and provincial (form 479) credits, not part of incomeTax
      provincialCredits: r2(t.math.raw.prov),
      averageRate: grossCash > 0 ? incomeTax / grossCash : 0,
      marginalRate: marginalIncomeTaxRate,
      marginalRateWithPayroll: marginalRate,
      creditAmounts: t.creditAmounts,
      math: t.math,
    };
  }

  /** Income tax an employer takes off a salary (CRA T4127), for a year at that pay: without the credits that only come with the tax return
   *  (Ontario's LIFT, the NL/PE/NS/NB low-income reductions, Manitoba's family tax benefit). Basic TD1 claims only.
   *  deductions: what payroll takes off first, e.g. { rpp } for a workplace pension. */
  function payrollYear(province, salary, D = global.TAX_DATA, deductions = {}) {
    const p = { ...D.provinces[province], lift: null, lowIncome: null, familyBenefit: null };
    return estimateFull({ province, income: { employment: salary }, deductions }, { ...D, provinces: { ...D.provinces, [province]: p } });
  }

  // Free version: employment income only (kept for the free page and its tests).
  function estimate(input, D = global.TAX_DATA) {
    const income = pos(input.income);
    const rpp = clamp(pos(input.rpp), 0, income);   // workplace pension plan, T4 box 20: deductible, but doesn't use RRSP room
    const rrsp = clamp(pos(input.rrsp), 0, income - rpp);
    const r = estimateFull({ province: input.province, withheld: input.withheld,
      income: { employment: income }, deductions: { rrsp, rpp } }, D);
    return { ...r, income: r2(income), rrsp: r2(rrsp), rpp: r2(rpp), withheld: r2(pos(input.withheld)),
      takeHome: r2(income - rrsp - rpp - r.incomeTax - r.pension - r.ei - r.qpip - r.payrollTax) };
  }

  // "Contributing $X saves about $Y" (free page)
  function rrspSavings(input, amount, D = global.TAX_DATA) {
    return r2(estimate({ ...input, rrsp: 0 }, D).incomeTax - estimate({ ...input, rrsp: amount }, D).incomeTax);
  }

  /**
   * Pro optimiser. Puts FHSA first if buying a first home (deductible now, tax-free out),
   * then finds where each extra RRSP dollar stops saving at the current rate.
   * Amounts already in the input's deductions use up room first; every saving is on top of them.
   * @param input  estimateFull input
   * @param opts   { rrspRoom, fhsaRoom, buyingHome, step, tax(rrsp, fhsa) -> { tax, premium, benefits } }
   * With `benefits` (a yearly amount), every saving and rate is tax saved plus the extra benefits; the parts are kept apart in
   * the curve and in fhsaBenefits.
   */
  function optimise(input, opts, D = global.TAX_DATA) {
    const inR = pos(input.deductions?.rrsp), inF = pos(input.deductions?.fhsa);
    const parts = opts.tax || ((rrsp, fhsa) => {   // couple mode passes the household's tax
      const r = estimateFull({ ...input, deductions: { ...(input.deductions || {}), rrsp, fhsa } }, D);
      return { tax: r.incomeTax + r.benefitRepay - r.medicalSupplement - r.refundable, premium: r.healthPremium };
    });
    const at = (r, f) => { const p = parts(inR + r, inF + f), ben = p.benefits || 0; return { tax: p.tax - ben, premium: p.premium, ben }; };
    const none = at(0, 0), base = none.tax;

    const fhsa = opts.buyingHome ? Math.max(0, Math.min(pos(opts.fhsaRoom), 2 * D.fhsaAnnual) - inF) : 0;
    const start = at(0, fhsa), afterFhsa = start.tax;
    const room = Math.max(0, pos(opts.rrspRoom) - inR);

    // Walk the RRSP room in steps, recording the saving rate of each step. Room above the income can't save more, so the walk stops there
    // (1.4: dividends count for up to 1.38 times the cash), and big incomes take bigger steps: never more than about 400.
    const cap = 1.4 * (opts.cap || Object.values(input.income || {}).reduce((s, v) => s + pos(v), 0));
    const walk = Math.min(room, Math.ceil(cap / 500) * 500), step = opts.step || Math.max(500, Math.ceil(walk / 200000) * 500);
    const curve = [];
    // Rates leave out the Ontario Health Premium: its small steps would look like a rate change.
    let prevTax = start.tax - start.premium;
    for (let a = step; room > 0; a += step) {
      const amt = a < walk ? a : curve.length && curve[curve.length - 1].amount >= walk ? room : walk || room;
      const p = at(amt, fhsa), tx = p.tax - p.premium;
      const prevAmt = curve.length ? curve[curve.length - 1].amount : 0;
      curve.push({ amount: amt, saving: r2(afterFhsa - p.tax), benefits: r2(p.ben - start.ben), rate: (prevTax - tx) / (amt - prevAmt) }); // RRSP-only saving
      prevTax = tx;
      if (amt === room) break;
    }
    // Sweet spot: last amount before the saving rate drops by 3+ points from the first step.
    let sweet = curve.length ? curve[curve.length - 1] : { amount: 0, saving: 0, rate: 0 };
    // A first step that saves more than all the rest only crosses a small threshold (e.g. a premium): not a useful turning point.
    const blip = curve.length > 4 && curve[0].rate > curve[1].rate + 0.03;
    const firstRate = curve.length ? curve[blip ? 1 : 0].rate : 0;
    // The drop has to last: average the next four steps, so one odd $500 step isn't called a turning point.
    const avg = (i) => { const s = curve.slice(i, i + 4); return s.reduce((x, p) => x + p.rate, 0) / s.length; };
    let turns = false;
    for (let i = 1; i < curve.length - (curve.length > 4 ? 1 : 0); i++) {
      if (curve[i].rate < firstRate - 0.03 && avg(i) < firstRate - 0.03) { sweet = curve[i - 1]; turns = true; break; }
    }
    const last = curve[curve.length - 1], best = curve.reduce((m, p) => Math.max(m, p.saving), 0);
    // Where the saving is complete: putting in more brings nothing more back. The later rate stops there too.
    const done = last && best >= 1 ? curve.find((p) => p.saving >= best - 1) : null;
    const end = done && room - done.amount >= 500 && done.amount > sweet.amount ? done : last;
    // Not a turning point if the rest of the room pays about as much on average (a short dip only).
    if (turns && (end.saving - sweet.saving) / (end.amount - sweet.amount) > sweet.saving / sweet.amount - 0.01) { sweet = last; turns = false; }
    return {
      room: r2(room), rrspOver: opts.rrspRoom > 0 ? r2(Math.max(0, inR - pos(opts.rrspRoom))) : 0, rrspEntered: r2(inR), fhsaEntered: r2(inF),
      fhsa: r2(fhsa),
      fhsaSaving: r2(base - afterFhsa), fhsaBenefits: r2(start.ben - none.ben),
      rrspSweetSpot: r2(sweet.amount),
      sweetSpotSaving: r2(sweet.saving),
      // Averages, so they agree with the amounts shown: up to the turning point, then over the rest of the useful room.
      sweetSpotRate: sweet.amount ? sweet.saving / sweet.amount : 0,
      rateAfterSweetSpot: turns ? Math.max(0, (end.saving - sweet.saving) / (end.amount - sweet.amount)) : null,
      enough: done ? done.amount : 0,
      fullRoomSaving: curve.length ? curve[curve.length - 1].saving : 0,
      curve,
    };
  }

  /**
   * Federal benefits paid July 2027 – June 2028 from 2026 income (yearly amounts).
   * @param h { province, netIncome, spouseNetIncome (null if single), workingIncome (both partners), kidsUnder6, kids6to17,
   *   lowerWorkingIncome, lowerNetIncome (couples: the partner who earned less from work) }
   */
  function benefits(h, D = global.TAX_DATA) {
    if (!D.ccb || !D.cgeb || !D.cwb) return null;   // a year whose benefit amounts aren't published yet
    const couple = h.spouseNetIncome != null;
    const family = pos(h.netIncome) + (couple ? pos(h.spouseNetIncome) : 0);
    const u6 = kidsN(h.kidsUnder6), o6 = kidsN(h.kids6to17), kids = u6 + o6;

    // Canada Child Benefit
    let ccb = 0;
    if (kids) {
      const k = D.ccb, i = Math.min(kids, 4) - 1;
      const max = u6 * k.under6 + o6 * k.age6to17;
      const red = family <= k.threshold1 ? 0
        : family <= k.threshold2 ? (family - k.threshold1) * k.rate1[i]
        : k.base2[i] + (family - k.threshold2) * k.rate2[i];
      ccb = Math.max(0, max - red);
    }

    // Child Disability Benefit: paid with the CCB
    const dis = Math.min(kidsN(h.disUnder6), u6) + Math.min(kidsN(h.dis6to17), o6);
    const cdb = dis ? Math.max(0, dis * D.ccb.disability - Math.max(0, family - D.ccb.threshold2) * D.ccb.rate2[Math.min(dis, 2) - 1]) : 0;

    // Canada Groceries and Essentials Benefit (formerly GST/HST credit)
    const g = D.cgeb;
    let cgeb;
    if (couple) cgeb = 2 * g.adult + kids * g.child;
    else if (kids) cgeb = 2 * g.adult + (kids - 1) * g.child + g.singleSupplement; // single parent: first child counts as an adult
    else cgeb = g.adult + Math.min(g.singleSupplement, Math.max(0, family - g.supplementBase) * g.supplementRate);
    cgeb = Math.max(0, cgeb - Math.max(0, family - g.threshold) * g.reductionRate);

    // Canada Workers Benefit (tax year 2026). Quebec, Alberta and Nunavut have their own version.
    const fam = couple || kids > 0, sp = D.cwb.special[h.province];
    let w;
    if (h.province === "QC") w = sp[couple ? (kids ? "coupleKids" : "couple") : kids ? "singleParent" : "single"];
    else {
      const x = sp || D.cwb;
      w = { floor: x.floor, phaseInRate: x.phaseInRate, max: fam ? x.maxFamily : x.maxSingle,
        threshold: fam ? x.thresholdFamily : x.thresholdSingle, phaseOutRate: (fam && x.phaseOutRateFamily) || x.phaseOutRate, supplement: x.supplement };
    }
    const working = pos(h.workingIncome);
    // Couples: part of the lower earner's working income doesn't count as family income.
    const exempt = couple ? Math.min(D.cwb.secondEarner, pos(h.lowerWorkingIncome), pos(h.lowerNetIncome ?? h.lowerWorkingIncome)) : 0;
    let cwb = 0;
    if (working > w.floor) {
      cwb = Math.min(w.max, (working - w.floor) * w.phaseInRate);
      cwb = Math.max(0, cwb - Math.max(0, family - exempt - w.threshold) * w.phaseOutRate);
    }
    // Disability supplement: on the person's own work income, with its own phase-out. A partner approved too isn't known here.
    const s = h.disability && w.supplement;
    if (s) cwb += Math.max(0, Math.min(s.max, Math.max(0, pos(h.ownWorkingIncome ?? h.workingIncome) - s.floor) * s.rate)
      - Math.max(0, family - exempt - (s.threshold ?? (fam ? s.thresholdFamily : s.thresholdSingle))) * s.phaseOutRate);
    return { ccb: r2(ccb), cdb: r2(cdb), cgeb: r2(cgeb), cwb: r2(cwb), total: r2(ccb + cdb + cgeb + cwb), familyNetIncome: r2(family) };
  }

  // Benefits from one person's input and estimateFull result. input.partner: { net, work }, or empty without a partner.
  function singleBenefits(input, r, D = global.TAX_DATA) {
    const p = input.partner || null, work = pos(input.income?.employment) + pos(input.income?.selfEmployment), other = p ? pos(p.work) : 0;
    return benefits({ province: input.province, netIncome: r.netIncome, spouseNetIncome: p ? pos(p.net) : null,
      workingIncome: work + other, ownWorkingIncome: work, disability: input.credits?.disability, ...(p ? { lowerWorkingIncome: Math.min(work, other), lowerNetIncome: work < other ? r.netIncome : pos(p.net) } : {}),
      kidsUnder6: input.kidsUnder6, kids6to17: input.kids6to17, disUnder6: input.disUnder6, dis6to17: input.dis6to17 }, D);
  }
  /** optimise() for one person, counting tax and benefits (with Quebec's child care credit). */
  function optimiseAll(input, opts, D = global.TAX_DATA) {
    return optimise(input, { ...opts, tax: (rrsp, fhsa) => {
      const r = estimateFull({ ...input, deductions: { ...(input.deductions || {}), rrsp, fhsa } }, D), b = singleBenefits(input, r, D);
      return { tax: r.incomeTax + r.benefitRepay - r.medicalSupplement - r.refundable, premium: r.healthPremium, benefits: (b ? b.total : 0) + r.qcChildcare };
    } }, D);
  }

  /** Instalment check from an estimateFull result. */
  function instalments(r, D = global.TAX_DATA) {
    const owing = Math.max(0, -r.refund + (r.qcChildcare || 0) - (r.qcChildcareAdvance || 0) + (r.instalmentsPaid || 0));   // the test ignores instalments already paid
    const threshold = r.province === "QC" ? D.instalments.thresholdQC : D.instalments.threshold;
    return { owing: r2(owing), threshold, likely: owing > threshold, quarterly: r2(Math.ceil(owing / 4)), dueDates: D.instalments.dueDates };
  }

  /**
   * Couple mode. a, b: estimateFull inputs without province.
   * shared: medical, donations, childcare (childcareSubsidized, childcareAdvance: Quebec), homeBuyer, caregiver + caregiverDependantIncome, adoption, kidsUnder6, kids6to17.
   * Searches pension splitting (up to 50% of eligible pension income, either way) and which partner claims each shared
   * credit. Child care goes to the lower net income (T778), the lower-income partner's unused age, pension, disability and
   * tuition amounts move to the other (Schedule 2), and the higher-income partner claims the spouse amount.
   */
  const CLAIMS = ["med", "don", "home", "care", "adopt"];

  function coupleSetup(province, a, b, shared, D) {
    const s = { med: pos(shared.medical), don: pos(shared.donations), home: !!shared.homeBuyer, care: !!shared.caregiver, adopt: pos(shared.adoption) };
    const qcCosts = pos(pos(shared.childcare) - pos(shared.childcareSubsidized));   // counted once, on the claimant's return
    const cc = pos(shared.childcare), kids = kidsN(shared.kidsUnder6) + kidsN(shared.kids6to17);
    const ccLimit = kids ? careLimit(normalise({ ...shared, province }), 8000, 5000, 11000) : Infinity;
    const cashOf = (p) => Object.values(p.income || {}).reduce((t, v) => t + pos(v), 0);
    const run = (p) => core(D, normalise(p));

    // One full set of choices -> both partners' final inputs.
    function resolve(ch) {
      // split > 0: a gives `split` to b; split < 0: b gives to a.
      // Tax withheld on the split pension moves with it (T1032). We don't know the withholding per slip,
      // so move it in proportion to the giver's income.
      const split = ch.split, giver = split > 0 ? a : b;
      const moved = split ? pos(giver.withheld) * Math.min(1, Math.abs(split) / (cashOf(giver) || 1)) : 0;
      const make = (p, me) => ({
        ...p, province, kidsUnder6: shared.kidsUnder6, kids6to17: shared.kids6to17, kids6: shared.kids6, disUnder6: shared.disUnder6, dis6to17: shared.dis6to17, pensionSplit: me === "a" ? -split : split, splitQC: !split || !!giver.credits?.age65,
        withheld: pos(p.withheld) + ((split > 0) === (me === "a") ? -moved : moved),
        deductions: { ...(p.deductions || {}) },
        credits: { ...(p.credits || {}),
          medical: ch.med === me ? s.med : 0, donations: ch.don === me ? s.don : 0,
          childcareQC: qcCosts, childcareAdvance: pos(shared.childcareAdvance),
          homeBuyer: s.home && ch.home === me, adoption: ch.adopt === me ? s.adopt : 0,
          caregiver: s.care && ch.care === me, caregiverDependantIncome: pos(shared.caregiverDependantIncome) },
      });
      const P = { a: make(a, "a"), b: make(b, "b") };
      let R = { a: run(P.a), b: run(P.b) };
      let childcare = null;
      if (cc) {
        const to = R.a.net <= R.b.net ? "a" : "b", i = P[to].income || {};
        const earned = pos(i.employment) + pos(i.selfEmployment);
        const amount = r2(Math.min(cc, ccLimit, earned * 2 / 3));
        P[to].deductions.childcare = amount;
        R[to] = run(P[to]);
        childcare = { to, amount, entered: cc, limit: ccLimit, earnedLimit: r2(earned * 2 / 3) };
      }
      const hi = R.b.net < R.a.net ? "a" : "b", lo = hi === "a" ? "b" : "a";
      const family = (me, other, claims) => ({ net: R[other].net, childcare: R[other].childcare, netQC: R[other].qcNet, seniorQC: R[other].qcSenior, age65: !!P[other].credits.age65, claims });
      P[hi].family = family(hi, lo, true);
      P[lo].family = family(lo, hi, false);
      const tax = (x) => x.federal + x.provincial + x.repay - x.qcCare - x.medSupp;
      const move = (u) => ({ transferFed: u.fed, transferProv: u.prov, transferQC: u.qc, partnerAge: u.age, partnerDisability: u.disability });
      // Unused credits can go either way: to the higher income (usual), or to the lower when the higher one can't use its own.
      const plan = (from) => {
        const to = from === "a" ? "b" : "a", Q = { a: { ...P.a }, b: { ...P.b } }, X = {};
        Q[hi].credits = { ...Q[hi].credits, spouseNet: R[lo].net };
        const u = run(Q[from]).unused;
        Q[to].credits = { ...Q[to].credits, ...move(u) };
        X[hi] = run(Q[hi]);
        Q[lo].family = { ...Q[lo].family, reductionLeft: X[hi].reductionLeft };
        X[lo] = run(Q[lo]);
        return { P: Q, R: X, childcare, hi, lo, from, to, moved: u, premium: X.a.healthPremium + X.b.healthPremium, care: X.a.qcCare + X.b.qcCare, total: r2(tax(X.a) + tax(X.b)) };
      };
      const usual = plan(lo);
      if (!usual.R[hi].unused.fed && !usual.R[hi].unused.prov && !usual.R[hi].unused.qc) return usual;
      const other = plan(hi);
      return other.total < usual.total - 0.005 ? other : usual;
    }
    return { s, resolve };
  }

  const splitSteps = (a, b, n) => {
    const out = [0], pa = pos(a.income?.pension) / 2, pb = pos(b.income?.pension) / 2;
    for (let i = 1; i <= n; i++) { if (pa) out.push(r2(pa * i / n)); if (pb) out.push(r2(-pb * i / n)); }
    return out;
  };

  // Family benefits from both partners' inputs and net incomes.
  function coupleBenefits(province, a, b, netA, netB, shared, D) {
    const work = (p) => pos(p.income?.employment) + pos(p.income?.selfEmployment), wa = work(a), wb = work(b);
    return benefits({
      province, netIncome: netA, spouseNetIncome: netB,
      workingIncome: wa + wb, lowerWorkingIncome: Math.min(wa, wb), lowerNetIncome: wa < wb ? netA : netB,
      kidsUnder6: shared.kidsUnder6, kids6to17: shared.kids6to17, disUnder6: shared.disUnder6, dis6to17: shared.dis6to17,
    }, D);
  }

  // Household tax for fixed claims, with the best pension split (used by the RRSP / FHSA planner).
  function coupleParts(province, a, b, shared, choices, D = global.TAX_DATA) {
    const { resolve } = coupleSetup(province, a, b, shared, D);
    let best = resolve(choices);
    for (const split of splitSteps(a, b, 20)) { const r = resolve({ ...choices, split }); if (r.total < best.total) best = r; }
    const ben = coupleBenefits(province, a, b, best.R.a.net, best.R.b.net, shared, D);
    return { tax: best.total + best.care, premium: best.premium, benefits: (ben ? ben.total : 0) + best.care };   // tax without Quebec's child care credit, which counts as a benefit
  }
  const coupleTax = (...args) => coupleParts(...args).tax;

  function couple(province, a, b, shared = {}, D = global.TAX_DATA) {
    const { s, resolve } = coupleSetup(province, a, b, shared, D);
    // Compared with: no splitting, and the higher-income partner claiming every shared credit.
    const all = (p) => ({ split: 0, med: p, don: p, home: p, care: p, adopt: p });
    const start = all(resolve(all("a")).hi), other = start.med === "a" ? "b" : "a";
    const baseline = resolve(start);
    let best = { ch: start, r: baseline };
    const attempt = (ch) => { const r = resolve(ch); if (r.total < best.r.total - 0.005) best = { ch, r }; };

    let claims = [start];
    for (const k of CLAIMS) if (s[k]) claims = claims.flatMap((c) => [c, { ...c, [k]: other }]);
    const splits = (n) => splitSteps(a, b, n);
    // Few claims: try everything. Many: every claim at 10% steps, then fine steps, then every claim again.
    const small = claims.length <= 4;
    for (const split of splits(small ? 50 : 10)) for (const c of claims) attempt({ ...c, split });
    if (!small) {
      const c0 = best.ch;
      for (const split of splits(50)) attempt({ ...c0, split });
      const sp = best.ch.split;
      for (const c of claims) attempt({ ...c, split: sp });
    }

    // Finish with smaller steps around the best split.
    if (best.ch.split) {
      const at = best.ch.split, max = pos((at > 0 ? a : b).income?.pension) / 2, step = max / 50;
      for (let i = -9; i <= 9; i++) attempt({ ...best.ch, split: Math.sign(at) * clamp(Math.abs(at) + i * step / 10, 0, max) });
    }
    const { ch, r } = best;
    const ra = estimateFull(r.P.a, D), rb = estimateFull(r.P.b, D);

    // What the unused amounts are really worth to the other partner.
    const u = r.moved;
    let transfer = null;
    if (u.fed || u.prov || u.qc) {
      const P = r.P[r.to], without = core(D, normalise({ ...P, credits: { ...P.credits, transferFed: 0, transferProv: 0, transferQC: 0, partnerAge: false, partnerDisability: false } }));
      const saved = r2(without.federal + without.provincial - r.R[r.to].federal - r.R[r.to].provincial);
      if (saved > 0.5) transfer = { from: r.from, to: r.to, amount: r2(Math.max(u.fed, u.prov, u.qc / D.provinces.QC.creditRate)), tuition: r2(Math.min(u.tuition, u.fed)), saved, quebec: u.qc > 0 };
    }

    // Spousal RRSP hint: worthwhile when marginal rates differ a lot.
    // The contributor needs the higher income and income from work (that's what creates RRSP room).
    const work = (p) => pos(p.income?.employment) + pos(p.income?.selfEmployment);
    const gives = ra.netIncome >= rb.netIncome ? "a" : "b", gap = gives === "a" ? ra.marginalRate - rb.marginalRate : rb.marginalRate - ra.marginalRate;
    const spousalRrsp = gap >= 0.05 && work(gives === "a" ? a : b) > 0 ? { contributor: gives, rateGap: gap } : null;
    return {
      choices: ch, split: ch.split, medTo: ch.med, donTo: ch.don, homeTo: ch.home, careTo: ch.care, adoptTo: ch.adopt,
      a: ra, b: rb, total: r2(ra.incomeTax + rb.incomeTax), childcare: r.childcare, transfer, spousalRrsp,
      saving: r2(baseline.total - r.total), baselineTotal: baseline.total,
      benefits: coupleBenefits(province, a, b, ra.netIncome, rb.netIncome, shared, D),
    };
  }

  global.TaxEngine = { estimate, estimateFull, payrollYear, rrspSavings, optimise, optimiseAll, benefits, singleBenefits, instalments, couple, coupleTax, coupleParts, bracketTax, pension, federalBpa, ontarioHealthPremium };
})(typeof window !== "undefined" ? window : globalThis);
