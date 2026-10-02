export function isValidTargetGrossMargin(marginPercent: number): boolean {
  return Number.isFinite(marginPercent) && marginPercent >= 0 && marginPercent < 100;
}

/** The gross margin is profit divided by selling price, not a markup on cost. */
export function calculateTargetSellPrice(
  totalCost: number,
  targetGrossMarginPercent: number,
): number | null {
  if (
    !Number.isFinite(totalCost) ||
    totalCost < 0 ||
    !isValidTargetGrossMargin(targetGrossMarginPercent)
  ) {
    return null;
  }

  return totalCost / (1 - targetGrossMarginPercent / 100);
}
