import { readSavedProfiles, type FoundationProfile } from "../client-foundation";
import { dealStatusLabel } from "../deal-outcome";
import { dealWork } from "../deal-reminders";
import { loadPreviewDeals } from "../reactivation";
import { loadCreatedRepLeads, loadLeadWorkEntries, loadQualifiedLeads, loadRepWorkspace } from "./rep-workspace-storage";
import { reservedRepNumbers, reserveRepNumber, stageCode, type Kind } from "./rep-numbering";

// Older preview records predate stage references. Replay dated evidence in order.
export async function restoreStageReferences(rep: string) {
  const issued = reservedRepNumbers();
  const pending = new Map<string, { code: Kind; id: string; at: string }>();
  const add = (code: Kind | undefined, id: string, at?: string) => {
    if (!code || !at || !Number.isFinite(Date.parse(at)) || Date.parse(at) > Date.now()) return;
    const key = code + ":" + id;
    if (issued[key]) return;
    const prior = pending.get(key);
    if (!prior || Date.parse(at) < Date.parse(prior.at)) pending.set(key, { code, id, at });
  };
  const stored = loadRepWorkspace();
  for (const original of loadCreatedRepLeads()) {
    if (original.leadOwner === rep) add(stageCode(original.leadStatus), original.id, original.statusChangedAt || original.leadCreationDate);
    const lead = stored[original.id];
    if (lead && (lead.leadOwner ?? original.leadOwner) === rep) add(stageCode(lead.leadStatus), lead.id, lead.statusChangedAt);
  }
  for (const entry of loadLeadWorkEntries()) {
    if (entry.actor !== rep || entry.kind !== "Status") continue;
    const stage = entry.detail.split(" → ")[1]?.split(" · ")[0];
    if (stage) add(stageCode(stage.replace(/^Lead /, "")), entry.leadId, entry.createdAt);
  }
  const qualified = loadQualifiedLeads();
  for (const lead of qualified) {
    if (lead.leadOwner === rep) add("LQ", lead.id, lead.statusChangedAt || lead.leadCreationDate);
  }
  const deals = loadPreviewDeals(qualified).filter(deal => deal.rep === rep);
  for (const deal of deals) add(stageCode(dealStatusLabel(deal.stage)), deal.id, deal.closedAt || deal.updatedAt);
  for (const entry of dealWork(rep)) {
    if (entry.type !== "Stage changed") continue;
    const stage = entry.activity?.split(" → ")[1]?.split(" · ")[0];
    if (stage) add(stageCode(stage), entry.dealId, entry.created);
  }
  const profiles = readSavedProfiles<FoundationProfile & { submission?: { path: string; repName?: string; dealId?: string; at: string } }>();
  for (const { submission } of profiles) {
    if (submission?.repName === rep && submission.path === "approved" && submission.dealId) add("DS", submission.dealId, submission.at);
  }
  for (const event of [...pending.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id))) {
    await reserveRepNumber(event.code, event.id, rep, event.at);
  }
}
