import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { calculateBatteryStc, calculateBess2PlanningEstimate, calculateBess4PlanningEstimate, calculateBess4Prc, calculatePvStc, selectCabinetInverterForFullPrc } from "../lib/rebate-calculations.mjs";

const pv=calculatePvStc({installationDate:"2026-09-23",postcode:2000,capacityKw:6.6});
assert.deepEqual({zone:pv.zone,rating:pv.rating,deemingYears:pv.deemingYears,certificates:pv.certificates},{zone:3,rating:1.382,deemingYears:5,certificates:45});
assert.equal(pv.proceeds,1890);

const battery=calculateBatteryStc({installationDate:"2026-09-23",nominalKwh:30,usableKwh:27});
assert.equal(battery.factor,6.8);
assert.equal(battery.weightedKwh,21.8);
assert.equal(battery.certificates,148);
assert.equal(calculateBatteryStc({installationDate:"2026-09-23",nominalKwh:30,usableKwh:27,assignedTo:"Supplier"}).retainedProceeds,0);

const allChecks={nswNetworkConfirmed:true,businessSite:true,notDataCentre:true,noPriorBess45:true,approvedBattery:true,internetControl:true,warranty:true,behindMeter:true,approvedInstaller:true,licensedPerson:true,planningApproval:true,networkApproval:true,factSheet:true,acpAccredited:true,capacityHolder:true,lawfulActivity:true,noProhibitedActivity:true};
const prc=calculateBess4Prc({implementationDate:"2026-10-15",network:"Endeavour Energy",usableKwh:96,inverterKw:20,newPv:false,newPvKw:0,customerPaymentExGst:5000,rate:2,fees:0,...allChecks});
assert.equal(prc.status,"estimate"); assert.equal(prc.certificates,2912); assert.equal(prc.proceeds,5824);
const blocked=calculateBess4Prc({implementationDate:"2026-10-15",network:"Endeavour Energy",usableKwh:96,inverterKw:20,newPv:false,newPvKw:0,customerPaymentExGst:4999,...allChecks});
assert.equal(blocked.status,"blocked"); assert.equal(blocked.certificates,null);

const bess2Plan=calculateBess2PlanningEstimate({nominalKwh:30,inverterKw:10,network:"Endeavour Energy"});
assert.equal(bess2Plan.status,"planning-estimate"); assert.equal(bess2Plan.estimatedUsableKwh,27); assert.equal(bess2Plan.certificates,599); assert.equal(bess2Plan.proceeds,1198);
const bess4Plan=calculateBess4PlanningEstimate({implementationDate:"2026-10-20",nominalKwh:96,inverterKw:20,newPv:true,newPvKw:25,network:"Endeavour Energy"});
assert.equal(bess4Plan.status,"planning-estimate"); assert.equal(bess4Plan.estimatedUsableKwh,86.4); assert.equal(bess4Plan.certificates,4347); assert.equal(bess4Plan.proceeds,8694);

const cabinetSizing=selectCabinetInverterForFullPrc(100,[30,50,80,100]);
assert.deepEqual({usableKwh:cabinetSizing.usableKwh,minimumInverterKw:cabinetSizing.minimumInverterKw,selectedInverterKw:cabinetSizing.selectedInverterKw},{usableKwh:90,minimumInverterKw:22.5,selectedInverterKw:30});
assert.equal(selectCabinetInverterForFullPrc(100,[20,25,30,40,50]).selectedInverterKw,25);
assert.equal(selectCabinetInverterForFullPrc(200,[30,40]).selectedInverterKw,null);

for(const page of ["../app/stc-calculator/page.tsx","../app/prc-calculator/page.tsx","../app/quick-price/page.tsx","../app/price-match/page.tsx","../app/gp-protection/gp-protection-calculator.tsx"]){const source=await readFile(new URL(page,import.meta.url),"utf8");assert.match(source,/CalculatorShell/)}
const stcPage=await readFile(new URL("../app/stc-calculator/page.tsx",import.meta.url),"utf8");
assert.match(stcPage,/PV \+ Battery STCs/);
assert.match(stcPage,/totalCertificates:pv\.certificates\+battery\.certificates/);
assert.match(stcPage,/STC planning rate · preset/);
assert.match(stcPage,/readOnly aria-readonly="true"/);
const prcPage=await readFile(new URL("../app/prc-calculator/page.tsx",import.meta.url),"utf8");
for(const label of ["BESS1 — Battery installation","BESS2 — VPP onboarding","BESS3 — Apartment battery","BESS4 — Small and medium business","BESS5 — Commercial and industrial"]) assert.match(prcPage,new RegExp(label));
assert.match(prcPage,/Coming Soon/); assert.match(prcPage,/activity === "bess2" \|\| activity === "bess4"/);
const financePage=await readFile(new URL("../app/finance-calculator/finance-calculator.tsx",import.meta.url),"utf8");
for(const label of ["Energy Ease Finance","Brighte Finance","Plenti Finance","NSW Interest-Free","Finance Approval Criteria","Plenti","Brighte","Energy Ease","NSW Interest Free"]) assert.match(financePage,new RegExp(label));
assert.match(financePage,/Awaiting approved criteria/);
assert.match(financePage,/No estimate will be generated from guessed inputs/);
for(const providerId of ["energy-ease","brighte","plenti","nsw"]) assert.match(financePage,new RegExp(`id:\"${providerId}\"`));
assert.match(financePage,/href={`\/finance-calculator\?section=vendors&provider=\$\{p\.id\}`}/);
const calculatorShell=await readFile(new URL("../components/calculator-shell.tsx",import.meta.url),"utf8");
assert.match(calculatorShell,/href="\/finance-calculator\?section=vendors&provider=plenti"/);
assert.match(calculatorShell,/href="\/finance-calculator\?section=criteria"/);
console.log("Rebate and protected calculator validation passed.");
