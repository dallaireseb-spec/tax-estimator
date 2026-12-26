/*
 * Bot check (Cloudflare Turnstile) for sign-in, sign-up and password reset on account.html.
 * Most people never see a puzzle: Turnstile decides in the background. Supabase Auth checks the token
 * (Authentication → Bot and Abuse Protection → Turnstile + secret key), so a bot can't skip it by calling the API.
 * Off until TE_CONFIG.turnstileSiteKey is set. On localhost it uses Cloudflare's always-pass test key.
 *
 * NRCaptcha.token() → Promise<string|undefined>   NRCaptcha.reset() after every attempt (tokens are single-use).
 */
window.NRCaptcha = (function () {
  "use strict";
  const C = window.TE_CONFIG;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const key = local ? "1x00000000000000000000AA" : C.turnstileSiteKey;
  const box = document.getElementById("captcha");
  if (!key || !box) return { token: async () => undefined, reset() {} };

  let widget = null, current = null, waiting = [];
  const give = (t) => { current = t; waiting.splice(0).forEach((w) => w(t)); };

  window.nrTurnstileLoad = function () {
    widget = window.turnstile.render(box, {
      sitekey: key,
      theme: "light",
      size: box.clientWidth && box.clientWidth < 300 ? "compact" : "flexible",   // flexible is never narrower than 300px
      callback: give,
      "expired-callback": () => { current = null; },
      "error-callback": () => { current = null; },
    });
  };
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=nrTurnstileLoad";
  s.async = true;
  document.head.appendChild(s);

  return {
    // Wait up to 20 s for the check to finish.
    token() {
      if (current) return Promise.resolve(current);
      return new Promise((ok) => {
        waiting.push(ok);
        setTimeout(() => ok(current || ""), 20000);
      });
    },
    reset() { current = null; if (widget !== null) window.turnstile?.reset(widget); },
  };
})();
