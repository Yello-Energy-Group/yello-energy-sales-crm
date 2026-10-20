import FinanceCalculator from "./finance-calculator";

export default async function FinanceCalculatorPage({ searchParams }: { searchParams: Promise<{ provider?: string; section?: string }> }) {
  const { provider = "interest-free", section = "vendors" } = await searchParams;
  return <FinanceCalculator key={`${section}-${provider}`} initialProvider={provider} initialSection={section} />;
}
