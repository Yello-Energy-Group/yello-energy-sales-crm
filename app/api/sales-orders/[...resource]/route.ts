import { hostedReview } from "@/lib/hosting/profile";

type Order = {
  reviewCorrections?: {
    id:string; assignedTo:string; status:string; waitingFor?:string; resolvedAt?:string;
    at:string;
    messages?: {at:string}[];
  }[];
  id: string;
  fields: Record<string, string>;
  contracts: unknown[];
  orderStatus?: string;
  completedAt?: string;
  adminWork?: { review?: { at?: string } };
  crossover?: { release?: { at?: string } };
  jobSchedule?: { at?: string };
  installBooking?: { at?: string; date?: string };
  projectCompletion?: { at?: string; installDate?: string };
  archive?: { year?: string };
  mondaySource?: { itemId?: string; original?: { column_values?: Record<string, unknown> } };
  documents?: { id: string }[];
  saleSubmissions?: unknown[];
  saleSubmissionCorrections?: unknown[];
  submissionHistory?: unknown[];
  events?: { at?: string; action?: string }[];
};

const noStore = { "Cache-Control": "private, no-store" };
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers: noStore });
const loopback = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;
const safeId = /^[a-z0-9_-]{1,100}$/i;
const registerFields = ["Preferred Name", "Legal Name", "Business Name", "Client ID", "Lead ID", "Deal ID", "Sale ID", "Rep Name", "Site Type", "System Type", "Sales Date", "Sale Submission Path", "Email 1", "Contact 1", "Contact 2", "Suburb", "Location"];
const sameRep = (a: string, b: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

function project(order: Order, detail: boolean, management: boolean) {
  const fields = Object.fromEntries(registerFields.map(key => [key, order.fields[key]]));
  const source = order.mondaySource;
  const columns = source?.original?.column_values ?? {};
  return {
    installDate: order.installBooking?.date || order.projectCompletion?.installDate,
    repRequests: (order.reviewCorrections ?? [])
      .filter(c => c.assignedTo === "Rep" && !c.resolvedAt && c.status !== "Resolved" &&
        (c.waitingFor ? c.waitingFor === "Rep" : c.status === "Awaiting Response"))
      .map(c => {
        const last = c.messages?.at(-1);
        return {id:c.id, at:last?.at || c.at};
      }),
    progressDates: {
      Submitted: fields["Sales Date"],
      Reviewing: order.adminWork?.review?.at,
      Approved: order.crossover?.release?.at,
      "Job Schedule": order.jobSchedule?.at,
      "Job Booked": order.installBooking?.at,
      "Partial Complete": order.fields["Partial Completion Date"],
      "Install Complete": order.projectCompletion?.installDate || order.projectCompletion?.at,
      "Invoice Sent": order.fields["Invoice Sent Date"],
      "Payment Complete": order.fields["Payment Complete Date"],
      "Meter Complete": order.fields["Meter Completion Date"],
    },
    id: order.id, fields, orderStatus: order.orderStatus, completedAt: order.completedAt,
    contracts: order.contracts, submissionHistory: order.submissionHistory,
    archive: order.archive && (detail && management ? order.archive : { year: order.archive.year }),
    mondaySource: source && (detail && management ? source : {
      itemId: source.itemId, original: { column_values: {
        numbers: columns.numbers, numeric_mkqz911d: columns.numeric_mkqz911d, formula_mm1eydps: columns.formula_mm1eydps,
      } },
    }),
    ...(detail && { saleSubmissions: order.saleSubmissions, saleSubmissionCorrections: order.saleSubmissionCorrections,
      documents: order.documents?.map(({id}) => ({id})) ?? [],
      history: order.events?.map(({at, action}) => ({at, action})) ?? [] }),
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  // Work CRM's local session is the authority on this desktop. Never expose its
  // local reviewer identity through a hosted Sales CRM or a forwarded request.
  if (hostedReview || process.env.VERCEL || !loopback.test(request.headers.get("host") ?? "") ||
      request.headers.has("forwarded") || request.headers.has("x-forwarded-for") &&
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(request.headers.get("x-forwarded-for")!))
    return reply({ error: "A connected Work CRM account is required." }, 403);
  const { resource } = await params;
  const [kind, id, documents, file] = resource;
  if (!["session", "clients", "completed-projects"].includes(kind) || ![1,2,4].includes(resource.length) ||
      (kind === "session" && id) || (id && !safeId.test(id)) || (file && (documents !== "documents" || !safeId.test(file))))
    return reply({ error: "Unknown order resource." }, 404);
  const origin = process.env.WORK_CRM_SALES_ORIGIN || "http://127.0.0.1:3175";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return reply({error:"Invalid local Work CRM address."}, 503);
  const read = (path: string) => fetch(origin + "/api/" + path, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
  try {
    const sessionResponse = await read("session");
    if (!sessionResponse.ok) return reply({ error: "Work CRM session unavailable." }, 503);
    const session = await sessionResponse.json();
    if (!["management","rep"].includes(session.role)) return reply({ error: "Access denied." }, 403);
    const query = new URL(request.url).searchParams;
    const management = query.get("view") === "management";
    const rep = query.get("rep") || session.rep;
    if ((management && session.role !== "management") || (!management && (!rep || (session.role === "rep" && !sameRep(rep,session.rep)))))
      return reply({ error: "Access denied." }, 403);
    if (kind === "session") return reply({role:management ? "management" : "rep", rep});
    const owned = (r: Order) => (management || sameRep(r.fields["Rep Name"], rep)) && Boolean(r.archive || r.mondaySource || r.contracts.length || r.saleSubmissions?.length || r.orderStatus === "Order Completed" || r.fields["Sale Submission Path"] === "Approved Submission");
    // The upstream rep endpoint already scopes records for a real rep session.
    const base = session.role === "rep" && kind === "clients" ? "rep-clients" : kind;
    if (session.role === "rep" && kind === "completed-projects") return id ? reply({error:"Order unavailable."},404) : reply({records:[]});
    const endpoint = base + (id ? "/" + id : "");
    const scopedDetail = !management && kind === "clients" && id ? "?view=rep" : "";
    const response = await read(endpoint + scopedDetail);
    if (!response.ok) return reply({ error: "Work CRM orders unavailable." }, response.status);
    const data = await response.json();
    if (!id && query.get("pending") === "rep") {
      const records = (data.records as Order[]).filter(owned).map(r => project(r,false,management))
        .filter(r => r.repRequests.length).map(({id,fields,repRequests}) => ({id,fields:{"Preferred Name":fields["Preferred Name"] || fields["Legal Name"]},repRequests}));
      return reply({records});
    }
    if (!id) return reply({ records: (data.records as Order[]).filter(owned).map(r => project(r,false,management)) });
    if (!data.record || !owned(data.record)) return reply({ error: "Order unavailable." }, 404);
    if (!file) return reply({ record: project(data.record,true,management) });
    if (!data.record.documents?.some((d: {id:string}) => d.id === file)) return reply({error:"Document unavailable."},404);
    const attachment = await read(endpoint + "/documents/" + file + scopedDetail);
    if (!attachment.ok) return reply({error:"Document unavailable."},attachment.status);
    return new Response(attachment.body, { headers: { ...noStore, "Content-Type":"application/octet-stream",
      "Content-Disposition":attachment.headers.get("content-disposition") || "attachment", "X-Content-Type-Options":"nosniff" } });
  } catch {
    return reply({ error: "Work CRM is unavailable. Check the Work CRM preview and retry." }, 503);
  }
}
