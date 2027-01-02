import { hostedReview } from "@/lib/hosting/profile";
import { crmThemes } from "@/lib/crm-themes";

export function SoldClientsRegister({scope}: {scope: string}) {
  return <iframe title="Sold Clients order register" src={"/work-sales/register.html?" + scope}
    data-local-preview={process.env.NODE_ENV === "development" && !hostedReview ? "true" : undefined}
    data-palettes={JSON.stringify(crmThemes)}
    style={{display:"block", width:"100%", height:"calc(100dvh - 120px)", border:0}} />;
}
