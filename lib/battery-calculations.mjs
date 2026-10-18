export function calculateBatteryUnitCount(totalBatterySizeKwh, batteryUnitSizeKwh) {
  if (!Number.isFinite(totalBatterySizeKwh) || totalBatterySizeKwh <= 0) {
    throw new RangeError("Total battery size must be greater than zero.");
  }
  if (!Number.isFinite(batteryUnitSizeKwh) || batteryUnitSizeKwh <= 0) {
    throw new RangeError("Battery unit size must be greater than zero.");
  }

  const quantity = totalBatterySizeKwh / batteryUnitSizeKwh;
  const wholeUnitQuantity = Math.round(quantity);
  if (Math.abs(quantity - wholeUnitQuantity) > 1e-9) {
    throw new RangeError("Battery size must divide exactly by the contract battery unit size.");
  }
  return wholeUnitQuantity;
}
