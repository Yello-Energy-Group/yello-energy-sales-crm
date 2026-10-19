"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import pvPriceSource from "@/data/pricing/pv-prices.2026-10-15.json";
import pvOptionsSource from "@/data/pricing/pv-options.2026-10-15.json";
import { calculateDirectCostBreakdown, calculateNearestResidentialPvMaterialCost, calculateReservedStock, calculateStockInHand, reviewInventoryPriceChange, toCents } from "@/lib/inventory-costs.mjs";
import styles from "./inventory.module.css";

type WorkspaceTab = "inventory" | "extras-addons" | "sale-check" | "stock-levels";
type ExtraAddOnType = "Add-on" | "Extra";
type ExtraAddOnRecord = { id: string; type: ExtraAddOnType; category: string; item: string; detail: string; appliesTo: string; unit: string; approvedValueCents: number | null };
type CostCategory = "Panels" | "Hybrid Inverters" | "Grid Inverters" | "Batteries" | "Cabinets" | "EV Chargers" | "Gateways" | "Smart Meters" | "Racking" | "Electricals" | "Roofing Material";
type CostGroup = "Supplier Stock" | "Other Material Cost";
type TimelineEntry = { date: string; label: string; detail: string; actor: string };
type CostProduct = { id: string; category: CostCategory; costGroup: CostGroup; product: string; specification: string; supplier: string; costCents: number | null; actualStock: number | null; introduced: string; lastChanged: string; timeline: TimelineEntry[] };
type SaleMaterialLine = { productId: string; quantity: number };
type SubmittedSale = { saleId: string; client: string; siteType: "Residential" | "Commercial"; systemType: string; pvSystemSizeKw: number | null; submitted: string; rep: string; reservationStatus: "Reserved" | "Released"; costStatus: "Estimated" | "Accurate"; lines: SaleMaterialLine[] };

const listed = (input: Omit<CostProduct, "timeline" | "actualStock">): CostProduct => ({
  ...input,
  actualStock: null,
  timeline: [{ date: input.introduced, label: input.costCents === null ? "Listed" : "Introduced", detail: input.costCents === null ? "Listed in the controlled source; approved cost is still required." : "Cost imported from the controlled Inventory source.", actor: "System" }],
});

const seed: CostProduct[] = [
  listed({ id: "panel-ae-440", category: "Panels", costGroup: "Supplier Stock", product: "AE SOLAR · AES-AE440CMD", specification: "440 W", supplier: "OSW", costCents: 9900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "panel-trina-440", category: "Panels", costGroup: "Supplier Stock", product: "TRINA · TSM-440NEG9R.28", specification: "440 W", supplier: "OSW + Achievers", costCents: 8310, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "panel-talesun-450", category: "Panels", costGroup: "Supplier Stock", product: "TALESUN · TM3G48M-450", specification: "450 W", supplier: "Yello Energy", costCents: 7875, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "panel-trina-500", category: "Panels", costGroup: "Supplier Stock", product: "TRINA · TSM-500NEG18R.28", specification: "500 W", supplier: "OSW", costCents: 8500, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "inverter-goodwe-10", category: "Hybrid Inverters", costGroup: "Supplier Stock", product: "GOODWE · GW9.99K-ETA-G20", specification: "10 kW · 3 Phase", supplier: "OSW", costCents: 187600, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "inverter-fox-10", category: "Hybrid Inverters", costGroup: "Supplier Stock", product: "FOXESS · FOX-KH10-2CTs", specification: "10 kW · 1 Phase", supplier: "OSW", costCents: 172900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "grid-solplanet-10", category: "Grid Inverters", costGroup: "Supplier Stock", product: "SOLPLANET · ASW10000-S-A", specification: "10 kW · 1 Phase", supplier: "OSW", costCents: 74000, introduced: "19 Oct 2026", lastChanged: "19 Oct 2026" }),
  listed({ id: "battery-goodwe-83", category: "Batteries", costGroup: "Supplier Stock", product: "GOODWE · GW8.3-BAT-D-G20", specification: "8.3 kWh unit", supplier: "OSW", costCents: 185000, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "battery-sigen-8", category: "Batteries", costGroup: "Supplier Stock", product: "SIGENERGY · Battery 8.0", specification: "8.0 kWh", supplier: "Energy Spurt", costCents: 209900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "cabinet-goodwe-60", category: "Cabinets", costGroup: "Supplier Stock", product: "GOODWE · GW60-ESA-ACPN-G10", specification: "60 kWh", supplier: "OSW", costCents: 1750000, introduced: "10 Oct 2026", lastChanged: "10 Oct 2026" }),
  listed({ id: "cabinet-kstar-80", category: "Cabinets", costGroup: "Supplier Stock", product: "KSTAR · BC80DE2A", specification: "80.38 kWh", supplier: "OSW", costCents: 2280000, introduced: "10 Oct 2026", lastChanged: "10 Oct 2026" }),
  listed({ id: "ev-goodwe-22", category: "EV Chargers", costGroup: "Supplier Stock", product: "GOODWE · GW22K-HCA-20", specification: "22 kW · 3 Phase", supplier: "OSW", costCents: 97000, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "ev-sigen-22", category: "EV Chargers", costGroup: "Supplier Stock", product: "SIGENERGY · EVAC 22", specification: "22 kW · 3 Phase", supplier: "Energy Spurt", costCents: 108900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "gateway-sigen-sp", category: "Gateways", costGroup: "Supplier Stock", product: "SIGENERGY · Gateway Home SP AU Pro", specification: "1 Phase", supplier: "OSW", costCents: 69500, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "gateway-sigen-tp", category: "Gateways", costGroup: "Supplier Stock", product: "SIGENERGY · Gateway Home TP AU Pro", specification: "3 Phase", supplier: "OSW", costCents: 85900, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "smart-meter", category: "Smart Meters", costGroup: "Supplier Stock", product: "Smart Meter", specification: "Model pending", supplier: "Not recorded", costCents: null, introduced: "Not recorded", lastChanged: "—" }),
  listed({ id: "racking-titan-tile", category: "Racking", costGroup: "Supplier Stock", product: "Titan Solar Tile Kit", specification: "8 panel kit", supplier: "OSW", costCents: 9300, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "racking-titan-rail", category: "Racking", costGroup: "Supplier Stock", product: "Titan Solar Rail", specification: "4.7 metre", supplier: "OSW", costCents: 2400, introduced: "16 Sep 2026", lastChanged: "16 Sep 2026" }),
  listed({ id: "electrical-pv-label", category: "Electricals", costGroup: "Other Material Cost", product: "PV Label Kit", specification: "Cost pending", supplier: "Not recorded", costCents: null, introduced: "Not recorded", lastChanged: "—" }),
  listed({ id: "electrical-mcb-32", category: "Electricals", costGroup: "Other Material Cost", product: "MCB 1 Pole 32 Amp", specification: "32 A", supplier: "Not recorded", costCents: null, introduced: "Not recorded", lastChanged: "—" }),
  listed({ id: "roofing-decktite-metal", category: "Roofing Material", costGroup: "Other Material Cost", product: "Decktite Metal Roof", specification: "Cost pending", supplier: "Not recorded", costCents: null, introduced: "Not recorded", lastChanged: "—" }),
  listed({ id: "roofing-silicone", category: "Roofing Material", costGroup: "Other Material Cost", product: "Roof Silicone", specification: "Cost pending", supplier: "Not recorded", costCents: null, introduced: "Not recorded", lastChanged: "—" }),
];

