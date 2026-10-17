# Decision Log

Use this file for decisions accepted by the user. Do not turn a suggestion into a decision without confirmation.

| Date | Decision | Consequence |
| --- | --- | --- |
| 2026-10-12 | Build software instead of extending the spreadsheet indefinitely. | Validated spreadsheet data becomes migration and test evidence. |
| 2026-10-12 | Separate rep and management views. | Reps receive approved prices and availability without GP floors, costs or exact stock. |
| 2026-10-12 | Require approval below the rep-approved price. | The lowest permitted price does not become the normal selling price. |
| 2026-10-12 | Keep STC and PRC calculators separate. | They can be rep-visible while supplying controlled backend calculations. |
| 2026-10-12 | Treat sold but unallocated products as reserved stock. | Availability remains accurate before allocation or dispatch. |
| 2026-10-12 | Use deterministic rules for price protection. | AI may assist and explain but cannot override configured floors. |
| 2026-10-12 | Start smaller residential and commercial packages before cabinet storage. | Cabinet storage needs additional sizing, compliance and PRC work. |
| 2026-10-14 | Use the Supabase account being prepared by Aaina. | Coordinate schema, authentication and access work with Aaina; do not create competing database structures. |
| 2026-10-14 | Use Vercel for the deployment stage. | Preview and production deployment will be configured after the application foundation is ready. |
| 2026-10-14 | Use the private GitHub repository `Yelloenergy/yello-energy-sales-crm`. | Project instructions and future application code have one controlled source repository. |
| 2026-10-14 | FoxESS Power Cube uses one supported inverter plus identical EQ5500-S slave/all-in-one battery modules; there is no separate master battery module. | Battery cost is module count multiplied by the EQ5500-S cost, with the selected inverter cost recorded separately. |
| 2026-10-14 | Start the FoxESS Power Cube pricelist at L4 (21.84 kWh) and continue through L9. | L2 and L3 are excluded because Yello Energy will not offer Power Cube configurations below 20 kWh. |
| 2026-10-14 | Use Next.js with TypeScript for the application. | The frontend foundation will be compatible with Supabase and Vercel while keeping pricing logic deterministic and server-controlled. |
| 2026-10-17 | Approve Field 1 Lead Creation as the first staged CRM form. | Residential and Commercial contact layouts open from Site Type; Client Name stays above Location, and both support two contacts and two emails. |
| 2026-10-17 | Accept only Lead Creation filenames containing the client first name plus `bill` or `meter`. | Invalid filenames are rejected before entering the accepted-file list; uploads remain optional at this stage. |
| 2026-10-17 | Keep form links out of Lead Creation and expose them later as dashboard shortcuts for management and reps. | The lead form stays focused on creating the record while role-appropriate dashboard navigation provides fast access. |
| 2026-10-17 | Keep one lead sequence number for the complete customer journey and change only its visible lifecycle prefix: `PL`, `NL`, `AL`, `DEAL` or `DC`. | A record such as `PL-001245` can progress to `AL-001245` and `DEAL-001245` without losing its identity; each transition is retained in the Activity Log for dashboard timelines and reporting. |

## Proposed, not yet approved

