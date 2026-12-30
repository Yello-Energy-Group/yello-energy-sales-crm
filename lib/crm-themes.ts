export const crmThemes = [
  { id: "projects", label: "Vitality", primary: "#853600", deep: "#64250e", bright: "#ff7200", canvas: "#fff0e4" },
  { id: "company", label: "Abundance", primary: "#554000", deep: "#2d2200", bright: "#ffd000", canvas: "#fffae0" },
  { id: "systems", label: "Stillness", primary: "#004856", deep: "#003541", bright: "#39f5ff", canvas: "#e7feff" },
  { id: "admin", label: "Clarity", primary: "#17388c", deep: "#112863", bright: "#77a6ff", canvas: "#eff4ff" },
  { id: "accounts", label: "Grounding", primary: "#075039", deep: "#053c2b", bright: "#78ff9c", canvas: "#effff3" },
  { id: "navy", label: "Devotion", primary: "#193d81", deep: "#091b42", bright: "#95baff", canvas: "#f0f4fc" },
  { id: "rich-red", label: "Courage", primary: "#d40018", deep: "#a30013", bright: "#ff726a", canvas: "#fff3f2" },
  { id: "graphite", label: "Balance", primary: "#495765", deep: "#293541", bright: "#b7c3cf", canvas: "#f1f4f6" },
  { id: "ocean", label: "Wisdom", primary: "#184e76", deep: "#102a49", bright: "#91b9d5", canvas: "#eff4f8" },
  { id: "plum", label: "Intuition", primary: "#624765", deep: "#362b42", bright: "#c2abca", canvas: "#f6f1f6" },
  { id: "flow", label: "Flow", primary: "#11688b", deep: "#093b54", bright: "#a2def4", canvas: "#edf7fb" },
] as const;

export type CrmTheme = typeof crmThemes[number];

export function savedCrmTheme(id: unknown) {
  const replacements: Record<string, string> = { yello: "company", indigo: "admin", rose: "plum", "original-orange": "navy" };
  if (typeof id !== "string") return undefined;
  return crmThemes.find(theme => theme.id === (replacements[id] ?? id));
}
