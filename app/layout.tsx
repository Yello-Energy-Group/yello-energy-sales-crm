import type { Metadata } from "next";
import "./globals.css";
import "./crm-skins.css";

export const metadata: Metadata = {
  title: "Yello Energy | Sales Pricing",
  description: "Approved pricing and product comparison for Yello Energy sales representatives.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
