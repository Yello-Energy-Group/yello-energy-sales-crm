import DealsWorkspace from "./deals-workspace";

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ view?: string; rep?: string; dealId?: string; workspace?: string; registerReturn?: string }> }) {
  const { view, rep, dealId, workspace, registerReturn } = await searchParams;
  const requestedWorkspace = workspace === "discovery" || workspace === "assessment" || workspace === "performance" || workspace === "queue" ? workspace : undefined;
  return <DealsWorkspace requestedRep={rep} requestedDealId={dealId} requestedWorkspace={requestedWorkspace} registerReturn={registerReturn} initialView={view === "management" ? "management" : "rep"} />;
}
