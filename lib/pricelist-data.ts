export type PriceCategory = "Residential PV" | "Commercial PV";
export type Availability = "Check stock";

export type PricePackage = {
  id: string;
  category: PriceCategory;
  brand: "Talesun" | "JA Solar" | "Trina";
  panelWattage: number;
  panelCount: number;
  systemSizeKw: number;
  inverter: string;
  inverterBrand: string;
  approvedPrice: number;
  availability: Availability;
};

// Temporary review seed: approved Full GP prices from the PV Prices tab of
// ChatGPT True Expense Work. Replace with a role-safe Supabase view before launch.
export const pricePackages: PricePackage[] = [
  { id: "pv-tal-6.8-1p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 15, systemSizeKw: 6.8, inverter: "5 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 3600, availability: "Check stock" },
  { id: "pv-tal-6.8-3p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 15, systemSizeKw: 6.8, inverter: "5 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 4300, availability: "Check stock" },
  { id: "pv-tal-8.1-1p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 18, systemSizeKw: 8.1, inverter: "8 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 4700, availability: "Check stock" },
  { id: "pv-tal-8.1-3p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 18, systemSizeKw: 8.1, inverter: "8 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 5200, availability: "Check stock" },
  { id: "pv-tal-10.4-1p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 23, systemSizeKw: 10.4, inverter: "10 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 5600, availability: "Check stock" },
  { id: "pv-tal-10.4-3p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 23, systemSizeKw: 10.4, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 6200, availability: "Check stock" },
  { id: "pv-tal-13.5-1p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 30, systemSizeKw: 13.5, inverter: "10 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 8000, availability: "Check stock" },
  { id: "pv-tal-13.5-3p", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 30, systemSizeKw: 13.5, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 7600, availability: "Check stock" },
  { id: "pv-tal-15.3", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 34, systemSizeKw: 15.3, inverter: "15 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 9100, availability: "Check stock" },
  { id: "pv-tal-20.3", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 45, systemSizeKw: 20.3, inverter: "20 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 12300, availability: "Check stock" },
  { id: "pv-tal-25.2", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 56, systemSizeKw: 25.2, inverter: "25 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 15100, availability: "Check stock" },
  { id: "pv-tal-30.2", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 67, systemSizeKw: 30.2, inverter: "30 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 19100, availability: "Check stock" },
  { id: "pv-tal-35.1", category: "Residential PV", brand: "Talesun", panelWattage: 450, panelCount: 78, systemSizeKw: 35.1, inverter: "30 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 21600, availability: "Check stock" },
  { id: "pv-ja-6.7-1p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 14, systemSizeKw: 6.7, inverter: "5 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 3900, availability: "Check stock" },
  { id: "pv-ja-6.7-3p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 14, systemSizeKw: 6.7, inverter: "5 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 4500, availability: "Check stock" },
  { id: "pv-ja-8.1-1p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 17, systemSizeKw: 8.1, inverter: "8 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 5100, availability: "Check stock" },
  { id: "pv-ja-8.1-3p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 17, systemSizeKw: 8.1, inverter: "8 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 5500, availability: "Check stock" },
  { id: "pv-ja-10.5-1p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 22, systemSizeKw: 10.5, inverter: "10 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 6100, availability: "Check stock" },
  { id: "pv-ja-10.5-3p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 22, systemSizeKw: 10.5, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 6600, availability: "Check stock" },
  { id: "pv-ja-13.3-1p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 28, systemSizeKw: 13.3, inverter: "10 kW · 1 phase", inverterBrand: "Solplanet", approvedPrice: 8800, availability: "Check stock" },
  { id: "pv-ja-13.3-3p", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 28, systemSizeKw: 13.3, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 8300, availability: "Check stock" },
  { id: "pv-ja-15.2", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 32, systemSizeKw: 15.2, inverter: "15 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 9100, availability: "Check stock" },
  { id: "pv-ja-20.4", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 43, systemSizeKw: 20.4, inverter: "20 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 12600, availability: "Check stock" },
  { id: "pv-ja-25.2", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 53, systemSizeKw: 25.2, inverter: "25 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 15700, availability: "Check stock" },
  { id: "pv-ja-30.4", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 64, systemSizeKw: 30.4, inverter: "30 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 19600, availability: "Check stock" },
  { id: "pv-ja-35.6", category: "Residential PV", brand: "JA Solar", panelWattage: 475, panelCount: 75, systemSizeKw: 35.6, inverter: "30 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 23500, availability: "Check stock" },
  { id: "pv-trina-10", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 20, systemSizeKw: 10, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 8100, availability: "Check stock" },
  { id: "pv-trina-13", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 26, systemSizeKw: 13, inverter: "10 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 10300, availability: "Check stock" },
  { id: "pv-trina-15", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 30, systemSizeKw: 15, inverter: "15 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 12000, availability: "Check stock" },
  { id: "pv-trina-20", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 40, systemSizeKw: 20, inverter: "20 kW · 3 phase", inverterBrand: "Solplanet", approvedPrice: 15700, availability: "Check stock" },
  { id: "pv-trina-25", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 50, systemSizeKw: 25, inverter: "25 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 19500, availability: "Check stock" },
  { id: "pv-trina-30", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 60, systemSizeKw: 30, inverter: "30 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 23300, availability: "Check stock" },
  { id: "pv-trina-40", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 80, systemSizeKw: 40, inverter: "50 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 30400, availability: "Check stock" },
  { id: "pv-trina-50", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 100, systemSizeKw: 50, inverter: "50 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 38500, availability: "Check stock" },
  { id: "pv-trina-60", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 120, systemSizeKw: 60, inverter: "50 kW · 3 phase", inverterBrand: "SAJ", approvedPrice: 43800, availability: "Check stock" },
  { id: "pv-trina-70", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 140, systemSizeKw: 70, inverter: "80 kW · 3 phase", inverterBrand: "Solis", approvedPrice: 52700, availability: "Check stock" },
  { id: "pv-trina-80", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 160, systemSizeKw: 80, inverter: "80 kW · 3 phase", inverterBrand: "Solis", approvedPrice: 61500, availability: "Check stock" },
  { id: "pv-trina-90", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 180, systemSizeKw: 90, inverter: "100 kW · 3 phase", inverterBrand: "GoodWe", approvedPrice: 67300, availability: "Check stock" },
  { id: "pv-trina-100", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 200, systemSizeKw: 100, inverter: "100 kW · 3 phase", inverterBrand: "GoodWe", approvedPrice: 75600, availability: "Check stock" },
  { id: "pv-trina-110", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 220, systemSizeKw: 110, inverter: "100 kW · 3 phase", inverterBrand: "GoodWe", approvedPrice: 84500, availability: "Check stock" },
  { id: "pv-trina-130", category: "Commercial PV", brand: "Trina", panelWattage: 500, panelCount: 260, systemSizeKw: 130, inverter: "125 kW · 3 phase", inverterBrand: "GoodWe", approvedPrice: 98100, availability: "Check stock" }
];

export const currency = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

