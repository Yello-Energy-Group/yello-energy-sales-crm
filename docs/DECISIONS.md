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

## Proposed, not yet approved

- Next.js + TypeScript for the application.

