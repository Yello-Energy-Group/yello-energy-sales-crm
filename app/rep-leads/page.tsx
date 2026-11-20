import { LeadPilotRegister, type PilotQuery } from "@/components/lead-pilot/register";
import { leadPilotEnabled } from "@/lib/leads/pilot/mode";
import Prototype from "./prototype";

export default async function RepLeadsPage({ searchParams }: { searchParams: Promise<PilotQuery> }) {
  if (!leadPilotEnabled) return <Prototype />;
  return <LeadPilotRegister role="rep" query={await searchParams} />;
}
