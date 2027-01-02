import type { FoundationProfile } from "./client-foundation";
import type { LeadSiteType, LeadSummary } from "./leads/lead-management";
import type { Deal } from "./preview-deals";

export const prospectRegisterStatus = {
  "New Lead": "New Prospect",
  "Working On It": "Lead Follow Up",
  Nurture: "Lead Nurture",
  Rejected: "Lead Rejected",
} as const;

export const clientPipelineStatuses = [
  ...Object.values(prospectRegisterStatus),
  "Deal", "Deal Follow Up", "Deal Nurture", "Deal Lost",
] as const;

export const clientRegisterStages = ["Prospect", "Deal", "Sale"] as const;
export type ClientRegisterStage = typeof clientRegisterStages[number];

export type ClientRegisterStatus = typeof clientPipelineStatuses[number] | "Deal Won";

type SavedClient = FoundationProfile & {
  preferredName: string;
  legalName?: string;
  siteType?: LeadSiteType;
  systemType?: string;
  stage: "Leads" | "Deal" | "Sale" | "Nurture" | "Lost";
  creationDate: string;
  wonAt?: string;
  lastActivity?: string | null;
  submission?: { at: string; path: "approved" | "management"; awaitingFinance?: boolean; repName?: string };
};

export type ClientRegisterRow = FoundationProfile & {
  preferredName: string;
  siteType?: LeadSiteType;
  systemType?: string;
  status: ClientRegisterStatus;
  clientStage: ClientRegisterStage;
  owner?: string;
  nextAction?: string;
  creationDate: string;
  lastUpdate?: string;
  href?: string;
  wonDealId?: string;
  wonAt?: string;
};

export function clientIdForLead(leadId: string) {
  return "CID-" + (leadId.match(/^PL-(\d+)$/)?.[1] ?? leadId);
}

function statusFor(lead: LeadSummary | undefined, deal: Deal | undefined, profile: SavedClient | undefined): ClientRegisterStatus {
  if (deal) {
    switch (deal.stage) {
      case "Sale Won": return "Deal Won";
      case "Sale Lost": return "Deal Lost";
      case "No Response":
      case "Timeframe": return "Deal Nurture";
      case "Proposal Sent":
      case "Follow Up":
      case "Negotiation": return "Deal Follow Up";
      default: return "Deal";
    }
  }

  if (profile?.stage === "Sale" || profile?.submission) return "Deal Won";
  if (lead?.leadStatus === "Rejected" || (!lead && profile?.stage === "Lost")) return prospectRegisterStatus["Rejected"];
  if (lead?.leadStatus === "Nurture" || (!lead && profile?.stage === "Nurture")) return prospectRegisterStatus["Nurture"];
  if (!lead || lead.leadStatus === "New Lead" || lead.leadStatus === "Assigned") return prospectRegisterStatus["New Lead"];
  return prospectRegisterStatus["Working On It"];
}

export function saleSubmissionHref(deal: { id: string; leadId?: string; rep: string; stage: string }) {
  if (deal.stage !== "Sale Won" || !deal.leadId) return undefined;
  return "/sales-submission?" + new URLSearchParams({ dealId: deal.id, leadId: deal.leadId, rep: deal.rep });
}

