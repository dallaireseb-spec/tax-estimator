/* US package cost (us-package-cost.html): what an online order shipped from the US costs at the door.
   order() and cost() (one item) are pure maths (tested in tests.html); the rest only runs on the page. Sources, read 2026-12-22:
   - Counter-tariffs: CBSA Customs Notice 26-23 + Finance Canada's product list (updated 2026-08-26).
   - Free limits: CBSA low-value shipments page, D8-2-16 (courier), D8-2-2 (mail). Duty: CBSA Customs Tariff 2026 (T2026-3, MFN).
   - Provincial tax: CBSA D2-3-6 Appendix A. Fees: Canada Post; UPS 2027 guide p. 115 (from 2026-12-20); FedEx 2026/2027 changes; DHL customs services. */
(function () {
  "use strict";
  // [id, name, normal duty % if made outside North America, counter-tariff % if made in the US, more words to search by (EN + FR)].
  // Tariff codes behind every line: test-tools/check_tariff.py (run it again when the CBSA or Finance Canada files change).
  const ITEMS = [
    ["Clothes and shoes", [
      ["tshirt", "Cotton T-shirt", 18, 50, "tee shirt top chandail"], ["hoodie", "Hoodie or sweater (cotton or synthetic)", 18, 50, "sweatshirt fleece pullover kangourou polar"], ["jeans", "Jeans or other cotton pants", 17, 0, "denim trousers chinos"],
      ["leggings", "Women's leggings (synthetic)", 18, 50, "yoga gym sport tights collants"], ["dress", "Dress (synthetic fabric)", 18, 50, "gown"], ["coat", "Winter coat or jacket (synthetic fabric)", 18, 50, "parka puffer"], ["leather", "Leather jacket", 13, 0, "coat manteau"],
      ["under", "Underwear or bra", 18, 0, "lingerie boxers panties"], ["socks", "Socks", 16, 0, "stockings"], ["swim", "Swimsuit (synthetic)", 18, 0, "bikini bathing"], ["gloves", "Knit gloves or mittens (synthetic)", 18, 50, "mitts"],
      ["shoes", "Shoes or sneakers", 18, 0, "boots running nike bottes souliers sandals"], ["hat", "Cap or hat", 12.5, 0, "toque beanie tuque"], ["belt", "Leather belt", 9.5, 0, ""], ["bag", "Purse or backpack", 10.5, 0, "handbag wallet"],
      ["jewellery", "Jewellery", 8.5, 0, "ring necklace earrings bague collier jewelry"], ["watch", "Watch or sunglasses", 5, 0, "glasses"]]],
    ["Beauty and health", [
      ["makeup", "Lip, eye or nail makeup", 6.5, 50, "lipstick mascara polish cosmetics"], ["perfume", "Perfume", 6.5, 50, "cologne fragrance"], ["skin", "Skin care or shampoo", 6.5, 0, "cream lotion sunscreen serum creme solaire"],
      ["hair", "Conditioner or hair styling product", 6.5, 50, "gel spray"], ["dryer", "Hair dryer", 0, 0, "blow"], ["razor", "Razor", 6.5, 0, "shaver"], ["brush", "Electric toothbrush", 0, 25, "oral"], ["vitamins", "Vitamins or supplements", 10.5, 0, "protein creatine proteines"]]],
    ["Electronics and games", [
      ["phone", "Smartphone", 0, 50, "iphone android cell mobile cellulaire"], ["swatch", "Smartwatch or fitness tracker", 0, 50, "apple watch garmin fitbit"], ["laptop", "Laptop or tablet", 0, 0, "ipad macbook computer notebook ordinateur"],
      ["parts", "Computer part or drive", 0, 0, "graphics card gpu cpu ram memory ssd motherboard carte graphique"], ["monitor", "Computer monitor", 0, 0, "screen display"], ["keyboard", "Keyboard or mouse", 0, 0, "computer"], ["printer", "Printer", 0, 0, "scanner"],
      ["audio", "Headphones or speaker", 0, 0, "earbuds airpods"], ["camera", "Digital camera", 0, 0, "gopro photo"], ["cable", "Charging or video cable", 0, 0, "usb hdmi cord fil"], ["bank", "Power bank", 7, 0, "battery charger"], ["router", "Wi-Fi router", 0, 50, "modem mesh"],
      ["tv", "TV", 5, 0, "television"], ["console", "Game console", 0, 50, "playstation xbox nintendo switch controller manette"], ["media", "Video game disc, movie or vinyl record", 0, 0, "dvd blu-ray cd lp film disque"], ["cards", "Trading cards", 0, 0, "pokemon hockey baseball magic sports"], ["toys", "Toys or board games", 0, 0, "lego doll puzzle"]]],
    ["Home and tools", [
      ["plastic", "Plastic kitchen or household item", 6.5, 50, "container storage"], ["pots", "Stainless steel or aluminum cookware", 6.5, 25, "pan pot frying"], ["cutlery", "Forks, knives and spoons", 11, 25, "flatware silverware utensils ustensiles"], ["knife", "Kitchen knife", 7, 25, "chef"],
      ["mug", "Ceramic mugs or dishes", 7, 0, "plates bowls cup"], ["glass", "Drinking glasses", 0, 0, "wine cup"], ["bottle", "Insulated bottle or tumbler", 7.5, 0, "stanley yeti thermos gourde"], ["coffee", "Coffee maker", 9, 0, "espresso keurig"],
      ["fryer", "Air fryer or toaster oven", 8, 25, "cooker"], ["blender", "Blender or food processor", 0, 0, "mixer robot"], ["vacuum", "Vacuum cleaner", 8, 0, "dyson"], ["lamp", "Table or floor lamp", 7, 0, "light"], ["candle", "Candle", 5.5, 0, ""],
      ["bedding", "Sheets or bedding", 18, 0, "duvet cover pillowcase"], ["towels", "Towels", 17, 0, "bath"], ["curtains", "Curtains (synthetic)", 18, 0, "drapes blinds"], ["frame", "Wood picture frame", 6, 0, "photo"],
      ["woodf", "Wood furniture (not kitchen or upholstered)", 9.5, 50, "table desk shelf dresser bureau"], ["metalf", "Metal furniture", 8, 50, "shelf desk"], ["hand", "Screwdriver or wrench", 7, 0, "hand tool socket set outil"], ["saw", "Power saw, sander or grinder", 0, 25, "tool"], ["drill", "Power drill", 0, 0, "tool dewalt milwaukee"]]],
    ["Books, sports and more", [
      ["book", "Printed book", 0, 0, "novel textbook manga roman"], ["notebook", "Notebook or planner", 0, 50, "journal"], ["poster", "Poster or art print", 0, 50, "picture"], ["gym", "Exercise equipment", 0, 50, "weights dumbbell fitness"],
      ["golf", "Golf clubs or balls", 0, 0, ""], ["stick", "Hockey stick", 0, 50, ""], ["tent", "Tent", 18, 0, "camping"], ["sleep", "Sleeping bag", 15.5, 0, "camping"], ["rod", "Fishing rod", 6.5, 50, ""], ["guitar", "Guitar", 6, 0, "music instrument"],
      ["stroller", "Baby stroller", 8, 0, "carriage"], ["leash", "Pet collar, leash or harness", 7, 0, "dog cat chien chat"], ["carpart", "Car part", 6, 0, "auto brake filter"]]],
  ];
  const BY = Object.fromEntries(ITEMS.flatMap(([, l]) => l).map(([id, name, d, s]) => [id, { name, d, s }]));
  // [federal or harmonized %, provincial %, provincial tax name]
  const TAX = { AB: [5, 0], BC: [5, 7, "PST"], MB: [5, 7, "PST"], NB: [15, 0], NL: [15, 0], NS: [14, 0], NT: [5, 0], NU: [5, 0], ON: [13, 0], PE: [15, 0], QC: [5, 9.975, "QST"], SK: [5, 6, "PST"], YT: [5, 0] };
  const PROV = { AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador", NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island", QC: "Quebec", SK: "Saskatchewan", YT: "Yukon" };
  const SHIP = { post: "Canada Post (USPS)", upsStd: "UPS Standard (ground)", upsExp: "UPS express", fedexG: "FedEx Ground", fedexE: "FedEx express", dhl: "DHL Express" };
  // Entry fees by value: [up to, fee]; then so much for each further $1,000.
  const UPS = { t: [[20, 0], [40, 7], [60, 20.85], [100, 24.85], [150, 33.2], [200, 37.9], [350, 74.2], [500, 82.55], [750, 98.35], [1000, 111.15], [1600, 131.15], [2500, 149.2]], more: 10.3 };
  const FEDEX = {
    2026: { t: [[40, 0], [60, 17.25], [100, 21.25], [150, 27.5], [200, 32.25], [500, 54], [1000, 62], [1600, 71], [3300, 82]], more: 7.5 },
    2027: { t: [[40, 0], [60, 19], [100, 23.4], [150, 30.3], [200, 35.5], [500, 59.5], [1000, 68.3], [1600, 78.2], [3300, 90.3]], more: 8.25 } };
  const step = ({ t, more }, v) => { const hit = t.find(([to]) => v <= to), top = t[t.length - 1]; return hit ? hit[1] : top[1] + Math.ceil((v - top[0]) / 1000) * more; };
  const cents = (n) => Math.round((n + 1e-9) * 100) / 100;

  /** What the carrier adds for clearing the parcel and paying customs for you. owed: duty + surtax + tax; date "YYYY-MM-DD". */
  function fee(ship, value, owed, date) {
    const paid = (pct, min) => (owed > 0 ? Math.max(min, owed * pct / 100) : 0), fedex = date >= "2027-01-04";
    if (ship === "post") return owed > 0 ? 9.95 : 0;
    if (ship === "upsStd") return step(UPS, value) + paid(3.7, 7.75);
    if (ship === "upsExp") return paid(3.7, 12);
    if (ship === "fedexG") return step(FEDEX[fedex ? 2027 : 2026], value) + paid(fedex ? 3.25 : 3.1, 12);
    if (ship === "fedexE") return paid(fedex ? 3.25 : 3.1, 12);
    return date >= "2027-01-01" ? paid(3, 18.5) : paid(2.75, 18);
  }
  /** One parcel. lines: [{ value, made, duty, surtax, book }], value in CAD without shipping; made: "us", "na" (Canada or Mexico) or "other";
      duty, surtax: % for that item. The free limits look at the whole parcel, the rates at each item. */
  function order({ lines, ship, province, date }) {
    const mail = ship === "post", [fed, prov, provName] = TAX[province], value = cents(lines.reduce((a, l) => a + l.value, 0));
    const dutyFree = value <= (mail ? 20 : 150), underTax = value <= (mail ? 20 : 40), sum = { duty: 0, surtax: 0, gst: 0, pst: 0 };
    const each = lines.map((l) => {
      const duty = l.made === "other" && !dutyFree ? cents(l.value * l.duty / 100) : 0;
      const surtax = l.made === "us" ? cents(l.value * l.surtax / 100) : 0;      // charged at any value, even under the free limits
      const base = underTax && !l.book ? 0 : l.value + duty + surtax;
      const gst = cents(base * (l.book ? 5 : fed) / 100), pst = l.book ? 0 : cents(base * prov / 100);   // books: no provincial part
      sum.duty += duty; sum.surtax += surtax; sum.gst += gst; sum.pst += pst;
      return { value: l.value, duty, surtax, tax: cents(gst + pst), all: cents(l.value + duty + surtax + gst + pst) };
    });
    Object.keys(sum).forEach((k) => { sum[k] = cents(sum[k]); });
    const books = lines.every((l) => l.book), owed = cents(sum.duty + sum.surtax + sum.gst + sum.pst), carrier = cents(fee(ship, value, owed, date));
    return { ...sum, each, value, fedRate: books ? 5 : fed, provRate: prov, provName, owed, fee: carrier, door: cents(owed + carrier), total: cents(value + owed + carrier), dutyFree, taxFree: underTax && !lines.some((l) => l.book) };
  }
  const cost = ({ value, made, ship, province, duty, surtax, book, date }) => order({ lines: [{ value, made, duty, surtax, book }], ship, province, date });
  /** Sales tax a Canadian store would charge on the same things, in % (books pay 5% only). */
  function storeTax(lines, province) {
    const [fed, prov] = TAX[province], all = lines.reduce((a, l) => a + l.value, 0);
    return lines.reduce((a, l) => a + l.value * (l.book ? 5 : fed + prov), 0) / all;
  }
  /** Bought from a store that sells in Canada (ships from here, or duty included): sales tax only, also on its shipping price. */
  function inCanada(lines, province, shipping = 0) {
    const value = cents(lines.reduce((a, l) => a + l.value, 0)), tax = cents((value + shipping) * storeTax(lines, province) / 100);
    return { value, tax, total: cents(value + shipping + tax) };
  }
  window.PackageCost = { cost, order, storeTax, inCanada, fee, ITEMS, BY, TAX, SHIP };

  const form = document.getElementById("pkgForm");
  if (!form) return;
  const t = window.NRt || ((s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k]) : s));
  const LOC = window.NR_LOCALE || "en-CA", FR = LOC === "fr-CA", $ = (id) => document.getElementById(id);
  const money = (n) => n.toLocaleString(LOC, { style: "currency", currency: "CAD" });
  const pct = (n) => (n / 100).toLocaleString(LOC, { style: "percent", maximumFractionDigits: 3 });
  const num = (v) => { const n = window.NRnum(v); return isNaN(n) ? null : n; };
  // Rates are small numbers with any count of decimals: a comma or a dot is always the decimal ("1.4395", "1,4395").
  const rateOf = (s) => { const v = s.replace(/[^\d.,\-−]/g, "").replace("−", "-").replace(",", "."); return /\d/.test(v) ? Number(v) : null; };
  const dec = (s) => String(s).replace(/[.,]/, FR ? "," : ".");
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const KEEP = "nr-pkg2", MAX = 8, FIELDS = ["currency", "rate", "shipCost", "ship", "province", "cardFee", "local"], OWN = t("Something else (enter the rates)");
  const LIST = ITEMS.flatMap(([g, l]) => l.map(([id, name, , , words]) => ({ id, name: t(name), group: t(g), find: plain([t(name), name, words].join(" ")) })));

  Object.entries(PROV).sort((a, b) => t(a[1]).localeCompare(t(b[1]), LOC)).forEach(([c, n]) => $("province").add(new Option(t(n), c)));
  Object.entries(SHIP).forEach(([k, n]) => $("ship").add(new Option(t(n), k)));

  // ---------- the items of the order ----------
  let made = 0;
  const who = () => form.querySelector("[name=who]:checked").value, setWho = (v) => { form.querySelector(`[name=who][value="${v}"]`).checked = true; };
  function addLine(from = {}) {
    const box = $("lineTpl").content.firstElementChild.cloneNode(true), f = (n) => box.querySelector(`[data-f="${n}"]`), key = "pk" + ++made;
    box.item = "";
    const input = f("item"), list = f("list");
    list.id = key; input.setAttribute("aria-controls", key);
    const setItem = (id) => { box.item = id; input.value = id === "own" ? OWN : BY[id] ? t(BY[id].name) : ""; f("own").hidden = id !== "own"; };
    let on = -1;
    const opts = () => [...list.querySelectorAll("[role=option]")];
    const mark = (i) => { const o = opts(); on = o.length ? (i + o.length) % o.length : -1; o.forEach((x, k) => x.setAttribute("aria-selected", k === on)); if (o[on]) { input.setAttribute("aria-activedescendant", o[on].id); o[on].scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant"); };
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); on = -1; };
    const open = (q) => {
      const words = plain(q).split(/\s+/).filter(Boolean), hits = LIST.filter((i) => words.every((w) => i.find.includes(w)));
      list.textContent = "";
      let group = "";
      const add = (id, name) => { const li = document.createElement("li"); li.setAttribute("role", "option"); li.id = key + "-" + id; li.dataset.id = id; li.textContent = name; list.append(li); };
      hits.forEach((i) => {
        if (i.group !== group) { group = i.group; const h = document.createElement("li"); h.className = "pk-group"; h.setAttribute("role", "presentation"); h.textContent = group; list.append(h); }
        add(i.id, i.name);
      });
      if (!hits.length) { const h = document.createElement("li"); h.className = "pk-group"; h.setAttribute("role", "presentation"); h.textContent = t("Not in our list. Try another word, or:"); list.append(h); }
      add("own", OWN);
      list.hidden = false; list.scrollTop = 0; input.setAttribute("aria-expanded", "true");
      mark(words.length ? 0 : -1);
    };
    const pick = (id) => { setItem(id); close(); render(); };
    input.addEventListener("focus", () => { input.select(); open(""); });
    input.addEventListener("click", () => { if (list.hidden) open(""); });
    input.addEventListener("input", (e) => { e.stopPropagation(); open(input.value); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) open(""); mark(on < 0 ? (e.key === "ArrowDown" ? 0 : -1) : on + (e.key === "ArrowDown" ? 1 : -1)); }
      else if (e.key === "Enter") { e.preventDefault(); if (!list.hidden && opts()[on]) pick(opts()[on].dataset.id); }
      else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); setItem(box.item); close(); }
    });
    input.addEventListener("blur", () => { setItem(box.item); close(); });
    list.addEventListener("mousedown", (e) => e.preventDefault());   // keep the focus, so blur doesn't close the list first
    list.addEventListener("click", (e) => { const o = e.target.closest("[role=option]"); if (o) { pick(o.dataset.id); if (!f("price").value) f("price").focus(); } });
    f("remove").addEventListener("click", () => { const near = box.nextElementSibling || box.previousElementSibling; box.remove(); render(); near?.querySelector("[data-f=price]").focus(); });
    setItem(from.item || "");
    ["price", "made", "ownDuty", "ownSurtax"].forEach((n) => { if (from[n] != null && from[n] !== "") f(n).value = from[n]; });
    $("lines").append(box);
    return box;
  }
  const boxes = () => [...$("lines").children];
  const read = (box) => { const v = (n) => box.querySelector(`[data-f="${n}"]`).value; return { item: box.item, made: v("made"), price: v("price"), ownDuty: v("ownDuty"), ownSurtax: v("ownSurtax") }; };

  let kept = {};
  try { kept = JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch (e) { /* private mode */ }
  try { $("province").value = localStorage.getItem("te-province") || "ON"; } catch (e) { $("province").value = "ON"; }
  if (!$("province").value) $("province").value = "ON";
  $("rate").value = dec($("rate").defaultValue);
  FIELDS.forEach((id) => { if (kept[id] != null) $(id).value = kept[id]; });
  if (kept.who === "store") setWho("store");
  let asked = !!kept.asked;   // answered by the visitor: the currency no longer changes it
  (kept.lines?.length ? kept.lines.slice(0, MAX) : [{}]).forEach(addLine);

  // Today's US dollar from the Bank of Canada, unless the visitor typed a rate. Without an answer the usual rate stays.
  let own = !!kept.ownRate, asOf = "";
  const showRate = () => { $("rateNote").textContent = own || !asOf ? t("in Canadian dollars") : t("Bank of Canada, {date}", { date: new Date(asOf + "T12:00").toLocaleDateString(LOC, { month: "short", day: "numeric" }) }); };
  fetch("https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=1", { credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => r.json()).then((j) => {
    const o = j.observations[0], v = Number(o.FXUSDCAD.v);
    if (own || !(v > 1 && v < 2) || !/^\d{4}-\d\d-\d\d$/.test(o.d)) return;
    asOf = o.d; $("rate").value = dec(v); showRate(); render();
  }).catch(() => { /* offline or blocked: the usual rate stays */ });

  // ---------- the answer ----------
  const row = (a, b, c = "", dot = "") => `<dt class="${c}">${dot ? `<i class="pk-dot ${dot}"></i>` : ""}${a}</dt><dd class="${c}">${b}</dd>`;
  function render() {
    const all = boxes(), raw = all.map(read), usd = $("currency").value === "USD";
    try {
      localStorage.setItem("te-province", $("province").value);
      sessionStorage.setItem(KEEP, JSON.stringify({ ...Object.fromEntries(FIELDS.map((f) => [f, $(f).value])), lines: raw, ownRate: own, who: who(), asked }));
    } catch (e) { /* private mode */ }
    all.forEach((b) => { b.querySelector("[data-f=remove]").hidden = all.length < 2; });
    $("addLine").hidden = all.length >= MAX;
    const store = who() === "store";
    $("rateBox").hidden = $("cardBox").hidden = !usd;
    $("shipBox").hidden = $("waysBox").hidden = $("localBox").hidden = store;
    const rate = usd ? rateOf($("rate").value) : 1, extra = num($("shipCost").value) ?? 0, local = num($("local").value);
    // Lines that are still blank are left out; half-filled ones are named.
    const used = raw.map((l) => ({ ...l, p: num(l.price), od: l.item === "own" ? rateOf(l.ownDuty) ?? (l.made === "other" ? NaN : 0) : 0 })).filter((l) => l.item || l.p != null);
    const full = used.filter((l) => l.item && l.p > 0), noItem = used.some((l) => !l.item), total = full.reduce((a, l) => a + l.p, 0) * rate;
    const bad = used.some((l) => l.p < 0 || l.od < 0) || extra < 0 || local < 0 ? t("Enter amounts without a minus sign.")
      : full.length && usd && !(rate >= 1 && rate <= 2) ? t("Check the exchange rate. It should be the price of one US dollar in Canadian dollars, like {rate}.", { rate: (1.4).toLocaleString(LOC, { minimumFractionDigits: 2 }) })
      : full.some((l) => !(l.od <= 100)) ? t("Check the duty rate. Enter a percentage, like 6.5.") : total > 20000 ? t("This tool is for personal parcels up to $20,000.") : "";
    const ready = used.length > 0 && full.length === used.length && !bad;
    $("pkgWarn").hidden = !bad; $("pkgWarn").textContent = bad;
    $("answer").hidden = $("peek").hidden = !ready;
    $("examples").hidden = used.length > 0;
    const head = $("headline");
    if (!ready) {
      head.className = "headline empty";
      head.innerHTML = `<span class="label">${t(bad ? "Check your numbers to see your estimate" : noItem ? "Choose what you're buying" : used.length ? "Enter the price of each item" : "Add an item to see the real cost")}</span>`;
      return;
    }
    const now = new Date(), date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const lines = full.map((l) => ({ value: cents(l.p * rate), made: l.made, duty: l.item === "own" ? l.od : BY[l.item].d, surtax: l.item === "own" ? +l.ownSurtax : BY[l.item].s, book: l.item === "book" }));
    const q = { lines, ship: $("ship").value, province: $("province").value, date }, r = order(q), one = lines.length === 1 ? lines[0] : null, courier = q.ship !== "post";
    const shipping = cents(extra * rate), card = usd ? cents((r.value + shipping) * $("cardFee").value / 100) : 0, sold = inCanada(lines, q.province, shipping), door = store ? 0 : r.door;
    const final = cents((store ? sold.total : r.total + shipping) + card);
    head.className = "headline" + (door ? " owing" : " refund");
    head.innerHTML = `<span class="label">${t(door ? "On top of the price, expect to pay about" : "Nothing more to pay at the door")}</span><span class="amount">${money(door)}</span>`
      + `<span class="label">${t("{total} in all", { total: money(final) })}</span>`;
    $("peek").textContent = t("About {amount} extra. See why", { amount: money(store ? sold.tax : door) });

    // Where the money goes: one bar, and the same colours beside the lines under it.
    const parts = (store ? [["p0", r.value], ["p3", sold.tax], ["p5", cents(shipping + card)]] : [["p0", r.value], ["p1", r.duty], ["p2", r.surtax], ["p3", cents(r.gst + r.pst)], ["p4", r.fee], ["p5", cents(shipping + card)]]).filter(([, n]) => n > 0);
    $("bar").innerHTML = parts.map(([c, n]) => `<i class="${c}" style="flex-grow:${n}"></i>`).join("");
    const books = lines.some((l) => l.book), hst = r.fedRate > 5, mixed = hst && books, why = (n) => ` <small>${t("free up to {amount}", { amount: money(n).replace(/[.,]00/, "") })}</small>`;
    const dutiable = lines.some((l) => l.made === "other" && l.duty);
    $("breakdown").innerHTML = row(t(usd ? "Price in Canadian dollars" : "Price"), money(r.value), "", "p0")
      + (store ? row(t("Sales tax, paid at checkout"), money(sold.tax), "", "p3") : row(t("Customs duty") + (r.duty && one ? ` <small>${pct(one.duty)}</small>` : dutiable && r.dutyFree ? why(courier ? 150 : 20) : ""), money(r.duty), "", "p1")
      + (r.surtax ? row(t("Counter-tariff on US-made goods") + (one ? ` <small>${pct(one.surtax)}</small>` : ""), money(r.surtax), "", "p2") : "")
      + row(t(hst ? "HST" : "GST") + (r.taxFree ? why(courier ? 40 : 20) : mixed ? "" : ` <small>${pct(r.fedRate)}</small>`), money(r.gst), "", "p3")
      + (r.pst ? row(t(r.provName) + ` <small>${pct(r.provRate)}</small>`, money(r.pst), "", "p3") : "")
      + row(t("Carrier's customs fee, before tax"), money(r.fee), "", "p4"))
      + (shipping ? row(t("Shipping"), money(shipping), "", "p5") : "")
      + (card ? row(t("Your card's foreign fee") + ` <small>${pct(+$("cardFee").value)}</small>`, money(card), "", "p5") : "")
      + row(t("Total cost of the order"), money(final), "total");
    $("eachBox").hidden = !!one || store;
    $("each").innerHTML = one ? "" : full.map((l, i) => row(l.item === "own" ? t("Something else") : t(BY[l.item].name), money(r.each[i].all))).join("");

    // Same things from a store in Canada?
    const near = $("verdict");
    near.hidden = store || !(local > 0);
    if (!near.hidden) {
      const here = cents(local * (1 + storeTax(lines, q.province) / 100)), gap = cents(final - here);
      near.className = "pk-verdict " + (gap > 0 ? "stay" : "go");
      near.innerHTML = `<b>${gap > 0 ? t("Buying in Canada is {amount} cheaper", { amount: money(gap) }) : gap < 0 ? t("The US order is {amount} cheaper", { amount: money(-gap) }) : t("Both cost the same")}</b><span>${t("{here} here with tax, {us} from the US.", { here: money(here), us: money(final) })}</span>`;
    }

    const ways = Object.keys(SHIP).map((k) => [k, order({ ...q, ship: k }).door]).sort((a, b) => a[1] - b[1]), top = ways[ways.length - 1][1], low = ways[0][1];
    const had = document.activeElement?.dataset?.ship;
    $("ways").innerHTML = ways.map(([k, n]) => `<button type="button" data-ship="${k}" aria-pressed="${k === q.ship}"><span>${t(SHIP[k])}${n === low && low < top ? ` <em>${t("lowest")}</em>` : ""}</span><b>${money(n)}</b><i style="width:${top ? n / top * 100 : 0}%"></i></button>`).join("");
    if (had) $("ways").querySelector(`[data-ship="${had}"]`)?.focus({ preventScroll: true });

    const say = [], li = (s) => say.push(`<li>${s}</li>`), over = (n) => r.value > n && r.value <= n * 1.35;
    if (store) {
      li(t("<b>Check before you pay.</b> The store's shipping page or checkout should say that it ships from Canada, or that duties are included."));
      if (r.door > sold.tax) li(t("<b>If duty isn't included,</b> expect about {amount} more when it arrives.", { amount: money(cents(r.door - sold.tax)) }));
    } else {
    if (r.surtax) li(t("<b>The counter-tariff adds {amount}.</b> Canada charges it on some goods made in the US, whatever the price of the order. The same item made in another country wouldn't pay it.", { amount: money(r.surtax) }));
    if (one && one.made === "other" && one.surtax) { const us = order({ ...q, lines: [{ ...one, made: "us" }] }); li(t("<b>Check the label.</b> If it says Made in USA, a {rate} counter-tariff applies and you'd pay about {amount} instead.", { rate: pct(one.surtax), amount: money(us.door) })); }
    if (r.duty && courier && over(150)) li(t("<b>You're {gap} over the duty-free limit.</b> By courier, an order of $150 or less in Canadian dollars pays no duty. Here the duty is {amount}.", { gap: money(cents(r.value - 150)), amount: money(r.duty) }));
    if (courier && over(40) && !books) li(t("<b>You're {gap} over the tax-free limit.</b> By courier, an order of $40 or less in Canadian dollars pays no sales tax.", { gap: money(cents(r.value - 40)) }));
    if (r.duty && !courier && r.value <= 150) li(t("<b>A courier would skip the duty.</b> By mail, duty starts above $20. By courier from the US, it starts above $150."));
    if (r.fee > r.owed && r.fee) li(t("<b>Most of this is the carrier's fee.</b> You can avoid it by clearing the parcel yourself at a CBSA office, or by choosing a store that includes duties and taxes in its price."));
    if (q.ship === "upsStd" && r.fee) li(t("<b>Pay UPS online before delivery.</b> Paying at the door adds $7."));
    if (r.provName && r.pst) li(t("<b>{tax} isn't always collected at the border.</b> If it isn't, your province still expects you to pay it.", { tax: t(r.provName) }));
    }
    $("advice").innerHTML = say.slice(0, 3).join(""); $("advice").hidden = !say.length;
  }

  const EX = { shoes: { item: "shoes", price: "120" }, hoodie: { item: "hoodie", made: "us", price: "70" }, skin: { item: "skin", price: "25" } };
  $("examples").addEventListener("click", (e) => { const x = EX[e.target.closest("button")?.dataset.ex]; if (x) { $("lines").textContent = ""; addLine(x); render(); } });
  $("addLine").addEventListener("click", () => { const b = addLine(); render(); b.querySelector("[data-f=item]").focus(); });
  $("ways").addEventListener("click", (e) => { const b = e.target.closest("[data-ship]"); if (b) { b.focus(); $("ship").value = b.dataset.ship; render(); } });
  $("rate").addEventListener("input", () => { own = true; showRate(); });
  $("peek").addEventListener("click", () => document.querySelector(".result").scrollIntoView({ behavior: "instant", block: "start" }));
  form.addEventListener("change", (e) => {
    if (e.target.name === "who") asked = true;
    else if (e.target.id === "currency" && !asked) setWho($("currency").value === "CAD" ? "store" : "us");   // a store with Canadian prices usually sells here
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", render);
  form.addEventListener("change", render);
  showRate();
  render();
  window.addEventListener("pageshow", render);
})();
