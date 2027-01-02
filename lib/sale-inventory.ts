export type InventoryItem = { id: string; category: string; product: string; specification: string };
export type SignedField = { id: string; label: string; value: string };

const categories = {
  panel: ["Panels"],
  inverter: ["Grid Inverters", "Hybrid Inverters"],
  battery: ["Batteries"],
  racking: ["Racking"]
};
type Group = keyof typeof categories;
export const normalise = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
export function inventoryBrand(item: InventoryItem) {
  return item.category === "Racking" ? item.product.split(" ")[0] : item.product.split("\u00b7")[0].trim();
}
export function brandKey(text: string) {
  const key = normalise(text).replaceAll(" ", "");
  return key === "sigen" ? "sigenergy" : key;
}

// Never pass pricing, supplier or stock data into the rep workspace.
export function saleInventory(rows: InventoryItem[], includeProposalProducts = false) {
  return rows.filter(row => Object.values(categories).some(list => list.includes(row.category)) ||
    (includeProposalProducts && ["Cabinets", "EV Chargers"].includes(row.category)))
    .map(({id, category, product, specification}) => ({id, category, product, specification}));
}

// Signed snapshots are flat. Pair repeated brands and models in contract order
// within each product category. A SKU from another category cannot qualify.
export function productIssues(fields: SignedField[], inventory: InventoryItem[], backup: string, batterySold: boolean, pvSold: boolean) {
  const issues = new Set<string>();
  const groups = new Map<Group, { brands: SignedField[]; models: SignedField[]; skus: SignedField[] }>();
  function lines(group: Group) {
    if (!groups.has(group)) groups.set(group, { brands: [], models: [], skus: [] });
    return groups.get(group)!;
  }
  if (batterySold) lines("battery");
  if (pvSold) lines("panel");
  for (const field of fields) {
    const label = normalise(field.label);
    if (label === "backup protection") {
      if (normalise(field.value) !== normalise(backup)) issues.add("Backup Protection differs from the signed order.");
      continue;
    }
    const key = label + " " + field.id.toLowerCase().replace(/[-_]/g, " ");
    const group = key.match(/\b(panel|inverter|battery|racking)s?\b/)?.[1] as Group | undefined;
    if (!group) continue;
    if (/\bbrand\b/.test(key)) lines(group).brands.push(field);
    else if (/\bsku\b/.test(key)) lines(group).skus.push(field);
    else if (/\b(model|product name|item name)\b/.test(label) || /\bmodel\b/.test(key) ||
      /^(solar )?(panel|inverter|battery|racking)( kit| rail| product| item)?( #?\d+)?$/.test(label)) lines(group).models.push(field);
  }
  if (groups.has("battery") && !["Yes","No"].includes(backup)) issues.add("Select Yes or No for Backup Protection in Client Profile.");
  for (const [group, { brands, models, skus }] of groups) {
    const entries = inventory.filter(row => categories[group].includes(row.category));
    for (let i = 0; i < Math.max(1, brands.length, models.length, skus.length); i++) {
      const brand = brands[i];
      const model = models[i];
      const sku = skus[i];
      if (!model && !sku) {
        issues.add("A listed " + group + " model or SKU is required.");
        continue;
      }
      const valid = entries.some(row => {
        if (brand && brandKey(brand.value) !== brandKey(inventoryBrand(row))) return false;
        if (sku && normalise(sku.value) !== normalise(row.id)) return false;
        return !model || [row.id,row.product,row.product.split("\u00b7").at(-1)!]
          .some(key => normalise(key) === normalise(model.value));
      });
      if (!valid) issues.add((model ?? sku).label + " does not match Inventory.");
    }
  }
  return [...issues];
}

export function inventoryModel(item: InventoryItem) {
  // Kits can carry a capacity description instead of a manufacturer model.
  if (item.category === "Batteries" && item.specification.endsWith("combo")) return "";
  return item.product.split("\u00b7")[1]?.trim() ?? "";
}

export function proposalGroups(system: string) {
  const groups: {name: string; categories: string[]}[] = [];
  if (system.includes("PV")) groups.push({name:"Panel", categories:categories.panel});
  if (system.includes("PV") || system.includes("Battery") || system.includes("Cabinet"))
    groups.push({name:"Inverter", categories:categories.inverter});
  if (system.includes("Battery")) groups.push({name:"Battery", categories:categories.battery});
  if (system.includes("PV")) groups.push({name:"Racking", categories:categories.racking});
  if (system.includes("Cabinet")) groups.push({name:"Cabinet", categories:["Cabinets"]});
  if (system.includes("EV")) groups.push({name:"EV Charger", categories:["EV Chargers"]});
  return groups;
}

export type ProductSelections = Record<string, string[]>;
export function proposalProducts(system: string, selections: ProductSelections, inventory: InventoryItem[]) {
  const products = [];
  for (const group of proposalGroups(system)) {
    const ids = selections[group.name];
    if (!ids?.length) return [];
    for (const id of ids) {
      const item = inventory.find(row => row.id === id && group.categories.includes(row.category));
      if (!item) return [];
      products.push({ ...item, group: group.name, model: inventoryModel(item) });
    }
  }
  return products;
}
