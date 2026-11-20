import Link from "next/link";
import { leadPilotEnabled } from "@/lib/leads/pilot/mode";

export function LeadRegisterLink(props: React.ComponentProps<"a"> & { href: string }) {
  return leadPilotEnabled ? <a {...props} /> : <Link {...props} />;
}
