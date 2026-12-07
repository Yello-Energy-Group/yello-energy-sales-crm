import Calculator from "../../../app/stc-calculator/page";
import { workspaceSession } from "../../lib/sales-pages";
import { Workspace } from "../workspace";
export default async function CalculatorPage() {
  const session = await workspaceSession();

  return (
    <Workspace
      session={session}
      active="/stc-calculator"
      title="STC calculator"
    >
      {session.kind === "ok" ? (
        <Calculator />
      ) : (
        <p role="alert">Calculator is temporarily unavailable.</p>
      )}
    </Workspace>
  );
}
