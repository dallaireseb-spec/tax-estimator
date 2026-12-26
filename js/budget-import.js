/*
 * Budget Planner: import transactions from a bank's CSV download.
 * The file is read in the visitor's own browser; nothing is uploaded. Only the rows they choose to add
 * become part of their budget (and are then saved to their account like any typed-in transaction).
 * Handles the usual Canadian bank layouts: RBC, TD, BMO, Scotiabank, CIBC, National Bank, Tangerine,
 * Desjardins, credit-card exports, with or without a header row, one signed amount or "out"/"in" columns.
 */
(function () {
  "use strict";
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA";
  const B = () => window.NRBudget;
  const esc = (v) => window.NRTool.esc(v);
  let rows = [], cols = [], map = null, picked = [];

  // ---------- CSV ----------
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    const first = text.split(/\r?\n/).find((l) => l.trim()) || "";
    const delim = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const out = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cell.trim()); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell.trim()); cell = "";
        if (row.some((x) => x !== "")) out.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell.trim());
    if (row.some((x) => x !== "")) out.push(row);
    return out;
  }

  // ---------- values ----------
  const MON = { jan: 1, feb: 2, fev: 2, "fév": 2, mar: 3, apr: 4, avr: 4, may: 5, mai: 5, jun: 6, jui: 7, jul: 7, aug: 8, "aoû": 8, aou: 8, sep: 9, oct: 10, nov: 11, dec: 12, "déc": 12 };
  // "juin" and "juil" share their first three letters.
  const mon = (w) => { w = w.toLowerCase(); return /^juin/.test(w) ? 6 : MON[w.slice(0, 3)]; };
  function dateParts(s) {
    s = String(s || "").trim();
    let m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return { y: +m[1], a: +m[2], b: +m[3], iso: true };
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return { y: +m[1], a: +m[2], b: +m[3], iso: true };
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[ T]\d.*)?$/))) return { y: +m[3] < 100 ? 2000 + +m[3] : +m[3], a: +m[1], b: +m[2] };
    if ((m = s.match(/^(\d{1,2})(?:er)?[\s-]+([a-zéû]{3,})\.?[\s,-]+(\d{4})$/i)) && mon(m[2])) return { y: +m[3], a: mon(m[2]), b: +m[1], iso: true, dm: true };
    if ((m = s.match(/^([a-zéû]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})$/i)) && mon(m[1])) return { y: +m[3], a: mon(m[1]), b: +m[2], iso: true };
    return null;
  }
  const isDate = (s) => { const p = dateParts(s); return !!p && p.y > 1990 && p.y < 2100 && p.a >= 1 && p.b >= 1 && p.a <= 31 && p.b <= 31; };
  function money(s) {
    s = String(s || "").trim().replace(/[\u2212\u2013]/g, "-").replace(/^\+\s*/, "");
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
    s = s.replace(/[()$\s\u00a0]|-|CAD/gi, "");
    if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
    if (!/^\d*\.?\d+$/.test(s)) return null;
    const v = parseFloat(s);
    return neg ? -v : v;
  }

  // ---------- guess the layout ----------
  function detect(all) {
    const start = all.findIndex((r) => r.some(isDate));
    if (start < 0) return null;
    const header = start > 0 ? all[start - 1].map((h) => h.toLowerCase()) : [];
    const data = all.slice(start).filter((r) => r.some(isDate));
    const n = Math.max(...data.map((r) => r.length));
    const col = (i) => data.map((r) => r[i] ?? "");
    const kind = [];
    for (let i = 0; i < n; i++) {
      const v = col(i), filled = v.filter((x) => x !== "");
      const dates = filled.filter(isDate).length, nums = filled.filter((x) => money(x) !== null).length;
      const h = header[i] || "";
      kind[i] = !filled.length ? "empty"
        : dates >= filled.length * 0.8 ? "date"
        : nums >= filled.length * 0.8 && !/num[eé]ro|number|card|carte|cheque|chèque|^#/.test(h) && !filled.every((x) => /^\d{6,}$/.test(x)) ? "num"
        : "text";
    }
    const dateCol = kind.findIndex((k, i) => k === "date" && !/post/.test(header[i] || "")) >= 0
      ? kind.findIndex((k, i) => k === "date" && !/post/.test(header[i] || "")) : kind.indexOf("date");
    const numCols = kind.map((k, i) => (k === "num" ? i : -1)).filter((i) => i >= 0 && !/balance|solde/.test(header[i] || ""));
    // Debit / Credit headers count even when one of the two columns is empty in this file.
    const paired = kind.map((k, i) => (k === "num" || k === "empty" ? i : -1)).filter((i) => i >= 0 && !/balance|solde/.test(header[i] || ""));
    const hOut = paired.find((i) => /debit|débit|withdraw|retrait|money out|out|paid out/.test(header[i] || ""));
    const hIn = paired.find((i) => /credit|crédit|deposit|dépôt|depot|money in|in\b|paid in/.test(header[i] || "") && i !== hOut);
    let mode, amt = -1, outC = -1, inC = -1;
    if (hOut != null && hIn != null) { mode = "pair"; outC = hOut; inC = hIn; }
    else {
      const cad = numCols.find((i) => /cad|amount|montant|^\$/.test(header[i] || ""));
      const gappy = numCols.filter((i) => col(i).some((x) => x === ""));
      if (cad != null) { mode = "signed"; amt = cad; }
      else if (gappy.length >= 2) { mode = "pair"; outC = gappy[0]; inC = gappy[1]; }
      else if (numCols.length) { mode = "signed"; amt = numCols[0]; }
    }
    const used = new Set([dateCol, amt, outC, inC]);
    const textCols = kind.map((k, i) => (k === "text" && !used.has(i) ? i : -1)).filter((i) => i >= 0)
      .filter((i) => new Set(col(i).filter(Boolean)).size > 1 || data.length < 3)
      .filter((i) => !/account|compte|type de compte|currency|devise/.test(header[i] || ""));
    // Day/month order: any first number above 12 means day first.
    const parts = col(dateCol).map(dateParts).filter((p) => p && !p.iso);
    const dayFirst = parts.some((p) => p.a > 12) && !parts.some((p) => p.b > 12);
    // One signed column where most amounts are positive: usually a credit card listing purchases as positive.
    const signedVals = mode === "signed" ? col(amt).map(money).filter((v) => v) : [];
    const flip = signedVals.length >= 3 && signedVals.filter((v) => v > 0).length > signedVals.length * 0.7;
    return { data, header, n, kind, date: dateCol, mode, amt, outC, inC, text: textCols, dayFirst, flip };
  }

  function toIso(s, dayFirst) {
    const p = dateParts(s);
    if (!p) return "";
    const [mo, d] = p.iso ? [p.a, p.b] : dayFirst ? [p.b, p.a] : [p.a, p.b];
    if (mo < 1 || mo > 12 || d < 1 || d > new Date(p.y, mo, 0).getDate()) return "";   // e.g. February 31
    return `${p.y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  // ---------- category guesses (Canadian merchants) ----------
  const RULES = [
    [/payroll|paie|salaire|salary|pay ?deposit|direct dep|dépôt direct|\bpay\b/i, ["Paycheque"], "in"],
    [/canada child|ccb|allocation canadienne pour enfants|\bace\b/i, ["Canada Child Benefit"], "in"],
    [/gst|hst|tps|tvh|crédit pour la tps/i, ["GST/HST credit"], "in"],
    [/rent|loyer|mortgage|hypoth/i, ["Rent / Mortgage"]],
    [/hydro|enbridge|fortis|epcor|atco|énergir|energir|toronto hydro|bc hydro|sask ?power|nova scotia power|utilit/i, ["Hydro & utilities"]],
    [/rogers|bell|telus|fido|koodo|virgin|freedom mobile|videotron|vidéotron|chatr|public mobile|lucky mobile|eastlink|shaw|cogeco/i, ["Phone", "Internet"]],
    [/loblaw|no ?frills|superstore|sobeys|safeway|metro|food basics|freshco|iga|provigo|maxi|super c|save[- ]on|walmart|costco|farm boy|longo|t&t|whole foods|fortinos|zehrs|real canadian|grocery|épicerie|epicerie/i, ["Groceries"]],
    [/petro|esso|shell|ultramar|husky|pioneer|chevron|irving|co-?op gas|canadian tire gas|gas bar|mobil|couche-tard|circle k|fuel/i, ["Gas"]],
    [/tim hortons|starbucks|second cup|coffee|café|cafe|mcdonald.*caf|timothy/i, ["Coffee runs"]],
    [/uber ?eats|doordash|skip ?the ?dishes|restaurant|mcdonald|a&w|harvey|subway|pizza|wendy|burger|sushi|pho|bar & grill|grill/i, ["Dining out"]],
    [/netflix|spotify|disney|crave|prime video|amazon prime|apple\.com|itunes|youtube|google \*|audible|sirius/i, ["Streaming & subscriptions"]],
    [/insurance|assurance|intact|desjardins ins|belair|td insurance|aviva|wawanesa|cooperators|co-operators/i, ["Car insurance", "Home / Tenant insurance"]],
    [/pharma|shoppers drug|jean coutu|uniprix|rexall|london drugs|dental|dentist|dentaire/i, ["Prescriptions & dental"]],
    [/cineplex|ticketmaster|steam|playstation|xbox|nintendo/i, ["Entertainment"]],
    [/amazon|amzn|winners|best buy|indigo|ikea|hudson|the bay|sport chek|marshalls|dollarama|canadian tire|home depot|rona|lowe/i, ["Shopping"]],
    [/air canada|westjet|porter|airbnb|expedia|hotel|marriott|hilton|via rail/i, ["Travel"]],
    [/tfsa|celi/i, ["TFSA"]], [/rrsp|reer/i, ["RRSP"]], [/fhsa|celiapp/i, ["FHSA"]], [/resp|reee/i, ["RESP"]],
  ];
  // The Freelancer Kit brings its own rules; from this list it only takes what can be work: internet and phone, gas.
  const KIT = [[RULES.find((r) => r[1][0] === "Phone")[0], ["Phone and utilities"]], [RULES.find((r) => r[1][0] === "Gas")[0], ["Car: gas, insurance, repairs"]]];
  function guess(desc, isIn) {
    const names = new Set(B().data.cats.map((c) => c.n));
    for (const [re, cats, dir] of [...(B().rules || []), ...(B().rules ? KIT : RULES)]) {
      if (dir === "in" && !isIn) continue;
      if (re.test(desc)) { const hit = cats.map((c) => (names.has(c) ? c : t(c))).find((c) => names.has(c)); if (hit) return hit; }
    }
    return "";
  }

  // ---------- build the rows to add ----------
  function build() {
    const m = map, out = [];
    const seen = new Set(B().data.tx.map((t) => `${t.d}|${Math.round(Math.abs(+t.a) * 100)}|${(t.t || "").toLowerCase()}`));
    // Some banks write spending as negative inside the "out" column. If only a few are negative, those are refunds.
    const outs = m.mode === "pair" ? m.data.map((r) => money(r[m.outC])).filter((v) => v) : [];
    const outSign = outs.filter((v) => v < 0).length > outs.length / 2 ? 1 : -1;
    m.data.forEach((r) => {
      const d = toIso(r[m.date], m.dayFirst);
      if (!d) return;
      let v;
      if (m.mode === "pair") {
        const o = money(r[m.outC]), i = money(r[m.inC]);
        v = o ? outSign * o : i ? Math.abs(i) : null;
      } else v = money(r[m.amt]);
      if (v === null || v === 0) return;
      if (m.flip) v = -v;
      const desc = m.text.map((i) => r[i]).filter(Boolean).join(" · ").replace(/\s+/g, " ").slice(0, 120);
      const isIn = v > 0;
      const a = Math.round(Math.abs(v) * 100) / 100;
      const dup = seen.has(`${d}|${Math.round(a * 100)}|${desc.toLowerCase()}`);
      // Paying the credit card from chequing is a transfer, not income or spending: start it unticked.
      const transfer = /payment.{0,6}thank|paiement.{0,6}merci|pymt.{0,6}thank/i.test(desc);
      const p = { d, t: desc, a, isIn, c: transfer ? "" : (isIn && B().inCat) || guess(desc, isIn), dup };
      p.keep = !dup && !transfer && (!B().keep || B().keep(p));
      out.push(p);
    });
    return out;
  }

  // ---------- panel ----------
  const panel = () => document.getElementById("importPanel");
  function colSelect(id, sel, allowNone) {
    const opts = Array.from({ length: map.n }, (_, i) => {
      const sample = map.data[0]?.[i] ?? "";
      const name = map.header[i] ? `${map.header[i]} (${sample})` : t("Column {n}: {s}", { n: i + 1, s: sample });
      return `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(name.slice(0, 50))}</option>`;
    }).join("");
    return `<select id="${id}">${allowNone ? `<option value="-1">${t("None")}</option>` : ""}${opts}</select>`;
  }
  function render() {
    picked = build();
    const cats = B().data.cats.filter((c) => c.n);
    const opt = (sel) => `<option value="">${t("Pick…")}</option>` + cats.map((c) => `<option ${c.n === sel ? "selected" : ""}>${esc(c.n)}</option>`).join("");
    const nKeep = picked.filter((p) => p.keep).length, nDup = picked.filter((p) => p.dup).length;
    panel().innerHTML = `<div class="import card">
      <h3 style="margin-top:0">${t("Import from your bank")}</h3>
      <p class="muted small">${t("Read on this device only; the file isn't uploaded anywhere. Check the guesses, pick categories, then add.")}${B().note ? ` ${B().note}` : ""}</p>
      <div class="tool-row">
        <label>${t("Date")} ${colSelect("imDate", map.date)}</label>
        <label>${t("Amounts")} <select id="imMode"><option value="signed" ${map.mode === "signed" ? "selected" : ""}>${t("One column (+ in, − out)")}</option><option value="pair" ${map.mode === "pair" ? "selected" : ""}>${t("Money out / money in columns")}</option></select></label>
        ${map.mode === "pair" ? `<label>${t("Money out")} ${colSelect("imOut", map.outC)}</label><label>${t("Money in")} ${colSelect("imIn", map.inC)}</label>` : `<label>${t("Amount")} ${colSelect("imAmt", map.amt)}</label>`}
        <label class="q"><input type="checkbox" id="imFlip" ${map.flip ? "checked" : ""}> ${t("Spending shows as positive in my file")}</label>
        <label class="q"><input type="checkbox" id="imDayFirst" ${map.dayFirst ? "checked" : ""}> ${t("Dates are day/month")}</label>
      </div>
      <div class="tool-row"><label class="q"><input type="checkbox" id="imOutOnly"> ${t("Only spending (skip money coming in)")}</label></div>
      <div class="import-list"><table class="ttable edit"><thead><tr><th></th><th>${t("Date")}</th><th>${t("Description")}</th><th>${t("In / out")}</th><th>${t("Category")}</th></tr></thead><tbody>
      ${picked.map((p, i) => `<tr class="${p.dup ? "dup" : ""}"><td><input type="checkbox" data-imkeep="${i}" ${p.keep ? "checked" : ""} aria-label="${t("Add this row")}"></td>
        <td>${esc(p.d)}</td><td>${esc(p.t)}${p.dup ? ` <span class="muted small">${B().already || t("(already in your budget)")}</span>` : ""}</td>
        <td style="color:var(${p.isIn ? "--good" : "--ink"})">${p.isIn ? "+" : "−"}${LOC === "fr-CA" ? p.a.toFixed(2).replace(".", ",") + "\u00a0$" : "$" + p.a.toFixed(2)}</td>
        <td><select data-imcat="${i}" aria-label="${t("Category")}">${opt(p.c)}</select></td></tr>`).join("")}
      </tbody></table></div>
      <p class="small">${t("<b id=\"imCount\">{k}</b> of {n} rows selected", { k: nKeep, n: picked.length })}${nDup ? t(B().already ? ", {d} already in your kit (unticked)" : ", {d} already in your budget (unticked)", { d: nDup }) : ""}. ${t("Rows without a category are added as \"Pick…\" so you can sort them later.")}</p>
      <p><button type="button" class="btn primary" id="imAdd">${t("Add selected transactions")}</button> <button type="button" class="btn" id="imCancel">${t("Cancel")}</button></p>
    </div>`;
  }

  function openText(text) {
    map = detect(parseCsv(text));
    if (!map || map.date < 0 || (map.mode === "signed" ? map.amt < 0 : map.outC < 0)) {
      map = null;
      panel().innerHTML = `<p class="msg err">${t("We couldn't find dates and amounts in that file. Download the CSV version of your bank statement (not PDF) and try again.")}</p>`;
      return;
    }
    render();
  }
  function open(file) {
    if (file.size > 5e6) { panel().innerHTML = `<p class="msg err">${t("That file is too big. Download a shorter date range (a few months) and try again.")}</p>`; return; }
    const reader = new FileReader();
    reader.onload = () => {   // some banks (Desjardins, older exports) don't use UTF-8: their accents would come out as "�"
      let text; try { text = new TextDecoder("utf-8", { fatal: true }).decode(reader.result); } catch { text = new TextDecoder("windows-1252").decode(reader.result); }
      openText(text);
    };
    reader.readAsArrayBuffer(file);
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "importBank") {
      const f = document.createElement("input");
      f.type = "file"; f.accept = ".csv,text/csv,.txt";
      f.onchange = () => f.files[0] && open(f.files[0]);
      f.click();
    } else if (b.id === "imCancel") panel().innerHTML = "";
    else if (b.id === "imAdd") {
      const add = picked.filter((p) => p.keep).map((p) => ({ d: p.d, c: p.c, t: p.t, a: p.a, in: p.isIn ? 1 : 0 }));
      if (!add.length) return;
      B().add(add);
      const last = add.map((p) => p.d).sort().pop();
      B().show(+last.slice(0, 4), +last.slice(5, 7) - 1);
      const note = document.getElementById("importPanel");
      if (note) note.innerHTML = `<p class="msg ok">${t(add.length === 1 ? "Added {n} transaction. Pick a category for any that say \"Pick…\"." : "Added {n} transactions. Pick a category for any that say \"Pick…\".", { n: add.length })}</p>`;
    }
  });
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (!map || !el.closest?.(".import")) return;
    if (el.dataset.imkeep) { picked[+el.dataset.imkeep].keep = el.checked; document.getElementById("imCount").textContent = picked.filter((p) => p.keep).length; return; }
    if (el.dataset.imcat) { picked[+el.dataset.imcat].c = el.value; return; }
    if (el.id === "imOutOnly") { picked.forEach((p) => { if (p.isIn) p.keep = !el.checked && !p.dup && (!B().keep || B().keep(p)); }); syncChecks(); return; }
    if (el.id === "imDate") map.date = +el.value;
    if (el.id === "imMode") { map.mode = el.value; if (map.mode === "pair" && map.outC < 0) { map.outC = map.amt; map.inC = map.amt; } if (map.mode === "signed" && map.amt < 0) map.amt = map.outC; }
    if (el.id === "imAmt") map.amt = +el.value;
    if (el.id === "imOut") map.outC = +el.value;
    if (el.id === "imIn") map.inC = +el.value;
    if (el.id === "imFlip") map.flip = el.checked;
    if (el.id === "imDayFirst") map.dayFirst = el.checked;
    render();
  });
  function syncChecks() {
    document.querySelectorAll("[data-imkeep]").forEach((c) => (c.checked = picked[+c.dataset.imkeep].keep));
    document.getElementById("imCount").textContent = picked.filter((p) => p.keep).length;
  }

  // Exposed for tests.html only.
  window.NRBudgetImport = { parseCsv, detect, money, toIso, openText, rows: (text) => { map = detect(parseCsv(text)); return map ? build() : null; } };
})();
