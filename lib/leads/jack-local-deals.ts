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
  ["Lucy Hart", "Epping NSW 2121", "Sale Won", false],
  ["Cedar Street Cafe", "Newtown NSW 2042", "Sale Won", true],
];

export async function seedJackLocalDeals(onlyContractSample = false) {
  if (!onlyContractSample) await seedJackLocalLeads();
  await navigator.locks.request("yeg-jack-preview-deals", async () => {
    const marker = "yeg-jack-preview-deals-v1";
    if (!onlyContractSample && localStorage.getItem(marker)) return;
    let remaining = 15 - loadPreviewDeals(loadQualifiedLeads()).filter(deal => deal.rep === "Jack").length;
    const existing = new Map(loadCreatedRepLeads().map(lead => [lead.id, lead]));
    const qualified = new Set(loadQualifiedLeads().map(lead => lead.id));
    for (const [i, [clientName, location, stage, commercial]] of clients.entries()) {
      if (!onlyContractSample && remaining <= 0) break;
      const id = "LOCAL-JACK-DEAL-" + (i + 1);
      const draftSample = i >= 15;
      if (onlyContractSample ? !draftSample && id !== "LOCAL-JACK-DEAL-5" : draftSample) continue;
      if (qualified.has(id)) continue;
      if (draftSample) {
        const saved = loadQualifiedLeads().filter(row => row.leadOwner === "Jack" && row.dealNumber &&
          localStorage.getItem("yeg-sale-draft-v1:Jack:" + encodeURIComponent(row.dealNumber)));
        if (saved.length >= 2) continue;
      }
      const date = draftSample ? new Date() : new Date(Date.now() - (i + 1) * 86400000);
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
      if (draftSample) {
        const key = "yeg-sale-draft-v1:Jack:" + encodeURIComponent(lead.dealNumber ?? dealNumber);
        const checks = {"client-name": JSON.stringify(["Preferred Name",clientName])};
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({checks,confirmed:[],at:new Date().toISOString()}));
      }
      saveQualifiedLead(lead);
      remaining--;
    }
    if (!onlyContractSample) localStorage.setItem(marker, "1");
  });
}
