"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ClientProfileWorkspace } from "@/app/client-profile/page";
import { SignedHandoff } from "@/components/signed-handoff";
import { hostedReview, sessionStatusPath } from "@/lib/hosting/profile";

// The fragment selects a historical record only. Both reads and writes must
// pass the existing original-user RPC checks for this exact pair.
function HistoricalReview() {
  const [scope, setScope] = useState<{lead:string;client:string} | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const original = window.location.hash;
    const match = /^#([1-9]\d{0,20}\/[1-9]\d{0,20})~([1-9]\d{0,20}\/[1-9]\d{0,20})$/.exec(original);
    let current = true;
    function clear() { current = false; setScope(null); setFailed(true); }
    async function check() {
      if (!hostedReview || !match || window.location.hash !== original) return clear();
      const response = await fetch(sessionStatusPath, { cache: "no-store", redirect: "error",
        signal: AbortSignal.timeout(8000) }).catch(() => null);
      if (!current) return;
      if (response?.status !== 204 || window.location.hash !== original) return clear();
      setScope({lead:match[1],client:match[2]});
    }
    void check();
    const timer = window.setInterval(check, 30000);
    window.addEventListener("hashchange", clear);
    window.addEventListener("pagehide", clear);
    return () => {
      current = false;
      window.clearInterval(timer);
      window.removeEventListener("hashchange", clear);
      window.removeEventListener("pagehide", clear);
    };
  }, []);
  return <main className="cp-card">
    <h1>Historical sale review</h1>
    <p>Test only. Check the original document before confirming. Leave any mismatch unconfirmed.</p>
    {scope ? <SignedHandoff lead={scope.lead} client={scope.client}/> :
      <p role="status">{failed ? "Review unavailable. Reopen your assigned link." : "Checking access…"}</p>}
  </main>;
}

function SubmissionEntry() {
  const params = useSearchParams();
  if (params.has("historical")) return <HistoricalReview/>;
  return <ClientProfileWorkspace mode="sales-submission" />;
}

export default function SalesSubmissionPage() {
  return <Suspense fallback={null}><SubmissionEntry/></Suspense>;
}
