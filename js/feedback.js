/* Feedback button on every public page. The message goes to the support bot (supabase/functions/support), which saves it,
   may show a matching help text and confirms by email if an address was given. If the bot can't be reached, the note is
   saved straight to the feedback table. Only the owner can read them, on the admin page. No tracking, email is optional. */
(function () {
  "use strict";
  // Injected by ui.js, so it can run before config.js: wait until the page's own scripts have run.
  if (document.readyState === "loading") return document.addEventListener("DOMContentLoaded", init);
  init();
  function init() {
  const C = window.TE_CONFIG;
  if (!C || window.NRCalm || document.getElementById("nr-fb")) return;
  const t = window.NRt || ((s) => s);
  const fr = (window.NR_LANG || "") === "fr" || /^\/fr(\/|$)/.test(location.pathname);

  const btn = document.createElement("button");
  btn.type = "button"; btn.id = "nr-fb"; btn.className = "fb-btn";
  btn.innerHTML = (window.UI?.svg("chat") || "") + "<span></span>";   // phones show only the icon
  btn.lastChild.textContent = t("Feedback"); btn.setAttribute("aria-label", t("Feedback"));
  const box = document.createElement("div");
  box.className = "fb-box"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", t("Send feedback"));
  box.innerHTML = `
    <form class="fb-form">
      <div class="fb-head"><b>${t("Tell us what you think")}</b><button type="button" class="fb-x" aria-label="${t("Close")}">×</button></div>
      <p class="muted small">${t("A bug, an idea, something confusing: it all helps. Only the owner reads these.")}</p>
      <label>${t("Your feedback")}<textarea name="m" rows="4" maxlength="2000" required></textarea></label>
      <label>${t("Email (optional, if you'd like a reply)")}<input name="e" type="email" maxlength="200" autocomplete="email"></label>
      <input name="w" class="fb-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="btn primary" type="submit">${t("Send")}</button>
      <p class="fb-msg muted small" role="status"></p>
    </form>`;
  document.body.append(btn, box);
  const form = box.querySelector("form"), msg = box.querySelector(".fb-msg");
  const open = (on) => { box.hidden = !on; btn.setAttribute("aria-expanded", on); if (on) form.m.focus(); };
  btn.addEventListener("click", () => open(box.hidden));
  box.querySelector(".fb-x").addEventListener("click", () => open(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden) open(false); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const m = form.m.value.trim();
    if (form.w.value || m.length < 3) return open(false);   // bots fill the hidden field
    const send = form.querySelector('button[type="submit"]');
    send.disabled = true; msg.textContent = t("Sending…");
    try {
      const note = JSON.stringify({ message: m.slice(0, 2000), email: form.e.value.trim().slice(0, 200) || null,
        page: (location.pathname || "/").slice(0, 120), lang: fr ? "fr" : "en" });
      const post = (path, extra) => fetch(C.supabaseUrl + path, { method: "POST", body: note,
        headers: { apikey: C.supabaseKey, "Content-Type": "application/json", ...extra } });   // the function only accepts these two headers
      const bot = await post("/functions/v1/support").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!bot) { const r = await post("/rest/v1/feedback", { Prefer: "return=minimal" }); if (!r.ok) throw new Error(r.status); }
      form.reset();
      msg.textContent = t("Thanks! Your feedback was sent.") + (bot?.emailed ? " " + t("We've emailed you a confirmation.") : "");
      if (bot?.help) {   // a matching answer: leave it on screen
        const a = Object.assign(document.createElement("a"), { href: /^[\w-]+\.html$/.test(bot.help.page) ? bot.help.page : "index.html", textContent: t("Open the page") });
        const p = document.createElement("span");
        p.className = "fb-help"; p.append(Object.assign(document.createElement("b"), { textContent: t("This may help right now:") }), " " + bot.help.text + " ", a);
        msg.append(p);
      } else setTimeout(() => { open(false); msg.textContent = ""; }, 2500);
    } catch (err) {
      msg.textContent = t("Couldn't send right now. Please try again in a minute.");
    } finally { send.disabled = false; }
  });
  }
})();
