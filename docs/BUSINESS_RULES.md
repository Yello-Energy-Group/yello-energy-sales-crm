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

The exact treatment of retained STC/PRC value in price and GP formulas must be confirmed from accepted workbook examples before implementation.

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

| Rep group | Base | Target rate | First two monthly PV sales |
| --- | ---: | ---: | --- |
| Jack, Jaya, Charisma | 4% | 5% | No commission |
| Alex, Sam | 1.3% | 2% | No commission |
| Phillip | 8% flat | 8% | Commission applies from first sale |

Monthly targets, qualification rules, retrospective/prospective treatment, cancellations and clawbacks remain unconfirmed.

## Inventory

| Rule | Status |
| --- | --- |
| Opening inventory is entered when the system goes live. | Approved |
| A sold job reduces available stock by creating a reservation before allocation. | Approved |
| Management sees exact on-hand, reserved, allocated and dispatched quantities. | Approved |
| Reps see availability indicators, not exact quantities or dispatch activity. | Approved |
| Management can mark products as new or prioritised for selling. | Approved |

## Client Activity Log

| Rule | Status |
| --- | --- |
| Each client has one permanent chronological Activity Log from lead creation to final outcome. | Approved |
| The management display uses `Date & Time`, `Person`, `Source` and `What Happened`. | Approved |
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

## Product-specific working rules

- Residential and commercial PV pricing remain distinct.
- PV + battery packages use explicit supported combinations rather than inferred combinations.
- Talesun-based residential combos and Trina 500-based commercial combos are separate product families.
- Cabinet storage/C&I pricing is a later phase requiring dimensions, compliance and PRC mapping first.