type SourceExtra = [CostCategory, string, string, string, number | null, string?];
const sourceExtras: SourceExtra[] = [
  ["Panels", "JA SOLAR · JAM54D40-475", "475 W", "OSW", 9453],
  ["Panels", "DMEGC · DM475G12RTG48HBB-L", "475 W", "OSW", 10450],
  ["Panels", "JINKO · JKM475N-48QL6-DB", "475 W", "OSW", 12350],
  ["Hybrid Inverters", "FOXESS · H1-5.0-E-G2", "5 kW · 1 Phase", "OSW", 102900],
  ["Hybrid Inverters", "FOXESS · KH8-2CTs", "8 kW · 1 Phase", "OSW", 162900],
  ["Hybrid Inverters", "FOXESS · H3-5.0-Smart", "5 kW · 3 Phase", "OSW", 157900],
  ["Hybrid Inverters", "FOXESS · H3-10.0-Smart", "10 kW · 3 Phase", "OSW", 174900],
  ["Hybrid Inverters", "FOXESS · H3-15.0-Smart", "15 kW · 3 Phase", "OSW", 179900],
  ["Hybrid Inverters", "FOXESS · H3 PRO-15.0", "15 kW · 3 Phase", "OSW", 289900],
  ["Hybrid Inverters", "FOXESS · H3 PRO-20.0", "20 kW · 3 Phase", "OSW", 419900],
  ["Hybrid Inverters", "FOXESS · H3 PRO-25.0", "25 kW · 3 Phase", "OSW", 449900],
  ["Hybrid Inverters", "FOXESS · H3 PRO-29.9", "30 kW · 3 Phase", "OSW", 515900],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-50.0", "50 kW · 3 Phase", "OSW", 533000],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-60.0", "60 kW · 3 Phase", "OSW", 572000],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-75.0", "75 kW · 3 Phase", "OSW", 617000],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-80.0", "80 kW · 3 Phase", "OSW", 661000],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-100.0", "100 kW · 3 Phase", "OSW", 693000],
  ["Hybrid Inverters", "FOXESS · H3 PLUS-125.0", "125 kW · 3 Phase", "OSW", 759000],
  ["Hybrid Inverters", "FOXESS · PQ1-10.0", "10 kW · 1 Phase", "User supplied", 181500],
  ["Hybrid Inverters", "FOXESS · PQ3-10.0-L-M", "10 kW · 3 Phase", "User supplied", 185900],
  ["Hybrid Inverters", "FOXESS · PQ3-15.0-M", "15 kW · 3 Phase", "User supplied", 188100],
  ["Hybrid Inverters", "GOODWE · GW5K-EHA-G20", "5 kW · 1 Phase", "OSW", 119300],
  ["Hybrid Inverters", "GOODWE · GW9.999K-EHA-G20", "10 kW · 1 Phase", "OSW", 178500],
  ["Hybrid Inverters", "GOODWE · GW5K-ETA-G20", "5 kW · 3 Phase", "OSW", 179500],
  ["Hybrid Inverters", "GOODWE · GW15K-ETA-G20", "15 kW · 3 Phase", "OSW", 187600],
  ["Hybrid Inverters", "GOODWE · GW20K-ETA-G20", "20 kW · 3 Phase", "OSW", 195100],
  ["Hybrid Inverters", "GOODWE · GW25K-ETA-G20", "25 kW · 3 Phase", "OSW", 206600],
  ["Hybrid Inverters", "GOODWE · GW29.9K-ETA-G20", "30 kW · 3 Phase", "OSW", 221000],
  ["Hybrid Inverters", "GOODWE · GW20K-ET", "20 kW · 3 Phase", "OSW", 349400, "10 Oct 2026"],
  ["Hybrid Inverters", "GOODWE · GW25K-ET", "25 kW · 3 Phase", "OSW", 391900, "10 Oct 2026"],
  ["Hybrid Inverters", "GOODWE · GW30K-ET", "30 kW · 3 Phase", "OSW", 376700, "10 Oct 2026"],
  ["Hybrid Inverters", "GOODWE · GW50K-ET-10", "50 kW · 3 Phase", "OSW", 503400, "10 Oct 2026"],
  ["Hybrid Inverters", "GOODWE · GW80K-ET-10", "80 kW · 3 Phase", "OSW", 606900, "10 Oct 2026"],
  ["Hybrid Inverters", "GOODWE · GW100K-ET-10", "100 kW · 3 Phase", "OSW", 640200, "10 Oct 2026"],
  ["Hybrid Inverters", "SIGENERGY · EC 5.0 SP", "5 kW · 1 Phase", "Energy Spurt", 134300],
  ["Hybrid Inverters", "SIGENERGY · EC 8.0 SP", "8 kW · 1 Phase", "Energy Spurt", 248200],
  ["Hybrid Inverters", "SIGENERGY · EC 10.0 SP", "10 kW · 1 Phase", "Energy Spurt", 267500],
  ["Hybrid Inverters", "SIGENERGY · EC 5.0 TP", "5 kW · 3 Phase", "Energy Spurt", 230000],
  ["Hybrid Inverters", "SIGENERGY · EC 10.0 TP", "10 kW · 3 Phase", "Energy Spurt", 266300],
  ["Hybrid Inverters", "SIGENERGY · EC 15.0 TP", "15 kW · 3 Phase", "Energy Spurt", 351100],
  ["Hybrid Inverters", "SIGENERGY · EC 20.0 TP", "20 kW · 3 Phase", "Energy Spurt", 400700],
  ["Hybrid Inverters", "SIGENERGY · EC 25.0 TP", "25 kW · 3 Phase", "Energy Spurt", 460000],
  ["Hybrid Inverters", "SIGENERGY · EC 30.0 TP", "30 kW · 3 Phase", "Energy Spurt", 506060],
  ["Hybrid Inverters", "PYLONTECH · FH3X-8K-HY-1P", "8 kW · 1 Phase", "Achievers", 169900],
  ["Hybrid Inverters", "PYLONTECH · FH3X-10K-HY-3P", "10 kW · 3 Phase", "Achievers", 200000],
  ["Hybrid Inverters", "PYLONTECH · FH3X-15K-HY-3P", "15 kW · 3 Phase", "Achievers", 220000],
  ["Hybrid Inverters", "KSTAR · KAC20DP2", "20 kW · 3 Phase", "OSW", 339300],
  ["Hybrid Inverters", "KSTAR · KAC25DP2", "25 kW · 3 Phase", "OSW", 344300],
  ["Hybrid Inverters", "KSTAR · KAC30DP2", "30 kW · 3 Phase", "OSW", 349300],
  ["Hybrid Inverters", "KSTAR · KAC40DP2", "40 kW · 3 Phase", "OSW", 359300],
  ["Hybrid Inverters", "KSTAR · KAC50DP2", "50 kW · 3 Phase", "OSW", 369300],
  ["Grid Inverters", "SOLPLANET · ASW5000-S-G2", "5 kW · 1 Phase", "OSW", 44000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW8000-S-A", "8 kW · 1 Phase", "OSW", 61000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW5K-LT-G2-A", "5 kW · 3 Phase", "OSW", 70000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW8K-LT-G2-A", "8 kW · 3 Phase", "OSW", 95000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW10K-LT-G2-A", "10 kW · 3 Phase", "OSW", 110000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW15K-LT-G2-A", "15 kW · 3 Phase", "OSW", 110000, "19 Oct 2026"],
  ["Grid Inverters", "SOLPLANET · ASW20K-LT-G2-A", "20 kW · 3 Phase", "OSW", 120000, "19 Oct 2026"],
  ["Grid Inverters", "SUNGROW · SG30CX-P2", "30 kW · 3 Phase", "OSW", 325000, "11 Oct 2026"],
  ["Grid Inverters", "SUNGROW · SG50CX-P2", "50 kW · 3 Phase", "OSW", 130000, "11 Oct 2026"],
  ["Grid Inverters", "SUNGROW · SG100CX-PREMIUM", "110 kW · 3 Phase", "OSW", 719900],
  ["Grid Inverters", "SOLIS · S5GC25K-AU-V2", "25 kW · 3 Phase", "OSW", 217500, "11 Oct 2026"],
  ["Grid Inverters", "SOLIS · S5-GC80K", "80 kW · 3 Phase", "OSW", 479900, "11 Oct 2026"],
  ["Grid Inverters", "SAJ · R6-25-T2-32-AUS", "25 kW · 3 Phase", "OSW", 145000],
  ["Grid Inverters", "SAJ · R6-30-T4-32-AUS", "30 kW · 3 Phase", "OSW", 199900],
  ["Grid Inverters", "SAJ · R6-50K-T4-32-AUS", "50 kW · 3 Phase", "OSW", 279900],
  ["Grid Inverters", "SAJ · C6-100-T9-40", "100 kW · 3 Phase", "OSW", 525000],
  ["Grid Inverters", "GOODWE · GW100K-GT", "100 kW · 3 Phase", "OSW", 436500],
  ["Grid Inverters", "GOODWE · GW110K-GT", "110 kW · 3 Phase", "OSW", 454400],
  ["Grid Inverters", "GOODWE · GW125K-GT", "125 kW · 3 Phase", "OSW", 457300],
  ["Batteries", "FOXESS · EQ4800-M", "4.66 kWh", "OSW", 83000],
  ["Batteries", "FOXESS · EQ4800-S", "4.66 kWh", "OSW", 83000],
  ["Batteries", "FOXESS · CQ6-M", "5.99 kWh", "OSW", 108000],
  ["Batteries", "FOXESS · CQ6-S", "5.99 kWh", "OSW", 108000],
  ["Batteries", "FOXESS · EQ5500-S", "5.46 kWh", "User supplied", 118500],
  ["Batteries", "FOXESS · CQ7-M-V6", "6.9 kWh", "OSW", 59900],
  ["Batteries", "FOXESS · CQ7-M", "6.9 kWh", "OSW", 148000],
  ["Batteries", "FOXESS · CQ7-S", "6.9 kWh", "OSW", 148000],
  ["Batteries", "SIGENERGY · Battery 10.0", "9 kWh", "Energy Spurt", 235000],
  ["Batteries", "PYLONTECH · 15 kWh + 8 kW 1P", "15 kWh combo", "Achievers", 403200],
  ["Batteries", "PYLONTECH · 20 kWh + 8 kW 1P", "20 kWh combo", "Achievers", 483000],
  ["Batteries", "PYLONTECH · 20 kWh + 10 kW 3P", "20 kWh combo", "Achievers", 537500],
  ["Batteries", "PYLONTECH · 25 kWh + 10 kW 3P", "25 kWh combo", "Achievers", 623300],
  ["Batteries", "PYLONTECH · 30 kWh + 10 kW 3P", "30 kWh combo", "Achievers", 738300],
  ["Batteries", "PYLONTECH · 35 kWh + 10 kW 3P", "35 kWh combo", "Achievers", 832000],
  ["Cabinets", "KSTAR · BC197DE2", "197.12 kWh", "OSW", 4479700, "10 Oct 2026"],
  ["Cabinets", "GOODWE · GW61.4-BAT-AC-G10", "61.4 kWh", "OSW", 2382200, "10 Oct 2026"],
  ["Cabinets", "GOODWE · GW92.1-BAT-AC-G10", "92.1 kWh", "OSW", 2499900, "10 Oct 2026"],
  ["Cabinets", "GOODWE · GW102.4-BAT-AC-G10", "102.4 kWh", "OSW", 3344900, "10 Oct 2026"],
  ["Cabinets", "GOODWE · GW112.6-BAT-AC-G10", "112.6 kWh", "OSW", 3574100, "10 Oct 2026"],
  ["Cabinets", "GOODWE · GW125/261-ESA-LCN-G11", "261 kWh", "OSW", 6519700, "10 Oct 2026"],
  ["EV Chargers", "FOXESS · L011PC Black", "11 kW", "OSW", 58000],
  ["EV Chargers", "FOXESS · A022KP1 White", "22 kW", "OSW", 86500],
  ["EV Chargers", "FOXESS · A022KP1 Black", "22 kW", "OSW", 86500],
  ["EV Chargers", "FOXESS · A7300P1 White", "7 kW", "OSW", 62500],
  ["EV Chargers", "FOXESS · A7300P1 Black", "7 kW", "OSW", 62500],
  ["EV Chargers", "FOXESS · L07PC Black", "7 kW", "OSW", 51000],
  ["EV Chargers", "GOODWE · GW7K-HCA-20", "7 kW", "OSW", 65000],
  ["EV Chargers", "SIGENERGY · EVAC 7", "7 kW", "Energy Spurt", 90700],
  ["EV Chargers", "SIGENERGY · EVAC 11", "11 kW", "Energy Spurt", 98100],
  ["EV Chargers", "SIGENERGY · EVDC 12", "12 kW", "Energy Spurt", 248400],
  ["EV Chargers", "SIGENERGY · EVDC 25", "25 kW", "Energy Spurt", 331200],
  ["Gateways", "SIGENERGY · Gateway Home TP", "3 Phase", "OSW", 157500],
  ["Racking", "Titan Solar Tin Kit", "8 panel kit", "OSW", 4700],
  ["Racking", "Titan Universal Kliplok Clamp", "406 / 700", "OSW", 570],
  ...["Battery Label Kit", "DC Cable 4mm Twin and Earth", "DC Cable 6mm Twin and Earth", "DC Cable 10mm Twin and Earth", "AC Cable 4mm Single Core", "AC Cable 6mm Single Core", "AC Cable 10mm Single Core", "AC Cable 16mm Single Core", "AC Cable 6mm Three Core", "AC Cable 10mm Three Core", "AC Cable 16mm Three Core", "Earth Cable 4mm", "Earth Cable 6mm", "Earth Cable 10mm", "Earth Cable 16mm", "Stabuli MC4s", "Stabuli MC4s Dual Connector", "MCB 1 Pole 25 Amp", "MCB 1 Pole 40 Amp", "MCB 1 Pole 50 Amp", "MCB 1 Pole 63 Amp", "MCB 4 Pole 32 Amp", "MCB 4 Pole 40 Amp", "MCB 4 Pole 50 Amp", "MCB 4 Pole 63 Amp", "MCB Changeover Switch 16 Amp", "DC Isolator 1 Pole", "DC Isolator 4 Pole", "AC Isolator 1 Pole", "AC Isolator 3 Pole"].map((name) => ["Electricals", name, "Cost pending", "Not recorded", null] as SourceExtra),
  ...["Corrugated Conduit 25mm", "Corrugated Conduit 32mm", "Hard Rigid Conduit 25mm", "Hard Rigid Conduit 32mm", "Conduit Plain to Plain 25mm", "Conduit Plain to Plain 32mm", "Conduit Saddle 25mm", "Conduit Saddle 32mm", "Conduit Gland Single Hole 25mm", "Conduit Gland Single Hole 32mm", "Decktite Tile Roof", "Nylon Plastic Cable Ties", "Stainless Steel Cable Ties", "Zinc Spray", "Electrical Tape", "Cement Pavers", "Surface Bollards"].map((name) => ["Roofing Material", name, "Cost pending", "Not recorded", null] as SourceExtra),
];

