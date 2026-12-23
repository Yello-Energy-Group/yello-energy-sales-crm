import "server-only";
import { createHash } from "node:crypto";

export const sessionCookie = "__Host-yello_sales_prototype";
const project = "https://bbkgwqoigmznxirztkii.supabase.co";
const vercelProjectId = "prj_wPPiZDXXXNGXMTiFi4U9ZyeyKeIC";
// The protected branch alias stays constant across builds. Never derive the
// trusted host from a request header, wildcard domain or user-supplied URL.
const salesHandoffHost = "yello-energy-sales-crm-git-codex-sign-5d0ffb-yello-energy-group.vercel.app";
const vercelDeploymentHost = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const cutoffPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/;

type ReviewOrigin = { origin: string; host: string };
export type ReviewConfig = ReviewOrigin & { key: string; reviewers: Set<string> };
export type Admission = { kind: "admitted"; until: number } | { kind: "excluded"; until: number } | { kind: "inactive" | "unavailable" };

export function reviewOrigin(): ReviewOrigin | null {
  let origin = process.env.YELLO_SALES_REVIEW_ORIGIN ?? "";
  if (origin === "vercel-preview") {
    const host = process.env.VERCEL_URL ?? "";
    if (process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_TARGET_ENV !== "preview" || process.env.VERCEL_PROJECT_ID !== vercelProjectId ||
      !vercelDeploymentHost.test(host)) return null;
    const handoff = process.env.VERCEL_GIT_COMMIT_REF === "codex/signed-sales-handoff";
    origin = `https://${handoff ? salesHandoffHost : host}`;
  }
  try {
    const url = new URL(origin);
    return url.origin === origin && url.protocol === "https:" ? { origin, host: url.host } : null;
  } catch {
    return null;
  }
}

export function reviewConfig(origin = reviewOrigin()): ReviewConfig | null {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  const reviewers = (process.env.YELLO_SALES_REVIEWER_IDS ?? "").split(",").map((value) => value.trim());
  if (!origin || process.env.SUPABASE_URL !== project || !/^sb_publishable_[A-Za-z0-9_-]{1,250}$/.test(key) ||
    reviewers.some((id) => !uuid.test(id))) return null;
  return { ...origin, key, reviewers: new Set(reviewers) };
}

export function tokenClaims(token: unknown) {
  if (typeof token !== "string" || token.length > 3900 || !jwt.test(token)) return null;
  try {
    const [encodedHeader, encodedClaims] = token.split(".");
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
    const { sub, session_id: sessionId, exp } = JSON.parse(Buffer.from(encodedClaims, "base64url").toString("utf8"));
    if (typeof header.alg !== "string" || header.alg.toLowerCase() === "none" || typeof sub !== "string" ||
      !uuid.test(sub) || typeof sessionId !== "string" || !uuid.test(sessionId) || !Number.isSafeInteger(exp) ||
      exp <= 0 || exp > 253402300799) return null;
    return { actor: sub, sessionId, expiry: exp };
  } catch {
    return null;
  }
}

export function requestToken(requestHeaders: Headers) {
  const matches = (requestHeaders.get("cookie") ?? "").split(";")
    .map((entry) => entry.trim()).filter((entry) => entry.startsWith(sessionCookie + "="));
  return matches.length === 1 ? matches[0].slice(sessionCookie.length + 1) : "";
}

export function sameHost(requestHeaders: Headers, config: ReviewOrigin) {
  return requestHeaders.get("host") === config.host;
}

export function sameOrigin(requestHeaders: Headers, config: ReviewOrigin) {
  return sameHost(requestHeaders, config) && requestHeaders.get("origin") === config.origin;
}

export function isReadMethod(method: string) {
  return method === "GET" || method === "HEAD";
}

