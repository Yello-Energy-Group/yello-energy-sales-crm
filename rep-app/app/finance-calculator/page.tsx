import Calculator from "../../../app/finance-calculator/finance-calculator";
import { workspaceSession } from "../../lib/sales-pages";
import { Workspace } from "../workspace";
export default async function CalculatorPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; section?: string }>;
}) {
  const session = await workspaceSession();
  const { provider = "plenti", section = "vendors" } = await searchParams;
  return (
    <Workspace
      session={session}
      active="/stc-calculator"
      title="Finance calculators"
    >
      {session.kind === "ok" ? (
        <Calculator
          key={section + provider}
          initialProvider={provider}
          initialSection={section}
        />
      ) : (
        <p role="alert">Calculator is temporarily unavailable.</p>
      )}
    </Workspace>
  );
}
