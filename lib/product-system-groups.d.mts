export type ContractSystemType = "PV Only" | "Battery Only" | "Cabinet Only" | "EV Only" | "PV + Battery" | "PV + EV" | "Battery + EV" | "Cabinet + PV" | "Cabinet + EV" | "PV + Battery + EV" | "Cabinet + PV + EV";

export type ProductGroups = Readonly<{
  pv: boolean;
  inverter: boolean;
  battery: boolean;
  cabinet: boolean;
  ev: boolean;
}>;

export const contractSystemTypes: readonly ContractSystemType[];
export function getProductGroupsForSystemType(systemType: ContractSystemType): ProductGroups;
