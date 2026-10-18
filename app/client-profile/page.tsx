"use client";

import Image from "next/image";
import Link from "next/link";
import { ChangeEvent, ReactNode, useMemo, useState } from "react";
import { calculateBatteryUnitCount } from "@/lib/battery-calculations.mjs";
import { calculateContractExtraSummary, calculateDealDiscount } from "@/lib/extra-calculations.mjs";
import { getProductGroupsForSystemType, type ContractSystemType } from "@/lib/product-system-groups.mjs";
import { calculateRackingKitCount, calculateRailCount } from "@/lib/racking-calculations.mjs";
import "./client-profile.css";

type SectionKey =
  | "client"
  | "site"
  | "grid"
  | "product"
  | "price"
  | "documents"
  | "submission";

type SiteType = "Residential" | "Commercial";
type SiteVisitStatus = "Visit Done" | "Visit Post Contract" | "Visit Pre Contract" | "Scheduled Visit" | "Request Inspection" | "Visit not Required";
type RemoteVisitOption = "Pictures Given" | "Video Given" | "Video Call" | "Google View" | "Request Inspection";
type GridConnection = "New Connect" | "Existing Connect" | "Upgrade Connect" | "Not Given";
type GridProvider = "" | "Endeavour" | "Ausgrid" | "Essential";
type PaymentMethod = "Cash" | "Bank" | "Bank + Cash" | "Finance";
type FinanceProvider = "Plenti" | "Brighte" | "Energy Eaze" | "Creditex" | "NSW Rebate - Plenti" | "NSW Rebate - Brighte";
type FinanceStatus = "Pending" | "Applied" | "Not Applied" | "Rejected" | "New Vendor" | "Approved";
type ExtraTreatment = "Charged" | "Included";
type SubmissionPath = "approved" | "management";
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

type ClientDocument = {
  name: string;
  label: DocumentType;
  previewUrl?: string;
};

const sections: { key: SectionKey; label: string; short: string }[] = [
  { key: "client", label: "Client Information", short: "Client" },
  { key: "site", label: "Site Information", short: "Site" },
  { key: "grid", label: "Grid Information", short: "Grid" },
  { key: "product", label: "Product Information", short: "Product" },
  { key: "price", label: "Price Information", short: "Price" },
  { key: "documents", label: "Document Information", short: "Documents" },
  { key: "submission", label: "Sale Submission Information", short: "Submit" },
];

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
const mandatoryDocumentTypes = documentTypeRules.filter((type) => type.required).map((type) => type.label);
const financeProviders: FinanceProvider[] = ["Plenti", "Brighte", "Energy Eaze", "Creditex", "NSW Rebate - Plenti", "NSW Rebate - Brighte"];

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

function ProductBrandSelect({ label, value, options }: { label: string; value: string; options: string[] }) {
  return (
    <label className="cp-product-select cp-brand-select">
      <span>{label}</span>
      <select defaultValue={value} aria-label={label}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
      <small>Copied from contract · options controlled by Inventory</small>
    </label>
  );
}

