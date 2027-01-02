(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const D = window.TAX_DATA, E = window.TaxEngine;
  const $ = (id) => document.getElementById(id);
  const money = (n, cents = false) => n.toLocaleString(LOC, {
    style: "currency", currency: "CAD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0,
  });
  const pct = (n) => (n * 100).toLocaleString(LOC, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (LOC === "fr-CA" ? " %" : "%");
  // Allow a leading minus (rental / self-employment losses).
  const num = (s) => { const v = window.NRnum ? window.NRnum(s) : parseFloat(String(s).replace(/[^0-9.\-]/g, "")); return isNaN(v) ? 0 : v; };
  const STORE = "te-pro-2026";

  const sel = $("province");
  Object.entries(D.provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC))
    .forEach(([code, p]) => sel.add(new Option(t(p.name), code)));

  const fields = [...document.querySelectorAll("[data-k]")];
  const setPath = (obj, path, v) => {
    const keys = path.split("."); let o = obj;
    keys.slice(0, -1).forEach((k) => (o = o[k] = o[k] || {}));
    o[keys[keys.length - 1]] = v;
  };

  function readInput() {
    const input = { province: sel.value, kidsUnder6: num($("kidsUnder6").value), kids6to17: num($("kids6to17").value), kids6: num($("kids6").value), disUnder6: num($("disUnder6").value), dis6to17: num($("dis6to17").value) };
    for (const el of fields) {
      if (el.type === "checkbox") setPath(input, el.dataset.k, el.checked);
      else setPath(input, el.dataset.k, num(el.value));
    }
    if (sel.value !== "QC") input.credits.livesAlone = false;
    input.credits.childDisability = Math.min(input.disUnder6, input.kidsUnder6) + Math.min(input.dis6to17, input.kids6to17) > 0;
    if (sel.value !== "QC" || !input.deductions.childcare) input.credits.childcareSubsidized = input.credits.childcareAdvance = 0;   // hidden boxes
    // Hidden finder answers count as zero.
    document.querySelectorAll("[data-show]").forEach((box) => {
      if (box.hidden) box.querySelectorAll("input").forEach((i) => setPath(input, i.dataset.k, 0));
    });
    // A partner: their net income sets the spouse amount, low-income reductions and family benefits. Counted once it's typed (0 counts).
    const p = input.partner, typedNet = document.querySelector('[data-k="partner.net"]').value.trim() !== "";
    input.partner = null;
    if (p.on) { input.credits.eligibleDependant = false; input.credits.livesAlone = false; }
    if (p.on && typedNet) {
      const net = Math.max(0, p.net), own = E.estimateFull(input).netIncome, qc = sel.value === "QC";
      input.partner = { net, work: Math.min(Math.max(0, p.work), net || Math.max(0, p.work)), lower: net < own };
      // The higher income makes the family's claims; in Quebec, so does whoever enters the child care costs.
      input.family = { net, netQC: net, seniorQC: qc && p.age65 ? D.provinces.QC.ownCredits.age : 0, childcare: 0, age65: !!p.age65, claims: own >= net || (qc && input.deductions.childcare > 0) };
      if (own >= net) input.credits.spouseNet = net;
    }
    const note = $("partnerNote");
    note.hidden = !p.on;
    if (p.on) note.textContent = !typedNet ? t("Enter your partner's net income, or 0, to count them.")
      : (input.deductions.childcare > 0 && input.partner.lower ? t("Child care is normally claimed by the partner with the lower net income. That's your partner, so leave it out here unless an exception applies.") + " " : "")
        + t("This is your return only. Your partner files their own, and needs their own Pro to plan it. Pension splitting and unused credits moved between you aren't counted.");
    return input;
  }

  // Save and restore answers on this device only.
  function save() {
    const s = { province: sel.value, rrspRoom: $("rrspRoom").value, fhsaRoom: $("fhsaRoom").value, buyingHome: $("buyingHome").checked, f: {}, r: {} };
    fields.forEach((el) => (s.f[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value));
    document.querySelectorAll("[data-reveal]").forEach((el) => (s.r[el.dataset.reveal] = el.checked));
    localStorage.setItem(STORE, JSON.stringify(s));
  }
  function restore() {
    let s; try { s = JSON.parse(localStorage.getItem(STORE)); } catch { s = null; }
    sel.value = s?.province || localStorage.getItem("te-province") || "ON";
    if (!s) return;
    $("rrspRoom").value = s.rrspRoom || ""; $("fhsaRoom").value = s.fhsaRoom || ""; $("buyingHome").checked = !!s.buyingHome;
    fields.forEach((el) => { const v = s.f?.[el.dataset.k]; if (v !== undefined) el.type === "checkbox" ? (el.checked = v) : (el.value = v); });
    document.querySelectorAll("[data-reveal]").forEach((el) => (el.checked = !!s.r?.[el.dataset.reveal]));
    $("moreIncome").open = [...$("moreIncome").querySelectorAll(".money input")].some((el) => num(el.value) !== 0);   // never hide a number that counts
  }

  function syncReveals() {
    document.querySelectorAll("[data-reveal]").forEach((cb) => {
      document.querySelectorAll(`[data-show="${cb.dataset.reveal}"]`).forEach((b) => (b.hidden = !cb.checked));
    });
    const paired = document.querySelector('[data-k="partner.on"]').checked;
    $("partnerBox").hidden = !paired;
    $("qcAlone").hidden = sel.value !== "QC" || paired;
    $("disUnder6Box").hidden = !num($("kidsUnder6").value); $("dis6to17Box").hidden = !num($("kids6to17").value);
    $("kids6Box").hidden = !(num($("kids6to17").value) && num(document.querySelector('[data-k="deductions.childcare"]').value));
    const qcCare = sel.value === "QC" && num(document.querySelector('[data-k="deductions.childcare"]').value) > 0;
    document.querySelectorAll("[data-qc-care]").forEach((el) => (el.hidden = !qcCare));
    $("eiRepeatBox").hidden = !num(document.querySelector('[data-k="income.eiBenefits"]').value);
    document.querySelector("[data-tax-hint]").textContent = t(sel.value === "QC" ? "all slips: T4 box 22 + RL-1 box E" : "all slips, box 22");
  }

  const row = (label, value, cls = "") => `<dt class="${cls}">${t(label)}</dt><dd class="${cls}">${value}</dd>`;

  // What the ticked credits are worth: added one at a time, so the lines add up to the total.
  const CREDITS = [
    ["spouseNet", "Spouse or partner amount", null],
    ["eligibleDependant", "Amount for an eligible dependant", false], ["age65", "Age amount", false], ["livesAlone", "Living alone (Quebec)", false], ["disability", "Disability amount", false], ["childDisability", "Child's disability amounts", false], ["caregiver", "Canada caregiver amount", false],
    ["homeBuyer", "First-time home buyers' amount", false], ["volunteer", "Volunteer firefighter / SAR", false], ["adoption", "Adoption expenses", 0],
    ["medical", "Medical expenses", 0], ["donations", "Charitable donations", 0], ["tuition", "Tuition", 0],
  ];
  function creditValues(input) {
    const ticked = CREDITS.filter(([k]) => input.credits?.[k] || (k === "spouseNet" && input.credits?.[k] === 0)), credits = { ...input.credits }, out = [];
    ticked.forEach(([k, , off]) => (credits[k] = off));
    const due = (r) => r.incomeTax - r.medicalSupplement - r.refundable;
    let tax = due(E.estimateFull({ ...input, credits }));
    for (const [k, label] of ticked) {
      credits[k] = input.credits[k];
      const r = E.estimateFull({ ...input, credits }), saved = Math.max(0, tax - due(r));
      const why = saved > 0.5 ? "" : k === "medical" && !(r.creditAmounts.medical || r.creditAmounts.medicalProv) ? t("only the part above 3% of your income counts")
        : k === "tuition" ? t("your tax is already zero; you can keep it for a later year")
        : tax < 0.5 ? t("your tax is already zero") : t("no effect at this income");
      out.push([t(label), saved, why]);
      tax = due(r);
    }
    return out;
  }

  function render() {
    syncReveals();
    save();
    const input = readInput();
    const cashIn = Object.values(input.income).reduce((a, b) => a + Math.max(0, b), 0);
    const check = cashIn > 0 ? window.UI.checkNumbers(cashIn, num(document.querySelector('[data-k="withheld"]').value), 0, num(document.querySelector('[data-k="deductions.rpp"]').value)) : null;
    const hasIncome = !check?.stop && Object.values(input.income).some((v) => v !== 0);
    ["breakdown", "rates", "opt", "moneyChart"].forEach((id) => ($(id).hidden = !hasIncome));
    const head = $("headline");
    const r = hasIncome ? E.estimateFull(input) : null;
    window.UI.warn(head, check || (r && window.UI.quebecCheck(r, input.withheld)));
    if (!hasIncome) {
      if (!check) {
        head.className = "headline empty";
        head.innerHTML = `<span class="label">${t("Enter your income to see your estimate")}</span>`;
      }
      $("found").hidden = true;
      window.ShowMath.show($("mathBox"), null);
      window.dispatchEvent(new CustomEvent("pro:render", { detail: { input, r: null } }));
      return;
    }
    // Known = the tax already paid was entered (a typed 0 counts). Without it we show the year's tax, not a balance owing.
    const typed = (k) => { const v = document.querySelector(`[data-k="${k}"]`).value; return v.trim() !== "" && !isNaN(num(v)); };
    const known = typed("withheld") || typed("instalments");
    const paid = r.paid > 0, extra = r.selfEmployedPension + r.qpipSelf + r.benefitRepay;
    if (!known) {
      head.className = "headline";
      head.innerHTML = `<span class="label">${t(r.selfEmployedPension ? "Estimated income tax and self-employed CPP for {year}" : "Estimated income tax for {year}", { year: D.year })}</span><span class="amount">${money(r.incomeTax + extra)}</span>
        <span class="label">${t("Total for the year, not a bill. Enter the tax already deducted to see your refund.")}${r.qcChildcare - r.qcChildcareAdvance >= 1 ? " " + t("Quebec's child care credit of about {a} comes on top.", { a: money(r.qcChildcare - r.qcChildcareAdvance) }) : ""}</span>`;
    } else if (r.refund >= 0) {
      head.className = "headline refund";
      head.innerHTML = `<span class="label">${t("Estimated refund")}</span><span class="amount">${money(r.refund || 0)}</span>`;
    } else {
      head.className = "headline owing";
      head.innerHTML = `<span class="label">${t("Estimated balance owing")}</span><span class="amount">${money(-r.refund)}</span>`;
    }

    let h = row("Total income", money(r.totalIncome));
    const gross = input.income.eligibleDividends * D.dividends.eligibleGrossUp + input.income.nonEligibleDividends * D.dividends.nonEligibleGrossUp;
    if (gross > 0) h += row("dividends count for more than you received (gross-up)", "+" + money(gross), "sub");
    if (input.income.capitalGains > 0) h += row("only half of capital gains counts", "−" + money(input.income.capitalGains / 2), "sub");
    if (r.deductions) h += row("Deductions", "−" + money(r.deductions));
    if (r.payrollDeduction >= 1) h += row(t("includes an automatic {plan} deduction", { plan: t(r.pensionLabel) }), money(r.payrollDeduction), "sub");
    if (input.deductions.childcare > r.childcareUsed + 0.5) h += row("child care counted, after the yearly limits", money(r.childcareUsed), "sub");
    if (r.nontaxable) h += row("Benefits that aren't taxed", "−" + money(r.nontaxable));
    if (r.capLossUsed) h += row("Capital losses from earlier years", "−" + money(r.capLossUsed));
    if (r.northernDeduction) h += row("Northern residents deduction", "−" + money(r.northernDeduction));
    if (r.missionDeduction) h += row("Mission pay deduction (T4 box 43)", "−" + money(r.missionDeduction));
    h += row("Taxable income", money(r.taxableIncome), "total");
    h += row("Federal tax", money(r.federalTax, true));
    if (r.quebecAbatement) h += row("after Quebec abatement", "−" + money(r.quebecAbatement, true), "sub");
    h += row(t("{prov} tax", { prov: t(D.provinces[r.province].name) }), money(r.provincialTax, true));
    if (r.ontarioSurtax) h += row("includes Ontario surtax", money(r.ontarioSurtax, true), "sub");
    if (r.healthPremium) h += row("includes Ontario Health Premium", money(r.healthPremium, true), "sub");
    if (r.provincialReduction) h += row("after low-income tax reduction", "−" + money(r.provincialReduction, true), "sub");
    if (r.dividendCredit) h += row("dividend tax credits used", money(r.dividendCredit, true), "sub");
    if (r.donationCredit) h += row("donation credits used", money(r.donationCredit, true), "sub");
    h += row("Total income tax", money(r.incomeTax, true), "total");
    if (r.qcChildcare) h += row("Quebec child care credit, paid to you", "−" + money(r.qcChildcare, true));
    else if (r.province === "QC" && input.deductions.childcare && !(input.kidsUnder6 + input.kids6to17)) h += row("Enter your children's ages under Family to see Quebec's child care credit", "—", "sub");
    if (r.qcChildcareAdvance) h += row("advance payments already received", money(r.qcChildcareAdvance, true), "sub");
    if (r.refundable) h += row("Refundable credits, paid to you", "−" + money(r.refundable, true));
    if (r.overpaid >= 1) h += row(t("Extra {plan} and EI, paid back to you", { plan: t(r.pensionLabel) }), "−" + money(r.overpaid, true));
    if (r.medicalSupplement) h += row("Refundable medical expense supplement, paid to you", "−" + money(r.medicalSupplement, true));
    if (r.selfEmployedPension) h += row(t("{plan} on self-employment <small>(both halves, paid with return)</small>", { plan: t(r.pensionLabel) }), money(r.selfEmployedPension, true));
    if (r.qpipSelf) h += row("QPIP on self-employment", money(r.qpipSelf, true));
    if (r.oasRepay) h += row("Old Age Security to pay back", money(r.oasRepay, true));
    if (r.eiRepay) h += row("EI benefits to pay back", money(r.eiRepay, true));
    if (paid) h += row("Tax already paid", money(r.paid, true));
    if (r.pension) h += row(t("{plan} from pay", { plan: t(r.pensionLabel) }), money(r.pension, true));
    if (r.ei) h += row("EI premiums", money(r.ei, true));
    if (r.qpip) h += row("QPIP premiums", money(r.qpip, true));
    if (r.payrollTax) h += row("Territorial payroll tax (2% of pay)", money(r.payrollTax, true));
    $("breakdown").innerHTML = h;
    window.ShowMath.show($("mathBox"), r, D, known);
    const cash = Object.values(input.income).reduce((a, b) => a + b, 0);
    const payroll = r.pension + r.selfEmployedPension;
    window.UI.moneyBar($("moneyChart"), t("Where your {amount} goes", { amount: money(cash) }), [
      { label: t("Take-home"), value: Math.min(cash, cash - r.incomeTax - payroll - r.ei - r.qpip - r.qpipSelf - r.payrollTax - r.benefitRepay + r.medicalSupplement + r.refundable) },
      { label: t("Federal tax"), value: r.federalTax },
      { label: t("{prov} tax", { prov: t(D.provinces[r.province].name) }), value: r.provincialTax },
      { label: t(r.pensionLabel), value: payroll },
      { label: t("EI"), value: r.ei },
      r.payrollTax ? { label: t("Payroll tax"), value: r.payrollTax } : { label: t("QPIP"), value: r.qpip + r.qpipSelf },   // never both
      { label: t("Benefits paid back"), value: r.benefitRepay },
    ]);
    $("avgRate").textContent = pct(r.averageRate);
    $("margRate").textContent = pct(r.marginalRate);

    const found = creditValues(input);
    const fb = $("found");
    fb.hidden = !found.length;
    if (found.length) {
      const total = found.reduce((a, [, v]) => a + v, 0);
      fb.innerHTML = `<strong>${t("Credits you ticked: about {amount}", { amount: money(total) })}</strong><ul>` +
        found.map(([l, v, why]) => `<li><div>${l}${why ? `<small>${why}</small>` : ""}</div><span>${money(v)}</span></li>`).join("") + "</ul>";
    }
    // What severance and other lump sums cost in tax: the flat rate taken off at payment is often too low.
    const lumpOut = $("lumpOut"), sums = ["severance", "pensionRefund", "rrspOut"], lumps = sums.reduce((a, k) => a + input.income[k], 0);
    lumpOut.hidden = !(lumps > 0);
    if (lumps > 0) {
      const r0 = E.estimateFull({ ...input, income: { ...input.income, severance: 0, pensionRefund: 0, rrspOut: 0 } }), cost = r0.refund - r.refund;
      lumpOut.innerHTML = `<b>${t("This money adds about {tax} of tax.", { tax: money(cost) })}</b> ${t("That's {pct} of it. If less than that was taken off when you were paid, the rest comes out of your refund. Count the tax already taken off (T4 or T4A box 22, T4RSP box 30) under Tax already paid.", { pct: pct(cost / lumps) })}${input.income.pensionRefund ? " " + t("Leaving a pension plan early usually gives you RRSP room back, so an RRSP contribution can win back much of this tax. Check your room first.") : ""}`;
    }
    renderOptimiser(input);
    window.dispatchEvent(new CustomEvent("pro:render", { detail: { input, r, found, known } }));
  }

  function renderOptimiser(input) {
    const rrspRoom = Math.max(0, num($("rrspRoom").value)), fhsaRoom = Math.max(0, num($("fhsaRoom").value)), buyingHome = $("buyingHome").checked;
    const out = $("optOut");
    if (!rrspRoom && fhsaRoom && !buyingHome) {
      out.innerHTML = `<p class="muted">${t("Tick “I'm saving for my first home” to include your FHSA room.")}</p>`;
      return;
    }
    if (!rrspRoom && !(buyingHome && fhsaRoom)) {
      out.innerHTML = `<p class="muted">${t("Enter your contribution room to see the best amount to put in.")}</p>`;
      return;
    }
    const o = E.optimiseAll(input, { rrspRoom, fhsaRoom, buyingHome });
    const all = o.curve[o.curve.length - 1], ben = Math.abs(o.fhsaBenefits) >= 1 || o.curve.some((c) => Math.abs(c.benefits) >= 1);
    const tips = [], entered = o.rrspEntered + o.fhsaEntered;
    if (o.rrspOver) tips.push(`<li>${window.NRShared ? window.NRShared.overRoom(o) : ""}</li>`);
    if (entered && (o.room || o.fhsa)) tips.push(`<li>${t("You already entered {a} under Deductions. The savings below are on top of that, for the room you have left.", { a: money(entered) })}</li>`);
    if (o.fhsa) tips.push(`<li>${t("<strong>FHSA first: {a}</strong> saves {b}. It's deductible like an RRSP, and the money comes out tax-free for your first home.", { a: money(o.fhsa), b: money(o.fhsaSaving - o.fhsaBenefits) })}${o.fhsaBenefits >= 1 ? " " + t("It also adds about {a} in benefits.", { a: money(o.fhsaBenefits) }) : ""}</li>`);
    if (rrspRoom && !o.room) tips.push(`<li>${t("You've already used all your RRSP room.")}</li>`);
    else if (rrspRoom && o.fullRoomSaving < 1) tips.push(`<li>${t("You have no tax left to save this year. Keep your RRSP room for a year with more income.")}</li>`);
    else if (rrspRoom) {
      if (o.rateAfterSweetSpot !== null && o.rrspSweetSpot < o.room) {
        if (ben) tips.push(`<li>${t("<strong>The best value is up to {a}</strong>. Up to here, each RRSP dollar brings back about {b} in tax and benefits; after that, about {c}.", { a: money(o.rrspSweetSpot), b: pct(o.sweetSpotSaving / o.rrspSweetSpot), c: pct(o.rateAfterSweetSpot) })}</li>`);
        else tips.push(`<li>${t("<strong>Your saving rate changes at {a}</strong>. Each RRSP dollar up to here saves about {b}; after that, about {c}. Estimated saving at this amount: {d}.", { a: money(o.rrspSweetSpot), b: pct(o.sweetSpotRate), c: pct(o.rateAfterSweetSpot), d: money(o.sweetSpotSaving) })}</li>`);
        tips.push(`<li>${t(ben ? "Using all {a} of room brings back {b}. Unused room carries forward, so you can keep the rest for a higher-income year." : "Using all {a} of room saves {b}. Unused room carries forward, so you can keep the rest for a higher-income year.", { a: money(o.room), b: money(o.fullRoomSaving) })}</li>`);
      } else if (o.enough && o.room - o.enough >= 500) {   // only the "stop at" line below
      } else if (ben) {
        tips.push(`<li>${t("<strong>All {a} of your RRSP room brings back about {b}</strong> in tax and benefits, or {c} of each dollar.", { a: money(o.room), b: money(o.fullRoomSaving), c: pct(o.fullRoomSaving / o.room) })}</li>`);
      } else {
        tips.push(`<li>${t("<strong>The rate stays the same for all {a}</strong> of your RRSP room. Each dollar saves about {b}; estimated saving {c}.", { a: money(o.room), b: pct(o.fullRoomSaving / o.room), c: money(o.fullRoomSaving) })}</li>`);
      }
    }
    if (o.enough && o.room - o.enough >= 500) tips.push(`<li>${t("<strong>Stop at about {a}.</strong> Putting in more than that brings nothing more back this year.", { a: money(o.enough) })}</li>`);
    if (all && all.benefits >= 1 && all.saving - all.benefits < all.saving * 0.1) tips.push(`<li>${t("Almost all of this is benefits: you have little or no tax left to save. The deduction could be worth more in a year with more income.")}</li>`);
    const S = window.NRShared;   // loads after this file; the page renders again once it's there
    out.innerHTML = `<ul class="tips">${tips.join("")}</ul>${S && o.fhsaSaving + o.fullRoomSaving >= 1 ? S.realCost(o, t("What it really costs you")) + S.planNotes(ben) : ""}`;
  }

  document.addEventListener("input", render);
  window.UI.tidyKids();
  document.addEventListener("change", render);
  restore();
  render();
  // Called by sync.js after answers arrive from the account.
  // Extras first: render() would save the old panel answers over the new ones.
  window.ProApp = { reload() { restore(); window.ProExtras ? window.ProExtras.reload() : render(); } };
})();
