export type DealStage = "New Deal" | "Project Assessment" | "Prepare Proposal" | "Proposal Sent" | "Follow Up" | "Negotiation" | "Timeframe" | "No Response" | "Sale Won" | "Sale Lost";
export type AssessmentType = "Residential" | "New Build - Residential" | "SME - Commercial" | "Retail - Commercial";
export type Deal = {
  id: string; createdAt?: string; wonAt?: string; closedAt?: string; updatedAt?: string; proposalPrices?: number[][]; client: string; rep: string; system: string; value: number; stage: DealStage; progress: number;
  next: string; due: string; proposal: string; signal: string; comms: number; priority: "hot" | "warm" | "steady";
  email: string; phone: string; address: string; location: string; lastConversation: string; assessmentType: AssessmentType; managerApproval?: boolean;
  leadId?: string; relatedDealId?: string; nmi?: string; gridProvider?: string; phaseType?: string; height?: string;
};

const progressDefaults = {
  rep: "Jack", due: "Date to be confirmed", signal: "No engagement recorded", priority: "steady",
  comms: 0, email: "", phone: "",
} as const;

export const progressExamples: Deal[] = [
  { ...progressDefaults,
    id: "YEG-D-1101", proposalPrices: [], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-01", client: "Nina Brooks", phone: "0491 570 006", email: "nina.brooks@example.com", location: "Camden NSW 2570", address: "11 Example Lane, Camden NSW 2570", system: "PV Only",
    stage: "New Deal", progress: 10, lastConversation: "Asked for a rooftop solar quote.", next: "Collect the first electricity bill.", value: 0,
    assessmentType: "Residential", proposal: "Not started" },
  { ...progressDefaults,
    id: "YEG-D-1102", proposalPrices: [], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-02", client: "Daniel Reed", phone: "0491 570 156", email: "daniel.reed@example.com", location: "Penrith NSW 2750", address: "12 Example Lane, Penrith NSW 2750", system: "Battery Only",
    stage: "Project Assessment", progress: 25, lastConversation: "Confirmed the existing panels are staying.", next: "Check the inverter model.", value: 11200,
    assessmentType: "Residential", proposal: "Not started", phaseType: "One - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1103", proposalPrices: [], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-03", client: "Banksia Print Studio", phone: "0491 570 157", email: "banksia.print.studio@example.com", location: "Alexandria NSW 2015", address: "13 Example Lane, Alexandria NSW 2015", system: "PV + Battery",
    stage: "Project Assessment", progress: 35, lastConversation: "Shared the workshop operating hours.", next: "Review the interval data.", value: 48600,
    assessmentType: "SME - Commercial", proposal: "Not started", phaseType: "Three - Phase", height: "Single", gridProvider: "Ausgrid" },
  { ...progressDefaults,
    id: "YEG-D-1104", proposalPrices: [], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-04", client: "Priya Dawson", phone: "0491 570 158", email: "priya.dawson@example.com", location: "Liverpool NSW 2170", address: "14 Example Lane, Liverpool NSW 2170", system: "PV + Battery",
    stage: "Prepare Proposal", progress: 48, lastConversation: "Reviewed the roof layout together.", next: "Prepare the two system options.", value: 19400,
    assessmentType: "Residential", proposal: "Draft", phaseType: "One - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1105", proposalPrices: [[36500]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-05", client: "Marlow Auto Care", phone: "0491 570 159", email: "marlow.auto.care@example.com", location: "Campbelltown NSW 2560", address: "15 Example Lane, Campbelltown NSW 2560", system: "PV Only",
    stage: "Proposal Sent", progress: 60, lastConversation: "Received the workshop solar proposal.", next: "Call to discuss projected generation.", value: 36500,
    assessmentType: "SME - Commercial", proposal: "Sent", phaseType: "Three - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1106", proposalPrices: [[13800]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-06", client: "Jules Tan", phone: "0491 570 110", email: "jules.tan@example.com", location: "Ryde NSW 2112", address: "16 Example Lane, Ryde NSW 2112", system: "Battery Only",
    stage: "Follow Up", progress: 68, lastConversation: "Asked how much evening usage the battery covers.", next: "Review evening consumption together.", value: 13800,
    assessmentType: "Residential", proposal: "Sent", phaseType: "One - Phase", height: "Single", gridProvider: "Ausgrid" },
  { ...progressDefaults,
    id: "YEG-D-1107", proposalPrices: [[21200]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-07", client: "Samira Ellis", phone: "0491 570 313", email: "samira.ellis@example.com", location: "Blacktown NSW 2148", address: "17 Example Lane, Blacktown NSW 2148", system: "PV + Battery",
    stage: "Negotiation", progress: 80, lastConversation: "Discussed payment terms.", next: "Confirm the preferred payment option.", value: 21200,
    assessmentType: "Residential", proposal: "Sent", phaseType: "One - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1108", proposalPrices: [[31800]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-08", client: "Wattle Lane Bakery", phone: "0491 570 737", email: "wattle.lane.bakery@example.com", location: "Minto NSW 2566", address: "18 Example Lane, Minto NSW 2566", system: "PV Only",
    stage: "Timeframe", progress: 54, lastConversation: "Requested installation after the shop refit.", next: "Confirm the refit completion date.", value: 31800,
    assessmentType: "SME - Commercial", proposal: "Sent", phaseType: "Three - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1109", proposalPrices: [[9800]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-09", client: "Owen Park", phone: "0491 571 266", email: "owen.park@example.com", location: "Castle Hill NSW 2154", address: "19 Example Lane, Castle Hill NSW 2154", system: "PV Only",
    stage: "No Response", progress: 58, lastConversation: "Proposal emailed after the site visit.", next: "Follow up on the proposal.", value: 9800,
    assessmentType: "Residential", proposal: "Sent", phaseType: "One - Phase", height: "Single", gridProvider: "Endeavour" },
  { ...progressDefaults,
    id: "YEG-D-1110", wonAt: "2026-12-18", proposalPrices: [[20500]], createdAt: "2026-12-18", leadId: "SAMPLE-PROGRESS-10", client: "Leah Ford", phone: "0491 571 491", email: "leah.ford@example.com", location: "Parramatta NSW 2150", address: "20 Example Lane, Parramatta NSW 2150", system: "PV + Battery",
    stage: "Sale Won", progress: 100, lastConversation: "Signed the proposal and submitted the order.", next: "Confirm project handover.", value: 20500,
    assessmentType: "Residential", proposal: "Signed", phaseType: "One - Phase", height: "Single", gridProvider: "Endeavour" },
];

export const initialDeals: Deal[] = [
  { id:"YEG-D-1048", leadId:"PL-001245", client:"Aarav Sharma", rep:"Jack", system:"PV + Battery", value:18490, stage:"Proposal Sent", progress:62, next:"Call after proposal review", due:"Today · 2:30 PM", proposal:"Opened", signal:"Viewed 6m 42s", comms:740, priority:"hot", email:"aarav@example.com", phone:"0400 000 148", address:"21 Harbour Street, Parramatta NSW", location:"Parramatta NSW 2150", lastConversation:"Proposal questions discussed yesterday", assessmentType:"Residential", phaseType:"One - Phase", height:"Single" },
  { id:"YEG-D-1051", client:"Olivia Martin", rep:"Jaya", system:"Battery Only", value:11990, stage:"Follow Up", progress:72, next:"Confirm finance documents", due:"Today · 4:00 PM", proposal:"Opened", signal:"Returned twice", comms:480, priority:"hot", email:"olivia@example.com", phone:"0400 000 151", address:"8 King Road, Blacktown NSW", location:"Blacktown NSW 2148", lastConversation:"Requested finance options this morning", assessmentType:"Residential" },
  { id:"YEG-D-1054", client:"Harbour Dental", rep:"Vick", system:"PV + Battery", value:42600, stage:"Project Assessment", progress:34, next:"Verify bill and meter evidence", due:"Tomorrow · 10:00 AM", proposal:"Not sent", signal:"Assessment incomplete", comms:1704, priority:"warm", email:"accounts@harbourdental.example", phone:"02 9000 1054", address:"14 Market Lane, Sydney NSW", location:"Sydney NSW 2000", lastConversation:"Bill received; site findings pending", assessmentType:"SME - Commercial" },
  { id:"YEG-D-1057", client:"Noah Wilson", rep:"Charisma", system:"PV Only", value:8990, stage:"Prepare Proposal", progress:49, next:"Select proposal pages", due:"Overdue · 1h", proposal:"Ready", signal:"Client waiting", comms:360, priority:"hot", email:"noah@example.com", phone:"0400 000 157", address:"6 Park Avenue, Penrith NSW", location:"Penrith NSW 2750", lastConversation:"Client requested proposal yesterday", assessmentType:"Residential" },
  { id:"YEG-D-1060", client:"Mia Thompson", rep:"Alex", system:"PV + EV", value:14650, stage:"New Deal", progress:18, next:"Start project assessment", due:"Tomorrow · 11:00 AM", proposal:"Not started", signal:"2 documents received", comms:586, priority:"steady", email:"mia@example.com", phone:"0400 000 160", address:"39 Station Street, Campbelltown NSW", location:"Campbelltown NSW 2560", lastConversation:"Lead converted today", assessmentType:"Residential" },
  ...progressExamples,
];

