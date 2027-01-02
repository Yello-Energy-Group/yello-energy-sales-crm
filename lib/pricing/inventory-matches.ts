import { catalogSeed } from "@/data/inventory/catalog";
import { brandKey, inventoryBrand, normalise, saleInventory } from "@/lib/sale-inventory";

const inventory = saleInventory(catalogSeed);
const listed = (category: string, brand: string) => inventory.filter(item =>
  item.category === category && brandKey(inventoryBrand(item)) === brandKey(brand));

export function listedPanel(brand: string, watts: number) {
  return listed("Panels",brand).some(row => row.specification === watts + " W");
}

export function listedInverter(brand: string, size: string, hybrid = false) {
  const match = size.match(/^(\d+(?:\.\d+)?)\s*-\s*([13])P$/i);
  return !!match && listed(hybrid ? "Hybrid Inverters" : "Grid Inverters",brand)
    .some(row => row.specification === match[1] + " kW \u00b7 " + match[2] + " Phase");
}

export function listedBattery(family: string, size: number, inverter: string, unit: number, count: number) {
  const brand = family.split(" ")[0];
  if (!listedInverter(brand, inverter, true) || !Number.isInteger(count) || count < 1) return false;
  const batteries = listed("Batteries",brand);
  if (family === "Pylontech") {
    const kit = size + " kWh + " + inverter.replace(/\s*-\s*/, " kW ");
    return batteries.some(row => row.product.split("\u00b7")[1]?.trim() === kit);
  }
  // Do not substitute a nearby capacity or a different model from the same brand.
  const model = family.replace(/ All-in-One$/, "").split(" ").slice(1).join(" ");
  return Math.abs(size - unit * count) < 1e-6 && batteries.some(row =>
    parseFloat(row.specification) === unit && (!model || row.product.split("\u00b7")[1]?.trim().split("-")[0] === model));
}

export function listedExtra(extra: {category: string; name: string}) {
  return extra.category !== "Racking" || inventory.some(row =>
    row.category === "Racking" && normalise(row.product) === normalise(extra.name));
}
