export type AccessRole = "Administrator" | "Manager" | "Sales Rep" | "Finance" | "Projects" | "IT Support";
export type PermissionLevel = "Full Control" | "Approve / Manage" | "Work" | "View Only" | "No Access" | "Not Defined";
export type ViewLevel = "Full Control" | "View Access" | "No Access" | "Not Defined";

export type UserAccount = {
  id: string;
  name: string;
  position: string;
  department: string;
  employment: string;
  email: string;
  role: AccessRole;
  reportsTo: string;
  scope: string;
  stage: "Active" | "Pending Setup";
  mfa: "Required" | "Not Set";
};

export const roles: AccessRole[] = ["Administrator", "Manager", "Sales Rep", "Finance", "Projects", "IT Support"];

export const users: UserAccount[] = [
  { id: "USR-001", name: "Vick Negi", position: "Sales Manager", department: "Sales Rep", employment: "Employee", email: "vick@yeg.net.au", role: "Administrator", reportsTo: "Vick", scope: "All Company Records", stage: "Active", mfa: "Required" },
  { id: "USR-002", name: "Vinita Negi", position: "General Manager", department: "Finance Access", employment: "Employee", email: "vinita@yeg.net.au", role: "Administrator", reportsTo: "Vick", scope: "All Company Records", stage: "Active", mfa: "Required" },
  { id: "USR-003", name: "Jack Khan", position: "Area Sales Manager", department: "Sales Rep", employment: "Contractor", email: "jack@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-004", name: "Phillip Le", position: "Sales Consultant", department: "Sales Rep", employment: "Contractor", email: "phillip@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-005", name: "Jay Ukwatte", position: "Sales Consultant", department: "Sales Rep", employment: "Employee", email: "jay@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-006", name: "Alex Khoja", position: "Sales Consultant", department: "Sales Rep", employment: "Contractor", email: "alex@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-007", name: "Charisma Brzeczek", position: "Sales Consultant", department: "Sales Rep", employment: "Employee", email: "charisma@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-008", name: "Nathan Sharma", position: "Senior Sales Consultant", department: "Sales Rep", employment: "Contractor", email: "nathan@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-009", name: "Sam Hassan", position: "Sales Consultant", department: "Sales Rep", employment: "Contractor", email: "sam@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "Assigned Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-010", name: "Reginald Autar", position: "Projects Manager", department: "Project Access", employment: "Employee", email: "projects@yeg.net.au", role: "Projects", reportsTo: "Vick", scope: "Approved Sales Only", stage: "Active", mfa: "Required" },
  { id: "USR-011", name: "Sam Hasan", position: "Service Manager", department: "Project Access", employment: "Contractor", email: "sam@yeg.net.au", role: "Projects", reportsTo: "Vick", scope: "Approved Sales Only", stage: "Active", mfa: "Required" },
  { id: "USR-012", name: "Daniel Singh", position: "Finance Manager", department: "Finance Access", employment: "Contractor", email: "ledgers@yeg.net.au", role: "Finance", reportsTo: "Vinita", scope: "Financial Records Only", stage: "Active", mfa: "Required" },
  { id: "USR-013", name: "Create 1", position: "Sales Consultant", department: "Sales Rep", employment: "Contractor", email: "charisma@yeg.net.au", role: "Sales Rep", reportsTo: "Vick", scope: "No CRM Access", stage: "Pending Setup", mfa: "Not Set" },
];

type RoleMap<T> = Record<AccessRole, T>;
export type BoardAccess = { seq: string; section: string; board: string; views: RoleMap<ViewLevel>; permissions: RoleMap<PermissionLevel>; scope: string; conflict?: string };

const noView = (): RoleMap<ViewLevel> => ({ Administrator: "Full Control", Manager: "No Access", "Sales Rep": "No Access", Finance: "No Access", Projects: "No Access", "IT Support": "No Access" });
const noPermission = (): RoleMap<PermissionLevel> => ({ Administrator: "Full Control", Manager: "No Access", "Sales Rep": "No Access", Finance: "No Access", Projects: "No Access", "IT Support": "No Access" });
const make = (seq: string, section: string, board: string, viewChanges: Partial<RoleMap<ViewLevel>>, permissionChanges: Partial<RoleMap<PermissionLevel>>, scope: string, conflict?: string): BoardAccess => ({ seq, section, board, views: { ...noView(), ...viewChanges }, permissions: { ...noPermission(), ...permissionChanges }, scope, conflict });

const managerRepView = { Manager: "View Access", "Sales Rep": "View Access" } as const;
const managerRepWork = { Manager: "Approve / Manage", "Sales Rep": "Work" } as const;

export const boardAccess: BoardAccess[] = [
  make("1.1", "Dashboards", "Admin Dashboard", {}, {}, "Administrator only"),
  make("1.2", "Dashboards", "Management Dashboard", { Manager: "View Access" }, { Manager: "Approve / Manage" }, "Management company records"),
  make("1.3", "Dashboards", "Rep Dashboard", { "Sales Rep": "View Access" }, { "Sales Rep": "Work" }, "Assigned rep records only"),
  make("1.4", "Dashboards", "Projects Dashboard", { Projects: "View Access" }, { Projects: "Work" }, "Approved sales only"),
  make("1.5", "Dashboards", "Finance Dashboard", { Finance: "View Access" }, { Finance: "Work" }, "Financial records only"),
  make("1.6", "Dashboards", "IT Support Dashboard", { "IT Support": "View Access" }, { "IT Support": "View Only" }, "Approved ticket, section and expiry only"),
  ...["Client Information", "Site Information", "Grid Information", "Product Selection", "Price", "Documents", "Submit Sale"].map((board, index) => make(`2.${index + 1}`, "Client Profile", board, managerRepView, managerRepWork, "Manager: company records · Rep: assigned records")),
  make("2.8", "Client Profile", "Client Activity Log", { ...managerRepView, Projects: "View Access" }, { Manager: "Approve / Manage", "Sales Rep": "Work", Projects: "View Only" }, "Append-only client history"),
  ...["Lead Forms", "YEG Leads", "Rep Leads"].map((board, index) => make(`3.${index + 1}`, "Lead Management", board, managerRepView, managerRepWork, "Manager: company leads · Rep: assigned leads")),
  ...["Deal Board", "Follow-ups", "Assessment", "Proposal Generation", "Proposal Signals", "Proposal Templates", "Email Templates"].map((board, index) => make(`4.${index + 1}`, "Deal Management", board, managerRepView, managerRepWork, "Manager: company deals · Rep: assigned deals")),
  make("5.1", "Pricing", "Price Sheet", { Manager: "View Access", "Sales Rep": "View Access", Finance: "View Access", Projects: "View Access" }, { Manager: "View Only", "Sales Rep": "View Only", Finance: "View Only", Projects: "View Only" }, "Approved selling prices only outside Admin"),
  make("5.2", "Pricing", "GP Protection", {}, { Finance: "Approve / Manage" }, "Management-only financial logic", "Finance is Approve / Manage in Permissions - CRM but No Access in SALES CRM - VIEW"),
  make("5.2.1", "Pricing", "GP Price Build", {}, { Finance: "Approve / Manage" }, "Protected direct cost and GP fields", "Finance is Approve / Manage in Permissions - CRM but No Access in SALES CRM - VIEW"),
  ...["Product Inventory", "Extras & Add-ons", "Sale Direct Cost Check", "Stock Levels", "Contractors", "Technicians"].map((board, index) => make(`5.3.${index + 1}`, "Pricing", board, {}, { Finance: "Approve / Manage" }, "Management financial records", "Finance work permission exists but Finance view access is No Access")),
  make("5.4", "Pricing", "STC / PRC", {}, { Finance: "View Only" }, "Controlled rebate rules", "Finance work permission exists but Finance view access is No Access"),
  make("5.5", "Pricing", "Commissions", {}, { Finance: "Approve / Manage" }, "Management commission logic", "Finance work permission exists but Finance view access is No Access"),
  ...["Price Match Calculator", "Quote Calculator — Simple", "Quote Calculator — Complex", "STC Calculator", "PRC Calculator", "Vendor Calculators", "Finance Approval Criteria", "Savings Calculator"].map((board, index) => make(`6.${index + 1}`, "Calculators", board, managerRepView, managerRepWork, "Approved calculator inputs; protected logic server-side")),
  make("7.1", "Approvals", "Price Approval", { Manager: "View Access", "Sales Rep": "View Access" }, { Manager: "Approve / Manage", "Sales Rep": "Work" }, "Rep requests · Management decides"),
  make("7.2", "Approvals", "Site Inspection Approval", { Manager: "View Access", "Sales Rep": "View Access", Finance: "View Access", Projects: "View Access" }, { Manager: "Approve / Manage", "Sales Rep": "Work", Finance: "View Only", Projects: "Approve / Manage" }, "Projects approve site evidence"),
  make("7.3", "Approvals", "Finance Application Approval", { Manager: "View Access", "Sales Rep": "View Access", Finance: "View Access" }, { Manager: "Approve / Manage", "Sales Rep": "Work", Finance: "Approve / Manage" }, "Financial records only for Finance"),
  make("7.4", "Approvals", "Submission Approval", managerRepView, managerRepWork, "Manager decision · Rep request"),
  ...["Client Information Check", "Site & Grid Check", "Product Check", "Price Check", "Documents Check", "Review", "Submit", "Congratulations"].map((board, index) => make(`8.${index + 1}`, "Sales Submission", board, managerRepView, managerRepWork, "Manager: company sales · Rep: assigned sale")),
  ...["Calendar", "SMS", "Phone", "Gmail", "WhatsApp", "Messenger", "Zendesk"].map((board, index) => make(`9.${index + 1}`, "Communications", board, managerRepView, managerRepWork, "Client communication for permitted records")),
  make("9.8", "Communications", "System Notifications", { Manager: "View Access", "Sales Rep": "View Access", Finance: "View Access", Projects: "View Access" }, { Manager: "Work", "Sales Rep": "Work", Finance: "Work", Projects: "Work" }, "Role-relevant notifications only"),
  make("10.1", "Comms Management", "Comms Approval", { Manager: "View Access" }, { Manager: "Approve / Manage" }, "Management commission approval"),
  make("10.2", "Comms Management", "Comms Criteria", { Manager: "View Access" }, { Manager: "Approve / Manage" }, "Management criteria"),
  make("10.3", "Comms Management", "Comms Approved", { Manager: "View Access", Finance: "View Access" }, { Manager: "Approve / Manage", Finance: "View Only" }, "Approved commissions"),
  make("10.4", "Comms Management", "My Comms", { Manager: "View Access", "Sales Rep": "View Access" }, { Manager: "View Only", "Sales Rep": "View Only" }, "Own commissions only for rep"),
  make("10.5", "Comms Management", "My Comms Rules", { Manager: "View Access", "Sales Rep": "View Access" }, { Manager: "View Only", "Sales Rep": "View Only" }, "Only rules applying to signed-in rep"),
  ...["Commission Report", "Inventory Report", "Lead Report", "Deal Report", "Sales Report", "Finance Report"].map((board, index) => make(`11.${index + 1}`, "Reports", board, { Manager: "View Access", Finance: index === 5 ? "View Access" : "No Access" }, { Manager: "Approve / Manage", Finance: index === 5 ? "View Only" : "No Access" }, "Role-specific report data")),
];

export const permissionRules = [
  "Only the Administrator can grant, change, expire or remove access.",
  "Full Control is never delegated outside the Administrator role.",
  "Approve / Manage applies to business records, not CRM structure, rules, fields, workflows, integrations, automations or code.",
  "Rep access is limited to assigned records; Projects access is limited to approved sales; Finance access is limited to financial records.",
  "IT Support has no standing access. Every grant requires a ticket, exact section, reason and expiry.",
  "Where View and Permission sources conflict, effective access is blocked until the Administrator resolves the source.",
];

export const sourceIssues = [
  { severity: "Blocker", title: "Duplicate login email", detail: "sam@yeg.net.au is assigned to Sam Hassan and Sam Hasan." },
  { severity: "Blocker", title: "Duplicate setup email", detail: "charisma@yeg.net.au is assigned to Charisma Brzeczek and the pending Create 1 account." },
  { severity: "Conflict", title: "Finance GP access disagrees", detail: "Permissions - CRM grants Finance Approve / Manage, while SALES CRM - VIEW denies Finance visibility." },
  { severity: "Missing", title: "Manager account not assigned", detail: "The Manager role exists in the matrix but no Sales CRM user currently carries it." },
  { severity: "Missing", title: "IT Support account not assigned", detail: "The role exists for temporary ticket-scoped access, but no user is assigned." },
];
