import type { Metadata } from "next";
import { DropdownOutsideClose } from "@/components/dropdown-outside-close";
import "./globals.css";
import "./crm-skins.css";

export const metadata: Metadata = {
  title: "Yello Energy | Sales Pricing",
  description: "Approved pricing and product comparison for Yello Energy sales representatives.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><DropdownOutsideClose />{children}</body>
    </html>
  );
}
