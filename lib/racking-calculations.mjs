function validatePanelCount(panelCount) {
  if (!Number.isInteger(panelCount) || panelCount < 0) {
    throw new RangeError("Panel count must be a non-negative whole number.");
  }
}

export function calculateRailCount(panelCount) {
  validatePanelCount(panelCount);
  return panelCount === 0 ? 0 : Math.ceil(panelCount / 2) + 1;
}

export function calculateRackingKitCount(panelCount) {
  validatePanelCount(panelCount);
  return panelCount === 0 ? 0 : Math.ceil(panelCount / 8);
}
