import Link from "@/components/review-link";

export function ClientRegisterBack({ token }: { token?: string | null }) {
  if (!token) return null;
  return <div className="crm-register-back">
    <Link href={"/client-profile?" + new URLSearchParams({ registerReturn: token })}>← Back to Client Register</Link>
  </div>;
}
