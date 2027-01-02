import { catalogSeed } from "@/data/inventory/catalog";
import { saleInventory } from "@/lib/sale-inventory";
import { InventoryProvider } from "./inventory-context";
import { RepSidebarFooter } from "@/components/rep-sidebar-footer";
import { SoldClientsRegister } from "./sold-clients-register";
import ClientProfileWorkspace from "@/app/client-profile/page";
import Image from "next/image";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { previewRepName } from "@/lib/reactivation";
import "../client-profile/client-profile.css";

export default async function SalesSubmission({searchParams}: {searchParams: Promise<{rep?:string;view?:string;tab?:string;leadId?:string;dealId?:string;progressOrder?:string;registerReturn?:string}>}) {
  const query = await searchParams;
  const management = query.view === "management";
  const rep = previewRepName(query.rep);
  if (!management && (query.tab === "incomplete" || query.tab === "new" || query.leadId || query.dealId || query.registerReturn)) return <InventoryProvider items={saleInventory(catalogSeed)}><ClientProfileWorkspace /></InventoryProvider>;
  const scope = new URLSearchParams(management ? {view:"management"} : {rep});
  return <main className="cp-app cp-profile-theme">
    <aside className="cp-sidebar">
      <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="sales-submission" view={management ? "management" : "rep"} previewRep={management ? undefined : rep}/>
      {!management && <RepSidebarFooter rep={rep} />}
    </aside>
    <section className="cp-workspace">
      <header className="cp-topbar"><div><span>SALES MATRIX</span><strong>{management ? "Management" : rep} · Sales Submission</strong></div></header>
      <SoldClientsRegister scope={scope.toString() + (query.progressOrder && /^[a-z0-9_-]{1,100}$/i.test(query.progressOrder) ? "#sales-management/" + query.progressOrder + "/progress" : query.tab === "previous" ? "#previous-sales" : "")} />
    </section>
  </main>;
}