function provider(config: ReviewConfig, path: string, body: object, token?: string) {
  return fetch(project + path, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    headers: { apikey: config.key, "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
}

export async function verifyReview(config: ReviewConfig, token: string): Promise<Admission> {
  const claims = tokenClaims(token);
  if (!claims || claims.expiry * 1000 <= Date.now()) return { kind: "inactive" };
  try {
    const result = await provider(config, "/rest/v1/rpc/yello_sales_prototype_session", {}, token);
    if (result.status === 401) {
      const error = await result.json();
      const code = error?.code ?? error?.error_code;
      // PostgREST's JWT verification error and explicit Auth token/session failures
      // are terminal. A gateway 401 can also indicate a broken API configuration.
      return ["PGRST301", "bad_jwt", "session_not_found", "session_expired"].includes(code)
        ? { kind: "inactive" }
        : { kind: "unavailable" };
    }
    if (!result.ok) return { kind: "unavailable" };
    const value = await result.json();
    if (value === null) return { kind: "inactive" };
    if (typeof value !== "object" || Array.isArray(value) || value.actor !== claims.actor ||
      value.session_id !== claims.sessionId || value.expires_at !== claims.expiry ||
      !(value.not_after === null || (typeof value.not_after === "string" && cutoffPattern.test(value.not_after) &&
        Number.isFinite(Date.parse(value.not_after))))) {
      return { kind: "unavailable" };
    }
    const until = Math.min(claims.expiry * 1000, value.not_after === null ? Infinity : Date.parse(value.not_after));
    if (until <= Date.now()) return { kind: "inactive" };
    return config.reviewers.has(claims.actor) ? { kind: "admitted", until } : { kind: "excluded", until };
  } catch {
    return { kind: "unavailable" };
  }
}

export function currentAdmission(admission: Admission): Admission["kind"] {
  return "until" in admission && admission.until <= Date.now() ? "inactive" : admission.kind;
}

export async function passwordSignIn(config: ReviewConfig, email: string, password: string) {
  const result = await provider(config, "/auth/v1/token?grant_type=password", { email, password });
  if (result.status === 429) {
    const retryAfter = result.headers.get("retry-after");
    return { kind: "throttled", retryAfter: retryAfter && /^[1-9]\d{0,3}$/.test(retryAfter) ? retryAfter : null } as const;
  }
  if ([400, 401, 403].includes(result.status)) return { kind: "rejected" } as const;
  if (!result.ok) throw new Error("Sign-in unavailable");
  const { access_token: token } = await result.json();
  if (typeof token !== "string" || !tokenClaims(token)) throw new Error("Invalid provider token");
  return { kind: "signed-in", token } as const;
}

export async function retireReview(config: ReviewConfig, token: string) {
  const claims = tokenClaims(token);
  if (!claims || claims.expiry * 1000 <= Date.now()) return true;
  try {
    const result = await provider(config, "/auth/v1/logout?scope=local", {}, token);
    if (result.status === 204) return true;
    if (result.status >= 400 && result.status < 500) {
      const body = await result.json();
      return ["session_not_found", "session_expired"].includes(body.error_code ?? body.code);
    }
    return false;
  } catch {
    return false;
  }
}

type Assignment = { lead: string; client: string; sale: string; until: number; staffEvidence?: boolean };

// Only after original-user verification. This never confers reviewer admission.
export async function assignments(config: ReviewConfig, token: string, admission: Admission): Promise<Assignment[]> {
  if (!("until" in admission) || admission.until <= Date.now()) return [];
  const response = await provider(config, "/rest/v1/rpc/yello_assigned_submissions", {}, token);
  if (!response.ok) throw Error("Assignment check unavailable");
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error("Invalid assignment response");
  const seen = new Set<string>();
  return rows.map(row => {
    if (!row || ![row.lead, row.client, row.sale].every(v => typeof v === "string" && v.trim() === v && v.length && v.length <= 128)
        || !Number.isSafeInteger(row.until)) throw Error("Invalid assignment");
    const key = JSON.stringify([row.lead, row.client]);
    const until = Math.min(row.until, admission.until);
    if (seen.has(key) || until <= Date.now()) throw Error("Ambiguous or expired assignment");
    seen.add(key);
    return { lead: row.lead, client: row.client, sale: row.sale, until,
      ...(row.staffEvidence === true && leadIntake(token).staff ? {staffEvidence:true} : {}) };
  });
}

type DecisionRow = { id: string; sale: string; revision: number; client: string; assignment: string;
  kind: "Management Approval Submission"; outstanding: string[]; status: "pending" | "returned" | "received" };

export function decisionBinding(token: string, row: DecisionRow) {
  return createHash("sha256").update(JSON.stringify(["sales-decision-v2", token, row.id, row.revision,
    row.assignment, row.sale, row.client, row.outstanding])).digest("hex");
}

// Both reviewer paths require the exact authority returned by the queue.
// SQL compares it again under lock. Never send the assignment to the browser.
async function decisionRows(config: ReviewConfig, token: string, admission: Admission,
  mode: "queue" | "approve" | "return", expected?: DecisionRow): Promise<DecisionRow[] | null> {
  const digest = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  if (mode !== "queue" && (expected?.status !== "pending" || !digest(expected.assignment))) return null;
  const result = await provider(config, "/rest/v1/rpc/yello_signed_intake",
    { p_mode: mode === "queue" ? mode : mode + ":" + expected?.assignment,
      p_lead: null, p_client: null, p_id: mode === "queue" ? null : expected?.id }, token);
  if (!result.ok) throw Error("Approval check unavailable");
  const rows = await result.json();
  if (!Array.isArray(rows) || currentAdmission(admission) !== admission.kind ||
      new Set(rows.map(row => row?.id)).size !== rows.length ||
      !rows.every(row => row && typeof row.id === "string" && uuid.test(row.id) &&
        digest(row.assignment) && Number.isSafeInteger(row.revision) && row.revision > 0 &&
        row.kind === "Management Approval Submission" && Array.isArray(row.outstanding) &&
        row.outstanding.length && [row.sale,row.client].every(x => typeof x === "string" && x.length > 0 && x.length <= 128 && x.trim() === x) &&
        row.outstanding.every((x: unknown) => typeof x === "string" && x.trim()) &&
        ["pending","received","returned"].includes(row.status))) return null;
  if (mode !== "queue" && (!expected || rows.length !== 1 ||
      rows[0].status !== (mode === "approve" ? "received" : "returned") ||
      decisionBinding(token, rows[0]) !== decisionBinding(token, expected))) return null;
  return rows;
}

export async function reviewerQueue(config: ReviewConfig, token: string, admission: Admission,
  mode: "queue" | "approve" | "return", id: string | null, binding?: string) {
  if (currentAdmission(admission) !== "admitted") return null;
  const rows = await decisionRows(config, token, admission, "queue");
  if (!rows || mode === "queue") return rows;
  const row = rows.find(item => item.id === id);
  if (!row || row.status !== "pending" || decisionBinding(token, row) !== binding ||
      currentAdmission(admission) !== "admitted") return null;
  return decisionRows(config, token, admission, mode, row);
}

// Separate from full reviewer admission. The original-user RPC filters by
// immutable submission, independent actor, live assignment and declaration.
export async function singleApproval(config: ReviewConfig, token: string, admission: Admission,
  mode: "queue" | "approve" | "return" = "queue", expected?: DecisionRow): Promise<DecisionRow | null> {
  if (process.env.YELLO_ASSIGNED_APPROVAL !== "1" || process.env.YELLO_SALES_REVIEW_ORIGIN !== "vercel-preview" ||
      currentAdmission(admission) !== "excluded" || (mode !== "queue" && expected?.status !== "pending")) return null;
  const rows = await decisionRows(config, token, admission, mode, expected);
  if (!rows) return null;
  // A completed assignment can overlap a new review until its read window ends.
  // Validate every row before narrowing. Never choose between pending decisions.
  const pending = rows.filter(item => item?.status === "pending");
  const candidates = rows.length <= 1 ? rows : pending.length ? pending :
    rows.filter(item => !(item.status === "received" &&
      (item.sale.startsWith("HIST-TEST-") || item.sale.startsWith("QA-MONDAY-"))));
  return candidates.length === 1 ? candidates[0] : null;
}

// Select the RPC family for an already verified session. The selected RPC still checks
// the original user and scope. A denial never retries through the other family.
function leadIntake(token:string){
  let mode=process.env.SALES_STAFF_INTAKE;
  if(mode?.startsWith("pilot:")){
    const actor=tokenClaims(token)?.actor;
    if(!actor || !/^pilot:[0-9a-f]{64}$/.test(mode) ||
       process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_TARGET_ENV!=="preview" ||
       process.env.VERCEL_GIT_COMMIT_REF!=="codex/signed-sales-handoff" ||
       process.env.VERCEL_PROJECT_ID!==vercelProjectId)throw Error("Lead intake unavailable");
    const digest=createHash("sha256").update(actor).digest("hex");
    mode=mode==="pilot:"+digest?"1":undefined;
  }
  switch(mode){
    case undefined:return {staff:false,form:"/rest/v1/rpc/yello_rep_lead_form",
      deal:"/rest/v1/rpc/yello_qa_qualified_deal",contract:"/rest/v1/rpc/yello_qa_begin_contract"};
    case "1":return {staff:true,form:"/rest/v1/rpc/yello_staff_lead_form",
      deal:"/rest/v1/rpc/yello_staff_qualified_deal",contract:"/rest/v1/rpc/yello_staff_begin_contract"};
    default:throw Error("Lead intake unavailable");
  }
}

export function validRepLead(token:string,id:unknown,qualificationOnly=false):id is string{
  if(typeof id!=="string"||!/^PL-[0-9]{6,16}$/.test(id))return false;
  if(!leadIntake(token).staff)return !qualificationOnly||/^PL-9000[0-9]{3}$/.test(id);
  const n=Number(id.slice(3));
  return Number.isSafeInteger(n)&&n>0&&(n<9000000||n>9000999)&&id==="PL-"+String(n).padStart(6,"0");
}

export async function repLeadAccess(config:ReviewConfig,token:string,admission:Admission){
  if(process.env.VERCEL_ENV!=="preview" || process.env.VERCEL_TARGET_ENV!=="preview" ||
     process.env.VERCEL_GIT_COMMIT_REF!=="codex/signed-sales-handoff" ||
     process.env.VERCEL_PROJECT_ID!==vercelProjectId ||
     !("until" in admission) || admission.until<=Date.now()) return false;
  try {
    const result=await provider(config,leadIntake(token).form,
      {p_request:null,p_form:null,p_lead:null},token);
    if(!result.ok)return false;
    const scope=await result.json();
    return Number.isSafeInteger(scope?.until) && Object.keys(scope).length===1 &&
      Date.now()<Math.min(scope.until,admission.until);
  } catch { return false; }
}

type MondaySource={status:"Provisional QA only";source:string|null;received:string|null};
function mondaySource(value:unknown):MondaySource|undefined {
  if(value===undefined)return;
  if(!value || typeof value!=="object" || Array.isArray(value))throw Error();
  const record=value as Record<string,unknown>;
  const {status,source,received}=record;
  if(Object.keys(record).length!==3 || status!=="Provisional QA only" ||
    (source!==null && typeof source!=="string") || (received!==null && typeof received!=="string"))throw Error();
  return {status,source,received};
}

export async function listRepLeads(config:ReviewConfig,token:string){
  const intake=leadIntake(token);
  const response=await provider(config,intake.form,
    {p_request:null,p_form:{list:true},p_lead:null},token);
  if(!response.ok)throw Error();
  const rows:unknown=await response.json();
  if(!Array.isArray(rows))throw Error();
  const seen=new Set<string>();
  return rows.map(row=>{
    const monday=mondaySource(row?.monday);
    if(!row||Object.keys(row).length!==(monday?4:3)||(intake.staff&&monday)||
       !validRepLead(token,row.lead)||seen.has(row.lead)||
       typeof row.created!=="string"||!cutoffPattern.test(row.created)||!Number.isFinite(Date.parse(row.created))||
       typeof row.name!=="string"||!row.name.trim())throw Error();
    seen.add(row.lead);
    return {lead:row.lead,created:row.created,name:row.name,...(monday?{monday}:{}),...(intake.staff?{canInspect:true}:{})};
  });
}

export async function reopenRepLead(config:ReviewConfig,token:string,id:string){
  if(!validRepLead(token,id))throw Error();
  const intake=leadIntake(token);
  const response=await provider(config,intake.form,{p_request:null,p_form:null,p_lead:id},token);
  if(!response.ok)throw Error();
  const data=await response.json();
  const fields=["leadType","siteType","systemType","appointmentType","appointmentTimeDate","leadNotes","clientName","companyName","businessName","industry","position","abn","location","suburb","postcode","contact1","contact2","email1","email2","leadSource"];
  if(data?.lead!==id || data.client!=="CID-"+id.slice(3) || !data.form ||
     Object.keys(data.form).length!==fields.length || fields.some(k=>typeof data.form[k]!=="string"))throw Error();
  const monday=mondaySource(data.monday);
  if(monday&&(intake.staff||data.form.leadSource!==(monday.source??"")))throw Error();
  const handover=data.handover;
  if(handover!==undefined&&(!intake.staff||typeof handover!=="string"||!handover.trim()||handover.length>500))throw Error();
  return {lead:id,client:data.client,form:data.form,...(monday?{monday}:{}),...(handover?{handover}:{})};
}

export async function saveRepLead(config: ReviewConfig, token: string, request: string, form: Record<string,string>) {
  const intake=leadIntake(token);
  const rpc = async (id: string | null) => {
    const response = await provider(config, intake.form, id
      ? {p_request:null,p_form:null,p_lead:id}
      : {p_request:request,p_form:form,p_lead:null}, token);
    if (!response.ok) throw Error();
    return response.json();
  };
  const saved = await rpc(null);
  if (!validRepLead(token,saved?.lead) || (intake.staff&&saved.monday!==undefined) ||
      saved.client !== "CID-" + saved.lead.slice(3)) throw Error();
  const confirmed = await rpc(saved.lead);
  if (confirmed?.lead !== saved.lead || confirmed.client !== saved.client ||
      (intake.staff&&confirmed.monday!==undefined) || !confirmed.form || Object.keys(confirmed.form).length !== Object.keys(form).length ||
      Object.keys(form).some(k => confirmed.form[k] !== form[k])) throw Error();
  return {lead:saved.lead,client:saved.client};
}

export function dealActivityEnabled(token:string,admission:Admission){
  return process.env.SALES_STAFF_DEAL_ACTIVITY==="1" && admission.kind==="excluded" &&
    admission.until>Date.now() && leadIntake(token).staff;
}

const activityTypes=["External proposal","Call / Conversation","Email, SMS or WhatsApp","Client Request","Objection / Reason","Follow-Up","Timeframe","Private Rep Note"];
function validActivity(v:unknown){
  if(!v || typeof v!=="object" || Array.isArray(v))return false;
  const e=v as Record<string,string>;
  const proposal=e.type==="External proposal";
  if(Object.keys(e).length!==(proposal?6:5))return false;
  if(proposal && (!Object.hasOwn(e,"reference") || typeof e.reference!=="string" ||
     e.reference.trim()!==e.reference || !e.reference || e.reference.length>160 ||
     /[\x00-\x1f\x7f?&=]|:\/\//.test(e.reference)))return false;
  return ["type","text","next","reason","date"].every(k=>Object.hasOwn(e,k)&&typeof e[k]==="string"&&e[k]===e[k].trim()) &&
    activityTypes.includes(e.type) && (proposal||e.text.length>=1) && e.text.length<=2000 && e.next.length<=500 &&
    (e.type==="Private Rep Note" || e.next.length>0) && (e.type==="Timeframe" ?
      e.reason.length>0 && e.reason.length<=500 && /^\d{4}-\d\d-\d\d$/.test(e.date) :
      e.reason===""&&e.date==="");
}

export async function dealActivity(config:ReviewConfig,token:string,admission:Admission,data:Record<string,unknown>){
  const {lead,deal,action,before,request,entry}=data;
  const write=action==="add-deal-note";
  if(!dealActivityEnabled(token,admission) || !validRepLead(token,lead,true) || deal!=="DEAL-"+lead.slice(3) ||
    !(write ? Object.keys(data).length===6 && typeof before==="number" && Number.isSafeInteger(before) &&
      before>=0 && typeof request==="string" && uuid.test(request) && validActivity(entry) :
      action==="read-deal" && Object.keys(data).length===3))throw Error();
  const response=await provider(config,"/rest/v1/rpc/yello_staff_deal_activity",{
    p_lead:lead,p_deal:deal,p_before:write?before:null,p_request:write?request:null,p_entry:write?entry:null
  },token);
  if(!response.ok)throw Error();
  const row=await response.json();
  if(row?.lead!==lead || row.client!=="CID-"+lead.slice(3) || row.deal!==deal || Object.keys(row).length!==6 ||
     typeof row.locked!=="boolean" || !Array.isArray(row.history) || row.history.length!==row.revision ||
     !row.history.every((item:{revision:number;at:string;entry:unknown},i:number)=>
       item?.revision===row.revision-i && Object.keys(item).length===3 && typeof item.at==="string" &&
       cutoffPattern.test(item.at) && Number.isFinite(Date.parse(item.at)) && validActivity(item.entry)))throw Error();
  if(write){
    const saved=row.history.find((item:{revision:number})=>item.revision===Number(before)+1);
    if(!saved || !Object.entries(entry as object).every(([key,value])=>saved.entry[key]===value))throw Error();
  }
  return row;
}

export async function qualification(config:ReviewConfig,token:string,lead:string,action:"inspect"|"Qualified",
  previous:string|null,request:string|null){
  if(!validRepLead(token,lead,true))throw Error();
  const intake=leadIntake(token);
  const call=async(op:string)=>{
    const response=await provider(config,intake.deal,
      {p_lead:lead,p_action:op,p_previous:op==="Qualified"?previous:null,p_request:op==="Qualified"?request:null},token);
    if(!response.ok)throw Error();
    const row=await response.json();
    if(row?.lead!==lead || row.client!=="CID-"+lead.slice(3))throw Error();
    if(row.status!=="Qualified"){
      if(op!=="inspect" || row.canQualify!==true || !["New Lead","Working On It"].includes(row.status) || Object.keys(row).length!==4)throw Error();
      return {lead,client:row.client,status:row.status,canQualify:true};
    }
    if(Object.keys(row).length!==8 || row.canQualify!==false || row.deal!=="DEAL-"+lead.slice(3) || row.initialStage!=="New Deal" ||
       typeof row.event!=="string" || !uuid.test(row.event) || typeof row.qualifiedAt!=="string" ||
       !cutoffPattern.test(row.qualifiedAt) || !Number.isFinite(Date.parse(row.qualifiedAt)))throw Error();
    return {lead,client:row.client,status:row.status,deal:row.deal,initialStage:row.initialStage,
      qualifiedAt:row.qualifiedAt,event:row.event,canQualify:false};
  };
  const result=await call(action);
  if(action==="Qualified" && JSON.stringify(await call("read"))!==JSON.stringify(result))throw Error();
  const {event,...view}=result;
  return view;
}

// Only the server looks up the immutable qualification and the live assignment.
// The client supplies no identity, sale ID, qualification event or redirect URL.
export async function beginContract(config:ReviewConfig,token:string,admission:Admission,lead:string){
  if(currentAdmission(admission)!=="excluded" || !validRepLead(token,lead,true))throw Error();
  const intake=leadIntake(token);
  const response=await provider(config,intake.contract,{p_lead:lead},token);
  if(!response.ok)throw Error();
  const receipt=await response.json();
  const suffix=lead.slice(3),client="CID-"+suffix,deal="DEAL-"+suffix,sale="YEG-"+suffix;
  if(receipt?.lead!==lead || receipt.client!==client || receipt.deal!==deal || receipt.sale!==sale ||
     receipt.status!=="Awaiting signed contract" || typeof receipt.event!=="string" ||
     !uuid.test(receipt.event) || Object.keys(receipt).length!==6)throw Error();
  const verified=await provider(config,intake.deal,
    {p_lead:lead,p_action:"read",p_previous:null,p_request:null},token);
  if(!verified.ok)throw Error();
  const row=await verified.json();
  if(row?.lead!==lead || row.client!==client || row.deal!==deal || row.event!==receipt.event ||
     row.status!=="Qualified" || row.canQualify!==false || row.initialStage!=="New Deal")throw Error();
  const matches=(await assignments(config,token,admission)).filter(a=>a.lead===lead || a.client===client || a.sale===sale);
  if(matches.length!==1 || matches[0].lead!==lead || matches[0].client!==client || matches[0].sale!==sale ||
     matches[0].until<=Date.now() || currentAdmission(admission)!=="excluded")throw Error();
  return {lead,client,deal,sale,status:"Awaiting signed contract",until:matches[0].until};
}

// Approval routing is separate from general prototype access and from deciding a sale.
export async function ownerReview(config:ReviewConfig,token:string,admission:Admission,mode:"access"|"list"|"assign"|"revoke",
  action?:{entry:string;version:number;choice:string;expected:number}){
  if(process.env.YELLO_OWNER_ASSIGNMENTS!=="1" || process.env.YELLO_ASSIGNED_APPROVAL!=="1" ||
    process.env.YELLO_SALES_REVIEW_ORIGIN!=="vercel-preview" || process.env.VERCEL_GIT_COMMIT_REF!=="codex/signed-sales-handoff" ||
    (admission.kind!=="admitted" && admission.kind!=="excluded") || Date.now()>=admission.until)return null;
  if(action&&(!uuid.test(action.entry)||!uuid.test(action.choice)||!Number.isSafeInteger(action.version)||
    action.version<1||!Number.isSafeInteger(action.expected)||action.expected<0))return null;
  const response=await provider(config,"/rest/v1/rpc/yello_sales_owner",{mode,entry:action?.entry??null,
    version_no:action?.version??null,choice:action?.choice??null,expected:action?.expected??null},token);
  if(!response.ok)return null;
  const data=await response.json();
  if(!data||Date.now()>=admission.until)return null;
  if(action)return data.operation===mode&&data.sequence===action.expected+1?{saved:true}:null;
  if(!Number.isSafeInteger(data.until)||Date.now()>=data.until)return null;
  const until=Math.min(data.until,admission.until);
  if(mode==="access")return {until};
  if(mode!=="list"||!Array.isArray(data.rows))return null;
  const person=(d:{id:string;label:string})=>{
    if(!d||typeof d.id!=="string"||!uuid.test(d.id)||typeof d.label!=="string"||!d.label.trim())throw Error("Invalid reviewer");
    return {id:d.id,label:d.label};
  };
  return {until,rows:data.rows.map((r:{id:string;sale:string;revision:number;sequence:number;options:Parameters<typeof person>[0][];assigned:Parameters<typeof person>[0]|null})=>{
    if(!r||!uuid.test(r.id)||typeof r.sale!=="string"||!r.sale.trim()||!Number.isSafeInteger(r.revision)||r.revision<1||
      !Number.isSafeInteger(r.sequence)||r.sequence<0||!Array.isArray(r.options))throw Error("Invalid submission");
    return {id:r.id,sale:r.sale,revision:r.revision,sequence:r.sequence,options:r.options.map(person),
      assigned:r.assigned===null?null:person(r.assigned)};
  })};
}

// Allocation uses the original user token. No general reviewer or rep admission is implied.
type Recipient = { id:string; name:string; selection:string };
export async function allocatorRoster(config:ReviewConfig,token:string,admission:Admission):Promise<Recipient[]|null>{
  if(process.env.SALES_STAFF_ALLOCATION!=="1" || process.env.VERCEL_ENV!=="preview" ||
     process.env.VERCEL_TARGET_ENV!=="preview" || process.env.VERCEL_PROJECT_ID!==vercelProjectId ||
     process.env.VERCEL_GIT_COMMIT_REF!=="codex/signed-sales-handoff" || config.host!==salesHandoffHost ||
     !("until" in admission) || admission.until<=Date.now())return null;
  try{
    const response=await provider(config,"/rest/v1/rpc/yello_staff_allocate",
      {p_request:null,p_form:null,p_rep:null,p_note:null},token);
    if(!response.ok)return null;
    const result=await response.json();
    if(!Number.isSafeInteger(result?.until)||Math.min(admission.until,result.until)<=Date.now()||
       !Array.isArray(result.reps)||Object.keys(result).length!==2)return null;
    const seen=new Set<string>(), names=new Set<string>();
    const rows:Recipient[]=[];
    for(const item of result.reps){
      if(!item||Object.keys(item).length!==2||typeof item.id!=="string"||!uuid.test(item.id)||seen.has(item.id)||
         typeof item.name!=="string"||!item.name.trim()||item.name.length>100) return null;
      seen.add(item.id);
      // Only reps routed to the staff intake reader can receive these profiles.
      const mode=process.env.SALES_STAFF_INTAKE;
      if(mode!=="1"&&mode!=="pilot:"+createHash("sha256").update(item.id).digest("hex"))continue;
      const label=item.name.trim().toLowerCase();
      if(names.has(label))return null;
      names.add(label);
      const selection=createHash("sha256").update(JSON.stringify([token,item.id,item.name])).digest("hex");
      rows.push({id:item.id,name:item.name,selection});
    }
    return rows;
  }catch{return null}
}

export async function allocateLead(config:ReviewConfig,token:string,admission:Admission,
  roster:Recipient[],body:{request:string;selection:string;note:string;form:Record<string,string>}){
  if(!body||Object.keys(body).sort().join()!=="form,note,request,selection" ||
     typeof body.request!=="string"||!uuid.test(body.request)||typeof body.note!=="string"||
     !body.note.trim()||body.note.length>500||typeof body.selection!=="string"||
     !body.form||typeof body.form!=="object"||Array.isArray(body.form)||
     !("until" in admission)||admission.until<=Date.now())return null;
  const recipient=roster.find(r=>r.selection===body.selection);
  if(!recipient)return null;
  const response=await provider(config,"/rest/v1/rpc/yello_staff_allocate",{
    p_request:body.request,p_form:body.form,p_rep:recipient.id,p_note:body.note.trim()
  },token);
  if(!response.ok)return null;
  const x=await response.json();
  if(!x||Object.keys(x).sort().join()!=="client,lead,recipient,request"||
     x.recipient!==recipient.id||x.request!==body.request||typeof x.lead!=="string"||
     !/^PL-[0-9]{6,16}$/.test(x.lead)||x.client!=="CID-"+x.lead.slice(3) ||
     !(await allocatorRoster(config,token,admission))?.some(r=>r.selection===body.selection))return null;
  return {lead:x.lead,client:x.client,selection:recipient.selection};
}

