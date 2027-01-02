/* Tax slip checklist (tax-slip-checklist.html): tick what happened in the year -> the slips and receipts to wait for, who sends
   each one and about when. listFor() is pure (tested in tests.html); the rest only runs on the page.
   Slip names and timing: canada.ca "Tax slips" page, read December 27, 2026 (T4, T4A, T5 by the end of February; T3, T5013 by the end
   of March; receipts for RRSP money put in during the first 60 days, until May). */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));

  // id: [name, what it's for, who sends it, when]. when: feb, mar, may, own (nothing to wait for).
  const SLIPS = {
    t4: ["T4", "Your pay and the tax taken off", "Your employer. One from each job.", "feb"],
    t4e: ["T4E", "EI or parental benefits", "Service Canada, or Quebec's parental insurance plan", "feb"],
    t4aOas: ["T4A(OAS)", "Old Age Security", "Service Canada", "feb"],
    t4ap: ["T4A(P)", "CPP or QPP benefits", "Service Canada or Retraite Québec", "feb"],
    t4a: ["T4A", "Pension, scholarship or contract income", "Your pension plan, school or client", "feb"],
    t4rif: ["T4RIF", "Money out of a RRIF", "Your bank or investment company", "feb"],
    t4rsp: ["T4RSP", "Money out of an RRSP", "Your bank or investment company", "feb"],
    t4fhsa: ["T4FHSA", "Your First Home Savings Account", "Your bank or investment company", "feb"],
    t5: ["T5", "Interest and dividends", "Your bank or investment company. Under $50, it may not send one, but you still report the income.", "feb"],
    t5008: ["T5008", "Investments you sold", "Your bank or investment company. Check the cost it shows: it can be blank or wrong.", "feb"],
    t5007: ["T5007", "Workers' compensation or social assistance", "The office that paid you", "feb"],
    t2202: ["T2202", "Tuition you paid", "Your school. Usually a download from your student account.", "feb"],
    rl1: ["RL-1", "Quebec's slip for your pay and some other income", "Your employer, school or client", "feb"],
    rl2: ["RL-2", "Quebec's slip for pension, RRSP and RRIF income", "Whoever paid you", "feb"],
    rl3: ["RL-3", "Quebec's slip for interest and dividends", "Your bank or investment company", "feb"],
    rl5: ["RL-5", "Quebec's slip for workers' compensation or social assistance", "The office that paid you", "feb"],
    rl6: ["RL-6", "Quebec's slip for parental benefits", "Quebec's parental insurance plan", "feb"],
    rl8: ["RL-8", "Quebec's slip for tuition", "Your school", "feb"],
    rl18: ["RL-18", "Quebec's slip for investments you sold", "Your bank or investment company", "feb"],
    rl24: ["RL-24", "Quebec's slip for child care", "Your daycare, camp or caregiver", "feb"],
    rl31: ["RL-31", "Your rental, for the solidarity tax credit", "Your landlord, if you were renting on December 31", "feb"],
    rl32: ["RL-32", "Quebec's slip for your First Home Savings Account", "Your bank or investment company", "feb"],
    t3: ["T3", "Income from mutual funds, ETFs or a trust", "The fund company or your broker", "mar"],
    rl16: ["RL-16", "Quebec's slip for funds and trusts", "The fund company or your broker", "mar"],
    t5013: ["T5013", "Your share of a partnership", "The partnership", "mar"],
    rl15: ["RL-15", "Quebec's slip for partnerships", "The partnership", "mar"],
    rrsp: ["RRSP receipts", "What you put in your RRSP", "Your bank or investment company. The one for January and February 2027 can come later than the rest.", "may"],
    rc210: ["RC210", "Advance Canada Workers Benefit payments", "The CRA. Look in your CRA account.", "own"],
    care: ["Child care receipts", "Daycare, day camp or a sitter", "Ask for one if you don't have it. A sitter's receipt needs their social insurance number.", "own"],
    medical: ["Medical receipts", "Dental, glasses, prescriptions, therapy", "Ask your pharmacy and dentist for a yearly summary.", "own"],
    donate: ["Donation receipts", "Gifts to registered charities", "Check your email. Many charities send them that way.", "own"],
    loan: ["Student loan interest", "Interest paid on a government student loan", "Download it from your student loan account.", "own"],
    rent: ["Rent receipts or your lease", "Your province's credit for renters", "Your landlord", "own"],
    gig: ["Your sales and expenses", "Freelance, gig or small business income", "Your own records. You report this income even if no slip comes.", "own"],
    sold: ["Your purchase and sale records", "A home, a rental or crypto", "Your own records. No slip covers everything here.", "own"],
  };

  // What was ticked -> slips everywhere, then the extra ones for Quebec.
  const NEED = {
    job: [["t4"], ["rl1"]], ei: [["t4e"], []], qpip: [["t4e"], ["rl6"]], gig: [["gig", "t4a"], ["rl1"]], cwb: [["rc210"], []], aid: [["t5007"], ["rl5"]],
    oas: [["t4aOas"], []], cpp: [["t4ap"], ["rl2"]], pension: [["t4a"], ["rl2"]], rrif: [["t4rif"], ["rl2"]], rrspOut: [["t4rsp"], ["rl2"]],
    rrspIn: [["rrsp"], []], fhsa: [["t4fhsa"], ["rl32"]], interest: [["t5"], ["rl3"]], funds: [["t3"], ["rl16"]], stocks: [["t5008"], ["rl18"]], partner: [["t5013"], ["rl15"]], sold: [["sold"], []],
    tuition: [["t2202"], ["rl8"]], bursary: [["t4a"], ["rl1"]], loan: [["loan"], []], care: [["care"], ["rl24"]], medical: [["medical"], []], donate: [["donate"], []], rent: [["rent"], ["rl31"]],
  };
  const ORDER = Object.keys(SLIPS), WHEN = ["feb", "mar", "may", "own"], RENT = ["ON", "MB", "BC"];

  /** ticks: list of NEED ids. Returns slip ids, each once, in the order they usually arrive. */
  function listFor(province, ticks) {
    const qc = province === "QC", out = new Set();
    ticks.forEach((k) => {
      if (k === "qpip" && !qc) return;
      if (k === "rent") { if (qc) out.add("rl31"); else if (RENT.includes(province)) out.add("rent"); return; }
      const [all, quebec] = NEED[k];
      if (!(k === "care" && qc)) all.forEach((s) => out.add(s));
      if (qc) quebec.forEach((s) => out.add(s));
    });
    return ORDER.filter((s) => out.has(s)).sort((a, b) => WHEN.indexOf(SLIPS[a][3]) - WHEN.indexOf(SLIPS[b][3]));
  }
  window.SlipCheck = { listFor, SLIPS, NEED };

  const form = document.getElementById("slipForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id), KEEP = "te-slips-2026";
  const boxes = [...form.querySelectorAll("input[data-k]")];
  const P = window.TAX_DATA.provinces;
  $("province").innerHTML = Object.keys(P).map((k) => `<option value="${k}">${t(P[k].name)}</option>`).join("");

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEEP)) || {}; $("province").value = localStorage.getItem("te-province") || "ON"; } catch (e) { /* private mode */ }
  if (!$("province").value) $("province").value = "ON";
  const got = new Set(Array.isArray(saved.got) ? saved.got : []);
  boxes.forEach((b) => { b.checked = Array.isArray(saved.ticks) && saved.ticks.includes(b.dataset.k); });

  const TITLES = { feb: "Usually here by the end of February", mar: "Usually here by the end of March", may: "Can take until May", own: "Yours to find now" };
  let list = [];

  function save() {
    try {
      localStorage.setItem("te-province", $("province").value);
      localStorage.setItem(KEEP, JSON.stringify({ ticks: boxes.filter((b) => b.checked).map((b) => b.dataset.k), got: [...got] }));
    } catch (e) { /* private mode */ }
  }

  function head() {
    const n = list.length, have = list.filter((s) => got.has(s)).length, h = $("headline");
    h.className = "headline" + (n ? (have === n ? " refund" : "") : " empty");
    h.innerHTML = !n ? `<span class="label">${t("Tick what applies to you to get your list")}</span>`
      : `<span class="label">${t(have === n ? "You have everything on your list" : "You have")}</span><span class="amount">${t("{have} of {n}", { have, n })}</span>`
        + `<span class="label">${t(have === n ? "You're ready to file." : "Wait for the rest before you file.")}</span>`;
  }

  function paper() {
    $("report").innerHTML = `<h1>${t("My tax slips for 2026")}</h1>` + WHEN.map((w) => {
      const part = list.filter((s) => SLIPS[s][3] === w);
      return part.length ? `<h3>${t(TITLES[w])}</h3><ul class="slip-paper">${part.map((s) => `<li>${got.has(s) ? "☑" : "☐"} <b>${t(SLIPS[s][0])}</b>: ${t(SLIPS[s][1])}</li>`).join("")}</ul>` : "";
    }).join("") + "<p>northrefund.ca</p>";
  }

  function render() {
    const ticks = boxes.filter((b) => b.checked && !b.closest("label").hidden).map((b) => b.dataset.k), prov = $("province").value;
    list = listFor(prov, ticks);
    $("slipOut").innerHTML = WHEN.map((w) => {
      const part = list.filter((s) => SLIPS[s][3] === w);
      return part.length ? `<h3>${t(TITLES[w])}</h3>` + part.map((s) => `<label class="q slip"><input type="checkbox" data-got="${s}"${got.has(s) ? " checked" : ""}><span><b>${t(SLIPS[s][0])}</b> ${t(SLIPS[s][1])}<small>${t(SLIPS[s][2])}</small></span></label>`).join("") : "";
    }).join("");
    $("slipTools").hidden = !list.length;
    $("nextGig").hidden = !ticks.includes("gig");
    $("nextPro").hidden = !ticks.some((k) => ["interest", "funds", "stocks", "sold", "pension", "rrif", "rrspOut"].includes(k));
    head(); paper(); save();
  }

  function show() {
    const prov = $("province").value;
    form.querySelectorAll("[data-only]").forEach((el) => { el.hidden = !el.dataset.only.split(" ").includes(prov); });
    render();
  }

  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("change", show);
  // Ticking "I have it" only changes the count, so the keyboard keeps its place in the list.
  $("slipOut").addEventListener("change", (e) => {
    const id = e.target.dataset.got; if (!id) return;
    if (e.target.checked) got.add(id); else got.delete(id);
    head(); paper(); save();
  });
  $("printSlips").addEventListener("click", () => window.print());
  $("clearSlips").addEventListener("click", () => { boxes.forEach((b) => { b.checked = false; }); got.clear(); show(); form.querySelector("input[data-k]").focus(); });
  show();
})();
