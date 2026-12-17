export const support = [
  ["PV Design","design"],["Meter Pic","meter"],["Site Legend","legend"],["Strata Approval","strata"]
] as const;

export function fileIssue(data: FormData, customer: string, strata: string | null, contract: File) {
  let size = contract.size > 4194304 ? 0 : contract.size;
  const first = customer.trim().split(/\s+/)[0].toLowerCase();
  for (const [label,word] of support) {
    const file = data.get(label);
    const confirmed = data.get("verified-"+label) === "yes";
    if (!file || (file instanceof File && !file.name)) {
      if (confirmed) return "Select the file for "+label+".";
      continue;
    }
    if (!(file instanceof File) || !file.size || !confirmed || (label === "Strata Approval" && strata !== "Yes"))
      return "Check the selected file for "+label+" and confirm it matches this sale.";
    const name = file.name.toLowerCase();
    if (!first || !name.includes(first) || !name.includes(word) || !/\.(pdf|png|jpe?g)$/i.test(name))
      return "Use a PDF, JPEG or PNG named with the customer’s first name and "+word+" for "+label+".";
    size += file.size;
  }
  return size > 4194304 ? "Supporting files exceed the available 4 MiB allowance. Keep the signed original unchanged." : "";
}
