# Business Rules Register

Status labels: **Approved**, **Working**, **Unconfirmed**, **Historical**.

## Pricing and GP

| Rule | Status |
| --- | --- |
| Direct costs come from controlled inventory, contractor and other approved cost sources. | Approved |
| Supplier prices are used as supplied; GST is not automatically added. | Approved |
| GP dollars and GP percentage must reconcile to the approved price and cost treatment. | Approved |
| The workbook currently rounds relevant rep-facing prices and GP values to $100. | Working |
| Target GP, rep GP and minimum GP are configurable by product/package. | Approved |
| The current PV workbook work used a 20% low/minimum GP setting; this is not yet a universal software floor. | Working |
| Reps do not see GP, cost or floor values. Going below the rep-approved price requires approval. | Approved |

For the approved PV source rows, GP Protection uses `Net Cost = Direct Cost − Yello-retained STC value`, then `GP dollars = Sale Price − Net Cost` and `GP% = GP dollars ÷ Sale Price`. Supplier-retained rebates are never deducted from company cost. A universal cross-product GP floor is not inferred; each package uses its controlled Full, Rep and Minimum source values.

## STCs, rebates and PRCs

| Rule | Status |
| --- | --- |
| The working STC certificate value is $42 per STC. | Working |
| 125 kW solar has 863 STC points in the supplied work. | Working |
| 110 kW solar has 760 STC points in the supplied work. | Working |
| 130 kW solar has 898 STC points in the supplied work. | Working |
| Solar STCs and battery STCs require separate calculator logic. | Approved |
| STC rules and effective values belong in controlled reference data. | Approved |
| PRCs require a separate calculator and relevant compliance, site and activity inputs. | Approved |
| A supplier-retained rebate must not be counted again as company-retained value. | Approved |
| PV STCs are rounded down once after `PV DC kW × zone rating × deeming years`; deeming years are `2031 − installation year`. | Approved |
| Federal battery STCs use nominal eligibility of 5–100 kWh and cap usable claim capacity at 50 kWh. From 1 May 2026 the first 14 kWh are weighted at 100%, 14–28 kWh at 60%, and 28–50 kWh at 15%, then the date factor is applied and certificates are rounded down once. | Approved |
| The working BESS4 PRC calculator supports NSW business sites only, implementations from 7 September 2026, usable capacity above 20 and no more than 200 kWh, and capacity no greater than six times inverter output. Calculation capacity is capped at four times inverter output. | Approved |
| BESS4 uses 6 summer peak hours, 15-year lifetime, 10 certificates per kW and DNSP loss factor 1.04 for Ausgrid or 1.05 for Endeavour/Essential. The working rate is $2 per PRC. | Working |
| BESS4 returns no certificate or dollar output if a mandatory eligibility or compliance control fails. | Approved |

## Pricing calculators

| Rule | Status |
| --- | --- |
| Price Match compares the complete approved selling price with the customer-requested price. A lower result requires management approval and never exposes costs, GP or floors to a rep. | Approved |
| Quick Price Calc supports non-standard combinations by preserving existing equipment separately from new line items. Every line requires a description/model, quantity, current approved unit selling price and source confirmation. | Approved |
| Quick Price Calc does not invent cost, GP or rebate values. Its result still passes through GP Protection before proposal approval. | Approved |
| Deals and Proposals remain outside this calculator build and require a separate workflow discussion. | Approved |

## Costs

| Rule | Status |
| --- | --- |
| Inventory pricing is the reference for stock/product costs. | Approved |
| Contractor Rates is the reference for electrician/contractor costs. | Approved |
| PV-only electrician electrical work was set to $800 in workbook work. | Working |
| A one-day internal technician allowance means Anil, Vinus and Kush for that day. | Working |
| Residential pricing excludes commercial site cost unless specifically applicable. | Approved |
| Racking follows the source note and approved metal-kit pricing where specified. | Working |
| Pylontech promotional package pricing includes its inverter; inverter cost is zero/blank to prevent double counting. | Approved |

## Commissions

Commission is based on the approved sold price under the applicable plan. It is not created by cutting a rep's commission in half to recover GP.

An approved Sale Submission automatically creates a Raw Comms record from the same signed-sale snapshot. The record carries Sale ID, Deal ID, rep, client, system type, Total OFP, Rep GP Price, Extras, Add-ons and submission date without rep re-entry. Management reviews one row at a time and assigns `Approved`, `Held` or `Cancelled`; later corrections create audited adjustments and never silently overwrite the submitted source.

