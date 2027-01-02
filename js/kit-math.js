/* Freelancer Kit math: pure functions, tested in tests.html. Rules read 2026-12-22 on canada.ca (guide T4002, chapters 1 and 3).
   D = { inc: [{ d, w, a, t, p }], exp: [{ d, w, c, a, t, s }], trips: [{ d, w, k }], sets: { 2026: {...} } }
     inc: date, client, amount before sales tax, sales tax charged, paid (1/0)
     exp: date, what, category, amount paid WITH sales tax, sales tax in it, business share in % (empty = 100)
     sets[year]: { prov, salary, expect, saved, reg, taxi, cca, car: { total, other }, home: { area, total, time, other, carry } }
   Registered for GST/HST (reg): the tax claimed back comes off the expense. Not registered: it stays in.
   Tax claimed back (guide RC4022): the work share; all of it from 90% work use, none at 10% or less. Big purchases: all above 50%, else none. */
(function () {
  "use strict";
  // Form T2125 lines, in the order of the form.
  const LINES = [["8521", "Advertising"], ["8523", "Meals and entertainment"], ["8590", "Bad debts"], ["8690", "Business insurance"], ["8710", "Interest and bank fees"],
    ["8760", "Licences and memberships"], ["8810", "Office expenses"], ["8811", "Supplies"], ["8860", "Professional fees"], ["8871", "Management and administration"],
    ["8910", "Rent (not your home)"], ["8960", "Repairs and maintenance"], ["9060", "Salaries and wages"], ["9180", "Property taxes"], ["9200", "Travel"],
    ["9220", "Phone and utilities"], ["9224", "Fuel (not for a car)"], ["9275", "Delivery and shipping"], ["9270", "Other expenses"]];
  // These don't go straight to a line: car and home costs are shared with personal use, a big purchase is written off over several years.
  const SPECIAL = [["car", "Car: gas, insurance, repairs"], ["park", "Business parking"], ["home", "Home: rent, heating, insurance"], ["cap", "Big purchase (computer, furniture)"]];
  const KNOWN = new Set([...LINES, ...SPECIAL].map((x) => x[0]));
  const MEALS = 0.5;
  const n = (v) => { const x = typeof v === "number" ? v : v == null || v === "" ? 0 : window.NRnum(v); return isFinite(x) ? x : 0; };
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100 || 0;
  const part = (a, b) => (n(b) > 0 ? Math.min(1, Math.max(0, n(a) / n(b))) : 0);
  const pct = (v) => (v == null || v === "" ? 1 : Math.min(100, Math.max(0, n(v))) / 100);
  const inYear = (x, y) => +String(x.d || "").slice(0, 4) === +y;
  const setsOf = (D, y) => { const s = D.sets?.[y] || {}; return { ...s, car: s.car || {}, home: s.home || {} }; };

  // Share of each kind of cost that counts for the business.
  function shares(D, year) {
    const s = setsOf(D, year), km = (D.trips || []).filter((x) => inYear(x, year)).reduce((a, x) => a + Math.max(0, n(x.k)), 0);
    return { km, over: n(s.car.total) > 0 && km > n(s.car.total) + 0.5, homeOver: n(s.home.total) > 0 && n(s.home.area) > n(s.home.total), car: part(km, s.car.total), home: part(s.home.area, s.home.total) * pct(s.home.time) };
  }
  // One expense: what counts (ded), the sales tax claimed back (itc) and the cost before any sharing (cost).
  function expense(e, reg, sh) {
    const a = n(e.a), tax = reg ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(n(e.t))) : 0, cost = a - tax;
    if (!KNOWN.has(e.c)) return { cost, ded: 0, itc: 0, big: 0 };
    const use = e.c === "car" ? sh.car : e.c === "home" ? sh.home : pct(e.s), half = e.c === "8523" ? MEALS : 1;
    const itc = tax * half * (e.c === "cap" ? (use > 0.5 ? 1 : 0) : use >= 0.9 ? 1 : use <= 0.1 ? 0 : use);
    if (e.c === "cap") return { cost, ded: 0, itc, big: (a - itc) * use };
    const ded = a * use * half - itc;
    return { cost: use * half > 0 ? ded / (use * half) : cost, ded, itc, big: 0 };
  }

  function totals(D, year) {
    const s = setsOf(D, year), sh = shares(D, year), by = {}, inc = D.inc.filter((x) => inYear(x, year)), exp = D.exp.filter((x) => inYear(x, year));
    let itc = 0, carCost = n(s.car.other), homeCost = n(s.home.other), park = 0, big = 0, unsorted = 0;
    exp.forEach((e) => {
      const x = expense(e, s.reg, sh);
      if (!KNOWN.has(e.c)) { unsorted++; return; }
      itc += x.itc;
      if (e.c === "car") carCost += x.cost; else if (e.c === "home") homeCost += x.cost; else if (e.c === "park") park += x.ded;
      else if (e.c === "cap") big += x.big; else by[e.c] = (by[e.c] || 0) + x.ded;
    });
    const gross = r2(inc.reduce((a, x) => a + n(x.a), 0));
    const lines = LINES.map(([c, name]) => ({ c, name, v: r2(by[c] || 0) }));
    const car = r2(carCost * sh.car + park), cca = Math.max(0, r2(n(s.cca)));
    const spent = r2(lines.reduce((a, l) => a + l.v, 0) + car + cca), before = r2(gross - spent);
    // Home office: can't create or increase a loss. What doesn't fit is kept for next year.
    const homeRaw = r2(homeCost * sh.home + Math.max(0, n(s.home.carry))), home = Math.max(0, Math.min(homeRaw, before));
    const charged = r2(inc.reduce((a, x) => a + n(x.t), 0));
    return { gross, lines, car, cca, spent, before, home, homeNext: r2(homeRaw - home), net: r2(before - home), all: r2(spent + home),
      charged, itc: r2(itc), gst: r2(charged - itc), big: r2(big), unsorted, carCost: r2(carCost), homeCost: r2(homeCost), shares: sh,
      unpaid: inc.filter((x) => !x.p && n(x.a)), count: inc.length + exp.length };
  }

  /** Tax to have put away for the profit made so far. The rate comes from the whole year's expected profit: a slow January is still taxed
      at the rate of a good year. Expected = what the person typed, else the pace so far (from March on), else the profit so far. */
  function plan(D, year, today) {
    const s = setsOf(D, year), T = totals(D, year), y = today.getFullYear();
    const day = Math.floor((new Date(y, today.getMonth(), today.getDate(), 12) - new Date(y, 0, 1, 0)) / 864e5) + 1;
    const pace = y === +year && day >= 60 ? T.net * 365 / Math.min(365, day) : T.net;
    const basis = Math.max(T.net, y > +year ? T.net : n(s.expect) > 0 ? n(s.expect) : pace, 0);
    const f = window.Freelance.setAside({ year: +year, province: s.prov || "ON", income: basis, expenses: 0, salary: Math.max(0, n(s.salary)) });
    const k = basis > 0 ? Math.max(0, T.net) / basis : 0, now = r2(Math.max(0, f.total) * k);
    return { basis: r2(basis), now, rate: basis > 0 ? Math.max(0, f.total) / basis : 0, left: r2(now - n(s.saved)), saved: n(s.saved), year: r2(Math.max(0, f.total)), instalments: f.instalments,
      parts: { tax: r2(f.tax * k), pension: r2(f.pension * k), qpip: r2(f.qpip * k), health: r2(f.health * k) }, plan: f.plan };
  }

  // GST/HST: what was billed in the four finished quarters and the current one, whatever year is on screen.
  function gst(D, year, today) {
    const q = window.Freelance.quarters(today), sales = q.map((x) => r2(D.inc.reduce((a, i) => { const [y, m] = String(i.d || "").split("-").map(Number); return a + (y === x.y && Math.floor((m - 1) / 3) === x.q ? n(i.a) : 0); }, 0)));
    return { sales, ...window.Freelance.gstCheck(sales, today, !!setsOf(D, year).taxi) };
  }
  // 12 months: earned, and what counts as spent.
  function months(D, year) {
    const s = setsOf(D, year), sh = shares(D, year), out = Array.from({ length: 12 }, () => ({ inc: 0, exp: 0 })), m = (x) => +String(x.d).slice(5, 7) - 1;
    D.inc.forEach((x) => { if (inYear(x, year)) out[m(x)].inc += n(x.a); });
    D.exp.forEach((x) => { if (inYear(x, year)) out[m(x)].exp += expense(x, s.reg, sh).ded; });
    return out.map((x) => ({ inc: r2(x.inc), exp: r2(x.exp) }));
  }
  window.KitMath = { LINES, SPECIAL, KNOWN, totals, plan, gst, months, expense, shares, num: n, r2 };
})();
