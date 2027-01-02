import { redirect } from "next/navigation";

export default async function PreviousSalesManagement({searchParams}: {searchParams: Promise<{rep?:string;view?:string}>}) {
  const {rep,view} = await searchParams;
  const scope = new URLSearchParams(view === "management" ? {view} : {rep:rep || "Jack"});
  redirect("/sales-submission?" + scope);
}
