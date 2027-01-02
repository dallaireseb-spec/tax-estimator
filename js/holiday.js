/* Holiday decorations (snow at Christmas, maple leaves on Canada Day, ...).
   The owner picks the mode on the admin page (supabase/site-theme.sql):
     auto   = follow the built-in yearly calendar below (default, also used if the database can't be reached)
     off    = no decorations
     manual = one theme between two dates (for holidays whose dates move: Lunar New Year, Diwali, Hanukkah...)
   Visitors can switch decorations off on the Account page (localStorage nr-deco = "off").
   People who ask their device for less motion get a still version (a few decorations, no falling).
   Preview any theme with ?holiday=<key> in the address (only on that page view). */
(function () {
  "use strict";
  const C = window.TE_CONFIG || {};
  const LOC = window.NR_LOCALE || "en-CA";
  const fr = LOC === "fr-CA";

  // key: { en, fr: greeting, items: what falls, snow: draw round flakes, still: never animate }
  const THEMES = {
    newyear:   { en: "Happy New Year from NorthRefund!", fr: "Bonne année de la part de NorthRefund!", items: ["✨", "🎉", "🎊"], },
    lunar:     { en: "Happy Lunar New Year!", fr: "Bonne année lunaire!", items: ["🧧", "🏮", "✨"] },
    valentine: { en: "Happy Valentine's Day!", fr: "Joyeuse Saint-Valentin!", items: ["❤️", "💕", "💗"] },
    stpatrick: { en: "Happy St. Patrick's Day!", fr: "Joyeuse Saint-Patrick!", items: ["☘️", "🍀"] },
    easter:    { en: "Happy Easter!", fr: "Joyeuses Pâques!", items: ["🥚", "🐣", "🌷"] },
    stjean:    { en: "Bonne Fête nationale du Québec!", fr: "Bonne Fête nationale!", items: ["⚜️", "💙"] },
    canada:    { en: "Happy Canada Day!", fr: "Bonne fête du Canada!", items: ["leaf:#d52b1e", "leaf:#d52b1e", "leaf:#b91c1c"], icon: "🍁" },
    thanks:    { en: "Happy Thanksgiving!", fr: "Joyeuse Action de grâce!", items: ["leaf:#c2410c", "leaf:#b45309", "leaf:#a16207", "🎃"], icon: "🍂" },
    halloween: { en: "Happy Halloween!", fr: "Joyeuse Halloween!", items: ["🎃", "🦇", "👻"] },
    diwali:    { en: "Happy Diwali!", fr: "Joyeux Diwali!", items: ["🪔", "✨"] },
    remember:  { en: "Lest we forget. Remembrance Day, November 11.", fr: "Nous nous souviendrons. Jour du Souvenir, 11 novembre.", items: ["🌺"], still: true },
    hanukkah:  { en: "Happy Hanukkah!", fr: "Joyeuse Hanoukka!", items: ["🕎", "✡️", "✨"] },
    christmas: { en: "Merry Christmas and happy holidays!", fr: "Joyeux Noël et joyeuses fêtes!", items: ["❄️"], snow: true },
  };
  window.NR_HOLIDAYS = THEMES;
  // The site's maple leaf (same shape as the logo), drawn for "leaf:<colour>" items.
  const LEAF = typeof Path2D === "function" ? new Path2D("m4890 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z") : null;

  // ---- Built-in yearly calendar (holidays with fixed or calculable dates) ----
  const d = (y, m, day) => new Date(y, m - 1, day);
  function easter(y) { // Anonymous Gregorian algorithm
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
      da = ((h + l - 7 * m + 114) % 31) + 1;
    return d(y, mo, da);
  }
  function secondMondayOct(y) { const first = d(y, 10, 1); const off = (8 - first.getDay()) % 7; return d(y, 10, 1 + off + 7); }
  const addDays = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);
  // Each window: [key, first day, last day] (whole days, local time).
  function calendar(y) {
    const e = easter(y), tg = secondMondayOct(y);
    return [
      ["newyear", d(y, 1, 1), d(y, 1, 2)],
      ["valentine", d(y, 2, 10), d(y, 2, 14)],
      ["stpatrick", d(y, 3, 14), d(y, 3, 17)],
      ["easter", addDays(e, -2), addDays(e, 1)],
      ["stjean", d(y, 6, 23), d(y, 6, 24)],
      ["canada", d(y, 6, 28), d(y, 7, 1)],
      ["thanks", addDays(tg, -3), tg],
      ["halloween", d(y, 10, 25), d(y, 10, 31)],
      ["remember", d(y, 11, 8), d(y, 11, 11)],
      ["christmas", d(y, 12, 1), d(y, 12, 26)],
      ["newyear", d(y, 12, 31), d(y, 12, 31)],
    ];
  }
  function autoTheme(now) {
    const day = d(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const hit = calendar(now.getFullYear()).find(([, a, b]) => day >= a && day <= b);
    return hit ? hit[0] : null;
  }
  // Next few automatic windows (the admin page lists them).
  window.NRHolidaySchedule = function (count) {
    const now = new Date(), today = d(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return calendar(now.getFullYear()).concat(calendar(now.getFullYear() + 1))
      .filter(([, , b]) => b >= today)
      .reduce((list, w) => {   // New Year is stored as Dec 31 + Jan 1-2: show it as one
        const last = list[list.length - 1];
        if (last && last[0] === w[0] && +addDays(last[2], 1) === +w[1]) last[2] = w[2]; else list.push([...w]);
        return list;
      }, []).slice(0, count || 8);
  };

  function pick(setting) {
    const q = new URLSearchParams(location.search).get("holiday");
    if (q && THEMES[q]) return q;
    if (window.NRCalm) return null;
    let off = false;
    try { off = localStorage.getItem("nr-deco") === "off"; } catch (e) { /* private mode */ }
    return off ? null : live(setting);
  }
  // What visitors see, whatever this browser's own settings are. The admin page shows it as "Showing now".
  function live(setting) {
    if (!setting) return autoTheme(new Date()); // database not reachable / not set up: follow the calendar
    if (setting.mode === "off") return null;
    if (setting.mode === "manual") {
      const now = Date.now(), a = Date.parse(setting.starts_at || ""), b = Date.parse(setting.ends_at || "");
      return THEMES[setting.theme] && (!a || now >= a) && (!b || now < b) ? setting.theme : null;
    }
    return autoTheme(new Date());
  }

  window.NRHolidayPick = live;   // before the early return below: the admin page needs it

  // ---- Drawing ----
  function greet(key) {
    const T = THEMES[key];
    const box = document.createElement("div");
    box.className = "holiday-chip holiday-" + key;
    box.setAttribute("role", "note");
    box.innerHTML = `<span aria-hidden="true">${T.icon || T.items[0]}</span> <span>${fr ? T.fr : T.en}</span>` +
      `<button type="button" aria-label="${fr ? "Masquer les décorations" : "Hide decorations"}" title="${fr ? "Masquer" : "Hide"}">×</button>`;
    box.querySelector("button").addEventListener("click", hide);
    // One bar at a time, always at the top: no greeting while a sale is on.
    if (window.NRSale) return;
    const top = document.querySelector("header.top");
    (top || document.body).insertAdjacentElement(top ? "afterend" : "afterbegin", box);
    window.addEventListener("nr:sale-bar", () => box.remove());
  }

  let raf = 0, canvas = null, showing = null;
  const FALL_MS = 12000;   // things fall for 12 seconds, fade out, and the page is calm again
  function stop() { cancelAnimationFrame(raf); raf = 0; if (canvas) canvas.remove(); canvas = null; }

  function fall(key) {
    const T = THEMES[key];
    // People who ask their device for less motion get no falling snow at all.
    if (T.snow && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const still = T.still || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    canvas = document.createElement("canvas");
    canvas.className = "holiday-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    let W = 0, H = 0, dpr = 1;
    function size() {
      if (!canvas) return;   // already stopped
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    window.addEventListener("resize", size);
    const small = W < 700;
    const N = still ? (small ? 5 : 9) : T.snow ? (small ? 25 : 50) : (small ? 14 : 26);
    const rnd = (a, b) => a + Math.random() * (b - a);
    const parts = Array.from({ length: N }, () => ({
      x: rnd(0, W), y: rnd(-H, H), s: T.snow ? rnd(1.5, 4) : rnd(14, 24), vy: T.snow ? rnd(.3, 1.1) : rnd(.4, 1.1),
      sway: rnd(.4, 1.4), ph: rnd(0, 6.28), rot: rnd(-.6, .6), vr: rnd(-.01, .01),
      ch: T.items[Math.floor(Math.random() * T.items.length)], a: T.snow ? rnd(.55, .95) : rnd(.55, .85),
    }));
    if (still) parts.forEach((p, i) => { p.x = ((i + .5) / N) * W; p.y = rnd(70, 150); });
    const dark = () => document.documentElement.getAttribute("data-theme") === "dark";
    let start = 0;
    function draw(t) {
      if (!still) {
        if (!start) start = t;
        if (t - start > FALL_MS + 2000) return stop();
        canvas.style.opacity = t - start > FALL_MS ? String(1 - (t - start - FALL_MS) / 2000) : "1";
      }
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        if (!still) {
          p.y += p.vy; p.x += Math.sin(t / 1400 + p.ph) * p.sway * .35; p.rot += p.vr;
          if (p.y > H + 30) { p.y = -30; p.x = rnd(0, W); }
        }
        ctx.globalAlpha = still ? .9 : p.a;
        if (T.snow) {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283);
          ctx.fillStyle = dark() ? "#ffffff" : "#ffffff";
          ctx.shadowColor = dark() ? "rgba(255,255,255,.5)" : "rgba(60,90,120,.55)"; ctx.shadowBlur = dark() ? 6 : 3;
          ctx.fill(); ctx.shadowBlur = 0;
        } else {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          if (p.ch.startsWith("leaf:")) {
            if (LEAF) { const k = p.s / 3720; ctx.scale(k, k); ctx.translate(-4800, -2415); ctx.fillStyle = p.ch.slice(5); ctx.fill(LEAF); }
            ctx.restore(); continue;
          }
          ctx.font = `${p.s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(p.ch, 0, 0); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(draw);
    }
    if (still) draw(0); else raf = requestAnimationFrame(draw);
    // Pause while the tab is hidden (saves battery).
    document.addEventListener("visibilitychange", () => {
      if (!canvas || still) return;
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) raf = requestAnimationFrame(draw);
    });
  }

  // Closed with the X: stays closed for this holiday (localStorage nr-deco-hide = {key, t}, 60 days).
  function closed(key) {
    try {
      const c = JSON.parse(localStorage.getItem("nr-deco-hide") || "null");
      return !!c && c.key === key && Date.now() - c.t < 60 * 864e5 && !new URLSearchParams(location.search).has("holiday");
    } catch (e) { return false; }
  }

  function run(key) {
    if (!key) return;
    showing = key;
    document.documentElement.setAttribute("data-holiday", key);
    if (closed(key)) return;
    greet(key);
    fall(key);
  }
  function hide() {
    if (showing) try { localStorage.setItem("nr-deco-hide", JSON.stringify({ key: showing, t: Date.now() })); } catch (e) { /* private mode */ }
    window.NRHolidayStop();
    window.dispatchEvent(new Event("nr:prefs"));
  }
  window.NRHolidayHide = hide;
  // On/off switch for every holiday (header menu and Account page): localStorage "nr-deco" = "off".
  window.NREffects = {
    on() {
      try { if (localStorage.getItem("nr-deco") === "off") return false; } catch (e) { /* private mode */ }
      return !(showing && closed(showing));
    },
    set(on) {
      try { if (on) { localStorage.removeItem("nr-deco"); localStorage.removeItem("nr-deco-hide"); } else localStorage.setItem("nr-deco", "off"); } catch (e) { /* private mode */ }
      window.NRHolidayStop();
      if (on && !document.documentElement.hasAttribute("data-no-holiday")) {
        let last = null;
        try { last = JSON.parse(localStorage.getItem("nr-deco-last") || "null"); } catch (e) { /* nothing cached */ }
        run(pick(last && last.mode ? last : null));   // show them again straight away
      }
      window.dispatchEvent(new Event("nr:prefs"));
    },
  };
  window.NRHolidayStop = () => { stop(); document.querySelectorAll(".holiday-chip").forEach((x) => x.remove()); };

  // Owner pages (admin) don't decorate.
  if (document.documentElement.hasAttribute("data-no-holiday")) return;

  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  if (!C.supabaseUrl) return ready(() => run(pick(null)));
  // Use the last known setting straight away, so on repeat visits the greeting is there before the page is drawn.
  const CACHE = "nr-deco-last";
  let shown;   // undefined = nothing decided yet
  try { const c = JSON.parse(localStorage.getItem(CACHE)); if (c && c.mode) { shown = pick(c); ready(() => run(shown)); } } catch (e) { /* nothing cached */ }
  fetch(`${C.supabaseUrl}/rest/v1/rpc/current_site_theme`, {
    method: "POST", headers: { apikey: C.supabaseKey, "Content-Type": "application/json" }, body: "{}",
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((s) => {
      if (s && s.mode) try { localStorage.setItem(CACHE, JSON.stringify(s)); } catch (e) { /* private mode */ }
      else if (shown !== undefined) return;   // no answer: keep what is already there
      const key = pick(s && s.mode ? s : null);
      if (key === shown) return;
      ready(() => {
        if (shown) { stop(); document.querySelectorAll(".holiday-chip").forEach((x) => x.remove()); document.documentElement.removeAttribute("data-holiday"); }
        run(key);
      });
    });
})();
