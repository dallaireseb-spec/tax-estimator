/* Owner page, "Visitors" tab: who came from where, how far they went, what they clicked.
   Data: admin_journeys() (supabase/journeys.sql), one entry per person per day with their actions in order.
   Everything is counted here from those entries, so every number on the tab agrees with the list of visitors. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const num = (n) => (n ?? 0).toLocaleString("en-CA");
  const people = (n) => `${num(n)} ${n === 1 ? "person" : "people"}`;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
  const TZ = "America/Toronto";
  const dayKey = (d) => d.toLocaleDateString("en-CA", { timeZone: TZ });   // 2027-01-01
  const dayName = (k, o = { month: "short", day: "numeric" }) => new Date(k + "T12:00:00").toLocaleDateString("en-CA", o);

  // ---- Names ----
  const PAGES = {
    "": "Home page", "tax-refund-calculator": "Refund estimate", account: "Account page", "paycheque-check": "Paycheque check",
    "january-paycheque": "January pay", "raise-calculator": "Raise calculator", "military-pay": "Military pay", "us-package-cost": "US package cost",
    "missed-credits": "Missed credits check", "tax-slip-checklist": "Tax slip checklist", "freelance-tax-calculator": "Freelance tax",
    "budget-calculator": "Budget calculator (free)", "owe-tax-two-jobs": "Guide: Why you owe tax with two jobs",
    "freelance-tax-how-much-to-save": "Guide: How much to save for freelance tax", "duty-on-us-orders": "Guide: Duty on orders from the US",
    "claim-missed-tax-credits": "Guide: How to claim credits you missed", "free-tools": "Free tools", "salary-after-tax": "Salary after tax (list)",
    pro: "Pro estimator", "pro-features": "Pro: what you get", budget: "Budget planner", "budget-features": "Budget planner: what you get",
    freelance: "Freelancer Kit", "freelance-features": "Freelancer Kit: what you get", "gift-codes": "Codes for family and friends", about: "About",
    "how-we-calculate": "How we calculate", privacy: "Privacy policy", terms: "Terms", "tax-brackets-2026": "2026 tax brackets",
    "tax-brackets-2027": "2027 tax brackets", "income-tax-pei": "Income tax: PEI", 404: "Page not found (broken link)",
  };
  const words = (s) => s.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : "")).join(" ");
  const pageKey = (path) => path.replace(/^\/?(fr(\/|$))?/, "").replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "").replace(/\/$/, "");
  function pageName(key) {
    if (PAGES[key] != null) return PAGES[key];
    let m;
    if ((m = key.match(/^(?:income-tax|impot)-([a-z-]+)$/))) return "Income tax: " + words(m[1]);
    if ((m = key.match(/^(\d+)-after-tax-([a-z-]+)$/))) return `$${Number(m[1]).toLocaleString("en-CA")} after tax: ${m[2] === "pei" ? "PEI" : words(m[2])}`;
    const t = key.replace(/-/g, " "); return t ? t[0].toUpperCase() + t.slice(1) : "Home page";
  }
  // The word after ?from=tiktok- in each video's link.
  const VIDEOS = {
    taxes: "Canadian taxes", tariffs: "Tariffs", visit: "An American visits Canada", kevin: "Kevin (the bag of milk)", raise: "The $1,000 raise", refund: "What a refund really is",
    january: "January paycheque", cra: "He called the CRA", writeoff: "It's a write-off", leg: "Breaking your leg", hoodie: "The $70 hoodie", muffins: "The loophole (muffins)",
  };
  const GROUPS = { tiktok: "TikTok", youtube: "YouTube", search: "Google and other search", direct: "Came straight to the site", other: "Other sites and posts" };
  function source(ref) {   // -> [group, key, name]
    const s = String(ref || "").toLowerCase(); let m;
    if (!s) return ["direct", "direct", "Came straight to the site"];
    if ((m = s.match(/^post: (tiktok|youtube)-?(.*)$/))) return [m[1], s, m[2] ? VIDEOS[m[2]] || words(m[2]) : `${GROUPS[m[1]]} link without a video name`];
    if (/tiktok/.test(s)) return ["tiktok", "tiktok", "TikTok, not from a video's own link"];
    if (/youtube|youtu\.be/.test(s)) return ["youtube", "youtube", "YouTube, not from a video's own link"];
    for (const [re, name] of [[/(^|\.)google\./, "Google"], [/bing\./, "Bing"], [/duckduckgo/, "DuckDuckGo"], [/yahoo\./, "Yahoo"], [/ecosia/, "Ecosia"]])
      if (re.test(s) && !s.startsWith("post: ")) return ["search", name, name];
    if (s.startsWith("post: ")) return ["other", s, "Our post: " + words(s.slice(6))];
    for (const [re, name] of [[/stripe\.com/, "Back from the Stripe payment page"], [/facebook|fb\.com/, "Facebook"], [/instagram/, "Instagram"], [/reddit/, "Reddit"],
      [/discord/, "Discord"], [/^t\.co$|twitter|(^|\.)x\.com$/, "X (Twitter)"], [/linkedin/, "LinkedIn"]]) if (re.test(s)) return ["other", name, name];
    return ["other", s, s.replace(/^www\./, "")];
  }
  const BUY = { pro: "Pro", budget: "Budget Planner", freelance: "Freelancer Kit", pro_kit: "Pro + kit", codes1: "1 code", codes2: "2 codes", codes3: "3 codes", codes5: "5 codes" };
  const BUTTONS = { peek: "See the result", addLine: "Add an item", printSlips: "Print the checklist", clearSlips: "Clear the checklist" };
  const buyName = (label) => (label ? "Buy " + (BUY[label.slice(4)] || label.slice(4)) : "A buy button");
  function clickName(label) {   // "menu:pro.html" -> ["Pro estimator", "in the menu"]
    const m = String(label || "").match(/^(menu|page|foot):(.+)$/); if (!m) return ["Something", ""];
    const where = { menu: "in the menu", page: "on the page", foot: "at the bottom of the page" }[m[1]], x = m[2];
    if (x.startsWith("button/")) return [`Button: ${BUTTONS[x.slice(7)] || x.slice(7).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}`, where];
    if (x.startsWith("site/")) return ["Link to " + x.slice(5).replace(/^www\./, ""), "leaves our site"];
    if (x === "mailto") return ["Our email address", where];
    if (x === "blob" || x === "data") return ["A download", where];
    if (/^#(missResult|headline|result)$/i.test(x)) return ["See the answer", "button on the page"];
    if (x.startsWith("#")) return [x === "#" ? "A button" : `Jump to "${x.slice(1)}"`, "same page"];
    return [x === "home" ? "Home page" : x === "lang" ? "English / French switch" : pageName(pageKey(x)), where];
  }

  // ---- From raw entries to people ----
  function read(raw) {
    const list = raw.people.map((p) => {
      const views = p.s.filter((s) => s[1] === "view"), keys = views.map((s) => pageKey(s[2]));
      const [group, src, name] = source(p.src);
      const has = (k) => p.s.some((s) => s[1] === k);
      const x = { at: new Date(p.t), group, src, name, steps: p.s, more: p.n - p.s.length, first: pageKey((views[0] || p.s[0])[2]),
        next: [...new Set(keys)].slice(1), used: has("tool_use"), buy: has("buy_click"), clicked: has("click"), secs: p.s[p.s.length - 1][0] };
      x.further = x.next.length > 0;
      x.left = !x.further && !x.used && !x.buy && !x.clicked;
      return x;
    });
    // TikTok opens an ad's link itself when it checks the ad: two visits from the same link within 2 seconds, one page, nothing done.
    const one = list.filter((x) => x.group === "tiktok" && x.left && x.steps.length === 1).sort((a, b) => a.at - b.at);
    const last = {};
    for (const x of one) { const y = last[x.src]; if (y && x.at - y.at <= 2000) x.robot = y.robot = true; last[x.src] = x; }
    return list;
  }

  // ---- Screen ----
  let week = [], all = [], raw = null, days = 7, group = "", src = "", robots = false, shown = 20, per = "day";
  const count = (list, f) => list.filter(f).length;
  const share = (n, of) => (of ? Math.round((100 * n) / of) : 0);
  function tally(list, keysOf) {   // people per key, most first
    const m = new Map();
    for (const x of list) for (const k of new Set(keysOf(x))) m.set(k, (m.get(k) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }
  function bars(rows, of, empty) {   // rows: [name, small text, n]
    if (!rows.length) return `<p class="muted">${empty}</p>`;
    const row = ([name, sub, n]) => `<div class="rank-row"><div class="rank-main"><div class="rank-name">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ""}</div><div class="rank-bar"><span style="width:${Math.max(2, share(n, of))}%"></span></div></div><div class="rank-num"><b>${num(n)}</b> ${n === 1 ? "person" : "people"}<small>${share(n, of)}%</small></div></div>`;
    return rows.slice(0, 8).map(row).join("") + (rows.length > 8 ? `<details class="v-rest"><summary>${num(rows.length - 8)} more</summary>${rows.slice(8).map(row).join("")}</details>` : "");
  }

  function show(data, error, d) {
    days = d; raw = data; shown = 20;
    $("vState").hidden = !error; $("vBody").hidden = !!error;
    if (error) { $("vState").textContent = "Couldn't load the visitors: " + error.message; $("rangeNote").textContent = ""; return; }
    week = read(data);   // at least 7 days, for the chart
    const today = dayKey(new Date());
    all = days === 1 ? week.filter((x) => dayKey(x.at) === today) : week;
    $("rangeNote").textContent = data.total > data.people.length ? `Very busy: only the newest ${num(data.people.length)} of ${num(data.total)} people are shown under Visitors.` : "";
    draw();
  }

  function draw() {
    const pool = robots ? all : all.filter((x) => !x.robot);
    if (src && !pool.some((x) => x.group === group && x.src === src)) src = "";   // nobody from that link in this period
    const sel = pool.filter((x) => (!group || x.group === group) && (!src || x.src === src));
    const n = sel.length, when = days === 1 ? "today" : `in the last ${days} days`;
    const srcName = src ? sel[0].name : "";

    $("vChips").innerHTML = [["", "Everyone"], ...Object.entries(GROUPS)].map(([k, name]) =>
      `<button type="button" data-group="${k}" aria-pressed="${k === group}">${esc(name)} <b>${num(k ? count(pool, (x) => x.group === k) : pool.length)}</b></button>`).join("");
    $("vCrumb").hidden = !src;
    $("vCrumb").innerHTML = src ? `<button type="button" class="btn small" data-group="${group}">← All of ${esc(GROUPS[group])}</button>` : "";

    const from = src ? (group === "tiktok" && src.startsWith("post: ") ? `from the TikTok video "${srcName}"` : `from "${srcName}"`)
      : { "": "to the site", tiktok: "from TikTok", youtube: "from YouTube", search: "from a search", direct: "straight to the site", other: "from other sites and posts" }[group];
    const left = count(sel, (x) => x.left);
    $("vLine").innerHTML = !n ? `Nobody came ${esc(from)} ${when}.`
      : `<b>${people(n)}</b> came ${esc(from)} ${when}. ` + (left === n ? (n === 1 ? "They looked at the first page and left." : "All of them looked at the first page and left.")
        : `<b>${num(left)}</b> looked at the first page and left, <b>${num(n - left)}</b> did something.`);
    const step = (name, help, k) => `<div class="v-step"><div class="v-step-name">${name}<small>${help}</small></div><div class="rank-bar"><span style="width:${k ? Math.max(2, share(k, n)) : 0}%"></span></div><div class="v-step-n"><b>${num(k)}</b> <small>${share(k, n)}%</small></div></div>`;
    $("vSteps").innerHTML = !n ? "" : step("Looked and left", "one page, nothing clicked or typed", left) + step("Used a calculator", "typed or changed something in it", count(sel, (x) => x.used))
      + step("Went to another page", "opened at least one more page", count(sel, (x) => x.further))
      + step("Clicked a link or button", "each person counted once", count(sel, (x) => x.clicked || x.buy)) + step("Clicked a buy button", "a click, not a sale yet", count(sel, (x) => x.buy));

    const bots = all.filter((x) => x.robot && (!group || x.group === group) && (!src || x.src === src)).length;
    $("vRobots").hidden = !bots;
    $("vRobots").innerHTML = bots ? `${plural(bots, "visit looks", "visits look")} like TikTok's own robots checking an ad link (two at the same moment, one page, nothing done). ${robots ? "They are counted right now." : "They are left out."} <button type="button" class="v-link" id="vBots">${robots ? "Leave them out" : "Count them too"}</button>` : "";

    // Table: first the kinds of sources, then the single links (one per video) of the chosen kind.
    const key = group ? (x) => x.src : (x) => x.group;
    const rows = tally(src ? sel : pool.filter((x) => !group || x.group === group), (x) => [key(x)]);
    $("vFromTitle").textContent = group === "tiktok" ? "Video by video" : group ? GROUPS[group] + ", one by one" : "Where they came from";
    $("vFromHelp").textContent = src ? "Only this link is shown. Everything below is about these people."
      : group === "tiktok" ? "One line per video link. Press a name to see only those people everywhere on this tab." : "Press a name to see only those people everywhere on this tab.";
    const heads = [group === "tiktok" ? "Video" : "From", "People", "Looked and left", "Used a calculator", "Went to another page", "Clicked buy"];
    $("vFrom").innerHTML = !rows.length ? `<tbody><tr><td class="muted">Nobody yet in this period.</td></tr></tbody>`
      : `<thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map(([k, c]) => {
        const l = pool.filter((x) => key(x) === k && (!group || x.group === group)), name = group ? l[0].name : GROUPS[k];
        const cell = (f, h) => { const q = count(l, f); return `<td data-label="${h}">${q ? `<b>${num(q)}</b> <small>${share(q, c)}%</small>` : '<span class="muted">0</span>'}</td>`; };
        return `<tr><td>${src ? `<b>${esc(name)}</b>` : `<button type="button" class="v-link" data-${group ? "src" : "group"}="${esc(k)}">${esc(name)}</button>`}</td><td data-label="People"><b>${num(c)}</b></td>${cell((x) => x.left, heads[2])}${cell((x) => x.used, heads[3])}${cell((x) => x.further, heads[4])}${cell((x) => x.buy, heads[5])}</tr>`;
      }).join("")}</tbody>`;

    $("vFirst").innerHTML = bars(tally(sel, (x) => [x.first]).map(([k, c]) => [pageName(k), "", c]), n, "Nobody yet in this period.");
    $("vNext").innerHTML = bars(tally(sel, (x) => x.next).map(([k, c]) => [pageName(k), "", c]), n, n ? "Nobody opened a second page." : "Nobody yet in this period.");

    const clicks = tally(sel, (x) => x.steps.filter((s) => s[1] === "click" || s[1] === "buy_click").map((s) => (s[1] === "click" ? s[3] : s[3] || "buy")));
    const since = raw.clicks_since && new Date(raw.clicks_since);
    $("vClicksHelp").textContent = !since ? "Links and buttons are counted from the moment the new counter is online. Until then only buy buttons show here."
      : (days === 1 ? dayKey(since) === dayKey(new Date()) : since > new Date(raw.since)) ? `Links and buttons are counted since ${dayName(dayKey(since), { month: "long", day: "numeric" })}. Before that, only buy buttons were.` : "Every link or button counts once per person.";
    $("vClicks").innerHTML = bars(clicks.map(([k, c]) => (k === "buy" || k.startsWith("buy:") ? [buyName(k === "buy" ? "" : k), "buy button", c] : [...clickName(k), c])), n, "Nothing clicked yet.");

    $("vPeople").innerHTML = sel.slice(0, shown).map(person).join("") || `<li class="muted">Nobody yet in this period.</li>`;
    $("vMore").hidden = n <= shown;
    $("vMore").textContent = `Show more (${num(Math.max(0, n - shown))} left)`;
    chart(days === 1 ? week.filter((x) => (robots || !x.robot) && (!group || x.group === group) && (!src || x.src === src)) : sel, sel);
  }

  function stay(s) { return s < 5 ? "" : s < 60 ? `${s} seconds` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`; }
  function person(x) {
    const out = []; let here = null;
    x.steps.forEach((s, i) => {
      const k = pageKey(s[2]);
      if (s[1] === "view") {
        if (k === here) return;   // the same page again: a reload
        here = k; out.push(["page", pageName(k)]);
      } else if (s[1] === "tool_use") out.push(["did", "used the calculator"]);
      else if (s[1] === "buy_click") out.push(["buy", "clicked " + buyName(s[3])]);
      else {   // a click that opened the next page is already told by that page
        const to = pageKey(String(s[3]).replace(/^\w+:/, "").replace(/^home$/, "")), nx = x.steps.slice(i + 1).find((q) => q[1] === "view");
        if (nx && pageKey(nx[2]) === to) return;
        const [name, where] = clickName(s[3]); out.push(["did", `clicked ${name}${where === "in the menu" ? " (menu)" : ""}`]);
      }
    });
    const time = x.at.toLocaleString("en-CA", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const from = x.group === "tiktok" || x.group === "youtube" ? `${GROUPS[x.group]}: ${x.name}` : x.name;
    return `<li><div class="v-who"><b>${esc(from)}</b><small>${esc(time)}${stay(x.secs) ? ` · active for ${stay(x.secs)}` : ""}${x.robot ? " · probably a robot" : ""}</small></div>
      <div class="v-path">${out.map(([c, t]) => `<span class="v-${c}">${esc(t)}</span>`).join('<i aria-hidden="true">→</i>')}${x.more > 0 ? `<small>and ${num(x.more)} more</small>` : ""}${x.left ? '<small>then left</small>' : ""}</div></li>`;
  }

  // Per day: one bar per day ("Today" shows the last 7 days, today last). Per hour: the hours of the day, over the chosen period.
  function chart(list, sel) {
    const hour = per === "hour", m = new Map(), keys = [], span = Math.max(days, 7);
    const hourOf = (d) => Number(d.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
    if (hour) { const end = days === 1 ? hourOf(new Date()) : 23; for (let h = 0; h <= end; h++) keys.push(h); }
    else { const d = new Date(dayKey(new Date()) + "T12:00:00"); for (let i = span - 1; i >= 0; i--) { const q = new Date(d); q.setDate(q.getDate() - i); keys.push(q.toLocaleDateString("en-CA")); } }
    for (const x of hour ? sel : list) { const k = hour ? hourOf(x.at) : dayKey(x.at), c = m.get(k) || [0, 0]; c[0]++; if (!x.left) c[1]++; m.set(k, c); }
    const name = (k, long) => (hour ? `${k % 12 || 12} ${k < 12 ? "am" : "pm"}` : dayName(k, long ? { weekday: "short", month: "short", day: "numeric" } : undefined));
    const data = keys.map((k) => [k, ...(m.get(k) || [0, 0])]), max = Math.max(1, ...data.map((x) => x[1])), every = data.length <= 7 ? 1 : Math.ceil(data.length / 6);
    $("vChartTitle").textContent = !hour ? `People per day, last ${span} days` : days === 1 ? "People per hour, today" : `What time people come, last ${days} days together`;
    $("chart").setAttribute("aria-label", `People per ${hour ? "hour" : "day"}, highest ${max}. The table below has every number.`);
    $("chart").innerHTML = `<div class="vmax">${num(max)}</div><div class="vbars">${data.map(([k, c, did], i) =>
      `<div class="vcol" data-tip="${esc(name(k, true))}: ${people(c)}, ${num(did)} did something"><div class="vbar" style="height:${(100 * c) / max}%"></div><span class="vlab">${i === data.length - 1 || (i % every === 0 && data.length - 1 - i >= every / 2) ? esc(name(k)) : ""}</span></div>`).join("")}</div>`;
    const rows = hour ? data : data.slice().reverse();
    $("chartTable").innerHTML = `<thead><tr><th>${hour ? "Hour" : "Day"}</th><th>People</th><th>Did something</th></tr></thead><tbody>${rows.map(([k, c, did]) => `<tr><td>${esc(name(k))}</td><td>${num(c)}</td><td>${num(did)}</td></tr>`).join("")}</tbody>`;
  }

  document.querySelector('[data-panel="visitors"]').addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || !raw) return;
    if (b.dataset.per) {
      per = b.dataset.per;
      document.querySelectorAll("[data-per]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      return draw();
    }
    if (b.id === "vMore") { shown += 30; return draw(); }
    if (b.id === "vBots") { robots = !robots; return draw(); }
    if (b.dataset.group != null) { group = b.dataset.group; src = ""; }
    else if (b.dataset.src != null) src = b.dataset.src;
    else return;
    shown = 20; draw();
    if (b.closest("#vFrom")) $("vChips").scrollIntoView({ block: "center" });   // the answer is at the top
  });

  window.NRVisits = { show, read };
})();
