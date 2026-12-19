export const support = [
  ["PV Design","design"],["Meter Pic","meter"],["Site Legend","legend"],["Strata Approval","strata"]
] as const;

const staffSupport = [...support, ["Electricity Bill","bill"], ["Battery Location","battery"],
  ["Identification","identification"]] as const;

export const supportFor = (staffEvidence?: boolean) => staffEvidence === true ? staffSupport : support;

export function fileIssue(data: FormData, customer: string, strata: string | null, contract: File, staffEvidence?: boolean) {
  let size = contract.size > 4194304 ? 0 : contract.size;
  const first = customer.trim().split(/\s+/)[0].toLowerCase();
  for (const [label,word] of supportFor(staffEvidence)) {
    const file = data.get(label);
    const confirmed = data.get("verified-"+label) === "yes";
    if (file===null || (file instanceof File && !file.name && !file.size)) {
      if (confirmed) return "Select the file for "+label+".";
      continue;
    }
    if (!(file instanceof File) || !file.size || !confirmed || (label === "Strata Approval" && strata !== "Yes"))
      return "Check the selected file for "+label+" and confirm it matches this sale.";
    const name = file.name.toLowerCase();
    const keyword = name.includes(word) || (label==="Identification" && /(^|[^\p{L}\p{N}])id([^\p{L}\p{N}]|$)/u.test(name));
    if (!first || !name.includes(first) || !keyword || !/\.(pdf|png|jpe?g)$/i.test(name) ||
        [...file.name].length>240 || /[\x00-\x1f\x7f/\\]/.test(file.name))
      return "Use a PDF, JPEG or PNG named with the customer’s first name and "+
        (label==="Identification"?"identification or a separate ID":word)+" for "+label+".";
    size += file.size;
  }
  return size > 4194304 ? "Supporting files exceed the available 4 MiB allowance. Keep the signed original unchanged." : "";
}
