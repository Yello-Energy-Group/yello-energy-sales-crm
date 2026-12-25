import DealsWorkspace from "./deals-workspace";

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ view?: string; rep?: string; dealId?: string; workspace?: string }> }) {
  const { view, rep, dealId, workspace } = await searchParams;
  const requestedWorkspace = workspace === "assessment" || workspace === "performance" ? workspace : undefined;
  return <DealsWorkspace requestedRep={rep} requestedDealId={dealId} requestedWorkspace={requestedWorkspace} initialView={view === "management" ? "management" : "rep"} />;
}
