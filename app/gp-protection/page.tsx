import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hostedReview, signInPath } from "@/lib/hosting/profile";
import { currentAdmission, requestToken, reviewConfig, sameHost, verifyReview } from "@/lib/hosting/session";

export default async function GpProtectionPage() {
  if (hostedReview) {
    const config = reviewConfig();
    const incoming = await headers();
    const decision = config && sameHost(incoming, config)
      ? currentAdmission(await verifyReview(config, requestToken(incoming)))
      : "unavailable";
    if (decision === "inactive") redirect(signInPath);
    if (decision !== "admitted") return <main><h1>{decision === "excluded" ? "Sales CRM reviewer access denied" : "Sales CRM review unavailable"}</h1></main>;
  }
  const { GpProtectionData } = await import("./gp-data");
  return <GpProtectionData />;
}