export default function ClientProfilePage() {
  const [activeSection, setActiveSection] = useState<SectionKey>("client");
  const [siteType, setSiteType] = useState<SiteType>("Residential");
  const [siteVisitStatus, setSiteVisitStatus] = useState<SiteVisitStatus>("Visit Done");
  const [strataManaged, setStrataManaged] = useState(false);
  const [remoteVisitOptions, setRemoteVisitOptions] = useState<RemoteVisitOption[]>([]);
  const [gridConnection, setGridConnection] = useState<GridConnection>("New Connect");
  const [nmi, setNmi] = useState("");
  const [gridProvider, setGridProvider] = useState<GridProvider>("");
  const [clientName, setClientName] = useState("Aarav Sharma");
  const [selectedDocumentTypes, setSelectedDocumentTypes] = useState<DocumentType[]>(["Meter Pic"]);
  const [documents, setDocuments] = useState<ClientDocument[]>([
    { name: "Aarav bill.pdf", label: "Electricity Bill" },
    { name: "Aarav meter.jpg", label: "Meter Pic" },
  ]);
  const [selectedReviewDocumentName, setSelectedReviewDocumentName] = useState("Aarav bill.pdf");
  const [profileSourceOpen, setProfileSourceOpen] = useState(false);
  const [fileError, setFileError] = useState("");
  const [productChangeOpen, setProductChangeOpen] = useState(false);
  const [productChangeSent, setProductChangeSent] = useState(false);
  const [contractSystemType, setContractSystemType] = useState<ContractSystemType>("PV + Battery");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Bank");
  const [financeProvider, setFinanceProvider] = useState<FinanceProvider>("Plenti");
  const [financeStatus, setFinanceStatus] = useState<FinanceStatus>("Not Applied");
  const [financeApplicationNo, setFinanceApplicationNo] = useState("");
  const [profileSectionChecks, setProfileSectionChecks] = useState<Record<string, boolean>>({});
  const [repDeclaration, setRepDeclaration] = useState(false);
  const [dealSubmitted, setDealSubmitted] = useState(false);
  const [manualApprovalRequested, setManualApprovalRequested] = useState(false);
  const [submissionPath, setSubmissionPath] = useState<SubmissionPath | null>(null);
  const [submissionMessageIndex, setSubmissionMessageIndex] = useState<number | null>(null);

  const activeIndex = sections.findIndex((section) => section.key === activeSection);
  const firstName = useMemo(() => clientName.trim().split(/\s+/)[0].toLowerCase(), [clientName]);
  const showSiteVisitChecks = siteVisitStatus !== "Visit not Required" || remoteVisitOptions.length > 0;
  const inspectionRequested = siteVisitStatus === "Request Inspection" || remoteVisitOptions.includes("Request Inspection");
  const productGroups = getProductGroupsForSystemType(contractSystemType);
  const showPvProducts = productGroups.pv;
  const showBatteryProducts = productGroups.battery;
  const showCabinetStorage = productGroups.cabinet;
  const showEvCharger = productGroups.ev;
  const showInverterProducts = productGroups.inverter;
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
  const protectedFullGpPrice: number | null = null;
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
  const uploadedDocumentTypes = new Set(documents.map((document) => document.label));
  const requiredDocumentTypes: DocumentType[] = [...mandatoryDocumentTypes, ...(strataManaged ? ["Strata Approval" as DocumentType] : [])];
  const mandatoryDocumentCount = requiredDocumentTypes.filter((type) => uploadedDocumentTypes.has(type)).length;
  const mandatoryDocumentsComplete = mandatoryDocumentCount === requiredDocumentTypes.length;
  const missingMandatoryDocuments = requiredDocumentTypes.filter((type) => !uploadedDocumentTypes.has(type));
  const signedContractDocument = documents.find((document) => document.label === "Signed Contract");
  const reviewingContract = selectedReviewDocumentName === "__contract__";
  const selectedReviewDocument = reviewingContract ? signedContractDocument : documents.find((document) => document.name === selectedReviewDocumentName) ?? documents[0];
  const financeApprovalComplete = paymentMethod !== "Finance" || financeStatus === "Approved";
  const clientChecklist = siteType === "Commercial" ? [
    { id: "client-company", label: "Company Name", value: "Yello Customer Pty Ltd" },
    { id: "client-business", label: "Business Name", value: "Yello Customer" },
    { id: "client-industry", label: "Industry", value: "Warehouse" },
    { id: "client-name", label: "Client Name", value: clientName },
    { id: "client-position", label: "Position", value: "Director" },
    { id: "client-abn", label: "ABN", value: "12 345 678 901" },
    { id: "client-phone", label: "Phone", value: "0400 123 456" },
    { id: "client-email", label: "Email", value: "aarav@example.com" },
    { id: "client-location", label: "Location", value: "12 Solar Street" },
    { id: "client-suburb-postcode", label: "Suburb & Postcode", value: "Parramatta NSW 2150" },
  ] : [
    { id: "client-name", label: "Client Name", value: clientName },
    { id: "client-phone", label: "Phone", value: "0400 123 456" },
    { id: "client-email", label: "Email", value: "aarav@example.com" },
    { id: "client-location", label: "Location", value: "12 Solar Street" },
    { id: "client-suburb-postcode", label: "Suburb & Postcode", value: "Parramatta NSW 2150" },
    { id: "client-type", label: "Client Type", value: siteType },
  ];
  const productChecklist = [
    { id: "product-system-type", label: "System Type", value: contractSystemType },
    ...(showPvProducts ? [
      { id: "product-panels", label: "Panels", value: "23 × Talesun 450 W" },
      { id: "product-racking", label: "Racking System", value: `${railCount} rails · ${rackingKitCount} kits` },
    ] : []),
    ...(showInverterProducts ? [{ id: "product-inverter", label: "Inverter", value: "2 inverter lines" }] : []),
    ...(showBatteryProducts ? [{ id: "product-battery", label: "Battery", value: `${contractBatterySizeKwh} kWh · ${batteryUnitCount ?? "Check quantity"} units` }] : []),
    ...(showCabinetStorage ? [{ id: "product-cabinet", label: "Cabinet", value: "Check signed contract model" }] : []),
    ...(showEvCharger ? [{ id: "product-ev", label: "EV Charger", value: "Check signed contract model" }] : []),
  ];
  const profileChecklists: Record<SectionKey, { description: string; items: { id: string; label: string; value: string }[] }> = {
    client: { description: "Check every client detail before moving forward.", items: clientChecklist },
    site: { description: "Check every site detail against the available evidence.", items: [
      { id: "site-building", label: "Building Type", value: siteType === "Residential" ? "Torrens Title" : "Warehouse" },
      { id: "site-strata", label: "Strata Managed", value: strataManaged ? "Yes — approval required" : "No" },
      { id: "site-phase", label: "Phase Type", value: "One - Phase" },
      { id: "site-roof", label: "Roof Type", value: "Tile" },
      { id: "site-height", label: "Height", value: "Single" },
      { id: "site-visit-check", label: "Site Visit", value: siteVisitStatus },
      { id: "site-remote", label: "Remote Site Visit", value: remoteVisitOptions.length ? remoteVisitOptions.join(", ") : "Not used" },
    ] },
    grid: { description: "Check the network and meter information for this site.", items: [
      { id: "grid-option", label: "Grid Connection", value: gridConnection },
      { id: "grid-nmi-check", label: "NMI", value: nmi || "Awaiting" },
      { id: "grid-provider-check", label: "Grid Provider", value: gridProvider || "Awaiting" },
      { id: "grid-retailer", label: "Retailer Name", value: "AGL" },
      { id: "grid-meter-check", label: "Meter Number", value: "MTR-10482" },
      { id: "grid-pole-check", label: "Pole Number", value: "Not supplied" },
    ] },
    product: { description: "System Type controls every product group that must be checked.", items: productChecklist },
    price: { description: "Check the final signed price, payments and approvals.", items: [
      { id: "price-total-check", label: "Total Price", value: `$${contractTotalPrice.toLocaleString("en-AU")}` },
      { id: "price-stc-check", label: "STC Points & Value", value: `${contractStcPoints} · $${contractStcValue.toLocaleString("en-AU")}` },
      { id: "price-extras-check", label: "Extras", value: `${contractExtras.length} contract lines` },
      { id: "price-discount-check", label: "Discount Applied", value: "Pending protected-price source" },
      { id: "price-deposit-check", label: "Deposit Checked", value: "$500 recorded" },
      { id: "price-payment-check", label: "OFP Pay Mode", value: paymentMethod },
      { id: "price-ofp-check", label: "OFP Price", value: "$5,292 recorded balance" },
      ...(paymentMethod === "Finance" ? [
        { id: "price-lender-check", label: "Check Lender", value: financeProvider },
        { id: "price-finance-status-check", label: "Finance Status Check", value: financeStatus },
      ] : []),
    ] },
    documents: { description: "Check every document required for this sale.", items: requiredDocumentTypes.map((type) => ({ id: `document-${type.toLowerCase().replaceAll(" ", "-")}`, label: type, value: uploadedDocumentTypes.has(type) ? "Ready" : "Awaiting" })) },
    submission: { description: "Complete the final handover checks before sending the sale.", items: [
      { id: "submit-disclaimer", label: "Rep Disclaimer", value: repDeclaration ? "Accepted" : "Awaiting acceptance" },
      { id: "submit-approved", label: "Approved Submission", value: "Available when every required check is complete" },
      { id: "submit-management", label: "Management Approval Submission", value: "Used when required items remain outstanding" },
    ] },
  };
  const reviewSectionKeys: SectionKey[] = ["client", "site", "grid", "product", "price", "documents"];
  const requiredProfileReviewItems = reviewSectionKeys.flatMap((key) => profileChecklists[key].items);
  const missingProfileReviewChecks = requiredProfileReviewItems.filter((item) => !profileSectionChecks[item.id]).map((item) => `${item.label}: ${item.value}`);
  const profileReviewChecksComplete = missingProfileReviewChecks.length === 0;
  const managementApprovalItems = [...missingMandatoryDocuments, ...missingProfileReviewChecks, ...(!financeApprovalComplete ? ["Finance approval"] : [])];
  const reviewCompleteForApproval = profileReviewChecksComplete && mandatoryDocumentsComplete && financeApprovalComplete;
  const approvedSubmissionReady = reviewCompleteForApproval && repDeclaration;
  const activeProfileChecklist = profileChecklists[activeSection];
  const completedProfileChecks = activeProfileChecklist.items.filter((item) => profileSectionChecks[item.id]).length;
  const isSectionComplete = (key: SectionKey) => key === "submission"
    ? dealSubmitted || manualApprovalRequested
    : profileChecklists[key].items.every((item) => profileSectionChecks[item.id]) && (key !== "documents" || mandatoryDocumentsComplete);
  const dealDiscount = calculateDealDiscount({
    fullGpPrice: protectedFullGpPrice,
    soldDealPrice: contractTotalPrice,
    chargedExtrasValue: extraSummary.chargedSaleValue,
    extrasNotChargedValue: extraSummary.discountApplied,
  });
  const contractInverters = [
    { brand: "Sungrow", size: "10 kW", type: "Hybrid", modelNo: "SH10RT", phaseType: "Three Phase" },
    { brand: "Sungrow", size: "5 kW", type: "PV", modelNo: "SG5.0RS", phaseType: "Single Phase" },
  ];

  function toggleRemoteVisit(option: RemoteVisitOption) {
    setRemoteVisitOptions((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
  }

  function toggleDocumentType(type: DocumentType) {
    setSelectedDocumentTypes((current) => current.includes(type) ? current.filter((item) => item !== type) : [...current, type]);
    setFileError("");
  }

  function submitDeal() {
    if (!approvedSubmissionReady || dealSubmitted) return;
    setDealSubmitted(true);
    setSubmissionPath("approved");
    setSubmissionMessageIndex(Math.floor(Math.random() * submissionMessages.length));
  }

  function requestManualApproval() {
    if (reviewCompleteForApproval || !repDeclaration || dealSubmitted || manualApprovalRequested) return;
    setManualApprovalRequested(true);
    setSubmissionPath("management");
    setSubmissionMessageIndex(Math.floor(Math.random() * submissionMessages.length));
  }

  function updateNmi(value: string) {
    const normalised = value.replace(/\s+/g, "");
    setNmi(value);
    if (normalised.startsWith("431")) setGridProvider("Endeavour");
    else if (normalised.startsWith("410")) setGridProvider("Ausgrid");
    else if (normalised.startsWith("400") || normalised.startsWith("420")) setGridProvider("Essential");
  }

  function acceptFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    if (!selectedDocumentTypes.length) {
      setFileError("Select at least one document label before uploading files.");
      event.target.value = "";
      return;
    }
    const labelled = selected.map((file) => {
      const name = file.name.toLowerCase();
      const matchedRule = documentTypeRules.find((rule) => selectedDocumentTypes.includes(rule.label) && rule.keywords.some((keyword) => name.includes(keyword)));
      return { file, matchedRule, validClient: Boolean(firstName && name.includes(firstName)) };
    });
    const rejected = labelled.filter((item) => !item.validClient || !item.matchedRule);
    if (rejected.length) {
      setFileError(`Each file must include ${firstName || "the client first name"} and match one of the selected document labels.`);
      event.target.value = "";
      return;
    }
    const acceptedDocuments = labelled.map(({ file, matchedRule }) => ({ name: file.name, label: matchedRule!.label, previewUrl: URL.createObjectURL(file) }));
    setDocuments((current) => [...current, ...acceptedDocuments]);
    if (acceptedDocuments[0]) setSelectedReviewDocumentName(acceptedDocuments[0].name);
    setFileError("");
    event.target.value = "";
  }

  function goTo(index: number) {
    const next = sections[Math.max(0, Math.min(sections.length - 1, index))];
    setActiveSection(next.key);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function sectionBody() {
    switch (activeSection) {
      case "client":
        return (
          <>
            <div className="cp-section-intro"><div><span>Step 01</span><h2>Know Who We&apos;re Helping.</h2><p>Keep the client details accurate so every proposal and document starts correctly.</p></div><em>Rep editable</em></div>
            <div className="cp-form-grid">
              <Field label="Site Type" required><select value={siteType} onChange={(event) => setSiteType(event.target.value as SiteType)}><option>Residential</option><option>Commercial</option></select></Field>
              {siteType === "Residential" ? (
                <>
                  <Field label="Client Name" required><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Contact 1" required><input type="tel" defaultValue="0400 123 456" /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" /></Field>
                  <Field label="Email 1"><input type="email" defaultValue="aarav@example.com" /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" /></Field>
                </>
              ) : (
                <>
                  <Field label="Company Name" required><input defaultValue="Yello Customer Pty Ltd" /></Field>
                  <Field label="Business Name"><input defaultValue="Yello Customer" /></Field>
                  <Field label="Industry" required><select defaultValue="Warehouse">{industries.map((item) => <option key={item}>{item}</option>)}</select></Field>
                  <Field label="Client Name" required><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></Field>
                  <Field label="Position"><select defaultValue="Director"><option>Director</option><option>Owner</option><option>Partner</option><option>CEO</option><option>Sole Trader</option><option>Other</option></select></Field>
                  <Field label="ABN"><input defaultValue="12 345 678 901" /></Field>
                  <Field label="Contact 1" required><input type="tel" defaultValue="0400 123 456" /></Field>
                  <Field label="Contact 2"><input type="tel" placeholder="Optional" /></Field>
                  <Field label="Email 1"><input type="email" defaultValue="aarav@example.com" /></Field>
                  <Field label="Email 2"><input type="email" placeholder="Optional" /></Field>
                </>
              )}
              <Field label="Location" required><input defaultValue="12 Solar Street" /></Field>
              <Field label="Suburb" required><input defaultValue="Parramatta" /></Field>
              <Field label="Postcode" required><input inputMode="numeric" defaultValue="2150" /></Field>
            </div>
          </>
        );
      case "site":
        return (
          <><div className="cp-section-intro"><div><span>Step 02</span><h2>Confirm the Site.</h2><p>Only the essentials needed to price and prepare this job safely.</p></div><em>Rep editable</em></div>
          <div className="cp-form-grid">
            <Field label="Building Type" required><select onChange={(event) => setStrataManaged(event.target.value.includes("Strata"))}><option>{siteType === "Residential" ? "Torrens Title" : "Warehouse"}</option>{siteType === "Residential" ? <><option>Townhouse</option><option>Duplex - Strata</option><option>Villa Strata</option></> : <><option>Petrol Station</option><option>Supermarket</option><option>Office Suite</option><option>Other</option></>}</select></Field>
            <Field label="Strata Managed" hint="Select for any residential or commercial site controlled by strata."><label className="cp-inline-toggle"><input type="checkbox" checked={strataManaged} onChange={(event) => setStrataManaged(event.target.checked)} /><span>Yes — Strata Approval required</span></label></Field>
            <Field label="Phase Type" required><select><option>One - Phase</option><option>Two - Phase</option><option>Three - Phase</option><option>Unsure</option></select></Field>
            <Field label="Roof Type" required><select><option>Tile</option><option>Tile - Terracotta</option><option>Tile - Spanish</option><option>Metal</option><option>Metal - Klip Lock</option><option>Metal Flat</option><option>Metal - Tilt</option><option>Metal Unsure</option><option>Concrete</option></select></Field>
            <Field label="Height" required><select><option>Single</option><option>Double</option><option>Tripple</option><option>Scissor Lift</option></select></Field>
            <Field label="Site Visit" required><select value={siteVisitStatus} onChange={(event) => setSiteVisitStatus(event.target.value as SiteVisitStatus)}><option>Visit Done</option><option>Visit Post Contract</option><option>Visit Pre Contract</option><option>Scheduled Visit</option><option>Request Inspection</option><option>Visit not Required</option></select></Field>
            <Field label="Remote Site Visit" hint="Select every remote check used for this site."><details className="cp-multiselect"><summary>{remoteVisitOptions.length ? `${remoteVisitOptions.length} selected` : "Select remote options"}</summary><div>{(["Pictures Given", "Video Given", "Video Call", "Google View", "Request Inspection"] as RemoteVisitOption[]).map((option) => <label key={option}><input type="checkbox" checked={remoteVisitOptions.includes(option)} onChange={() => toggleRemoteVisit(option)} />{option}</label>)}</div></details></Field>
          </div>
          {showSiteVisitChecks && <div className="cp-visit-panel">
            <div className="cp-visit-heading"><div><span>Site visit checks</span><h3>Confirm What Was Inspected.</h3></div><em>{remoteVisitOptions.length ? `${siteVisitStatus} + Remote` : siteVisitStatus}</em></div>
            <div className="cp-visit-checks">
              {['Building', 'Phase Type', 'Roof Type', 'Height', 'Battery Location', 'Site Access', 'Battery AC Run', 'Images Taken'].map((check) => <label key={check}><input type="checkbox" /> {check}</label>)}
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
          <><div className="cp-section-intro"><div><span>Step 03</span><h2>Check the Grid Path.</h2><p>Capture the connection, network and retailer details needed for this client.</p></div><em>Rep editable</em></div>
          <div className="cp-grid-pairs">
            <Field label="Grid Connection" required><select value={gridConnection} onChange={(event) => setGridConnection(event.target.value as GridConnection)}><option>New Connect</option><option>Existing Connect</option><option>Upgrade Connect</option><option>Not Given</option></select></Field>
            {gridConnection === "New Connect" ? <Field label="NMI" required hint="431 → Endeavour · 410 → Ausgrid · 400 or 420 → Essential"><input value={nmi} onChange={(event) => updateNmi(event.target.value)} placeholder="Enter NMI" /></Field> : <div className="cp-grid-empty" aria-hidden="true" />}
            <Field label="Retailer Name" required><select defaultValue="Origin Energy">{nswRetailers.map((retailer) => <option key={retailer}>{retailer}</option>)}</select></Field>
            <Field label="Grid Provider" required hint={gridConnection === "New Connect" ? "Automatically selected when the NMI prefix is recognised." : undefined}><select value={gridProvider} onChange={(event) => setGridProvider(event.target.value as GridProvider)}><option value="">Select grid provider</option><option>Endeavour</option><option>Ausgrid</option><option>Essential</option></select></Field>
            <Field label="Meter Number"><input placeholder="Enter meter number" /></Field>
            <Field label="Pole Number"><input placeholder="Enter pole number" /></Field>
          </div></>
        );
      case "product":
        return (
          <><div className="cp-section-intro"><div><span>Step 04</span><h2>Confirm What Was Sold.</h2><p>Product information is copied from the signed contract and remains linked to that exact contract version.</p></div><em>Signed &amp; locked</em></div>
          <div className="cp-contract-source"><div><span>SIGNED CONTRACT SOURCE</span><h3>YEG-001245 · Version 1</h3><p>Current inventory or pricelist changes will not alter this signed record.</p></div><div className="cp-contract-data"><article><b>Contract Status</b><strong>Signed</strong><small>Product record locked</small></article><article><b>Signed Contract Date</b><strong>18 Oct 2026</strong></article><article><b>Signed Contract Month</b><strong>October</strong></article><article><b>Signed Contract Year</b><strong>2026</strong></article></div><button type="button" onClick={() => { setProductChangeOpen(true); setProductChangeSent(false); }}>Request Product Change</button></div>
          <div className="cp-system-type"><div><span>CONTRACT CONTROL FIELD</span><h3>System Type</h3><p>This value is copied from the signed contract and controls which product records open below.</p></div><select value={contractSystemType} onChange={(event) => setContractSystemType(event.target.value as ContractSystemType)} aria-label="System Type"><optgroup label="Single Systems"><option>PV Only</option><option>Battery Only</option><option>Cabinet Only</option><option>EV Only</option></optgroup><optgroup label="Combined Systems"><option>PV + Battery</option><option>PV + EV</option><option>Battery + EV</option><option>Cabinet + PV</option><option>Cabinet + EV</option></optgroup><optgroup label="Complete Systems"><option>PV + Battery + EV</option><option>Cabinet + PV + EV</option></optgroup></select><em>Preview selector · locked in live CRM</em></div>
          <div className="cp-product-groups">
            {showPvProducts && <section><header><span>PANELS</span><strong>Included in contract</strong></header><div><ReadOnlyField label="System Size" value="10.35 kW"/><ReadOnlyField label="No Of Panels" value={String(contractPanelCount)}/><ReadOnlyField label="Panel Model No" value="Contract Model No"/><ProductBrandSelect label="Panel Brand" value="Talesun" options={["Talesun", "Jinko", "JA Solar", "Trina"]}/></div></section>}
            {showPvProducts && <section><header><span>RACKING SYSTEM</span><strong>Calculated from panel quantity</strong></header><div><ReadOnlyField label="Racking System" value="Metal Kit"/><ReadOnlyField label="No Of Rails" value={String(railCount)} note="Round up (Panels ÷ 2), then add 1"/><ReadOnlyField label="No Of Racking Kits" value={String(rackingKitCount)} note="Round up (Panels ÷ 8)"/><ProductBrandSelect label="Racking Brand Name" value="Antai" options={["Antai", "Titan", "Mibbet"]}/></div></section>}
            {showInverterProducts && <section><header><span>INVERTER</span><strong>{contractInverters.length} inverter products recognised</strong></header><div className="cp-inverter-list">{contractInverters.map((inverter, index) => <article key={`${inverter.brand}-${inverter.size}-${index}`}><b>Inverter {index + 1}</b><div><ReadOnlyField label="Inverter Size" value={inverter.size}/><ReadOnlyField label="Inverter Type" value={inverter.type}/><ReadOnlyField label="No Of Inverter" value="1"/><ProductBrandSelect label={`Inverter ${index + 1} Brand`} value={inverter.brand} options={["Sungrow", "GoodWe", "Sigen", "FoxESS", "Pylontech"]}/><ReadOnlyField label="Inverter Model No" value={inverter.modelNo}/><ReadOnlyField label="Inverer Phase Type" value={inverter.phaseType}/></div></article>)}</div></section>}
            {showBatteryProducts && <section><header><span>BATTERY</span><strong>Contract matched to inventory</strong></header><div><ReadOnlyField label="Battery Size" value={`${contractBatterySizeKwh} kWh`}/><ReadOnlyField label="No Of Battery" value={String(batteryUnitCount)} note={`${contractBatterySizeKwh} kWh ÷ exact ${contractBatteryUnitSizeKwh} kWh inventory unit size`}/><ReadOnlyField label="Model No" value="Contract Model No"/><ProductBrandSelect label="Battery Brand" value="Pylontech" options={["Pylontech", "FoxESS EQ", "FoxESS Power Cube", "GoodWe", "Sigen"]}/></div></section>}
            {showCabinetStorage && <section><header><span>CABINET</span><strong>Included in contract</strong></header><div><ReadOnlyField label="Cabinet Size" value="80 kWh"/><ReadOnlyField label="No Of Cabinet" value="1"/><ReadOnlyField label="Cabinet Model No" value="Contract Model No"/><ProductBrandSelect label="Cabinet Brand" value="KSTAR" options={["KSTAR", "GoodWe"]}/></div></section>}
            {showEvCharger && <section><header><span>EV CHARGER</span><strong>Included in contract</strong></header><div><ReadOnlyField label="EV Charger Size" value="22 kW"/><ReadOnlyField label="No Of EV Charger" value="1"/><ReadOnlyField label="EV Charger Model No" value="Contract Model No"/><ProductBrandSelect label="EV Charger Brand" value="FoxESS" options={["FoxESS", "GoodWe", "Sigenergy"]}/></div></section>}
          </div>
          <div className="cp-system-note"><b>Protected record</b><span>The signed contract remains the source of truth. A requested change creates an Admin ticket and does not overwrite these values.</span></div>
          {productChangeOpen && <div className="cp-contract-change">
            <div className="cp-change-warning"><b>Warning — signed contract information</b><p>You are requesting a change to products already agreed with the client. The current record will remain unchanged until an authorised Admin approves the request.</p></div>
            <div className="cp-change-form"><Field label="Admin Channel" required><input value="Changes made to the contract" readOnly /></Field><Field label="Change Type" required><select defaultValue="Product"><option>Product</option><option>Design</option><option>Install Date</option><option>Order Cancel</option><option>Other</option></select></Field><Field label="Requested Change" required><textarea placeholder="Tell Admin exactly what needs to change and why." /></Field></div>
            <label className="cp-change-confirm"><input type="checkbox" /> I understand this request may require a revised contract and client confirmation.</label>
            <div className="cp-change-actions"><button type="button" className="secondary" onClick={() => setProductChangeOpen(false)}>Cancel</button><button type="button" className="primary" onClick={() => setProductChangeSent(true)}>Send Request to Admin</button></div>
            {productChangeSent && <p className="cp-change-sent" role="status">Preview: the Admin ticket is ready to open as an auditable conversation linked to this client and contract.</p>}
          </div>}
          </>
        );
      case "price":
        return (
          <><div className="cp-section-intro"><div><span>Step 05</span><h2>Keep the Client Price Clear.</h2><p>The rep sees the approved customer price and payment details only.</p></div><em>Approved values</em></div>
          <div className="cp-readonly-grid"><ReadOnlyField label="Total Price" value={`$${contractTotalPrice.toLocaleString("en-AU")}`}/><ReadOnlyField label="No Of STC Points" value={String(contractStcPoints)} note={`Controlled STC rate: $${contractStcRate}`}/><ReadOnlyField label="STC Value" value={`$${contractStcValue.toLocaleString("en-AU")}`}/><ReadOnlyField label="Client Payment" value="$5,792"/><ReadOnlyField label="Client Deposit" value="$500"/><ReadOnlyField label="OFP Balance" value="$5,292"/><ReadOnlyField label="Discount Applied" value={dealDiscount.totalDiscountApplied === null ? "Pending Deal source" : `$${dealDiscount.totalDiscountApplied.toLocaleString("en-AU")}`} note="Price discount plus Extras Not Charged"/><ReadOnlyField label="Extras Not Charged" value={`$${dealDiscount.extrasNotChargedValue.toLocaleString("en-AU")}`} note="Recorded separately as missed deal value"/><ReadOnlyField label="Deal Creation Date" value="18 Oct 2026"/></div>
          <section className="cp-extras">
            <header><div><span>CONTRACT EXTRAS</span><h3>Extras Included In This Deal.</h3><p>Copied from the signed contract. Charged items are billed; included items are recorded as a deal discount.</p></div><strong>${extraSummary.chargedSaleValue.toLocaleString("en-AU")} charged</strong></header>
            <div className="cp-extras-table" role="table" aria-label="Contract extras">
              <div className="cp-extras-row cp-extras-head" role="row"><span role="columnheader">Selected</span><span role="columnheader">Extra</span><span role="columnheader">Qty</span><span role="columnheader">Charged / Included</span><span role="columnheader">Approved Value</span></div>
              {contractExtras.map((extra) => {
                const lineValue = extra.quantity * extra.unitSaleValue;
                return <div className="cp-extras-row" role="row" key={extra.id}>
                  <span role="cell"><input type="checkbox" checked readOnly aria-label={`${extra.name} selected`} /></span>
                  <span role="cell"><b>{extra.name}</b><small>{extra.source}</small></span>
                  <span role="cell">{extra.quantity}</span>
                  <span role="cell"><i className={extra.treatment === "Included" ? "included" : "charged"}>{extra.treatment}</i></span>
                  <span role="cell">${lineValue.toLocaleString("en-AU")}</span>
                </div>;
              })}
            </div>
            <footer><span>Included extras are recorded as a deal discount.</span><b>These signed lines will carry into the proposal and invoice without re-entry.</b></footer>
          </section>
          <div className="cp-grid-pairs cp-payment-details">
            <Field label="OFP Pay Mode" required hint="Choose the payment arrangement confirmed in the signed contract."><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>{(["Cash", "Bank", "Bank + Cash", "Finance"] as PaymentMethod[]).map((method) => <option key={method}>{method}</option>)}</select></Field>
            <Field label="Payment Notes" hint={paymentMethod === "Bank + Cash" ? "Record the split amounts, promised deposit and anything still outstanding." : "Record promised deposits, money still outstanding or another useful payment update."}><textarea placeholder="Add a payment update for this client." /></Field>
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
          <><div className="cp-section-intro"><div><span>Step 06</span><h2>Keep Every File With the Right Client.</h2><p>Files must use the client first name and document type before the system accepts them.</p></div><em>Rep editable</em></div>
           <div className="cp-upload-grid"><div className="cp-upload"><input id="profile-file" type="file" multiple onChange={acceptFiles}/><label htmlFor="profile-file"><b>Upload Selected Files</b><span>First tick every document label being uploaded, then choose the matching files.</span><small>Example: {firstName || "client"} design.pdf or {firstName || "client"} meter.jpg</small></label>{fileError && <p role="alert">{fileError}</p>}</div><div className="cp-document-types"><header><div><span>Accepted Document Labels</span><small>Tick every file type you are uploading.</small></div><b>{mandatoryDocumentCount}/{requiredDocumentTypes.length} required ready</b></header><div>{documentTypeRules.map((type) => { const requiredNow = type.required || (type.label === "Strata Approval" && strataManaged); return <label key={type.label} className={`${requiredNow ? "required" : ""} ${uploadedDocumentTypes.has(type.label) ? "uploaded" : ""}`}><input type="checkbox" checked={selectedDocumentTypes.includes(type.label)} onChange={() => toggleDocumentType(type.label)} /><span>{type.label}</span>{requiredNow && <b>{type.required ? "Mandatory" : "Required for Strata"}</b>}{uploadedDocumentTypes.has(type.label) && <em>Uploaded</em>}</label>; })}</div></div></div>
          <div className="cp-file-list">{documents.map((file, index) => <article key={`${file.name}-${index}`}><b>{file.name.split(".").pop()?.toUpperCase()}</b><div><strong>{file.name}</strong><span>{file.label} · Linked to CID-001245</span></div><em>Ready</em></article>)}</div></>
        );
      case "submission":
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
          <><div className="cp-section-intro"><div><span>Step 07</span><h2>Submit It Right the First Time.</h2><p>Complete the final checks. The record locks after Sale Submission.</p></div><em>Final check</em></div>
          <section className="cp-final-submission">
            <header><span>FINAL REP DECLARATION</span><h3>Confirm the Sale Before Handover.</h3><p>This confirmation applies to either submission path below.</p></header>
            <label className="cp-final-disclaimer"><input type="checkbox" checked={repDeclaration} disabled={dealSubmitted} onChange={() => setRepDeclaration((current) => !current)} /><span><b>Rep Disclaimer</b>I confirm that I have reviewed the available sale information, every completed item is correct and accurate, every outstanding item is recorded, and missing items remain my responsibility until supplied.</span></label>
            <div className="cp-submission-choice-tabs">
              <article className={reviewCompleteForApproval ? "ready" : "blocked"}>
                <span>ALL REQUIRED CHECKS COMPLETE</span><h4>Approved Submission</h4><p>{reviewCompleteForApproval ? "All section checks, mandatory documents and any required Finance approval are complete." : "This option unlocks only after every required check is complete."}</p>
                <button className="primary" type="button" disabled={!approvedSubmissionReady || dealSubmitted} onClick={submitDeal}>{dealSubmitted ? "Approved Submission Sent" : repDeclaration ? "Send Approved Submission" : "Accept Disclaimer First"}</button>
              </article>
              <article className={!reviewCompleteForApproval ? "attention" : "not-required"}>
                <span>OUTSTANDING ITEMS REQUIRE REVIEW</span><h4>Management Approval Submission</h4><p>{reviewCompleteForApproval ? "No management exception is currently required." : `${managementApprovalItems.length} outstanding items will be sent to management without being marked complete.`}</p>
                {!reviewCompleteForApproval && <ul>{managementApprovalItems.slice(0, 6).map((item) => <li key={item}>{item}</li>)}</ul>}
                <button className="exception" type="button" disabled={reviewCompleteForApproval || !repDeclaration || dealSubmitted || manualApprovalRequested} onClick={requestManualApproval}>{manualApprovalRequested ? "Management Approval Submitted" : repDeclaration ? "Send for Management Approval" : "Accept Disclaimer First"}</button>
              </article>
            </div>
            {manualApprovalRequested && <small className="cp-submission-confirmation">Recorded under Approvals → Submission Approvals. Every outstanding item remains visible and assigned to the rep until supplied and verified.</small>}
          </section></>
        );
    }
  }

  return (
    <main className="cp-app">
      <aside className="cp-sidebar">
        <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <nav aria-label="CRM navigation"><Link href="/lead-management"><span>⌂</span>Home</Link><Link href="/lead-management"><span>◉</span>Leads</Link><a className="active"><span>◆</span>Client Profile</a><a><span>▦</span>Calendar</a><Link href="/"><span>◎</span>Pricing</Link><Link href="/rep-tools"><span>↗</span>Rep Tools</Link><Link href="/approvals"><span>✓</span>Approvals</Link></nav>
        <div className="cp-sidebar-message"><span>YOUR CLIENT. YOUR NEXT MOVE.</span><strong>We&apos;ll Keep the Path Clear.</strong></div>
        <div className="cp-user"><b>JR</b><div><strong>Jack</strong><span>Sales Representative</span></div></div>
      </aside>

      <section className="cp-workspace">
        <header className="cp-topbar"><div><span>CLIENT PROFILE</span><strong>Move the Deal Forward With Confidence.</strong></div><label><span>⌕</span><input placeholder="Search client, lead or deal" /></label><button aria-label="Notifications">●</button></header>
        <div className="cp-content">
          <section className="cp-hero">
            <div><span>APPROVED · READY FOR PROPOSAL</span><h1>{clientName}</h1><p>Everything the rep needs from client details to a clean Sale Submission—without the management-only clutter.</p></div>
            <div className="cp-identifiers" aria-label="Client journey identifiers">
              <article><span>CLIENT ID</span><b>CID-001245</b></article>
              <article><span>LEAD ID</span><b>AL-001245</b></article>
              <article><span>DEAL ID</span><b>DEAL-001245</b></article>
              <article><span>SALE ID</span><b>YEG-001245</b></article>
            </div>
          </section>

          <div className="cp-layout">
            <nav className="cp-flow" aria-label="Client profile sections">{sections.map((section, index) => { const complete = isSectionComplete(section.key); return <button key={section.key} className={section.key === activeSection ? "active" : complete ? "complete" : ""} onClick={() => { setActiveSection(section.key); setProfileSourceOpen(false); }}><b>{complete ? "✓" : index + 1}</b><span>{section.short}</span></button>; })}</nav>
            <div className="cp-profile-body">
              <aside className="cp-profile-attachments">
                <header><span>ATTACHMENTS</span><b>{documents.length + (signedContractDocument ? 0 : 1)}</b></header>
                <button type="button" className={profileSourceOpen && reviewingContract ? "active" : ""} onClick={() => { setSelectedReviewDocumentName("__contract__"); setProfileSourceOpen(true); }}><span>Sales Contract</span><em>{signedContractDocument ? "Ready" : "Awaiting"}</em></button>
                {documents.filter((document) => document.label !== "Signed Contract").map((document) => <button type="button" key={document.name} className={profileSourceOpen && !reviewingContract && selectedReviewDocument?.name === document.name ? "active" : ""} onClick={() => { setSelectedReviewDocumentName(document.name); setProfileSourceOpen(true); }}><span>{document.label}</span><small>{document.name}</small></button>)}
                {activeSection !== "submission" && <section className="cp-section-checklist">
                  <header><div><span>CHECK {activeIndex + 1} OF 7</span><h3>{sections[activeIndex].label}</h3></div><b>{completedProfileChecks}/{activeProfileChecklist.items.length}</b></header>
                  <p>{activeProfileChecklist.description}</p>
                  <div>{activeProfileChecklist.items.map((item) => <label key={item.id} className={profileSectionChecks[item.id] ? "checked" : ""}><input type="checkbox" checked={Boolean(profileSectionChecks[item.id])} onChange={() => setProfileSectionChecks((current) => ({ ...current, [item.id]: !current[item.id] }))} /><span><b>{item.label}</b><small>{item.value}</small></span></label>)}</div>
                </section>}
              </aside>
              {profileSourceOpen ? <section className="cp-profile-document-viewer">
                <header><div><span>OPEN SOURCE</span><h3>{reviewingContract ? "Sales Contract" : selectedReviewDocument?.label ?? "Select a Source File"}</h3></div><button type="button" onClick={() => setProfileSourceOpen(false)}>Back to {sections[activeIndex].short}</button></header>
                <div className="cp-source-preview">{reviewingContract ? signedContractDocument ? signedContractDocument.previewUrl ? signedContractDocument.name.toLowerCase().match(/\.(png|jpe?g|gif|webp)$/) ? <img src={signedContractDocument.previewUrl} alt={signedContractDocument.name} /> : <iframe src={signedContractDocument.previewUrl} title={signedContractDocument.name} /> : <div><b>Signed Sales Contract</b><strong>{signedContractDocument.name}</strong><span>The secure document will open here when connected storage supplies its URL.</span></div> : <div><b>Signed Sales Contract</b><strong>Awaiting upload</strong><span>This source will open here as soon as it is attached to the client.</span></div> : selectedReviewDocument ? selectedReviewDocument.previewUrl ? selectedReviewDocument.name.toLowerCase().match(/\.(png|jpe?g|gif|webp)$/) ? <img src={selectedReviewDocument.previewUrl} alt={selectedReviewDocument.name} /> : <iframe src={selectedReviewDocument.previewUrl} title={selectedReviewDocument.name} /> : <div><b>{selectedReviewDocument.label}</b><strong>{selectedReviewDocument.name}</strong><span>The secure attachment will open here when connected storage supplies its URL.</span></div> : <div><b>Source Files</b><strong>No file selected</strong><span>Select the contract or an attachment from the left.</span></div>}</div>
              </section> : <section className="cp-card">{sectionBody()}<footer className="cp-actions"><button className="secondary" disabled={activeIndex === 0} onClick={() => goTo(activeIndex - 1)}>← Previous</button><span>Changes in this review build are not saved.</span><button className="primary" disabled={activeIndex === sections.length - 1} onClick={() => goTo(activeIndex + 1)}>Save &amp; Continue →</button></footer></section>}
            </div>
          </div>
        </div>
        <div className="cp-watermark" aria-hidden="true">JACK · REP VIEW · 18 OCT 2026</div>
      </section>
    </main>
  );
}
