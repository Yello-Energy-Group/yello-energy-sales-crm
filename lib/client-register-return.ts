import type { ClientRegisterRow, ClientRegisterStage, ClientRegisterStatus } from "./client-register";
import type { LeadSiteType } from "./leads/lead-management";

export type RegisterStageTab = ClientRegisterStage | "All";
export type SaleRegisterView = "All" | "Won" | "Pipeline" | "Lost";

export type ClientRegisterReturn = {
  leadId: string;
  clientStage: ClientRegisterStage;
  stageTab: RegisterStageTab;
  saleView: SaleRegisterView;
  status: ClientRegisterStatus | "All";
  query: string;
  months: string[] | null;
  year: string;
  clientType: LeadSiteType | "";
  page: number;
  rep: string;
  management: boolean;
};

const returnStorageKey = "yeg-client-register-return";

export function rememberClientRegister(href: string, state: ClientRegisterReturn) {
  const token = crypto.randomUUID();
  try {
    sessionStorage.setItem(returnStorageKey, JSON.stringify({ token, state }));
  } catch {
    // Without browser storage the return link still opens the register.
  }
  const target = new URL(href, window.location.origin);
  target.searchParams.set("registerReturn", token);
  return target.pathname + target.search;
}

export function readClientRegisterReturn(token: string): ClientRegisterReturn | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(returnStorageKey) ?? "null");
    return saved?.token === token && saved.state?.leadId ? saved.state : null;
  } catch {
    return null;
  }
}

export function locateReturnedClient(
  context: ClientRegisterReturn,
  register: { rows: ClientRegisterRow[]; sales: ClientRegisterRow[] },
) {
  const current = register.rows.find(row => row.leadId === context.leadId);
  const sale = register.sales.find(row => row.leadId === context.leadId);
  const profile = context.clientStage === "Sale" ? sale ?? current : current ?? sale;
  if (!profile) return null;

  const moved = profile.clientStage !== context.clientStage;
  const stageTab = moved ? profile.clientStage : context.stageTab;
  let saleView = context.saleView;
  if (stageTab === "Sale" && (moved || saleView !== "All")) {
    saleView = profile.clientStage === "Sale" ? "Won" : profile.status === "Deal Lost" ? "Lost" : "Pipeline";
  }
  return { profile, stageTab, saleView };
}
