import { dealOutcomeFromStage, dealOutcomeStorageKey } from "../deal-outcome";
import type { DealStage } from "../preview-deals";
import { loadPreviewDeals } from "../reactivation";
import { seedJackLocalLeads } from "./jack-local-leads";
import type { LeadSummary } from "./lead-management";
import { reserveRepNumber } from "./rep-numbering";
import { appendCreatedRepLead, loadCreatedRepLeads, loadQualifiedLeads, saveQualifiedLead } from "./rep-workspace-storage";

const clients: [string, string, DealStage, boolean][] = [
  ["Maya Fielding", "Ryde NSW 2112", "Project Assessment", false],
  ["Wattle Creek Joinery", "Penrith NSW 2750", "Proposal Sent", true],
  ["Ethan Carver", "Camden NSW 2570", "Follow Up", false],
  ["Saltbank Print Studio", "Alexandria NSW 2015", "Timeframe", true],
  ["Priya Arden", "Parramatta NSW 2150", "Sale Won", false],
  ["Amberleaf Kitchens", "Liverpool NSW 2170", "Sale Lost", true],
  ["Rowan Ellis", "Blacktown NSW 2148", "No Response", false],
  ["Copperfern Bakery", "Minto NSW 2566", "Negotiation", true],
  ["Aisha Palmer", "Castle Hill NSW 2154", "Prepare Proposal", false],
  ["Eastbank Fabrication", "Campbelltown NSW 2560", "Project Assessment", true],
  ["Jude Merrill", "Hornsby NSW 2077", "Proposal Sent", false],
  ["Lena Porter", "Epping NSW 2121", "Follow Up", false],
  ["Riverstone Workshop", "Riverstone NSW 2765", "New Deal", true],
  ["Oliver Shaw", "Manly NSW 2095", "Project Assessment", false],
  ["Tess Everett", "Gosford NSW 2250", "Sale Won", false],
];

export async function seedJackLocalDeals() {
  await seedJackLocalLeads();
  await navigator.locks.request("yeg-jack-preview-deals", async () => {
    const marker = "yeg-jack-preview-deals-v1";
    if (localStorage.getItem(marker)) return;
    let remaining = 15 - loadPreviewDeals(loadQualifiedLeads()).filter(deal => deal.rep === "Jack").length;
    const existing = new Map(loadCreatedRepLeads().map(lead => [lead.id, lead]));
    const qualified = new Set(loadQualifiedLeads().map(lead => lead.id));
    for (const [i, [clientName, location, stage, commercial]] of clients.entries()) {
      if (remaining <= 0) break;
      const id = "LOCAL-JACK-DEAL-" + (i + 1);
      if (qualified.has(id)) continue;
      const date = new Date(Date.now() - (i + 1) * 86400000);
      const at = date.toISOString();
      const dealNumber = await reserveRepNumber("D", id, "Jack", at);
      const lead: LeadSummary = existing.get(id) ?? {
        id, dealNumber, leadNumber: await reserveRepNumber("L", id, "Jack", at),
        clientName, location, contact: "0491 570 156", email: clientName.toLowerCase().replaceAll(" ", ".") + "@example.com",
        leadOwner: "Jack", leadStatus: "Qualified", leadSource: "Website", leadType: "New Client",
        leadRelationship: "New Client", siteType: commercial ? "Commercial" : "Residential",
        systemType: ["PV Only", "PV + Battery", "Battery Only"][i % 3], leadCost: 0,
        leadCreationDate: at, statusChangedAt: at, lastUpdatedAt: at,
        month: date.toLocaleString("en-AU", { month: "long", timeZone: "Australia/Sydney" }),
        year: Number(date.toLocaleString("en-AU", { year: "numeric", timeZone: "Australia/Sydney" })),
        leadNotes: commercial ? "Review daytime site usage and operating hours." : "Review the household bill and roof layout.",
        nextAction: "Review system options", lastActivity: "Lead qualified",
      };
      if (!existing.has(id)) appendCreatedRepLead(lead);
      const key = dealOutcomeStorageKey(dealNumber);
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        dealId: dealNumber, repName: "Jack", dealStage: stage, outcome: dealOutcomeFromStage(stage), updatedAt: at,
      }));
      saveQualifiedLead(lead);
      remaining--;
    }
    localStorage.setItem(marker, "1");
  });
}
