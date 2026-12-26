import type { Metadata } from "next";
import { connection } from "next/server";
import { DropdownOutsideClose } from "@/components/dropdown-outside-close";
import { CrmThemeProvider } from "@/components/crm-theme";
import { ReviewShellHead, ReviewSignOut } from "@/components/review-shell";
import { hostedReview } from "@/lib/hosting/profile";
import "./globals.css";
import "./crm-skins.css";
import "./crm-theme.css";
import "./crm-standards.css";
import "./crm-typography.css";

export const metadata: Metadata = {
  title: "Yello Energy | Sales Pricing",
  description: "Approved pricing and product comparison for Yello Energy sales representatives.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (hostedReview) await connection();
  return (
    <html lang="en" data-review-pending={hostedReview ? "" : undefined} suppressHydrationWarning={hostedReview}>
      {hostedReview && <head><ReviewShellHead /></head>}
      <body data-hosted-review={hostedReview ? "" : undefined}>{hostedReview && <ReviewSignOut />}<DropdownOutsideClose /><CrmThemeProvider>{children}</CrmThemeProvider></body>
    </html>
  );
}
