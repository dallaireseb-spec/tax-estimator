/* Unsubscribe page: ?t=<token> from a reminder email switches that person's reminders off (no sign-in needed). */
(function () {
  "use strict";
  const t = window.NRt || ((s) => s);
  const C = window.TE_CONFIG;
  const el = document.getElementById("unsubMsg");
  const token = new URLSearchParams(location.search).get("t") || "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) { el.textContent = t("This unsubscribe link isn't complete. Turn reminders off on your account page instead."); return; }
  fetch(C.supabaseUrl + "/rest/v1/rpc/unsubscribe_reminders", {
    method: "POST",
    headers: { apikey: C.supabaseKey, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token }),
  }).then((r) => r.ok ? r.json() : Promise.reject(r.status))
    .then((ok) => { el.textContent = ok ? t("Done. You won't get any more reminder emails.") : t("These reminders were already off."); })
    .catch(() => { el.textContent = t("Something went wrong. Please try again, or turn reminders off on your account page."); });
})();
