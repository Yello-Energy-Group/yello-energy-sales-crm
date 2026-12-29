import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const database = await read("../app/rep-database/rep-database.tsx");
assert.match(database, /Manufacturer CEC name/);
assert.match(database, /60-DAY CEC WATCH/);
assert.match(database, /Awaiting verified CEC data/);
assert.match(database, /drive\.google\.com\/file\/d/);

const finance = await read("../app/finance-calculator/finance-calculator.tsx");
assert.match(finance, /sale \+ merchantFee \+ establishment \+ monthlyFee \* term/);
assert.match(finance, /sale \/ 120/);
assert.match(finance, /Draft configuration/);
assert.match(finance, /useState\(0\)/);

const deals = await read("../app/deals/deals-workspace.tsx");
for (const required of ["My Deals","Work Queue","Deal Space","Assessment","Proposal Generation","View Proposal","Submit Order","ONE DEAL = ONE SITE / PROJECT","ESTIMATED COMMS","Management"]) assert.ok(deals.includes(required), `Deals workspace missing ${required}`);
for (const dealSpaceRule of ["Call / Conversation","Email, SMS or WhatsApp","Client Request","Objection / Reason","Follow-Up","Timeframe","Private Rep Note","Review note","Confirm and save note","Deal Activity Log","Saved Notes"]) assert.ok(deals.includes(dealSpaceRule), `Deal Space missing ${dealSpaceRule}`);
for (const queueRule of ["Deal Work Queue","Actions to Complete","Actions Completed","Actions Pending"]) {
  assert.ok(deals.includes(queueRule), `Deal Work Queue missing ${queueRule}`);
}
for (const evidenceRule of ["Upload Interval Data","ATTENTION REQUIRED · CANNOT CONTINUE","Update Deal & Client Profile","Management Override"]) assert.ok(deals.includes(evidenceRule), `Assessment evidence gate missing ${evidenceRule}`);
for (const assessmentInput of ["Residential","New Build - Residential","SME - Commercial","Retail - Commercial","Bill Frequency","System Type","Self Consumption (%)","System Performance (%)","Existing Solar Size (kW)","Keep or Remove","Working?","Reserved Input","Generate Assessment","10 & 20 YEAR MODEL","REPORT DISCLAIMER","Embedded on every generated image"]) assert.ok(deals.includes(assessmentInput), `Site Assessment missing ${assessmentInput}`);
for (const assessmentLayout of ["Assessment Type","Saved site details","Switch deal","Location","Phase type","Building height","DATA UPLOAD","Meter Board","Site Plans","Site Specifics - Crunch Time","Azimuth for Assessment","Standard Rate"]) assert.ok(deals.includes(assessmentLayout), `Assessment layout missing ${assessmentLayout}`);
for (const stage of ["New Deal","Project Assessment","Prepare Proposal","Proposal Sent","Follow Up","Negotiation","Timeframe","No Response","Sale Won","Sale Lost"]) assert.ok(deals.includes(stage), `Deals workspace missing stage ${stage}`);
for (const assessmentRule of ["Billing Period","Supply Address","Legal Account Name","NMI","Grid Provider","Existing Solar Identified","Government Incentive on Bill","Average Usage Rate"]) assert.ok(deals.includes(assessmentRule), `Deals assessment missing ${assessmentRule}`);
for (const proposalRule of ["Build and select up to four client options","4 REVISIONS","Sales Manager approval task","What has the client asked for?","Assessment Findings & Why These Options","Client Buying Style","Person You Are Dealing With","Proposal Template"]) assert.ok(deals.includes(proposalRule), `Proposal Generation missing ${proposalRule}`);

const proposalTemplateData = await read("../lib/proposal-templates.ts");
const proposalTemplatePage = await read("../app/proposal-templates/proposal-templates-workspace.tsx");
for (const category of ["Default Proposal","Residential New Build","SME Commercial — Detailed","Retail Commercial — Detailed"]) assert.ok(proposalTemplateData.includes(category), `Proposal Template Library missing ${category}`);
for (const view of ["Balanced Default","Savings First","Premium Visual","Technical Detail","Executive Decision","Savings & Payback","Trading Hours","Technical & Compliance"]) assert.ok(proposalTemplateData.includes(view), `Proposal Template Library missing view ${view}`);
for (const rule of ["CHOOSE ONE OF FOUR APPROVED VIEWS","Core pages are locked","Assessment pages are selected per Deal"]) assert.ok(proposalTemplatePage.includes(rule), `Proposal Template Library missing rule ${rule}`);
assert.ok(deals.includes("Proposal View") && deals.includes("SELECT ASSESSMENT PAGES"), "Proposal Generation must select a controlled view and assessment pages");
const defaultProposal = await read("../app/proposal-templates/default-proposal/default-proposal.tsx");
for (const page of ["Your Energy Future","What Matters to You","Current Energy Position","20-Year Outlook","Your Recommended Solution","Panel & Site Layout","Site Conditions & Extras","Products & Protection","Your Quote","Why Yello Energy Group","Terms & Conditions"]) assert.ok(defaultProposal.includes(page), `Default Proposal missing page ${page}`);
for (const visual of ["technology-hero-v3.png","panel-layout-v2.png","string-mppt-v2.png","site-legend-v2.png","yello-logo-dark-v2.png"]) assert.ok(defaultProposal.includes(visual), `Default Proposal missing approved visual ${visual}`);
for (const control of ["Previous","Next","Print / Save PDF","REP FINAL REVIEW","Return to Proposal Generation"]) assert.ok(defaultProposal.includes(control), `Default Proposal missing review control ${control}`);

const reportGallery = await read("../app/deals/report-gallery/report-gallery.tsx");
for (const reportRule of ["Client & Site Summary","Current Energy Position","Usage & Export Analysis","Existing Solar Assessment","Proposed Energy Solution","Before & After Comparison","Bill & Savings Comparison","10-Year Outlook","20-Year Outlook","Assumptions & Disclaimer","PRIVATE REP GUIDE","Attach Selected Images","Download PNG"]) assert.ok(reportGallery.includes(reportRule), `Assessment Report Gallery missing ${reportRule}`);

console.log("Rep Database, finance calculators and Deals workspace validation passed.");