const catalogSeed: CostProduct[] = [...seed, ...sourceExtras.map(([category, product, specification, supplier, costCents, date], index) => listed({ id: `source-extra-${index}`, category, costGroup: category === "Electricals" || category === "Roofing Material" ? "Other Material Cost" : "Supplier Stock", product, specification, supplier, costCents, introduced: date ?? (costCents === null ? "Not recorded" : "16 Sep 2026"), lastChanged: date ?? (costCents === null ? "—" : "16 Sep 2026") }))];

const submittedSales: SubmittedSale[] = [
  { saleId: "YEG-001214", client: "Aarav Sharma", siteType: "Residential", systemType: "PV + Battery", pvSystemSizeKw: 8.8, submitted: "03 Oct 2026", rep: "Jack", reservationStatus: "Reserved", costStatus: "Estimated", lines: [{ productId: "panel-trina-440", quantity: 20 }, { productId: "inverter-goodwe-10", quantity: 1 }, { productId: "battery-goodwe-83", quantity: 3 }, { productId: "racking-titan-tile", quantity: 3 }, { productId: "racking-titan-rail", quantity: 11 }] },
  { saleId: "YEG-001219", client: "Mia Carter", siteType: "Residential", systemType: "PV + EV", pvSystemSizeKw: 10.8, submitted: "05 Oct 2026", rep: "Jaya", reservationStatus: "Reserved", costStatus: "Estimated", lines: [{ productId: "panel-talesun-450", quantity: 24 }, { productId: "grid-solplanet-10", quantity: 1 }, { productId: "ev-goodwe-22", quantity: 1 }, { productId: "racking-titan-tile", quantity: 3 }, { productId: "racking-titan-rail", quantity: 13 }] },
  { saleId: "YEG-001226", client: "Noah Wilson", siteType: "Residential", systemType: "PV Only", pvSystemSizeKw: 10, submitted: "08 Oct 2026", rep: "Charisma", reservationStatus: "Reserved", costStatus: "Accurate", lines: [{ productId: "panel-trina-500", quantity: 20 }, { productId: "grid-solplanet-10", quantity: 1 }, { productId: "racking-titan-tile", quantity: 3 }, { productId: "racking-titan-rail", quantity: 11 }] },
  { saleId: "YEG-001238", client: "Lucas Martin", siteType: "Residential", systemType: "PV + Battery + EV", pvSystemSizeKw: 13.2, submitted: "12 Oct 2026", rep: "Sam", reservationStatus: "Reserved", costStatus: "Estimated", lines: [{ productId: "panel-ae-440", quantity: 30 }, { productId: "inverter-fox-10", quantity: 1 }, { productId: "battery-sigen-8", quantity: 3 }, { productId: "ev-sigen-22", quantity: 1 }, { productId: "gateway-sigen-tp", quantity: 1 }] },
];

