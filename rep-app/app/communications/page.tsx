import { activity } from "../../lib/pipeline";
import {
  type Params,
  pageNumber,
  workspaceSession,
} from "../../lib/sales-pages";
import { ActivityList } from "../activity-list";
import { Pager, Workspace } from "../workspace";
export default async function Communications({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession(),
    page = pageNumber(await searchParams);
  const rows = await activity(session, null, page);
  return (
    <Workspace
      session={session}
      active="/communications"
      title="Communications"
      description="Conversations recorded on leads and deals"
    >
      <div className="section-links">
        <a href="/rep-leads">Open My Leads</a>
        <a href="/deals">Open Deals</a>
      </div>
      <ActivityList rows={rows} clients />
      {rows && (
        <Pager page={page} more={rows.length > 25} path="/communications" />
      )}
    </Workspace>
  );
}