| Commission criteria | Rep group | Base | Target rate |
| --- | ---: | ---: | --- |
| Salary Comms | Jack, Jaya, Charisma | 4% | 5% |
| Contractor No Base | Phillip | 8% flat | 8% |
| Overseas Contractors | Alex, Sam | 1.2% | 2% |
| Non Sales-Rep Comms | Names assigned later | 5% flat | No target |

Nathan is assigned to Salary Comms. Non Sales-Rep Comms has no minimum sales commitment and no target uplift. One lowest-commission eligible sale per applicable week earns no commission, approved Add-ons and EV Charger values remain non-commissionable, and payment is scheduled in the second month after the sale month.

The raw-sale management queue is named `Comms Approval`: filtered Review workload first, then Approved, Held and Cancelled groups. It is an approval-only workbench and does not display estimated/actual comms reporting. A sale enters `Comms Approved` only when management clicks Approve in Comms Approval; Review, Held and Cancelled records never appear there. Comms Approved follows the source sheet: date-period and pay-period filters; Estimated and Accurate comms by rep; Accurate Comms, Held Comms, Cancelled, Paid, Balance, Month and Comms Pay Date summaries; and an approved-sale register with Sale ID, Client, Rep Name, System Type, Submitted, Total OFP, Approved OFP and Notes. When Accurate Comms is recorded for a sale, that sale's Estimated Comms becomes $0. Accurate, Paid and Balance remain pending until final management checks; the original approved source is never overwritten. All displayed dates use Australian day-month-year formatting.

`Audit & Reports` is the single management section for sales audit visibility and report generation across Leads, Deals, Sale Submission, Comms and later connected sales workflows. Operational modules may show the information required to complete their work, but must not duplicate full report builders or permanent audit reporting.

Monthly targets, qualification rules, retrospective/prospective treatment, cancellations and clawbacks remain unconfirmed.

## Inventory

| Rule | Status |
| --- | --- |
| Opening inventory is entered when the system goes live. | Approved |
| A sold job reduces available stock by creating a reservation before allocation. | Approved |
| Management sees exact on-hand, reserved, allocated and dispatched quantities. | Approved |
| Reps see availability indicators, not exact quantities or dispatch activity. | Approved |
| Management can mark products as new or prioritised for selling. | Approved |
| The current Inventory module is a management Product Cost Register for Direct Cost and GP; it is not a warehouse-management system. | Approved |
| Panels, Batteries, Cabinets, Inverters, EV Chargers, Gateways, Smart Meters and Racking are grouped as `Supplier Stock`. Electricals and Roofing Material are grouped as `Other Material Cost`. | Approved |
| Supplier Stock and Other Material Cost are subtotalled separately and then combined into Total Direct Cost for GP. Missing approved costs block the calculation and are never guessed. | Approved |
| Residential Other Material Cost applies only when System Type includes PV. It is sourced from the controlled residential PV schedule and an in-between PV size uses the nearest approved source size; exact midpoint uses the higher size. Battery-only receives no additional allowance because its material is already included in the contractor electrician charge. Out-of-range sizes block Direct Cost and GP. | Approved |
| A management price change uses a protected two-step review and confirmation. The active cost does not change until confirmation; the timeline records when the item was introduced and every confirmed price change with source/reason, actor and timestamp. | Approved |
| Sale Submission freezes an `Estimated` Direct Cost snapshot. Comms Approval freezes the later `Accurate` Direct Cost snapshot; the estimate is preserved for variance and audit. | Approved |
| Sale Submission immediately creates the product reservations and sends the sale to `Sale Material Check`; it does not wait for management or Comms approval. Cancelled/released sales no longer count toward Reserved Stock. | Approved |
| Client Profile Product and Sale Submission must use the same exact signed-sale product snapshot. Show only the Panels, Battery, Inverters, Racking, Cabinet Storage and EV Charger records actually sold; System Type remains descriptive and never creates unrelated product rows. | Approved |
| Inventory, Extras & Add-ons, Sale Direct Cost Check and Stock Levels are separate tabs in the Inventory workspace. Add-ons are supplied equipment or product upgrades, including upgraded panels/inverters, EV chargers, gateways and smart meters. Extras are installation/site work, including extra cable runs, panel removal and smoke alarms. | Approved |
| An Add-on reserves stock only when mapped to a controlled physical Inventory item. Extras never change physical stock. Both remain distinct sale lines and flow into Direct Cost; missing approved costs block GP. | Approved |
| Direct Cost is the management parent section for Inventory & Add-ons, Labour Cost, Comms and GP Protection. | Approved |
| Labour Cost keeps internal employee-technician cost and external electrician/contractor cost separate from hardware inventory, while both feed the deal's Direct Cost. | Approved |
| The approved electrician day rate is $700. Electrician days are determined by the selected system-size source cost and must reconcile exactly as Electrician Cost = Electrician Days × $700. | Approved |
| Technician Cost is the internal employee-team Direct Cost. The working PV source applies the approved technician days and a $1,200 team day cost for Anil, Vinus and Kush. | Working |
| SKU/accounting identifiers remain optional placeholders until the accounting inventory system is connected. | Approved |

