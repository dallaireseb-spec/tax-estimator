/* For the Pro page: the year-by-year history and the document checklist. */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const HIST = "te-history";
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
  const signed = (n) => (n >= 0 ? "+" : "−") + money(Math.abs(n));

  /** One row per tax year. */
  function history(out) {
    let remote = null;   // array when signed in
    const signedIn = () => !!(window.TEAuth && window.TEAuth.user);
    const local = () => { try { return JSON.parse(localStorage.getItem(HIST)) || []; } catch { return []; } };
    const all = () => (signedIn() && remote ? remote : local());

    async function fetchRows() {
      const { data, error } = await window.TEAuth.client.from("history").select("tax_year, data, saved_at");
      if (error) { console.warn("History load failed", error.message); return null; }
      return data.map((r) => ({ ...r.data, year: r.tax_year, saved: r.saved_at }));
    }
    const put = (rows) => window.TEAuth.client.from("history")
      .upsert(rows.map((e) => ({ user_id: window.TEAuth.user.id, tax_year: e.year, data: e, saved_at: e.saved })));

    async function load() {
      let rows = await fetchRows();
      if (!rows) return;
      if (!rows.length && local().length) { await put(local()); rows = (await fetchRows()) || []; }   // first sign-in: move this browser's history
      remote = rows;
      render();
    }

    async function save(entry) {
      if (signedIn()) {
        const rows = await fetchRows();   // fresh copy, in case another device saved
        if (!rows) { alert(t("Couldn't save to your account: ") + t("Try again in a minute.")); return; }
        const row = entry;
        const { error } = await put([row]);
        if (error) { alert(t("Couldn't save to your account: ") + error.message); return; }
        remote = [...rows.filter((x) => x.year !== entry.year), row];
      } else {
        const rows = local();
        localStorage.setItem(HIST, JSON.stringify([...rows.filter((x) => x.year !== entry.year), entry]));
      }
      render();
    }

    async function remove(year) {
      const without = (rows) => rows.filter((x) => x.year !== year);
      if (signedIn()) {
        const rows = await fetchRows();
        if (!rows) return;
        const { error } = await window.TEAuth.client.from("history").delete().eq("tax_year", year);
        if (error) { console.warn("History delete failed", error.message); return; }
        remote = without(rows);
      } else {
        localStorage.setItem(HIST, JSON.stringify(without(local())));
      }
      render();
    }

    function render() {
      const h = all().filter((e) => e.totalIncome != null).sort((a, b) => a.year - b.year);
      if (!h.length) {
        window.UI.setHTML(out, signedIn()
          ? `<p class="muted">${t("Save your estimate to compare years later. Saved to your account.")}</p>`
          : `<p class="muted">${t("Save your estimate to compare years later. <a href='account.html'>Sign in</a> to keep it across devices; otherwise it stays in this browser.")}</p>`);
        return;
      }
      window.UI.setHTML(out, `<table class="hist"><thead><tr><th>${t("Year")}</th><th>${t("Income")}</th><th>${t("Tax")}</th><th>${t("Refund/owing")}</th><th></th></tr></thead><tbody>${
        h.map((e, i) => {
          const prev = h[i - 1];
          const chg = prev ? ` <small>(${signed(e.incomeTax - prev.incomeTax)})</small>` : "";
          return `<tr><td>${e.year}</td><td>${money(e.totalIncome)}</td><td>${money(e.incomeTax)}${chg}</td><td>${e.refund == null ? "—" : (e.refund >= 0 ? "" : "−") + money(Math.abs(e.refund))}</td>
            <td><button type="button" class="link" data-hdel="${e.year}" aria-label="${t("Delete {y} entry", { y: e.year })}">✕</button></td></tr>`;
        }).join("")}</tbody></table>`);
    }

    window.addEventListener("te:auth", (e) => { if (e.detail.user) load(); else { remote = null; render(); } });
    out.addEventListener("click", (e) => { const y = e.target.dataset.hdel; if (y) remove(+y); });
    return { save, render };
  }

  // Documents to gather, from the answers given.
  function checklist(input) {
    const i = input.income, d = input.deductions, c = input.credits, L = [];
    if (i.employment) L.push("T4 slip(s) from every employer");
    if (i.selfEmployment) L.push("Business income and expense records for form T2125 (receipts, invoices, mileage log)");
    if (i.interest || i.eligibleDividends || i.nonEligibleDividends) L.push("T5 / T3 investment slips");
    if (i.capitalGains) L.push("T5008 or broker statements with purchase cost (adjusted cost base) for Schedule 3");
    if (i.rental) L.push("Rental income and expense records for form T776");
    if (i.pension) L.push("T4A / T4RIF pension slips");
    if (i.governmentPensions) L.push("T4A(P) slip (CPP/QPP)");
    if (i.oas) L.push("T4A(OAS) slip");
    if (i.eiBenefits) L.push("T4E slip");
    if (d.rrsp) L.push("RRSP contribution receipts (including the first 60 days of 2027)");
    if (d.fhsa) L.push("FHSA contribution slip (T4FHSA)");
    if (d.childcare) L.push("Child care receipts with provider name and SIN/business number");
    if (d.moving) L.push("Moving expense receipts and old/new addresses (form T1-M)");
    if (d.unionDues) L.push("Union or professional dues receipts (often on your T4, box 44)");
    if (d.employmentExpenses) L.push("Form T2200 from your employer + home office expense records");
    if (c.medical) L.push("Medical receipts for any 12-month period ending in 2026");
    if (c.donations) L.push("Official donation receipts");
    if (c.tuition) L.push("T2202 tuition slip");
    if (c.disability) L.push("Approved Disability Tax Credit certificate (T2201)");
    if (c.homeBuyer) L.push("Purchase agreement / deed for your first home");
    if (c.adoption) L.push("Adoption expense receipts and adoption order");
    L.push("Your 2025 Notice of Assessment (RRSP room, carry-forwards)");
    return L.map((x) => t(x));
  }

  /**
   * What a contribution really costs after the tax saved and the extra benefits. o: a planner result (engine optimise).
   * Rows: the FHSA first, then the turning point, half and all of the RRSP room.
   */
  function realCost(o, title) {
    const pick = (a) => o.curve.reduce((m, c) => (Math.abs(c.amount - a) < Math.abs(m.amount - a) ? c : m), o.curve[0]), rows = [];
    if (o.fhsa) rows.push(["FHSA", o.fhsa, o.fhsaSaving, o.fhsaBenefits]);
    if (o.curve.length) {
      const at = [o.rrspSweetSpot, o.room / 2, o.room].map((a) => pick(a)).sort((x, y) => x.amount - y.amount);
      at.filter((c, i) => !i || c.amount - at[i - 1].amount >= 500 || (c.amount === o.room && c.amount > at[i - 1].amount)).forEach((c) => rows.push(["RRSP", c.amount, c.saving, c.benefits]));
    }
    if (!rows.length) return "";
    const ben = rows.some((r) => Math.abs(r[3]) >= 1);
    return `<h3 class="rc-title">${title}</h3><table class="real-cost"><thead><tr><th>${t("You put in")}</th><th>${t("Tax saved")}</th>${ben ? `<th>${t("More benefits")}</th>` : ""}<th>${t("Real cost to you")}</th></tr></thead><tbody>${
      rows.map(([kind, a, saving, b]) => `<tr><td>${money(a)} <small>${t(kind)}</small></td><td>${money(saving - b)}</td>${ben ? `<td>${money(b)}</td>` : ""}<td><b>${money(a - saving)}</b></td></tr>`).join("")}</tbody></table>${
      o.fhsa && o.curve.length ? `<p class="muted small">${t("The RRSP amounts come on top of the FHSA.")}</p>` : ""}`;
  }
  const overRoom = (o) => t("You entered {a} more in RRSP contributions than your room. You can only deduct up to your room, and going more than $2,000 over it can cost 1% a month.", { a: money(o.rrspOver) });
  // The small print under the planner. ben: benefits are part of the result.
  const planNotes = (ben) => `<p class="muted">${t("Contributions made in the first 60 days of 2027 count for 2026.")} ${
    ben ? t("Benefits are the federal ones paid from July 2027 to June 2028, plus Quebec's child care credit.") + " " : ""}${t("Money you take out of an RRSP later counts as income that year.")}</p>`;

  window.NRShared = { history, checklist, realCost, planNotes, overRoom };
})();
