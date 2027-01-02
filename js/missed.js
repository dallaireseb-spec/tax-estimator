/* Missed credits check (missed-credits.html): a few ticks -> credits and benefits to look for, what each is worth,
   and how to claim it for this year and past ones. find() is pure maths (tested in tests.html). Checked December 2026. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", E = window.TaxEngine, D = window.TAX_DATA;
  const R = {
    accessMax: 20000, teacherMax: 1000, teacherRate: 0.25,
    bcRent: { max: 400, from: 66189, rate: 0.02 },                             // gov.bc.ca, 2026
    learningBond: 58523,                                                       // ESDC notice 1138: families with 1 to 3 children, July 2026 - June 2027
    dental: 90000,                                                             // Canada.ca/dental
    gis: { single: 23112 + 9000, couple: 55392 + 9000 },                       // Canada.ca, Oct - Dec 2026, + about one year of OAS (not counted, but people type it). Couple = partner without OAS
    cdb: { single: 46500, couple: 72000 },                                     // Canada.ca: 23,000 / 32,500 + working income exemption, then 20% (10% each when both get it)
    trillium: { under65: 95000, senior: 112000 },                              // 2026 most 1,307 / 1,488, less 2% of income over about 30,000 / 37,000 (families)
    solidarity: { single: 64545, couple: 70395, child: 2634 },                 // revenuquebec.ca, July 2026 - June 2027
  };

  /** i: { province, income, partner (null = none), pension, age65, kids6, kids17, + ticks and amounts }. Amounts are yearly, at 2026 rates. */
  function find(i) {
    const couple = i.partner != null, kids = i.kids6 + i.kids17, qc = i.province === "QC", other = i.partner || 0;
    const kidDis = i.childDtc && kids ? (i.kids17 ? { dis6to17: 1 } : { disUnder6: 1 }) : {};
    const person = (income, partner, credits = {}, deductions = {}, pension = false) => E.estimateFull({
      province: i.province, income: i.pension ? { [pension ? "pension" : "other"]: income } : { employment: income }, deductions,
      credits: { age65: i.age65, childDisability: false, ...credits }, kidsUnder6: i.kids6, kids6to17: i.kids17, ...kidDis,
      family: couple ? { net: partner, netQC: partner, seniorQC: 0, childcare: 0, age65: false, claims: true } : null }, D);
    const me = (c, d, p) => person(i.income, other, c, d, p), base = me(), worth = (r) => Math.max(0, r.refund - base.refund);
    const claims = [], all = {}, allD = {};
    let allPension = false;
    const credit = (id, c) => { Object.assign(all, c); claims.push({ id, amount: worth(me(c)) }); };
    const deduct = (id, d) => { Object.assign(allD, d); claims.push({ id, amount: worth(me({}, d)) }); };

    if (couple && worth(me({ spouseNet: other })) > 1) credit("spouse", { spouseNet: other });
    if (!couple && kids) credit("eligible", { eligibleDependant: true, dependantIncome: 0 });
    if (i.childDtc && kids) credit("childDtc", { childDisability: true });
    if (i.relative) credit("caregiver", { caregiver: true });
    if (i.dtc) credit("disability", { disability: true });
    if (i.medical > 0) credit("medical", { medical: i.medical });
    if (i.donations > 0) credit("donations", { donations: i.donations });
    if (i.tuition > 0) credit("tuition", { tuition: i.tuition });
    if (i.home) credit("home", { homeBuyer: true });
    if (i.volunteer) credit("volunteer", { volunteer: true });
    if (i.alone && qc && !couple) credit("alone", { livesAlone: true });
    if (i.pension) { allPension = true; claims.push({ id: "pension", amount: worth(me({}, {}, true)) }); }
    if (i.moving > 0) deduct("moving", { moving: i.moving });
    if (i.dues > 0) deduct("dues", { unionDues: i.dues });
    if (i.office > 0) deduct("office", { employmentExpenses: i.office });

    // Child care: the partner with the lower income claims it.
    let careElsewhere = 0;
    if (i.care > 0 && kids) {
      if (couple && other < i.income) {
        careElsewhere = Math.max(0, person(other, i.income, {}, { childcare: i.care }).refund - person(other, i.income).refund);
        claims.push({ id: "care", amount: careElsewhere, partner: true });
      } else deduct("care", { childcare: i.care });
    }

    // Together: one credit can use up the tax another would have saved, so this can be less than the sum.
    const full = me(all, allD, allPension), P = D.provinces[i.province];
    let left = full.incomeTax, total = worth(full) + careElsewhere;
    const extra = (id, value, refundable) => {
      claims.push({ id, amount: refundable ? value : Math.min(value, base.incomeTax) });
      const use = refundable ? value : Math.min(value, left);
      if (!refundable) left -= use;
      total += use;
    };
    const fed = D.federal.creditRate * (qc ? 1 - D.federal.quebecAbatement : 1);
    if (i.loan > 0) extra("loan", i.loan * (fed + (qc ? 0 : P.creditRate)));
    if (i.access > 0) extra("access", Math.min(i.access, R.accessMax) * fed);
    if (i.teacher > 0) extra("teacher", Math.min(i.teacher, R.teacherMax) * R.teacherRate, true);

    // Benefits follow the family's net income.
    const net = full.netIncome, family = net + other;
    if (i.rent && i.province === "BC") { const v = Math.max(0, R.bcRent.max - Math.max(0, family - R.bcRent.from) * R.bcRent.rate); if (v >= 1) extra("bcRent", v, true); }
    claims.sort((a, b) => b.amount - a.amount);
    const work = (n) => (i.pension ? 0 : n);
    const b = E.benefits({ province: i.province, netIncome: net, spouseNetIncome: couple ? other : null, workingIncome: work(i.income) + (couple ? other : 0),
      lowerWorkingIncome: Math.min(work(i.income), other), lowerNetIncome: Math.min(net, other), kidsUnder6: i.kids6, kids6to17: i.kids17, ...kidDis }, D);
    const benefits = [["ccb", b.ccb + b.cdb], ["cgeb", b.cgeb], ["cwb", b.cwb]].filter(([, v]) => v >= 1).map(([id, amount]) => ({ id, amount }));

    const look = [];
    const see = (id, yes, amount) => { if (yes) look.push({ id, amount: amount || null }); };
    see("unfiled", i.unfiled);
    see("dtc", i.limits && !i.dtc, worth(me({ disability: true })));
    see("cdb", (i.dtc || i.limits) && !i.age65 && family < (couple ? R.cdb.couple : R.cdb.single));
    see("solidarity", qc && family < (couple ? R.solidarity.couple : R.solidarity.single) + (couple || kids ? kids * R.solidarity.child : 0));
    see("trillium", i.province === "ON" && family < (i.age65 ? R.trillium.senior : R.trillium.under65));
    see("mbRent", i.rent && i.province === "MB");
    see("gis", i.age65 && family < (couple ? R.gis.couple : R.gis.single));
    see("bond", kids > 0 && kids < 4 && family <= R.learningBond);
    see("dental", i.noDental && family < R.dental);
    see("north", i.north);
    see("training", i.tuition > 0 && !i.age65);
    see("cheque", true);
    return { claims, total, benefits, look, net, family };
  }

  /** First and last tax years that can still be changed: any of the 10 previous calendar years. */
  const window10 = (now) => ({ first: now - 10, last: now - 1 });
  window.MissedCredits = { find, window10, R };

  const form = document.getElementById("missForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id), KEEP = "nr-missed";
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

  // id: [name, where to look on the return, what to know]
  const TEXT = {
    spouse: ["Spouse or partner amount", "Line 30300", "For a partner with little or no income. Many provinces have their own amount too."],
    eligible: ["Amount for an eligible dependant", "Line 30400", "For a single parent, for one child under 18 who lives with you. Only one person can claim it for a child, and shared custody or support payments have extra rules."],
    childDtc: ["Disability amount for your child", "Line 31800", "The part your child doesn't need moves to you, with an extra amount for a child under 18."],
    caregiver: ["Canada caregiver amount", "Line 30450", "We assumed your relative has little or no income. The amount shrinks as their income goes up."],
    disability: ["Disability amount", "Line 31600", "Once your certificate is approved, you can claim it for each year it covers."],
    medical: ["Medical expenses", "Line 33099", "Dentist, glasses, prescriptions, therapy and the health premiums taken off your pay all count. You can pick any 12 months that end in the tax year. Only the part above 3% of your income (or about $2,900, if that's less) helps."],
    donations: ["Donations", "Line 34900", "Receipts you never used can be claimed for up to 5 years. Couples do better putting them all on one return."],
    tuition: ["Tuition", "Line 32300", "Use slip T2202. What you don't need carries forward, or up to $5,000 a year can go to a partner, parent or grandparent."],
    home: ["Home buyers' amount", "Line 31270", "For the year you bought, if neither of you lived in a home either of you owned that year or in the 4 years before. One claim per home."],
    volunteer: ["Volunteer firefighter or search and rescue", "Lines 31220 and 31240", "For 200 hours or more in the year."],
    alone: ["Amount for a person living alone", "Schedule B, Quebec return", "Quebec only. You must have lived alone all year, or only with your children under 18."],
    pension: ["Pension income amount", "Line 31400", "Under 65, it's mostly for a pension paid for life by a former employer's plan. From 65, RRIF payments count too."],
    moving: ["Moving expenses", "Line 21900, form T1-M", "Movers, travel, storage and some home-selling costs, if you moved at least 40 km closer to a new job or full-time studies. They only count against income earned at the new place."],
    dues: ["Union and professional dues", "Line 21200", "Dues in box 44 of your T4 are often counted. Dues you paid yourself are the ones people miss."],
    office: ["Home office", "Line 22900, forms T777 and T2200", "Your employer has to sign form T2200, and you must have worked at home more than half the time for at least 4 weeks in a row. Part of your rent can count, but not a mortgage."],
    care: ["Child care", "Line 21400, form T778", "Daycare, day camps and babysitters with a receipt all count."],
    loan: ["Student loan interest", "Line 31900", "Government student loans only, not a bank line of credit. Interest you never claimed can be used for up to 5 years."],
    access: ["Home accessibility", "Line 31285", "Ramps, grab bars, walk-in tubs and similar work, for someone 65 or older or with the Disability Tax Credit. Don't count the same bill as a medical expense too."],
    teacher: ["Teacher and early childhood educator supplies", "Lines 46800 and 46900", "You get back 25% of up to $1,000, even if you owe no tax. Your employer may have to confirm the supplies."],
    bcRent: ["B.C. renter's tax credit", "Form BC479", "For renting your home in B.C. for at least 6 months of the year. It's paid even if you owe no tax."],
    ccb: ["Canada Child Benefit", "Form RC66 or your CRA account", "Paid monthly. Both parents must file every year, even with no income. If you never applied, it can go back up to 10 years, with proof."],
    cgeb: ["Groceries and Essentials Benefit", "File your return", "This replaced the GST/HST credit. It's paid every 3 months, with no form to fill in once you file."],
    cwb: ["Canada Workers Benefit", "Schedule 6", "For low pay, from age 19. Your tax software fills in Schedule 6. If it's missing from an old return, ask for a change."],
    unfiled: ["File the years you skipped", "", "Benefits aren't paid for a year with no return. You can still file old years, and refunds can go back 10 years."],
    dtc: ["Ask for the Disability Tax Credit", "Form T2201", "It's not only for wheelchairs or blindness: diabetes care, ADHD, depression and chronic pain are sometimes approved, depending on how much they affect you. A medical practitioner fills in part of the form. If you qualify, it can go back up to 10 years. The amount is what each year could be worth."],
    cdb: ["Canada Disability Benefit", "Canada.ca", "Up to about $200 a month from age 18 to 64, with an approved Disability Tax Credit and a low income. You have to apply."],
    solidarity: ["Solidarity tax credit", "Schedule D, Quebec return", "Paid to low and middle incomes, renters and owners. Without Schedule D, you only get the basic part and miss the housing part. You have until December 31 of the fourth year after the tax year."],
    trillium: ["Ontario Trillium Benefit", "Form ON-BEN", "Helps with rent, property tax and energy. The rent part is only paid if you fill in form ON-BEN with your return. At higher incomes, it's only paid if your rent or property tax is high."],
    mbRent: ["Manitoba renters credit", "Form MB479", "Up to $625 for 2026, and more for some seniors. Manitoba only goes back 3 years."],
    gis: ["Guaranteed Income Supplement", "Service Canada", "Extra monthly money on top of Old Age Security. Without counting Old Age Security, your income must be under $23,112 if you're single, or $30,528 together if you both get it ($55,392 if your partner doesn't). It isn't always automatic, so ask if you don't get it."],
    bond: ["Canada Learning Bond", "Open an RESP", "Up to $2,000 per child for school, and you don't have to put in any money. It covers past years too, until the day before they turn 21."],
    dental: ["Canadian Dental Care Plan", "Canada.ca/dental", "For people with no dental insurance and a family income under $90,000. You have to apply."],
    north: ["Northern residents deduction", "Line 25500, form T2222", "For living in a listed northern zone for at least 6 months in a row. It can be worth thousands."],
    training: ["Canada training credit", "Line 45350", "From age 26 to 65, you may get back up to half your course fees. Your limit is on your last notice of assessment."],
    cheque: ["Uncashed cheques", "CRA account", "Government cheques never expire. Sign in to your CRA account and look for Uncashed cheques."],
  };

  // Somebody who tapped the link under a video sees its character first.
  const VIDEO = { "tiktok-kevin": { img: "kevin.webp", alt: t("Kevin, the bag of milk from the video"), h1: t("Kevin was worth <em>$0.00</em>. What can you claim?") } }[new URLSearchParams(location.search).get("from")];
  if (VIDEO) {
    const hero = document.querySelector(".hero"), h1 = hero.querySelector("h1");
    hero.classList.add("from-video");
    h1.innerHTML = VIDEO.h1;
    h1.insertAdjacentHTML("beforebegin", `<img src="/img/${VIDEO.img}" alt="${VIDEO.alt}" width="144" height="144">`);
    hero.querySelector(".lead").textContent = t("Tap what you paid for and see what it's worth. Free, no sign-up.");
  }

  // Amounts to tap, so a phone needs no keyboard: data-picks="<field>:<amount>,<amount>".
  form.querySelectorAll("[data-picks]").forEach((box) => {
    const [id, list] = box.dataset.picks.split(":");
    list.split(",").forEach((n) => {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.fill = n; b.textContent = money(+n);
      b.addEventListener("click", () => { $(id).value = (+n).toLocaleString(LOC); render(); });
      box.append(b);
    });
    box.setAttribute("role", "group"); box.setAttribute("aria-label", t("Pick an amount"));
  });

  // Phones: the answer stays at the bottom of the screen until the list itself is in view.
  const showBar = window.UI.answerBar($("missResult")).show;

  Object.entries(D.provinces).sort((a, b) => t(a[1].name).localeCompare(t(b[1].name), LOC)).forEach(([code, p]) => $("province").add(new Option(t(p.name), code)));
  $("province").value = localStorage.getItem("te-province") || "ON";
  const FIELDS = [...form.querySelectorAll("input, select")];
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEEP)) || {};
    FIELDS.forEach((f) => { if (f.id in kept) { if (f.type === "checkbox") f.checked = kept[f.id]; else f.value = kept[f.id]; } });
  } catch (e) { /* private mode */ }
  form.querySelectorAll("details").forEach((d) => { if ([...d.querySelectorAll("input")].some((f) => (f.type === "checkbox" ? f.checked : +f.value > 0))) d.open = true; });   // answers kept from before stay in sight

  const num = (id) => { const n = window.NRnum($(id).value); return isNaN(n) ? 0 : n; };
  const on = (id) => $(id).checked && !$(id).closest("label").hidden;
  const count = (id) => Math.min(12, Math.max(0, Math.floor(num(id))));

  function item(x) {
    const [name, line, info] = TEXT[x.id], worth = x.amount == null ? "" : x.amount >= 1 ? t(x.id === "dtc" ? "about {n} a year" : "about {n}", { n: money(x.amount) }) : t(x.partner ? "not with this income" : x.low ? "too low to help at this income" : "no tax left to lower");
    return `<li><div class="miss-top"><b>${t(name)}</b>${worth ? `<span class="${x.amount >= 1 ? "good" : "muted"}">${worth}</span>` : ""}</div>${line ? `<small>${t(line)}</small>` : ""}<p>${t(info)}${x.partner ? " " + t("The partner with the lower income claims it, so it goes on theirs.") : ""}${x.id === "care" && $("province").value === "QC" ? " " + t("In Quebec, reduced-fee daycare counts on the federal return, but not for the Quebec credit.") : ""}</p></li>`;
  }
  const group = (title, note, list) => (list.length ? `<h3>${title}</h3>${note ? `<p class="muted small">${note}</p>` : ""}<ul class="miss-list">${list.map(item).join("")}</ul>` : "");

  function render() {
    localStorage.setItem("te-province", $("province").value);
    try { sessionStorage.setItem(KEEP, JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f.id, f.type === "checkbox" ? f.checked : f.value])))); } catch (e) { /* private mode */ }
    const prov = $("province").value, couple = $("couple").checked, kids = count("kids6") + count("kids17");
    $("partnerBox").hidden = !couple;
    $("aloneBox").hidden = prov !== "QC" || couple;
    $("rentBox").hidden = !["BC", "MB"].includes(prov);
    form.querySelectorAll("[data-kids]").forEach((el) => { el.hidden = !kids; });
    form.querySelectorAll("[data-sub]").forEach((el) => { el.hidden = !on(el.dataset.sub); });
    const sum = (id) => (on(id) ? Math.max(0, num(id + "Amt")) : 0);
    const typed = $("income").value.trim(), bad = num("income") < 0 || num("partnerIncome") < 0 || form.querySelectorAll(".sub:not([hidden]) input").length && [...form.querySelectorAll(".sub:not([hidden]) input")].some((el) => window.NRnum(el.value) < 0);
    form.querySelectorAll("[data-picks]").forEach((box) => { const v = num(box.dataset.picks.split(":")[0]); box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", v === +b.dataset.fill)); });
    const ticked = [...form.querySelectorAll(".tap input")].filter((f) => f.checked);
    const blank = ticked.find((f) => $(f.id + "Amt") && !sum(f.id));
    const head = $("headline"), ready = typed !== "" && !bad && !isNaN(window.NRnum(typed));
    $("missOut").hidden = !ready;
    if (!ready) {
      head.className = "headline empty";
      head.innerHTML = `<span class="label">${t(bad ? "Enter amounts without a minus sign." : "Enter your income to see what to look for")}</span>`;
      if (bad || !ticked.length) showBar(""); else if (blank) showBar(t("About how much did you pay?"), t("Answer"), `#${blank.id}Amt`); else showBar(t("Last step: about how much do you make?"), t("Answer"), "#income");
      return;
    }
    const r = find({ province: prov, income: num("income"), partner: couple ? num("partnerIncome") : null, pension: on("pension"), age65: on("age65"), kids6: count("kids6"), kids17: count("kids17"),
      childDtc: on("childDtc"), relative: on("relative"), dtc: on("dtc"), limits: on("limits"), home: on("home"), volunteer: on("volunteer"), alone: on("alone"), rent: on("rent"), north: on("north"), noDental: on("noDental"), unfiled: on("unfiled"),
      care: sum("care"), medical: sum("medical"), donations: sum("donations"), tuition: sum("tuition"), loan: sum("loan"), moving: sum("moving"), dues: sum("dues"), office: sum("office"), access: sum("access"), teacher: sum("teacher") });
    const low = r.claims.find((c) => c.id === "medical" && c.amount < 1);
    if (low && sum("medical") <= 0.03 * r.net) low.low = true;   // medical bills only count above 3% of income
    const any = r.total >= 1, things = r.benefits.length + r.look.length;
    if (any) showBar(`${t("Worth about")} <b>${money(r.total)}</b>`, t("How to claim it"), "#missResult");
    else if (blank) showBar(t("About how much did you pay?"), t("Answer"), `#${blank.id}Amt`);
    else showBar(t("{n} things to look for", { n: things }), t("See them"), "#missResult");
    head.className = "headline" + (any ? " refund" : "");
    head.innerHTML = any ? `<span class="label">${t("If you haven't claimed these, they're worth about")}</span><span class="amount">${money(r.total)}</span><span class="label">${t("for one year, at 2026 rates")}</span>`
      : `<span class="label">${t("Tick what applies to you to see what it's worth")}</span>`;
    const y = window10(new Date().getFullYear());
    const alone = !couple && !kids && !on("age65");
    $("missOut").innerHTML = (alone ? `<p class="muted small">${t("Worked out for one person under 65 with no children. If that's not you, open Family and age: it changes the amounts.")}</p>` : "") + group(t("Look for these on your return"), t("If the line is blank, you didn't claim it."), r.claims)
      + group(t("Benefits you should be getting"), t("Yearly amounts, from the income you typed. Check your bank deposits."), r.benefits)
      + group(t("Worth a look"), "", r.look)
      + `<h3>${t("Missed one? How to get it back")}</h3><ol class="miss-steps"><li>${t("Sign in to your CRA account and choose <b>Change my return</b>. By mail, use form T1-ADJ.")}</li><li>${t("You can ask for {first} to {last}. The last day to ask for {first} is December 31, {now}.", { first: y.first, last: y.last, now: y.last + 1 })}</li>`
      + (prov === "QC" ? `<li>${t("In Quebec, ask Revenu Québec too, online or with form TP-1.R. Most amounts also go back 10 years.")}</li>` : "")
      + `<li>${t("Keep the receipts. The CRA can ask to see them.")}</li></ol>`;
  }
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  render();
  window.addEventListener("pageshow", render);
})();