## Client Activity Log

| Rule | Status |
| --- | --- |
| Each client has one permanent chronological Activity Log from lead creation to final outcome. | Approved |
| Rep Client Activity Log lives under Control Matrix. The rep can read Human Activity and System Activity for assigned clients. Submitted client notes are read-only and require review and explicit confirmation. | Approved |
| The management display uses `Date & Time`, `Responsible`, `Source` and `What Happened`. Responsible is the person who recorded the event or System for automatic events. | Approved |
| Approved Source values are `Call`, `SMS`, `Change Field`, `WhatsApp`, `Email`, `Calendar`, `Document` and `System`. | Approved |
| Activity events are append-only. A correction creates a new linked event and never overwrites the original event. | Approved |
| Server or trusted-integration timestamps are authoritative. Rep-entered claims cannot replace verified timestamps. | Approved |
| Reps receive relevant tasks, reminders and next actions but cannot access the complete management audit timeline. | Approved |
| Protected evidence may include Client ID, Event ID, source reference, direction, scheduled time, actual time, delay minutes, previous/new values and an evidence link. | Approved |
| A future PABX/SIP integration records inbound, outbound, missed and returned calls with the provider event reference and duration when supported. | Approved |
| An unmatched integration event must be quarantined for management review and never attached to a guessed client. | Approved |
| Management displays events newest to oldest and selects the latest event first, while immutable timestamps preserve the complete chronology. | Approved |
| The journey display order is `Lead Created`, `Nurture`, `Rejected`, `Approved`, `Deal`, `Deal Lost`, `Sale Submitted`. Rejected and Deal Lost are alternative outcomes, not mandatory steps. | Approved |
| Preserve both current stage and furthest stage reached for reporting and drop-off analysis. | Approved |
| Client Profile Activity Log is read-only for every role. User notes originate in Lead Management, Deals, Approvals or Sales Submission; confirmed system events are appended automatically. No Activity Log event can be edited or deleted from the log page. | Approved |

## Client Profile

| Rule | Status |
| --- | --- |
| Client Profile is the client register for assigned prospects and deals. List Client Name, Client ID, Status, Rep Name, System Type, Client Type, Next Action, Creation Log and Last Update. Selecting Client Name opens Prospect Source or Deal Source. Won records appear in Sale Submission. | Approved |
| Rep-created leads must use Self Generated as Lead Source. Self Generated leads require Upgrade, Referral or Repeat as Lead Type. Every other recorded Lead Source sets Lead Type to New Client. Apply the same rule at creation, editing, qualification and reporting. | Approved |
| A successfully created lead appears in Client Profile and Prospect Source without a separate profile save. Lead Creation remains the entry point for new records. | Approved |
| Client Register search matches Client Name, Phone Number, Address and Suburb. Quick-contact actions sit with Preferred Name, while Client ID has a dedicated column so its full value remains visible as records progress. | Approved |
| Client records are filed and displayed under Preferred Name. Legal Name is verified from a source document and is the name used for the Sales Contract and signed-order review. | Approved |
| Client Profile reads its status and owner from the origin Lead or Deal. Lead statuses are New Prospect, Lead Follow Up, Lead Nurture and Lead Rejected. Deal statuses are Deal, Deal Follow Up, Deal Nurture, Deal Lost and Deal Won. Deal Won opens Sale Submission. Lead Rejected is ineligible intake. Lead Nurture and Deal Nurture are valid records routed to management for rebooking, reassignment or takeover. Keep the last owner responsible until handover is recorded. | Approved |
| Client search belongs on the Client Profile register. Notifications and the complete Client Journey are deferred until the connected workflows are finalised. | Approved |
| Product visibility comes from the exact products recorded in the signed sale snapshot. System Type is descriptive and must not, by itself, create unrelated product rows. Deals will supply the signed product snapshot in the connected implementation. | Approved |
| The current browser register is review persistence only. Production Client Profile records, permissions and history must use Supabase/server-side persistence. | Approved |
| Reps may use `Save` to retain an incomplete Client Profile without changing tabs, or `Save & Continue` to retain it and progress. Document labels are read-only upload results: a matching label turns green only after a correctly named file is uploaded. Filenames use `Preferred Name - Document Type - Number`, for example `Aaron - Design`, `Aaron - Meter 1` and `Aaron - Meter 2`. | Approved |
| Client Activity Log is the final Client Profile tab. Outcome remains connected to Deals later and protected Product/Price/Outcome tabs remain locked until their approved trigger is met. | Approved |
| Client Profile and Client Activity are approved and locked as the first-release foundation. Product, Price and Outcome remain visibly locked until a genuine signed contract is uploaded; no seeded or placeholder contract may unlock them. Later Deal, notification and Client Journey integrations may connect to this foundation without changing its approved identity, document, save or Activity Log rules. | Approved |

