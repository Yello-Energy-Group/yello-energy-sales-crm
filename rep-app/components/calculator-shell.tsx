import type { ReactNode } from "react";
export function CalculatorShell({
  children,
  description,
}: {
  children: ReactNode;
  description: string;
  [name: string]: unknown;
}) {
  return (
    <>
      <p>{description}</p>
      <nav className="section-links" aria-label="Calculator selection">
        <a href="/stc-calculator">STC calculator</a>
        <a href="/prc-calculator">PRC calculator</a>
        <a href="/finance-calculator">Vendor calculators</a>
        <a href="/finance-calculator?section=criteria">
          Finance approval criteria
        </a>
      </nav>
      {children}
    </>
  );
}
