import type { LeadSummary } from "./lead-management";
import { appendCreatedRepLead, loadCreatedRepLeads, saveQualifiedLead } from "./rep-workspace-storage";

const clients = [
  "Iris Lane", "Marcus Bell", "Keira Dale", "Hugo Finch", "Alice Rowan",
  "Jasper Reed", "Talia Marsh", "Owen Hartley", "Grace Mercer", "Noah Quinn",
  "Mira West", "Leo Frost", "Nina Ashton", "Felix Cole", "Eva Linden",
  "Oscar Vale", "Zoe Birch", "Eli Bowen", "Ruby Hale", "Isaac Wynn",
];
const stages = ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"] as const;
const actions = ["Make first contact", "Call to review electricity usage", "Prepare proposal", "Revisit next quarter", "Closed"];

export function seedJackLocalLeads() {
  const existing = new Set(loadCreatedRepLeads().map(lead => lead.id));
  const now = Date.now();
  clients.forEach((clientName, index) => {
    const id = "LOCAL-JACK-" + String(index + 1).padStart(3, "0");
    if (existing.has(id)) return;
    const stage = index % stages.length;
    const created = new Date(now - (index + 1) * 86400000);
    const commercial = index % 2 === 1;
    const lead: LeadSummary = {
      id, clientName, leadOwner: "Jack", leadStatus: stages[stage], leadCost: 0,
      siteType: commercial ? "Commercial" : "Residential", leadType: "New Client",
      leadRelationship: "New Client", leadSource: "Website", systemType: "PV + Battery",
      location: commercial ? "Parramatta NSW 2150" : "Ryde NSW 2112",
      contact: "0491 570 156", email: clientName.toLowerCase().replace(" ", ".") + "@example.com",
      leadCreationDate: created.toISOString(), lastUpdatedAt: created.toISOString(),
      month: created.toLocaleString("en-AU", { month: "long", timeZone: "Australia/Sydney" }),
      year: Number(created.toLocaleString("en-AU", { year: "numeric", timeZone: "Australia/Sydney" })),
      leadNotes: commercial ? "Looking into storage for the business." : "Requested a home energy assessment.",
      lastActivity: "Lead entered as " + stages[stage], nextAction: actions[stage],
      ...(stage === 1 && { contactDueAt: new Date(now + (index - 6) * 3600000).toISOString() }),
    };
    appendCreatedRepLead(lead);
    if (lead.leadStatus === "Qualified") saveQualifiedLead(lead);
  });
}
