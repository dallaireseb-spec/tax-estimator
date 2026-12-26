/* Military and federal pay (a section of the full estimator, pro.html, part of Pro): rank or salary -> what lands on each pay after the federal pension plan,
   what a deployment changes, and tax when you live in one province and work in another. work() is pure maths (tested in tests.html).
   Sources, checked December 25, 2026:
   - Pay by rank: National Defence, Regular Force rates effective April 1, 2025 (the newest published).
   - Pension rates: Treasury Board, "Pension contribution rates for the 3 major public sector pension plans". Forces and RCMP pay Group 1 rates.
   - Deployment: Income Tax Act 110(1)(f)(v), T4 box 43, line 24400 (Quebec line 297). It lowers taxable income, not net income, up to the
     top Lieutenant-Colonel (general service) pay, after the pension contributions on that pay (Revenu Québec's rule). CPP, EI and pension still apply. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine, J = window.January;
  const RATES = { 2026: { g1: [0.091, 0.1169], g2: [0.08, 0.1058] }, 2027: { g1: [0.0915, 0.1175], g2: [0.0804, 0.1063] } };
  const DATA = { 2026: window.TAX_DATA, 2027: window.TAX_DATA_2027 };
  const CAP = 14779;   // a month: Lieutenant-Colonel, general service, top increment
  const SERVICE_PAY = [0, 2000, 3500, 5000, 6000];   // Military Service Pay a year: under 5, 5-10, 11-15, 16-20, 21+ years of service
  // Monthly pay by rank, group and pay increment.
  const RANKS = [
    ["Private / Sailor 2nd or 3rd Class", [["General service", [4337,4987,5994]]]],
    ["Corporal / Sailor 1st Class", [["Standard", [6858,6978,7095,7213,7337]], ["Specialist 1", [7606,7676,7805,7934,8071]], ["Specialist 2", [8138,8214,8351,8489,8636]], ["Special Forces", [9254,9385,9546,9675,9811,9871,9883,9894,9902,9914,9940,9959,9981,10002,10021,10078,10096,10118]], ["Search and Rescue", [11387,11486,11849,11947,12038,12176,12312,12451,12656,12863,13071,13442,13812,14180,15246]]]],
    ["Master Corporal / Master Sailor", [["Standard", [7118,7242,7363,7482,7841]], ["Specialist 1", [7830,7967,8100,8230,8367]], ["Specialist 2", [8378,8525,8667,8806,8952]], ["Special Forces", [9539,9678,9840,9933,10106,10124,10142,10158,10185,10208,10232,10252,10275,10336,10342,10348,10350,10411]], ["Search and Rescue", [11667,11768,12123,12225,12326,12463,12600,12738,12943,13153,13359,13730,14098,14467,15533]]]],
    ["Sergeant / Petty Officer 2nd Class", [["Standard", [7959,8076,8187,8266,8340]], ["Specialist 1", [8675,8803,8842,8927,9006]], ["Specialist 2", [9282,9419,9462,9552,9637]], ["Special Forces", [10385,10462,10583,10669,10748,10766,10783,10801,10826,10852,10874,10896,10916,10937,10994,10996,11036,11055]], ["Search and Rescue", [12391,12466,12811,12895,12970,13107,13244,13381,13589,13795,14003,14372,14745,15112,16179]]]],
    ["Warrant Officer / Petty Officer 1st Class", [["Standard", [8694,8770,8850,8927,8997]], ["Specialist 1", [9390,9472,9559,9641,9717]], ["Specialist 2", [10048,10135,10228,10316,10397]], ["Special Forces", [11100,11180,11300,11382,11458,11475,11493,11510,11536,11560,11584,11605,11627,11648,11665,11682,11701,11765]], ["Search and Rescue", [13269,13351,13694,13781,13862,14000,14137,14274,14482,14689,14898,15267,15635,16003,17069]]]],
    ["Master Warrant Officer / Chief Petty Officer 2nd Class", [["Standard", [9668,9767,9865,9961,10057]], ["Specialist 1", [10152,10255,10359,10459,10560]], ["Specialist 2", [10507,10614,10670,10752,10856]], ["Special Forces", [11861,11964,12097,12201,12300,12316,12335,12352,12379,12403,12427,12446,12468,12490,12507,12524,12543,12607]], ["Search and Rescue", [14163,14260,14621,14719,14815,14954,15089,15226,15434,15641,15850,16219,16590,16957,18024]]]],
    ["Chief Warrant Officer / Chief Petty Officer 1st Class", [["Pay level A", [10562,10671,10788,10896,11001]], ["Pay level B", [11300,11420,11542,11656,11775]], ["Pay level C", [12920,13045,13171,13290,13410]], ["Special Forces", [12271,12382,12526,12637,12742,12759,12776,12796,12820,12845,12868,12889,12909,12931,12949,12967,12984,13050]], ["Search and Rescue", [15216,15324,15703,15811,15918,16054,16191,16329,16537,16744,16951,17321,17691,18058,19125]]]],
    ["Officer Cadet / Naval Cadet", [["Pay level A", [2913,2965,3033,3089]], ["Pay level B", [4044,4212,4872,5060]]]],
    ["Second Lieutenant / Acting Sub-Lieutenant", [["Pay level A", [6413,6507]], ["Pay level B", [5096,5397,5910,6433]], ["Pay level C", [5484,5948,6471,6890,7361,7833,8305]], ["Pay level D", [7001,7206,7423,7719,7881,8114,8358,8606,8864,9129,9402]], ["Pay level E", [7084,7294,7585,7874,7989,8211,8457,8710,8970,9244,9514]]]],
    ["Lieutenant / Sub-Lieutenant", [["Pay level A", [6989,7463,7937,8410]], ["Pay level B", [5397,5910,6433,7002,7580]], ["Pay level C", [6030,6550,6746,6989,7228,7463,7757,7937,8175,8410]], ["Pay level D", [7188,7474,7772,8086,8407,8746,9094,9459,9838,10228,10641]], ["Pay level E", [7466,7766,8077,8397,8739,9087,9450,9831,10221,10634,11057]]]],
    ["Captain / Lieutenant (Navy)", [["General service", [8861,9196,9534,9870,10197,10513,10825,11147,11334,11521,11712]], ["Pilot", [8861,9196,9534,9870,10197,10513,10825,11147,11574,12036,12517,13017,13538,14080,14644,15228,15838,16471,17130,17302,17723]], ["Legal officer", [9353,9793,10254,10735,11240,11768,12321,12900]], ["Medical or dental", [16188,18551,19479,20458,21979,22625,23270]]]],
    ["Major / Lieutenant-Commander", [["General service", [11983,12192,12401,12608,12815,13019,13228,13435]], ["Pilot", [14644,14938,15236,15539,15851,16168,16571,16985,17326,17760,18357]], ["Legal officer", [13730,14375,15051,15758,16498,17274,18086,18936,19826,20757,21734]], ["Medical or dental", [22625,23270,23911,24556,25200]], ["Medical or dental specialist", [27148,27923,28693,29467,30236]]]],
    ["Lieutenant-Colonel / Commander", [["General service", [13887,14111,14329,14554,14779]], ["Pilot", [18172,18354,18539,18723,18990]], ["Legal officer", [18156,19009,19960,20559,21176,22023,23235,24402]], ["Medical or dental", [25995,27318,28859,30351]], ["Medical or dental specialist", [32069,33508,34966,36424]]]],
    ["Colonel / Captain (Navy)", [["General service", [15684,16303,16923,17541]], ["Legal officer", [23262,24669,26079,27495]], ["Medical or dental", [27157,28751,30353,31962]], ["Medical or dental specialist", [32588,34502,36424,38352]]]],
    ["Brigadier-General / Commodore", [["General service", [18565,19060,19585,20097]], ["Legal officer", [23307,25015,26721,28434]], ["Medical or dental", [28807,30501,32192,33894]]]],
    ["Major-General / Rear-Admiral", [["General service", [21301,22523,23790,25020]], ["Medical or dental", [30559,32358,34147,35944]]]],
    ["Lieutenant-General / Vice-Admiral", [["General service", [27361,28102,28879,29619]]]]
  ];

  /** Pension contributions for a year of pensionable pay. */
  function pension(year, group, pay, full35) {
    const [low, high] = RATES[year][group], line = DATA[year].cpp.ympe;
    return full35 ? pay * 0.01 : Math.min(pay, line) * low + Math.max(0, pay - line) * high;
  }

  /** i: { year, group: "g1"|"g2", pay (a month), allow (taxable, a month), service (a year), full35, province (where you work), home, freq, months (deployed), extra (taxable, a month) } */
  function work(i) {
    const D = DATA[i.year], { pay, allow = 0, service = 0, freq = 24, months = 0, extra = 0 } = i;
    const regular = 12 * (pay + allow), rpp = pension(i.year, i.group, 12 * pay, i.full35), rppAll = pension(i.year, i.group, 12 * pay + service, i.full35);
    const year = (gross, mission = 0, p = i.province) => {
      const r = E.payrollYear(p, gross, D, { rpp: rppAll, mission });
      return { gross, rpp: rppAll, tax: r.incomeTax, contrib: r.pension + r.ei + r.qpip + r.payrollTax, rate: r.marginalRate, net: r.netIncome,
        keep: gross - rppAll - r.incomeTax - r.pension - r.ei - r.qpip - r.payrollTax };
    };
    const pays = J.pays(D, i.province, regular, freq, rpp), base = year(regular + service);
    const out = { pays, steps: J.steps(pays), base, rpp };
    const two = i.home && i.home !== i.province;
    if (two) { const tax = year(regular + service, 0, i.home).tax; out.home = { tax, diff: tax - base.tax }; }
    // The tax return follows the province where you live; CPP, EI and payroll tax follow the one where you work.
    const filed = (gross, mission) => {
      const w = year(gross, mission), h = two ? year(gross, mission, i.home) : w;
      return { ...w, tax: h.tax, rate: h.rate, keep: w.keep + w.tax - h.tax };
    };
    if (months > 0) {
      const away = pay + allow + extra, perMonth = Math.min(CAP, away - rpp / 12);   // tax-free part of one deployed month
      const there = filed(regular + service + extra * months, perMonth * months), taxed = filed(regular + service + extra * months), usual = filed(regular + service);
      const pay1 = J.pays(D, i.province, 12 * away, freq, rpp, 12 * perMonth)[0];
      const stub = E.payrollYear(i.province, regular, D, { rpp }).incomeTax;
      // Taken off during the year: regular tax while home, only the part over the limit while away, and the tax on the yearly service pay.
      const taken = stub * (12 - months) / 12 + pay1.tax * freq * months / 12 + (base.tax - stub);
      out.away = { ...there, perMonth, box43: perMonth * months, saved: taxed.tax - there.tax, more: there.keep - usual.keep, usualRate: usual.rate, taken, pay: pay1, grossPay: 12 * away / freq, over: Math.max(0, away - rpp / 12 - CAP), refund: taken - there.tax };
    }
    return out;
  }

  /** The whole year's tax return. i: as for work(). o: { ytd: { pay, allow, tax, rpp, cpp } from a pay statement (rpp and cpp can be null), from and to
   *  (the statement covers the first `from` pays; the last pay is number `to`), other, otherTax, rrsp, dues, medical, donations } */
  function filing(i, o = {}) {
    const D = DATA[i.year], { pay, allow = 0, service = 0, freq = 24, months = 0, extra = 0 } = i, w = work(i), y = o.ytd;
    const rest = y ? w.pays.slice(o.from, o.to) : [], sum = (k) => rest.reduce((a, p) => a + p[k], 0);
    const gross = y ? y.pay + (y.allow || 0) + 12 * (pay + allow) / freq * rest.length : 12 * (pay + allow) + service + extra * months;
    const rpp = y ? (y.rpp == null ? w.rpp / (12 * pay) * y.pay : y.rpp) + sum("rpp") : w.base.rpp;
    const taken = y ? y.tax + sum("tax") : w.away ? w.away.taken : w.base.tax;
    const mission = w.away ? Math.min(w.away.box43, Math.max(0, gross - rpp)) : 0;
    const run = (rrsp) => E.estimateFull({ province: i.home || i.province, withheld: taken + (o.otherTax || 0), income: { employment: gross, other: o.other || 0 },
      deductions: { rpp, rrsp, mission, unionDues: o.dues || 0 }, credits: { medical: o.medical || 0, donations: o.donations || 0 } }, D);
    const r = run(o.rrsp || 0), due = E.payrollYear(i.province, gross, D, { rpp });
    // A year cut short: payroll spreads the CPP exemption over 12 months, but the return gives all of it, so the extra comes back.
    const C = i.province === "QC" ? D.qpp : D.cpp, most = (C.ympe - C.exemption) * C.rate + (C.yampe - C.ympe) * C.rate2;
    const extraCpp = y && y.cpp != null ? Math.min(y.cpp + sum("cpp") + sum("cpp2"), most) - due.pension : 0, cppBack = extraCpp >= 20 ? extraCpp : 0;
    return { r, gross, rpp, taken, mission, cppBack, left: rest.length, refund: r.refund + cppBack, per1000: run((o.rrsp || 0) + 1000).refund - r.refund, pension: due.pension, ei: due.ei };
  }
  window.Military = { work, filing, pension, RANKS, CAP };

  // ---------- The "Military and federal pay" section of the full estimator (pro.html, part of Pro) ----------
  const box = document.getElementById("milBox");
  if (!box) return;
  const $ = (id) => document.getElementById(id), D = DATA[2026];
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const num = (id) => { const n = window.NRnum($(id).value); return n > 0 ? n : 0; };
  const typed = (id) => $(id).value.trim() !== "", opt = (id) => (typed(id) ? num(id) : null);
  const wrong = (id) => typed(id) && !(window.NRnum($(id).value) >= 0);   // typed, but not a usable number
  const row = (label, v, c = "") => `<dt class="${c}">${label}</dt><dd class="${c}">${v}</dd>`;
  const STORE = "nr-mil-2026", IDS = [...box.querySelectorAll("select, input")].map((el) => el.id);

  Object.entries(D.provinces).sort((x, y) => t(x[1].name).localeCompare(t(y[1].name), LOC)).forEach(([code, p]) => $("milWork").add(new Option(t(p.name), code)));
  RANKS.forEach(([name], n) => $("milRank").add(new Option(t(name), n)));
  $("milRank").add(new Option(t("Not listed: I'll type my pay"), "-1"));
  for (let n = 0; n < 12; n++) ["milMonth", "milLast"].forEach((id) => $(id).add(new Option(new Date(2027, n, 15).toLocaleDateString(LOC, { month: "long" }), n + 1)));
  $("milMonth").value = new Date().getMonth() + 1; $("milLast").value = 12;

  // A rank has its trade groups, and a group its pay increments.
  function fillTrade(want) {
    const r = RANKS[+$("milRank").value], sel = $("milTrade");
    sel.replaceChildren(...(r ? r[1] : []).map(([name], n) => new Option(t(name), n)));
    if (r && r[1][want]) sel.value = want;
  }
  function fillStep(want) {
    const g = RANKS[+$("milRank").value]?.[1][+$("milTrade").value], sel = $("milStep");
    if (!g) return sel.replaceChildren();
    const first = +$("milRank").value === 0 || g[0].startsWith("Medical") ? 1 : 0;   // these two tables start at increment 1
    sel.replaceChildren(...g[1].map((v, n) => new Option(`${n + first ? n + first : t("Basic pay")} (${money(v)})`, n)));
    sel.value = g[1][want] ? want : g[1].length - 1;
  }

  let saved = null, result = null;
  try { saved = JSON.parse(localStorage.getItem(STORE)); localStorage.removeItem("nr-military"); } catch (e) { /* private mode */ }
  $("milRank").value = "1";
  if (saved && typeof saved === "object") IDS.forEach((id) => { const el = $(id), v = saved[id]; if (typeof v === "string" && id !== "milTrade" && id !== "milStep" && (el.tagName !== "SELECT" || [...el.options].some((o) => o.value === v))) el.value = v; });
  fillTrade(saved?.milTrade); fillStep(saved?.milStep);

  function render(e) {
    const plan = +$("milPlan").value, caf = plan === 1, police = plan === 2, listed = caf && $("milRank").value !== "-1", sheet = $("milWay").value === "1", freq = caf ? 24 : 26;
    const show = { milRankBox: caf, milTradeBox: listed && $("milTrade").options.length > 1, milStepBox: listed, milSalaryBox: !listed, milServiceBox: caf, milMonthsBox: caf || police, milExtraBox: (caf || police) && num("milMonths") > 0, milSheet: sheet, milMonthBox: caf, milLastBox: caf, milLeftBox: !caf };
    Object.entries(show).forEach(([id, on]) => ($(id).hidden = !on));
    if (e) try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(IDS.map((id) => [id, $(id).value])))); } catch (err) { /* private mode */ }

    const pay = listed ? RANKS[+$("milRank").value][1][+$("milTrade").value][1][+$("milStep").value] : num("milSalary") / 12;
    const amounts = ["milAllow"].concat(show.milExtraBox ? ["milExtra"] : [], sheet ? ["milYPay", "milYAllow", "milYTax", "milYRpp", "milYCpp"] : []);
    const from = caf ? 2 * +$("milMonth").value : freq - num("milLeft"), to = caf ? 2 * +$("milLast").value : freq, out = $("milOut");
    const wait = !listed && !typed("milSalary") ? t("Enter your yearly salary") : sheet && !typed("milYPay") ? t("Type in your pay and income tax from the Year to Date amounts on your statement.") : "";
    const bad = wait ? "" : !listed && !(pay > 0) ? t("Enter your salary as a number above zero.") : pay > 80000 ? t("That's more than this calculator handles.") : pay * 12 < 5000 ? t("Enter your pay for the whole year, not for one pay.")
      : amounts.some(wrong) ? t("Enter amounts as numbers, without a minus sign.") : num("milAllow") > 20000 || num("milExtra") > 20000 ? t("Enter allowances for one month, not for the year.")
      : show.milMonthsBox && wrong("milMonths") ? t("Enter the months as a number, such as 6.") : show.milMonthsBox && num("milMonths") > 12 ? t("Enter 12 months or less. The tax rule works one calendar year at a time.")
      : !sheet ? "" : !num("milYPay") || !typed("milYTax") ? t("Type in your pay and income tax from the Year to Date amounts on your statement.")
      : num("milYTax") + num("milYRpp") + num("milYCpp") >= num("milYPay") + num("milYAllow") ? t("The deductions add up to more than the pay. Check the numbers you typed.")
      : caf && to < from ? t("Your last month of pay can't be before the month of your statement.")
      : !caf && (!typed("milLeft") || wrong("milLeft") || num("milLeft") > 26) ? t("Enter how many pays are left this year, from 0 to 26.") : "";
    result = null; $("milUse").disabled = !!(wait || bad); $("milDone").hidden = true;
    if (wait || bad) { out.innerHTML = `<p class="${bad ? "num-warn" : "muted"}">${wait || bad}</p>`; return; }

    const live = $("province").value, months = show.milMonthsBox ? num("milMonths") : 0, prov = $("milWork").value || live, service = caf ? SERVICE_PAY[+$("milService").value] : 0;
    const you = { year: 2026, group: plan === 4 ? "g2" : "g1", pay, allow: num("milAllow"), service, province: prov, home: live, freq, months, extra: months ? num("milExtra") : 0 };
    const ytd = sheet ? { pay: num("milYPay"), allow: num("milYAllow"), tax: num("milYTax"), rpp: opt("milYRpp"), cpp: opt("milYCpp") } : null;
    const f = filing(you, ytd ? { ytd, from, to } : {}), w = work(you), notes = [];
    result = { "income.employment": f.gross, "deductions.rpp": f.rpp, "deductions.mission": f.mission, withheld: f.taken, paidCpp: f.cppBack ? f.pension + f.cppBack : 0 };
    if (w.away) notes.push(t("<b>The deployment saves you about {amount} of income tax.</b> It counts as income for benefits like the Canada Child Benefit, though.", { amount: money(w.away.saved) }));
    if (w.away && w.away.over > 0) notes.push(t("<b>Part of your pay is over the limit.</b> Only {cap} a month can be tax-free. The rest counts as taxable pay.", { cap: money(CAP) }));
    if (prov !== live) notes.push(t("Tax came off your pay at {a} rates, but your return uses {b} rates.", { a: t(D.provinces[prov].name), b: t(D.provinces[live].name) }));
    if (f.cppBack) notes.push(t(prov === "QC" ? "<b>About {amount} of extra QPP comes back to you.</b> It's counted in your refund." : "<b>About {amount} of extra CPP comes back to you.</b> It's counted in your refund.", { amount: money(f.cppBack) }));
    if (sheet && service) notes.push(t("Military Service Pay counts only if it's already in the numbers you typed."));
    notes.push(sheet ? t("Pays still to come this year, counted at the pay you picked above: {n}.", { n: f.left }) : t("This assumes the same pay all year and basic tax claims. If you had a raise, a promotion or left partway, use the numbers from your pay statement instead."));
    out.innerHTML = `<dl class="breakdown">${row(t("Take-home on each pay"), money(w.pays[0].net))}${w.away ? row(t("Take-home while deployed"), money(w.away.pay.net)) : ""}${row(t("Pay for the year, T4 box 14"), money(f.gross))}${row(t("Federal pension plan, box 20"), money(f.rpp))}${f.mission ? row(t("Deployed pay, box 43"), money(f.mission)) : ""}${row(t(prov === "QC" ? "Income tax taken off, box 22 + RL-1 box E" : "Income tax taken off, box 22"), money(f.taken))}</dl>
      <ul class="pay-advice">${notes.map((n) => `<li>${n}</li>`).join("")}</ul>`;
  }

  box.addEventListener("change", (e) => { if (e.target.id === "milRank") { fillTrade(); fillStep(); } else if (e.target.id === "milTrade") fillStep(); render(e); });
  box.addEventListener("input", render);
  $("province").addEventListener("change", () => render());
  $("milUse").addEventListener("click", () => {
    if (!result) return;
    let el;
    Object.entries(result).forEach(([k, v]) => { const n = Math.round(v * 100) / 100; el = document.querySelector(`[data-k="${k}"]`); el.value = n ? (window.NR_LANG === "fr" ? String(n).replace(".", ",") : n) : ""; });
    el.dispatchEvent(new Event("input", { bubbles: true }));
    $("milDone").hidden = false;
    if (window.innerWidth < 900) $("headline").scrollIntoView({ block: "center", behavior: "smooth" });
  });
  const open = () => { if (location.hash === "#military") { $("military").open = true; $("military").scrollIntoView(); } };
  window.addEventListener("hashchange", open);
  window.addEventListener("pageshow", () => render());
  render(); open();
})();