## Rep allocation numbers

Lead and deal references use the allocating rep’s name, the two-digit Sydney calendar year and independent annual sequences (for example, Jack-27-L0001 and Jack-27-D0001). An unassigned intake receives its rep reference on first allocation. A transfer retains the original lead reference. The annual allocation count is the distinct leads received by each rep in the selected year, including transfers, regardless of current owner. The full local prototype stores its reservations and records in the browser. Production issuance requires a shared atomic database counter.

## Rep Lead Workspace

**Review status:** Prospect Source is locked as of 28 December 2026. The approved November handover below is historical where the current rules differ. Production scheduling, persistence and access integration remain open.

- List View uses the compact register, canonical status labels, lead-name navigation, and Search Leads with Months, Year, Client Type, Submit and Clear.
- Work Queue replaces the rep Kanban. Use Total Actions, Actions to Complete, six count filters (Overdue, Due Today, New Prospects, Upcoming, Active Leads and Pending Notifications), Actions Completed Today, and Actions Pending. Preview five rows and open longer lists separately.
- Timed calls have a 30-minute window from the booked time. Date-only contacts have until 8:00 pm Australia/Sydney. An attempt logged inside the window prevents a missed-contact alert. Upcoming Meetings shows the reminder log with reminders 15 minutes before and at the booked time or date-only cutoff.
- Preserve the original missed deadline, the rep's reason, any late attempt or successful contact, and the elapsed delay. The management Rep Performance report shows overdue actions, missed notifications and late contacts. The manager response in Approvals is deferred.

**Approved rep lead handover (10 November 2026):** The rep register and focused lead workspace use five top-level statuses: `New Lead`, `Working On It`, `Qualified`, `Nurture` and `Rejected`. A rep sees only their allocated or self-created leads. The register shows client/contact, boxed status and source, full Australian creation date, Latest Update and View Lead; its long list scrolls independently. Saved notes, status changes, meetings and missed deadlines feed newest-first lead history. Each missed deadline generates only one event and one management review item. When a miss is the latest update, the register shows only `Missed contact time` in red with no adjacent timestamp; the timestamp remains in history and management review. Created and Latest Update use the same regular type treatment. Only an explicitly Qualified lead enters Deals. Browser storage is a review prototype; shared persistence, server-side permissions, permanent IDs and connected notifications/calendar remain deployment work.

| Rule | Status |
| --- | --- |
| A rep sees only leads allocated to that rep plus leads the rep creates through the approved self-generated/referral flow. | Approved |
| Prospect Source provides List View and Work Queue. The Calendar shortcut opens Central View, and reps book from the lead workspace. | Approved |
| `New Lead`, `Approved`, `Contacted`, `Nurture` and `Rejected` are displayed in bold uppercase wherever they act as key status labels. | Approved |
| Meetings use available half-hour slots from 8:00 AM through 7:00 PM. A booked slot is blocked from reuse and the booking appears consistently in the lead record, Calendar and Upcoming Meetings. | Approved |
| A lead with a booked meeting is highlighted in Yello across the operational lead views. | Approved |
| Calendar synchronisation must use the approved connected calendar integration as the production source of truth. Prototype browser storage is review-only and must be replaced by server-side persistence, role checks and conflict-safe booking before deployment. | Approved |

