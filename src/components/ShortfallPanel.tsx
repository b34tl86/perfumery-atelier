"use client";

import { useState, type ReactNode } from "react";
import type { Ingredient } from "@/db/schema";
import { grams, n1, shortGrams } from "@/lib/format";
import { calculateMaterialPurchase, calculateMaterialShortfall, preferredOffer, shortfallRows, type ShortfallMark } from "@/lib/material-costing";
import { FamilyTile, Icon, type IconName } from "./icons";
import { MaterialHover } from "./MaterialHover";
import { Button, Empty, Panel, Segmented, TableWrap, Td, Th, Tr } from "./ui";

export type MaterialNeed = { ingredient: Ingredient; needed: number; solutionG: number; hasDilution: boolean };

/** The same icons the shopping list uses for the same things. */
const MARK: Record<ShortfallMark, { label: string; icon: IconName; colour: string }> = {
  short: { label: "short", icon: "low", colour: "text-warn" },
  wishlist: { label: "wishlist", icon: "wish", colour: "text-dim" },
  order: { label: "to order", icon: "shopping", colour: "text-warn" },
};
const VIEWS = { order: ["wishlist", "order"], have: ["short"] } as const;

/** What a batch takes against the shelf: what to order, or what is there but not enough of. Shared by the formula and accord pages. */
export function ShortfallPanel({ needs, batchSize, library, linesOf, onNewMaterial, below }: {
  needs: MaterialNeed[];
  batchSize: number;
  library: Ingredient[];
  /** How many lines of the sheet dose a material itself. */
  linesOf: (id: string) => number;
  onNewMaterial?: () => void;
  /** Under a material's name. */
  below?: (need: MaterialNeed) => ReactNode;
}) {
  const [view, setView] = useState<"order" | "have">("order");
  const rows = shortfallRows(needs, view);
  const top = below ? "align-top" : "";
  return (
    <Panel
      title={`Stock shortfall for a ${n1(batchSize)} g batch`}
      right={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Show" options={{ order: "Order", have: "Have" }} value={view} onChange={setView} />
          {onNewMaterial && <Button type="button" onClick={onNewMaterial}>+ New Material</Button>}
        </div>
      }
    >
      <p className="flex flex-wrap gap-x-4 gap-y-1 px-[18px] pb-2 text-[12px] text-dim">
        {VIEWS[view].map((m) => (
          <span key={m} className="inline-flex items-center gap-1.5">
            <Icon name={MARK[m].icon} className={`h-3.5 w-3.5 ${MARK[m].colour}`} />
            {rows.filter((r) => r.mark === m).length} {MARK[m].label}
          </span>
        ))}
      </p>
      {rows.length === 0 ? (
        <Empty>You have none of the missing materials yet.</Empty>
      ) : (
      <TableWrap fit>
        <thead>
          <tr>
            <Th dense>Material</Th>
            <Th dense align="right">Need</Th>
            <Th dense align="right">{view === "order" ? "Order" : "Have"}</Th>
            <Th dense><span className="sr-only">Status</span></Th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ need: s, mark }) => {
            const { label, icon, colour } = MARK[mark];
            const lines = linesOf(s.ingredient.id);
            const offer = preferredOffer(s.ingredient);
            const reorderG = s.ingredient.reorderG ?? 0;
            const { buyG, packs } = calculateMaterialPurchase(
              calculateMaterialShortfall({ requiredG: s.needed, stockG: s.ingredient.stockG, reorderG, owned: s.ingredient.owned }),
              offer,
              s.ingredient.pricePerG,
            );
            return (
              <Tr key={s.ingredient.id}>
                <Td dense className="text-bright">
                  <div className="flex items-center gap-2">
                    <FamilyTile family={s.ingredient.family} size="sm" />
                    <MaterialHover material={s.ingredient} library={library}>{s.ingredient.name}</MaterialHover>
                  </div>
                  {lines > 1 && <div className="text-[11px] text-mute">dosed in {lines} lines</div>}
                  {below?.(s)}
                </Td>
                <Td dense align="right" mono className={`whitespace-nowrap text-warn ${top}`}>
                  <div>{grams(s.needed)}</div>
                  {s.hasDilution && (
                    <div className="text-[11px] font-sans text-mute whitespace-normal">
                      neat ({shortGrams(s.solutionG)} sol.)
                    </div>
                  )}
                </Td>
                <Td dense align="right" mono className={`font-medium whitespace-nowrap text-jade ${top}`}>
                  {view === "have" ? (
                    <>
                      <div>{shortGrams(s.ingredient.stockG)}</div>
                      <div className="text-[11px] font-sans text-mute">{shortGrams(s.needed - s.ingredient.stockG)} more</div>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold">{shortGrams(buyG)}</div>
                      {packs > 0 ? (
                        <div className="text-[11px] font-sans text-mute">{packs} pk ({offer?.packSizeG}g)</div>
                      ) : reorderG > 0 && buyG < reorderG ? (
                        <div className="text-[11px] font-sans text-mute">min {shortGrams(reorderG)}</div>
                      ) : null}
                    </>
                  )}
                </Td>
                <Td dense align="right" className={top}>
                  <span role="img" aria-label={label} title={label} className={`inline-block align-middle ${colour}`}>
                    <Icon name={icon} className="h-4 w-4" />
                  </span>
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </TableWrap>
      )}
    </Panel>
  );
}
