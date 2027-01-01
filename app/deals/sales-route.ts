type RouteOption = [reply: string, next: string, signals?: string[]];
type RouteCard = { stage?: string; title: string; question: string; options: RouteOption[] };

export const salesRoute: Record<string, RouteCard> = {
  discovery: { stage: "Discovery", title: "Discovery call", question: "How is the client responding when you ask what made them enquire?", options: [["Explains what they want","identify"],["Says very little","probe"],["Asks for a price first","priceFirst"]] },
  probe: { stage: "Discovery", title: "Open the conversation", question: "Ask what happened that made them look into energy options. Give them time to answer.", options: [["Shares a concern","identify"],["Prefers a callback","callback"],["Declines further contact","closedLost"]] },
  callback: { stage: "Discovery", title: "Arrange a callback", question: "Ask when they would welcome another call. Record the agreed time in Deal Space.", options: [["Conversation resumed","discovery"],["Client declines","closedLost"]] },
  priceFirst: { stage: "Identifying", title: "Understand the price question", question: "Ask what they want the system to achieve and whether they already have a quote.", options: [["Has another quote","compareNeeds"],["Names a budget","identify"],["Goal still unclear","probe"]] },
  compareNeeds: { stage: "Identifying", title: "Look behind the quote", question: "Ask which features they like and what they wish the other quote explained.", options: [["Priority identified","assess"],["Needs are still unclear","identify"]] },
  identify: { stage: "Identifying", title: "Confirm the need", question: "Repeat the client’s priority in their own words. Ask what a good result would look like.", options: [["Client confirms the need","assess"],["Mentions a different priority","identifyAgain"],["Unsure what they need","probe"]] },
  identifyAgain: { stage: "Identifying", title: "Clarify the priority", question: "Ask which outcome matters most and what they could live without.", options: [["Priority confirmed","assess"],["Wants more time","callback"]] },
  assess: { stage: "Assessing", title: "Test the fit", question: "Check usage, existing equipment and site evidence. Can the proposed system deliver the result they asked for?", options: [["Findings support the need","propose"],["Evidence is missing","collect"],["System misses the need","identifyAgain"]] },
  collect: { stage: "Assessing", title: "Collect the evidence", question: "Agree who will provide the bill, equipment details or site photos.", options: [["Evidence received","assess"],["Waiting on the client","callback"]] },
  propose: { stage: "Proposing", title: "Present the recommendation", question: "Explain the proposed system in terms of the confirmed need. Ask the client how well it fits.", options: [["Meets their needs","negotiate"],["Price or scope concern","terms"],["Wrong solution","assess"]] },
  terms: { stage: "Negotiating", title: "Resolve the concern", question: "Ask which part needs to change. Compare the base scope, upgrade and installed price.", options: [["Agrees on terms","closing"],["Wants a revised offer","propose"],["Budget cannot stretch","closing"]] },
  negotiate: { stage: "Negotiating", title: "Check what remains", question: "Ask whether price, timing, inclusions or another decision-maker is holding up the decision.", options: [["Ready to decide","closing"],["Wants a change","terms"],["Needs another person","jointReview"]] },
  jointReview: { stage: "Negotiating", title: "Review together", question: "Invite the other decision-maker to review the same proposal and hear their questions.", options: [["Both ready to decide","closing"],["Needs reassessment","assess"]] },
  closing: { stage: "Closing", title: "Record the decision", question: "Confirm the actual decision with the client. Choose Won once the paperwork has been signed.", options: [["Won · signed","submitCheck"],["Lost · declined","closedLost"],["Still considering","negotiate"]] },
  closedLost: { stage: "Closing", title: "Deal lost", question: "Record the client’s reason below and save the funnel.", options: [] },
  submitCheck: { stage: "Submitting", title: "Check the order", question: "Record why the client chose you. Check the signed contract, product, price and installation notes in Submit Order.", options: [["Order submitted","submitted"],["Paperwork missing","docs"]] },
  docs: { stage: "Submitting", title: "Complete the paperwork", question: "Collect the missing documents before submitting the signed order.", options: [["Documents received","submitCheck"]] },
  submitted: { stage: "Submitting", title: "Order submitted", question: "Check the order reference and confirm Work Management received the handover.", options: [] },
  listen: { title: "First call", question: "What does the client most want to change, and why now?", options: [
    ["Lower the bill", "usage", ["Lower bills", "High bill", "Evening savings"]],
    ["Keep power on", "backup", ["Backup power", "Power outage", "Essential backup"]],
    ["Expand an existing system", "upgrade", ["Expand system", "Add storage", "Charge EV", "New EV"]],
    ["Compare a quote", "compare", ["Compare quotes", "Other quote"]],
    ["Price is the concern", "price", ["Price pause", "Budget confirmed", "Budget limit"]],
    ["Reason still unclear", "clarify"]] },
  clarify: { title: "Clarify the trigger", question: "What first made you look into this? What difference would a good result make?", options: [
    ["Bills came up", "usage"], ["Outages came up", "backup"], ["A friend has a system", "upgrade"], ["Already has a quote", "compare"], ["Timing is unclear", "pause"]] },
  usage: { title: "Understand usage", question: "When is most power used? Ask for a recent bill or interval data before modelling savings.", options: [
    ["Usage evidence available", "site"], ["Bill still needed", "evidence"], ["Budget is the limit", "price"]] },
  backup: { title: "Define backup needs", question: "Which appliances or business loads must keep running, and for how long?", options: [
    ["Essential loads identified", "site"], ["Loads still unknown", "evidence"], ["Client wants a lower cost option", "price"]] },
  upgrade: { title: "Check upgrade fit", question: "What is already installed? What should a battery, charger or larger system let them do?", options: [
    ["Equipment details available", "site"], ["Need model or site photos", "evidence", ["Check layout"]], ["Only wants a base option", "usage", ["Base only"]]] },
  price: { title: "Understand the price concern", question: "What are you comparing the price with? Would it help to see a smaller system, or the differences between quotes?", options: [
    ["Has a spending limit", "scope", ["Stay on budget", "Budget confirmed"]], ["Another quote is cheaper", "compare", ["Other quote", "Needs comparison"]], ["Needs more time", "pause"]] },
  scope: { title: "Agree a workable scope", question: "Which outcome is essential now, and which upgrade could wait? Check the available pricing for the agreed scope.", options: [
    ["Base option fits", "site"], ["Compare a staged upgrade", "site", ["Future upgrade"]], ["No suitable option now", "pause"]] },
  compare: { title: "Compare like for like", question: "Ask what the client likes about the other offer. Compare installed price, equipment, inclusions and warranty support.", options: [
    ["Difference understood", "site"], ["Rework an existing proposal", "design"], ["Need the other quote", "evidence"], ["Another person decides", "joint", ["Shared decision", "Joint call"]]] },
  evidence: { title: "Collect the missing evidence", question: "Agree who will send the bill, quote or site photos and when you will review them together.", options: [
    ["Site evidence received", "site"], ["Other quote received", "compare"], ["Waiting for client", "pause"]] },
  site: { title: "Site assessment", question: "Use Site Assessment to check the usage, existing equipment and site constraints for the outcome the client requested.", options: [
    ["Site inputs checked", "design"], ["Information missing", "evidence"], ["Client changed the brief", "listen"]] },
  design: { title: "Design and price", question: "Build a base option around the confirmed need. Include an upgrade only when you can explain its benefit and extra cost.", options: [
    ["Options priced", "proposal"], ["Site check needed", "site", ["Roof concern", "Check layout"]], ["Outside budget", "scope", ["Budget limit"]]] },
  proposal: { title: "Proposal review", question: "Walk through the design, installed price, assumptions and exclusions. What does the client want to do?", options: [
    ["Ready for paperwork", "contract"], ["Compare another quote", "compare"], ["Change the design", "design"], ["Involve someone else", "joint", ["Joint call"]], ["Decide later", "pause"], ["Declined", "lost"]] },
  joint: { title: "Bring in the decision-maker", question: "Who else should join the conversation, and what do they need to see?", options: [
    ["Review together", "proposal"], ["Need new options", "design"], ["Call back later", "pause"]] },
  pause: { title: "Nurture or follow up", question: "Ask whether a follow-up would be welcome. Record the reason and agreed date in Deal Space.", options: [
    ["Ready to revisit needs", "listen"], ["Ready to review the offer", "proposal"], ["Client declined", "lost"]] },
  lost: { title: "Close the conversation", question: "Record the reason the client gave in Deal Space and respect their contact preference.", options: [] },
  contract: { title: "Contract and acceptance", question: "Check that the written scope, price and conditions match the option the client chose.", options: [
    ["Client signed", "submission"], ["Changes requested", "design"], ["Client needs time", "pause"]] },
  submission: { title: "Sale submission", question: "Check the signed paperwork, selected products, price and installation notes in Submit Order.", options: [
    ["Order submitted", "handover"], ["Document missing", "contract"], ["Scope mismatch", "design"]] },
  handover: { title: "Project handover", question: "Confirm the order reached Work Management. Track the project team’s updates and keep the client informed.", options: [
    ["Installation scheduled", "install"], ["Handover needs correction", "submission"]] },
  install: { title: "Installation and closeout", question: "Check the recorded installation outcome, handover documents and any outstanding work with Projects.", options: [
    ["Outstanding work", "handover"], ["Handover complete", "complete"]] },
  complete: { title: "Project complete", question: "Confirm the client has their final documents, monitoring instructions and service contact. Check any remaining meter follow-up in Work Management.", options: [] },
};

export function routeOptions(key: string): RouteOption[] {
  const options = salesRoute[key].options;
  if (salesRoute[key].stage || ["submission", "handover", "install", "complete", "lost"].includes(key)) return options;
  return [...options, ["Sale Won", "submission"], ["Sale Lost", "lost"]];
}

export function traceSalesRoute(replies: string[]) {
  const legacy = replies.length > 0 && routeOptions("listen").some(([label]) => label === replies[0]);
  let current = legacy ? "listen" : "discovery";
  const trail: { key: string; reply: string }[] = [];
  for (const reply of replies) {
    const option = routeOptions(current).find(([label]) => label === reply);
    if (!option) break;
    trail.push({ key: current, reply });
    current = option[1];
  }
  return { trail, current };
}
