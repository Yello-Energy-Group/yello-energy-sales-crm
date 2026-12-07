import { SalesShell } from "./sales-shell";
import type { workspaceSession } from "../lib/sales-pages";

export function Workspace({
  session,
  active,
  title,
  description,
  children,
}: {
  session: Awaited<ReturnType<typeof workspaceSession>>;
  active: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <SalesShell
      active={active}
      role={session.kind === "ok" ? session.role : undefined}
      name={session.kind === "ok" ? session.name : undefined}
      canSignOut={session.kind === "ok" || session.canSignOut}
    >
      <header className="workspace-heading">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
      </header>
      {session.kind === "ok" ? children : <p className="notice" role="alert">Your Sales workspace is temporarily unavailable. Reload to try again.</p>}
    </SalesShell>
  );
}
export function Pager({
  page,
  more,
  path,
  query = {},
}: {
  page: number;
  more: boolean;
  path: string;
  query?: Record<string, string>;
}) {
  if (page === 1 && !more) return null;
  const link = (n: number) =>
    path + "?" + new URLSearchParams({ ...query, page: String(n) });
  return (
    <div className="page-links">
      {page > 1 && <a href={link(page - 1)}>Previous page</a>}
      {more && <a href={link(page + 1)}>Next page</a>}
    </div>
  );
}
