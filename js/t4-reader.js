/*
 * Reads a T4 PDF in the browser and offers to fill in the boxes. The file is never uploaded.
 * PDF text comes from pdf.js (js/vendor/pdfjs-6.5.438, loaded only once someone picks a file).
 * parseSlips() finds each box number next to its official label, then the amount beside it, so an unknown layout
 * gives "not found" rather than a wrong number. Only the boxes listed in LABELS are looked at (never the name or SIN).
 * Each place it can be used is a <div data-t4="home|pro"> in the page.
 */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const LIB = new URL("vendor/pdfjs-6.5.438/", document.currentScript.src).href;
  const MAX_BYTES = 15e6, MAX_PAGES = 12;

  // ---- Reading ----
  const LABELS = {
    14: /employment income|revenus? d'emploi/,
    16: /employee's cpp contributions|cotisations de l'employe au rpc/,
    17: /employee's qpp contributions|cotisations de l'employe au rrq/,
    18: /ei premiums|cotisations de l'employe a l'ae/,
    20: /rpp contributions|cotisations a un rpa/,
    22: /income tax deducted|impot sur le revenu retenu/,
    24: /ei insurable|gains assurables d'ae/,
    26: /pensionable earnings|ouvrant droit a pension/,
    44: /union dues|cotisations syndicales/,
    46: /charitable donations|dons de bienfaisance/,
  };
  const PROV_LABEL = /province of employment|province d'emploi/;
  const PROVS = ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"];
  const OTHER_CODES = ["66", "67", "69", "71", "78", "79", "80", "81", "82", "83", "85", "87"];   // amounts that are not in box 14
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").toLowerCase();

  /** "60,000.00", "60 000,00", "60000 00" (cents in their own column) or "60000" -> number; null if it isn't an amount. */
  function amount(str) {
    let s = str.replace(/[\u00a0\u202f]/g, " ").replace(/\$/g, "").trim();
    const neg = /^-/.test(s) || /^\(.*\)$/.test(s);
    s = s.replace(/^[-(]\s*|\)$/g, "").trim();
    if (!/^\d[\d ,.]*$/.test(s)) return null;
    let cents = 0;
    const m = s.match(/^(.*\d)\s*[.,]\s*(\d{1,2})$/) || s.match(/^(.*\d) (\d{2})$/);
    if (m) { s = m[1]; cents = +m[2].padEnd(2, "0") / 100; }
    s = s.replace(/[ ,.]/g, "");
    if (!/^\d{1,9}$/.test(s)) return null;
    return (neg ? -1 : 1) * (Number(s) + cents);
  }

  /** words: [{ s, x, y, w }], y grows downwards. Returns the slips on one page. */
  function parseSlips(words) {
    const numeric = (w) => /^[$(-]*\d[\d ,.]*\)?$/.test(w.s) || w.s === "$";
    const near = (x1, x2, y1, y2) => words.filter((w) => w.x + w.w > x1 && w.x < x2 && w.y >= y1 && w.y <= y2)
      .sort((a, b) => (Math.abs(a.y - b.y) > 2.5 ? a.y - b.y : a.x - b.x));
    const text = (list) => plain(list.map((w) => w.s).join(" "));
    const boxNo = words.filter((w) => /^\d\d[A]?$/.test(w.s));

    // The amount to the right of a box number, in the same cell.
    function valueAt(a, reach = 118) {
      const wall = boxNo.filter((w) => w !== a && w.x > a.x + 60 && Math.abs(w.y - a.y) < 4 && (LABELS[w.s] && labelled(w, LABELS[w.s])))
        .reduce((m, w) => Math.min(m, w.x - 2), a.x + reach);
      const right = words.filter((w) => w !== a && w.x >= a.x + a.w - 5 && w.x < wall && Math.abs(w.y - a.y) <= 9).sort((p, q) => p.x - q.x);
      const same = right.filter((w) => Math.abs(w.y - a.y) < 2);
      if (same[0] && !numeric(same[0]) && /[a-z]/i.test(same[0].s)) return null;   // a line of explanations, not a box
      const nums = right.filter(numeric);
      if (!nums.length) return null;
      const run = [nums[0]];
      for (const w of nums.slice(1)) {
        const last = run[run.length - 1];
        if (Math.abs(w.y - last.y) < 4 && w.x - (last.x + last.w) < 16) run.push(w); else break;
      }
      return amount(run.map((w) => w.s).join(" "));
    }
    function labelled(a, re) { return re.test(text(near(a.x - 22, a.x + 130, a.y - 36, a.y + 14))); }

    const anchors = (no, re) => boxNo.filter((w) => w.s === String(no) && labelled(w, re));
    const tops = anchors(14, LABELS[14]).sort((a, b) => a.y - b.y || a.x - b.x);
    const slips = [];
    for (const top of tops) {
      const below = tops.find((o) => o.y > top.y + 40 && Math.abs(o.x - top.x) < 150);
      const beside = tops.find((o) => o.x > top.x + 150 && Math.abs(o.y - top.y) < 40);
      const yMax = below ? below.y - 45 : Infinity, xMax = beside ? beside.x - 60 : top.x + 330;
      const inSlip = (w) => w.y >= top.y - 10 && w.y < yMax && w.x > top.x - 330 && w.x < xMax;
      const box = {};
      for (const no of Object.keys(LABELS)) {
        const a = no === "14" ? top : anchors(no, LABELS[no]).filter(inSlip).sort((p, q) => Math.hypot(p.x - top.x, p.y - top.y) - Math.hypot(q.x - top.x, q.y - top.y))[0];
        const v = a ? valueAt(a) : null;
        if (v !== null) box[no] = v;
      }
      if (box[14] === undefined && box[22] === undefined) continue;   // a blank copy
      const year = words.filter((w) => /^20[1-4]\d$/.test(w.s) && w.y > top.y - 78 && w.y < top.y + 12 && w.x > top.x - 330 && w.x < top.x + 20)
        .sort((p, q) => Math.abs(p.x - top.x) - Math.abs(q.x - top.x))[0];
      const pa = anchors(10, PROV_LABEL).filter(inSlip)[0];
      const prov = pa && words.find((w) => PROVS.includes(w.s) && w.x > pa.x && w.x < pa.x + 60 && Math.abs(w.y - pa.y) <= 9);
      const other = words.filter((w) => OTHER_CODES.includes(w.s) && inSlip(w) && w.y > top.y + 120)
        .map((w) => ({ code: w.s, amount: valueAt(w, 90) })).filter((o) => o.amount >= 1);
      slips.push({ box, year: year ? +year.s : null, prov: prov ? prov.s : null, other });
    }
    return slips.length ? slips : parseList(words);
  }

  /** Printouts that list one box per line, like "Employment income   14   52,000.00". */
  function parseList(words) {
    const lines = [];
    [...words].sort((a, b) => a.y - b.y || a.x - b.x).forEach((w) => {
      const l = lines[lines.length - 1];
      if (l && Math.abs(l.y - w.y) < 3) l.w.push(w); else lines.push({ y: w.y, w: [w] });
    });
    const slips = [];
    let cur = null;
    for (const l of lines) {
      const list = l.w.sort((a, b) => a.x - b.x), str = plain(list.map((w) => w.s).join(" "));
      const nos = Object.keys(LABELS).filter((n) => LABELS[n].test(str) && new RegExp(`(^|[^\\d.,])${n}([^\\d.,]|$)`).test(str));
      const amounts = str.match(/\d[\d ,]*[.,]\d\d(?!\d)/g) || [];
      if (nos.length !== 1 || amounts.length !== 1) continue;
      // "14 52 000,00": don't take the box number as part of the amount.
      const v = amount(amounts[0].replace(new RegExp(`^${nos[0]} (?=\\d)`), ""));
      if (v === null) continue;
      if (!cur || nos[0] in cur.box) { cur = { box: {}, year: null, prov: null, other: [] }; slips.push(cur); }
      cur.box[nos[0]] = v;
    }
    const years = [...new Set(words.filter((w) => /^20[1-4]\d$/.test(w.s)).map((w) => +w.s))];
    if (years.length === 1) slips.forEach((s) => (s.year = years[0]));
    return slips.filter((s) => s.box[14] !== undefined);
  }

  let lib;
  const loadLib = () => (lib = lib || import(LIB + "pdf.min.js").then((m) => { m.GlobalWorkerOptions.workerSrc = LIB + "pdf.worker.min.js"; return m; })
    .catch((e) => { lib = null; throw Object.assign(new Error("load"), { cause: e }); }));

  /** One PDF -> { slips, kind }. kind says why nothing was found: "scan", "t4a", "rl1" or "none". */
  async function readFile(file) {
    if (file.size > MAX_BYTES) throw new Error("big");
    const pdfjs = await loadLib();
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const doc = await task.promise;
      const slips = [];
      let all = "";
      for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
        const page = await doc.getPage(n), items = (await page.getTextContent()).items;
        // Sideways pages: turn everything so that most of the text reads left to right.
        const turns = [0, 0, 0, 0];
        items.forEach((it) => { if (it.str?.trim()) turns[(Math.round(Math.atan2(it.transform[1], it.transform[0]) / (Math.PI / 2)) + 4) % 4] += it.str.length; });
        const [c, d] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turns.indexOf(Math.max(...turns))];
        const at = (x, y) => [x * c + y * d, x * d - y * c];
        const words = [];
        for (const it of items) {
          if (!it.str || !it.str.trim()) continue;
          const [x, y] = at(it.transform[4], it.transform[5]), per = it.width / it.str.length;
          for (const m of it.str.matchAll(/\S+/g)) words.push({ s: m[0], x: x + m.index * per, y, w: m[0].length * per });
        }
        // Fillable PDFs keep the typed amounts in form fields.
        for (const f of await page.getAnnotations()) {
          const v = f.subtype === "Widget" && (Array.isArray(f.fieldValue) ? f.fieldValue[0] : f.fieldValue);
          if (typeof v !== "string" || !v.trim() || f.fieldType === "Btn") continue;
          const [x1, y1] = at(f.rect[0], f.rect[1]), [x2, y2] = at(f.rect[2], f.rect[3]);
          words.push({ s: v.trim(), x: Math.min(x1, x2), y: Math.max(y1, y2) - 4, w: Math.abs(x2 - x1) });
        }
        const str = plain(words.map((w) => w.s).join(" "));
        all += " " + str;
        if (!/summary of remuneration paid|sommaire de la remuneration payee/.test(str)) slips.push(...parseSlips(words));
      }
      const kind = all.length < 40 ? "scan" : /statement of pension, retirement|etat du revenu de pension/.test(all) ? "t4a"
        : /rl-1|releve 1\b/.test(all) ? "rl1" : "none";
      return { slips, kind };
    } finally { task.destroy().catch(() => {}); }
  }

  /** Employers print the same slip two or three times: count it once. Same slip = no box disagrees, and boxes 14 and 22 match. */
  function unique(slips) {
    const out = [];
    for (const s of slips) {
      const twin = out.find((o) => (o.box[14] || 0) === (s.box[14] || 0) && (o.box[22] || 0) === (s.box[22] || 0) && (!o.year || !s.year || o.year === s.year)
        && Object.keys(s.box).every((k) => !(k in o.box) || o.box[k] === s.box[k]));
      if (!twin) { out.push({ ...s, box: { ...s.box }, other: [...s.other] }); continue; }
      twin.box = { ...s.box, ...twin.box };   // a box missed on one copy can come from the other
      twin.year = twin.year || s.year; twin.prov = twin.prov || s.prov;
      s.other.forEach((x) => { if (!twin.other.some((y) => y.code === x.code)) twin.other.push(x); });
    }
    return out;
  }

  window.T4Reader = { parseSlips, amount, unique, readFile };

  // ---- Page ----
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD", minimumFractionDigits: 2 });
  const WHAT = { 14: "Employment income", 22: "Income tax deducted", 20: "Workplace pension contributions", 44: "Union & professional dues", 46: "Donations" };
  const ORDER = ["14", "22", "20", "44", "46"];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function fields(root) {
    const q = (s) => document.querySelector(s);
    if (root.dataset.t4 === "home") return { 14: q("#income"), 22: q("#withheld"), 20: q("#rpp") };
    const k = (n) => q(`[data-k="${n}"]`);
    return { 14: k("income.employment"), 22: k("withheld"), 20: k("deductions.rpp"), 44: k("deductions.unionDues"), 46: k("credits.donations") };
  }

  function notes(root, slips, total, map) {
    const out = [], home = root.dataset.t4 === "home";
    const pageYear = +(document.querySelector('#yearSeg [aria-pressed="true"]')?.dataset.year || 2026);
    const years = [...new Set(slips.map((s) => s.year).filter(Boolean))];
    if (years.length > 1) out.push(t("These slips are from different years ({years}). Only use slips from the same year together.", { years: years.sort().join(", ") }));
    else if (years[0] && years[0] !== pageYear) out.push(t("This slip is for {slip}, but this page uses {page} tax rates. You'll see what the same pay would give in {page}, not your {slip} refund.", { slip: years[0], page: pageYear }));
    if (total[22] === undefined) out.push(t("We found no amount in box 22. If your slip shows one, type it in yourself."));
    if (total[14] === undefined) out.push(t("We found no amount in box 14. If your slip shows one, type it in yourself."));
    const provs = [...new Set(slips.map((s) => s.prov).filter(Boolean))], here = document.getElementById("province")?.value;
    if (provs.includes("QC")) out.push(t("In Quebec, your T4 only shows the federal tax. Add box E of your RL-1 to the income tax deducted."));
    if (provs.length === 1 && here && provs[0] !== here) out.push(t("Your T4 says you worked in {prov}. The province on this page should be the one where you lived on December 31.", { prov: t(window.TAX_DATA.provinces[provs[0]].name) }));
    const extra = [44, 46].filter((no) => total[no] > 0 && !map[no]).map((no) => `${t(WHAT[no]).toLowerCase()} (${money(total[no])})`).join(", ");
    if (extra) out.push(home ? t("Your slip also shows: {list}. This can lower your tax, and the full estimator counts it.", { list: extra })
      : t("Your slip also shows: {list}. Add it to the shared costs at the top.", { list: extra }));
    for (const o of slips.flatMap((s) => s.other)) {
      const v = { no: o.code, amount: money(o.amount) };
      if (["66", "67"].includes(o.code)) out.push(t("Box {no} ({amount}) is a retiring allowance. It isn't part of box 14: enter it as severance in the full estimator (Pro), or as other income.", v));
      else if (o.code === "85") out.push(t("Box 85 ({amount}) is health plan premiums you paid. You can count them as medical expenses in the full estimator.", v));
      else if (["69", "71", "87"].includes(o.code)) out.push(t("Box {no} ({amount}) is usually not taxed, so it isn't counted.", v));
      else out.push(t("Box {no} ({amount}) is self-employment income. It isn't part of box 14: count it as self-employment in the full estimator.", v));
    }
    return out;
  }

  const WHY = {
    load: "The reader couldn't load. Check your connection, or type the boxes in yourself.",
    big: "This file is too large to be a T4 (15 MB maximum).",
    PasswordException: "This PDF is locked with a password. Open it, print it to a new PDF without the password, and try that one. Or type the boxes in yourself.",
    InvalidPDFException: "This file isn't a PDF we can open. Photos and other files don't work.",
    scan: "This PDF is a picture of a T4, with no text to read. Type boxes 14 and 22 in yourself.",
    t4a: "This looks like a T4A, not a T4. In the full estimator, pension from box 16 goes under Pension & RRIF.",
    rl1: "This looks like an RL-1. Pick your T4, then add box E of the RL-1 to the income tax deducted.",
    none: "We couldn't find a T4 we recognise in this file. Type boxes 14 and 22 in yourself.",
  };

  document.querySelectorAll("[data-t4]").forEach((root) => {
    const btn = root.querySelector("button"), input = root.querySelector("input[type=file]"), out = root.querySelector(".t4-out");
    const say = (html, cls = "") => { out.className = "t4-out " + cls; out.innerHTML = html; out.hidden = !html; };
    btn.addEventListener("click", () => input.click());

    input.addEventListener("change", async () => {
      const files = [...input.files].slice(0, 8);
      input.value = "";   // so the same file can be picked again
      if (!files.length) return;
      btn.disabled = true;
      say(`<p>${t("Reading your T4…")}</p>`);
      const found = [], problems = [];
      for (const f of files) {
        try {
          const r = await readFile(f);
          if (r.slips.length) found.push(...r.slips); else problems.push([f.name, r.kind]);
        } catch (e) { problems.push([f.name, WHY[e.message] ? e.message : WHY[e.name] ? e.name : "none"]); }
      }
      btn.disabled = false;
      const bad = problems.map(([name, k]) => `<p class="t4-bad">${files.length > 1 ? `<b>${esc(name)}</b>: ` : ""}${t(WHY[k])}</p>`).join("");
      const slips = unique(found);
      if (!slips.length) return say(bad, "bad");

      const map = fields(root), total = {};
      slips.forEach((s) => Object.keys(WHAT).forEach((no) => { if (s.box[no] !== undefined) total[no] = Math.round(((total[no] || 0) + s.box[no]) * 100) / 100; }));
      const show = ORDER.filter((no) => map[no] && total[no] !== undefined && (total[no] || no === "14" || no === "22"));
      const rows = show.map((no) => {
        const now = window.NRnum(map[no].value);
        const old = now && Math.abs(now - total[no]) >= 0.005 ? `<small>${t("replaces {amount}", { amount: money(now) })}</small>` : "";
        return `<tr><th scope="row">${t(WHAT[no])} <small>${t("box {no}", { no })}</small></th><td>${money(total[no])}${old}</td></tr>`;
      }).join("");
      const list = notes(root, slips, total, map);
      if (found.length > slips.length) list.unshift(t("The same slip was in there more than once. We counted it once."));
      say(`${bad}<h3>${slips.length > 1 ? t("{n} T4s found, added together", { n: slips.length }) : t("Here's what your T4 says")}</h3>
        <table>${rows}</table>
        ${list.length ? `<ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        <p class="small muted">${t("Compare these with your slip before you use them.")}</p>
        <div class="btns"><button type="button" class="btn primary" data-use>${t("Use these numbers")}</button><button type="button" class="btn" data-drop>${t("Cancel")}</button></div>`);
      out.querySelector("[data-drop]").addEventListener("click", () => { say(""); btn.focus(); });
      out.querySelector("[data-use]").addEventListener("click", () => {
        // A box filled from an earlier T4 that this one doesn't have: empty it.
        (root._filled || []).filter((no) => !show.includes(no)).forEach((no) => { map[no].value = ""; map[no].dispatchEvent(new Event("input", { bubbles: true })); });
        root._filled = show;
        show.forEach((no) => {
          const el = map[no], cents = total[no] % 1 !== 0;
          const hidden = el.closest("[data-show]");   // a box that only shows once its question is ticked
          const tick = hidden && document.querySelector(`[data-reveal="${hidden.dataset.show}"]`);
          if (tick && !tick.checked && total[no]) tick.click();
          if (total[no]) for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;   // never hide a number that counts
          el.value = total[no].toLocaleString(LOC, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 });
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        });
        say(`<p>${t("Done. Your T4 numbers are in the boxes, and you can still change them.")}</p>`, "ok");
        btn.focus({ preventScroll: true });
      });
    });
  });
})();
