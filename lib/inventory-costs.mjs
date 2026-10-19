export function toCents(value) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error("Inventory cost must be zero or greater.");
  return Math.round(number * 100);
}

export function calculateInventoryLineCost(unitCostCents, quantity) {
  if (unitCostCents === null || unitCostCents === undefined) return null;
  if (!Number.isInteger(unitCostCents) || unitCostCents < 0) throw new Error("Unit cost must be stored as non-negative cents.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than zero.");
  return Math.round(unitCostCents * quantity);
}

export function calculateDirectCost(lines) {
  return lines.reduce((total, line) => {
    const lineCost = calculateInventoryLineCost(line.unitCostCents, line.quantity);
    if (lineCost === null) throw new Error(`Missing approved cost for ${line.productId}.`);
    return total + lineCost;
  }, 0);
}

export function calculateDirectCostBreakdown(lines) {
  const totals = { supplierStockCents: 0, otherMaterialCents: 0, totalDirectCostCents: 0 };
  for (const line of lines) {
    const lineCost = calculateInventoryLineCost(line.unitCostCents, line.quantity);
    if (lineCost === null) throw new Error(`Missing approved cost for ${line.productId}.`);
    if (line.costGroup === "Supplier Stock") totals.supplierStockCents += lineCost;
    else if (line.costGroup === "Other Material Cost") totals.otherMaterialCents += lineCost;
    else throw new Error(`Unknown cost group for ${line.productId}.`);
    totals.totalDirectCostCents += lineCost;
  }
  return totals;
}

export function calculateNearestResidentialPvMaterialCost({ systemType, systemSizeKw, schedule }) {
  const includesPv = String(systemType ?? "").split("+").some((part) => part.trim() === "PV") || systemType === "PV Only";
  if (!includesPv) return { costCents: 0, matchedSizeKw: null };
  if (!Number.isFinite(systemSizeKw) || systemSizeKw <= 0) throw new Error("A valid PV system size is required for the residential material cost.");
  if (!Array.isArray(schedule) || schedule.length === 0) throw new Error("The residential PV material-cost schedule is missing.");

  const points = schedule.map((point) => {
    if (!Number.isFinite(point.sizeKw) || point.sizeKw <= 0 || !Number.isInteger(point.costCents) || point.costCents < 0) {
      throw new Error("The residential PV material-cost schedule contains an invalid source value.");
    }
    return point;
  }).sort((a, b) => a.sizeKw - b.sizeKw);

  if (systemSizeKw < points[0].sizeKw || systemSizeKw > points.at(-1).sizeKw) return null;
  const matched = points.reduce((best, point) => {
    const distance = Math.abs(point.sizeKw - systemSizeKw);
    const bestDistance = Math.abs(best.sizeKw - systemSizeKw);
    return distance < bestDistance || (distance === bestDistance && point.sizeKw > best.sizeKw) ? point : best;
  });
  return { costCents: matched.costCents, matchedSizeKw: matched.sizeKw };
}

export function calculateReservedStock(submittedSales) {
  const reserved = {};
  for (const sale of submittedSales) {
    if (sale.reservationStatus === "Released") continue;
    for (const line of sale.lines) {
      if (!Number.isFinite(line.quantity) || line.quantity < 0) throw new Error("Reserved quantity must be zero or greater.");
      reserved[line.productId] = (reserved[line.productId] ?? 0) + line.quantity;
    }
  }
  return reserved;
}

export function calculateStockInHand(actualStock, reservedStock) {
  if (actualStock === null || actualStock === undefined) return null;
  if (!Number.isFinite(actualStock) || actualStock < 0) throw new Error("Actual stock must be zero or greater.");
  if (!Number.isFinite(reservedStock) || reservedStock < 0) throw new Error("Reserved stock must be zero or greater.");
  return actualStock - reservedStock;
}

export function reviewInventoryPriceChange({ currentCostCents, proposedCostCents, note }) {
  if (!Number.isInteger(proposedCostCents) || proposedCostCents < 0) throw new Error("Proposed cost must be stored as non-negative cents.");
  if (!String(note ?? "").trim()) throw new Error("A source or reason is required before reviewing a price change.");
  const differenceCents = currentCostCents === null ? null : proposedCostCents - currentCostCents;
  return { currentCostCents, proposedCostCents, differenceCents, note: String(note).trim() };
}

export function createSaleCostSnapshot({ saleId, directCostCents, stage, recordedAt }) {
  if (!saleId) throw new Error("Sale ID is required.");
  if (!Number.isInteger(directCostCents) || directCostCents < 0) throw new Error("Direct cost must be stored as non-negative cents.");
  if (stage !== "Estimated" && stage !== "Accurate") throw new Error("Cost snapshot stage must be Estimated or Accurate.");
  if (!recordedAt) throw new Error("Snapshot timestamp is required.");
  return Object.freeze({ saleId, directCostCents, stage, recordedAt });
}
