import type { Metadata } from "next";
import "./styles.css";
import "../../app/crm-theme.css";
import "../../app/crm-standards.css";
import "../../app/crm-typography.css";

export const metadata: Metadata = {
  title: "Yello Sales",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-AU"><body>{children}</body></html>;
}