function time(value?: string) {
  const timestamp = Date.parse(value ?? "");
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function buildClientRegister({
  leads,
  deals,
  profiles,
  account,
  management = false,
  profileUpdates = new Map<string, string>(),
  dealActions = new Map<string, string>(),
}: {
  leads: LeadSummary[];
  deals: Deal[];
  profiles: SavedClient[];
  account: string;
  management?: boolean;
  profileUpdates?: ReadonlyMap<string, string>;
  dealActions?: ReadonlyMap<string, string>;
}) {
  const leadsById = new Map(leads.map(lead => [lead.id, lead]));
  const profilesByLead = new Map(profiles.filter(profile => profile.leadId).map(profile => [profile.leadId!, profile]));
  const orderedDeals = [...deals].sort((a, b) => time(b.createdAt) - time(a.createdAt));
  const latestDeals = new Map<string, Deal>();
  const wonDeals = new Map<string, Deal>();
  for (const deal of orderedDeals) {
    if (!deal.leadId) continue;
    if (!latestDeals.has(deal.leadId)) latestDeals.set(deal.leadId, deal);
    if (deal.stage === "Sale Won" && !wonDeals.has(deal.leadId)) wonDeals.set(deal.leadId, deal);
  }

  const rows: ClientRegisterRow[] = [];
  const sales: ClientRegisterRow[] = [];
  const leadIds = new Set([...leadsById.keys(), ...profilesByLead.keys(), ...latestDeals.keys()]);

  for (const leadId of leadIds) {
    const lead = leadsById.get(leadId);
    const profile = profilesByLead.get(leadId);
    const currentDeal = latestDeals.get(leadId);
    const owner = currentDeal?.rep ?? lead?.leadOwner ?? profile?.submission?.repName;
    const status = statusFor(lead, currentDeal, profile);
    const clientStage = status === "Deal Won" ? "Sale" : currentDeal ? "Deal" : "Prospect";
    const clientId = profile?.clientId ?? clientIdForLead(leadId);
    const lastUpdate = [profileUpdates.get(clientId), profile?.lastActivity, lead?.lastUpdatedAt, currentDeal?.updatedAt]
      .filter((value): value is string => Boolean(value)).sort((a, b) => time(b) - time(a))[0];
    const systemType = profile?.systemType || (currentDeal?.system === "To be selected" ? undefined : currentDeal?.system);
    const base = {
      clientId, leadId, owner, status, clientStage, lastUpdate, systemType,
      preferredName: profile?.preferredName || profile?.legalName || lead?.clientName || currentDeal?.client || clientId,
      siteType: profile?.siteType ?? lead?.siteType,
      phone: profile?.phone || lead?.contact || currentDeal?.phone,
      email: profile?.email || lead?.email || currentDeal?.email,
      address: profile?.address || (!profile?.suburb ? lead?.location || currentDeal?.location || "" : ""),
      suburb: profile?.suburb,
      postcode: profile?.postcode,
      creationDate: lead?.leadCreationDate || profile?.creationDate || currentDeal?.createdAt || "",
    } satisfies ClientRegisterRow;

    if ((management || owner === account) && status !== "Deal Won") {
      let href: string | undefined;
      if (currentDeal) {
        href = "/deals?" + new URLSearchParams(management
          ? { dealId: currentDeal.id, view: "management" }
          : { dealId: currentDeal.id, rep: account });
      } else if (lead && owner && owner !== "Unassigned") {
        href = "/rep-leads?" + new URLSearchParams({ leadId, rep: owner });
      } else if (lead && management) {
        href = "/reactivation?" + new URLSearchParams({ leadId });
      }
      const nextAction = status === "Lead Rejected" || status === "Deal Lost"
        ? undefined
        : currentDeal ? dealActions.get(currentDeal.id) : lead?.nextAction;
      rows.push({ ...base, href, nextAction });
    }

    const won = wonDeals.get(leadId);
    const historicalSale = profile?.stage === "Sale" || Boolean(profile?.submission);
    const saleOwner = won?.rep || profile?.submission?.repName || lead?.leadOwner;
    if ((won || historicalSale) && (management || saleOwner === account)) {
      const submission = profile?.submission?.path;
      sales.push({
        ...base,
        owner: saleOwner,
        status: "Deal Won",
        clientStage: "Sale",
        nextAction: profile?.submission?.awaitingFinance ? "Awaiting Finance Approval" : submission === "approved" ? "Submitted" : submission === "management" ? "Awaiting Management Review" : "Review signed order",
        lastUpdate: profile?.submission?.at || won?.updatedAt || lastUpdate,
        wonDealId: won?.id,
        wonAt: won?.wonAt || won?.updatedAt || profile?.wonAt,
        href: (won && saleSubmissionHref(won)) ?? "/sales-submission?" + new URLSearchParams({ leadId, rep: saleOwner || account }),
      });
    }
  }

  const byDate = (a: ClientRegisterRow, b: ClientRegisterRow) => time(b.creationDate) - time(a.creationDate) || a.preferredName.localeCompare(b.preferredName);
  return { rows: rows.sort(byDate), sales: sales.sort(byDate) };
}
