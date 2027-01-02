export function isBlank(value: string) {
  return /^(?:|—|-|(?:optional\s*·\s*)?not (?:yet issued|given|recorded|supplied|selected|provided)|select position|select yes or no|awaiting(?: signed contract)?|no instructions recorded|missing from the signed order.*)$/i.test(value.trim());
}

const required = new Set([
  "client-type", "client-legal-name", "client-phone", "client-location", "client-suburb", "client-postcode"
]);
const commercial = new Set(["client-business", "client-position", "client-abn"]);

export function missingClientFields<T extends {id:string; value:string}>(fields:T[]) {
  const type = fields.find(field => field.id === "client-type")?.value;
  return fields.filter(field => (required.has(field.id) || (type === "Commercial" && commercial.has(field.id))) && isBlank(field.value));
}

export function missingGridFields<T extends {id:string; value:string}>(
  fields:T[], newConnection:boolean, nmiNotIssued:boolean, invalidNmi:boolean
) {
  return fields.filter(({id,value}) => {
    if (id === "grid-provider-check") return isBlank(value);
    if (id === "grid-retailer") return !newConnection && isBlank(value);
    if (id === "grid-nmi-check") return invalidNmi || (isBlank(value) && !(newConnection && nmiNotIssued));
    return false;
  });
}

export function missingProjectFields<T extends {id:string; value:string}>(fields:T[], visitDone:boolean) {
  return fields.filter(({id,value}) => {
    if (id === "site-remote" || (id === "site-visit-notes" && !visitDone)) return false;
    if (["site-strata","site-complex","product-backup-protection"].includes(id)) return !["Yes","No"].includes(value);
    return isBlank(value);
  });
}
