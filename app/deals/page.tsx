import DealsWorkspace from "./deals-workspace";

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  return <DealsWorkspace initialView={view === "management" ? "management" : "rep"} />;
}
