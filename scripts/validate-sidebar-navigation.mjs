import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const nav = await readFile(new URL("../components/crm-sidebar-nav.tsx", import.meta.url), "utf8");
const pages = [
  "../app/lead-management/page.tsx",
  "../app/rep-leads/page.tsx",
  "../app/lead-creation/page.tsx",
  "../app/client-profile/page.tsx",
  "../app/client-activity/page.tsx",
  "../app/approvals/page.tsx",
  "../app/rep-tools/page.tsx",
  "../app/inventory/page.tsx",
  "../app/contractors/page.tsx",
  "../app/gp-protection/gp-data.tsx",
  "../app/stc-calculator/page.tsx",
  "../app/prc-calculator/page.tsx",
  "../app/quick-price/page.tsx",
  "../app/price-match/page.tsx",
  "../app/rep-database/page.tsx",
  "../app/finance-calculator/page.tsx",
  "../app/deals/page.tsx",
  "../app/management-dashboard/page.tsx",
  "../app/rep-dashboard/page.tsx",
  "../app/my-access/page.tsx",
  "../app/access-control/page.tsx",
];

for (const [label, href] of [
  ["Management View", "/management-dashboard"],
  // The rep dashboard link optionally preserves the selected rep.
  ["Lead Form", "/lead-creation"],
  ["Client Profile", "/client-profile"],
  ["Client Activity Log", "/client-activity"],
  ["Approved Price Sheet", "/"],
  ["Approval Centre", "/approvals"],
  ["Training & Assessments", "/rep-tools"],
  ["Inventory", "/inventory"],
  ["Contractors & Technicians", "/contractors"],
  ["Management Pricing & GP Protection", "/gp-protection"],
  ["Quote Custom — Easy", "/quick-price"],
  ["Price Match Calculator", "/price-match"],
  ["STC Calculator", "/stc-calculator"],
  ["Product Database", "/rep-database"],
  ["YEG Deal Management", "/deals?view=management"],
  ["My Deal Management", "/deals"],
  ["Users & Access", "/access-control"],
  ["My Access", "/my-access?role=Sales%20Rep"],
]) {
  assert.ok(nav.includes(`label: "${label}"`) || nav.includes(`>${label}<`), `${label} is missing from the shared sidebar`);
  assert.ok(nav.includes(`href: "${href}"`) || nav.includes(`href="${href}"`), `${href} is missing from the shared sidebar`);
}

assert.match(nav, /href=\{previewRep \? `\/rep-dashboard\?rep=\$\{encodeURIComponent\(previewRep\)\}` : "\/rep-dashboard"\}/);
assert.match(nav, /id: "m-gp", key: "gp-protection", href: "\/gp-protection", icon: "◇", label: "Management Pricing & GP Protection"/);
assert.match(nav, /const managementItems/);
for (const section of ["CLIENT PROFILE", "LEAD MANAGEMENT", "DEAL MANAGEMENT", "PRICING & GP", "CALCULATORS", "APPROVALS", "SALES SUBMISSION", "COMMUNICATION", "DOCUMENTS & TRAINING", "REPORTS", "COMMS MANAGEMENT"]) {
  assert.ok(nav.includes(section), `${section} is missing from the Aaina sidebar hierarchy`);
}
assert.match(nav, /const repItems/);
assert.ok(!nav.slice(nav.indexOf("const repItems"), nav.indexOf("export function")).includes("/client-activity"), "The rep workspace must not expose the management Activity Log");

for (const page of pages) {
  const source = await readFile(new URL(page, import.meta.url), "utf8");
  assert.match(source, /CrmSidebarNav|CalculatorShell|GpProtectionCalculator|RepDatabase|FinanceCalculator|DealsWorkspace/, `${page} does not use the shared sidebar`);
}

console.log("Sidebar navigation validation passed.");
