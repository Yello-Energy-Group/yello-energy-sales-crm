import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const data=JSON.parse(await readFile(new URL("../data/pricing/approved-battery-combo-pricing.2026-10-20.json",import.meta.url),"utf8"));
assert.equal(data.schemaVersion,1); assert.equal(data.source.spreadsheetId,"1f_QlVesQid6gYXZvVPaHjfyq_4KyjYtTSAiWFXtUlN8");
assert.equal(data.batteries.length,147); assert.equal(data.combos.length,444);
for(const row of data.batteries){assert.ok(row.brand&&row.batterySizeKwh>0&&row.inverter&&row.fullPrice>0);assert.ok(row.fullPrice>=row.repPrice&&row.repPrice>=row.minimumPrice)}
for(const row of data.combos){assert.ok(["Residential","Commercial"].includes(row.site));assert.ok(row.pvBrand&&row.systemSizeKw>0&&row.batteryBrand&&row.batterySizeKwh>0&&row.fullPrice>0);assert.ok(row.fullPrice>=row.repPrice&&row.repPrice>=row.minimumPrice)}
console.log(`Validated ${data.batteries.length} battery and ${data.combos.length} PV + battery approved price rows.`);
