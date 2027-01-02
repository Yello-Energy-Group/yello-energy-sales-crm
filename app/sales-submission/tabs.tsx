import Link from "@/components/review-link";
import "./tabs.css";

export function SubmissionTabs({ rep, children, management = false, submitting = false, incomplete = false }: { rep: string; children?: React.ReactNode; management?: boolean; incomplete?: boolean; submitting?: boolean }) {
  const scope = management ? "view=management" : new URLSearchParams({rep}).toString();
  return <nav className="submission-tabs" aria-label="Sales Submission">
    <Link href={"/sales-submission?" + scope} aria-current={submitting || incomplete ? undefined : "page"}>Current Year Sales</Link>
    <Link href={"/sales-submission?" + scope + "&tab=previous"}>Previous Year Sales</Link>
    {!management && <Link href={"/sales-submission?" + scope + "&tab=incomplete"} aria-current={incomplete ? "page" : undefined}>Incomplete Orders</Link>}
    {!management && <div className="submission-actions">{children}<Link href={"/sales-submission?" + scope + "&tab=new"} aria-current={submitting ? "page" : undefined}>Sale Submission</Link></div>}
  </nav>;
}
