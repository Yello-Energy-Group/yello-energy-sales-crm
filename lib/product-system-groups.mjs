const SYSTEM_TYPE_GROUPS = Object.freeze({
  "PV Only": { pv: true, inverter: true, battery: false, cabinet: false, ev: false },
  "Battery Only": { pv: false, inverter: true, battery: true, cabinet: false, ev: false },
  "Cabinet Only": { pv: false, inverter: true, battery: false, cabinet: true, ev: false },
  "EV Only": { pv: false, inverter: false, battery: false, cabinet: false, ev: true },
  "PV + Battery": { pv: true, inverter: true, battery: true, cabinet: false, ev: false },
  "PV + EV": { pv: true, inverter: true, battery: false, cabinet: false, ev: true },
  "Battery + EV": { pv: false, inverter: true, battery: true, cabinet: false, ev: true },
  "Cabinet + PV": { pv: true, inverter: true, battery: false, cabinet: true, ev: false },
  "Cabinet + EV": { pv: false, inverter: true, battery: false, cabinet: true, ev: true },
  "PV + Battery + EV": { pv: true, inverter: true, battery: true, cabinet: false, ev: true },
  "Cabinet + PV + EV": { pv: true, inverter: true, battery: false, cabinet: true, ev: true },
});

export const contractSystemTypes = Object.freeze(Object.keys(SYSTEM_TYPE_GROUPS));

export function getProductGroupsForSystemType(systemType) {
  const groups = SYSTEM_TYPE_GROUPS[systemType];
  if (!groups) throw new Error(`Unsupported System Type: ${systemType}`);
  return groups;
}