## Product-specific working rules

- Residential and commercial PV pricing remain distinct.
- PV + battery packages use explicit supported combinations rather than inferred combinations.
- Talesun-based residential combos and Trina 500-based commercial combos are separate product families.
- The rep Pricing catalogue exposes the approved full selling price for PV, Battery Only and PV + Battery. Battery and combo GP, minimum price and Direct Cost remain management-only. Non-standard combinations use Quick Price Calc and still require GP Protection.
- Cabinet storage/C&I pricing is a later phase requiring dimensions, compliance and PRC mapping first.

## Rep Product Database

| Rule | Status |
| --- | --- |
| Product documents use one canonical Drive file and reusable hyperlinks for the CRM and proposals; duplicate or superseded copies are archived rather than permanently deleted. | Approved |
| Product categories mirror the controlled Drive folders: EV Chargers, Sigenergy Document Cross-check, Racking System, Hybrid Inverters, Grid Tied Inverters, Company Documents, C&I Battery, Battery and Solar Panels. | Approved |
| Each product record carries Brand, Product, Model, Manufacturer CEC Name, CEC Expiry Date, Warranty and available document links. | Approved |
| The Product Alert list flags a verified CEC expiry when it is within 60 days. Missing CEC data remains visibly pending and never creates a guessed alert. | Approved |

## Finance Calculators

| Rule | Status |
| --- | --- |
| STC and PRC remain independent calculators. Finance tools are grouped under `Vendor Calculators`, which opens the existing `Plenti Finance` calculator by default and provides `NSW Interest-Free`, `Energy Ease Finance` and `Brighte Finance` tabs. | Approved |
| Brighte Finance uses the owner-supplied Yello Energy Group vendor contribution fee (VCF) schedule effective 4 January 2027 in Sydney. Estimate the vendor fee as the entered fee base times the selected term rate. Rates before the effective date and the 72-month rate are unavailable. This schedule does not supply a customer repayment formula. | Approved |
| A Plenti financed amount is cash sale price plus percentage merchant fee plus one-time fee plus monthly fee multiplied by term; the repayment guide is the resulting amount divided by the selected months. Provider rates and fees remain configurable and blocked from quoting until approved. | Working |
| NSW Interest-Free uses the approved 10-year term: eligible loan amount divided by 120 monthly repayments. | Approved |
| Every finance provider has space for its approved application link, loan requirements and terms so the same controlled information can feed proposals. | Approved |
| `Finance Approval Criteria` is a separate top calculator tab containing controlled Plenti, Brighte, Energy Ease and NSW Interest Free lending criteria. Missing criteria and application links remain visibly pending and are never guessed. | Approved |
| The rep STC Calculator offers PV, Battery and PV + Battery modes. Each mode reveals only its applicable inputs; combined mode preserves separate PV and battery calculations before displaying combined certificate and retained-value totals. The controlled planning rate and agent fee are preset, locked and positioned last in the rep inputs. STCs are assigned to Yello internally and the rep does not receive an allocation control. | Approved |

## Deals Workspace

| Rule | Status |
| --- | --- |
| Deals is the rep command centre for visibility, next actions, follow-ups, pricing access, proposal speed, client engagement and estimated Comms. | Approved |
| Proposal Templates begins with Default Proposal, Residential New Build, SME Commercial — Detailed and Retail Commercial — Detailed. Each category offers four approved presentation views. Core pages remain locked and reps may select approved assessment-image pages per Deal. | Approved |
| Management receives pipeline, rep coverage, overdue follow-up, proposal-not-sent and engagement visibility without duplicating the full reporting module. | Approved |
| Gmail, SMS, WhatsApp, Facebook, website and Zendesk are connection points only until authenticated integrations, permissions and immutable Activity Log writes are implemented. | Approved |
| Proposal open and view-duration events must come from trusted server-side tracking. Demonstration values are not production evidence. | Approved |
| Rep-facing estimated Comms never exposes management-only direct cost, GP or pricing floors. | Approved |

## GP Protection Comms Workbench

