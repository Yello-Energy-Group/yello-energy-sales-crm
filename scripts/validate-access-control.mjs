import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const page = fs.readFileSync(path.join(root, "app", "access-control", "page.tsx"), "utf8");
const data = fs.readFileSync(path.join(root, "lib", "access-control-data.ts"), "utf8");
const nav = fs.readFileSync(path.join(root, "components", "crm-sidebar-nav.tsx"), "utf8");
const myAccess = fs.readFileSync(path.join(root, "app", "my-access", "page.tsx"), "utf8");
const managementDashboard = fs.readFileSync(path.join(root, "app", "management-dashboard", "page.tsx"), "utf8");
const repDashboard = fs.readFileSync(path.join(root, "app", "rep-dashboard", "page.tsx"), "utf8");

const requiredPageText = ["User Accounts", "Role Views", "Board Permissions", "Access Requests", "Rules & Audit", "Blocked — Source Conflict"];
const requiredDataText = ["Only the Administrator", "IT Support has no standing access", "sam@yeg.net.au", "charisma@yeg.net.au", "Finance GP access disagrees"];

for (const value of requiredPageText) {
  if (!page.includes(value)) throw new Error(`Access Control page is missing: ${value}`);
}
for (const value of requiredDataText) {
  if (!data.includes(value)) throw new Error(`Access Control source is missing: ${value}`);
}
if (!nav.includes('href: "/access-control"')) throw new Error("Users & Access is missing from management navigation");
if (!nav.includes('href="/management-dashboard"') || !nav.includes('href="/rep-dashboard"')) throw new Error("Pinned dashboard links are missing");
if (!data.includes('"IT Support": "No Access"')) throw new Error("IT Support must fail closed by default");
if (!myAccess.includes("Know What You Can See, Do And Request")) throw new Error("The user-facing My Access page is missing");
if (!managementDashboard.includes("See What Needs Attention") || !repDashboard.includes("Start With The Client")) throw new Error("Role dashboards are missing");

console.log("Users, role views, board permissions and access-request validation passed.");
