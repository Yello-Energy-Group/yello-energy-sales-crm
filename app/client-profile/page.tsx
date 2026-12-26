"use client";

import { clientProfileStorageKey, defaultClientId, defaultLeadId, readClientProfileHistory, readSavedProfiles, recordClientProfile, type ClientProfileChange } from "@/lib/client-foundation";
import { progressExamples } from "@/lib/preview-deals";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "@/components/review-link";
import { previewLeads } from "@/app/lead-management/page";
import { applyLeadReactivation, loadReactivationEvents } from "@/lib/reactivation";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { ChangeEvent, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { calculateBatteryUnitCount } from "@/lib/battery-calculations.mjs";
import { calculateContractExtraSummary } from "@/lib/extra-calculations.mjs";
import { dealOutcomeStorageKey, type StoredDealOutcome } from "@/lib/deal-outcome";
import { getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import { contractSystemTypes, type ContractSystemType } from "@/lib/product-system-groups.mjs";
import { calculateRackingKitCount, calculateRailCount } from "@/lib/racking-calculations.mjs";
import { appendLeadWorkEntry, loadCreatedRepLeads, loadLeadWorkEntries, loadRepWorkspace, resolveProfileLead, updateStoredLead } from "@/lib/leads/rep-workspace-storage";
import { CLIENT_TYPE_LABEL, clientTypes, type LeadSiteType, type LeadStatus } from "@/lib/leads/lead-management";
import "./client-profile.css";
import "./client-register.css";

type SectionKey =
  | "client"
  | "site"
  | "grid"
  | "product"
  | "price"
  | "documents"
  | "activity"
  | "submission";

type ProfileSection = SectionKey | "installation-progress";

type SiteType = LeadSiteType;
type ResidentialBuildingType = "Torrens Title" | "Residential - New Build" | "Townhouse" | "Duplex - Strata" | "Villa Strata";
type StrataManagedChoice = "" | "Yes" | "No";
type SiteVisitStatus = "Visit Done" | "Visit Post Contract" | "Visit Pre Contract" | "Scheduled Visit" | "Request Inspection" | "Visit not Required";
type RemoteVisitOption = "Pictures Given" | "Video Given" | "Video Call" | "Google View" | "Request Inspection";
type GridConnection = "New Connect" | "Existing Connect" | "Upgrade Connect" | "Not Given";
type GridProvider = "" | "Endeavour" | "Ausgrid" | "Essential";
type PaymentMethod = "Cash" | "Bank" | "Bank + Cash" | "Finance";
type FinanceProvider = "Plenti" | "Brighte" | "Energy Eaze" | "Creditex" | "NSW Rebate - Plenti" | "NSW Rebate - Brighte";
type FinanceStatus = "Pending" | "Applied" | "Not Applied" | "Rejected" | "New Vendor" | "Approved";
type ExtraTreatment = "Charged" | "Included";
type SubmissionPath = "approved" | "management";
type ProductChangeApprovalStatus = "Pending Management Review" | "Approved" | "Declined";
type RepActivitySource = "Call" | "SMS" | "WhatsApp" | "Email" | "Face to Face" | "Calendar" | "Lead Management" | "System";
type RepActivityEntry = {
  id: string;
  createdAt: string;
  person: "Jack" | "System" | "Management";
  source: RepActivitySource;
  detail: string;
  followUpAt?: string;
};
type ContractExtra = {
  id: string;
  name: string;
  quantity: number;
  unitSaleValue: number;
  treatment: ExtraTreatment;
  source: string;
  directCost: number | null;
  commissionEligible: false;
};

type ClientStage = "Leads" | "Deal" | "Sale" | "Nurture" | "Lost";
type ClientProfileSummary = {
  siteType?: SiteType;
  nmi?: string;
  gridProvider?: GridProvider;
  phaseType?: string;
  height?: string;
  clientId: string;
  leadId?: string;
  isSample?: boolean;
  preferredName: string;
  legalName: string;
  phone: string;
  email: string;
  address: string;
  suburb: string;
  postcode: string;
  systemType: ContractSystemType;
  finance?: { method: PaymentMethod; provider: FinanceProvider; status: FinanceStatus; applicationNo: string };
  siteInstructions?: string;
  stage: ClientStage;
  creationDate: string;
  wonAt?: string;
  submission?: { at: string; path: SubmissionPath; signed: boolean; repName?: string };
  lastActivity: string | null;
  lastNote: string;
};

type PendingClientChange = { title: string; values: ClientProfileChange[]; confirm: () => void };
type ClientContact = { label: string; icon: string; value: string; href: string; action: string };

const editableProfileFields = [
  ["preferredName", "Preferred name"], ["legalName", "Legal name"], ["phone", "Contact number"], ["email", "Email"],
  ["address", "Install address"], ["suburb", "Suburb"], ["postcode", "Postcode"], ["nmi", "NMI"],
  ["gridProvider", "Grid provider"], ["phaseType", "Phase type"], ["height", "Storey"], ["systemType", "System type"],
  ["siteInstructions", "Site instructions"], ["siteType", CLIENT_TYPE_LABEL],
] as const;
const criticalProfileFields = new Set(["Legal name", "Install address", "Suburb", "Postcode", "NMI", "Grid provider", "Phase type", "Storey", "System type", CLIENT_TYPE_LABEL, "Finance"]);

function describeFinance(finance: ClientProfileSummary["finance"]) {
  if (!finance) return "";
  return finance.method === "Finance" ? [finance.provider, finance.status, finance.applicationNo].filter(Boolean).join(" · ") : finance.method;
}

function describeSubmission(submission: ClientProfileSummary["submission"]) {
  if (!submission) return "No submission recorded";
  return submission.path === "approved" ? "Approved submission" : "Management approval requested";
}

function ConfirmClientChange({ change, client, onCancel }: { change: PendingClientChange; client: string; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} className="cp-change-dialog" aria-labelledby="cp-review-title" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <p className="cp-change-step">Step {reviewed ? 2 : 1} of 2</p>
    <h2 id="cp-review-title">{reviewed ? "Confirm" : "Review"} {change.title}</h2>
    <p>{client}</p>
    <dl>{change.values.map(({ label, current, proposed }) => <div key={label}>
      <dt>{label}</dt><dd><b>Current</b>{current || "Not recorded"}</dd><dd><b>Proposed</b>{proposed || "Not recorded"}</dd>
    </div>)}</dl>
    {error && <p role="alert">{error}</p>}
    <footer>
      <button type="button" onClick={onCancel}>Cancel</button>
      <button type="button" className="primary" disabled={Boolean(error)} onClick={() => {
        if (!reviewed) { setReviewed(true); return; }
        try { change.confirm(); onCancel(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "The change could not be recorded."); }
      }}>{reviewed ? "Confirm change" : "Continue to confirmation"}</button>
    </footer>
  </dialog>;
}

function ClientContactDialog({ contact, client, onClose }: { contact: ClientContact; client: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const opensMap = contact.label === "Address";

  return <dialog ref={dialog} className="cp-change-dialog cp-contact-dialog" aria-labelledby="cp-contact-title" onClose={onClose}>
    <p className="cp-change-step">{contact.label}</p>
    <h2 id="cp-contact-title">{client}</h2>
    <p className="cp-contact-value">{contact.value}</p>
    <footer>
      <form method="dialog"><button type="submit">Close</button></form>
      <a className="cp-contact-action" href={contact.href} target={opensMap ? "_blank" : undefined} rel={opensMap ? "noopener noreferrer" : undefined}>{contact.action}</a>
    </footer>
  </dialog>;
}

type ClientDocument = {
  name: string;
  label: DocumentType;
  previewUrl?: string;
};

const sections: { key: SectionKey; label: string; short: string }[] = [
  { key: "client", label: "Client Information", short: "Client" },
  { key: "site", label: "Project Information", short: "Project" },
  { key: "grid", label: "Grid Information", short: "Grid" },
  { key: "documents", label: "Document Information", short: "Documents" },
  { key: "product", label: "Product Information", short: "Product" },
  { key: "price", label: "Price Information", short: "Price" },
  { key: "submission", label: "Client Recap", short: "Client Recap" },
  { key: "activity", label: "Client Activity Log", short: "Activity Log" },
];

const loadSavedProfiles = () => readSavedProfiles<ClientProfileSummary>();


const sampleNames = ["Ava Morgan", "Noah Bennett", "Mia Patel", "Ethan Clarke", "Sofia Nguyen", "Liam Taylor", "Isla Wilson", "Oliver Chen", "Amelia Singh", "Lucas Brown", "Grace Martin", "Henry Davis", "Chloe Evans", "Jack Harris", "Ella Robinson", "Leo Thompson", "Ruby Walker", "Aria Cooper", "Oscar Lee", "Zoe Campbell"];
const sampleProfiles: ClientProfileSummary[] = sampleNames.map((name, index) => ({
  clientId: `SAMPLE-${String(index + 1).padStart(3, "0")}`,
  leadId: `SAMPLE-LEAD-${String(index + 1).padStart(3, "0")}`,
  isSample: true,
  preferredName: name,
  legalName: name,
  phone: "",
  email: "",
  address: "",
  suburb: "",
  postcode: "",
  systemType: (index % 3 === 0 ? "PV + Battery" : index % 3 === 1 ? "PV Only" : "Battery Only") as ContractSystemType,
  stage: (index % 5 === 0 ? "Deal" : index % 5 === 1 ? "Nurture" : "Leads") as ClientStage,
  ...((name === "Liam Taylor" || name === "Grace Martin") && {
    stage: "Sale" as const,
    systemType: "PV + Battery" as const,
    submission: { at: "2026-12-16T10:00:00+11:00", path: "approved" as const, signed: true, repName: "Jack" },
    wonAt: "2026-12-16T09:00:00+11:00",
  }),
  creationDate: new Date(Date.UTC(2026, 9, index + 1)).toISOString(),
  lastActivity: null,
  lastNote: index === 0
    ? "Spoke with Ava about her rising electricity bills. She wants to compare a solar and battery option, review the roof layout with her partner, and receive a call next Tuesday before we prepare the proposal."
    : "Sample client for register review",
}));
const progressProfiles: ClientProfileSummary[] = progressExamples.map((deal) => {
  const won = deal.stage === "Sale Won";
  const activityAt = "2026-12-18T09:00:00+11:00";
  return {
    clientId: "SAMPLE-" + deal.id, leadId: deal.leadId, isSample: true,
    preferredName: deal.client, legalName: deal.client, phone: deal.phone, email: deal.email,
    address: deal.address, suburb: deal.location.split(" NSW ")[0], postcode: deal.location.slice(-4),
    gridProvider: deal.gridProvider as GridProvider, phaseType: deal.phaseType, height: deal.height,
    systemType: deal.system as ContractSystemType, stage: won ? "Sale" : "Deal",
    siteType: deal.assessmentType.endsWith("Commercial") ? "Commercial" : "Residential",
    creationDate: activityAt, lastActivity: activityAt, lastNote: deal.lastConversation,
    ...(won && { wonAt: activityAt, submission: { at: activityAt, signed: true, path: "approved" as const, repName: deal.rep } }),
  };
});
sampleProfiles.push(...progressProfiles);
const signedSaleSnapshot = {
  systemType: "PV + Battery" as ContractSystemType,
  soldProductGroups: {
    panels: true,
    battery: true,
    inverters: true,
    racking: true,
    cabinet: false,
    evCharger: false,
  },
};

const sydneyClock = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const registerMonthLabel = new Intl.DateTimeFormat("en-AU", { month: "long", timeZone: "UTC" });
const registerMonths = Array.from({ length: 12 }, (_, index) => ({
  key: String(index + 1).padStart(2, "0"),
  label: registerMonthLabel.format(new Date(Date.UTC(2026, index, 1))),
}));

function sydneyDateAndTime(date: Date) {
  const parts = Object.fromEntries(sydneyClock.formatToParts(date).map(part => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function currentSydneyDateInput() {
  return sydneyDateAndTime(new Date()).day;
}

function sydneyBusinessTime(day: string, time: string) {
  // Slots are all after Sydney's overnight daylight-saving transition.
  const reference = new Date(`${day}T00:00:00Z`);
  const sydney = sydneyDateAndTime(reference);
  const offset = Date.parse(`${sydney.day}T${sydney.time}:00Z`) - reference.getTime();
  return new Date(Date.parse(`${day}T${time}:00Z`) - offset);
}

function formatAustralianDateTime(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "No activity recorded";
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function latestTimestamp(...values: (string | null | undefined)[]) {
  return values.reduce<string | null>((latest, value) =>
    value && Number.isFinite(Date.parse(value)) && (!latest || Date.parse(value) > Date.parse(latest)) ? value : latest, null);
}

function leadProfileActivity(leadId: string): RepActivityEntry[] {
  return loadLeadWorkEntries().filter(entry => entry.leadId === leadId).map((entry): RepActivityEntry => ({
    id: entry.id,
    createdAt: entry.createdAt,
    person: entry.kind === "Note" ? "Jack" : "System",
    source: entry.kind === "Meeting" ? "Calendar" : entry.kind === "Status" ? "System" : "Lead Management",
    detail: entry.detail,
  })).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

const submissionMessages = [
  { title: "Strong Finish.", message: "You moved the client forward with clarity, accuracy and confidence." },
  { title: "Momentum Built.", message: "Every careful handover strengthens the client experience and the team behind you." },
  { title: "That Is Professional Selling.", message: "You did more than close a deal—you made the next step easier for everyone." },
  { title: "Details Checked. Standard Raised.", message: "A strong rep protects the client, the business and the promise made." },
  { title: "Another Step Forward.", message: "Consistent action becomes confidence, and confidence becomes results." },
  { title: "Own the Win.", message: "You kept the deal moving and handed it over with purpose. Keep that energy." },
  { title: "Trust Earned.", message: "Clear information and honest follow-through are how great client relationships are built." },
  { title: "Excellent Handover.", message: "What you checked today helps the installation team deliver well tomorrow." },
  { title: "Keep Leading the Deal.", message: "You created momentum. Stay close to the client and keep the promise moving." },
  { title: "Well Done—Now Build on It.", message: "One disciplined submission at a time is how strong months and strong careers are made." },
] as const;

const industries = ["Construction", "Hospitality", "Manufacturing", "Office", "Petrol Station", "Retail", "Supermarket", "Warehouse", "Other"];
// Source reviewed 18 Oct 2026: Australian Government Energy Made Easy retailer contacts.
// Keep the fallback because retailer availability can change by postcode and customer type.
const nswRetailers = [
  "1st Energy", "ActewAGL", "Active Utilities Retail", "AGL", "Alinta Energy", "Altogether", "Amber Electric", "Ampol Energy",
  "Arc Energy Group", "Arcline by RACV", "Arcstream", "ASENO", "Besy", "Blue NRG", "Brighte Energy", "CleanPeak Energy Retail",
  "Coles Energy", "Commander Power & Gas", "Cooperative Power", "CovaU", "CPE Mascot", "Diamond Energy", "Discover Energy", "Dodo",
  "EnergyAustralia", "Energy Locals Retail", "Energy Locals Urban", "Energy Trade", "ENGIE", "ERM Power", "Evergy", "Flipped Energy",
  "Flow Power", "Future X Power", "GEE Energy", "GGP Energy", "GloBird Energy", "Glow Power", "Humenergy Group", "iGENO", "iO Energy",
  "Kogan Energy", "Locality Planning Energy", "Localvolts", "Lumo Energy", "Macarthur Energy Retail", "Macquarie", "Metered Energy Holdings",
  "Microgrid Power", "Momentum Energy", "MYOB powered by OVO", "Nectr", "Next Business Energy", "Origin Energy", "OVO Energy",
  "OVO Energy for ComparetheMarket", "Pacific Blue Retail", "Perpetual Energy", "Photon New Energy", "PowerHub", "Powershop", "Powow Power",
  "Real Utilities", "Red Energy", "Savant Energy", "SEAC Energy", "Seene", "Shell Energy", "Silver Asset Energy", "Simply Energy",
  "Smart Energy", "Stanwell Energy", "Sumo", "SUPA Energy", "Tango Energy", "Telstra Energy", "Tesla Energy Ventures Australia",
  "Veolia Energy", "WINconnect", "YES Energy", "Yurringa Energy", "Other / Not Listed",
];
const documentTypeRules = [
  { label: "PV Design", keywords: ["design"], required: true },
  { label: "Single Line Diagram (SLD)", keywords: ["single line diagram", "sld"], required: false },
  { label: "Voltage Rise Calculation (VRC)", keywords: ["voltage rise calculation", "vrc"], required: false },
  { label: "Meter Pic", keywords: ["meter"], required: true },
  { label: "Site Legend", keywords: ["legend"], required: true },
  { label: "Signed Contract", keywords: ["contract"], required: true },
  { label: "Electricity Bill", keywords: ["bill"], required: false },
  { label: "Build Plan", keywords: ["build plan", "house plan", "plans"], required: false },
  { label: "Battery Location", keywords: ["battery"], required: false },
  { label: "Identification", keywords: ["identification", "id"], required: false },
  { label: "Strata Approval", keywords: ["strata"], required: false },
  { label: "Landlord Approval", keywords: ["landlord"], required: false },
  { label: "Interval Data", keywords: ["interval"], required: false },
  { label: "Other", keywords: ["other"], required: false },
] as const;
type DocumentType = typeof documentTypeRules[number]["label"];
const commonDocumentTypes: DocumentType[] = ["Electricity Bill", "Meter Pic", "Site Legend", "PV Design", "Battery Location", "Build Plan", "Interval Data"];
const documentTypeColumns = [
  commonDocumentTypes.map((label) => documentTypeRules.find((type) => type.label === label)!),
  documentTypeRules.filter((type) => !commonDocumentTypes.includes(type.label)),
];
const mandatoryDocumentTypes = documentTypeRules.filter((type) => type.required).map((type) => type.label);
const financeProviders: FinanceProvider[] = ["Plenti", "Brighte", "Energy Eaze", "Creditex", "NSW Rebate - Plenti", "NSW Rebate - Brighte"];
const clientMeetingTimes = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];
const residentialBuildingTypes: ResidentialBuildingType[] = ["Torrens Title", "Residential - New Build", "Townhouse", "Duplex - Strata", "Villa Strata"];
const siteInspectionOptions = ["Building", "Phase Type", "Roof Type", "Height", "Battery Location", "Site Access", "Battery AC Run", "Images Taken"] as const;
const reviewSystemTypeStorageKey = "yeg-sales-crm:signed-system-type";

function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) {
  return (
    <label className="cp-field">
      <span>{label}{required && <b aria-label="required">*</b>}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function ReadOnlyField({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="cp-readonly">
      <span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}
    </div>
  );
}

export function ClientProfileWorkspace({ mode = "profile" }: { mode?: "profile" | "sales-submission" }) {
  return <Suspense fallback={null}><ProfileFromUrl mode={mode} /></Suspense>;
}

function ProfileFromUrl({ mode }: { mode: "profile" | "sales-submission" }) {
  const query = useSearchParams().toString();
  return <ProfileDetails key={query} query={query} mode={mode} />;
}

function ProfileDetails({ query, mode }: { query: string; mode: "profile" | "sales-submission" }) {
  const params = useMemo(() => new URLSearchParams(query), [query]);
  const [selectionState, setSelectionState] = useState<"loading" | "ready" | "missing">(params.has("leadId") ? "loading" : "ready");
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const salesSubmissionMode = mode === "sales-submission";
  const [registerOpen, setRegisterOpen] = useState(!salesSubmissionMode);
  const [registerQuery, setRegisterQuery] = useState("");
  const [registerStage, setRegisterStage] = useState<ClientStage | "All">("All");
  const [currentMonth, setCurrentMonth] = useState(() => getSydneyMonthCycle().month.slice(5));
  const [appliedMonths, setAppliedMonths] = useState<string[] | null>(null);
  const [draftMonths, setDraftMonths] = useState<string[] | null>(null);
  const monthFilter = useRef<HTMLDetailsElement>(null);
  const [registerClientType, setRegisterClientType] = useState<SiteType | "">("");
  const [draftClientType, setDraftClientType] = useState<SiteType | "">("");
  const [registerYear, setRegisterYear] = useState("All");
  const [draftYear, setDraftYear] = useState("All");
  const [draftQuery, setDraftQuery] = useState("");
  const [registerPage, setRegisterPage] = useState(1);
  const [savedProfiles, setSavedProfiles] = useState<ClientProfileSummary[]>([]);
  const [clientRecordId, setClientRecordId] = useState(defaultClientId);
  const [profileCreatedAt, setProfileCreatedAt] = useState("2026-10-18T09:00:00+11:00");
  const [activeSection, setActiveSection] = useState<ProfileSection>(salesSubmissionMode ? "submission" : "client");
  const [siteType, setSiteType] = useState<SiteType | "">("Residential");
  const [createdLeads, setCreatedLeads] = useState<ReturnType<typeof loadCreatedRepLeads>>([]);
  const [siteVisitStatus, setSiteVisitStatus] = useState<SiteVisitStatus>("Visit Done");
  const [residentialBuildingType, setResidentialBuildingType] = useState<ResidentialBuildingType[]>(["Torrens Title"]);
  const [strataManagedChoice, setStrataManagedChoice] = useState<StrataManagedChoice>("No");
  const [siteInspectionChecks, setSiteInspectionChecks] = useState<Record<string, boolean>>({});
  const [remoteVisitOptions, setRemoteVisitOptions] = useState<RemoteVisitOption[]>([]);
  const [projectSystemType, setProjectSystemType] = useState<ContractSystemType>("PV + Battery");
  const [gridConnection, setGridConnection] = useState<GridConnection>("New Connect");
  const [phaseType, setPhaseType] = useState("");
  const [height, setHeight] = useState("");
  const [nmi, setNmi] = useState("");
  const [gridProvider, setGridProvider] = useState<GridProvider>("");
  const [retailerName, setRetailerName] = useState("Origin Energy");
  const [lotDpNumber, setLotDpNumber] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [clientName, setClientName] = useState("Aarav Sharma");
  const [legalClientName, setLegalClientName] = useState("Aarav Sharma");
  const [clientPhone, setClientPhone] = useState("0400 123 456");
  const [clientEmail, setClientEmail] = useState("aarav@example.com");
  const [clientLocation, setClientLocation] = useState("12 Solar Street");
  const [clientSuburb, setClientSuburb] = useState("Parramatta");
  const [clientPostcode, setClientPostcode] = useState("2150");
  const [selectedLeadId, setSelectedLeadId] = useState(defaultLeadId);
  const [leadStatus, setLeadStatus] = useState<LeadStatus>("New Lead");
  const [leadBookedAt, setLeadBookedAt] = useState<string | undefined>();
  const [documentsByClient, setDocumentsByClient] = useState<Record<string, ClientDocument[]>>({
    [defaultClientId]: [
      { name: "Aarav bill.pdf", label: "Electricity Bill" },
      { name: "Aarav meter.jpg", label: "Meter Pic" },
    ],
  });
  const documents = documentsByClient[clientRecordId] ?? [];
  const [selectedReviewDocumentName, setSelectedReviewDocumentName] = useState("Aarav bill.pdf");
  const [profileSourceOpen, setProfileSourceOpen] = useState(false);
  const [fileError, setFileError] = useState("");
  const [profileSaveMessage, setProfileSaveMessage] = useState("");
  const [pendingChange, setPendingChange] = useState<PendingClientChange | null>(null);
  const [selectedContact, setSelectedContact] = useState<{ contact: ClientContact; client: string } | null>(null);
  const [profileHistory, setProfileHistory] = useState<ReturnType<typeof readClientProfileHistory>>([]);
  const initialCriticalValues = useRef<Partial<ClientProfileSummary>>({});
  const pendingRegisterReturn = useRef<{ cancelled: boolean } | null>(null);
  const contractSystemType: ContractSystemType = signedSaleSnapshot.systemType;
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Bank");
  const [financeProvider, setFinanceProvider] = useState<FinanceProvider>("Plenti");
  const [financeStatus, setFinanceStatus] = useState<FinanceStatus>("Not Applied");
  const [financeApplicationNo, setFinanceApplicationNo] = useState("");
  const [siteInstructions, setSiteInstructions] = useState("");
  const [productChangeApprovalStatus, setProductChangeApprovalStatus] = useState<ProductChangeApprovalStatus>("Pending Management Review");
  const [profileSectionChecks, setProfileSectionChecks] = useState<Record<string, boolean>>({});
  const [submissionReviewSection, setSubmissionReviewSection] = useState<SectionKey>("client");
  const [repDeclaration, setRepDeclaration] = useState(false);
  const [dealSubmitted, setDealSubmitted] = useState(false);
  const [manualApprovalRequested, setManualApprovalRequested] = useState(false);
  const [submissionPath, setSubmissionPath] = useState<SubmissionPath | null>(null);
  const [submissionMessageIndex, setSubmissionMessageIndex] = useState<number | null>(null);
  const [repActivityEntries, setRepActivityEntries] = useState<RepActivityEntry[]>([]);
  const [returnToLeadId, setReturnToLeadId] = useState<string | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [meetingDate, setMeetingDate] = useState(currentSydneyDateInput);
  const [meetingTime, setMeetingTime] = useState("");
  const [workspaceMeetings, setWorkspaceMeetings] = useState(() => loadRepWorkspace());
  const [dealOutcome, setDealOutcome] = useState<StoredDealOutcome>({
    dealId: "YEG-D-1048",
    repName: "Jack",
    dealStage: "Proposal Sent",
    outcome: null,
    updatedAt: null,
  });
  const todaySydneyLabel = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "2-digit", month: "short", year: "numeric" }).format(new Date()).toUpperCase();

  useEffect(() => {
    const refreshMonth = () => setCurrentMonth(getSydneyMonthCycle().month.slice(5));
    const timer = window.setInterval(refreshMonth, 30000);
    window.addEventListener("focus", refreshMonth);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshMonth);
    };
  }, []);

  useEffect(() => {
    const leadId = params.get("leadId") ?? defaultLeadId;
    if (params.get("from") === "rep-leads") setReturnToLeadId(leadId);
    setRepActivityEntries(leadProfileActivity(leadId));
    const workspace = loadRepWorkspace();
    const created = loadCreatedRepLeads();
    setCreatedLeads(created);
    const lead = resolveProfileLead(leadId, previewLeads, created, workspace);
    const registerLead = lead && "leadCreationDate" in lead ? lead : undefined;
    const selectedLead = registerLead ? applyLeadReactivation(registerLead, loadReactivationEvents()) : lead;
    const profiles = loadSavedProfiles();
    setSavedProfiles(profiles);
    const matchedProfile = profiles.find((profile) => profile.leadId === leadId);
    setPaymentMethod(matchedProfile?.finance?.method ?? "Bank");
    setFinanceProvider(matchedProfile?.finance?.provider ?? "Plenti");
    setFinanceStatus(matchedProfile?.finance?.status ?? "Not Applied");
    setFinanceApplicationNo(matchedProfile?.finance?.applicationNo ?? "");
    setSiteInstructions(matchedProfile?.siteInstructions ?? "");
    setDealSubmitted(matchedProfile?.submission?.path === "approved");
    setManualApprovalRequested(matchedProfile?.submission?.path === "management");
    const legacy = leadId === defaultLeadId ? window.localStorage.getItem(reviewSystemTypeStorageKey) : null;
    const initialSystem = matchedProfile?.systemType ?? contractSystemTypes.find(option => option === legacy) ?? "PV + Battery";
    const initialType = matchedProfile?.siteType ?? registerLead?.siteType ?? (leadId === defaultLeadId ? "Residential" : "");
    setProjectSystemType(initialSystem);
    setSiteType(initialType);
    initialCriticalValues.current = matchedProfile ?? {
      systemType: initialSystem,
      siteType: initialType || undefined,
      legalName: selectedLead ? "" : "Aarav Sharma",
      address: selectedLead?.location ?? (leadId === defaultLeadId ? "12 Solar Street" : ""),
      suburb: selectedLead ? "" : "Parramatta",
      postcode: selectedLead ? "" : "2150",
    };
    setSelectedLeadId(leadId);
    setWorkspaceMeetings(workspace);
    if (params.has("leadId") && leadId !== defaultLeadId && !selectedLead && !matchedProfile) {
      setSelectionState("missing");
      return;
    }
    if (selectedLead || matchedProfile) {
      setClientRecordId(matchedProfile?.clientId ?? `CID-${leadId.match(/\d+$/)?.[0] ?? leadId}`);
      setClientName(matchedProfile?.preferredName ?? selectedLead?.clientName ?? "");
      setLegalClientName(matchedProfile?.legalName ?? "");
      setClientPhone(matchedProfile?.phone ?? selectedLead?.contact ?? "");
      setClientEmail(matchedProfile?.email ?? selectedLead?.email ?? "");
      setClientLocation(matchedProfile?.address ?? selectedLead?.location ?? "");
      setClientSuburb(matchedProfile?.suburb ?? "");
      setClientPostcode(matchedProfile?.postcode ?? "");
      setNmi(matchedProfile?.nmi ?? "");
      setGridProvider(matchedProfile?.gridProvider ?? "");
      setPhaseType(matchedProfile?.phaseType ?? "");
      setHeight(matchedProfile?.height ?? "");
      if (selectedLead) setLeadStatus(selectedLead.leadStatus);
      setLeadBookedAt(selectedLead?.bookDateTime);
      const createdAt = matchedProfile?.creationDate ?? registerLead?.leadCreationDate;
      if (createdAt) setProfileCreatedAt(createdAt);
      setSelectedReviewDocumentName("");
    }
    setSelectionState("ready");
    if (!salesSubmissionMode && params.get("activity") === "open") setActiveSection("activity");
    if (!salesSubmissionMode && (params.has("leadId") || params.get("activity") === "open" || params.get("view") === "details")) setRegisterOpen(false);
    if (params.get("meeting") === "book") setBookingOpen(true);
  }, [params, salesSubmissionMode]);

  useEffect(() => {
    if (selectionState !== "ready") return;
    const approvalKey = `yeg-product-change-approval:${clientRecordId}`;
    const activityKey = `yeg-client-activity:${clientRecordId}`;
    const loadProductChangeRecords = () => {
      const storedProductChangeStatus = window.localStorage.getItem(approvalKey);
      setProductChangeApprovalStatus(storedProductChangeStatus === "Approved" || storedProductChangeStatus === "Declined" ? storedProductChangeStatus : "Pending Management Review");
      try {
        const storedActivity = JSON.parse(window.localStorage.getItem(activityKey) ?? "[]") as RepActivityEntry[];
        if (Array.isArray(storedActivity)) setRepActivityEntries((current) => {
          const repOnly = current.filter((entry) => !entry.id.startsWith("product-change-"));
          const productChangeEntries = storedActivity.filter((entry) => entry?.id?.startsWith("product-change-"));
          return [...productChangeEntries, ...repOnly].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        });
      } catch {
        // A malformed local prototype record is ignored; production persistence validates server-side.
      }
    };
    loadProductChangeRecords();
    const refreshProductChangeRecords = (event: StorageEvent) => {
      if (event.key === approvalKey || event.key === activityKey) loadProductChangeRecords();
    };
    window.addEventListener("storage", refreshProductChangeRecords);
    return () => window.removeEventListener("storage", refreshProductChangeRecords);
  }, [clientRecordId, selectionState]);

  useEffect(() => {
    if (salesSubmissionMode) return;
    const key = dealOutcomeStorageKey("YEG-D-1048");
    const loadOutcome = () => {
      const saved = window.localStorage.getItem(key);
      if (!saved) return;
      try {
        setDealOutcome(JSON.parse(saved) as StoredDealOutcome);
      } catch {
        // Keep the safe default when a local prototype record is unreadable.
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) loadOutcome();
    };
    loadOutcome();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [salesSubmissionMode]);

  useEffect(() => {
    const refresh = () => setProfileHistory(readClientProfileHistory());
    refresh();
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key === clientProfileStorageKey) refresh(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const activeIndex = sections.findIndex((section) => section.key === activeSection);
  const blockedClientMeetingSlots = useMemo(() => new Map(Object.values(workspaceMeetings).flatMap((lead) => {
    if (!lead.bookDateTime || !Number.isFinite(Date.parse(lead.bookDateTime))) return [];
    const booked = sydneyDateAndTime(new Date(lead.bookDateTime));
    return booked.day === meetingDate ? [[booked.time, lead.clientName] as const] : [];
  })), [meetingDate, workspaceMeetings]);
  const firstName = useMemo(() => clientName.trim().split(/\s+/)[0].toLowerCase(), [clientName]);
  const showSiteVisitChecks = siteVisitStatus !== "Visit not Required" || remoteVisitOptions.length > 0;
  const inspectionRequested = siteVisitStatus === "Request Inspection" || remoteVisitOptions.includes("Request Inspection");
  const torrensTitleSelected = siteType === "Residential" && residentialBuildingType.includes("Torrens Title");
  const strataManaged = !torrensTitleSelected && strataManagedChoice === "Yes";
  const repeatedNmi = nmi.length > 1 && /^(\d)\1+$/.test(nmi);
  const nmiError = !nmi ? "" : nmi.length < 9 ? "Enter at least 9 digits." : repeatedNmi ? "Repeated numbers are not accepted." : "";
  const nmiValidationComplete = !nmiError;
  const showPvProducts = signedSaleSnapshot.soldProductGroups.panels;
  const showBatteryProducts = signedSaleSnapshot.soldProductGroups.battery;
  const showCabinetStorage = signedSaleSnapshot.soldProductGroups.cabinet;
  const showEvCharger = signedSaleSnapshot.soldProductGroups.evCharger;
  const showInverterProducts = signedSaleSnapshot.soldProductGroups.inverters;
  const showRackingProducts = signedSaleSnapshot.soldProductGroups.racking;
  const contractPanelCount = 23;
  const railCount = calculateRailCount(contractPanelCount);
  const rackingKitCount = calculateRackingKitCount(contractPanelCount);
  const contractBatterySizeKwh = 20;
  const contractBatteryUnitSizeKwh = 5;
  const batteryUnitCount = calculateBatteryUnitCount(contractBatterySizeKwh, contractBatteryUnitSizeKwh);
  const contractStcPoints = 74;
  const contractStcRate = 42;
  const contractStcValue = contractStcPoints * contractStcRate;
  const contractTotalPrice = 8900;
  const contractExtras: ContractExtra[] = [
    {
      id: "extra-battery-backup",
      name: "Battery Back Up · Partial Home - 3 Circuits",
      quantity: 1,
      unitSaleValue: 500,
      treatment: "Included",
      source: "Signed contract · System + Add Ons",
      directCost: null,
      commissionEligible: false,
    },
    {
      id: "extra-ac-cable",
      name: "AC Extra Cable · Run over 5 metres",
      quantity: 1,
      unitSaleValue: 40,
      treatment: "Charged",
      source: "Signed contract · System + Add Ons",
      directCost: null,
      commissionEligible: false,
    },
  ];
  const extraSummary = calculateContractExtraSummary(contractExtras);
  const clientDeposit = 500;
  const signedPriceDiscount = 0;
  const ofpBalance = contractTotalPrice - contractStcValue - signedPriceDiscount - clientDeposit;
  const totalExtras = extraSummary.chargedSaleValue + extraSummary.discountApplied;
  const extraBalance = extraSummary.chargedSaleValue;
  const finalOfpBalance = ofpBalance + extraBalance;
  const selectedProfile = savedProfiles.find(p => p.clientId === clientRecordId) ?? sampleProfiles.find(p => p.clientId === clientRecordId);
  const isWonDeal = selectedProfile?.stage === "Sale";
  const canViewSoldSections = isWonDeal && Boolean(selectedProfile?.submission?.at);
  const clientStage: ClientStage = isWonDeal ? "Sale" : leadStatus === "Nurture" ? "Nurture"
    : leadStatus === "Rejected" ? "Lost"
    : leadStatus === "Approved" ? "Deal"
    : "Leads";
  const latestClientActivity = latestTimestamp(repActivityEntries[0]?.createdAt, workspaceMeetings[selectedLeadId]?.lastContactAt);
  const currentProfileHistory = profileHistory.filter(entry => entry.profile.clientId === clientRecordId);
  const lastProfileUpdate = useMemo(() => new Map([...profileHistory].reverse().map(entry => [entry.profile.clientId, entry.at])), [profileHistory]);
  const currentProfileSummary: ClientProfileSummary = {
    clientId: clientRecordId,
    leadId: selectedLeadId,
    preferredName: clientName,
    legalName: legalClientName,
    phone: clientPhone,
    email: clientEmail,
    address: clientLocation,
    suburb: clientSuburb,
    postcode: clientPostcode,
    siteType: siteType || undefined,
    nmi, gridProvider, phaseType, height,
    systemType: documents.some((document) => document.label === "Signed Contract") ? contractSystemType : projectSystemType,
    finance: paymentMethod === "Bank" ? undefined : { method: paymentMethod, provider: financeProvider, status: financeStatus, applicationNo: financeApplicationNo.trim() },
    siteInstructions,
    stage: clientStage,
    wonAt: selectedProfile?.wonAt,
    submission: selectedProfile?.submission,
    creationDate: profileCreatedAt,
    lastActivity: latestClientActivity,
    lastNote: repActivityEntries[0]?.detail ?? "No client note recorded",
  };
  const defaultRegisterProfile = useRef(currentProfileSummary);
  const registerProfiles = [...savedProfiles, ...(!savedProfiles.some(profile => profile.clientId === defaultClientId) ? [defaultRegisterProfile.current] : []), ...sampleProfiles];
  const leadTypeById = useMemo(() => new Map([...previewLeads, ...createdLeads].map(lead => [lead.id, lead.siteType])), [createdLeads]);
  const clientTypeFor = (profile: ClientProfileSummary) => profile.siteType ?? leadTypeById.get(profile.leadId ?? "");
  const normalizedRegisterQuery = registerQuery.trim().toLowerCase();
  const selectedRegisterMonths = appliedMonths ?? [currentMonth];
  const selectedDraftMonths = draftMonths ?? [currentMonth];
  const selectedMonthLabels = registerMonths.filter(({ key }) => selectedDraftMonths.includes(key)).map(({ label }) => label);
  const profilesWithMonth = registerProfiles.flatMap(profile => Number.isFinite(Date.parse(profile.creationDate))
    ? [{ profile, month: sydneyDateAndTime(new Date(profile.creationDate)).day.slice(5, 7) }]
    : []);
  const matchingProfiles = profilesWithMonth.filter(({ month }) => selectedRegisterMonths.includes(month)).map(({ profile }) => profile)
    .filter(profile => (!registerClientType || clientTypeFor(profile) === registerClientType) &&
    (registerYear === "All" || (profile.stage === "Sale" && profile.wonAt?.slice(0, 4) === registerYear)) && (!normalizedRegisterQuery || [
    profile.preferredName,
    profile.clientId,
    profile.leadId,
    profile.systemType,
    profile.stage,
    profile.phone,
    profile.email,
    profile.address,
    profile.suburb,
  ].some((value) => value?.toLowerCase().includes(normalizedRegisterQuery))));
  const filteredRegisterProfiles = matchingProfiles.filter(profile => registerStage === "All" || profile.stage === registerStage);
  const registerPageCount = Math.max(1, Math.ceil(filteredRegisterProfiles.length / 20));
  const currentRegisterPage = Math.min(registerPage, registerPageCount);
  const visibleRegisterProfiles = filteredRegisterProfiles.slice((currentRegisterPage - 1) * 20, currentRegisterPage * 20);
  const uploadedDocumentTypes = new Set(documents.map((document) => document.label));
  const requiredDocumentTypes: DocumentType[] = [...mandatoryDocumentTypes, ...(strataManaged ? ["Strata Approval" as DocumentType] : [])];
  const mandatoryDocumentCount = requiredDocumentTypes.filter((type) => uploadedDocumentTypes.has(type)).length;
  const mandatoryDocumentsComplete = mandatoryDocumentCount === requiredDocumentTypes.length;
  const missingMandatoryDocuments = requiredDocumentTypes.filter((type) => !uploadedDocumentTypes.has(type));
  const signedContractDocument = documents.find((document) => document.label === "Signed Contract");
  const contractSigned = Boolean(signedContractDocument);
  const reviewingContract = selectedReviewDocumentName === "__contract__";
  const selectedReviewDocument = reviewingContract ? signedContractDocument : documents.find((document) => document.name === selectedReviewDocumentName) ?? documents[0];
  const financeApprovalComplete = paymentMethod !== "Finance" || financeStatus === "Approved";
  const clientChecklist = siteType === "Commercial" ? [
    { id: "client-type", label: CLIENT_TYPE_LABEL, value: siteType },
    { id: "client-company", label: "Company Name", value: "Yello Customer Pty Ltd" },
    { id: "client-business", label: "Business Name", value: "Yello Customer" },
    { id: "client-industry", label: "Industry", value: "Warehouse" },
    { id: "client-name", label: "Preferred Name", value: clientName },
    { id: "client-legal-name", label: "Legal Name", value: legalClientName },
    { id: "client-position", label: "Position", value: "Director" },
    { id: "client-abn", label: "ABN", value: "12 345 678 901" },
    { id: "client-phone", label: "Contact 1", value: clientPhone || "Not Given" },
    { id: "client-phone-2", label: "Contact 2", value: "Optional · Not supplied" },
    { id: "client-email", label: "Email 1", value: clientEmail || "Not Given" },
    { id: "client-email-2", label: "Email 2", value: "Optional · Not supplied" },
    { id: "client-location", label: "Location", value: clientLocation || "Not Given" },
    { id: "client-suburb", label: "Suburb", value: clientSuburb || "Not Given" },
    { id: "client-postcode", label: "Postcode", value: clientPostcode || "Not Given" },
    { id: "client-bill-amount", label: "Bill Amount", value: billAmount ? `$${Number(billAmount).toLocaleString("en-AU")}` : "Not Given" },
  ] : [
    { id: "client-type", label: CLIENT_TYPE_LABEL, value: siteType },
    { id: "client-name", label: "Preferred Name", value: clientName },
    { id: "client-legal-name", label: "Legal Name", value: legalClientName },
    { id: "client-phone", label: "Contact 1", value: clientPhone || "Not Given" },
    { id: "client-phone-2", label: "Contact 2", value: "Optional · Not supplied" },
    { id: "client-email", label: "Email 1", value: clientEmail || "Not Given" },
    { id: "client-email-2", label: "Email 2", value: "Optional · Not supplied" },
    { id: "client-location", label: "Location", value: clientLocation || "Not Given" },
    { id: "client-suburb", label: "Suburb", value: clientSuburb || "Not Given" },
    { id: "client-postcode", label: "Postcode", value: clientPostcode || "Not Given" },
    { id: "client-bill-amount", label: "Bill Amount", value: billAmount ? `$${Number(billAmount).toLocaleString("en-AU")}` : "Not Given" },
  ];
  const contractInverters = [
    { brand: "Sungrow", size: "10 kW", type: "Hybrid", modelNo: "SH10RT", phaseType: "Three Phase" },
    { brand: "Sungrow", size: "5 kW", type: "PV", modelNo: "SG5.0RS", phaseType: "Single Phase" },
  ];
  const productChecklist = [
    { id: "product-system-type", label: "System Type", value: contractSystemType },
    ...(showRackingProducts ? [
      { id: "product-system-size", label: "System Size", value: "10.35 kW" },
      { id: "product-panel-count", label: "No Of Panels", value: String(contractPanelCount) },
      { id: "product-panel-model", label: "Panel Model No", value: "Contract Model No" },
      { id: "product-panel-brand", label: "Panel Brand", value: "Talesun" },
    ] : []),
    ...(showBatteryProducts ? [
      { id: "product-battery-size", label: "Battery Size", value: `${contractBatterySizeKwh} kWh` },
      { id: "product-battery-count", label: "No Of Battery", value: String(batteryUnitCount ?? "Check quantity") },
      { id: "product-battery-model", label: "Model No", value: "Contract Model No" },
      { id: "product-battery-brand", label: "Battery Brand", value: "Pylontech" },
    ] : []),
    ...(showInverterProducts ? contractInverters.flatMap((inverter, index) => [
      { id: `product-inverter-${index}-size`, label: `Inverter ${index + 1} Size`, value: inverter.size },
      { id: `product-inverter-${index}-type`, label: `Inverter ${index + 1} Type`, value: inverter.type },
      { id: `product-inverter-${index}-count`, label: `No Of Inverter ${index + 1}`, value: "1" },
      { id: `product-inverter-${index}-brand`, label: `Inverter ${index + 1} Brand`, value: inverter.brand },
      { id: `product-inverter-${index}-model`, label: `Inverter ${index + 1} Model No`, value: inverter.modelNo },
      { id: `product-inverter-${index}-phase`, label: `Inverter ${index + 1} Phase Type`, value: inverter.phaseType },
    ]) : []),
    ...(showPvProducts ? [
      { id: "product-racking", label: "Racking System", value: "Metal Kit" },
      { id: "product-rails", label: "No Of Rails", value: String(railCount) },
      { id: "product-racking-kits", label: "No Of Racking Kits", value: String(rackingKitCount) },
      { id: "product-racking-brand", label: "Racking Brand Name", value: "Antai" },
    ] : []),
    ...(showCabinetStorage ? [
      { id: "product-cabinet-size", label: "Cabinet Size", value: "80 kWh" },
      { id: "product-cabinet-count", label: "No Of Cabinet", value: "1" },
      { id: "product-cabinet-model", label: "Cabinet Model No", value: "Contract Model No" },
      { id: "product-cabinet-brand", label: "Cabinet Brand", value: "KSTAR" },
    ] : []),
    ...(showEvCharger ? [
      { id: "product-ev-size", label: "EV Charger Size", value: "22 kW" },
      { id: "product-ev-count", label: "No Of EV Charger", value: "1" },
      { id: "product-ev-model", label: "EV Charger Model No", value: "Contract Model No" },
      { id: "product-ev-brand", label: "EV Charger Brand", value: "FoxESS" },
    ] : []),
  ];
  const profileChecklists: Record<SectionKey, { description: string; items: { id: string; label: string; value: string }[] }> = {
    client: { description: "Check every client detail before moving forward.", items: clientChecklist },
    site: { description: "Check every project detail against the available evidence.", items: [
      { id: "project-system-type", label: "System Type", value: projectSystemType },
      { id: "project-connection-type", label: "Connection Type", value: gridConnection },
      { id: "site-building", label: "Building Type", value: siteType === "Residential" ? residentialBuildingType.join(", ") || "Not selected" : "Warehouse" },
      { id: "site-strata", label: "Strata Managed", value: torrensTitleSelected ? "No — Torrens Title" : strataManagedChoice || "Select Yes or No" },
      { id: "site-phase", label: "Phase Type", value: "One - Phase" },
      { id: "site-roof", label: "Roof Type", value: "Tile" },
      { id: "site-height", label: "Height", value: "Single" },
      { id: "site-visit-check", label: "Site Visit", value: siteVisitStatus },
      { id: "site-remote", label: "Remote Site Visit", value: remoteVisitOptions.length ? remoteVisitOptions.join(", ") : "Not used" },
      ...(showSiteVisitChecks ? [{ id: "site-visit-notes", label: remoteVisitOptions.length ? "Remote Visit Notes" : "Site Visit Notes", value: "Review recorded findings" }] : []),
    ] },
    grid: { description: "Check the network and meter information for this site.", items: [
      { id: "grid-nmi-check", label: "NMI", value: gridConnection === "Not Given" && !nmi ? "Not Given" : nmiError || nmi || "Awaiting" },
      { id: "grid-provider-check", label: "Grid Provider", value: gridProvider || "Awaiting" },
      { id: "grid-retailer", label: "Retailer Name", value: retailerName || "Not Given" },
      { id: "grid-meter-check", label: "Meter Number", value: "MTR-10482" },
      { id: "grid-pole-check", label: "Pole Number", value: "Not supplied" },
      { id: "grid-lot-dp-check", label: "Lot/DP Number", value: lotDpNumber || "Not Given" },
    ] },
    product: { description: "Check only the products recorded in the signed sale snapshot.", items: productChecklist },
    price: { description: "Check the final signed price, payments and approvals.", items: [
      { id: "price-total-check", label: "Total Price", value: `$${contractTotalPrice.toLocaleString("en-AU")}` },
      { id: "price-stc-value-check", label: "STC Value", value: `$${contractStcValue.toLocaleString("en-AU")}` },
      { id: "price-discount-check", label: "Discount Applied", value: `$${signedPriceDiscount.toLocaleString("en-AU")}` },
      { id: "price-client-deposit", label: "Deposit", value: `$${clientDeposit.toLocaleString("en-AU")}` },
      { id: "price-ofp-balance", label: "OFP Balance", value: `$${ofpBalance.toLocaleString("en-AU")}` },
      { id: "price-total-extras", label: "Total Extras", value: `$${totalExtras.toLocaleString("en-AU")}` },
      { id: "price-extra-discount", label: "Extras Included / Discount", value: `$${extraSummary.discountApplied.toLocaleString("en-AU")}` },
      { id: "price-extra-balance", label: "Extra Balance", value: `$${extraBalance.toLocaleString("en-AU")}` },
      { id: "price-final-ofp-balance", label: "Final OFP Balance", value: `$${finalOfpBalance.toLocaleString("en-AU")}` },
      { id: "price-payment-check", label: "OFP Pay Mode", value: paymentMethod },
      { id: "price-payment-notes", label: "Payment Notes", value: "Review payment update" },
      ...(paymentMethod === "Finance" ? [
        { id: "price-lender-check", label: "Finance Provider", value: financeProvider },
        { id: "price-finance-status-check", label: "Finance Status", value: financeStatus },
        { id: "price-application-number", label: "Application No", value: financeApplicationNo || "Awaiting" },
      ] : []),
    ] },
    documents: { description: "Check every document and installation instruction required for this sale.", items: [...requiredDocumentTypes.map((type) => ({ id: `document-${type.toLowerCase().replaceAll(" ", "-")}`, label: type, value: uploadedDocumentTypes.has(type) ? "Ready" : "Awaiting" })), { id: "document-site-instructions", label: "Site Instructions / Rep Advice", value: siteInstructions.trim() ? "Recorded" : "No instructions recorded" }] },
    activity: { description: "Client contact and follow-up history.", items: [] },
    submission: { description: "Complete the final handover checks before sending the sale.", items: [
      { id: "submit-disclaimer", label: "Rep Disclaimer", value: repDeclaration ? "Accepted" : "Awaiting acceptance" },
      { id: "submit-approved", label: "Approved Submission", value: "Available when every required check is complete" },
      { id: "submit-management", label: "Management Approval Submission", value: "Used when required items remain outstanding" },
    ] },
  };
  const reviewSectionKeys: SectionKey[] = ["client", "site", "grid", "documents", "product", "price"];
  const requiredProfileReviewItems = reviewSectionKeys.flatMap((key) => profileChecklists[key].items);
  const missingProfileReviewChecks = requiredProfileReviewItems.filter((item) => !profileSectionChecks[item.id]).map((item) => `${item.label}: ${item.value}`);
  const profileReviewChecksComplete = missingProfileReviewChecks.length === 0;
  const managementApprovalItems = [...missingMandatoryDocuments, ...missingProfileReviewChecks, ...(!nmiValidationComplete ? [`NMI: ${nmiError}`] : []), ...(!financeApprovalComplete ? ["Finance approval"] : [])];
  const reviewCompleteForApproval = profileReviewChecksComplete && mandatoryDocumentsComplete && nmiValidationComplete && financeApprovalComplete;
  const approvedSubmissionReady = reviewCompleteForApproval && repDeclaration;
  const activeSubmissionChecklist = profileChecklists[submissionReviewSection];
  const completedSubmissionChecks = activeSubmissionChecklist.items.filter((item) => profileSectionChecks[item.id]).length;
  const isSectionComplete = (key: SectionKey) => key === "submission"
    ? dealSubmitted || manualApprovalRequested
    : key === "activity"
    ? repActivityEntries.length > 0
    : profileChecklists[key].items.every((item) => profileSectionChecks[item.id]) && (key !== "documents" || mandatoryDocumentsComplete);
  function toggleRemoteVisit(option: RemoteVisitOption) {
    setRemoteVisitOptions((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
  }

  function toggleResidentialBuildingType(option: ResidentialBuildingType) {
    setResidentialBuildingType((current) => {
      if (option === "Torrens Title") {
        const next = current.includes(option) ? [] : [option];
        setStrataManagedChoice(next.length ? "No" : "");
        return next;
      }
      const withoutTorrens = current.filter((item) => item !== "Torrens Title");
      const next = withoutTorrens.includes(option) ? withoutTorrens.filter((item) => item !== option) : [...withoutTorrens, option];
      if (current.includes("Torrens Title")) setStrataManagedChoice("");
      return next;
    });
  }

  function showProfileSection(section: ProfileSection, show: () => void) {
    if (!canViewSoldSections && ["product", "price", "submission"].includes(section)) return;
    if (section === activeSection) {
      cancelSelection();
      show();
      return;
    }
    void admitSelection(show);
  }

  function openProfileSection(section: ProfileSection) {
    showProfileSection(section, () => {
      setActiveSection(section);
      setBookingOpen(false);
      setProfileSourceOpen(false);
    });
  }

  function showProfileBooking(open: boolean) {
    void admitSelection(() => setBookingOpen(open));
  }

  function reviewClientMeeting() {
    if (clientRecordId.startsWith("SAMPLE-") || !meetingDate || meetingDate < currentSydneyDateInput() || !meetingTime || blockedClientMeetingSlots.has(meetingTime)) return;
    const bookedAt = sydneyBusinessTime(meetingDate, meetingTime).toISOString();
    setPendingChange({
      title: "client meeting",
      values: [{ label: "Meeting time", current: leadBookedAt ? formatAustralianDateTime(leadBookedAt) : "No meeting booked", proposed: formatAustralianDateTime(bookedAt) }],
      confirm: () => {
        const workspace = loadRepWorkspace();
        if ((workspace[selectedLeadId]?.bookDateTime ?? leadBookedAt) !== leadBookedAt ||
          Object.values(workspace).some(lead => lead.id !== selectedLeadId && Date.parse(lead.bookDateTime ?? "") === Date.parse(bookedAt))) {
          throw new Error("This booking changed. Reopen the calendar to pick an available time.");
        }
        updateStoredLead(selectedLeadId, { bookDateTime: bookedAt }, { id: selectedLeadId, clientName, contact: clientPhone, email: clientEmail || undefined, leadStatus, bookDateTime: bookedAt });
        const entry = {
          id: crypto.randomUUID(), leadId: selectedLeadId, createdAt: new Date().toISOString(), kind: "Meeting" as const,
          detail: `Jack changed the booking from ${leadBookedAt ? formatAustralianDateTime(leadBookedAt) : "no meeting booked"} to ${formatAustralianDateTime(bookedAt)}.`,
        };
        appendLeadWorkEntry(entry);
        setLeadBookedAt(bookedAt);
        setWorkspaceMeetings(loadRepWorkspace());
        setRepActivityEntries(current => [{ ...entry, person: "Jack", source: "Calendar" }, ...current]);
        setMeetingTime("");
      },
    });
  }

  function refreshAfterSave(next: ClientProfileSummary[]) {
    setSavedProfiles(next);
    setProfileHistory(readClientProfileHistory());
  }

  function reviewSubmission(path: SubmissionPath) {
    const existing = savedProfiles.find(profile => profile.clientId === clientRecordId);
    const approved = path === "approved";
    if (clientRecordId.startsWith("SAMPLE-") || existing?.submission?.path === "approved" || dealSubmitted ||
      (approved ? !approvedSubmissionReady : reviewCompleteForApproval || !repDeclaration || manualApprovalRequested || existing?.submission?.path === "management")) return;
    const values = [{
        label: "Submission status",
        current: describeSubmission(existing?.submission),
        proposed: approved ? "Approved submission" : `Management approval requested · ${managementApprovalItems.length} outstanding items`,
    }];
    setPendingChange({
      title: "sale submission",
      values,
      confirm: () => {
        const submission = { at: new Date().toISOString(), path, signed: contractSigned, repName: "Jack" };
        refreshAfterSave(recordClientProfile({ ...currentProfileSummary, submission }, existing, "Jack", values));
        setDealSubmitted(approved);
        setManualApprovalRequested(!approved);
        setSubmissionPath(path);
        setSubmissionMessageIndex(Math.floor(Math.random() * submissionMessages.length));
      },
    });
  }

  function updateNmi(value: string) {
    const normalised = value.replace(/\D/g, "");
    setNmi(normalised);
    if (normalised.startsWith("431")) setGridProvider("Endeavour");
    else if (normalised.startsWith("410")) setGridProvider("Ausgrid");
    else if (normalised.startsWith("400") || normalised.startsWith("420")) setGridProvider("Essential");
  }

  function acceptFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    const labelled = selected.map((file) => {
      const name = file.name.toLowerCase();
      const matchedRule = documentTypeRules.find((rule) => rule.keywords.some((keyword) => name.includes(keyword)));
      return { file, matchedRule, validClient: Boolean(firstName && name.includes(firstName)) };
    });
    const rejected = labelled.filter((item) => !item.validClient || !item.matchedRule);
    if (rejected.length) {
      setFileError(`Rename every file with ${clientName || "the client Preferred Name"} and its document type, then upload again.`);
      event.target.value = "";
      return;
    }
    const acceptedDocuments = labelled.map(({ file, matchedRule }) => ({ name: file.name, label: matchedRule!.label, previewUrl: URL.createObjectURL(file) }));
    setDocumentsByClient((current) => ({
      ...current,
      [clientRecordId]: [...(current[clientRecordId] ?? []), ...acceptedDocuments],
    }));
    if (acceptedDocuments[0]) setSelectedReviewDocumentName(acceptedDocuments[0].name);
    setFileError("");
    event.target.value = "";
  }

  function goTo(index: number) {
    const next = sections[Math.max(0, Math.min(sections.length - 1, index))];
    showProfileSection(next.key, () => {
      setActiveSection(next.key);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function saveCurrentProfile(afterSave?: () => void) {
    if (clientRecordId.startsWith("SAMPLE-")) {
      setProfileSaveMessage("Sample client for layout review; no record was saved.");
      afterSave?.();
      return;
    }
    if (!nmiValidationComplete) { setProfileSaveMessage(nmiError); return; }
    const existing = savedProfiles.find(profile => profile.clientId === clientRecordId);
    const baseline = existing ?? initialCriticalValues.current;
    const fields: ClientProfileChange[] = editableProfileFields.map(([key, label]) => ({
      label, current: baseline[key] ?? "", proposed: currentProfileSummary[key] ?? "",
    }));
    fields.push({ label: "Finance", current: describeFinance(existing?.finance), proposed: describeFinance(currentProfileSummary.finance) });
    const changes = fields.filter(field => field.current !== field.proposed);
    if (existing && !changes.length) { setProfileSaveMessage("No changes to save."); afterSave?.(); return; }
    const save = () => {
      refreshAfterSave(recordClientProfile(currentProfileSummary, existing, "Jack", changes));
      setProfileSaveMessage(`Saved ${new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date())}`);
      afterSave?.();
    };
    const critical = changes.filter(field => criticalProfileFields.has(field.label));
    if (critical.length) setPendingChange({ title: "client changes", values: critical, confirm: save });
    else {
      try { save(); }
      catch (failure) { setProfileSaveMessage(failure instanceof Error ? failure.message : "The profile could not be saved."); }
    }
  }

  function cancelRegisterReturn() {
    if (!pendingRegisterReturn.current) return;
    pendingRegisterReturn.current.cancelled = true;
    pendingRegisterReturn.current = null;
    cancelSelection();
  }

  function returnToRegister() {
    saveCurrentProfile(() => {
      const request = { cancelled: false };
      pendingRegisterReturn.current = request;
      void admitSelection(() => {
        if (!request.cancelled) setRegisterOpen(true);
      }).finally(() => {
        if (pendingRegisterReturn.current === request) pendingRegisterReturn.current = null;
      });
    });
  }

  function openSavedProfile(profile: ClientProfileSummary) {
    initialCriticalValues.current = profile;
    setClientRecordId(profile.clientId);
    setSelectedLeadId(profile.leadId ?? defaultLeadId);
    setClientName(profile.preferredName);
    setLegalClientName(profile.legalName);
    setClientPhone(profile.phone);
    setClientEmail(profile.email);
    setClientLocation(profile.address);
    setClientSuburb(profile.suburb);
    setClientPostcode(profile.postcode);
    setNmi(profile.nmi ?? "");
    setGridProvider(profile.gridProvider ?? "");
    setPhaseType(profile.phaseType ?? "");
    setHeight(profile.height ?? "");
    setProjectSystemType(profile.systemType);
    setPaymentMethod(profile.finance?.method ?? "Bank");
    setFinanceProvider(profile.finance?.provider ?? "Plenti");
    setFinanceStatus(profile.finance?.status ?? "Not Applied");
    setFinanceApplicationNo(profile.finance?.applicationNo ?? "");
    setSiteInstructions(profile.siteInstructions ?? "");
    setDealSubmitted(profile.submission?.path === "approved");
    setManualApprovalRequested(profile.submission?.path === "management");
    setProfileSaveMessage("");
    setProfileCreatedAt(profile.creationDate);
    setSelectedReviewDocumentName("");
    const workspace = loadRepWorkspace();
    const lead = !profile.isSample && profile.leadId ? resolveProfileLead(profile.leadId, previewLeads, loadCreatedRepLeads(), workspace) : undefined;
    setWorkspaceMeetings(workspace);
    setRepActivityEntries(!profile.isSample && profile.leadId ? leadProfileActivity(profile.leadId) : []);
    setLeadBookedAt(lead?.bookDateTime);
    setLeadStatus(lead?.leadStatus ?? (profile.stage === "Nurture" ? "Nurture" : profile.stage === "Lost" ? "Rejected" : profile.stage === "Deal" ? "Approved" : "New Lead"));
    setSiteType(clientTypeFor(profile) ?? "");
    setBookingOpen(false);
    setRegisterOpen(false);
    setActiveSection("client");
  }

  function sectionBody() {
    switch (activeSection) {
      case "installation-progress":
        if (!isWonDeal) return null;
        return (
          <>
            <div className="cp-section-intro"><div><h2>Installation Progress</h2></div><em>Read only</em></div>
            <div className="cp-installation-empty">
              <h3>Installation updates are unavailable</h3>
              <p>The job status, booked installation date and next step will appear here once Work Management is connected.</p>
            </div>
          </>
        );
      case "client":
        return (
          <>
            <div className="cp-section-intro"><div><span>Step 01</span><h2>Client Details</h2><p>Identity and contact information.</p></div><em>Rep editable</em></div>
            <div className="cp-form-grid">
              <Field label={CLIENT_TYPE_LABEL} required><select value={siteType} onChange={(event) => setSiteType(event.target.value as SiteType | "")}><option value="">Select client type</option>{clientTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
              {siteType === "Residential" ? (
                <>
                  <Field label="Preferred Name" required><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Legal Name" required><input value={legalClientName} onChange={(event) => setLegalClientName(event.target.value)} /><small>Verify against source document.</small></Field>
                  <Field label="Contact 1" required><input type="tel" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" /></Field>
                  <Field label="Email 1"><input type="email" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" /></Field>
                </>
              ) : (
                <>
                  <Field label="Company Name" required><input defaultValue="Yello Customer Pty Ltd" /></Field>
                  <Field label="Business Name"><input defaultValue="Yello Customer" /></Field>
                  <Field label="Industry" required><select defaultValue="Warehouse">{industries.map((item) => <option key={item}>{item}</option>)}</select></Field>
                  <Field label="Preferred Name" required><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Legal Name" required><input value={legalClientName} onChange={(event) => setLegalClientName(event.target.value)} /><small>Verify against source document.</small></Field>
                  <Field label="Position"><select defaultValue="Director"><option>Director</option><option>Owner</option><option>Partner</option><option>CEO</option><option>Sole Trader</option><option>Other</option></select></Field>
                  <Field label="ABN"><input defaultValue="12 345 678 901" /></Field>
                  <Field label="Contact 1" required><input type="tel" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" /></Field>
                  <Field label="Email 1"><input type="email" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" /></Field>
                </>
              )}
              <Field label="Location" required><input value={clientLocation} onChange={(event) => setClientLocation(event.target.value)} /></Field>
              <Field label="Suburb" required><input value={clientSuburb} onChange={(event) => setClientSuburb(event.target.value)} /></Field>
              <Field label="Postcode" required><input inputMode="numeric" value={clientPostcode} onChange={(event) => setClientPostcode(event.target.value)} /></Field>
              <Field label="Bill Amount"><input type="number" min="0" step="0.01" inputMode="decimal" value={billAmount} onChange={(event) => setBillAmount(event.target.value)} placeholder="Enter bill amount" /></Field>
            </div>
          </>
        );
      case "site":
        return (
          <><div className="cp-section-intro"><div><span>Step 02</span><h2>Project Details</h2><p>Project, property and inspection information.</p></div><em>Rep editable</em></div>
          <div className="cp-form-grid">
            <Field label="System Type" required><select value={projectSystemType} onChange={(event) => setProjectSystemType(event.target.value as ContractSystemType)}>{contractSystemTypes.map((option) => <option key={option}>{option}</option>)}</select></Field>
            <Field label="Connection Type" required><select value={gridConnection} onChange={(event) => setGridConnection(event.target.value as GridConnection)}><option value="New Connect">New Connection</option><option value="Existing Connect">Existing Connection</option><option value="Upgrade Connect">Upgrade Connection</option><option value="Not Given">Not Given</option></select></Field>
            <div className="cp-field"><span>Building Type<b aria-label="required">*</b></span>{siteType === "Residential" ? <details className="cp-multiselect cp-building-select" data-close-on-outside="true"><summary>{residentialBuildingType.length ? residentialBuildingType.join(", ") : "Select building type"}</summary><div>{residentialBuildingTypes.map((option) => <label key={option}><input type="checkbox" checked={residentialBuildingType.includes(option)} onChange={() => toggleResidentialBuildingType(option)} />{option}</label>)}</div></details> : <select defaultValue="Warehouse" aria-label="Building Type"><option>Warehouse</option><option>Petrol Station</option><option>Supermarket</option><option>Office Suite</option><option>Other</option></select>}</div>
            <Field label="Strata Managed" required hint={torrensTitleSelected ? "Not applicable for Torrens Title" : undefined}>{torrensTitleSelected ? <div className="cp-strata-locked"><strong>No</strong></div> : <select value={strataManagedChoice} onChange={(event) => setStrataManagedChoice(event.target.value as StrataManagedChoice)}><option value="" disabled>Select Yes or No</option><option value="Yes">Yes — Strata approval required</option><option value="No">No</option></select>}</Field>
            <Field label="Phase Type" required><select value={phaseType} onChange={(event) => setPhaseType(event.target.value)}><option value="">Select</option><option>One - Phase</option><option>Two - Phase</option><option>Three - Phase</option><option>Unsure</option></select></Field>
            <Field label="Roof Type" required><select><option>Tile</option><option>Tile - Terracotta</option><option>Tile - Spanish</option><option>Metal</option><option>Metal - Klip Lock</option><option>Metal Flat</option><option>Metal - Tilt</option><option>Metal Unsure</option><option>Concrete</option></select></Field>
            <Field label="Height" required><select value={height} onChange={(event) => setHeight(event.target.value)}><option value="">Select</option><option>Single</option><option>Double</option><option>Tripple</option><option>Scissor Lift</option></select></Field>
          </div>
          <section className="cp-visit-selectors" aria-label="Project inspection method">
            <header><span>PROJECT INSPECTION</span><strong>Select how the project was inspected.</strong></header>
            <div>
              <Field label="Site Visit" required><select value={siteVisitStatus} onChange={(event) => setSiteVisitStatus(event.target.value as SiteVisitStatus)}><option>Visit Done</option><option>Visit Post Contract</option><option>Visit Pre Contract</option><option>Scheduled Visit</option><option>Request Inspection</option><option>Visit not Required</option></select></Field>
              <div className="cp-field"><span>Remote Site Visit</span><details className="cp-multiselect" data-close-on-outside="true"><summary>{remoteVisitOptions.length ? `${remoteVisitOptions.length} selected` : "Select remote options"}</summary><div>{(["Pictures Given", "Video Given", "Video Call", "Google View", "Request Inspection"] as RemoteVisitOption[]).map((option) => <label key={option}><input type="checkbox" checked={remoteVisitOptions.includes(option)} onChange={() => toggleRemoteVisit(option)} />{option}</label>)}</div></details><small>Select every remote check used for this project.</small></div>
            </div>
          </section>
          {showSiteVisitChecks && <div className="cp-visit-panel">
            <div className="cp-visit-heading"><div><span>Site visit checks</span><h3>Confirm What Was Inspected.</h3></div><em>{remoteVisitOptions.length ? `${siteVisitStatus} + Remote` : siteVisitStatus}</em></div>
            <div className="cp-visit-checks">
              {siteInspectionOptions.map((check) => <label key={check} className={siteInspectionChecks[check] ? "checked" : ""}><input type="checkbox" checked={Boolean(siteInspectionChecks[check])} onChange={() => setSiteInspectionChecks((current) => ({ ...current, [check]: !current[check] }))} /> {check}</label>)}
            </div>
            <Field label={remoteVisitOptions.length ? "Remote Visit Notes" : "Site Visit Notes"} required><textarea placeholder="Record findings, access instructions and anything the installation team needs to know." /></Field>
          </div>}
          {inspectionRequested && <div className="cp-admin-request" role="status">
            <div><span>ADMIN SCHEDULING REQUEST</span><h3>Site Visit Request Ready.</h3><p>Sending this request will create a client-linked task for Admin and open one conversation thread for the rep and manager to organise the visit.</p></div>
            <div><b>Assigned to</b><strong>Admin · Site Inspection</strong><small>Awaiting schedule</small></div>
            <button type="button">Send Request to Admin</button>
          </div>}
          </>
        );
      case "grid":
        return (
          <><div className="cp-section-intro"><div><span>Step 03</span><h2>Grid Details</h2><p>Connection, network and meter information.</p></div><em>Rep editable</em></div>
          <div className="cp-grid-pairs">
            <Field label="NMI"><input className={nmiError ? "cp-input-error" : ""} inputMode="numeric" pattern="[0-9]*" value={nmi} onChange={(event) => updateNmi(event.target.value)} placeholder="Optional at this stage" aria-invalid={Boolean(nmiError)} /><small className={nmiError ? "cp-field-error" : ""}>{nmiError || "Optional in Client Profile. If entered: minimum 9 digits; 431 → Endeavour · 410 → Ausgrid · 400 or 420 → Essential."}</small></Field>
            <Field label="Retailer Name" required><input list="nsw-electricity-retailers" value={retailerName} onChange={(event) => setRetailerName(event.target.value)} placeholder="Start typing the retailer name" autoComplete="off" /><datalist id="nsw-electricity-retailers">{nswRetailers.map((retailer) => <option key={retailer} value={retailer} />)}</datalist></Field>
            <Field label="Grid Provider" required hint="Automatically selected when the NMI prefix is recognised."><select value={gridProvider} onChange={(event) => setGridProvider(event.target.value as GridProvider)}><option value="">Select grid provider</option><option>Endeavour</option><option>Ausgrid</option><option>Essential</option></select></Field>
            <Field label="Meter Number"><input placeholder="Enter meter number" /></Field>
            <Field label="Pole Number"><input placeholder="Enter pole number" /></Field>
            <Field label="Lot/DP Number"><input value={lotDpNumber} onChange={(event) => setLotDpNumber(event.target.value)} placeholder="Enter Lot/DP number" /></Field>
          </div></>
        );
      case "product":
        return (
          <><div className="cp-section-intro"><div><span>Step 05</span><h2>Products</h2><p>Products recorded in the signed contract.</p></div><em>Signed contract source</em></div>
          <div className="cp-contract-source"><div><span>SIGNED CONTRACT SOURCE</span><h3>YEG-001245 · Version 1</h3><p>Current inventory or pricelist changes will not alter this signed record.</p></div><div className="cp-contract-data"><article><b>Contract Status</b><strong>Signed</strong></article><article><b>Signed Contract Date</b><strong>18 Oct 2026</strong></article><article><b>Signed Contract Month</b><strong>October</strong></article><article><b>Signed Contract Year</b><strong>2026</strong></article></div></div>
          <div className="cp-system-type"><div><span>CONTRACT CONTROL FIELD</span><h3>System Type</h3><p>Captured from the signed sale. Product rows are controlled by the exact products sold, not this label alone.</p></div><strong>{contractSystemType}</strong><em>Read only</em></div>
          <div className="cp-product-groups">
            {showPvProducts && <section><header><span>PANELS</span><strong>Included in signed contract</strong></header><div><ReadOnlyField label="System Size" value="10.35 kW"/><ReadOnlyField label="No Of Panels" value={String(contractPanelCount)}/><ReadOnlyField label="Panel Model No" value="Contract Model No"/><ReadOnlyField label="Panel Brand" value="Talesun"/></div></section>}
            {showBatteryProducts && <section><header><span>BATTERY</span><strong>Included in signed contract</strong></header><div><ReadOnlyField label="Battery Size" value={`${contractBatterySizeKwh} kWh`}/><ReadOnlyField label="No Of Battery" value={String(batteryUnitCount)}/><ReadOnlyField label="Model No" value="Contract Model No"/><ReadOnlyField label="Battery Brand" value="Pylontech"/></div></section>}
            {showInverterProducts && <section><header><span>INVERTERS</span><strong>{contractInverters.length} products from signed contract</strong></header><div className="cp-inverter-list">{contractInverters.map((inverter, index) => <article key={`${inverter.brand}-${inverter.size}-${index}`}><b>Inverter {index + 1}</b><div><ReadOnlyField label="Inverter Size" value={inverter.size}/><ReadOnlyField label="Inverter Type" value={inverter.type}/><ReadOnlyField label="No Of Inverter" value="1"/><ReadOnlyField label={`Inverter ${index + 1} Brand`} value={inverter.brand}/><ReadOnlyField label="Inverter Model No" value={inverter.modelNo}/><ReadOnlyField label="Inverter Phase Type" value={inverter.phaseType}/></div></article>)}</div></section>}
            {showRackingProducts && <section><header><span>RACKING SYSTEM</span><strong>Included in signed contract</strong></header><div><ReadOnlyField label="Racking System" value="Metal Kit"/><ReadOnlyField label="No Of Rails" value={String(railCount)}/><ReadOnlyField label="No Of Racking Kits" value={String(rackingKitCount)}/><ReadOnlyField label="Racking Brand Name" value="Antai"/></div></section>}
            {showCabinetStorage && <section><header><span>CABINET</span><strong>Included in signed contract</strong></header><div><ReadOnlyField label="Cabinet Size" value="80 kWh"/><ReadOnlyField label="No Of Cabinet" value="1"/><ReadOnlyField label="Cabinet Model No" value="Contract Model No"/><ReadOnlyField label="Cabinet Brand" value="KSTAR"/></div></section>}
            {showEvCharger && <section><header><span>EV CHARGER</span><strong>Included in signed contract</strong></header><div><ReadOnlyField label="EV Charger Size" value="22 kW"/><ReadOnlyField label="No Of EV Charger" value="1"/><ReadOnlyField label="EV Charger Model No" value="Contract Model No"/><ReadOnlyField label="EV Charger Brand" value="FoxESS"/></div></section>}
          </div>
          <div className="cp-product-change-log"><div><span>PRODUCT CHANGE RECORD</span><h3>Was Product Changed?</h3><p>Management controls product changes through Approvals. The rep can view the result but cannot edit this record.</p></div><article><b>Status</b><strong>{productChangeApprovalStatus === "Approved" ? "Yes" : "No"}</strong><small>{productChangeApprovalStatus === "Approved" ? "Approved product change recorded" : "Original signed products remain active"}</small></article><article><b>Approval</b><strong>{productChangeApprovalStatus}</strong><small>Decision is controlled in Product Change Approvals</small></article><Link href="/approvals">View Approvals →</Link></div>
          </>
        );
      case "price":
        return (
          <><div className="cp-section-intro"><div><span>Step 06</span><h2>Price</h2><p>Contract price and payment details.</p></div><em>Signed contract values</em></div>
          <div className="cp-price-workbench">
            <section className="cp-price-summary">
              <header><div><span>SIGNED PRICE</span><h3>Out-of-Pocket Balance</h3></div><strong>System Price</strong></header>
              <div className="cp-price-lines" role="table" aria-label="Signed price reconciliation">
                <div role="row"><span role="cell">Total Price</span><strong role="cell">${contractTotalPrice.toLocaleString("en-AU")}</strong></div>
                <div role="row"><span role="cell">STC Value</span><strong role="cell">${contractStcValue.toLocaleString("en-AU")}</strong></div>
                <div role="row"><span role="cell">Discount Applied</span><strong role="cell">${signedPriceDiscount.toLocaleString("en-AU")}</strong></div>
                <div role="row"><span role="cell">Deposit</span><strong role="cell">${clientDeposit.toLocaleString("en-AU")}</strong></div>
              </div>
              <footer><span>OFP BALANCE</span><strong>${ofpBalance.toLocaleString("en-AU")}</strong></footer>
            </section>
            <section className="cp-price-summary cp-extra-summary">
              <header><div><span>CONTRACT EXTRAS</span><h3>Extras Balance</h3></div><strong>{contractExtras.length} Extras</strong></header>
              <div className="cp-price-lines" role="table" aria-label="Extras price reconciliation">
                <div role="row"><span role="cell">Total Extras</span><strong role="cell">${totalExtras.toLocaleString("en-AU")}</strong></div>
                <div role="row"><span role="cell">Extras Included / Discount</span><strong role="cell">${extraSummary.discountApplied.toLocaleString("en-AU")}</strong></div>
              </div>
              <div className="cp-extra-items">{contractExtras.map((extra) => <span key={extra.id}><b>{extra.name}</b><em>{extra.quantity} × ${extra.unitSaleValue.toLocaleString("en-AU")} · {extra.treatment}</em></span>)}</div>
              <footer><span>EXTRA BALANCE</span><strong>${extraBalance.toLocaleString("en-AU")}</strong></footer>
            </section>
            <section className="cp-price-combined"><article><span>OFP Balance</span><strong>${ofpBalance.toLocaleString("en-AU")}</strong></article><b>+</b><article><span>Extra Balance</span><strong>${extraBalance.toLocaleString("en-AU")}</strong></article><article className="final"><span>Final OFP Balance</span><strong>${finalOfpBalance.toLocaleString("en-AU")}</strong></article></section>
          </div>
          <div className="cp-grid-pairs cp-payment-details">
            <ReadOnlyField label="OFP Pay Mode" value={paymentMethod} note="Captured from the signed contract · read only" />
            <ReadOnlyField label="Payment Notes" value="No payment notes recorded" note="Captured from the signed contract · read only" />
          </div>
          {paymentMethod === "Finance" && <section className="cp-finance-panel">
            <header><div><span>FINANCE UPDATE</span><h3>Track the Finance Application.</h3><p>Changing this status creates a dated Activity Log entry and triggers the matching Finance/Admin update.</p></div><em>{financeStatus}</em></header>
            <div className="cp-finance-body">
              <Field label="Finance Provider" required hint="Use the provider confirmed for this application."><select value={financeProvider} onChange={(event) => setFinanceProvider(event.target.value as FinanceProvider)}>{financeProviders.map((provider) => <option key={provider}>{provider}</option>)}</select></Field>
              <Field label="Finance Status" required hint="Select one current status."><div className="cp-finance-statuses">{(["Pending", "Applied", "Not Applied", "Rejected", "New Vendor", "Approved"] as FinanceStatus[]).map((status) => <label key={status}><input type="radio" name="finance-status" checked={financeStatus === status} onChange={() => setFinanceStatus(status)} /><span>{status}</span></label>)}</div></Field>
              <Field label="Application No" required={!["Not Applied", "New Vendor"].includes(financeStatus)} hint={financeStatus === "New Vendor" ? "A Finance/Admin task will be created to establish the vendor before an application number is required." : undefined}><input value={financeApplicationNo} onChange={(event) => setFinanceApplicationNo(event.target.value)} placeholder="Enter application number" /></Field>
            </div>
            <footer><b>Automation ready</b><span>{financeStatus === "New Vendor" ? "Create a New Vendor task for Finance/Admin and keep the deal awaiting finance setup." : `Record ${financeProvider} Finance Status: ${financeStatus}${financeApplicationNo ? ` · Application ${financeApplicationNo}` : ""} in Client History and notify Finance/Admin.`}</span></footer>
          </section>}
          <div className="cp-privacy-note"><b>Management protection is active.</b><span>Internal cost, margin floors and commission logic are not shown in the rep view.</span></div></>
        );
      case "documents":
        return (
          <><div className="cp-section-intro"><div><span>Step 04</span><h2>Documents</h2><p>Client, site and signed-contract files.</p></div><em>Rep editable</em></div>
           <div className="cp-upload-grid"><div className="cp-upload"><input id="profile-file" type="file" multiple onChange={acceptFiles}/><label htmlFor="profile-file"><b>Upload Selected Files</b><span>Rename each file before uploading: Preferred Name - Document Type - Number.</span><small>Examples: {firstName || "Aaron"} - Design · {firstName || "Aaron"} - Meter 1 · {firstName || "Aaron"} - Meter 2</small></label>{fileError && <p role="alert">{fileError}</p>}</div><div className="cp-document-types"><header><div><span>Accepted Document Labels</span><small>These are upload results, not selections. A label turns green after its matching file is uploaded.</small></div><b>{documents.length} files attached</b></header><div className="cp-document-columns">{documentTypeColumns.map((column, columnIndex) => <div className="cp-document-column" key={columnIndex === 0 ? "frequent" : "other"}>{column.map((type) => { const uploaded = uploadedDocumentTypes.has(type.label); return <div key={type.label} className={`cp-document-status ${uploaded ? "uploaded" : ""}`}><span aria-hidden="true">{uploaded ? "✓" : "○"}</span><strong>{type.label}</strong><em>{uploaded ? "Uploaded" : "Awaiting upload"}</em></div>; })}</div>)}</div></div></div>
          <section className="cp-site-instructions"><header><div><span>INSTALLATION HANDOVER</span><h3>Site Instructions / Rep Advice</h3><p>Record access, placement, client requests and anything the installation team must know.</p></div><b>{siteInstructions.trim() ? "Instructions recorded" : "Awaiting instructions"}</b></header><textarea value={siteInstructions} onChange={(event) => setSiteInstructions(event.target.value)} placeholder="Example: preferred battery location, access times, pets, gates, parking, roof concerns or commitments made to the client." /><small>This note stays with the client Documents record and carries into Sale Submission.</small></section>
          <div className="cp-file-list">{documents.map((file, index) => <article key={`${file.name}-${index}`}><b>{file.name.split(".").pop()?.toUpperCase()}</b><div><strong>{file.name}</strong><span>{file.label} · Linked to {clientRecordId}</span></div><em>Ready</em></article>)}</div></>
        );
      case "activity":
        return (
          <section className="cp-activity-log open" id="activity-log">
            <section className="cp-know-client">
              <header><span>CLIENT RECORD</span><h2>Activity Log</h2><p>Confirmed client contact and follow-up entries are shown newest to oldest.</p></header>
              <div>{clientChecklist.filter((item) => item.value && item.value !== "Not Given").map((item) => <article key={item.id}><span>{item.label}</span><strong>{item.value}</strong></article>)}</div>
            </section>
            <div className="cp-activity-workspace">
              <section className="cp-activity-readonly"><span>READ ONLY · NEWEST TO OLDEST</span><h3>One Client History</h3><p>Lead Management, Deals, Approvals and Sales Submission create the notes and confirmed system events shown here. Activity Log entries cannot be edited from this page.</p></section>
              <section className="cp-rep-activity-history" aria-label="Rep client activity entries">
                <header><span>NEWEST TO OLDEST</span><h3>Client Contact Entries</h3></header>
                {repActivityEntries.length ? <div>{repActivityEntries.map((entry) => <article key={entry.id}>
                  <time>{new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time>
                  <strong>{entry.person} · {entry.source}</strong>
                  <p>{entry.detail}</p>
                  <small>{entry.followUpAt ? `Next follow-up: ${new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.followUpAt))}` : "No follow-up time recorded"}</small>
                </article>)}</div> : <p className="cp-activity-empty">No client activity has been recorded yet.</p>}
              </section>
            </div>
            <section className="cp-rep-activity-history cp-profile-history" aria-label="Profile change history">
              <header><h3>Profile Change History</h3></header>
              {currentProfileHistory.length ? <div>{currentProfileHistory.map(entry => <article key={entry.id}>
                <time dateTime={entry.at}>{formatAustralianDateTime(entry.at)}</time>
                <strong>{entry.actor} · {entry.profile.clientId}</strong>
                <p>{entry.previous ? "Updated" : "Saved"} {entry.changes?.map(change => change.label).join(", ") || "client profile"}</p>
              </article>)}</div> : <p className="cp-activity-empty">No profile changes have been recorded yet.</p>}
            </section>
          </section>
        );
      case "submission":
        if (!salesSubmissionMode) {
          const record = selectedProfile?.submission;
          if (!canViewSoldSections || !record) return null;
          const submissionPath = record.path;
          const submissionStatus = submissionPath === "approved" ? "Submitted" : "Management Review";
          const contractSigned = record.signed;
          const dealOutcome = { outcome: "Won", dealStage: "Won Deal", updatedAt: selectedProfile?.wonAt, repName: record.repName ?? "Not recorded" };
          const outcomeUpdatedAt = dealOutcome.updatedAt
            ? new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(dealOutcome.updatedAt))
            : "No deal status update recorded";
          return (
            <><div className="cp-section-intro"><div><span>CLIENT RECORD</span><h2>Client Recap</h2><p>Client details, latest note and sale history.</p></div><em>Read only</em></div>
            <section className="cp-submission-history">
              <header><div><span>Client</span><h3>{clientName}</h3></div><b>{dealOutcome.dealStage}</b></header>
              <div className="cp-submission-history-summary">
                <article><span>System Type</span><strong>{selectedProfile?.systemType || "Not recorded"}</strong></article>
                <article><span>Location</span><strong>{[clientLocation, clientSuburb].filter(Boolean).join(", ") || "Not recorded"}</strong></article>
                <article><span>Latest client note</span><strong>{selectedProfile?.lastNote || "No client note recorded"}</strong></article>
                <article><span>Rep Name</span><strong>{dealOutcome.repName}</strong></article>
                <article><span>Deal Status</span><strong>{dealOutcome.outcome ?? "Awaiting Outcome"}</strong></article>
                <article><span>Status Last Updated</span><strong>{outcomeUpdatedAt}</strong></article>
                <article><span>Contract</span><strong>{contractSigned ? "Signed contract recorded" : "Awaiting signed contract"}</strong></article>
                <article><span>Submission Path</span><strong>{submissionPath === "approved" ? "Approved Submission" : submissionPath === "management" ? "Management Approval Submission" : "Not selected"}</strong></article>
                <article><span>Last Submission Update</span><strong>{new Intl.DateTimeFormat("en-AU", {dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney"}).format(new Date(record.at))}</strong></article>
              </div>
              <div className="cp-submission-history-timeline">
                <article className="complete"><b>1</b><div><span>Signed Contract</span><strong>{contractSigned ? "Recorded" : "Awaiting"}</strong><small>Source document attached to the client record.</small></div></article>
                <article className={submissionPath ? "complete" : "current"}><b>2</b><div><span>Sale Submission</span><strong>{submissionPath ? submissionStatus : "No submission recorded"}</strong><small>{submissionPath ? "The submitted pathway and outcome are retained here." : "Use Sales Submission from the sidebar when the order is ready."}</small></div></article>
                <article className={dealOutcome.outcome ? "complete" : "pending"}><b>3</b><div><span>Outcome</span><strong>{dealOutcome.outcome ?? (manualApprovalRequested ? "Awaiting management" : "Not available")}</strong><small>Deal integration supplies the final Won, Nurture or Lost outcome.</small></div></article>
              </div>
              <Link className="cp-open-sale-submission" href={`/sales-submission?leadId=${selectedLeadId}`}>Open Sale Submission →</Link>
            </section></>
          );
        }
        if (submissionPath && submissionMessageIndex !== null) {
          const celebration = submissionMessages[submissionMessageIndex];
          return <section className={`cp-submission-success ${submissionPath}`}>
            <div className="cp-celebration-sparks" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
            <span>{submissionPath === "approved" ? "APPROVED SUBMISSION SENT" : "MANAGEMENT APPROVAL SUBMISSION SENT"}</span>
            <div className="cp-success-mark" aria-hidden="true">✓</div>
            <p className="cp-success-personal">Great work, Jack.</p>
            <h2>{celebration.title}</h2>
            <p className="cp-success-message">{celebration.message}</p>
            <div className="cp-success-summary">
              <article><b>CLIENT</b><strong>{clientName}</strong><small>The submission is recorded against this client.</small></article>
              <article><b>STATUS</b><strong>{submissionPath === "approved" ? "Approved Handover" : "Management Review"}</strong><small>{submissionPath === "approved" ? "All required checks were completed." : `${managementApprovalItems.length} outstanding items were included for review.`}</small></article>
              <article><b>NEXT MOVE</b><strong>{submissionPath === "approved" ? "Stay Connected" : "Follow Up"}</strong><small>{submissionPath === "approved" ? "Keep the client informed while management continues the handover." : "Keep chasing the outstanding items while management reviews the submission."}</small></article>
            </div>
            <blockquote className="cp-vick-note"><b>A NOTE FROM VICK</b><span>{submissionPath === "approved" ? "Projects will love you for this clean submission. This is how we look after the client and each other—great work." : "Good call raising what is missing instead of letting it slip. Keep chasing the open items and finish the handover strong."}</span></blockquote>
            <Link className="cp-success-action" href="/lead-management">Return to My Leads</Link>
            <small>Your accuracy protects the client and helps the whole team deliver.</small>
          </section>;
        }
        return (
          <><div className="cp-section-intro"><div><span>SALE SUBMISSION</span><h2>Order Review</h2><p>Check the signed order before handover.</p></div><em>Final check</em></div>
          <section className="cp-submission-review">
            <header><div><span>SALE SUBMISSION CHECKLIST</span><h3>Check Every Field Before Handover.</h3><p>Client Profile captures the information. Sale Submission is the single place where the rep verifies it.</p></div><b>{requiredProfileReviewItems.length - missingProfileReviewChecks.length}/{requiredProfileReviewItems.length} checked</b></header>
            <nav aria-label="Sale submission checklist sections">{reviewSectionKeys.map((key, index) => { const checklist = profileChecklists[key]; const complete = checklist.items.filter((item) => profileSectionChecks[item.id]).length; return <button type="button" key={key} className={submissionReviewSection === key ? "active" : complete === checklist.items.length ? "complete" : ""} onClick={() => setSubmissionReviewSection(key)}><b>{complete === checklist.items.length ? "✓" : index + 1}</b><span>{sections.find((section) => section.key === key)?.short}</span><small>{complete}/{checklist.items.length}</small></button>; })}</nav>
            <div className="cp-submission-review-body">
              <div className="cp-submission-review-title"><div><span>{sections.find((section) => section.key === submissionReviewSection)?.short.toUpperCase()}</span><h4>{activeSubmissionChecklist.description}</h4></div><b>{completedSubmissionChecks}/{activeSubmissionChecklist.items.length}</b></div>
              <div className="cp-submission-review-items">{activeSubmissionChecklist.items.map((item) => <label key={item.id} className={profileSectionChecks[item.id] ? "checked" : ""}><input type="checkbox" checked={Boolean(profileSectionChecks[item.id])} onChange={() => setProfileSectionChecks((current) => ({ ...current, [item.id]: !current[item.id] }))} /><span><b>{item.label}</b><small>{item.value}</small></span><em>{profileSectionChecks[item.id] ? "Checked" : "Review"}</em></label>)}</div>
            </div>
          </section>
          <section className="cp-final-submission">
            <header><span>FINAL REP DECLARATION</span><h3>Confirm the Sale Before Handover.</h3><p>This confirmation applies to either submission path below.</p></header>
            <label className="cp-final-disclaimer"><input type="checkbox" checked={repDeclaration} disabled={dealSubmitted} onChange={() => setRepDeclaration((current) => !current)} /><span><b>Rep Disclaimer</b>I confirm that I have reviewed the available sale information, every completed item is correct and accurate, every outstanding item is recorded, and missing items remain my responsibility until supplied.</span></label>
            <div className="cp-submission-choice-tabs">
              <article className={reviewCompleteForApproval ? "ready" : "blocked"}>
                <span>ALL REQUIRED CHECKS COMPLETE</span><h4>Approved Submission</h4><p>{reviewCompleteForApproval ? "All section checks, mandatory documents and any required Finance approval are complete." : "This option unlocks only after every required check is complete."}</p>
                <button className="primary" type="button" disabled={!approvedSubmissionReady || dealSubmitted} onClick={() => reviewSubmission("approved")}>{dealSubmitted ? "Approved Submission Sent" : repDeclaration ? "Review Approved Submission" : "Accept Disclaimer First"}</button>
              </article>
              <article className={!reviewCompleteForApproval ? "attention" : "not-required"}>
                <span>OUTSTANDING ITEMS REQUIRE REVIEW</span><h4>Management Approval Submission</h4><p>{reviewCompleteForApproval ? "No management exception is currently required." : `${managementApprovalItems.length} outstanding items will be sent to management without being marked complete.`}</p>
                {!reviewCompleteForApproval && <ul>{managementApprovalItems.slice(0, 6).map((item) => <li key={item}>{item}</li>)}</ul>}
                <button className="exception" type="button" disabled={reviewCompleteForApproval || !repDeclaration || dealSubmitted || manualApprovalRequested} onClick={() => reviewSubmission("management")}>{manualApprovalRequested ? "Management Approval Submitted" : repDeclaration ? "Review Management Approval Request" : "Accept Disclaimer First"}</button>
              </article>
            </div>
            {manualApprovalRequested && <small className="cp-submission-confirmation">Recorded under Approvals → Submission Approvals. Every outstanding item remains visible and assigned to the rep until supplied and verified.</small>}
          </section></>
        );
    }
  }

  if (selectionState === "loading") return <main><p role="status">Opening client profile…</p></main>;
  if (selectionState === "missing") return <main><h1>Lead not found</h1><Link href="/lead-management">Return to Lead Management</Link></main>;

  return (
    registerOpen && !salesSubmissionMode ? <main className="cp-app cp-register-app cp-profile-theme">
      <aside className="cp-sidebar">
        <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active="client-profile" view="rep" />
        <div className="cp-sidebar-message"><span>YOUR CLIENT. YOUR NEXT MOVE.</span><strong>We&apos;ll Keep the Path Clear.</strong></div>
        <div className="cp-user"><b>JR</b><div><strong>Jack</strong><span>Sales Representative</span></div></div>
      </aside>
      <section className="cp-workspace">
        <header className="cp-topbar"><div><span>SALES MATRIX</span><strong>Client Profile</strong></div></header>
        <div className="cp-content cp-register-content">
          <section className="cp-register-hero"><div><h1>Client Register</h1><p>Profiles are filed under Preferred Name.</p></div></section>
          <div className="cp-client-directory">
            <section className="cp-client-summary" aria-labelledby="cp-my-clients">
            <header><h2 id="cp-my-clients">MY CLIENTS</h2></header>
            <nav className="cp-register-statuses" aria-label="Filter clients by status"><div>{([['All', 'All Status'], ['Leads', 'Active Leads'], ['Deal', 'Active Deals'], ['Sale', 'Won Deals'], ['Nurture', 'Nurture'], ['Lost', 'Lost']] as const).map(([stage, label]) => <button key={stage} type="button" aria-pressed={registerStage === stage} className={registerStage === stage ? "active" : ""} onClick={() => { setRegisterStage(stage); setRegisterPage(1); }}><span>{label}</span><strong>{stage === "All" ? matchingProfiles.length : matchingProfiles.filter(profile => profile.stage === stage).length}</strong></button>)}</div></nav>
            </section>
            <form className="cp-register-search" aria-label="Search clients" onSubmit={event => {
              event.preventDefault();
              setRegisterQuery(draftQuery);
              setAppliedMonths(draftMonths);
              setRegisterClientType(draftClientType);
              setRegisterYear(draftYear);
              setRegisterPage(1);
              if (monthFilter.current) monthFilter.current.open = false;
            }}>
              <label className="cp-client-search-box"><span>Search Clients</span><input type="search" value={draftQuery} onChange={event => setDraftQuery(event.target.value)} placeholder="Search by Client Name, Phone No, Address or Suburb" /></label>
              <details ref={monthFilter} className="cp-month-filter" data-close-on-outside="true" data-selection="multiple">
                <summary><span>Month</span><strong>{selectedMonthLabels.length > 1 ? `${selectedMonthLabels.length} selected` : selectedMonthLabels[0] ?? "Select months"}</strong></summary>
                <div className="cp-month-options" role="group" aria-label="Months">
                  {registerMonths.map(({ key, label }) => <label key={key}>
                    <input type="checkbox" checked={selectedDraftMonths.includes(key)} onChange={event => {
                      const checked = event.target.checked;
                      setDraftMonths(current => {
                        const source = current ?? [currentMonth];
                        const next = checked ? [...source, key] : source.filter(month => month !== key);
                        return next.length === 1 && next[0] === currentMonth ? null : next;
                      });
                    }} />
                    <span>{label}</span>
                  </label>)}
                </div>
              </details>
              <label><span>{CLIENT_TYPE_LABEL}</span><select value={draftClientType} onChange={event => setDraftClientType(event.target.value as SiteType | "")}>
                <option value="">All client types</option>
                {clientTypes.map(type => <option key={type}>{type}</option>)}
              </select></label>
              <label className="cp-search-year"><span>Year Won</span><select value={draftYear} onChange={event => setDraftYear(event.target.value)}>
                <option value="All">All Years</option>
                {Array.from(new Set(["2026", "2027", "2028", "2029", "2030", ...registerProfiles.flatMap(profile => profile.wonAt ? [profile.wonAt.slice(0, 4)] : [])])).sort().map(year => <option key={year}>{year}</option>)}
              </select></label>
              <button className="primary" type="submit" disabled={!selectedDraftMonths.length}>Submit</button>
              <button className="secondary" type="button" onClick={() => {
                setDraftQuery(""); setRegisterQuery("");
                setDraftMonths(null); setAppliedMonths(null);
                setDraftClientType(""); setRegisterClientType("");
                setDraftYear("All"); setRegisterYear("All");
                setRegisterStage("All"); setRegisterPage(1);
              }}>Clear</button>
            </form>
            <section className="cp-client-records" aria-label="Client register">
            <div className="cp-register-table" role="region" aria-label="Scrollable client register" tabIndex={0}>
              <table aria-label="Client profiles">
                <colgroup><col className="cp-client-column" /><col span={7} /></colgroup>
                <thead><tr>{["Client Name", "Client ID", "Status", "System Type", CLIENT_TYPE_LABEL, "Creation Log", "Last Update", "View Details"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{visibleRegisterProfiles.map((profile) => {
                  const name = profile.preferredName || "New Client";
                  const phoneValue = profile.phone?.trim() ?? "";
                  const phone = phoneValue.replace(/[^+\d]/g, "");
                  const hasPhone = /^\+?\d+$/.test(phone);
                  const email = profile.email?.trim() ?? "";
                  const emailHref = /^[^@\s]+@[^@\s]+$/.test(email) ? "mailto:" + email.split("@").map(encodeURIComponent).join("@") : "";
                  const fullAddress = [profile.address, profile.suburb, profile.postcode].map(part => part?.trim()).filter(Boolean).join(" ");
                  const recordLead = profile.leadId ? workspaceMeetings[profile.leadId] : undefined;
                  const lastUpdate = latestTimestamp(lastProfileUpdate.get(profile.clientId), recordLead?.lastUpdatedAt);
                  const clientType = clientTypeFor(profile);
                  const openClient = () => void admitSelection(() => openSavedProfile(profile));
                  const contacts: ClientContact[] = [
                    { label: "Call", icon: "☎", value: phoneValue, href: hasPhone ? `tel:${phone}` : "", action: "Call number" },
                    { label: "SMS", icon: "▣", value: phoneValue, href: hasPhone ? `sms:${phone}` : "", action: "Open SMS" },
                    { label: "Email", icon: "✉", value: email, href: emailHref, action: "Open email app" },
                    { label: "Address", icon: "⌖", value: fullAddress, href: fullAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}` : "", action: "Open in Maps" },
                  ];
                  return <tr key={profile.clientId}>
                    <th scope="row"><div className="cp-client-identity">
                      <button type="button" className="cp-client-name" onClick={openClient} title={name}>{name}</button>
                      <div className="cp-client-icons" role="group" aria-label={`Contact ${name}`}>
                        {contacts.map(contact => contact.href
                          ? <button key={contact.label} type="button" aria-label={`Show ${contact.label.toLowerCase()} details for ${name}`} aria-haspopup="dialog" title={contact.label} onClick={() => setSelectedContact({ contact, client: name })}>{contact.icon}</button>
                          : <span key={contact.label} aria-label={`${contact.label} unavailable`} role="img" title={`${contact.label} unavailable`}>{contact.icon}</span>)}
                      </div>
                    </div></th>
                    <td>{profile.isSample ? <span title="No Client ID assigned" aria-label="No Client ID assigned">—</span> : profile.clientId}</td>
                    <td><span className={`cp-value-badge cp-stage ${profile.stage.toLowerCase()}`}>{profile.stage === "Sale" ? "Won" : profile.stage}</span></td>
                    <td><span className="cp-value-badge cp-classification-badge" title={profile.systemType}><span>{profile.systemType}</span></span></td>
                    <td><span className="cp-value-badge cp-classification-badge">
                      {clientType ? <span>{clientType}</span> : <span aria-label="Client Type not recorded">—</span>}
                    </span></td>
                    <td><time dateTime={profile.creationDate}>{formatAustralianDateTime(profile.creationDate)}</time></td>
                    <td>{lastUpdate ? <time dateTime={lastUpdate}>{formatAustralianDateTime(lastUpdate)}</time> : <span aria-label="No update recorded">—</span>}</td>
                    <td><button className="cp-open-client" type="button" onClick={openClient} aria-label={`View Client Details · ${name}`}>View details →</button></td>
                  </tr>;
                })}{!filteredRegisterProfiles.length && <tr><td className="cp-register-empty" colSpan={8}>No client profile matches this search.</td></tr>}</tbody>
              </table>
            </div>
            <footer className="cp-register-pagination"><span>Showing {filteredRegisterProfiles.length ? (currentRegisterPage - 1) * 20 + 1 : 0}–{Math.min(currentRegisterPage * 20, filteredRegisterProfiles.length)} of {filteredRegisterProfiles.length} clients</span><div><button type="button" aria-label="Previous clients" disabled={currentRegisterPage <= 1} onClick={() => setRegisterPage(currentRegisterPage - 1)}>← Previous</button><strong>Page {currentRegisterPage} of {registerPageCount}</strong><button type="button" aria-label="Next clients" disabled={currentRegisterPage >= registerPageCount} onClick={() => setRegisterPage(currentRegisterPage + 1)}>Next →</button></div></footer>
            </section>
          </div>
        </div>
      </section>
      {selectedContact && <ClientContactDialog {...selectedContact} onClose={() => setSelectedContact(null)} />}
    </main> : <main className={`cp-app${salesSubmissionMode ? "" : " cp-profile-theme"}`} onClickCapture={cancelRegisterReturn} onChangeCapture={cancelRegisterReturn}>
      <aside className="cp-sidebar">
        <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active={salesSubmissionMode ? "sales-submission" : "client-profile"} view="rep" />
        <div className="cp-sidebar-message"><span>YOUR CLIENT. YOUR NEXT MOVE.</span><strong>We&apos;ll Keep the Path Clear.</strong></div>
        <div className="cp-user"><b>JR</b><div><strong>Jack</strong><span>Sales Representative</span></div></div>
      </aside>

      <section className="cp-workspace">
        <header className={`cp-topbar ${bookingOpen ? "focused" : ""}`}><div><span>{salesSubmissionMode ? "SALE SUBMISSION" : "CLIENT PROFILE"}</span><strong>{salesSubmissionMode ? "Review and submit the signed order." : `Preferred Name · ${clientName || "New Client"}`}</strong></div></header>
        <div className="cp-content">
          <section className="cp-hero">
            <div><span>{leadStatus.toUpperCase()} · {salesSubmissionMode ? "SIGNED ORDER REVIEW" : leadBookedAt ? "MEETING BOOKED" : "CLIENT RECORD"}</span><h1>{salesSubmissionMode ? legalClientName : clientName}</h1><p>{salesSubmissionMode ? "Legal Name from the source document · check the signed sale information before handover." : `${clientRecordId} · ${selectedLeadId}`}</p></div>
          </section>

          {!salesSubmissionMode && <nav className="cp-client-actions" aria-label="Client actions">
            {returnToLeadId && <Link href={`/rep-leads?leadId=${encodeURIComponent(returnToLeadId)}`}>← Back to Lead Management</Link>}
            <button type="button" className="secondary" onClick={returnToRegister}>← All Clients</button>
            {!clientRecordId.startsWith("SAMPLE-") && <button type="button" className={bookingOpen ? "active" : ""} onClick={() => showProfileBooking(!bookingOpen)}>Book a Meeting <b>▦</b></button>}
            {bookingOpen && <button type="button" onClick={() => showProfileBooking(false)}>Back to Client Profile →</button>}
          </nav>}

          {!salesSubmissionMode && bookingOpen && <section className="cp-client-booking" id="book-meeting">
            <header><div><span>BOOK A MEETING</span><h2>Confirm an Available Time With {clientName}.</h2><p>Unavailable times are already blocked by another meeting.</p></div><b>Jack&apos;s Calendar</b></header>
            <div className="cp-client-booking-date"><Field label="Meeting Date · Sydney time" required><input type="date" value={meetingDate} min={currentSydneyDateInput()} onChange={(event) => { setMeetingDate(event.target.value); setMeetingTime(""); }} /></Field>{leadBookedAt && <p><b>Current booking</b>{formatAustralianDateTime(leadBookedAt)}</p>}</div>
            <div className="cp-client-time-slots" aria-label="Available meeting times">{clientMeetingTimes.map((time) => { const booked = blockedClientMeetingSlots.has(time); return <button key={time} type="button" disabled={booked || !meetingDate || meetingDate < currentSydneyDateInput()} className={meetingTime === time ? "selected" : ""} onClick={() => setMeetingTime(time)}><strong>{time}</strong><span>{booked ? "Booked" : "Available"}</span></button>; })}</div>
            <footer><span>{meetingTime ? `${meetingDate} · ${meetingTime}` : "Choose an available time above."}</span><button type="button" disabled={!meetingTime} onClick={reviewClientMeeting}>Review Meeting</button></footer>
          </section>}

          {!bookingOpen && <div className={`cp-layout${salesSubmissionMode ? "" : " cp-layout-with-navigation"}`}>
            {!salesSubmissionMode && (
              <nav className="cp-flow" aria-label="Client profile sections">
                {sections.map((section, index) => {
                  const complete = isSectionComplete(section.key);
                  const locked = !canViewSoldSections && ["product", "price", "submission"].includes(section.key);
                  const selected = section.key === activeSection;
                  return (
                    <button type="button" key={section.key} disabled={locked} aria-current={selected ? "step" : undefined}
                      data-complete={!locked && complete ? "" : undefined}
                      aria-label={locked ? `${section.short} locked until the deal is won and submitted` : section.short}
                      className={locked ? "locked" : selected ? "active" : complete ? "complete" : ""}
                      onClick={() => openProfileSection(section.key)}>
                      <b aria-hidden="true">{locked ? "🔒" : complete ? "✓" : index + 1}</b><span>{section.short}</span>
                    </button>
                  );
                })}
                {isWonDeal && <button type="button" className={`cp-progress-link${activeSection === "installation-progress" ? " active" : ""}`}
                  aria-current={activeSection === "installation-progress" ? "page" : undefined}
                  onClick={() => openProfileSection("installation-progress")}>
                  Installation Progress
                </button>}
              </nav>
            )}
            <div className={`cp-profile-body ${activeSection === "submission" ? "submission-view" : activeSection === "documents" ? "documents-view" : "profile-view"}`}>
              <section className="cp-card" key={activeSection}>{sectionBody()}{!salesSubmissionMode && !["activity", "submission", "installation-progress"].includes(activeSection) && <footer className="cp-actions"><button className="secondary" disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)}>← Previous</button><span role="status">{profileSaveMessage || (activeSection === "grid" && !nmiValidationComplete ? nmiError : activeSection === "documents" && !canViewSoldSections ? "Product and Price open after the deal is won and submitted." : `Filed under ${clientName || "New Client"}`)}</span><button className="save" type="button" onClick={() => saveCurrentProfile()}>Save</button><button className="primary" disabled={activeIndex === sections.length - 1 || (activeSection === "grid" && !nmiValidationComplete) || (activeSection === "documents" && !canViewSoldSections)} onClick={() => saveCurrentProfile(() => goTo(activeIndex + 1))}>Save &amp; Continue →</button></footer>}</section>
            </div>
          </div>}
        </div>
        <div className="cp-watermark" aria-hidden="true">JACK · REP VIEW · {todaySydneyLabel}</div>
      </section>
      {pendingChange && <ConfirmClientChange change={pendingChange} client={clientName} onCancel={() => setPendingChange(null)} />}
    </main>
  );
}

export default function ClientProfilePage() {
  return <ClientProfileWorkspace />;
}
