/* Web tools sold on their own (public info only): Budget Planner $4.99 lifetime, free with Pro; Freelancer Kit $14.99 a tax year, not in Pro.
   The Excel file sits in the PRIVATE Supabase storage bucket "sheets" (folder budget/); only owners can download it.
   Database rules: supabase/sheets.sql, sheet-data.sql, sheets-pro.sql. Checkout link: TE_CONFIG.stripeLinks.budget. */
window.NR_SHEETS = (function () {
  "use strict";
  const SHEETS = { budget: { name: "Canadian Budget Planner", files: ["NorthRefund_Budget_Planner.xlsx"] } };
  const PRODUCTS = [{ id: "budget", name: "Canadian Budget Planner", price: 4.99, tool: "budget.html", img: "budget", sheets: ["budget"] },
    { id: "freelance", name: "Freelancer Kit", price: 14.99, tool: "freelance.html", sheets: ["freelance"] }];
  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  return { SHEETS, PRODUCTS, byId };
})();