const residentialPvMaterialSchedule = Array.from(new Map(
  pvPriceSource.packages
    .filter((item) => item.category === "Residential PV" && item.brand === "Talesun")
    .map((item) => [item.systemSizeKw, { sizeKw: item.systemSizeKw, costCents: item.costs.otherMaterialCostCents }]),
).values()).sort((a, b) => a.sizeKw - b.sizeKw);

const extraAddOnRecords: ExtraAddOnRecord[] = [
  ...pvOptionsSource.panelOptions.flatMap((panel) => panel.brand === "Talesun" ? [] : panel.adjustments.map((adjustment) => ({
    id: `${panel.id}-${adjustment.sizeKw}`,
    type: "Add-on" as const,
    category: "Panel Upgrade",
    item: `${panel.brand} ${panel.wattage} W panel upgrade`,
    detail: `Upgrade value for the ${adjustment.sizeKw} kW package`,
    appliesTo: `${adjustment.sizeKw} kW PV`,
    unit: "system",
    approvedValueCents: adjustment.amountCents,
  }))),
  ...pvOptionsSource.inverterOptions.map((inverter) => ({
    id: inverter.id,
    type: "Add-on" as const,
    category: "Inverter Upgrade",
    item: inverter.label,
    detail: "Approved inverter upgrade from the source workbook",
    appliesTo: `${inverter.sizeKw} kW inverter`,
    unit: "system",
    approvedValueCents: inverter.amountCents,
  })),
  ...pvOptionsSource.extras.map((item) => ({
    id: item.id,
    type: item.serviceType === "Supply" && (item.category === "EV charger" || item.category === "Gateway") ? "Add-on" as const : "Extra" as const,
    category: item.category,
    item: item.name,
    detail: item.description,
    appliesTo: item.serviceType,
    unit: item.unit,
    approvedValueCents: item.amountCents,
  })),
  { id: "smart-meter-pending", type: "Add-on", category: "Smart Meter", item: "Smart Meter", detail: "Model and approved value are not recorded in the current source", appliesTo: "Supply", unit: "unit", approvedValueCents: null },
  { id: "smoke-alarm-pending", type: "Extra", category: "Electrical Installation", item: "Smoke alarm work", detail: "Installation requirement and approved value are not recorded in the current source", appliesTo: "Install only", unit: "job", approvedValueCents: null },
];

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const productTypes: (CostCategory | "All Product Types")[] = ["All Product Types", "Panels", "Hybrid Inverters", "Grid Inverters", "Batteries", "Cabinets", "EV Chargers", "Gateways", "Smart Meters", "Racking", "Electricals", "Roofing Material"];
const todayIso = "2026-10-19";
const brandOf = (product: string) => product.split("·")[0].trim();
const displayDate = (value: string) => value ? new Intl.DateTimeFormat("en-AU").format(new Date(`${value}T00:00:00`)) : "Not entered";

