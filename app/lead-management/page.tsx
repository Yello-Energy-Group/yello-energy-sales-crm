import { LeadPilotRegister, type PilotQuery } from "@/components/lead-pilot/register";
import { leadPilotEnabled } from "@/lib/leads/pilot/mode";
import Prototype from "./prototype";

export default async function LeadManagementPage({ searchParams }: { searchParams: Promise<PilotQuery> }) {
  if (!leadPilotEnabled) return <Prototype />;
  return <LeadPilotRegister role="management" query={await searchParams} />;
}
