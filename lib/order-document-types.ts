export const documentTypeRules = [
  { label: "PV Design", keywords: ["design"], required: true },
  { label: "Single Line Diagram (SLD)", keywords: ["single line diagram", "sld"], required: false },
  { label: "Voltage Rise Calculation (VRC)", keywords: ["voltage rise calculation", "vrc"], required: false },
  { label: "Meter Pic", keywords: ["meter"], required: true },
  { label: "Site Legend", keywords: ["legend"], required: true },
  { label: "Signed Contract", keywords: ["contract"], required: true },
  { label: "Electricity Bill", keywords: ["bill"], required: false },
  { label: "Build Plan", keywords: ["build plan", "house plan", "plans"], required: false },
  { label: "Battery Location", keywords: ["battery"], required: false },
  { label: "Identification", keywords: ["identification", "id"], required: false },
  { label: "Strata Approval", keywords: ["strata"], required: false },
  { label: "Landlord Approval", keywords: ["landlord"], required: false },
  { label: "Interval Data", keywords: ["interval"], required: false },
  { label: "Other", keywords: ["other"], required: false },
] as const;
export type DocumentType = typeof documentTypeRules[number]["label"];

export const dealFileKey = (dealId: string) => "deal:" + dealId;

export function orderDocumentRequirements(flags: {
  pvSold: boolean;
  commercial: boolean;
  complex: boolean;
  strataManaged: boolean;
}) {
  const blockingTypes: DocumentType[] = documentTypeRules
    .filter(type => type.required && (type.label !== "PV Design" || flags.pvSold))
    .map(type => type.label);
  if (flags.complex) blockingTypes.push("Single Line Diagram (SLD)", "Voltage Rise Calculation (VRC)");
  if (flags.commercial) blockingTypes.push("Landlord Approval");

  const requiredDocumentTypes = [...blockingTypes];
  if (flags.strataManaged) requiredDocumentTypes.push("Strata Approval");
  return { blockingTypes, requiredDocumentTypes };
}
