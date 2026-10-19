# Open Questions

These are intentionally unresolved. Answer them only when they affect the next build stage.

## Before the pricing engine

1. What is the canonical sequence for sale price, customer-paid amount, retained STC/PRC value, direct cost and GP?
2. Are approved prices GST-inclusive, GST-exclusive or dependent on product/customer type?
3. Which target, rep and minimum GP settings apply to each product family?
4. At which stage is each price or GP value rounded, and in which direction?
5. Which workbook or Google Sheet version is the signed-off migration source?

## Before commissions

Working direction supplied on 19 October 2026, pending final confirmation:

- Australian sales reps receive 4%, increasing to 5% when the applicable monthly target is met.
- Overseas Contractors receive 1.2%, increasing to 2% when the applicable monthly target is met.
- Phillip remains on a flat 8% at both the standard and target price levels.
- Non Sales-Rep Comms is a flat 5% with no minimum commitment or target. The names assigned to this criterion will be supplied later.
- Commission is paid two calendar months after the sale month; for example, October sales are scheduled for the December commission period rather than waiting for installation.
- One sale for each applicable week in the sales month receives no commission. At month-end, the exclusion is applied to the lowest commission amounts: four excluded sales for a four-week month or five for a five-week month.
- The CRM displays a live estimate while sales are made, then finalises the period calculation at month-end.
- System Add-ons and EV Chargers are non-commissionable. Their line values are excluded from the commission base rather than deducted after commission is calculated.

Confirm before implementation:

1. What monthly target applies to each rep, and does meeting it change all eligible sales in that month retrospectively to the target rate?
2. What is the commission base: the approved sold/OFP price, GP, or another stored amount, and is it GST-inclusive or GST-exclusive?
3. Does the new one-sale-per-week exclusion replace the previous first-two-monthly-PV-sales rule, and does that weekly exclusion apply to Phillip or does his existing commission-from-first-sale exception remain?
4. Are the lowest weekly exclusions permanently non-commissionable, or merely held for later release? If a rep has fewer eligible sales than applicable weeks, are all sales excluded?
5. How is an applicable week counted: calendar week, payroll week, or each commission-payment week ending in the month?
6. What precise event assigns a sale to a sales month: signed contract date, deposit date, approval date or another milestone?
7. How are cancellations, refunds, reassignment, unresolved job issues and later clawbacks treated?
8. If a combined package contains an EV Charger or System Add-on, must the contract preserve separate line values so those amounts can be removed deterministically from the commission base?
9. If a rep leaves, is valid commission only held until documented job issues are resolved, or can it be forfeited under an approved employment/contractor policy?

## Before Product Cost Register handover

1. Which approved source and exact costs should populate the currently blank Electricals, Roofing Material and Smart Meter rows?
2. When the accounting inventory is connected, confirm its Accounting ID/SKU mapping and whether accounting or the CRM owns the active cost.
3. Full stock movement, reservation expiry, substitutions and availability thresholds belong to the future inventory-management integration and are outside this version.

## Product and deployment

1. Obtain Aaina's Supabase project handover details, current schema and agreed ownership boundaries before database work begins.
2. Confirm users and roles for the first pilot.
3. Confirm product families included in the pilot.
4. Confirm whether release one needs formal quotes/PDFs or only approved pricing and project selection.

## Before Lead Management automation goes live

1. What default first-contact timeframe should be assigned when management has not entered a contact date and time, and should it vary by lead source, working hours or priority?

## Before calendar integration goes live

1. Confirm the production Google Calendar account/ownership model, event duration rules, working-day rules, timezone enforcement, reschedule/cancellation permissions and conflict handling before replacing the approved prototype meeting store.

