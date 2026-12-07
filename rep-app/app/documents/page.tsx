import { notFound } from "next/navigation";
import { isLeadId, isRepId } from "../../lib/supabase";
import {
  type Params,
  pageNumber,
  readRows,
  textParam,
  workspaceSession,
} from "../../lib/sales-pages";
import { Pager, Workspace } from "../workspace";

type DocumentRow = {
  id: string;
  title: string;
  filename: string;
  kind: string;
  client: string | null;
};
export default async function Documents({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession();
  const params = await searchParams;
  const page = pageNumber(params),
    lead = textParam(params, "client");
  const scope = textParam(params, "scope") ?? (lead ? "client" : "all");
  if (
    !["all", "template", "client"].includes(scope) ||
    (lead && !isLeadId(lead))
  )
    notFound();
  const rows = await readRows<DocumentRow>(
    session,
    "yello_sales_documents",
    { p_lead: lead ?? null, p_scope: scope, p_offset: (page - 1) * 25 },
    (r) =>
      typeof r.id === "string" &&
      isRepId(r.id) &&
      typeof r.title === "string" &&
      typeof r.filename === "string" &&
      ((r.kind === "template" && r.client === null) ||
        (r.kind === "client" && typeof r.client === "string")),
  );
  return (
    <Workspace
      session={session}
      active="/documents"
      title="Documents"
      description={
        lead
          ? "Client files for the selected record"
          : "Shared templates and client files you can access"
      }
    >
      <div className="section-links" aria-label="Document filters">
        {[
          ["all", "All documents"],
          ["template", "Shared templates"],
          ["client", "Client files"],
        ].map(([value, label]) => (
          <a
            key={value}
            aria-current={!lead && value === scope ? "page" : undefined}
            href={"/documents?scope=" + value}
          >
            {label}
          </a>
        ))}
      </div>
      {rows === null ? (
        <p className="notice" role="alert">
          Documents are temporarily unavailable.
        </p>
      ) : !rows.length ? (
        <p className="empty">No documents to show.</p>
      ) : (
        <div className="register">
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Client / scope</th>
                <th>File</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 25).map((d) => (
                <tr key={d.id}>
                  <th scope="row">{d.title}</th>
                  <td>{d.kind === "template" ? "All Sales reps" : d.client}</td>
                  <td>
                    <a
                      href={`/documents/${d.id}/download`}
                      download
                      aria-label={`Download ${d.title}`}
                    >
                      {d.filename}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows && (
        <Pager
          page={page}
          more={rows.length > 25}
          path="/documents"
          query={{ scope, ...(lead ? { client: lead } : {}) }}
        />
      )}
    </Workspace>
  );
}
