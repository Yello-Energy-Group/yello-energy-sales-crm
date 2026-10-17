export type SiteFileKind = "bill" | "meter";

function compact(value: string) {
  return value.toLocaleLowerCase("en-AU").normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

export function siteFileKind(clientName: string, fileName: string): SiteFileKind | null {
  const clientKey = compact(clientName);
  const fileKey = compact(fileName.replace(/\.[^.]+$/, ""));
  if (!clientKey || !fileKey.includes(clientKey)) return null;
  if (fileKey.includes("bill")) return "bill";
  if (fileKey.includes("meter")) return "meter";
  return null;
}

export function siteFileNamingExample(clientName: string) {
  const safeName = clientName.trim() || "Client Name";
  return `${safeName} bill.pdf or ${safeName} meter.jpg`;
}
