import { reserveRepNumber } from "./rep-numbering";
import type { LeadSummary } from "./lead-management";
import { CREATED_REP_LEADS_KEY, appendCreatedRepLead, loadCreatedRepLeads, saveQualifiedLead } from "./rep-workspace-storage";

const clients = [
  "Iris Lane", "Marcus Bell", "Keira Dale", "Hugo Finch", "Alice Rowan",
  "Jasper Reed", "Talia Marsh", "Owen Hartley", "Grace Mercer", "Noah Quinn",
  "Mira West", "Leo Frost", "Nina Ashton", "Felix Cole", "Eva Linden",
  "Oscar Vale", "Zoe Birch", "Eli Bowen", "Ruby Hale", "Isaac Wynn",
];
const stages = ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"] as const;
const actions = ["Make first contact", "Call to review electricity usage", "Prepare proposal", "Revisit next quarter", "Closed"];

export async function seedJackLocalLeads() {
  return navigator.locks.request("yeg-jack-preview-setup", async () => {
    const existing = new Map(loadCreatedRepLeads().map(lead => [lead.id, lead]));
    const now = Date.now();
    for (const [index, clientName] of clients.entries()) {
      const id = "LOCAL-JACK-" + String(index + 1).padStart(3, "0");
      const previous = existing.get(id);
      if (previous) {
        if (!previous.leadNumber) {
          const leadNumber = await reserveRepNumber("L", id, "Jack", previous.leadCreationDate);
          const records = loadCreatedRepLeads().map(row => row.id === id ? { ...row, leadNumber } : row);
          localStorage.setItem(CREATED_REP_LEADS_KEY, JSON.stringify(records));
        }
        continue;
      }
      const stage = index % stages.length;
      const created = new Date(now - (index + 1) * 86400000);
      const commercial = index % 2 === 1;
      const lead: LeadSummary = {
        leadNumber: await reserveRepNumber("L", id, "Jack", created.toISOString()),
        ...(stages[stage] === "Qualified" && { dealNumber: await reserveRepNumber("D", id, "Jack", created.toISOString()) }),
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
    }
  });
}
