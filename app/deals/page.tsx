import DealsWorkspace from "./deals-workspace";

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ view?: string; rep?: string; dealId?: string }> }) {
  const { view, rep, dealId } = await searchParams;
  return <DealsWorkspace requestedRep={rep} requestedDealId={dealId} initialView={view === "management" ? "management" : "rep"} />;
}
