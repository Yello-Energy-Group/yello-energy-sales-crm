import ProposalTemplatesWorkspace from "./proposal-templates-workspace";

export default async function ProposalTemplatesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const params = await searchParams;
  return <ProposalTemplatesWorkspace initialView={params.view === "management" ? "management" : "rep"} />;
}
