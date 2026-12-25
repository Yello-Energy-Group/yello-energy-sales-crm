type SampleRow = readonly [title: string, subtitle: string, detail?: string];

export const sampleDashboard = {
  tasks: [
    ["Follow up on proposal", "Harbour View Home", "Today"],
    ["Confirm roof access", "Banksia House", "Tomorrow"],
    ["Review battery options", "West End Studio", "This week"],
  ],
  notes: [
    ["Harbour View Home", "Prefers a battery-ready system and a Friday call."],
    ["Banksia House", "Check afternoon shade before finalising panel layout."],
  ],
  notifications: [
    ["Proposal viewed", "Harbour View Home opened its quote.", "20 min ago"],
    ["Prospect assigned", "West End Studio is ready for first contact.", "Today"],
  ],
  approvals: [
    ["Banksia House", "Price match awaiting review", "Pending"],
    ["Hillcrest Bakery", "Site assessment approved", "Approved"],
  ],
  meetings: [
    ["Harbour View Home", "Proposal walkthrough", "Tomorrow · 10:30 am"],
    ["Hillcrest Bakery", "Site assessment", "This week · 2:00 pm"],
  ],
  proposals: [
    ["Harbour View Home", "Proposal sent", "$24,800"],
    ["Banksia House", "Negotiation", "$18,600"],
    ["Hillcrest Bakery", "Follow-up", "$37,200"],
    ["Lakeside Studio", "Proposal sent", "$16,400"],
    ["Redgum House", "Prepare proposal", "$22,700"],
  ],
  prospects: [
    ["West End Studio", "New lead"],
    ["Northbank Workshop", "Initial call booked"],
    ["Cedar Close", "Waiting for power bill"],
    ["Orchard House", "Site details received"],
  ],
} satisfies Record<string, SampleRow[]>;

export const sampleComms = { earnedThisMonth: 3_120, estimatedThisMonth: 4_860, earnedOverall: 126_840 };
export const sampleConversions = { proposals: 15, converted: 9, closed: 8, won: 5 };

export function sampleMonth(month: string, current: string) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  // Keep the examples stable across refreshes and vary them across months and years.
  const sales = month === current ? 82_400 : 64_000 + ((year * 37 + monthNumber * 71) % 103) * 600;
  return {
    sales, salesTarget: 100_000, won: month === current ? sampleConversions.won : Math.round(sales / 17_000),
    actualGp: month === current ? 23_150 : Math.round(sales * 0.22), gpTarget: 22_000,
  };
}
