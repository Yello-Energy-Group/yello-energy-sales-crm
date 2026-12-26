export const crmThemes = [
  { id: "projects", label: "Vitality", primary: "#a9420b", deep: "#64250e", bright: "#ffc58c", canvas: "#faf4ef" },
  { id: "systems", label: "Stillness", primary: "#08646d", deep: "#07383e", bright: "#87e1dc", canvas: "#edf7f6" },
  { id: "admin", label: "Clarity", primary: "#245691", deep: "#172f52", bright: "#a5c9f7", canvas: "#eff5fb" },
  { id: "company", label: "Abundance", primary: "#77530b", deep: "#473207", bright: "#ffdc75", canvas: "#fbf6e7" },
  { id: "accounts", label: "Grounding", primary: "#236544", deep: "#123c29", bright: "#a5e1b6", canvas: "#eef7ee" },
  { id: "plum", label: "Intuition", primary: "#70406e", deep: "#432540", bright: "#e2b2df", canvas: "#f7eff7" },
  { id: "indigo", label: "Wisdom", primary: "#4b4e9d", deep: "#2e315f", bright: "#bec2ff", canvas: "#f2f1fb" },
  { id: "rose", label: "Compassion", primary: "#943e63", deep: "#582039", bright: "#ffc2da", canvas: "#fbf0f4" },
  { id: "ocean", label: "Flow", primary: "#11688b", deep: "#093b54", bright: "#a2def4", canvas: "#edf7fb" },
  { id: "graphite", label: "Balance", primary: "#4d5864", deep: "#252e38", bright: "#c7d2df", canvas: "#f1f3f5" },
  { id: "original-orange", label: "Awakening", primary: "#a63d00", deep: "#6c2607", bright: "#ffad56", canvas: "#fff4e6" },
  { id: "rich-red", label: "Courage", primary: "#db363a", deep: "#ad2925", bright: "#ffc4b8", canvas: "#fff4f2" },
] as const;

export type CrmTheme = typeof crmThemes[number];

export const crmSectionLabels = {
  central: "Central View",
  sales: "Sales Matrix",
  price: "Price Matrix",
  control: "Control Matrix",
  knowledge: "Knowledge Matrix",
} as const;

export type CrmSection = keyof typeof crmSectionLabels;
