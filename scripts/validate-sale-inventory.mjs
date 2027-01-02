import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { inventoryModel, proposalGroups, proposalProducts, productIssues, saleInventory } from "../lib/sale-inventory.ts";

// Resolve the same TS imports as the CRM without loading the Next server.
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL("../" + specifier.slice(2) + ".ts", import.meta.url).href, context);
  if (specifier === "./commissionable-panels") return next(specifier + ".ts", context);
  return next(specifier, context);
}});
const { catalogSeed } = await import("../data/inventory/catalog.ts");
const { listedPanel, listedBattery, listedInverter, listedExtra } = await import("../lib/pricing/inventory-matches.ts");
const items = saleInventory(catalogSeed);
assert.ok(items.length && items.every(row => !("costCents" in row) && !("supplier" in row)));
const field = (label, value) => ({id:label, label, value});
const battery = [field("Battery Brand","GoodWe"), field("Battery Model No","GW8.3-BAT-D-G20")];
for (const answer of ["Yes","No"]) assert.deepEqual(productIssues(battery,items,answer,true,false),[]);
for (const answer of ["","Select Yes or No","Maybe"]) assert.ok(productIssues(battery,items,answer,true,false).length);
assert.ok(productIssues([...battery,field("Backup Protection","Yes")],items,"No",true,false).length);
const pv = [field("Panel Model No","TSM-500NEG18R.28"), field("Inverter Model No","ASW10000-S-A"), field("Racking SKU","racking-titan-tile")];
assert.deepEqual(productIssues(pv,items,"",false,true),[]);
assert.ok(productIssues([],items,"",false,true).length);
for (const label of ["Panel","Inverter","Battery","Racking"]) {
  assert.ok(productIssues([...pv,field(label+" Model No","unlisted")],items,"Yes",false,true).length);
}
assert.ok(productIssues([...pv,field("Inverter SKU","battery-goodwe-83")],items,"",false,true).length);
assert.ok(productIssues([...pv,field("Panel Brand","Talesun")],items,"",false,true).length);
assert.ok(listedPanel("Trina",500) && !listedPanel("Trina",501));
assert.ok(listedInverter("Sol Planet","10-3P") && !listedInverter("Sol Planet","11-3P"));
assert.ok(listedBattery("Pylontech",20,"8 - 1P",5,4));
assert.ok(!listedBattery("GoodWe All-in-One",16.64,"5 - 1P",8.32,2));
assert.ok(listedExtra({category:"Racking",name:"Titan Solar Tile Kit"}));
assert.ok(!listedExtra({category:"Racking",name:"Unlisted kit"}));
console.log("Passed sale inventory, signed product and Backup Protection checks.");

const catalog = saleInventory(catalogSeed, true);
const { contractSystemTypes } = await import("../lib/product-system-groups.mjs");
for (const system of contractSystemTypes) {
  const groups = proposalGroups(system);
  const selection = Object.fromEntries(groups.map(group =>
    [group.name, [catalog.find(item => group.categories.includes(item.category)).id]]));
  const products = proposalProducts(system, selection, catalog);
  assert.equal(products.length, groups.length);
  assert.ok(products.every(p => p.model === inventoryModel(p) && !("costCents" in p)));
  assert.deepEqual(proposalProducts(system, {...selection,[groups[0].name]:["unknown"]}, catalog), []);
}
const picked = {Panel:["panel-trina-440"],Inverter:["inverter-goodwe-10","inverter-fox-10"],Racking:["racking-titan-tile"]};
const models = () => proposalProducts("PV Only",picked,catalog).map(p=>p.model);
assert.deepEqual(models(),["TSM-440NEG9R.28","GW9.99K-ETA-G20","FOX-KH10-2CTs",""]);
picked.Panel = ["panel-trina-500"];
assert.equal(models()[0],"TSM-500NEG18R.28");
picked.Panel = ["inverter-goodwe-10"];
assert.deepEqual(models(),[]);
console.log("Passed proposal model changes, repeated lines and all 11 system types.");
