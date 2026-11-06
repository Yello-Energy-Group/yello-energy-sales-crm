export type ProposalTemplateId =
  | "default"
  | "residential-new-build"
  | "sme-commercial"
  | "retail-commercial";

export type ProposalTemplate = {
  id: ProposalTemplateId;
  name: string;
  shortName: string;
  audience: string;
  description: string;
  detail: "Standard" | "Detailed";
  views: Array<{ id: string; name: string; description: string }>;
  corePages: string[];
  defaultAssessmentPages: string[];
  disclaimer: string;
};

export const assessmentProposalPages = [
  "Client & Site Summary",
  "Current Energy Position",
  "Usage & Export Analysis",
  "Existing Solar Assessment",
  "Proposed Energy Solution",
  "Before & After Comparison",
  "Bill & Savings Comparison",
  "10-Year Outlook",
  "20-Year Outlook",
  "Assumptions & Disclaimer",
] as const;

const standardCorePages = [
  "Your Energy Future",
  "What Matters to You",
  "Current Energy Position",
  "20-Year Outlook",
  "Your Recommended Solution",
  "Panel & Site Layout",
  "Site Conditions & Extras",
  "Products & Protection",
  "Your Quote",
  "Why Yello Energy Group",
  "Terms & Conditions",
];

const commercialCorePages = [
  "Cover",
  "Executive Summary",
  "Business Energy Objectives",
  "Site & Load Findings",
  "Recommended Options",
  "Technical Solution",
  "Products, Compliance & Warranties",
  "Commercial Price & Finance",
  "Implementation Approach",
  "Why Yello Energy",
  "Terms, Assumptions & Acceptance",
];

export const proposalTemplates: ProposalTemplate[] = [
  {
    id: "default",
    name: "Default Proposal",
    shortName: "Default",
    audience: "Residential and general enquiries",
    description: "The approved everyday proposal. Clear, concise and suitable when no specialist template is required.",
    detail: "Standard",
    views: [
      { id: "balanced", name: "Balanced Default", description: "Clear mix of client goals, solution, price and trust." },
      { id: "savings", name: "Savings First", description: "Leads with bills, savings and the financial outcome." },
      { id: "premium", name: "Premium Visual", description: "More visual space for premium products and lifestyle value." },
      { id: "technical", name: "Technical Detail", description: "Adds greater product, warranty and system explanation." },
    ],
    corePages: standardCorePages,
    defaultAssessmentPages: [
      "Current Energy Position",
      "20-Year Outlook",
      "Panel & Site Layout",
    ],
    disclaimer: "Indicative results depend on the verified assessment inputs, final site conditions, approved design, tariffs, usage and applicable network requirements. No saving, bill amount or payback period is guaranteed.",
  },
  {
    id: "residential-new-build",
    name: "Residential New Build",
    shortName: "New Build",
    audience: "New homes without verified historical usage",
    description: "Explains the proposed design using recorded plans and modelled household assumptions rather than historical bills.",
    detail: "Standard",
    views: [
      { id: "homeowner", name: "Homeowner Overview", description: "Simple journey from plans to the recommended home solution." },
      { id: "builder", name: "Builder & Plans", description: "Prioritises plans, build-stage coordination and design assumptions." },
      { id: "future", name: "Future Energy", description: "Highlights future loads, EV charging and expansion readiness." },
      { id: "premium-home", name: "Premium Home", description: "Visual presentation for architect-designed and premium builds." },
    ],
    corePages: [
      "Cover",
      "Your New Home & Goals",
      "Design Assumptions",
      "Recommended Options",
      "Products & Warranties",
      "Price & Finance",
      "Why Yello Energy",
      "Terms & Acceptance",
    ],
    defaultAssessmentPages: [
      "Client & Site Summary",
      "Proposed Energy Solution",
      "10-Year Outlook",
      "20-Year Outlook",
      "Assumptions & Disclaimer",
    ],
    disclaimer: "This new-build assessment uses modelled household assumptions because verified historical usage is unavailable. Actual usage, bills, generation, savings and payback may vary materially and are not guaranteed.",
  },
  {
    id: "sme-commercial",
    name: "SME Commercial — Detailed",
    shortName: "SME Commercial",
    audience: "Small and medium business projects",
    description: "A detailed commercial proposal covering the energy profile, technical solution, business case and implementation approach.",
    detail: "Detailed",
    views: [
      { id: "executive", name: "Executive Decision", description: "Concise decision summary with the commercial recommendation first." },
      { id: "payback", name: "Savings & Payback", description: "Prioritises verified usage, cash savings and investment outlook." },
      { id: "engineering", name: "Technical Review", description: "Expands load, design, equipment and compliance information." },
      { id: "cashflow", name: "Finance & Cash Flow", description: "Compares investment and finance pathways for the business." },
    ],
    corePages: commercialCorePages,
    defaultAssessmentPages: [...assessmentProposalPages],
    disclaimer: "Commercial results depend on the supplied bills, interval data, tariff, operating hours, demand profile, final engineering, network approval and site conditions. No saving, bill amount or payback period is guaranteed.",
  },
  {
    id: "retail-commercial",
    name: "Retail Commercial — Detailed",
    shortName: "Retail Commercial",
    audience: "Retail and trading sites",
    description: "Adds trading-hour, seasonal-load and operating-profile context for retail decision makers.",
    detail: "Detailed",
    views: [
      { id: "owner", name: "Owner Overview", description: "A clear decision path for the owner or director." },
      { id: "trading", name: "Trading Hours", description: "Leads with operating hours, daytime load and seasonal demand." },
      { id: "property", name: "Property & Portfolio", description: "Frames the solution for landlords, tenants and multi-site portfolios." },
      { id: "retail-technical", name: "Technical & Compliance", description: "Detailed equipment, network, compliance and delivery view." },
    ],
    corePages: [
      ...commercialCorePages.slice(0, 3),
      "Trading Hours & Load Profile",
      ...commercialCorePages.slice(3),
    ],
    defaultAssessmentPages: [...assessmentProposalPages],
    disclaimer: "Retail results depend on the supplied bills, interval data, trading hours, occupancy, seasonal demand, equipment loads, tariff, final engineering, network approval and site conditions. No saving, bill amount or payback period is guaranteed.",
  },
];

export function getProposalTemplate(idOrName: string) {
  return proposalTemplates.find((template) => template.id === idOrName || template.name === idOrName) ?? proposalTemplates[0];
}
