export type CommissionablePanelInventoryItem = {
  id: string;
  brand: string;
  product: string;
  specification: string;
  wattage: number;
  supplier: string;
  costCents: number;
  introduced: string;
  lastChanged: string;
};

// Shared product identities used by Inventory and the management GP/Comms
// coverage check. Approved selling prices remain in the pricing sources.
export const commissionablePanelInventory: CommissionablePanelInventoryItem[] = [
  { id: "panel-ae-440", brand: "AE Solar", product: "AE SOLAR · AES-AE440CMD", specification: "440 W", wattage: 440, supplier: "OSW", costCents: 9900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-trina-440", brand: "Trina", product: "TRINA · TSM-440NEG9R.28", specification: "440 W", wattage: 440, supplier: "OSW + Achievers", costCents: 8310, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-talesun-450", brand: "Talesun", product: "TALESUN · TM3G48M-450", specification: "450 W", wattage: 450, supplier: "Yello Energy", costCents: 7875, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-trina-500", brand: "Trina", product: "TRINA · TSM-500NEG18R.28", specification: "500 W", wattage: 500, supplier: "OSW", costCents: 8500, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-ja-475", brand: "JA Solar", product: "JA SOLAR · JAM54D40-475", specification: "475 W", wattage: 475, supplier: "OSW", costCents: 9453, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-dmegc-475", brand: "DMEGC", product: "DMEGC · DM475G12RTG48HBB-L", specification: "475 W", wattage: 475, supplier: "OSW", costCents: 10450, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
  { id: "panel-jinko-475", brand: "Jinko", product: "JINKO · JKM475N-48QL6-DB", specification: "475 W", wattage: 475, supplier: "OSW", costCents: 12350, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" },
];
