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
  ["Approval Centre", "/approvals"],
  ["Training & Assessments", "/rep-tools"],
  ["Quote Custom — Easy", "/quick-price"],
  ["Price Match Calculator", "/price-match"],
  ["STC Calculator", "/stc-calculator"],
  ["Product Database", "/rep-database"],
  ["Proposal Templates", "/proposal-templates?view=management"],
  ["Deal Management", "/deals?view=management"],
  ["Deal Management", "/deals"],
  ["Lead Management", "/rep-leads"],
  ["Site Assessment", "/deals?workspace=assessment"],
  ["Users & Access", "/access-control"],
  ["My Access", "/my-access?role=Sales%20Rep"],
]) {
  assert.ok(nav.includes(`label: "${label}"`) || nav.includes(`>${label}<`), `${label} is missing from the shared sidebar`);
  assert.ok(nav.includes(`href: "${href}"`) || nav.includes(`href="${href}"`), `${href} is missing from the shared sidebar`);
}

assert.match(nav, /href=\{withPreviewRep\("\/rep-dashboard", previewRep\)\}/);
assert.match(nav, /const managementItems/);
const managementNav = nav.slice(nav.indexOf("const managementItems"), nav.indexOf("const repItems"));
assert.doesNotMatch(managementNav, /PRICING & GP|href: "\/(?:gp-protection|inventory|extras-addons|contractors)"/, "Management Pricing & GP must be hidden from the sidebar");
assert.match(nav, /const repItems/);
const repNav = nav.slice(nav.indexOf("const repItems"), nav.indexOf("export function"));
assert.match(repNav, /href: "\/rep-leads", label: "Lead Management"/);
assert.match(repNav, /href: "\/deals", label: "Deal Management"/);
const sectionLabels = ["CENTRAL VIEW", "SALES MATRIX", "PRICE MATRIX", "CONTROL MATRIX", "KNOWLEDGE MATRIX"];
for (const [role, source] of [["Management", managementNav], ["Rep", repNav]]) {
  assert.deepEqual([...source.matchAll(/label: "\d · ([A-Z ]+)"/g)].map(match => match[1]), sectionLabels, role + " sidebar must use the five agreed sections");
}
const managementSales = managementNav.slice(managementNav.indexOf('label: "2 · SALES MATRIX"'), managementNav.indexOf('label: "3 · PRICE MATRIX"'));
assert.match(managementSales, /label: "Proposal Templates"[\s\S]*?label: "Deal Management"/, "Management Proposal Templates must appear before Deal Management");
assert.doesNotMatch(nav, /Board · Follow-ups|id: "m-calendar"|id: "m-submission-checks"/, "Retired shortcuts must stay out of the sidebar");
assert.match(repNav, /1 · CENTRAL VIEW[\s\S]*?href: "\/rep-dashboard", label: "Dashboard"[\s\S]*?2 · SALES MATRIX/);
assert.match(repNav, /4 · CONTROL MATRIX[\s\S]*?label: "My Approval Requests"[\s\S]*?5 · KNOWLEDGE MATRIX/);
assert.match(repNav, /5 · KNOWLEDGE MATRIX[\s\S]*?label: "Documents"[\s\S]*?label: "Training"[\s\S]*?label: "Product Database"/);
assert.match(repNav, /label: "Price List", status: "on-hold"/);
assert.doesNotMatch(repNav, /label: "Proposal Templates"/, "Rep Proposal Templates must open from Site Assessment");
assert.match(repNav, /4 · CONTROL MATRIX[\s\S]*?href: "\/client-activity\?view=rep", label: "Activity Log"/);
assert.doesNotMatch(repNav, /label: "5 · PRICING"|href: "\/"/, "Rep Pricing must be hidden from the sidebar");

for (const [page, href] of [["management-dashboard", "/gp-protection"], ["rep-dashboard", "/"]]) {
  const dashboard = await readFile(new URL(`../app/${page}/page.tsx`, import.meta.url), "utf8");
  assert.ok(!dashboard.includes(`href="${href}"`), `${page} must hide the pricing shortcut`);
}

for (const page of pages) {
  const source = await readFile(new URL(page, import.meta.url), "utf8");
  assert.match(source, /CrmSidebarNav|CalculatorShell|GpProtectionCalculator|RepDatabase|FinanceCalculator|DealsWorkspace/, `${page} does not use the shared sidebar`);
}

console.log("Sidebar navigation validation passed.");
