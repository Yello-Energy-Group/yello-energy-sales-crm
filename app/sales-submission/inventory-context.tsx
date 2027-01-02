"use client";

import { createContext, type ReactNode } from "react";
import type { InventoryItem } from "@/lib/sale-inventory";

export const SaleInventory = createContext<InventoryItem[]>([]);
export function InventoryProvider({ items, children }: { items: InventoryItem[]; children: ReactNode }) {
  return <SaleInventory.Provider value={items}>{children}</SaleInventory.Provider>;
}
