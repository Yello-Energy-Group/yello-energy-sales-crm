"use client";

import { checkSalePrice, financeState, requestDiscount, priceReviewFields, signedPriceInput, type PriceResult } from "@/lib/pricing/sale-price";
import { SaleInventory } from "@/app/sales-submission/inventory-context";
import { productIssues } from "@/lib/sale-inventory";
import { useContext } from "react";
import { RepSidebarFooter } from "@/components/rep-sidebar-footer";
import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { DraftRegister, draftKey, readDraft } from "@/app/sales-submission/draft-register";
import { isBlank, missingClientFields, missingGridFields, missingProjectFields } from "@/app/sales-submission/client-requirements";
import { OrderReview, reviewGroups, type OrderStep } from "@/app/sales-submission/order-review";
import { SubmissionTabs } from "@/app/sales-submission/tabs";
import { ClientRegisterBack } from "@/components/client-register-back";
import { locateReturnedClient, readClientRegisterReturn, rememberClientRegister, type ClientRegisterReturn, type RegisterStageTab, type SaleRegisterView } from "@/lib/client-register-return";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { registerMonths, registerYears, sydneyRecordDate } from "@/lib/register-period";
import { clientProfileStorageKey, defaultClientId, defaultLeadId, readClientProfileHistory, readSavedProfiles, recordClientProfile, type ClientProfileChange } from "@/lib/client-foundation";
import { reserveRepNumber } from "@/lib/leads/rep-numbering";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/review-link";
import { applyLeadReactivation, loadPreviewDeals, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import { buildClientRegister, clientIdForLead, clientPipelineStatuses, clientRegisterStages, type ClientRegisterRow, type ClientRegisterStage, type ClientRegisterStatus } from "@/lib/client-register";
import { dealWork } from "@/lib/deal-reminders";
import { seedJackLocalDeals } from "@/lib/leads/jack-local-deals";
import { hostedReview } from "@/lib/hosting/profile";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { ChangeEvent, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { dealIdForLead, dealOutcomeStorageKey, findWonDeal, type StoredDealOutcome } from "@/lib/deal-outcome";
import { getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import { dealFileKey, documentTypeRules, orderDocumentRequirements, type DocumentType } from "@/lib/order-document-types";
import { readClientFiles, saveClientFiles } from "@/lib/client-document-files";
import { getProductGroupsForSystemType, contractSystemTypes, type ContractSystemType } from "@/lib/product-system-groups.mjs";
import { appendLeadWorkEntry, attributedLeadWorkEntries, loadCreatedRepLeads, loadQualifiedLeads, loadLeadWorkEntries, loadRepWorkspace, resolveProfileLead, updateStoredLead } from "@/lib/leads/rep-workspace-storage";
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
type SiteVisitStatus = "Remote Site Visit" | "Visit Done" | "Visit Post Contract" | "Visit Pre Contract" | "Scheduled Visit" | "Request Inspection" | "Visit not Required";
type RemoteVisitOption = "Pictures Given" | "Video Given" | "Video Call" | "Google View" | "Request Inspection";
type GridConnection = "New Connect" | "Existing Connect" | "Upgrade Connect" | "Not Given";
type GridProvider = "" | "Endeavour" | "Ausgrid" | "Essential";
type PaymentMethod = "Cash" | "Bank" | "Bank + Cash" | "Finance";
type FinanceProvider = "Plenti" | "Brighte" | "Energy Eaze" | "Creditex" | "NSW Rebate - Plenti" | "NSW Rebate - Brighte";
type FinanceStatus = "Pending" | "Applied" | "Not Applied" | "Rejected" | "New Vendor" | "Approved";
type ExtraTreatment = "Charged" | "Included";
type SubmissionPath = "approved" | "management";
type RepActivitySource = "Call" | "SMS" | "WhatsApp" | "Email" | "Face to Face" | "Calendar" | "Lead Management" | "System" | "Change Field";
type RepActivityEntry = {
  id: string;
  createdAt: string;
  person: string;
  source: RepActivitySource;
  detail: string;
  followUpAt?: string;
};

type ClientStage = "Leads" | "Deal" | "Sale" | "Nurture" | "Lost";
const registerStageTabs = ["All", ...clientRegisterStages] as const;
const registerStageLabels: Record<RegisterStageTab, string> = {
  All: "All Clients",
  Prospect: "Prospects",
  Deal: "Deals",
  Sale: "Sale Won",
};
type ClientProfileSummary = {
  siteType?: SiteType;
  nmi?: string;
  nmiStatus?: string;
  retailerName?: string;
  meterNumber?: string;
  poleNumber?: string;
  lotDpNumber?: string;
  gridProvider?: GridProvider;
  phaseType?: string;
  gridConnection?: GridConnection;
  buildingType?: string;
  strataManagedChoice?: StrataManagedChoice;
  roofType?: string;
  backupProtection?: StrataManagedChoice;
  complexInstallation?: StrataManagedChoice;
  siteVisitStatus?: SiteVisitStatus | "";
  siteVisitNotes?: string;
  remoteChecks?: string;
  inspectedItems?: string;
  height?: string;
  clientId: string;
  leadId?: string;
  preferredName: string;
  legalName: string;
  contact2?: string;
  email2?: string;
  companyName?: string;
  businessName?: string;
  position?: string;
  abn?: string;
  phone: string;
  email: string;
  address: string;
  suburb: string;
  postcode: string;
  systemType: ContractSystemType | "";
  signedSaleReview?: {
    packageId?: string;
    productIds?: string[];
    productFields: { id: string; label: string; value: string }[];
    priceFields: { id: string; label: string; value: string }[];
  };
  finance?: { method: PaymentMethod; provider: FinanceProvider; status: FinanceStatus; applicationNo: string };
  siteInstructions?: string;
  stage: ClientStage;
  creationDate: string;
  wonAt?: string;
  submission?: { at: string; path: SubmissionPath; awaitingFinance?: boolean; priceCheck?: PriceResult; signed: boolean; repName?: string; dealId?: string };
  submissionDecision?: { requestAt: string; at: string; status: "Approved · Outstanding Items" | "Returned to Rep"; note: string };
  lastActivity: string | null;
  lastNote: string;
};

type PendingClientChange = { title: string; values: ClientProfileChange[]; confirm: () => void };
const contactIcons = {
  Phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.9 19.9 0 0 1-8.7-3.1 19.5 19.5 0 0 1-6-6A19.9 19.9 0 0 1 2 4.1 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7l.6 2.8a2 2 0 0 1-.5 2.1L7.8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5l2.8.6a2 2 0 0 1 2 2.2Z" />,
  Email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  Location: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
};
type ClientContact = { label: keyof typeof contactIcons; value: string; href: string; action: string };

const editableProfileFields = [
  ["companyName","Company name"], ["businessName","Business name"], ["position","Position"], ["abn","ABN"],
  ["contact2","Contact 2"], ["email2","Email 2"],
  ["preferredName", "Preferred name"], ["legalName", "Legal name"], ["phone", "Contact number"], ["email", "Email"],
  ["address", "Install address"], ["suburb", "Suburb"], ["postcode", "Postcode"], ["nmi", "NMI"],
  ["gridConnection","Connection type"], ["buildingType","Building type"], ["strataManagedChoice","Strata managed"],
  ["roofType","Roof type"], ["complexInstallation","Complex installation"], ["backupProtection","Backup Protection"], ["siteVisitStatus","Site visit"], ["siteVisitNotes","Site visit notes"], ["remoteChecks","Remote site visit"], ["inspectedItems","Inspection checks"],
  ["nmiStatus","NMI status"], ["retailerName","Retailer name"], ["meterNumber","Meter number"],
  ["poleNumber","Pole number"], ["lotDpNumber","Lot/DP number"],
  ["gridProvider", "Grid provider"], ["phaseType", "Phase type"], ["height", "Storey"], ["systemType", "System type"],
  ["siteInstructions", "Project Notes"], ["siteType", CLIENT_TYPE_LABEL],
] as const;
const criticalProfileFields = new Set(["Legal name", "Install address", "Suburb", "Postcode", "NMI", "Grid provider", "Phase type", "Storey", "System type", CLIENT_TYPE_LABEL, "Finance"]);

function describeFinance(finance: ClientProfileSummary["finance"]) {
  if (!finance) return "";
  return finance.method === "Finance" ? [finance.provider, finance.status, finance.applicationNo].filter(Boolean).join(" · ") : finance.method;
}

function describeSubmission(submission: ClientProfileSummary["submission"]) {
  if (!submission) return "No submission recorded";
  if (submission.awaitingFinance) return "Awaiting Finance Approval";
  return submission.path === "approved" ? "Approved submission" : "Management approval requested";
}

function ConfirmClientChange({ change, client, onCancel }: { change: PendingClientChange; client: string; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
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
      <button type="button" className="primary" disabled={saving || Boolean(error)} onClick={async () => {
        if (!reviewed) { setReviewed(true); return; }
        setSaving(true);
        try { await change.confirm(); onCancel(); }
        catch (failure) { setError(failure instanceof Error ? failure.message : "The change could not be recorded."); }
        finally { setSaving(false); }
      }}>{reviewed ? "Confirm change" : "Continue to confirmation"}</button>
    </footer>
  </dialog>;
}

function ClientContactDialog({ contact, client, onClose }: { contact: ClientContact; client: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const opensMap = contact.label === "Location";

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
  revision?: string;
  name: string;
  label: DocumentType;
  previewUrl?: string;
  mime?: string;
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




const sydneyClock = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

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
  return crmDateFormatter({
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
  return attributedLeadWorkEntries(loadLeadWorkEntries().filter(entry => entry.leadId === leadId)).map((entry): RepActivityEntry => ({
    id: entry.id,
    createdAt: entry.createdAt,
    person: entry.actor,
    source: entry.contactMethod ?? (entry.kind === "Call" ? "Call" : entry.kind === "Meeting" ? "Calendar"
      : ["Status", "Follow-up", "Lead Details"].includes(entry.kind) ? "Change Field"
      : entry.actor === "System" ? "System" : "Lead Management"),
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
const commonDocumentTypes: DocumentType[] = ["Electricity Bill", "Meter Pic", "Site Legend", "PV Design", "Battery Location", "Build Plan", "Interval Data"];
const documentTypeColumns = [
  commonDocumentTypes.map((label) => documentTypeRules.find((type) => type.label === label)!),
  documentTypeRules.filter((type) => !commonDocumentTypes.includes(type.label)),
];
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

function ClientProfileWorkspace({ mode = "profile" }: { mode?: "profile" | "sales-submission" }) {
  return <Suspense fallback={null}><ProfileFromUrl mode={mode} /></Suspense>;
}

function ProfileFromUrl({ mode }: { mode: "profile" | "sales-submission" }) {
  const params = useSearchParams();
  const query = params.toString();
  const token = mode === "profile" ? params.get("registerReturn") : null;
  const [restored, setRestored] = useState<{ token: string; context: ClientRegisterReturn | null }>();
  useEffect(() => {
    if (token) setRestored({ token, context: readClientRegisterReturn(token) });
  }, [token]);
  const loadSample = mode === "sales-submission" && previewRepName(params.get("rep")) === "Jack" && process.env.NODE_ENV === "development" && !hostedReview;
  const [sampleState, setSampleState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    if (!loadSample) return;
    let active = true;
    const prepare = ["localhost","127.0.0.1"].includes(window.location.hostname) ? seedJackLocalDeals(true) : Promise.resolve();
    prepare.then(() => { if (active) setSampleState("ready"); }, () => { if (active) setSampleState("error"); });
    return () => { active = false; };
  }, [loadSample]);
  if (loadSample && sampleState === "loading") return <p role="status">Opening Sales Submission…</p>;
  if (token && restored?.token !== token) return null;
  return <ProfileDetails key={query} query={query} mode={mode} returnContext={token ? restored?.context : undefined} />;
}

function ProfileDetails({ query, mode, returnContext }: { query: string; mode: "profile" | "sales-submission"; returnContext?: ClientRegisterReturn | null }) {
  const params = useMemo(() => new URLSearchParams(query), [query]);
  const [selectionState, setSelectionState] = useState<"loading" | "ready" | "missing">(params.has("leadId") || mode === "sales-submission" ? "loading" : "ready");
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const salesSubmissionMode = mode === "sales-submission";
  const router = useRouter();
  const account = previewRepName(returnContext?.rep ?? params.get("rep"));
  const fromWorkLead = !salesSubmissionMode && params.get("from") === "rep-leads" && params.has("leadId");
  const registerReturnToken = salesSubmissionMode ? params.get("registerReturn") : null;
  const saleBoardParams = new URLSearchParams({ rep: account, tab: "new" });
  if (registerReturnToken) saleBoardParams.set("registerReturn", registerReturnToken);
  const saleBoardHref = "/sales-submission?" + saleBoardParams;
  const returnDeal = !salesSubmissionMode && params.get("from") === "sales-submission" ? params.get("dealId") : null;
  const management = !salesSubmissionMode && (returnContext?.management ?? (params.get("view") === "management"));
  const hasRecordSelection = (salesSubmissionMode || !params.has("registerReturn")) &&
    (params.has("leadId") || params.get("activity") === "open" || params.get("view") === "details");
  const [registerOpen, setRegisterOpen] = useState(!hasRecordSelection);
  const [clientRegister, setClientRegister] = useState<ReturnType<typeof buildClientRegister>>({ rows: [], sales: [] });
  const [stageTab, setStageTab] = useState<RegisterStageTab>(returnContext?.stageTab ?? "All");
  const [draftStageTab, setDraftStageTab] = useState<RegisterStageTab>(returnContext?.stageTab ?? "All");
  const [saleRegisterView, setSaleRegisterView] = useState<SaleRegisterView>(returnContext?.saleView ?? "Won");
  const [returnedProfile, setReturnedProfile] = useState<ClientRegisterRow>();
  const [locateReturnedProfile, setLocateReturnedProfile] = useState(false);
  const restoreRegisterView = useRef(Boolean(returnContext));
  const returnedRow = useRef<HTMLTableRowElement>(null);
  const [linkedDealWon, setLinkedDealWon] = useState(false);
  const [registerQuery, setRegisterQuery] = useState(returnContext?.query ?? "");
  const [registerStage, setRegisterStage] = useState<ClientRegisterStatus | "All">(returnContext?.status ?? "All");
  const [currentMonth, setCurrentMonth] = useState(() => getSydneyMonthCycle().month.slice(5));
  const [appliedMonths, setAppliedMonths] = useState<string[] | null>(returnContext?.months ?? null);
  const [draftMonths, setDraftMonths] = useState<string[] | null>(returnContext?.months ?? null);
  const monthDropdown = useRef<HTMLFieldSetElement>(null);
  const [registerClientType, setRegisterClientType] = useState<SiteType | "">(returnContext?.clientType ?? "");
  const [draftClientType, setDraftClientType] = useState<SiteType | "">(returnContext?.clientType ?? "");
  const [registerYear, setRegisterYear] = useState(returnContext?.year ?? "All");
  const [draftYear, setDraftYear] = useState(returnContext?.year ?? "All");
  const [draftQuery, setDraftQuery] = useState(returnContext?.query ?? "");
  const [registerPage, setRegisterPage] = useState(returnContext?.page ?? 1);
  const [profileOutdated,setProfileOutdated] = useState(false);
  const [savedProfiles, setSavedProfiles] = useState<ClientProfileSummary[]>([]);
  const [clientRecordId, setClientRecordId] = useState(defaultClientId);
  const [profileCreatedAt, setProfileCreatedAt] = useState("2026-10-18T09:00:00+11:00");
  const [activeSection, setActiveSection] = useState<ProfileSection>(salesSubmissionMode ? "submission" : "client");
  const [siteType, setSiteType] = useState<SiteType | "">("Residential");
  const [commercialBuilding,setCommercialBuilding] = useState("");
  const inventory = useContext(SaleInventory);
  const [backupProtection, setBackupProtection] = useState<StrataManagedChoice>("");
  const [complexInstallation,setComplexInstallation] = useState<StrataManagedChoice>("");
  const [roofType,setRoofType] = useState("");
  const [siteVisitNotes,setSiteVisitNotes] = useState("");
  const [siteVisitStatus, setSiteVisitStatus] = useState<SiteVisitStatus | "">("");
  const [residentialBuildingType, setResidentialBuildingType] = useState<ResidentialBuildingType[]>([]);
  const [strataManagedChoice, setStrataManagedChoice] = useState<StrataManagedChoice>("");
  const [siteInspectionChecks, setSiteInspectionChecks] = useState<Record<string, boolean>>({});
  const [remoteVisitOptions, setRemoteVisitOptions] = useState<RemoteVisitOption[]>([]);
  const [projectSystemType, setProjectSystemType] = useState<ContractSystemType | "">("");
  const [gridConnection, setGridConnection] = useState<GridConnection>("Not Given");
  const [phaseType, setPhaseType] = useState("");
  const [height, setHeight] = useState("");
  const [nmi, setNmi] = useState("");
  const [gridProvider, setGridProvider] = useState<GridProvider>("");
  const [meterNumber,setMeterNumber] = useState("");
  const [poleNumber,setPoleNumber] = useState("");
  const [nmiNotIssued,setNmiNotIssued] = useState(false);
  const newConnection = gridConnection === "New Connect";
  const pendingNmi = newConnection && !nmi && nmiNotIssued;
  const [retailerName, setRetailerName] = useState("");
  const [lotDpNumber, setLotDpNumber] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [clientName, setClientName] = useState("");
  const [companyName,setCompanyName] = useState("");
  const [businessName,setBusinessName] = useState("");
  const [position,setPosition] = useState("");
  const [abn,setAbn] = useState("");
  const [legalClientName, setLegalClientName] = useState("");
  const [contact2,setContact2] = useState("");
  const [email2,setEmail2] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientLocation, setClientLocation] = useState("");
  const [clientSuburb, setClientSuburb] = useState("");
  const [clientPostcode, setClientPostcode] = useState("");
  const [selectedLeadNumber, setSelectedLeadNumber] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState(defaultLeadId);
  const workLeadParams = new URLSearchParams({ leadId: selectedLeadId, rep: account, tab: "work" });
  if (params.get("returnView") === "queue") workLeadParams.set("view", "queue");
  const [leadStatus, setLeadStatus] = useState<LeadStatus>("New Lead");
  const [leadBookedAt, setLeadBookedAt] = useState<string | undefined>();
  const [documentsByClient, setDocumentsByClient] = useState<Record<string, ClientDocument[]>>({});
  const [reviewDealId,setReviewDealId] = useState("");
  const documentOwner = salesSubmissionMode ? (reviewDealId ? dealFileKey(reviewDealId) : "") : clientRecordId;
  const [fileRevision,setFileRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    if (!documentOwner) return;
    readClientFiles(documentOwner).then(files => {
      if (!active) return;
      setFileError("");
      const restored = files.filter(row => row.file.size > 0).map(({name,label,file,revision}) => {
        const previewUrl = URL.createObjectURL(file);
        urls.push(previewUrl);
        return {name,label:label as DocumentType,previewUrl,mime:file.type,revision:revision ?? name};
      });
      setDocumentsByClient(current => ({...current,[documentOwner]:restored}));
    }).catch(() => { if (active) { setDocumentsByClient(current => ({...current,[documentOwner]:[]})); setFileError("Could not load the saved documents."); } });
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [documentOwner,fileRevision]);
  useEffect(() => {
    if (!salesSubmissionMode) return;
    const refresh = () => setFileRevision(value => value + 1);
    const onStorage = (event: StorageEvent) => { if (event.key === documentOwner) refresh(); };
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",onStorage);
    return () => { window.removeEventListener("focus",refresh); window.removeEventListener("storage",onStorage); };
  }, [documentOwner,salesSubmissionMode]);
  const documents = documentsByClient[documentOwner] ?? [];
  const [selectedReviewDocumentName, setSelectedReviewDocumentName] = useState("");
  const [profileSourceOpen, setProfileSourceOpen] = useState(false);
  const [fileError, setFileError] = useState("");
  const [profileSaveMessage, setProfileSaveMessage] = useState("");
  const [pendingChange, setPendingChange] = useState<PendingClientChange | null>(null);
  const [selectedContact, setSelectedContact] = useState<{ contact: ClientContact; client: string } | null>(null);
  const [profileHistory, setProfileHistory] = useState<ReturnType<typeof readClientProfileHistory>>([]);
  const initialCriticalValues = useRef<Partial<ClientProfileSummary>>({});
  const pendingRegisterReturn = useRef<{ cancelled: boolean } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Bank");
  const [financeProvider, setFinanceProvider] = useState<FinanceProvider>("Plenti");
  const [financeStatus, setFinanceStatus] = useState<FinanceStatus>("Not Applied");
  const [financeApplicationNo, setFinanceApplicationNo] = useState("");
  const [siteInstructions, setSiteInstructions] = useState("");
  const [profileSectionChecks, setProfileSectionChecks] = useState<Record<string, string>>({});

  const [draftError,setDraftError] = useState("");
  const [confirmedSteps, setConfirmedSteps] = useState<string[]>([]);
  const [repDeclaration, setRepDeclaration] = useState(false);
  const [dealSubmitted, setDealSubmitted] = useState(false);
  const [manualApprovalRequested, setManualApprovalRequested] = useState(false);
  const [submissionPath, setSubmissionPath] = useState<SubmissionPath | null>(null);
  const [submissionMessageIndex, setSubmissionMessageIndex] = useState<number | null>(null);
  const [repActivityEntries, setRepActivityEntries] = useState<RepActivityEntry[]>([]);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [meetingDate, setMeetingDate] = useState(currentSydneyDateInput);
  const [meetingTime, setMeetingTime] = useState("");
  const [workspaceMeetings, setWorkspaceMeetings] = useState(() => loadRepWorkspace());
  const [dealOutcome, setDealOutcome] = useState<StoredDealOutcome>({
    dealId: "",
    repName: "Jack",
    dealStage: "New Deal",
    outcome: null,
    updatedAt: null,
  });
  const todaySydneyLabel = crmDateFormatter({ timeZone: "Australia/Sydney", day: "2-digit", month: "short", year: "numeric" }).format(new Date()).toUpperCase();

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
    const profiles = loadSavedProfiles();
    setSavedProfiles(profiles);
    if (!hasRecordSelection) {
      setSelectionState("ready");
      return;
    }
    const leadId = params.get("leadId") ?? defaultLeadId;
    const deals = loadPreviewDeals(loadQualifiedLeads());
    if (salesSubmissionMode && !findWonDeal(deals, leadId, account, params.get("dealId"))) {
      setSelectionState("missing");
      return;
    }
    if (salesSubmissionMode) {
      const deal = findWonDeal(deals,leadId,account,params.get("dealId"));
      if (deal) {
        setReviewDealId(deal.id);
        const draft = readDraft(account,deal.id);
        setProfileSectionChecks(draft?.checks ?? {});
        setConfirmedSteps(draft?.confirmed ?? []);
      }
    }
    setRepActivityEntries(leadProfileActivity(leadId));
    const workspace = loadRepWorkspace();
    const created = loadCreatedRepLeads();
    const lead = resolveProfileLead(leadId, [], created, workspace);
    const registerLead = !salesSubmissionMode && lead && "leadCreationDate" in lead ? lead : undefined;
    const selectedLead = registerLead ? applyLeadReactivation(registerLead, loadReactivationEvents()) : salesSubmissionMode ? undefined : lead;
    const matchedProfile = profiles.find((profile) => profile.leadId === leadId);
    if (fromWorkLead && selectedLead?.leadOwner !== account) {
      setSelectionState("missing");
      return;
    }
    setLinkedDealWon(deals.some(deal => deal.leadId === leadId && deal.stage === "Sale Won"));
    setPaymentMethod(matchedProfile?.finance?.method ?? "Bank");
    setFinanceProvider(matchedProfile?.finance?.provider ?? "Plenti");
    setFinanceStatus(matchedProfile?.finance?.status ?? "Not Applied");
    setFinanceApplicationNo(matchedProfile?.finance?.applicationNo ?? "");
    const won = !salesSubmissionMode ? findWonDeal(deals, leadId, account, returnDeal) : undefined;
    setSiteInstructions(matchedProfile?.siteInstructions ?? "");
    setDealSubmitted(matchedProfile?.submission?.path === "approved");
    setManualApprovalRequested(matchedProfile?.submission?.path === "management");
    const legacy = leadId === defaultLeadId ? window.localStorage.getItem(reviewSystemTypeStorageKey) : null;
    const linkedSystem = won?.system ?? deals.find(deal => deal.leadId === leadId && deal.rep === account)?.system;
    const systemSources = salesSubmissionMode ? [matchedProfile?.systemType]
      : [matchedProfile?.systemType, linkedSystem, selectedLead?.systemType, legacy];
    const initialSystem = systemSources.find(value => contractSystemTypes.some(type => type === value)) as ContractSystemType | undefined ?? "";
    const initialType = matchedProfile?.siteType ?? registerLead?.siteType ?? (!salesSubmissionMode && leadId === defaultLeadId ? "Residential" : "");
    setProjectSystemType(initialSystem);
    setBackupProtection(matchedProfile?.backupProtection ?? "");
    setSiteType(initialType);
    initialCriticalValues.current = matchedProfile ?? {
      systemType: initialSystem,
      siteType: initialType || undefined,
      legalName: "",
      address: selectedLead?.location ?? "",
      suburb: "",
      postcode: "",
    };
    setSelectedLeadId(leadId);
    setSelectedLeadNumber(lead?.leadNumber ?? leadId);
    setWorkspaceMeetings(workspace);
    if (!salesSubmissionMode && params.has("leadId") && !selectedLead && !matchedProfile) {
      setSelectionState("missing");
      return;
    }
    if (selectedLead || matchedProfile) {
      setClientRecordId(matchedProfile?.clientId ?? clientIdForLead(leadId));
      setClientName(matchedProfile?.preferredName ?? (initialType === "Commercial" && [registerLead?.businessName, registerLead?.companyName].includes(selectedLead?.clientName) ? "" : selectedLead?.clientName ?? ""));
      setCompanyName(matchedProfile?.companyName ?? registerLead?.companyName ?? "");
      setBusinessName(matchedProfile?.businessName ?? registerLead?.businessName ?? "");
      setPosition(matchedProfile?.position ?? registerLead?.position ?? "");
      setAbn(matchedProfile?.abn ?? registerLead?.abn ?? "");
      setLegalClientName(matchedProfile?.legalName ?? "");
      setContact2(matchedProfile?.contact2 ?? registerLead?.contact2 ?? "");
      setEmail2(matchedProfile?.email2 ?? registerLead?.email2 ?? "");
      setClientPhone(matchedProfile?.phone ?? selectedLead?.contact ?? "");
      setClientEmail(matchedProfile?.email ?? selectedLead?.email ?? "");
      setClientLocation(matchedProfile?.address ?? selectedLead?.location ?? "");
      setClientSuburb(matchedProfile?.suburb ?? registerLead?.suburb ?? "");
      setClientPostcode(matchedProfile?.postcode ?? registerLead?.postcode ?? "");
      setMeterNumber(matchedProfile?.meterNumber ?? "");
      setPoleNumber(matchedProfile?.poleNumber ?? "");
      setLotDpNumber(matchedProfile?.lotDpNumber ?? "");
      setRetailerName(matchedProfile?.retailerName ?? "");
      setNmiNotIssued(matchedProfile?.nmiStatus === "Not yet issued");
      setNmi(matchedProfile?.nmi ?? "");
      setGridProvider(matchedProfile?.gridProvider ?? "");
      setPhaseType(matchedProfile?.phaseType ?? "");
      setHeight(matchedProfile?.height ?? "");
      setComplexInstallation(matchedProfile?.complexInstallation ?? "");
      setRoofType(matchedProfile?.roofType ?? "");
      setGridConnection(matchedProfile?.gridConnection ?? "Not Given");
      const buildings = matchedProfile?.buildingType?.split(", ") ?? [];
      setResidentialBuildingType(residentialBuildingTypes.filter(type => buildings.includes(type)));
      setCommercialBuilding(initialType === "Commercial" ? matchedProfile?.buildingType ?? "" : "");
      setStrataManagedChoice(matchedProfile?.strataManagedChoice ?? "");
      setSiteVisitStatus(matchedProfile?.siteVisitStatus ?? "");
      setSiteVisitNotes(matchedProfile?.siteVisitNotes ?? "");
      setSiteInspectionChecks(Object.fromEntries((matchedProfile?.inspectedItems?.split(", ") ?? []).map(item => [item, true])));
      setRemoteVisitOptions(matchedProfile?.remoteChecks ? matchedProfile.remoteChecks.split(", ") as RemoteVisitOption[] : []);
      if (selectedLead) setLeadStatus(selectedLead.leadStatus);
      setLeadBookedAt(selectedLead?.bookDateTime);
      const createdAt = matchedProfile?.creationDate ?? registerLead?.leadCreationDate;
      if (createdAt) setProfileCreatedAt(createdAt);
      setSelectedReviewDocumentName("");
    }
    setSelectionState("ready");
    const target = params.get("section");
    if (returnDeal && (target === "client" || target === "site" || target === "grid")) setActiveSection(target);
    if (!salesSubmissionMode && params.get("activity") === "open") setActiveSection("activity");
    if (!salesSubmissionMode && (params.has("leadId") || params.get("activity") === "open" || params.get("view") === "details")) setRegisterOpen(false);
    if (params.get("meeting") === "book") setBookingOpen(true);
  }, [account, fromWorkLead, hasRecordSelection, params, salesSubmissionMode, returnDeal]);

  useEffect(() => {
    if (!registerOpen) return;
    function refreshRegister() {
      const workspace = loadRepWorkspace();
      const events = loadReactivationEvents();
      const leads = loadCreatedRepLeads().map(lead => applyLeadReactivation({ ...lead, ...workspace[lead.id] }, events));
      const deals = loadPreviewDeals(loadQualifiedLeads(), events);
      const profiles = loadSavedProfiles();
      const updates = new Map<string, string>();
      for (const entry of readClientProfileHistory()) {
        if (!updates.has(entry.profile.clientId)) updates.set(entry.profile.clientId, entry.at);
      }
      const dealActions = new Map<string, string>();
      for (const owner of new Set(deals.map(deal => deal.rep))) {
        if (!management && owner !== account) continue;
        for (const item of dealWork(owner)) {
          if (!item.done && item.action && !dealActions.has(item.dealId)) dealActions.set(item.dealId, item.action);
        }
      }
      const register = buildClientRegister({ leads, deals, profiles, account, management, profileUpdates: updates, dealActions });
      setClientRegister(register);
      if (salesSubmissionMode) setSavedProfiles(profiles);
      if (returnContext && restoreRegisterView.current) {
        restoreRegisterView.current = false;
        const destination = locateReturnedClient(returnContext, register);
        if (destination) {
          const { profile, stageTab: nextTab, saleView } = destination;
          setStageTab(nextTab);
          setDraftStageTab(nextTab);
          setSaleRegisterView(saleView);
          if (returnContext.status !== profile.status) setRegisterStage("All");
          setReturnedProfile(profile);
          setLocateReturnedProfile(true);
        }
      }
    }
    refreshRegister();
    window.addEventListener("focus", refreshRegister);
    window.addEventListener("storage", refreshRegister);
    return () => {
      window.removeEventListener("focus", refreshRegister);
      window.removeEventListener("storage", refreshRegister);
    };
  }, [account, management, registerOpen, returnContext]);

  useEffect(() => {
    if (selectionState !== "ready") return;
    const activityKey = `yeg-client-activity:${clientRecordId}`;
    const loadProductChangeRecords = () => {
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
      if (event.key === activityKey) loadProductChangeRecords();
    };
    window.addEventListener("storage", refreshProductChangeRecords);
    return () => window.removeEventListener("storage", refreshProductChangeRecords);
  }, [clientRecordId, selectionState]);

  useEffect(() => {
    if (salesSubmissionMode || !selectedLeadId) return;
    const id = loadQualifiedLeads().find(lead => lead.id === selectedLeadId)?.dealNumber ?? dealIdForLead(selectedLeadId);
    const key = dealOutcomeStorageKey(id);
    const loadOutcome = () => {
      const saved = window.localStorage.getItem(key);
      if (!saved) { setDealOutcome({ dealId: id, repName: "", dealStage: "New Deal", outcome: null, updatedAt: null }); return; }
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
  }, [salesSubmissionMode, selectedLeadId]);

  useEffect(() => {
    const refresh = () => setProfileHistory(readClientProfileHistory());
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== clientProfileStorageKey) return;
      refresh();
      if (salesSubmissionMode && selectedLeadId) {
        const latest = loadSavedProfiles().find(p => p.leadId === selectedLeadId);
        if (JSON.stringify(latest) !== JSON.stringify(savedProfiles.find(p => p.leadId === selectedLeadId))) {
          setPendingChange(null);
          setRepDeclaration(false);
          setProfileOutdated(true);
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [salesSubmissionMode,selectedLeadId,savedProfiles]);

  const activeIndex = sections.findIndex((section) => section.key === activeSection);
  const blockedClientMeetingSlots = useMemo(() => new Map(Object.values(workspaceMeetings).flatMap((lead) => {
    if (!lead.bookDateTime || !Number.isFinite(Date.parse(lead.bookDateTime))) return [];
    const booked = sydneyDateAndTime(new Date(lead.bookDateTime));
    return booked.day === meetingDate ? [[booked.time, lead.clientName] as const] : [];
  })), [meetingDate, workspaceMeetings]);
  const firstName = useMemo(() => (clientName.trim() || legalClientName.trim()).split(/\s+/)[0].toLowerCase(), [clientName,legalClientName]);
  const selectedProfile = savedProfiles.find(p => p.clientId === clientRecordId && p.leadId === selectedLeadId);
  const visitDone = siteVisitStatus === "Visit Done";
  const remoteVisit = siteVisitStatus === "Remote Site Visit";
  // Retain earlier combined inspection records until the rep changes the method.
  const legacyRemote = !remoteVisit && siteVisitStatus === selectedProfile?.siteVisitStatus && Boolean(selectedProfile?.remoteChecks);
  const remoteChecks = remoteVisit || legacyRemote ? remoteVisitOptions.join(", ") : "";
  const showSiteVisitChecks = visitDone || remoteVisit || legacyRemote;
  const buildingType = siteType === "Residential" ? residentialBuildingType.join(", ") : commercialBuilding;
  const inspectionRequested = siteVisitStatus === "Request Inspection" || (remoteVisit && remoteVisitOptions.includes("Request Inspection"));
  const torrensTitleSelected = buildingType.split(", ").includes("Torrens Title");
  const showStrata = Boolean(buildingType) && !torrensTitleSelected;
  const strataManaged = showStrata && strataManagedChoice === "Yes";
  const repeatedNmi = nmi.length > 1 && /^(\d)\1+$/.test(nmi);
  const nmiError = !nmi ? "" : nmi.length < 9 ? "Enter at least 9 digits." : repeatedNmi ? "Repeated numbers are not accepted." : "";
  const nmiValidationComplete = !nmiError;

  const isWonDeal = linkedDealWon || selectedProfile?.stage === "Sale";
  const canViewSoldSections = isWonDeal && Boolean(selectedProfile?.submission?.at);
  const clientStage: ClientStage = isWonDeal ? "Sale" : leadStatus === "Nurture" ? "Nurture"
    : leadStatus === "Rejected" ? "Lost"
    : leadStatus === "Approved" ? "Deal"
    : "Leads";
  const latestClientActivity = latestTimestamp(repActivityEntries[0]?.createdAt, workspaceMeetings[selectedLeadId]?.lastContactAt);
  const currentProfileHistory = profileHistory.filter(entry => entry.profile.clientId === clientRecordId);
  const lastProfileUpdate = useMemo(() => new Map([...profileHistory].reverse().map(entry => [entry.profile.clientId, entry.at])), [profileHistory]);
  const groups = projectSystemType ? getProductGroupsForSystemType(projectSystemType) : undefined;
  const batterySold = groups?.battery ?? false;
  const currentProfileSummary: ClientProfileSummary = {
    signedSaleReview: selectedProfile?.signedSaleReview,
    submissionDecision: selectedProfile?.submissionDecision,
    clientId: clientRecordId,
    leadId: selectedLeadId,
    preferredName: clientName,
    legalName: legalClientName,
    companyName, businessName, position, abn, contact2, email2,
    phone: clientPhone,
    email: clientEmail,
    address: clientLocation,
    suburb: clientSuburb,
    postcode: clientPostcode,
    siteType: siteType || undefined,
    nmiStatus: pendingNmi ? "Not yet issued" : "", retailerName, meterNumber, poleNumber, lotDpNumber,
    nmi, gridProvider, phaseType, height, roofType, complexInstallation, gridConnection, buildingType,
    strataManagedChoice: showStrata ? strataManagedChoice : "",
    siteVisitStatus, siteVisitNotes: showSiteVisitChecks ? siteVisitNotes.trim() : "",
    remoteChecks,
    inspectedItems: showSiteVisitChecks ? siteInspectionOptions.filter(item => siteInspectionChecks[item]).join(", ") : "",
    systemType: projectSystemType,
    backupProtection: batterySold ? backupProtection : "",
    finance: paymentMethod === "Bank" ? undefined : { method: paymentMethod, provider: financeProvider, status: financeStatus, applicationNo: financeApplicationNo.trim() },
    siteInstructions: siteInstructions.trim(),
    stage: clientStage,
    wonAt: selectedProfile?.wonAt,
    submission: selectedProfile?.submission,
    creationDate: profileCreatedAt,
    lastActivity: latestClientActivity,
    lastNote: repActivityEntries[0]?.detail ?? "No client note recorded",
  };
  const saleTabOpen = stageTab === "Sale" && !salesSubmissionMode;
  const showingSales = salesSubmissionMode || (saleTabOpen && saleRegisterView === "Won");
  const allStatusLabel = stageTab === "Deal" ? "All Deals" : "All Prospects";
  const registerProfiles = salesSubmissionMode ? clientRegister.sales.filter((profile) => profile.wonDealId)
    : saleTabOpen ? clientRegister.sales
    : stageTab === "All" ? allClientProfiles()
    : clientRegister.rows.filter(profile => profile.clientStage === stageTab);

  function allClientProfiles() {
    const clientIds = new Set(clientRegister.rows.map(profile => profile.clientId));
    return [...clientRegister.rows, ...clientRegister.sales.filter(profile => !clientIds.has(profile.clientId))]
      .sort((a, b) => sydneyRecordDate(b.creationDate).localeCompare(sydneyRecordDate(a.creationDate)) ||
        a.preferredName.localeCompare(b.preferredName));
  }
  const visibleStatuses = clientPipelineStatuses.filter(status => status.startsWith("Deal") === (stageTab === "Deal"));
  function registerPeriodDate(profile: ClientRegisterRow) {
    return salesSubmissionMode ? profile.wonAt || profile.creationDate : profile.creationDate;
  }
  const availableYears = registerYears((salesSubmissionMode ? registerProfiles : [...clientRegister.rows, ...clientRegister.sales]).map(registerPeriodDate));
  function selectRegisterStage(tab: RegisterStageTab) {
    setStageTab(tab);
    setDraftStageTab(tab);
    setSaleRegisterView("Won");
    setRegisterStage("All");
    setRegisterPage(1);
  }
  const normalizedRegisterQuery = registerQuery.trim().toLowerCase();
  const selectedRegisterMonths = appliedMonths ?? [currentMonth];
  const selectedDraftMonths = draftMonths ?? [currentMonth];
  const draftMonthLabels = registerMonths.filter(({ value }) => selectedDraftMonths.includes(value)).map(({ label }) => label);
  const monthLabel = draftMonthLabels.length === registerMonths.length ? "All Months"
    : draftMonthLabels.map(label => label.slice(0, 3)).join(", ") || "Select months";
  function matchesRegisterQuery(profile: ClientRegisterRow) {
    return !normalizedRegisterQuery || [
      profile.preferredName,
      profile.clientId,
      profile.leadId,
      profile.systemType,
      profile.status,
      profile.clientStage,
      profile.owner,
      profile.phone,
      profile.email,
      profile.address,
      profile.suburb,
    ].some(value => value?.toLowerCase().includes(normalizedRegisterQuery));
  }
  function matchesRegisterSearch(profile: ClientRegisterRow) {
    const [year, month] = sydneyRecordDate(registerPeriodDate(profile)).split("-");
    return (selectedRegisterMonths.length === registerMonths.length || selectedRegisterMonths.includes(month)) &&
      (registerYear === "All" || year === registerYear) &&
      (!registerClientType || profile.siteType === registerClientType) && matchesRegisterQuery(profile);
  }
  const matchingProfiles = registerProfiles.filter(matchesRegisterSearch);
  const saleOverview = saleTabOpen ? buildSaleOverview() : null;

  function buildSaleOverview() {
    const deals = clientRegister.rows.filter(profile => profile.clientStage === "Deal" && matchesRegisterSearch(profile));
    const won = matchingProfiles;
    const pipeline = deals.filter(profile => profile.status !== "Deal Lost");
    const lost = deals.filter(profile => profile.status === "Deal Lost");
    return {
      All: { label: "Total Deals", rows: [...won, ...deals] },
      Won: { label: "Deal Won", rows: won },
      Pipeline: { label: "Deals in Pipeline", rows: pipeline },
      Lost: { label: "Deal Lost", rows: lost },
    };
  }

  const filteredRegisterProfiles = saleOverview ? saleOverview[saleRegisterView].rows
    : matchingProfiles.filter(profile => registerStage === "All" || profile.status === registerStage);
  const registerPageCount = Math.max(1, Math.ceil(filteredRegisterProfiles.length / 20));
  const [returnedYear, returnedMonth] = sydneyRecordDate(returnedProfile?.creationDate).split("-");
  const resetReturnedQuery = Boolean(returnedProfile && !matchesRegisterQuery(returnedProfile));
  const resetReturnedType = Boolean(returnedProfile && registerClientType && returnedProfile.siteType !== registerClientType);
  const resetReturnedYear = Boolean(returnedProfile && registerYear !== "All" && returnedYear !== registerYear);
  const resetReturnedMonths = Boolean(returnedProfile && selectedRegisterMonths.length !== registerMonths.length && !selectedRegisterMonths.includes(returnedMonth));
  const returnedRowIndex = locateReturnedProfile ? filteredRegisterProfiles.findIndex(profile =>
    profile.leadId === returnedProfile?.leadId && profile.clientStage === returnedProfile?.clientStage) : -1;
  const currentRegisterPage = returnedRowIndex >= 0 ? Math.floor(returnedRowIndex / 20) + 1 : Math.min(registerPage, registerPageCount);
  const visibleRegisterProfiles = filteredRegisterProfiles.slice((currentRegisterPage - 1) * 20, currentRegisterPage * 20);
  useEffect(() => {
    if (!locateReturnedProfile) return;
    if (returnedRowIndex >= 0) {
      returnedRow.current?.querySelector("th")?.scrollIntoView({ block: "nearest", inline: "nearest" });
      setRegisterPage(currentRegisterPage);
    }
    if (returnedRowIndex < 0 && (resetReturnedQuery || resetReturnedType || resetReturnedYear || resetReturnedMonths)) {
      if (resetReturnedQuery) { setRegisterQuery(""); setDraftQuery(""); }
      if (resetReturnedType) { setRegisterClientType(""); setDraftClientType(""); }
      if (resetReturnedYear) { setRegisterYear("All"); setDraftYear("All"); }
      if (resetReturnedMonths) {
        const allMonths = registerMonths.map(({ value }) => value);
        setAppliedMonths(allMonths); setDraftMonths(allMonths);
      }
      return;
    }
    setLocateReturnedProfile(false);
  }, [currentRegisterPage, locateReturnedProfile, resetReturnedMonths, resetReturnedQuery, resetReturnedType, resetReturnedYear, returnedRowIndex]);
  const uploadedDocumentTypes = new Set(documents.map((document) => document.label));
  const pvSold = groups?.pv ?? false;
  const { blockingTypes, requiredDocumentTypes } = orderDocumentRequirements({
    pvSold, commercial: siteType === "Commercial", complex: complexInstallation === "Yes", strataManaged
  });
  const missingFiles = blockingTypes.filter(type => !uploadedDocumentTypes.has(type));
  const mandatoryDocumentCount = requiredDocumentTypes.filter((type) => uploadedDocumentTypes.has(type)).length;
  const mandatoryDocumentsComplete = mandatoryDocumentCount === requiredDocumentTypes.length;
  const missingMandatoryDocuments = requiredDocumentTypes.filter((type) => !uploadedDocumentTypes.has(type));
  const signedContractDocument = documents.find((document) => document.label === "Signed Contract");
  const contractSigned = Boolean(signedContractDocument);
  const reviewingContract = selectedReviewDocumentName === "__contract__";
  const selectedReviewDocument = reviewingContract ? signedContractDocument : documents.find((document) => document.name === selectedReviewDocumentName) ?? documents[0];
  const signedPrices = selectedProfile?.signedSaleReview?.priceFields ?? [];
  const signedValue = (label:string) => signedPrices.find(field=>field.label===label)?.value.trim();
  const {financed:financeOrder,effective:effectiveFinanceStatus,approved:financeApprovalComplete,pending:awaitingFinance}
    = financeState(paymentMethod,financeStatus,signedPrices);
  const clientChecklist = siteType === "Commercial" ? [
    { id: "client-type", label: CLIENT_TYPE_LABEL, value: siteType },
    { id: "client-company", label: "Company Name", value: companyName.trim() },
    { id: "client-business", label: "Business Name", value: businessName.trim() },
    { id: "client-name", label: "Preferred Name (Client)", value: clientName },
    { id: "client-legal-name", label: "Legal Name (Client)", value: legalClientName },
    { id: "client-position", label: "Position", value: position.trim() },
    { id: "client-abn", label: "ABN", value: abn.trim() },
    { id: "client-phone", label: "Contact 1", value: clientPhone || "Not Given" },
    { id: "client-phone-2", label: "Contact 2", value: contact2.trim() || "Optional · Not supplied" },
    { id: "client-email", label: "Email 1", value: clientEmail || "Not Given" },
    { id: "client-email-2", label: "Email 2", value: email2.trim() || "Optional · Not supplied" },
    { id: "client-location", label: "Location", value: clientLocation || "Not Given" },
    { id: "client-suburb", label: "Suburb", value: clientSuburb || "Not Given" },
    { id: "client-postcode", label: "Postcode", value: clientPostcode || "Not Given" },
    { id: "client-bill-amount", label: "Bill Amount", value: billAmount ? `$${Number(billAmount).toLocaleString("en-AU")}` : "Not Given" },
  ] : [
    { id: "client-type", label: CLIENT_TYPE_LABEL, value: siteType },
    { id: "client-name", label: "Preferred Name", value: clientName },
    { id: "client-legal-name", label: "Legal Name", value: legalClientName },
    { id: "client-phone", label: "Contact 1", value: clientPhone || "Not Given" },
    { id: "client-phone-2", label: "Contact 2", value: contact2.trim() || "Optional · Not supplied" },
    { id: "client-email", label: "Email 1", value: clientEmail || "Not Given" },
    { id: "client-email-2", label: "Email 2", value: email2.trim() || "Optional · Not supplied" },
    { id: "client-location", label: "Location", value: clientLocation || "Not Given" },
    { id: "client-suburb", label: "Suburb", value: clientSuburb || "Not Given" },
    { id: "client-postcode", label: "Postcode", value: clientPostcode || "Not Given" },
    { id: "client-bill-amount", label: "Bill Amount", value: billAmount ? `$${Number(billAmount).toLocaleString("en-AU")}` : "Not Given" },
  ];
  const missingClient = missingClientFields(clientChecklist);
  const signedSaleReview = selectedProfile?.signedSaleReview;
  const signedProducts = signedSaleReview?.productFields ?? [];
  const priceInput = signedPriceInput(reviewDealId, signedSaleReview?.packageId ?? signedValue("Package ID") ?? "",
    signedSaleReview?.productIds ?? signedProducts.filter(field=>/\bSKU\b/i.test(field.label)).map(field=>field.value), signedPrices);
  const priceKey = JSON.stringify(priceInput);
  const [verified,setVerified] = useState<{key:string; result:PriceResult}>();
  const [requestedPriceKey,setRequestedPriceKey]=useState("");
  const [retryPrice,setRetryPrice] = useState(0);
  const priceCheck = salesSubmissionMode ? (verified?.key === priceKey ? verified.result : undefined) : selectedProfile?.submission?.priceCheck;
  useEffect(()=>{
    if (!salesSubmissionMode || !reviewDealId || selectedProfile?.submission) return;
    let active=true;
    const input=JSON.parse(priceKey) as typeof priceInput;
    if (!input.packageId || !input.productIds.length || !input.total) {
      setVerified({key:priceKey,result:{allowed:false,message:"The signed order needs a verified package, inventory references and total price. Ask Admin to reconcile the order."}});
      return;
    }
    checkSalePrice(input).then(result=>{if(active) setVerified({key:priceKey,result});})
      .catch(()=>{if(active) setVerified({key:priceKey,result:{allowed:false,message:"Unable to verify this order against approved pricing."}});});
    return ()=>{active=false;};
  },[priceKey,salesSubmissionMode,reviewDealId,selectedProfile?.submission,retryPrice]);
  const priceItems = priceReviewFields(signedPrices,priceCheck);
  if (financeOrder && effectiveFinanceStatus) {
    const financeField=priceItems.find(field=>field.label==="Finance Status");
    if (financeField) priceItems[priceItems.indexOf(financeField)]={...financeField,value:effectiveFinanceStatus};
    else priceItems.push({id:"price-finance-status",label:"Finance Status",value:effectiveFinanceStatus});
  }
  const productErrors = salesSubmissionMode ? productIssues(signedProducts, inventory, backupProtection, batterySold, pvSold) : [];
  if (salesSubmissionMode && !signedProducts.length) productErrors.push("Signed product details are missing from the order.");
  const backupField = {id: "product-backup-protection", label: "Backup Protection", value: backupProtection || "Select Yes or No"};
  const profileChecklists: Record<SectionKey, { description: string; items: { id: string; label: string; value: string }[] }> = {
    client: { description: "Check every client detail before moving forward.", items: clientChecklist },
    site: { description: "Check every project detail against the available evidence.", items: [
      { id: "project-system-type", label: "System Type", value: projectSystemType || "Not recorded" },
      { id: "project-connection-type", label: "Connection Type", value: gridConnection },
      { id: "site-building", label: "Building Type", value: buildingType || "Not selected" },
      ...(showStrata ? [{ id: "site-strata", label: "Strata Managed", value: strataManagedChoice || "Select Yes or No" }] : []),
      { id: "site-phase", label: "Phase Type", value: phaseType || "Not recorded" },
      { id: "site-roof", label: "Roof Type", value: roofType || "Not recorded" },
      { id: "site-height", label: "Height", value: height || "Not recorded" },
      { id: "site-complex", label: "Complex Installation", value: complexInstallation || "Select Yes or No" },
      ...(!salesSubmissionMode && batterySold ? [backupField] : []),
      { id: "site-visit-check", label: "Site Visit", value: siteVisitStatus || "Not recorded" },
      ...(remoteVisit || legacyRemote ? [{ id: "site-remote", label: "Remote Site Visit", value: remoteChecks || "Not recorded" }] : []),
      ...(showSiteVisitChecks ? [{ id: "site-visit-notes", label: visitDone ? "Site Visit Notes" : "Remote Visit Notes", value: siteVisitNotes.trim() || "Not recorded" }] : []),
    ] },
    grid: { description: "Check the network and meter information for this site.", items: [
      { id: "grid-nmi-check", label: "NMI", value: pendingNmi ? "Not yet issued" : nmiError || nmi || "Awaiting" },
      { id: "grid-provider-check", label: "Grid Provider", value: gridProvider || "Awaiting" },
      { id: "grid-retailer", label: "Retailer Name", value: retailerName || "Not Given" },
      { id: "grid-meter-check", label: "Meter Number", value: meterNumber.trim() || "Not recorded" },
      { id: "grid-pole-check", label: "Pole Number", value: poleNumber.trim() || "Not supplied" },
      { id: "grid-lot-dp-check", label: "Lot/DP Number", value: lotDpNumber || "Not Given" },
    ] },
    product: { description: "Check the products recorded in the signed sale.", items: batterySold && !signedProducts.some(field => field.label.trim().toLowerCase() === "backup protection") ? [...signedProducts, backupField] : signedProducts },
    price: { description: "Check the final signed price and payment terms.", items: priceItems },
    documents: { description: "Review the documents for this order.", items: requiredDocumentTypes.map(type => ({ id: "document-"+type.toLowerCase().replaceAll(" ", "-"), label: type === "Signed Contract" ? "Signed Sales Contract" : type, value: documents.filter(file => file.label === type).map(file => file.name).join(", ") || "Awaiting" })) },
    activity: { description: "Client contact and follow-up history.", items: [] },
    submission: { description: "Complete the final handover checks before sending the sale.", items: [
      { id: "submit-disclaimer", label: "Rep Disclaimer", value: repDeclaration ? "Accepted" : "Awaiting acceptance" },
      { id: "submit-approved", label: "Approved Submission", value: "Available when every required check is complete" },
      { id: "submit-management", label: "Management Approval Submission", value: "Used when required items remain outstanding" },
    ] },
  };
  const missingProject = missingProjectFields(profileChecklists.site.items,visitDone);
  const projectNotes = {
    id:"outcome-instructions", label:"Project Notes",
    value:(salesSubmissionMode ? selectedProfile?.siteInstructions : siteInstructions)?.trim() || "No instructions recorded"
  };
  const missingNotes = isBlank(projectNotes.value) ? [projectNotes] : [];
  const reviewSectionKeys: SectionKey[] = ["client", "site", "grid", "documents", "product", "price"];
  const stepTitles = ["Client Details","Project Details","Grid Details","Documents","Products","Price"];
  const reviewSteps: OrderStep[] = reviewSectionKeys.map((key,index) => {
    const items = profileChecklists[key].items.filter(item => item.id !== "client-bill-amount");
    return { title:stepTitles[index], items:items.length ? items : [{
      id:key+"-missing", label:"Signed "+stepTitles[index], value:"Missing from the signed order · requires management review"
    }] };
  });
  reviewSteps.push({title:"Outcome", items:[
    {id:"outcome-deal", label:"Deal ID", value:reviewDealId || params.get("dealId") || dealOutcome.dealId || "Not recorded"},
    {id:"outcome-client", label:"Client ID (CID)", value:clientRecordId},
    {id:"outcome-lead", label:"Lead ID", value:selectedLeadNumber || selectedLeadId},
    {id:"outcome-rep", label:"Rep Name", value:account},
    {id:"outcome-status", label:"Outcome", value:isWonDeal ? "Sale Won" : "Not recorded"},
    {id:"outcome-date", label:"Sales Date", value:selectedProfile?.wonAt ? crmDateFormatter({day:"numeric",month:"short",year:"numeric"}).format(new Date(selectedProfile.wonAt)) : "Not recorded"},
    projectNotes,
    {id:"outcome-contract", label:"Signed Contract Status", value:contractSigned ? "Signed contract attached" : "Awaiting signed contract"}
  ]});
  const attachmentVersions = documents.map(file => [file.label,file.name,file.revision]);
  const checkValue = (field: OrderStep["items"][number]) => {
    if (field.id.startsWith("document-") || field.id.startsWith("confirm-Documents-")) {
      return JSON.stringify([field.label,field.value,attachmentVersions]);
    }
    return JSON.stringify([field.label,field.value]);
  };
  const fieldChecked = (field: OrderStep["items"][number]) => profileSectionChecks[field.id] === checkValue(field);
  const reviewChecked = (step: OrderStep) => step.items.every(fieldChecked) &&
    reviewGroups(step).every(group => !group.fields.length || fieldChecked(group.confirmation));
  const fingerprints = reviewSteps.map(step => JSON.stringify(step.title === "Documents" ? [step.items,attachmentVersions] : step.items));
  const missingGrid = missingGridFields(profileChecklists.grid.items,newConnection,pendingNmi,Boolean(nmiError));
  const missingDetails = [missingClient,missingProject,missingGrid,[],[],[],missingNotes];
  const stepBlocked = (i: number) => Boolean(missingDetails[i]?.length) ||
    (reviewSteps[i].title === "Price" && !priceCheck?.allowed) ||
    (reviewSteps[i].title === "Products" && productErrors.length > 0) ||
    (reviewSteps[i].title === "Documents" && missingFiles.length > 0);
  const firstPending = reviewSteps.findIndex((step,i) => stepBlocked(i) || confirmedSteps[i] !== fingerprints[i] || !reviewChecked(step));
  useEffect(() => { if (firstPending !== -1) setRepDeclaration(false); }, [firstPending]);
  const reviewFinished = firstPending === -1 && Boolean(selectedProfile);
  const missingProfileReviewChecks = reviewSteps.flatMap(step => step.items.filter(item => !fieldChecked(item)).map(item => item.label+" · "+item.value));
  const profileReviewChecksComplete = reviewFinished;
  const hasVerifiedSaleReview = Boolean(signedSaleReview?.productFields.length && signedSaleReview?.priceFields.length);
  const managementApprovalItems = [...(!hasVerifiedSaleReview ? ["Verified signed product and price details"] : []), ...missingMandatoryDocuments, ...missingProfileReviewChecks, ...(!nmiValidationComplete ? [`NMI: ${nmiError}`] : []), ...(!financeApprovalComplete ? [awaitingFinance ? "Awaiting Finance Approval" : "Finance approval"] : [])];
  const reviewCompleteForApproval = hasVerifiedSaleReview && contractSigned && profileReviewChecksComplete && mandatoryDocumentsComplete && nmiValidationComplete && financeApprovalComplete;
  const approvedSubmissionReady = reviewCompleteForApproval && repDeclaration;
  const isSectionComplete = (key: SectionKey) => key === "submission"
    ? dealSubmitted || manualApprovalRequested
    : key === "activity"
    ? repActivityEntries.length > 0
    : profileChecklists[key].items.every(fieldChecked) && (key !== "documents" || mandatoryDocumentsComplete);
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
      setProfileSaveMessage("");
      setActiveSection(section);
      setBookingOpen(false);
      setProfileSourceOpen(false);
    });
  }

  function showProfileBooking(open: boolean) {
    void admitSelection(() => setBookingOpen(open));
  }

  function reviewClientMeeting() {
    if (!meetingDate || meetingDate < currentSydneyDateInput() || !meetingTime || blockedClientMeetingSlots.has(meetingTime)) return;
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
          id: crypto.randomUUID(), leadId: selectedLeadId, createdAt: new Date().toISOString(), kind: "Meeting" as const, actor: account,
          detail: `${account} changed the booking from ${leadBookedAt ? formatAustralianDateTime(leadBookedAt) : "no meeting booked"} to ${formatAustralianDateTime(bookedAt)}.`,
        };
        appendLeadWorkEntry(entry);
        setLeadBookedAt(bookedAt);
        setWorkspaceMeetings(loadRepWorkspace());
        setRepActivityEntries(current => [{ ...entry, person: entry.actor, source: "Calendar" }, ...current]);
        setMeetingTime("");
      },
    });
  }

  function refreshAfterSave(next: ClientProfileSummary[]) {
    setSavedProfiles(next);
    setProfileHistory(readClientProfileHistory());
  }

  function saveOrderDraft(confirmed = confirmedSteps, destination?:string) {
    if (!reviewDealId || dealSubmitted || manualApprovalRequested) return;
    try {
      localStorage.setItem(draftKey(account,reviewDealId), JSON.stringify({checks:profileSectionChecks,confirmed,at:new Date().toISOString()}));
      router.push(destination ?? ("/sales-submission?" + new URLSearchParams({...Object.fromEntries(saleBoardParams),tab:"incomplete"})));
    } catch {setDraftError("Could not save this draft. Keep the order open and try again.");}
  }

  function openProfileForOrder(section: "client" | "site" | "grid") {
    const href = "/client-profile?" + new URLSearchParams({
      rep:account, leadId:selectedLeadId, dealId:reviewDealId, from:"sales-submission", section
    });
    if (selectedProfile) saveOrderDraft(confirmedSteps,href);
    else router.push(href);
  }

  function reviewSubmission(path: SubmissionPath) {
    if (profileOutdated || !selectedProfile || selectedProfile.submission || !hasVerifiedSaleReview || !reviewFinished || missingNotes.length || missingFiles.length || !priceCheck?.allowed) return;
    const wonDeal = findWonDeal(loadPreviewDeals(loadQualifiedLeads()), selectedLeadId, account, reviewDealId);
    if (!wonDeal) { setSelectionState("missing"); return; }
    const existing = savedProfiles.find(profile => profile.clientId === clientRecordId);
    const approved = path === "approved";
    if (existing?.submission?.path === "approved" || dealSubmitted ||
      (approved ? !approvedSubmissionReady : reviewCompleteForApproval || !repDeclaration || manualApprovalRequested || existing?.submission?.path === "management")) return;
    const values = [{
        label: "Submission status",
        current: describeSubmission(existing?.submission),
        proposed: approved ? "Approved submission" : awaitingFinance ? "Submitted - Awaiting Finance Approval" : `Management approval requested · ${managementApprovalItems.length} outstanding items`,
    }];
    setPendingChange({
      title: "sale submission",
      values,
      confirm: async () => {
        const current = findWonDeal(loadPreviewDeals(loadQualifiedLeads()), selectedLeadId, account, wonDeal.id);
        if (!current) throw new Error("This deal must be at Sale Won to submit.");
        const latest = loadSavedProfiles().find(profile => profile.leadId === selectedLeadId);
        if (JSON.stringify(latest) !== JSON.stringify(selectedProfile)) throw new Error("Client Profile changed. Reopen this order and review the updated details.");
        const at = new Date().toISOString();
        const fresh = await checkSalePrice(priceInput);
        if (!fresh.allowed || JSON.stringify(fresh)!==JSON.stringify(priceCheck)) {
          setVerified({key:priceKey,result:fresh});
          throw new Error("Price approval has changed. Review Price again.");
        }
        if (JSON.stringify(loadSavedProfiles().find(profile=>profile.leadId===selectedLeadId))!==JSON.stringify(selectedProfile)) throw new Error("Reopen the updated order.");
        const files = await readClientFiles(dealFileKey(current.id));
        const latestVersions = files.filter(row => row.file.size > 0).map(row => [row.label,row.name,row.revision ?? row.name]);
        if (JSON.stringify(latestVersions) !== JSON.stringify(attachmentVersions)) {
          setFileRevision(value => value + 1);
          setRepDeclaration(false);
          throw new Error("Deal attachments changed. Review Documents again.");
        }
        const reference = approved || awaitingFinance ? await reserveRepNumber("DS", current.id, current.rep, at) : undefined;
        const submission = { at, reference, reviewSteps, attachmentVersions, path, awaitingFinance, priceCheck:fresh, signed: contractSigned, repName: account, dealId: current.id };
        refreshAfterSave(recordClientProfile({ ...selectedProfile, wonAt: current.wonAt ?? current.updatedAt, submission }, existing, account, values));
        localStorage.removeItem(draftKey(account,current.id));
        setDealSubmitted(approved);
        setManualApprovalRequested(!approved);
        setSubmissionPath(path);
        setSubmissionMessageIndex(Math.floor(Math.random() * submissionMessages.length));
      },
    });
  }

  function updateNmi(value: string) {
    const normalised = value.replace(/\D/g, "");
    if (normalised) setNmiNotIssued(false);
    setNmi(normalised);
    if (normalised.startsWith("431")) setGridProvider("Endeavour");
    else if (normalised.startsWith("410")) setGridProvider("Ausgrid");
    else if (normalised.startsWith("400") || normalised.startsWith("420")) setGridProvider("Essential");
  }

  async function acceptFiles(event: ChangeEvent<HTMLInputElement>) {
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
    event.target.value = "";
    try {
      await saveClientFiles(labelled.map(({ file, matchedRule }) => ({clientId:clientRecordId, name:file.name, label:matchedRule!.label, file})));
      setFileRevision(current => current + 1);
      setFileError("");
    } catch { setFileError("Could not save the files on this device. Please try again."); }
  }

  function saveAndContinue() {
    saveCurrentProfile(() => goTo(activeIndex + 1));
  }

  function goTo(index: number) {
    const next = sections[Math.max(0, Math.min(sections.length - 1, index))];
    showProfileSection(next.key, () => {
      setActiveSection(next.key);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function saveCurrentProfile(afterSave?: () => void) {
    const requiredHere = activeSection === "client" ? missingClient
      : activeSection === "site" ? [...missingProject, ...missingNotes]
      : activeSection === "grid" ? missingGrid : [];
    if (requiredHere.length) {
      setProfileSaveMessage("Required before saving: " + requiredHere.map(field => field.label).join(", "));
      return;
    }
    if (!nmiValidationComplete) { setProfileSaveMessage(nmiError); return; }
    const existing = savedProfiles.find(profile => profile.clientId === clientRecordId);
    // Section navigation must not let a later save erase a previously required value.
    if (existing) {
      const sourceKeys: Record<string, keyof ClientProfileSummary> = {
        "client-type":"siteType", "client-legal-name":"legalName", "client-business":"businessName",
        "client-position":"position", "client-abn":"abn", "client-phone":"phone",
        "client-location":"address", "client-suburb":"suburb", "client-postcode":"postcode",
        "project-system-type":"systemType", "project-connection-type":"gridConnection",
        "site-building":"buildingType", "site-strata":"strataManagedChoice", "site-phase":"phaseType",
        "site-roof":"roofType", "site-height":"height", "site-complex":"complexInstallation",
        "site-visit-check":"siteVisitStatus", "site-visit-notes":"siteVisitNotes",
        "product-backup-protection":"backupProtection", "grid-provider-check":"gridProvider",
        "grid-retailer":"retailerName", "grid-nmi-check":"nmi", "outcome-instructions":"siteInstructions"
      };
      const lost = missingDetails.flat().filter(field => !isBlank(String(existing[sourceKeys[field.id]] ?? "")));
      if (lost.length) {
        setProfileSaveMessage("Restore required details before saving: " + lost.map(field => field.label).join(", "));
        return;
      }
    }
    const baseline = existing ?? initialCriticalValues.current;
    const fields: ClientProfileChange[] = editableProfileFields.map(([key, label]) => ({
      label, current: baseline[key] ?? "", proposed: currentProfileSummary[key] ?? "",
    }));
    fields.push({ label: "Finance", current: describeFinance(existing?.finance), proposed: describeFinance(currentProfileSummary.finance) });
    const changes = fields.filter(field => field.current !== field.proposed);
    if (existing && !changes.length) { setProfileSaveMessage("No changes to save."); afterSave?.(); return; }
    const save = () => {
      refreshAfterSave(recordClientProfile(currentProfileSummary, existing, account, changes));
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
                  <Field label="Preferred Name"><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Legal Name" required><input value={legalClientName} onChange={(event) => setLegalClientName(event.target.value)} /><small>Verify against source document.</small></Field>
                  <Field label="Contact 1" required><input type="tel" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" value={contact2} onChange={e => setContact2(e.target.value)} /></Field>
                  <Field label="Email 1"><input type="email" placeholder="Optional" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" value={email2} onChange={e => setEmail2(e.target.value)} /></Field>
                </>
              ) : (
                <>
                  <Field label="Company Name"><input value={companyName} onChange={e => setCompanyName(e.target.value)} /></Field>
                  <Field label="Business Name" required><input value={businessName} onChange={e => setBusinessName(e.target.value)} /></Field>
                  <Field label="Preferred Name"><input placeholder="Contact person’s preferred name" value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Legal Name" required><input placeholder="Contact person’s full legal name" value={legalClientName} onChange={(event) => setLegalClientName(event.target.value)} /><small>Verify against source document.</small></Field>
                  <Field label="Position" required><select required value={position} onChange={e => setPosition(e.target.value)}><option value="">Select position</option><option>Director</option><option>Owner</option><option>Partner</option><option>CEO</option><option>Sole Trader</option><option>Other</option></select></Field>
                  <Field label="ABN" required><input inputMode="numeric" value={abn} onChange={e => setAbn(e.target.value)} /></Field>
                  <Field label="Contact 1" required><input type="tel" value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" value={contact2} onChange={e => setContact2(e.target.value)} /></Field>
                  <Field label="Email 1"><input type="email" placeholder="Optional" value={clientEmail} onChange={(event) => setClientEmail(event.target.value)} /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" value={email2} onChange={e => setEmail2(e.target.value)} /></Field>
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
            <Field label="System Type" required><select value={projectSystemType} onChange={(event) => {setProjectSystemType(event.target.value as ContractSystemType); setBackupProtection("");}}><option value="">Select system type</option>{contractSystemTypes.map((option) => <option key={option}>{option}</option>)}</select></Field>
            {batterySold && <Field label="Backup Protection" required>
              <select required value={backupProtection} onChange={event => setBackupProtection(event.target.value as StrataManagedChoice)}>
                <option value="">Select Yes or No</option><option>Yes</option><option>No</option>
              </select>
            </Field>}
            <Field label="Connection Type" required><select value={gridConnection} onChange={(event) => {setNmiNotIssued(false); setGridConnection(event.target.value as GridConnection);}}><option value="New Connect">New Connection</option><option value="Existing Connect">Existing Connection</option><option value="Upgrade Connect">Upgrade Connection</option><option value="Not Given">Not Given</option></select></Field>
            <div className="cp-field"><span>Building Type<b aria-label="required">*</b></span>{siteType === "Residential" ? <details className="cp-multiselect cp-building-select" data-close-on-outside="true"><summary>{residentialBuildingType.length ? residentialBuildingType.join(", ") : "Select building type"}</summary><div>{residentialBuildingTypes.map((option) => <label key={option}><input type="checkbox" checked={residentialBuildingType.includes(option)} onChange={() => toggleResidentialBuildingType(option)} />{option}</label>)}</div></details> : <select value={commercialBuilding} onChange={e => setCommercialBuilding(e.target.value)} aria-label="Building Type"><option value="">Select building type</option><option>Warehouse</option><option>Petrol Station</option><option>Supermarket</option><option>Office Suite</option><option>Other</option></select>}</div>
            {showStrata && <Field label="Strata Managed" required><select value={strataManagedChoice} onChange={(event) => setStrataManagedChoice(event.target.value as StrataManagedChoice)}><option value="" disabled>Select Yes or No</option><option value="Yes">Yes — Strata approval required</option><option value="No">No</option></select></Field>}
            <Field label="Phase Type" required><select value={phaseType} onChange={(event) => setPhaseType(event.target.value)}><option value="">Select</option><option>One - Phase</option><option>Two - Phase</option><option>Three - Phase</option><option>Unsure</option></select></Field>
            <Field label="Roof Type" required><select required value={roofType} onChange={e => setRoofType(e.target.value)}><option value="">Select roof type</option><option>Tile</option><option>Tile - Terracotta</option><option>Tile - Spanish</option><option>Metal</option><option>Metal - Klip Lock</option><option>Metal Flat</option><option>Metal - Tilt</option><option>Metal Unsure</option><option>Concrete</option></select></Field>
            <Field label="Height" required><select value={height} onChange={(event) => setHeight(event.target.value)}><option value="">Select</option><option>Single</option><option>Double</option><option>Tripple</option><option>Scissor Lift</option></select></Field>
            <Field label="Complex Installation" required>
              <select required value={complexInstallation} onChange={event => setComplexInstallation(event.target.value as StrataManagedChoice)}>
                <option value="">Select Yes or No</option><option>Yes</option><option>No</option>
              </select>
              {complexInstallation === "Yes" && <small>Attach both SLD and VRC in Deal Space.</small>}
            </Field>
          </div>
          <section className="cp-visit-selectors" aria-label="Project inspection method">
            <header><span>PROJECT INSPECTION</span><strong>Select how the project was inspected.</strong></header>
            <div>
              <Field label="Site Visit" required><select value={siteVisitStatus} onChange={(event) => setSiteVisitStatus(event.target.value as SiteVisitStatus)}><option value="">Select site visit</option><option value="Visit Done">Yes — Visit Done</option><option>Remote Site Visit</option><option>Visit Post Contract</option><option>Visit Pre Contract</option><option>Scheduled Visit</option><option>Request Inspection</option><option value="Visit not Required">No — Visit not Required</option></select></Field>
              {remoteVisit && <fieldset className="cp-remote-options">
                <legend>Remote visit options</legend>
                {(["Pictures Given", "Video Given", "Video Call", "Google View", "Request Inspection"] as RemoteVisitOption[]).map(option =>
                  <label key={option}><input type="checkbox" checked={remoteVisitOptions.includes(option)} onChange={() => toggleRemoteVisit(option)} />{option}</label>
                )}
              </fieldset>}
            </div>
          </section>
          {showSiteVisitChecks && <div className="cp-visit-panel">
            <div className="cp-visit-heading"><div><span>Site visit checks</span><h3>Confirm What Was Inspected.</h3></div><em>{siteVisitStatus}</em></div>
            <div className="cp-visit-checks">
              {siteInspectionOptions.map((check) => <label key={check} className={siteInspectionChecks[check] ? "checked" : ""}><input type="checkbox" checked={Boolean(siteInspectionChecks[check])} onChange={() => setSiteInspectionChecks((current) => ({ ...current, [check]: !current[check] }))} /> {check}</label>)}
            </div>
            <Field label={visitDone ? "Site Visit Notes" : "Remote Visit Notes"} required={visitDone}><textarea value={siteVisitNotes} required={visitDone} onChange={e => setSiteVisitNotes(e.target.value)} placeholder="Record findings, access instructions and anything the installation team needs to know." /></Field>
          </div>}
          <Field label="Project Notes" required><textarea required rows={3} value={siteInstructions} onChange={e => setSiteInstructions(e.target.value)} placeholder="Access, equipment placement or commitments the installation team needs to know" /></Field>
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
            <div>
              <Field label="NMI" required={!pendingNmi}><input className={nmiError ? "cp-input-error" : ""} inputMode="numeric" pattern="[0-9]*" value={nmi} onChange={(event) => updateNmi(event.target.value)} placeholder="Enter NMI" aria-invalid={Boolean(nmiError)} /><small className={nmiError ? "cp-field-error" : ""}>{nmiError || "Enter at least 9 digits. Recognised prefixes select the grid provider automatically."}</small></Field>
              {newConnection && !nmi && <label><input type="checkbox" checked={pendingNmi} onChange={e => setNmiNotIssued(e.target.checked)} /> NMI has not yet been issued</label>}
            </div>
            <Field label="Retailer Name" required={!newConnection}><input list="nsw-electricity-retailers" value={retailerName} onChange={(event) => setRetailerName(event.target.value)} placeholder="Start typing the retailer name" autoComplete="off" /><datalist id="nsw-electricity-retailers">{nswRetailers.map((retailer) => <option key={retailer} value={retailer} />)}</datalist></Field>
            <Field label="Grid Provider" required hint="Automatically selected when the NMI prefix is recognised."><select value={gridProvider} onChange={(event) => setGridProvider(event.target.value as GridProvider)}><option value="">Select grid provider</option><option>Endeavour</option><option>Ausgrid</option><option>Essential</option></select></Field>
            <Field label="Meter Number"><input value={meterNumber} onChange={e => setMeterNumber(e.target.value)} placeholder="Optional" /></Field>
            <Field label="Pole Number"><input value={poleNumber} onChange={e => setPoleNumber(e.target.value)} placeholder="Optional" /></Field>
            <Field label="Lot/DP Number"><input value={lotDpNumber} onChange={(event) => setLotDpNumber(event.target.value)} placeholder="Optional" /></Field>
          </div></>
        );
      case "product":
      case "price": {
        const details = profileChecklists[activeSection];
        return <><div className="cp-section-intro"><div><h2>{activeSection === "product" ? "Products" : "Price"}</h2><p>{details.description}</p></div></div>
          {details.items.length ? <div className="cp-grid-pairs">{details.items.map(item => <ReadOnlyField key={item.id} label={item.label} value={item.value} />)}</div>
            : <p role="status">Awaiting verified details from the signed sale.</p>}</>;
      }
      case "documents":
        return (
          <><div className="cp-section-intro"><div><span>Step 04</span><h2>Documents</h2><p>Client, site and signed-contract files.</p></div><em>Rep editable</em></div>
           <div className="cp-upload-grid"><div className="cp-upload"><input id="profile-file" type="file" multiple onChange={acceptFiles}/><label htmlFor="profile-file"><b>Upload Selected Files</b><span>Rename each file before uploading: Preferred Name - Document Type - Number.</span></label>{fileError && <p role="alert">{fileError}</p>}</div><div className="cp-document-types"><header><div><span>Accepted Document Labels</span><small>These are upload results, not selections. A label turns green after its matching file is uploaded.</small></div><b>{documents.length} files attached</b></header><div className="cp-document-columns">{documentTypeColumns.map((column, columnIndex) => <div className="cp-document-column" key={columnIndex === 0 ? "frequent" : "other"}>{column.map((type) => { const uploaded = uploadedDocumentTypes.has(type.label); return <div key={type.label} className={`cp-document-status ${uploaded ? "uploaded" : ""}`}><span aria-hidden="true">{uploaded ? "✓" : "○"}</span><strong>{type.label}</strong><em>{uploaded ? "Uploaded" : "Awaiting upload"}</em></div>; })}</div>)}</div></div></div>
          <div className="cp-file-list">{documents.map((file, index) => <article key={`${file.name}-${index}`}><b>{file.name.split(".").pop()?.toUpperCase()}</b><div><strong>{file.name}</strong><span>{file.label} · Linked to {clientRecordId}</span></div><em>Ready</em></article>)}</div></>
        );
      case "activity":
        if (!management) return <section className="cp-activity-readonly">
          <h2>Client Activity Log</h2>
          <Link href={"/client-activity?" + new URLSearchParams({ view: "rep", rep: account, leadId: selectedLeadId })}>Open Client Activity Log</Link>
        </section>;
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
                  <time>{crmDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time>
                  <strong>{entry.person} · {entry.source}</strong>
                  <p>{entry.detail}</p>
                  <small>{entry.followUpAt ? `Next follow-up: ${crmDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.followUpAt))}` : "No follow-up time recorded"}</small>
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
          const submissionStatus = record.awaitingFinance ? "Awaiting Finance Approval" : submissionPath === "approved" ? "Submitted" : "Management Review";
          const contractSigned = record.signed;
          const dealOutcome = { outcome: "Won", dealStage: "Won Deal", updatedAt: selectedProfile?.wonAt, repName: record.repName ?? "Not recorded" };
          const outcomeUpdatedAt = dealOutcome.updatedAt
            ? crmDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(dealOutcome.updatedAt))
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
                <article><span>Last Submission Update</span><strong>{crmDateFormatter({dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney"}).format(new Date(record.at))}</strong></article>
              </div>
              <div className="cp-submission-history-timeline">
                <article className="complete"><b>1</b><div><span>Signed Contract</span><strong>{contractSigned ? "Recorded" : "Awaiting"}</strong><small>Source document attached to the client record.</small></div></article>
                <article className={submissionPath ? "complete" : "current"}><b>2</b><div><span>Sale Submission</span><strong>{submissionPath ? submissionStatus : "No submission recorded"}</strong><small>{submissionPath ? "The submitted pathway and outcome are retained here." : "Use Sales Submission from the sidebar when the order is ready."}</small></div></article>
                <article className={dealOutcome.outcome ? "complete" : "pending"}><b>3</b><div><span>Outcome</span><strong>{dealOutcome.outcome ?? (manualApprovalRequested ? "Awaiting management" : "Not available")}</strong><small>Deal integration supplies the final Won, Nurture or Lost outcome.</small></div></article>
              </div>
              <Link className="cp-open-sale-submission" href={"/sales-submission?" + new URLSearchParams({ leadId: selectedLeadId, rep: account })}>Open Sale Submission →</Link>
            </section></>
          );
        }
        if (profileOutdated) return <section className="review-editor" role="alert">
          <h2>Client Profile has changed</h2>
          <button type="button" onClick={() => window.location.reload()}>Reload saved details</button>
        </section>;
        if (!selectedProfile) return <section className="review-editor">
          <h2>Complete Client Profile first</h2>
          <p>Save the client, project and grid details in Client Profile before reviewing this order.</p>
          <button type="button" className="primary" onClick={() => openProfileForOrder("client")}>Open Client Profile</button>
        </section>;
        if (dealSubmitted || manualApprovalRequested || (submissionPath && submissionMessageIndex !== null)) {
          const celebration = submissionMessages[submissionMessageIndex ?? 0];
          return <section className={`cp-submission-success ${submissionPath}`}>
            <div className="cp-celebration-sparks" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
            <span>{selectedProfile?.submission?.awaitingFinance ? "SUBMITTED - AWAITING FINANCE APPROVAL" : dealSubmitted ? "APPROVED SUBMISSION SENT" : "MANAGEMENT APPROVAL SUBMISSION SENT"}</span>
            <div className="cp-success-mark" aria-hidden="true">✓</div>
            <p className="cp-success-personal">Great work, {account}.</p>
            <h2>{celebration.title}</h2>
            <p className="cp-success-message">{celebration.message}</p>
            <div className="cp-success-summary">
              <article><b>CLIENT</b><strong>{clientName}</strong><small>The submission is recorded against this client.</small></article>
              <article><b>STATUS</b><strong>{selectedProfile?.submission?.awaitingFinance ? "Awaiting Finance Approval" : dealSubmitted ? "Approved Handover" : "Management Review"}</strong><small>{dealSubmitted ? "All required checks were completed." : `${managementApprovalItems.length} outstanding items were included for review.`}</small></article>
              <article><b>NEXT MOVE</b><strong>{dealSubmitted ? "Stay Connected" : "Follow Up"}</strong><small>{submissionPath === "approved" ? "Keep the client informed while management continues the handover." : "Keep chasing the outstanding items while management reviews the submission."}</small></article>
            </div>
            <blockquote className="cp-vick-note"><b>A NOTE FROM VICK</b><span>{submissionPath === "approved" ? "Projects will love you for this clean submission. This is how we look after the client and each other—great work." : "Good call raising what is missing instead of letting it slip. Keep chasing the open items and finish the handover strong."}</span></blockquote>
            <Link className="cp-success-action" href="/lead-management">Return to My Leads</Link>
            <small>Your accuracy protects the client and helps the whole team deliver.</small>
          </section>;
        }
        return (
          <>{!reviewFinished ? <OrderReview key={firstPending} steps={reviewSteps} index={firstPending} checked={fieldChecked}
            blocked={stepBlocked(firstPending)}
            editor={firstPending < 3 || firstPending === 6 ? (
              missingDetails[firstPending]?.length ? <div className="review-editor"><strong role="alert">Required before continuing: {missingDetails[firstPending].map(field => field.label).join(", ")}</strong></div> : undefined
            ) : reviewSteps[firstPending].title === "Documents" ? <div className="review-editor">
              <a target="_blank" rel="noopener noreferrer" href={"/deals?" + new URLSearchParams({rep:account, dealId:reviewDealId}) + "#deal-attachments"}>Open attachments in Deal Space ↗</a>
              {missingFiles.length > 0 && <p role="status">Required before continuing: {missingFiles.map(type => type === "Signed Contract" ? "Signed Sales Contract" : type).join(", ")}.</p>}
              {fileError && <p role="alert">{fileError}</p>}
            </div> : reviewSteps[firstPending].title === "Price" ? <div className="review-editor">
              <strong role="status">{priceCheck?.message ?? "Checking the signed price..."}</strong>
              {!priceCheck?.allowed && <button type="button" onClick={()=>{setVerified(undefined);setRetryPrice(value=>value+1);}}>Recheck price</button>}
              {priceCheck?.allowed===false && priceCheck.message.startsWith("Manager Discount") && <button type="button" disabled={requestedPriceKey===priceKey} onClick={()=>{
                requestDiscount({input:priceInput,rep:account,client:clientName,at:new Date().toISOString(),label:priceInput.packageId});
                setRequestedPriceKey(priceKey);
              }}>{requestedPriceKey===priceKey?"Sent to Price Approvals":"Request Manager Discount"}</button>}
              {awaitingFinance && <span>You can submit this order. It will remain awaiting finance approval.</span>}
            </div> : reviewSteps[firstPending].title === "Products" && productErrors.length ? <div className="review-editor">
              <div role="alert">{productErrors.map(error => <p key={error}>{error}</p>)}</div>
              <span>Ask Admin to correct any signed product that does not match Inventory.</span>

            </div> : undefined}
            onCheck={(field,yes) => setProfileSectionChecks(current => ({...current,[field.id]:yes ? checkValue(field) : ""}))}
            onBack={index => {setConfirmedSteps(confirmedSteps.slice(0,index));setRepDeclaration(false);}}
            onSave={() => {
              if (!stepBlocked(firstPending) && reviewChecked(reviewSteps[firstPending])) saveOrderDraft(fingerprints.slice(0,firstPending+1));
            }}
            onAdvance={() => {
              if (!stepBlocked(firstPending) && reviewChecked(reviewSteps[firstPending])) setConfirmedSteps([...fingerprints.slice(0,firstPending+1)]);
            }} /> : <section className="cp-final-submission">
            <header><span>FINAL REP DECLARATION</span><h3>Confirm the Sale Before Handover.</h3><p>This confirmation applies to either submission path below.</p></header>
            <details className="submission-reference"><summary>Preview sales order</summary>{reviewSteps.map(step => <section key={step.title}><h3>{step.title}</h3><dl>{step.items.map(item => <div key={item.id}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl></section>)}</details>
            <label className="cp-final-disclaimer"><input type="checkbox" checked={repDeclaration} disabled={dealSubmitted} onChange={() => setRepDeclaration((current) => !current)} /><span><b>Rep Disclaimer</b>I confirm that I have reviewed the available sale information, every completed item is correct and accurate, every outstanding item is recorded, and missing items remain my responsibility until supplied.</span></label>
            <div className="cp-submission-choice-tabs">
              <article className={reviewCompleteForApproval ? "ready" : "blocked"}>
                <span>ALL REQUIRED CHECKS COMPLETE</span><h4>Approved Submission</h4><p>{reviewCompleteForApproval ? "All section checks, mandatory documents and any required Finance approval are complete." : "This option unlocks only after every required check is complete."}</p>
                <button className="primary" type="button" disabled={!approvedSubmissionReady || dealSubmitted} onClick={() => reviewSubmission("approved")}>{dealSubmitted ? "Approved Submission Sent" : repDeclaration ? "Review Approved Submission" : "Accept Disclaimer First"}</button>
              </article>
              <article className={!reviewCompleteForApproval ? "attention" : "not-required"}>
                <span>OUTSTANDING ITEMS REQUIRE REVIEW</span><h4>{awaitingFinance ? "Awaiting Finance Approval" : "Management Approval Submission"}</h4><p>{reviewCompleteForApproval ? "No management exception is currently required." : `${managementApprovalItems.length} outstanding items will be sent to management without being marked complete.`}</p>
                {!reviewCompleteForApproval && <ul>{managementApprovalItems.slice(0, 6).map((item) => <li key={item}>{item}</li>)}</ul>}
                <button className="exception" type="button" disabled={reviewCompleteForApproval || !repDeclaration || dealSubmitted || manualApprovalRequested} onClick={() => reviewSubmission("management")}>{manualApprovalRequested ? "Management Approval Submitted" : repDeclaration ? awaitingFinance ? "Submit Order - Awaiting Finance Approval" : "Review Management Approval Request" : "Accept Disclaimer First"}</button>
              </article>
            </div>
            {manualApprovalRequested && <small className="cp-submission-confirmation">Recorded under Approvals → Submission Approvals. Every outstanding item remains visible and assigned to the rep until supplied and verified.</small>}
            <button type="button" onClick={() => {setConfirmedSteps([]);setRepDeclaration(false);}}>Review order again</button>
          </section>}
          <section className="submission-reference" aria-label="Order attachments">
            <header className="attachment-heading"><h2>Order attachments</h2><a href={"/deals?" + new URLSearchParams({rep:account,dealId:reviewDealId}) + "#deal-attachments"} target="_blank" rel="noopener noreferrer">Open Deal Space ↗</a></header>
            <ul className="submission-attachments" aria-label="Order files" tabIndex={0}>{documents.map(file => {
              const canOpen = ["application/pdf","image/png","image/jpeg","image/webp","image/gif","image/bmp","text/plain"].includes(file.mime ?? "");
              return <li key={file.label + ":" + file.name}><span><strong>{file.label}</strong><small title={file.name}>{file.name}</small></span>
                {file.previewUrl && <div>{canOpen && <a href={file.previewUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${file.name} in a new tab`}>Open file ↗</a>}
                  <a href={file.previewUrl} download={file.name} aria-label={`Download ${file.name}`}>Download</a></div>}</li>;
            })}
              {missingMandatoryDocuments.map(type => <li key={type}>
                <strong>{type === "Signed Contract" ? "Signed Sales Contract" : type}</strong>
                <small>Awaiting attachment</small>
              </li>)}
            </ul>
          </section>
          {(signedContractDocument?.previewUrl || (selectedLeadId === "LOCAL-JACK-DEAL-5" && account === "Jack")) && <section className="submission-reference" aria-label="Signed sales contract"><h2>Signed sales contract</h2>
            {signedContractDocument?.previewUrl ? <><p>{signedContractDocument.name}</p>
              {signedContractDocument.mime?.startsWith("image/") ? <img src={signedContractDocument.previewUrl} alt="Uploaded signed sales contract" /> : (signedContractDocument.mime === "application/pdf" || /\.pdf$/i.test(signedContractDocument.name)) ? <iframe title="Signed sales contract" src={signedContractDocument.previewUrl} /> : <p>Download this file to review it.</p>}
              <a href={signedContractDocument.previewUrl} download={signedContractDocument.name}>Download contract</a></> : <>
              <p>Sample contract for testing. Attach it in Deal Space to test the signed contract check.</p>
              <iframe title="Sample signed sales contract" src="/test-files/Priya%20Arden%20-%20Signed%20Sales%20Contract.pdf" />
              <a href="/test-files/Priya%20Arden%20-%20Signed%20Sales%20Contract.pdf" download>Download sample contract</a>
            </>}
          </section>}</>
        );
    }
  }

  if (selectionState === "loading") return <main><p role="status">Opening client profile…</p></main>;
  if (selectionState === "missing") return <main><h1>{salesSubmissionMode ? "Sale Submission requires a Sale Won deal" : "Client record unavailable"}</h1>{salesSubmissionMode && <ClientRegisterBack token={params.get("registerReturn")} />}<Link href={salesSubmissionMode ? saleBoardHref : "/client-profile"}>{salesSubmissionMode ? "Open Sale Submission" : "Open Client Register"}</Link></main>;

  return (
    registerOpen ? <main className="cp-app cp-register-app cp-profile-theme">
      <aside className="cp-sidebar">
        <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active={salesSubmissionMode ? "sales-submission" : "client-profile"} view={management ? "management" : "rep"} previewRep={management ? undefined : account} />
        {!management && <RepSidebarFooter rep={account} />}
      </aside>
      <section className="cp-workspace">
        <header className="cp-topbar"><div><span>SALES MATRIX</span><strong>{salesSubmissionMode ? "Sale Submission" : "Client Profile"}</strong></div></header>
        <div className="cp-content cp-register-content">
          {salesSubmissionMode && <ClientRegisterBack token={registerReturnToken} />}
          <section data-crm-hero className="crm-workspace-hero cp-register-hero"><div><h1>{salesSubmissionMode ? "Sale Submission" : "Client Register"}</h1></div></section>
          {salesSubmissionMode && <SubmissionTabs rep={account} submitting={params.get("tab") !== "incomplete"} incomplete={params.get("tab") === "incomplete"} />}
          {!salesSubmissionMode && <div role="tablist" aria-label="Client stage" className="cp-stage-tabs">
            {registerStageTabs.map((tab, index) => (
              <button key={tab} type="button" role="tab" id={"cp-stage-" + tab} tabIndex={stageTab === tab ? 0 : -1}
                aria-selected={stageTab === tab} aria-controls="cp-client-stage-panel"
                onClick={() => selectRegisterStage(tab)}
                onKeyDown={event => {
                  const last = registerStageTabs.length - 1;
                  const next = event.key === "ArrowRight" ? (index + 1) % registerStageTabs.length
                    : event.key === "ArrowLeft" ? (index + last) % registerStageTabs.length
                    : event.key === "Home" ? 0 : event.key === "End" ? last : undefined;
                  if (next === undefined) return;
                  event.preventDefault();
                  selectRegisterStage(registerStageTabs[next]);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                }}>{registerStageLabels[tab]}</button>
            ))}
          </div>}
          {salesSubmissionMode ? <DraftRegister incomplete={params.get("tab") === "incomplete"} rep={account} rows={clientRegister.sales.filter(row=>!savedProfiles.some(profile=>profile.submission && (profile.submission.dealId===row.wonDealId || (!profile.submission.dealId && profile.clientId===row.clientId))))} /> : <div className="cp-client-directory" id="cp-client-stage-panel" role={salesSubmissionMode ? undefined : "tabpanel"} aria-labelledby={salesSubmissionMode ? undefined : "cp-stage-" + stageTab}>
            {saleOverview && <section className="cp-client-summary" aria-labelledby="cp-sale-overview">
              <header><h2 id="cp-sale-overview">Sales Overview</h2></header>
              <nav className="cp-register-statuses" aria-label="Filter deals by outcome"><div>{(Object.keys(saleOverview) as SaleRegisterView[]).map(view => (
                <button key={view} type="button" aria-pressed={saleRegisterView === view} onClick={() => {
                  setSaleRegisterView(view);
                  setRegisterPage(1);
                }}>
                  <span>{saleOverview[view].label}</span><strong>{saleOverview[view].rows.length}</strong>
                </button>
              ))}</div></nav>
            </section>}
            {!salesSubmissionMode && !saleTabOpen && stageTab === "All" && <section className="cp-client-summary" aria-labelledby="cp-all-clients-summary">
              <header><h2 id="cp-all-clients-summary">{management ? "Team Clients" : "My Clients"}</h2></header>
              <nav className="cp-register-statuses" aria-label="Filter clients by stage"><div>{registerStageTabs.map(stage => (
                <button key={stage} type="button" aria-pressed={stage === "All"} onClick={() => selectRegisterStage(stage)}>
                  <span>{registerStageLabels[stage]}</span>
                  <strong>{stage === "All" ? matchingProfiles.length : matchingProfiles.filter(profile => profile.clientStage === stage).length}</strong>
                </button>
              ))}</div></nav>
            </section>}
            {!salesSubmissionMode && !saleTabOpen && stageTab !== "All" && <section className="cp-client-summary" aria-labelledby="cp-my-clients">
              <header><h2 id="cp-my-clients">{management ? "Team Clients" : "My Clients"}</h2><button type="button" aria-pressed={registerStage === "All"} onClick={() => { setRegisterStage("All"); setRegisterPage(1); }}>{allStatusLabel} <strong>{matchingProfiles.length}</strong></button></header>
              <nav className="cp-register-statuses" aria-label="Filter clients by status"><div>{visibleStatuses.map(status => (
                <button key={status} type="button" aria-pressed={registerStage === status} onClick={() => { setRegisterStage(current => current === status ? "All" : status); setRegisterPage(1); }}>
                  <span>{status}</span><strong>{matchingProfiles.filter(profile => profile.status === status).length}</strong>
                </button>
              ))}</div></nav>
            </section>}
            <form className="cp-register-search" data-stage-filter={salesSubmissionMode ? undefined : ""} aria-label="Search clients" onSubmit={event => {
              event.preventDefault();
              setRegisterQuery(draftQuery);
              setAppliedMonths(draftMonths);
              setRegisterClientType(draftClientType);
              setRegisterYear(draftYear);
              if (stageTab !== draftStageTab) selectRegisterStage(draftStageTab);
              setRegisterPage(1);
              monthDropdown.current?.hidePopover();
            }}>
              <label className="cp-client-search-box"><span>Search Clients</span><input type="search" value={draftQuery} onChange={event => setDraftQuery(event.target.value)} placeholder="Search by Client Name, Phone No, Address or Suburb" /></label>
              {!salesSubmissionMode && <label><span>Client Stage</span><select value={draftStageTab} onChange={event => setDraftStageTab(event.target.value as RegisterStageTab)}>
                {registerStageTabs.map(stage => <option key={stage} value={stage}>{registerStageLabels[stage]}</option>)}
              </select></label>}
              <label><span>{CLIENT_TYPE_LABEL}</span><select value={draftClientType} onChange={event => setDraftClientType(event.target.value as SiteType | "")}>
                <option value="">All client types</option>
                {clientTypes.map(type => <option key={type}>{type}</option>)}
              </select></label>
              <fieldset className="cp-period-field">
                <legend>Month &amp; Year</legend>
                <button type="button" className="cp-period-trigger" popoverTarget="cp-period-options" aria-label={`Months: ${monthLabel}`}>
                  <span title={draftMonthLabels.join(", ")}>{monthLabel}</span>
                </button>
                <fieldset className="cp-month-options" id="cp-period-options" popover="auto" ref={monthDropdown}><legend>Months</legend>
                  <label><input type="checkbox" checked={selectedDraftMonths.length === registerMonths.length} onChange={event => setDraftMonths(event.target.checked ? registerMonths.map(month => month.value) : [])} /><span>All Months</span></label>
                  {registerMonths.map(({ value: key, label }) => <label key={key}>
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
                </fieldset>
                <select aria-label="Year" value={draftYear} onChange={event => setDraftYear(event.target.value)}>
                  <option value="All">All Years</option>
                  {availableYears.map(year => <option key={year}>{year}</option>)}
                </select>
              </fieldset>
              <button className="primary" type="submit" disabled={!selectedDraftMonths.length}>Submit</button>
              <button className="secondary" type="button" onClick={() => {
                setDraftQuery(""); setRegisterQuery("");
                setDraftMonths(null); setAppliedMonths(null);
                setDraftClientType(""); setRegisterClientType("");
                setDraftYear("All"); setRegisterYear("All");
                selectRegisterStage("All");
                monthDropdown.current?.hidePopover();
              }}>Clear</button>
            </form>
            <section className="cp-client-records" aria-label="Client register">
            <CrmScrollArea className="cp-register-table" role="region" aria-label="Scrollable client register">
              <table className="crm-front-register" aria-label="Client profiles">
                <colgroup><col className="cp-client-column" /><col span={9} /></colgroup>
                <thead><tr>{["Client Name", "Client ID", "Client Stage", "Status", "Rep Name", "System Type", CLIENT_TYPE_LABEL, showingSales ? "Submission Status" : "Next Action", "Creation Log", "Last Update"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{visibleRegisterProfiles.map((profile) => {
                  const name = profile.preferredName || "New Client";
                  const phoneValue = profile.phone?.trim() ?? "";
                  const phone = phoneValue.replace(/[^+\d]/g, "");
                  const hasPhone = /^\+?\d+$/.test(phone);
                  const email = profile.email?.trim() ?? "";
                  const emailHref = /^[^@\s]+@[^@\s]+$/.test(email) ? "mailto:" + email.split("@").map(encodeURIComponent).join("@") : "";
                  const fullAddress = [profile.address, profile.suburb, profile.postcode].map(part => part?.trim()).filter(Boolean).join(" ");
                  const clientType = profile.siteType;
                  const href = profile.href;
                  const openClient = () => {
                    if (!href || !profile.leadId) return;
                    const leadId = profile.leadId;
                    void admitSelection(() => {
                      const target = salesSubmissionMode ? href + (registerReturnToken ? "&" + new URLSearchParams({ registerReturn: registerReturnToken }) : "") : rememberClientRegister(href, {
                        leadId, clientStage: profile.clientStage, stageTab, saleView: saleRegisterView,
                        status: registerStage, query: registerQuery, months: appliedMonths, year: registerYear,
                        clientType: registerClientType, page: currentRegisterPage, rep: account, management,
                      });
                      if (hostedReview) window.location.assign(target);
                      else router.push(target);
                    });
                  };
                  const contacts: ClientContact[] = [
                    { label: "Phone", value: phoneValue, href: hasPhone ? `tel:${phone}` : "", action: "Call number" },
                    { label: "Email", value: email, href: emailHref, action: "Open email app" },
                    { label: "Location", value: fullAddress, href: fullAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}` : "", action: "Open in Maps" },
                  ];
                  const highlighted = profile.leadId === returnedProfile?.leadId && profile.clientStage === returnedProfile?.clientStage;
                  return <tr key={profile.clientStage + ":" + profile.clientId} data-returned-client={highlighted ? "" : undefined} ref={highlighted ? returnedRow : undefined}>
                    <th scope="row"><div className="cp-client-identity">
                      {href ? <button type="button" className="cp-client-name crm-record-name" onClick={openClient} title={name}>{name}</button> : <strong title={name}>{name}</strong>}
                      <div className="cp-client-icons" role="group" aria-label={`Contact ${name}`}>
                        {contacts.map(contact => {
                          const icon = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{contactIcons[contact.label]}</svg>;
                          return contact.href
                            ? <button key={contact.label} type="button" aria-label={`Show ${contact.label.toLowerCase()} details for ${name}`} aria-haspopup="dialog" title={contact.label} onClick={() => setSelectedContact({ contact, client: name })}>{icon}</button>
                            : <span key={contact.label} aria-label={`${contact.label} unavailable`} role="img" title={`${contact.label} unavailable`}>{icon}</span>;
                        })}
                      </div>
                    </div></th>
                    <td>{profile.clientId}</td>
                    <td><span className="cp-value-badge cp-classification-badge">{profile.clientStage}</span></td>
                    <td><span className="cp-value-badge cp-stage">{profile.status}</span></td>
                    <td>{profile.owner || "Unassigned"}</td>
                    <td><span className="cp-value-badge cp-classification-badge" title={profile.systemType}><span>{profile.systemType || "—"}</span></span></td>
                    <td><span className="cp-value-badge cp-classification-badge">
                      {clientType ? <span>{clientType}</span> : <span aria-label="Client Type not recorded">—</span>}
                    </span></td>
                    <td className="cp-register-next" title={profile.nextAction}>{profile.nextAction || "—"}</td>
                    <td><time dateTime={profile.creationDate}>{formatAustralianDateTime(profile.creationDate || null)}</time></td>
                    <td>{profile.lastUpdate ? <time dateTime={profile.lastUpdate}>{formatAustralianDateTime(profile.lastUpdate)}</time> : <span aria-label="No update recorded">—</span>}</td>
                  </tr>;
                })}{!filteredRegisterProfiles.length && <tr><td className="cp-register-empty" colSpan={10}>{showingSales ? "No won sales or submissions match this search."
                  : saleTabOpen ? "No deals match this search." : "No client profile matches this search."}</td></tr>}</tbody>
              </table>
            </CrmScrollArea>
            <footer className="cp-register-pagination"><span>Showing {filteredRegisterProfiles.length ? (currentRegisterPage - 1) * 20 + 1 : 0}–{Math.min(currentRegisterPage * 20, filteredRegisterProfiles.length)} of {filteredRegisterProfiles.length} clients</span><div><button type="button" aria-label="Previous clients" disabled={currentRegisterPage <= 1} onClick={() => setRegisterPage(currentRegisterPage - 1)}>← Previous</button><strong>Page {currentRegisterPage} of {registerPageCount}</strong><button type="button" aria-label="Next clients" disabled={currentRegisterPage >= registerPageCount} onClick={() => setRegisterPage(currentRegisterPage + 1)}>Next →</button></div></footer>
            </section>
          </div>}
        </div>
      </section>
      {selectedContact && <ClientContactDialog {...selectedContact} onClose={() => setSelectedContact(null)} />}
    </main> : <main className="cp-app cp-profile-theme" onClickCapture={cancelRegisterReturn} onChangeCapture={cancelRegisterReturn}>
      <aside className="cp-sidebar">
        <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active={salesSubmissionMode ? "sales-submission" : "client-profile"} view="rep" previewRep={account} />
        <RepSidebarFooter rep={account} />
      </aside>

      <section className="cp-workspace">
        <header className={`cp-topbar ${bookingOpen ? "focused" : ""}`}><div><span>{salesSubmissionMode ? "SALE SUBMISSION" : "CLIENT PROFILE"}</span><strong>{salesSubmissionMode ? "Review and submit the signed order." : `Preferred Name · ${clientName || "New Client"}`}</strong></div></header>
        <div className="cp-content">
          {salesSubmissionMode && <ClientRegisterBack token={registerReturnToken}>
            <Link href={saleBoardHref}>← Back to Sale Submission</Link>
          </ClientRegisterBack>}
          <section data-crm-hero className="crm-workspace-hero cp-hero">
            <div><span>{leadStatus.toUpperCase()} · {salesSubmissionMode ? "SIGNED ORDER REVIEW" : leadBookedAt ? "MEETING BOOKED" : "CLIENT RECORD"}</span><h1>{salesSubmissionMode ? legalClientName || clientName || "Sale Submission" : clientName}</h1><p>{salesSubmissionMode ? "Legal Name from the source document · check the signed sale information before handover." : `${clientRecordId} · ${selectedLeadNumber || selectedLeadId}`}</p></div>
          </section>
          {salesSubmissionMode && <>
            <SubmissionTabs rep={account} submitting>
              {selectedProfile && reviewDealId && !profileOutdated && !dealSubmitted && !manualApprovalRequested && <>
                <button type="button" title="To correct these details, update Client Profile and return to this order."
                  onClick={() => openProfileForOrder(firstPending === 2 ? "grid" : [1,4,6].includes(firstPending) ? "site" : "client")}>
                  Open Client Profile
                </button>
                <button type="button" className="save-order-draft" onClick={() => saveOrderDraft()}>Save draft and exit</button>
              </>}
            </SubmissionTabs>
            {draftError && <span role="alert">{draftError}</span>}
          </>}

          {returnDeal && <div className="cp-actions">
            <button type="button" className="primary" onClick={() => saveCurrentProfile(() => router.push("/sales-submission?" + new URLSearchParams({rep:account,leadId:selectedLeadId,dealId:returnDeal})))}>Save and return to order</button>
          </div>}
          {!salesSubmissionMode && <nav className="cp-client-actions" aria-label="Client actions">
            <button type="button" className="secondary" onClick={returnToRegister}>← All Clients</button>
            {fromWorkLead && <Link className="cp-work-lead-return" href={"/rep-leads?" + workLeadParams}>← Back to Work Lead</Link>}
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
              <section className="cp-card" key={activeSection}>{sectionBody()}{!salesSubmissionMode && !["activity", "submission", "installation-progress"].includes(activeSection) && <footer className="cp-actions"><button className="secondary" disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)}>← Previous</button><span role="status">{profileSaveMessage || (activeSection === "grid" && !nmiValidationComplete ? nmiError : activeSection === "documents" && !canViewSoldSections ? "Product and Price open after the deal is won and submitted." : `Filed under ${clientName || "New Client"}`)}</span><button className="save" type="button" onClick={() => saveCurrentProfile()}>Save</button><button className="primary" disabled={activeIndex === sections.length - 1 || (activeSection === "grid" && !nmiValidationComplete) || (activeSection === "documents" && !canViewSoldSections)} onClick={saveAndContinue}>Save &amp; Continue →</button></footer>}</section>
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
  const path = usePathname();
  return <ClientProfileWorkspace mode={path === "/sales-submission" ? "sales-submission" : "profile"} />;
}