export default function InventoryCostPage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("inventory");
  const [products, setProducts] = useState(catalogSeed);
  const [draftProductType, setDraftProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [draftBrand, setDraftBrand] = useState("All Brands");
  const [productType, setProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [brand, setBrand] = useState("All Brands");
  const [stockProductType, setStockProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [extraAddOnType, setExtraAddOnType] = useState<ExtraAddOnType | "All Types">("All Types");
  const [extraAddOnCategory, setExtraAddOnCategory] = useState("All Categories");
  const [activeId, setActiveId] = useState(catalogSeed[0].id);
  const [selectedSaleId, setSelectedSaleId] = useState(submittedSales[0].saleId);
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    const requestedTab = window.location.hash.replace("#", "") as WorkspaceTab;
    if (["inventory", "extras-addons", "sale-check", "stock-levels"].includes(requestedTab)) setActiveTab(requestedTab);
  }, []);
  const [editStep, setEditStep] = useState<1 | 2>(1);
  const [proposedPrice, setProposedPrice] = useState("");
  const [proposedPriceDate, setProposedPriceDate] = useState(todayIso);
  const [proposedActualStock, setProposedActualStock] = useState("");
  const [proposedStockDate, setProposedStockDate] = useState(todayIso);
  const [changeNote, setChangeNote] = useState("");
  const [editError, setEditError] = useState("");

  const reservedByProduct = useMemo(() => calculateReservedStock(submittedSales), []);
  const soldByProduct = useMemo(() => submittedSales.reduce<Record<string, number>>((totals, sale) => {
    if (sale.reservationStatus === "Released") return totals;
    sale.lines.forEach((line) => { totals[line.productId] = (totals[line.productId] ?? 0) + line.quantity; });
    return totals;
  }, {}), []);
  const availableBrands = useMemo(() => ["All Brands", ...Array.from(new Set(products.filter((item) => draftProductType === "All Product Types" || item.category === draftProductType).map((item) => brandOf(item.product)))).sort()], [draftProductType, products]);
  const visible = useMemo(() => products.filter((item) => (productType === "All Product Types" || item.category === productType) && (brand === "All Brands" || brandOf(item.product) === brand)), [brand, productType, products]);
  const activeProduct = products.find((item) => item.id === activeId) ?? products[0];
  const editingProduct = products.find((item) => item.id === editId) ?? null;
  const selectedSale = submittedSales.find((sale) => sale.saleId === selectedSaleId) ?? submittedSales[0];
  const saleLines = selectedSale.lines.map((line) => ({ ...line, product: products.find((item) => item.id === line.productId)! })).filter((line) => line.product);
  const saleCostLines = saleLines.filter((line) => line.product.costCents !== null).map((line) => ({ productId: line.productId, unitCostCents: line.product.costCents, quantity: line.quantity, costGroup: line.product.costGroup }));
  const saleCost = calculateDirectCostBreakdown(saleCostLines);
  const missingSaleCosts = saleLines.filter((line) => line.product.costCents === null).length;
  const pvMaterial = selectedSale.siteType === "Residential" ? calculateNearestResidentialPvMaterialCost({ systemType: selectedSale.systemType, systemSizeKw: selectedSale.pvSystemSizeKw, schedule: residentialPvMaterialSchedule }) : { costCents: 0, matchedSizeKw: null };
  const otherMaterialCents = saleCost.otherMaterialCents + (pvMaterial?.costCents ?? 0);
  const totalDirectCostCents = saleCost.supplierStockCents + otherMaterialCents;
  const blockedCostCount = missingSaleCosts + (pvMaterial === null ? 1 : 0);
  const stockLevelProducts = products.filter((item) => stockProductType === "All Product Types" || item.category === stockProductType);
  const extraAddOnCategories = useMemo(() => ["All Categories", ...Array.from(new Set(extraAddOnRecords.filter((item) => extraAddOnType === "All Types" || item.type === extraAddOnType).map((item) => item.category))).sort()], [extraAddOnType]);
  const visibleExtraAddOns = extraAddOnRecords.filter((item) => (extraAddOnType === "All Types" || item.type === extraAddOnType) && (extraAddOnCategory === "All Categories" || item.category === extraAddOnCategory));

  const openEditor = (item: CostProduct) => {
    setActiveId(item.id); setEditId(item.id); setEditStep(1);
    setProposedPrice(item.costCents === null ? "" : (item.costCents / 100).toFixed(2));
    setProposedPriceDate(todayIso);
    setProposedActualStock(item.actualStock === null ? "" : String(item.actualStock));
    setProposedStockDate(todayIso);
    setChangeNote(""); setEditError("");
  };
  const reviewChange = (event: FormEvent) => {
    event.preventDefault();
    if (!editingProduct) return;
    try {
      reviewInventoryPriceChange({ currentCostCents: editingProduct.costCents, proposedCostCents: toCents(proposedPrice), note: changeNote });
      if (!proposedPriceDate) throw new Error("New cost date is required.");
      if (proposedActualStock !== "" && (!Number.isInteger(Number(proposedActualStock)) || Number(proposedActualStock) < 0)) throw new Error("Actual stock must be a whole number or left blank.");
      if (proposedActualStock !== "" && !proposedStockDate) throw new Error("Actual stock count date is required.");
      setEditError(""); setEditStep(2);
    } catch (error) { setEditError(error instanceof Error ? error.message : "Check the proposed values."); }
  };
  const confirmChange = () => {
    if (!editingProduct) return;
    const newCost = toCents(proposedPrice);
    const newActual = proposedActualStock === "" ? null : Number(proposedActualStock);
    const changedOn = displayDate(proposedPriceDate);
    setProducts((current) => current.map((item) => item.id !== editingProduct.id ? item : ({ ...item, costCents: newCost, actualStock: newActual, lastChanged: changedOn, timeline: [{ date: changedOn, label: "Record Updated", detail: `${item.costCents === null ? "No previous cost" : money.format(item.costCents / 100)} → ${money.format(newCost / 100)} effective ${displayDate(proposedPriceDate)} · Actual stock ${newActual ?? "not entered"}${newActual === null ? "" : ` counted ${displayDate(proposedStockDate)}`} · ${changeNote.trim()}`, actor: "Vick · Management" }, ...item.timeline] })));
    setEditId(null); setEditStep(1);
  };

  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="inventory" view="management" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Inventory & Material Cost</strong></div><div><span>PRIMARY PURPOSE</span><strong>Stock Reference · Direct Cost · GP</strong></div></header>
      <div className={styles.content}>
        <section className={styles.hero}><div><span>CONTROLLED COST & STOCK REFERENCE</span><h1>Know what we have. Know what the sale needs.</h1><p>Inventory stays separate from the sale material check. Submitted sales reserve stock immediately; management confirms accurate material cost later.</p></div><div className={styles.flow}><b>STOCK FLOW</b><span><i>1</i>Sale Submitted<strong>Reserved · Estimated</strong></span><span><i>2</i>Comms Approval<strong>Confirmed · Accurate</strong></span></div></section>
        <nav className={styles.workspaceTabs} aria-label="Inventory workspace tabs"><button className={activeTab === "inventory" ? styles.activeTab : ""} onClick={() => setActiveTab("inventory")}>1 · Inventory</button><button className={activeTab === "extras-addons" ? styles.activeTab : ""} onClick={() => setActiveTab("extras-addons")}>2 · Extras & Add-ons</button><button className={activeTab === "sale-check" ? styles.activeTab : ""} onClick={() => setActiveTab("sale-check")}>3 · Sale Direct Cost Check</button><button className={activeTab === "stock-levels" ? styles.activeTab : ""} onClick={() => setActiveTab("stock-levels")}>4 · Stock Levels</button></nav>

        {activeTab === "inventory" && <>
          <section className={styles.register}><header><div><span>SHEET 1 · INVENTORY</span><h2>Product Inventory</h2></div><form className={styles.inventoryFilters} onSubmit={(event) => { event.preventDefault(); setProductType(draftProductType); setBrand(draftBrand); }}><label><span>Product Type</span><select aria-label="Product Type" value={draftProductType} onChange={(event) => { const nextType = event.target.value as CostCategory | "All Product Types"; setDraftProductType(nextType); setDraftBrand("All Brands"); }}>{productTypes.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>Brand</span><select aria-label="Brand" value={draftBrand} onChange={(event) => setDraftBrand(event.target.value)}>{availableBrands.map((item) => <option key={item}>{item}</option>)}</select></label><button className={styles.submitFilter} type="submit">Submit</button><button type="button" onClick={() => { setDraftProductType("All Product Types"); setDraftBrand("All Brands"); setProductType("All Product Types"); setBrand("All Brands"); }}>Clear</button></form></header><div className={styles.tableWrap}><table className={styles.inventoryTable}><thead><tr><th>Product</th><th>Type</th><th>Current Cost</th><th>Actual Stock</th><th>Reserved Stock</th><th>Stock in Hand</th></tr></thead><tbody>{visible.map((item) => { const reserved = reservedByProduct[item.id] ?? 0; const onHand = calculateStockInHand(item.actualStock, reserved); return <tr key={item.id} className={activeId === item.id ? styles.activeRow : ""} onClick={() => openEditor(item)}><td><b>{item.product}</b><small>{item.specification} · {item.supplier}</small></td><td><span className={item.costGroup === "Supplier Stock" ? styles.stockGroup : styles.materialGroup}>{item.category}</span></td><td>{item.costCents === null ? <span className={styles.missing}>Cost required</span> : money.format(item.costCents / 100)}</td><td>{item.actualStock ?? <span className={styles.notEntered}>Not entered</span>}</td><td><strong>{reserved}</strong></td><td className={onHand !== null && onHand < 0 ? styles.negativeStock : ""}>{onHand ?? <span className={styles.notEntered}>—</span>}</td></tr>; })}</tbody></table>{!visible.length && <p className={styles.empty}>No products match this Product Type and Brand.</p>}</div></section>
          <section className={styles.history}><header><span>PRODUCT TIMELINE</span><h2>{activeProduct.product}</h2><p>Introduced {activeProduct.introduced} · Last changed {activeProduct.lastChanged}</p></header><div>{activeProduct.timeline.map((event, index) => <article key={`${event.date}-${index}`}><i/><time>{event.date}</time><strong>{event.label}</strong><p>{event.detail}</p><small>{event.actor}</small></article>)}</div></section>
        </>}

        {activeTab === "extras-addons" && <section className={styles.extraAddOns}><header><div><span>SHEET 2 · CONTROLLED SELLING ITEMS</span><h2>Extras &amp; Add-ons</h2><p>Approved source values only. Missing values stay visible and cannot silently enter Direct Cost or GP.</p></div><div className={styles.extraFilters}><label><span>Type</span><select value={extraAddOnType} onChange={(event) => setExtraAddOnType(event.target.value as ExtraAddOnType | "All Types")}><option>All Types</option><option>Add-on</option><option>Extra</option></select></label><label><span>Category</span><select value={extraAddOnCategory} onChange={(event) => setExtraAddOnCategory(event.target.value)}>{extraAddOnCategories.map((category) => <option key={category}>{category}</option>)}</select></label></div></header><div className={styles.classificationRule}><article><b>Add-on</b><span>Supplied equipment or a product upgrade: upgraded panels, upgraded inverters, EV chargers, gateways and smart meters.</span></article><article><b>Extra</b><span>Installation or site work: extra cable runs, panel removal, smoke alarms, access, roofing and labour work.</span></article></div><div className={styles.tableWrap}><table className={styles.extraTable}><thead><tr><th>Type</th><th>Item</th><th>Category</th><th>Applies To</th><th>Unit</th><th>Approved Value</th></tr></thead><tbody>{visibleExtraAddOns.map((item) => <tr key={item.id}><td><span className={item.type === "Add-on" ? styles.addOnBadge : styles.extraBadge}>{item.type}</span></td><td><b>{item.item}</b><small>{item.detail}</small></td><td>{item.category}</td><td>{item.appliesTo}</td><td>{item.unit}</td><td>{item.approvedValueCents === null ? <span className={styles.missing}>Value pending</span> : money.format(item.approvedValueCents / 100)}</td></tr>)}</tbody></table></div><footer className={styles.extraNote}>Working source: {pvOptionsSource.source.sourceVersion}. An Add-on only reserves stock when it maps to a controlled physical inventory item. Extras never alter physical stock.</footer></section>}

        {activeTab === "sale-check" && <section className={styles.saleCheck}><header><div><span>SHEET 3 · SALE DIRECT COST CHECK</span><h2>Submitted Sale Direct Cost Reference</h2><p>Every submitted sale arrives here immediately. Product lines reserve stock; contractor, Extra and Add-on costs complete the Direct Cost check.</p></div><label><span>Select Submitted Sale</span><select value={selectedSaleId} onChange={(event) => setSelectedSaleId(event.target.value)}>{submittedSales.map((sale) => <option key={sale.saleId} value={sale.saleId}>{sale.saleId} · {sale.client}</option>)}</select></label></header><div className={styles.saleMeta}><article><span>Client</span><strong>{selectedSale.client}</strong></article><article><span>Site Type</span><strong>{selectedSale.siteType}</strong></article><article><span>System Type</span><strong>{selectedSale.systemType}</strong></article><article><span>PV System Size</span><strong>{selectedSale.pvSystemSizeKw ? `${selectedSale.pvSystemSizeKw.toFixed(2)} kW` : "Not applicable"}</strong></article><article><span>Rep</span><strong>{selectedSale.rep}</strong></article><article><span>Submitted</span><strong>{selectedSale.submitted}</strong></article><article><span>Reservation</span><strong>{selectedSale.reservationStatus}</strong></article><article><span>Direct Cost</span><strong>{selectedSale.costStatus}</strong></article></div><div className={styles.saleGrid}><div className={styles.tableWrap}><table><thead><tr><th>Product</th><th>Cost Group</th><th>Qty Reserved</th><th>Unit Cost</th><th>Estimated Line Cost</th></tr></thead><tbody>{saleLines.map((line) => <tr key={line.productId}><td><b>{line.product.product}</b><small>{line.product.specification}</small></td><td>{line.product.costGroup}</td><td>{line.quantity}</td><td>{line.product.costCents === null ? <span className={styles.missing}>Cost required</span> : money.format(line.product.costCents / 100)}</td><td>{line.product.costCents === null ? "—" : money.format((line.product.costCents * line.quantity) / 100)}</td></tr>)}{pvMaterial && pvMaterial.costCents > 0 && <tr className={styles.materialAllowance}><td><b>Residential PV Material Allowance</b><small>{selectedSale.pvSystemSizeKw?.toFixed(2)} kW matched to nearest approved {pvMaterial.matchedSizeKw?.toFixed(2)} kW source size</small></td><td>Other Material Cost</td><td>1</td><td>{money.format(pvMaterial.costCents / 100)}</td><td>{money.format(pvMaterial.costCents / 100)}</td></tr>}</tbody></table>{pvMaterial === null && <p className={styles.blockedRule}>No approved residential PV material-cost size is available for {selectedSale.pvSystemSizeKw?.toFixed(2)} kW. Direct Cost and GP remain blocked.</p>}</div><aside className={styles.dealTotals}><span>SALE DIRECT COST</span><h3>{selectedSale.saleId}</h3><p><b>Supplier Stock</b><strong>{money.format(saleCost.supplierStockCents / 100)}</strong></p><p><b>Other Material Cost</b><strong>{pvMaterial === null ? "Blocked" : money.format(otherMaterialCents / 100)}</strong></p><p><b>Contractor / Electrician</b><strong>Link pending</strong></p><p><b>Selected Extras / Add-ons</b><strong>Link pending</strong></p><footer><span>{selectedSale.costStatus} Direct Cost</span><strong>Pending</strong></footer><em>Accurate Direct Cost and GP remain blocked until contractor and selected Extra/Add-on sale links are complete.</em><small>PV allowance uses the nearest approved residential PV system-size source. Battery-only systems receive no additional material allowance. Estimated is captured at Sale Submission; Accurate is confirmed only at Comms Approval.</small></aside></div></section>}

        {activeTab === "stock-levels" && <section className={styles.stockLevels}><header><div><span>SHEET 3 · INVENTORY STOCK LEVEL</span><h2>Stock Position by Product</h2><p>Operational stock view. Actual Stock is entered through the protected Inventory record; Reserved and Sold come from submitted-sale product lines.</p></div><label><span>Product Type</span><select value={stockProductType} onChange={(event) => setStockProductType(event.target.value as CostCategory | "All Product Types")}>{productTypes.map((item) => <option key={item}>{item}</option>)}</select></label></header><div className={styles.stockRule}><strong>Stock in Hand = Actual Stock − Reserved Stock</strong><span>Where Actual Stock has not been entered, the system shows Count Needed and does not invent availability.</span></div><div className={styles.tableWrap}><table className={styles.stockLevelTable}><thead><tr><th>Product</th><th>Category</th><th>Actual Stock</th><th>Reserved</th><th>Sold</th><th>Stock in Hand</th><th>Stock Status</th></tr></thead><tbody>{stockLevelProducts.map((item) => { const reserved = reservedByProduct[item.id] ?? 0; const sold = soldByProduct[item.id] ?? 0; const inHand = calculateStockInHand(item.actualStock, reserved); return <tr key={item.id}><td><b>{item.product}</b><small>{item.specification}</small></td><td>{item.category}</td><td>{item.actualStock ?? <span className={styles.notEntered}>Not entered</span>}</td><td><strong>{reserved}</strong></td><td>{sold}</td><td className={inHand !== null && inHand < 0 ? styles.negativeStock : ""}>{inHand ?? "—"}</td><td><span className={item.actualStock === null ? styles.countNeeded : inHand !== null && inHand < 0 ? styles.shortStock : styles.availableStock}>{item.actualStock === null ? "Count Needed" : inHand !== null && inHand < 0 ? "Short" : "Available"}</span></td></tr>; })}</tbody></table></div></section>}
      </div>
    </section>

    {editingProduct && <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Edit inventory product"><form className={`${styles.editor} ${styles.sideEditor}`} onSubmit={reviewChange}><header><div><span>PROTECTED PRODUCT EDIT · STEP {editStep} OF 2</span><h2>{editingProduct.product}</h2><p>The approved record stays unchanged until Step 2 is confirmed.</p></div><button type="button" onClick={() => setEditId(null)} aria-label="Close">×</button></header>{editStep === 1 ? <><div className={styles.currentPrice}><span>Current Approved Cost</span><strong>{editingProduct.costCents === null ? "Not entered" : money.format(editingProduct.costCents / 100)}</strong></div><div className={styles.datedFields}><label><span>New Cost</span><div className={styles.moneyInput}><b>$</b><input autoFocus value={proposedPrice} onChange={(event) => setProposedPrice(event.target.value)} inputMode="decimal" placeholder="0.00" /></div></label><label><span>New Cost Date</span><input type="date" value={proposedPriceDate} onChange={(event) => setProposedPriceDate(event.target.value)} /></label><label><span>Actual Stock</span><input value={proposedActualStock} onChange={(event) => setProposedActualStock(event.target.value)} inputMode="numeric" placeholder="Enter counted stock" /></label><label><span>Actual Stock Date</span><input type="date" value={proposedStockDate} onChange={(event) => setProposedStockDate(event.target.value)} /></label></div><div className={styles.reservationReadOnly}><span>Reserved Stock</span><strong>{reservedByProduct[editingProduct.id] ?? 0}</strong><small>Calculated from submitted sales; it is not manually edited here.</small></div><label><span>Source / Reason</span><input value={changeNote} onChange={(event) => setChangeNote(event.target.value)} placeholder="Supplier update, stock count or corrected cost" /></label>{editError && <p className={styles.error}>{editError}</p>}<footer><button type="button" onClick={() => setEditId(null)}>Cancel</button><button type="submit">Review Changes</button></footer></> : <><div className={styles.reviewChange}><article><span>Existing Cost</span><strong>{editingProduct.costCents === null ? "Not entered" : money.format(editingProduct.costCents / 100)}</strong></article><b>→</b><article><span>New Cost</span><strong>{money.format(toCents(proposedPrice) / 100)}</strong></article></div><p className={styles.reason}><b>New Cost Date:</b> {displayDate(proposedPriceDate)}</p><p className={styles.reason}><b>Actual Stock:</b> {proposedActualStock || "Not entered"} · <b>Stock Date:</b> {proposedActualStock ? displayDate(proposedStockDate) : "Not required"} · <b>Reserved:</b> {reservedByProduct[editingProduct.id] ?? 0}</p><p className={styles.reason}><b>Reason:</b> {changeNote}</p><p className={styles.warning}>Confirming updates this product for future direct-cost and GP calculations. Existing submitted-sale estimates remain unchanged.</p><footer><button type="button" onClick={() => setEditStep(1)}>Back</button><button type="button" onClick={confirmChange}>Confirm Product Update</button></footer></>}</form></div>}
  </main>;
}
