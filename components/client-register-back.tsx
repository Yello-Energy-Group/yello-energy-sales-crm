import type { ReactNode } from "react";
import Link from "@/components/review-link";

export function ClientRegisterBack({ token, children, className }: {
  token?: string | null;
  children?: ReactNode;
  className?: string;
}) {
  if (!token && !children) return null;
  return <nav className={className ? "crm-register-back " + className : "crm-register-back"} aria-label="Return navigation">
    {token && <Link className="crm-register-back-link" href={"/client-profile?" + new URLSearchParams({ registerReturn: token })}>← Back to Client Register</Link>}
    {children}
  </nav>;
}
