export function isValidTargetGrossMargin(marginPercent: number): boolean {
  return Number.isFinite(marginPercent) && marginPercent >= 0 && marginPercent < 100;
}

/** People type profit as a percentage of cost, any number from 0 up; it is stored as the gross margin that gives the same price. */
export function marginFromProfit(profitPercent: number): number {
  return profitPercent >= 0 ? (profitPercent / (100 + profitPercent)) * 100 : Number.NaN;
}

export function profitFromMargin(marginPercent: number): number {
  return Number(((marginPercent / (100 - marginPercent)) * 100).toFixed(2));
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

/** A cost as typed: 0 is a real cost, and only a missing or blank one takes the default. */
export function costOr(typed: unknown, fallback: number): number {
  const text = String(typed ?? "").trim();
  const n = Number(text);
  return text !== "" && Number.isFinite(n) ? n : fallback;
}