| Rule | Status |
| --- | --- |
| The management-only Comms workbench covers every commissionable product in controlled Inventory. | Approved |
| Product Type controls available Brand and Size filters. Multiple selections apply only on Submit; Clear removes draft and applied selections. | Approved |
| An Inventory product without approved Full, Rep and Minimum GP prices remains visible as blocked. The system does not invent a Comms amount. | Approved |
| The workbench shows 20 rows with horizontal and vertical scrolling and keeps an append-only Comms activity log. | Approved |
| The management-only STC / PRC workbench search contains only Product Type and one Client Type: `Residential`, `Commercial` or `Business PRCs`. Brand, Size and Enable Certificate are omitted from this search. Only `Business PRCs` exposes PRC generation; Residential and Commercial show controlled STC values. The workbench keeps explicit Submit/Clear actions, 20-row scrolling, separate STC and PRC columns and a dedicated append-only activity log. Missing approved retained values stay visible and blocked. | Approved |
| GP Protection uses one top-level `Activity Logs` workspace with a combined `Master Activity Log` plus separate `GP Price Build`, `Inventory`, `Contractors`, `Technicians`, `Comms` and `STC / PRC` views. Individual workbench pages do not repeat logs at the bottom. Confirmed entries remain append-only and newest first. | Approved |
| The Cabinet GP register uses the current `Cabinet Storage Battery Only` snapshot: 24 rows from source rows 3–26 with all B:AD values preserved. Imported Cabinet prices are management-review inputs and stay `Pending Management Approval` until explicitly approved in GP Protection. | Approved |
| Every Battery, PV, PV + Battery and Cabinet Storage row in GP Price Build has a protected `Edit Price` action for Full, Rep and Minimum GP prices. Changes require review and confirmation, recalculate linked values and enter the Activity Log. | Approved |
| Battery search exposes every controlled Battery Model, selected by default. Edit Price shows a live Current-versus-Proposed comparison for prices, margins, GP percentages, Direct Cost, Net Cost, rebates and Comms. | Approved |
| Battery GP Price Build results are split by selected brand/model. GP Price Build content uses 9px text, and every product editor exposes Full GP, Rep GP and Minimum GP tiers. | Approved |
| All compact text across the complete management-only GP Protection workspace uses a minimum 9px font size. Headings and key figures retain their larger visual hierarchy. | Approved |
| Every GP Protection pricing register shows the record's Last Update date. Confirmed protected edits replace that row date while preserving the change in Activity Logs. | Approved |
| Last Update displays Australian date and time when a confirmed timestamp exists. Imported source dates without a recorded time explicitly show `Time not recorded`; the system never invents a source time. | Approved |

- Client Register shows one compact row per client: preferred name, Lead ID, five available contact actions, system, status, creation date, last note, lead activity and View Details. Reps may filter by status. The list scrolls vertically with 20 rows per page.
- The 2026–2030 year tabs are for sold clients. A client appears in a year only when the Deal workflow records a confirmed Won outcome and its timestamp; use that won date, never the lead or profile creation date. Where the won timestamp is unavailable, keep the record in All Years and flag the missing linkage for the Deal integration rather than guessing a year.


## Hard rule — Client Profile is the source for Sales Submission

- Reps enter and correct client, project and grid details, including project notes, in Client Profile. Lead and deal values may prefill that editor. Only the saved profile linked to the won deal's lead ID supplies these fields to Sales Submission.
- Sales Submission is read-only for order data. Reps check the recorded values, acknowledge intentional optional blanks, confirm each section and submit. Neither approval path may bypass missing mandatory fields. Never use placeholder values, deal defaults or draft notes to fill gaps.
- Open the relevant Client Profile section for corrections. Preserve the rep, lead, deal and review progress. Returning must reload saved values and require fresh confirmation of changed sections. Reject stale submissions and preserve submitted snapshots.
- Keep signed product and price evidence read-only and attachments in Deal Space. Deal identity and workflow status stay linked to the won deal. Never add a second data entry form in Sales Submission.

### Sale Submission - Products

For battery orders, Backup Protection requires an explicit Yes or No in Client Profile. Review it in Products and resolve any conflict with the signed order before submission. Panels, inverters, batteries and racking are restricted to the controlled Inventory list at selection and review, independent of stock levels. Unmatched items cannot be submitted via management approval.

### Sale Submission - Price

Show the rep three read-only amounts. Sale Price Discount is the package reduction, Extras Discount is the approved value of included extras, and Manager Discount is the authorised portion of those concessions. Subtract that portion from the package reduction first, then from included extras, so it is never added twice. Check the signed total net of charged and included extras against the protected minimum. A lower figure requires explicit, sufficient management approval specific to that transaction. A pending finance application can be submitted and tracked as Awaiting Finance Approval. This does not authorise pricing exceptions or release an order as approved.
