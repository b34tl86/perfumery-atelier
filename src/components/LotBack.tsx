import { amount } from "@/lib/currency";
import type { LotReturns } from "@/lib/finance";

/** Times the cost came back. A cost that leaves materials out makes it at most this. */
export const Return = ({ roi, unpriced }: { roi: number | null; unpriced: number }) => (roi === null ? "—" : <span data-money>{`${unpriced > 0 ? "≤ " : ""}${amount(roi, 2)}×`}</span>);

/** What one batch or bottling run sold and brought back. Pages give it only to who may see Finance. */
export function LotBack({ back }: { back: LotReturns[string] | undefined }) {
  if (!back) return null;
  if (!back.sold) return <>{`${back.left} left`}</>;
  return <>{`${back.sold} of ${back.made} sold`}{back.roi !== null && <>{", "}<Return roi={back.roi} unpriced={back.unpriced} />{" back"}</>}</>;
}
