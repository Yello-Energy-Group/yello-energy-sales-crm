import { proposalPrices } from "@/lib/pricing/pricing-service";
import { catalogSeed } from "@/data/inventory/catalog";
import { saleInventory } from "@/lib/sale-inventory";
import DealsWorkspace from "./deals-workspace";

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ view?: string; rep?: string; dealId?: string; workspace?: string; registerReturn?: string }> }) {
  const { view, rep, dealId, workspace, registerReturn } = await searchParams;
  const requestedWorkspace = workspace === "discovery" || workspace === "assessment" || workspace === "performance" || workspace === "queue" ? workspace : undefined;
  return <DealsWorkspace prices={proposalPrices()} inventory={saleInventory(catalogSeed, true)} requestedRep={rep} requestedDealId={dealId} requestedWorkspace={requestedWorkspace} registerReturn={registerReturn} initialView={view === "management" ? "management" : "rep"} />;
}
