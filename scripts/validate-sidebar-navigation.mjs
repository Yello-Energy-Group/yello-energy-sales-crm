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
];

for (const [label, href] of [
  ["Management View", "/lead-management"],
  ["Rep View", "/rep-leads"],
  ["Create Lead", "/lead-creation"],
  ["Client Profile", "/client-profile"],
  ["Activity Log", "/client-activity"],
  ["Pricing", "/"],
  ["Approvals", "/approvals"],
  ["Rep Tools", "/rep-tools"],
  ["Inventory Costs", "/inventory"],
  ["Contractors & Electricians", "/contractors"],
]) {
  assert.ok(nav.includes(`label: "${label}"`) || nav.includes(`>${label}<`), `${label} is missing from the shared sidebar`);
  assert.ok(nav.includes(`href: "${href}"`) || nav.includes(`href="${href}"`), `${href} is missing from the shared sidebar`);
}

assert.match(nav, /const managementItems/);
assert.match(nav, /const repItems/);
assert.ok(!nav.slice(nav.indexOf("const repItems"), nav.indexOf("export function")).includes("/client-activity"), "The rep workspace must not expose the management Activity Log");

for (const page of pages) {
  const source = await readFile(new URL(page, import.meta.url), "utf8");
  assert.match(source, /CrmSidebarNav/, `${page} does not use the shared sidebar`);
}

console.log("Sidebar navigation validation passed.");
