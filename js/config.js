/* Clickjacking guard: this site must never run inside another site's frame
   (GitHub Pages can't send the frame-ancestors header, so break out instead). */
if (window.top !== window.self) {
  try { window.top.location.replace(window.location.href); } catch { document.documentElement.style.display = "none"; }
}

/* Public settings. The publishable key is designed to be public (it only allows what the
   database security rules allow). NEVER put the secret key in any file under this folder. */
window.TE_CONFIG = {
  supabaseUrl: "https://thfpjbhuokhqqlrzpvhs.supabase.co",
  supabaseKey: "sb_publishable_6pS8-rOCmbrs6CwdmM9W8Q_OqnTKcQ1",
  taxYear: 2026,
  // Nothing can be bought while this is true. The owner's switch on the admin page sets it for every visitor (js/sale.js reads
  // site_status); writing true here forces it on whatever the switch says.
  salesPaused: false,
  // Public business address and phone (Quebec and BC want them shown before a sale; anti-spam law wants the address in
  // reminder emails). Empty = the site says "Ottawa, Ontario" and the reminder sign-up stays hidden.
  // Put the same address in the Supabase secret MAILING_ADDRESS.
  seller: { address: "", phone: "" },
  // Cloudflare Turnstile SITE key (public by design). The SECRET key lives only in Supabase Auth settings.
  turnstileSiteKey: "0x4AAAAAAG5pDUq0VJ9D9fOC",
  // Stripe Payment Links (public URLs, safe to publish). Test-mode links start with buy.stripe.com/test_.
  // LIVE Stripe links since 2026-12-21 (test links are in PLAN.md).
  stripeLinks: {
    pro: "https://buy.stripe.com/8x200jacN7bl5OQbmWcIE00",
    budget: "https://buy.stripe.com/8x2fZh0Cd7bl6SU76GcIE02", // Budget Planner $4.99, lifetime
    freelance: "https://buy.stripe.com/9B68wP5WxdzJ3GI3UucIE07", // Freelancer Kit $14.99, one tax year (2026 + 2027 if bought by April 30, 2027)
    pro_kit: "https://buy.stripe.com/28E5kD84F3Z9b9aez8cIE08", // Pro + Freelancer Kit $19.99
    // Pro codes for family and friends (gift-codes.html): 1, 2, 3 or 5 codes. No promotion codes on these links.
    codes1: "https://buy.stripe.com/8x2dR9gBb0MX3GI8aKcIE03",
    codes2: "https://buy.stripe.com/9B6eVd0Cd1R10uw2QqcIE04",
    codes3: "https://buy.stripe.com/bJe4gzgBb53db9a0IicIE05",
    codes5: "https://buy.stripe.com/8x2aEX3Op0MXgtufDccIE06",
  },
};

// The calculator forms update live; pressing Enter must never submit them (it would put the numbers in the URL).
document.addEventListener("submit", (e) => { if (e.target.id === "form") e.preventDefault(); });

document.addEventListener("DOMContentLoaded", () => {
  const s = window.TE_CONFIG.seller;
  if (s.address) document.querySelectorAll("[data-seller]").forEach((el) => { el.textContent = [s.address, s.phone].filter(Boolean).join(", "); });
});
