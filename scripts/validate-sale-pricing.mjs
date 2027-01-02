import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {evaluatePrice} from "../lib/pricing/discount-policy.ts";
registerHooks({resolve(specifier,context,next){
  if(specifier==="../sale-inventory") return next(specifier+".ts",context);
  return next(specifier,context);
}});
const {priceReviewFields,signedPriceInput,financeState}=await import("../lib/pricing/sale-price.ts");
const input={dealId:"test",packageId:"package",total:93000,charged:2000,included:1000,productIds:["panel-a"]};
const check=(value,grants=[])=>evaluatePrice(value,100000,90000,grants);
const boundary=check(input);
assert.equal(boundary.allowed,true);
assert.deepEqual([boundary.saleDiscount,boundary.extraDiscount,boundary.managerDiscount],[9000,1000,0]);
const below={...input,total:92999};
assert.equal(check({...below,managerDiscount:99999}).allowed,false);
const grant={...below,approvalId:"A",approvedBy:"Manager",amount:1,full:100000,floor:90000};
const accepted=check(below,[grant]);
assert.equal(accepted.allowed,true);
assert.equal(accepted.saleDiscount+accepted.extraDiscount+accepted.managerDiscount,10001);
for (const changed of [{dealId:"wrong"},{packageId:"other"},{productIds:["other"]},{total:92998},{charged:2100},{included:2000}])
  assert.equal(check({...below,...changed},[grant]).allowed,false);
assert.equal(check({...input,total:91000},[{...grant,total:91000,amount:1999}]).allowed,false);
const fields=[["Total Price","$929.99"],["Total Extras","$20"],["Extras Not Charged","$10"],["Discount Applied","$100.01"],["Manager Discount","$999"]].map(([label,value])=>({id:label,label,value}));
assert.deepEqual(signedPriceInput("test","package",["panel-a"],fields),below);
for(const label of ["Extra Discount","Extras Discount"]){
  const legacy=fields.map(f=>f.label==="Extras Not Charged"?{...f,label}:f);
  assert.deepEqual(signedPriceInput("test","package",["panel-a"],legacy),below);
  assert.deepEqual(priceReviewFields(legacy,accepted),priceReviewFields(fields,accepted));
}
const rows=priceReviewFields(fields,accepted);
assert.deepEqual(rows.map(r=>r.label),["Total Price","Total Extras","Sale Price Discount","Extras Discount","Manager Discount"]);
assert.equal(rows.at(-1).value,"$0.01");
for (const status of ["Pending","Applied","Awaiting Finance Approval"]) {
  const state=financeState("Finance",status,[]);
  assert.equal(state.approved,false);
  assert.equal(state.pending,true);
}
assert.equal(financeState("Finance","Approved",[]).approved,true);
assert.equal(financeState("Finance","Rejected",[]).approved,false);
assert.equal(financeState("Bank",undefined,[]).approved,true);
assert.equal(financeState("Bank",undefined,[{label:"OFP Pay Mode",value:"Finance"},{label:"Finance Status",value:"Pending"}]).pending,true);
const {submittedOrders}=await import("../public/work-sales/submitted-orders.js");
globalThis.localStorage={getItem:()=>JSON.stringify([{submission:{at:"2027-01-02",path:"management",repName:"Jack",dealId:"test",awaitingFinance:true,reviewSteps:[{title:"Price",items:rows}]}}])};
const [order]=submittedOrders({rep:"Jack"});
assert.equal(order.orderStatus,"Awaiting Finance Approval");
assert.equal(order.saleSubmissions[0].price["Manager Discount"],0.01);
assert.equal(submittedOrders({rep:"Other"}).length,0);
console.log("Passed Low GP boundary, manager authorisation scope, discount split and pending finance register checks.");
