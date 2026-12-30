export const crmThemes = [
  { id: "projects", label: "Projects Orange", primary: "#853600", deep: "#64250e", bright: "#ff7200", canvas: "#fff0e4" },
  { id: "company", label: "Company Yellow", primary: "#554000", deep: "#2d2200", bright: "#ffd000", canvas: "#fffae0" },
  { id: "systems", label: "Systems Teal", primary: "#004856", deep: "#003541", bright: "#39f5ff", canvas: "#e7feff" },
  { id: "admin", label: "Admin Blue", primary: "#17388c", deep: "#112863", bright: "#77a6ff", canvas: "#eff4ff" },
  { id: "accounts", label: "Accounts Green", primary: "#075039", deep: "#053c2b", bright: "#78ff9c", canvas: "#effff3" },
  { id: "original-orange", label: "Job Schedule Orange", primary: "#853600", deep: "#301400", bright: "#ff7200", canvas: "#fff3e6" },
  { id: "rich-red", label: "Schedule Red", primary: "#921f36", deep: "#661626", bright: "#ebafba", canvas: "#fff1f3" },
  { id: "graphite", label: "Brushed Titanium", primary: "#495765", deep: "#293541", bright: "#b7c3cf", canvas: "#f1f4f6" },
  { id: "ocean", label: "Midnight Sapphire", primary: "#184e76", deep: "#102a49", bright: "#91b9d5", canvas: "#eff4f8" },
  { id: "plum", label: "Smoked Amethyst", primary: "#624765", deep: "#362b42", bright: "#c2abca", canvas: "#f6f1f6" },
] as const;

export type CrmTheme = typeof crmThemes[number];

export function savedCrmTheme(id: unknown) {
  const replacements: Record<string, string> = { yello: "company", indigo: "admin", rose: "plum" };
  if (typeof id !== "string") return undefined;
  return crmThemes.find(theme => theme.id === (replacements[id] ?? id));
}
