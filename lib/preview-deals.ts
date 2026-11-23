export type DealStage = "New Deal" | "Project Assessment" | "Prepare Proposal" | "Proposal Sent" | "Follow Up" | "Negotiation" | "Timeframe" | "No Response" | "Sale Won" | "Sale Lost";
export type AssessmentType = "Residential" | "New Build - Residential" | "SME - Commercial" | "Retail - Commercial";
export type Deal = {
  id: string; client: string; rep: string; system: string; value: number; stage: DealStage; progress: number;
  next: string; due: string; proposal: string; signal: string; comms: number; priority: "hot" | "warm" | "steady";
  email: string; phone: string; address: string; location: string; lastConversation: string; assessmentType: AssessmentType; managerApproval?: boolean;
  relatedDealId?: string; nmi?: string; gridProvider?: string; phaseType?: string; height?: string;
};

export const initialDeals: Deal[] = [
  { id:"YEG-D-1048", client:"Aarav Sharma", rep:"Jack", system:"PV + Battery", value:18490, stage:"Proposal Sent", progress:62, next:"Call after proposal review", due:"Today · 2:30 PM", proposal:"Opened", signal:"Viewed 6m 42s", comms:740, priority:"hot", email:"aarav@example.com", phone:"0400 000 148", address:"21 Harbour Street, Parramatta NSW", location:"Parramatta NSW 2150", lastConversation:"Proposal questions discussed yesterday", assessmentType:"Residential", phaseType:"One - Phase", height:"Single" },
  { id:"YEG-D-1051", client:"Olivia Martin", rep:"Jaya", system:"Battery Only", value:11990, stage:"Follow Up", progress:72, next:"Confirm finance documents", due:"Today · 4:00 PM", proposal:"Opened", signal:"Returned twice", comms:480, priority:"hot", email:"olivia@example.com", phone:"0400 000 151", address:"8 King Road, Blacktown NSW", location:"Blacktown NSW 2148", lastConversation:"Requested finance options this morning", assessmentType:"Residential" },
  { id:"YEG-D-1054", client:"Harbour Dental", rep:"Vick", system:"PV + Battery", value:42600, stage:"Project Assessment", progress:34, next:"Verify bill and meter evidence", due:"Tomorrow · 10:00 AM", proposal:"Not sent", signal:"Assessment incomplete", comms:1704, priority:"warm", email:"accounts@harbourdental.example", phone:"02 9000 1054", address:"14 Market Lane, Sydney NSW", location:"Sydney NSW 2000", lastConversation:"Bill received; site findings pending", assessmentType:"SME - Commercial" },
  { id:"YEG-D-1057", client:"Noah Wilson", rep:"Charisma", system:"PV Only", value:8990, stage:"Prepare Proposal", progress:49, next:"Select proposal pages", due:"Overdue · 1h", proposal:"Ready", signal:"Client waiting", comms:360, priority:"hot", email:"noah@example.com", phone:"0400 000 157", address:"6 Park Avenue, Penrith NSW", location:"Penrith NSW 2750", lastConversation:"Client requested proposal yesterday", assessmentType:"Residential" },
  { id:"YEG-D-1060", client:"Mia Thompson", rep:"Alex", system:"PV + EV", value:14650, stage:"New Deal", progress:18, next:"Start project assessment", due:"Tomorrow · 11:00 AM", proposal:"Not started", signal:"2 documents received", comms:586, priority:"steady", email:"mia@example.com", phone:"0400 000 160", address:"39 Station Street, Campbelltown NSW", location:"Campbelltown NSW 2560", lastConversation:"Lead converted today", assessmentType:"Residential" },
];

