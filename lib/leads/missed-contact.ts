import { crmDateFormatter } from "../crm-date.mjs";
import { canLinkLateContact, isContactDateOnly, lateContactDelay, leadContactWindows, missedLeadContactWindows, sydneyContactTime, type LeadSummary } from "./lead-management";
import { appendLeadWorkEntry, loadLeadWorkEntries, loadMissedContactReviews, recordedLeadCalls, saveMissedContactReviews, type AttributedLeadWorkEntry, type MissedContactReview } from "./rep-workspace-storage";

const contactTime = crmDateFormatter({
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});

export function syncMissedLeadContacts(leads: LeadSummary[], now: Date) {
  const existing = loadMissedContactReviews();
  const addedEntries: AttributedLeadWorkEntry[] = [];
  if (typeof window === "undefined") return { reviews: existing, addedEntries };
  const workEntries = loadLeadWorkEntries();
  const attempts = recordedLeadCalls(workEntries);
  const detectedAt = now.toISOString();
  const added: MissedContactReview[] = [];

  for (const lead of leads) {
    if (!lead.leadOwner || lead.leadOwner === "Unassigned") continue;
    for (const window of missedLeadContactWindows(lead, now, attempts.get(lead.id))) {
      const dueAt = new Date(window.endsAt).toISOString();
      if ([...existing, ...added].some((review) => {
        if (review.leadId !== lead.id) return false;
        const original = review.scheduledFor ?? review.dueAt;
        return review.dueAt === dueAt || original === window.scheduledFor ||
          (!isContactDateOnly(window.scheduledFor) && sydneyContactTime(original) === window.startsAt);
      })) continue;

      added.push({
        id: crypto.randomUUID(), leadId: lead.id, clientName: lead.clientName, leadOwner: lead.leadOwner,
        scheduledFor: window.scheduledFor, dueAt, detectedAt, reason: "", status: "Reason needed",
      });
      const entry: AttributedLeadWorkEntry = {
        id: crypto.randomUUID(), leadId: lead.id, createdAt: detectedAt, kind: "Missed Deadline", actor: "System",
        detail: "Contact due " + contactTime.format(window.endsAt) + " was missed. Reason and management review required.",
        eventKey: "missed-contact:" + lead.id + ":" + dueAt,
      };
      if (appendLeadWorkEntry(entry)) addedEntries.push(entry);
    }
  }

  const reviews = [...added, ...existing];
  let changed = added.length > 0;
  for (const lead of leads) {
    const related = reviews.filter((review) => review.leadId === lead.id)
      .sort((left, right) => Date.parse(right.dueAt) - Date.parse(left.dueAt));
    if (!related.length) continue;

    const calls = workEntries.filter((entry) => entry.leadId === lead.id && entry.kind === "Call").map((entry) => ({
      at: entry.createdAt,
      actor: entry.actor,
      reached: entry.callOutcome ? entry.callOutcome === "Spoke with client" : /· Spoke with client(?: \(rep recorded\))?$/.test(entry.detail),
    }));
    if (lead.lastContactAt && !calls.some(({ at, reached }) => at === lead.lastContactAt && reached)) {
      calls.push({ at: lead.lastContactAt, actor: lead.leadOwner, reached: true });
    }
    calls.sort((left, right) => Date.parse(left.at) - Date.parse(right.at));

    const windows = leadContactWindows(lead);
    for (const call of calls) {
      const at = Date.parse(call.at);
      if (!Number.isFinite(at) || at > now.getTime()) continue;
      const review = related.find((item) => Date.parse(item.dueAt) < at && (!item.leadOwner || item.leadOwner === (call.actor ?? lead.leadOwner)));
      if (!review) continue;
      const cutoff = Date.parse(review.dueAt);
      if (!canLinkLateContact(review.dueAt, at, windows)) continue;

      const recordLate = (kind: "Late Call" | "Late Contact") => {
        const entry: AttributedLeadWorkEntry = {
          id: crypto.randomUUID(), leadId: lead.id, createdAt: call.at, kind, actor: "System",
          detail: (kind === "Late Contact" ? "Reached client at " : "Call attempted at ") + contactTime.format(at) +
            " · " + lateContactDelay(review.dueAt, call.at) + ". Contact was due " + contactTime.format(cutoff) + ".",
          eventKey: kind + ":" + review.id,
        };
        if (appendLeadWorkEntry(entry)) addedEntries.push(entry);
      };

      if (!review.lateAttemptAt) {
        review.lateAttemptAt = call.at;
        changed = true;
        if (!call.reached) recordLate("Late Call");
      }
      if (call.reached && !review.lateContactAt) {
        review.lateContactAt = call.at;
        changed = true;
        recordLate("Late Contact");
      }
    }
  }
  if (changed) saveMissedContactReviews(reviews);
  return { reviews, addedEntries };
}
