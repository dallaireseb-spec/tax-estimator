/* Installable app: registers /sw.js (offline copy of the site) and shows "Install the app" in the footer and on the
   Account page. Loaded by ui.js on every public page. theme.js catches the browser's install event early (NRInstall). */
(function () {
  "use strict";
  const t = window.NRt || ((s) => s);
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if ("serviceWorker" in navigator && (!local || /[?&]sw\b/.test(location.search))) {
    const reg = () => navigator.serviceWorker.register("/sw.js").catch(() => { /* private mode: the site works without it */ });
    if (document.readyState === "complete") reg(); else window.addEventListener("load", reg);
  }

  const installed = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const buttons = [];
  const refresh = () => {
    const on = !installed() && (ios || !!window.NRInstall);
    buttons.forEach((b) => { b.hidden = !on; });
    const card = document.getElementById("appCard");
    if (card) card.hidden = !on;
  };
  function steps() {   // iPhone and iPad: Apple only allows installing from the Share menu
    if (document.querySelector(".app-steps")) return;
    const d = document.createElement("dialog");
    d.className = "app-steps";
    d.setAttribute("aria-label", t("Install the app"));
    const h = document.createElement("h2"); h.textContent = t("Install the app");
    const ol = document.createElement("ol");
    [t("Tap the Share button in your browser."), t("Choose \"Add to Home Screen\"."), t("Tap Add.")].forEach((s) => {
      const li = document.createElement("li"); li.textContent = s; ol.append(li);
    });
    const p = document.createElement("p"); p.className = "muted small";
    p.textContent = t("The app keeps its own sign-in, so sign in once more inside it. It counts as one of your devices.");
    const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = t("Got it");
    b.addEventListener("click", () => d.close());
    d.addEventListener("close", () => d.remove());
    d.append(h, ol, p, b); document.body.append(d); d.showModal();
  }
  async function install() {
    const p = window.NRInstall;
    if (!p) { if (ios) steps(); return; }
    window.NRInstall = null;   // each prompt can be used once
    await p.prompt();
    refresh();
  }
  function ready() {
    const nav = document.querySelector(".footer nav");
    if (nav) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "foot-install"; b.textContent = t("Install the app");
      nav.append(b); buttons.push(b);
    }
    const c = document.getElementById("appGo");
    if (c) buttons.push(c);
    buttons.forEach((b) => b.addEventListener("click", install));
    window.addEventListener("nr:install", refresh);
    window.addEventListener("appinstalled", () => { window.NRInstall = null; refresh(); });
    refresh();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();
})();
