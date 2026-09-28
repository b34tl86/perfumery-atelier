"use client";

import { useState } from "react";
import { saveInspiredOil, deleteInspiredOil } from "@/app/actions";
import { Button, Panel, TableWrap, Th, Tr, Td } from "./ui";
import { SYMBOL, money } from "@/lib/currency";
import { Modal } from "./Modal";

export function InspiredOilsClient({ oils, ingredients, settings }: any) {
  const [selectedOil, setSelectedOil] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  
  const alcohol = ingredients.find((i: any) => i.type === "solvent" || i.name.toLowerCase().includes("alcohol"));
  const alcoholPrice = alcohol ? alcohol.pricePerG : settings.alcoholPricePerG;

  return (
    <div className="flex h-screen bg-ink-950">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <Panel
          title={`Inspired Oils — \${oils.length}`}
          right={<Button variant="primary" onClick={() => setCreating(true)}>Add New Oil</Button>}
        >
          <TableWrap>
            <thead>
              <tr>
                <Th>NAME</Th>
                <Th>SUPPLIER</Th>
                <Th align="right">QUANTITY</Th>
                <Th align="right">PRICE</Th>
                <Th align="right">COST/ML</Th>
              </tr>
            </thead>
            <tbody>
              {oils.map((o: any) => (
                <Tr key={o.id} className="cursor-pointer hover:bg-ink-900" onClick={() => setSelectedOil(o)}>
                  <Td className="font-medium text-bright">{o.name}</Td>
                  <Td>{o.supplier}</Td>
                  <Td align="right">{o.quantity} ml</Td>
                  <Td align="right">{SYMBOL} {money(o.price)}</Td>
                  <Td align="right" className="text-gold">{SYMBOL} {money(o.quantity > 0 ? o.price / o.quantity : 0)}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        </Panel>
      </div>
      
      {/* Creation Modal */}
      {(creating || (selectedOil && !selectedOil.id)) && (
        <Modal open={true} title="Add Inspired Oil" onClose={() => setCreating(false)}>
          <form action={async (fd) => {
            await saveInspiredOil(fd);
            setCreating(false);
          }}>
            <div className="space-y-4 p-4">
              <div>
                <label className="text-xs uppercase text-mute mb-1 block">Name</label>
                <input name="name" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Baccarat Clone" />
              </div>
              <div>
                <label className="text-xs uppercase text-mute mb-1 block">Supplier</label>
                <input name="supplier" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Luzi" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs uppercase text-mute mb-1 block">Quantity (ml)</label>
                  <input name="quantity" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
                <div>
                  <label className="text-xs uppercase text-mute mb-1 block">Price Paid ({SYMBOL})</label>
                  <input name="price" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
              </div>
              <div className="pt-2 flex gap-2">
                <Button variant="primary" type="submit">Save Oil</Button>
                <Button variant="default" type="button" onClick={() => setCreating(false)}>Cancel</Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Costing Dashboard */}
      {selectedOil && selectedOil.id && (
        <CostingDashboard 
          oil={selectedOil} 
          ingredients={ingredients}
          alcoholPrice={alcoholPrice}
          onClose={() => setSelectedOil(null)} 
        />
      )}
    </div>
  );
}

function CostingDashboard({ oil, ingredients, alcoholPrice, onClose }: any) {
  const [targetVolume, setTargetVolume] = useState(oil.targetVolume);
  const [concentratePercent, setConcentratePercent] = useState(oil.concentratePercent);
  const [bottleCost, setBottleCost] = useState(oil.bottleCost);
  const [boxCost, setBoxCost] = useState(oil.boxCost);
  const [laborCost, setLaborCost] = useState(oil.laborCost);
  const [overheadPercent, setOverheadPercent] = useState(oil.overheadPercent);
  const [targetMargin, setTargetMargin] = useState(oil.targetMargin);
  const [additives, setAdditives] = useState<any[]>(oil.additives || []);
  const [selectedAdditiveId, setSelectedAdditiveId] = useState("");
  const [additiveDose, setAdditiveDose] = useState("");

  const handleAddAdditive = () => {
    if (!selectedAdditiveId || !additiveDose) return;
    setAdditives([...additives, { ingredientId: selectedAdditiveId, percentage: parseFloat(additiveDose) }]);
    setSelectedAdditiveId("");
    setAdditiveDose("");
  };

  const handleRemoveAdditive = (idx: number) => {
    setAdditives(additives.filter((_, i) => i !== idx));
  };

  const saveConfiguration = async () => {
    const fd = new FormData();
    fd.append("id", oil.id);
    fd.append("name", oil.name);
    fd.append("supplier", oil.supplier || "");
    fd.append("quantity", String(oil.quantity));
    fd.append("price", String(oil.price));
    
    fd.append("targetVolume", String(targetVolume));
    fd.append("concentratePercent", String(concentratePercent));
    fd.append("bottleCost", String(bottleCost));
    fd.append("boxCost", String(boxCost));
    fd.append("laborCost", String(laborCost));
    fd.append("overheadPercent", String(overheadPercent));
    fd.append("targetMargin", String(targetMargin));
    fd.append("additives", JSON.stringify(additives));
    
    await saveInspiredOil(fd);
    alert("Saved successfully!");
  };

  // Calculations
  const oilCostPerMl = oil.quantity > 0 ? oil.price / oil.quantity : 0;
  const oilWeight = targetVolume * (concentratePercent / 100);
  const oilLineCost = oilWeight * oilCostPerMl;

  let totalAdditivePercent = 0;
  let additiveLineCost = 0;
  const additiveRows = additives.map((a, i) => {
    const ing = ingredients.find((ing: any) => ing.id === a.ingredientId);
    const weight = targetVolume * (a.percentage / 100);
    const costPerG = ing?.pricePerG || 0; // Assuming costPerMl roughly equals costPerG for simplicity
    const lineCost = weight * costPerG;
    totalAdditivePercent += a.percentage;
    additiveLineCost += lineCost;
    return { ...a, ing, weight, costPerG, lineCost, index: i };
  });

  const alcoholPercent = Math.max(0, 100 - concentratePercent - totalAdditivePercent);
  const alcoholWeight = targetVolume * (alcoholPercent / 100);
  const alcoholLineCost = alcoholWeight * alcoholPrice;

  const coreMaterialCost = oilLineCost + additiveLineCost + alcoholLineCost;
  const packagingCost = bottleCost + boxCost + laborCost;
  const totalBottleCostRaw = coreMaterialCost + packagingCost;
  const overheadCost = totalBottleCostRaw * (overheadPercent / 100);
  const totalBottleCost = totalBottleCostRaw + overheadCost;
  const targetSellPrice = totalBottleCost / (1 - (targetMargin / 100));

  return (
    <div className="fixed inset-0 bg-ink-950 z-50 overflow-y-auto flex flex-col">
      <div className="flex items-center justify-between border-b border-ink-700 bg-ink-900 px-6 py-4 sticky top-0 z-10">
        <div>
          <h2 className="text-xl font-semibold text-bright uppercase tracking-wider">COSTING — {oil.name}</h2>
          <div className="text-xs text-mute mt-1">Batch Cost: {SYMBOL} {money(oil.price)} for {oil.quantity}ml (Concentrate mode: Auto-calculated)</div>
        </div>
        <div className="flex gap-2">
          <Button variant="primary" onClick={saveConfiguration}>Save Configuration</Button>
          <Button variant="default" onClick={onClose}>Close</Button>
          <Button variant="danger" onClick={async () => {
            if (confirm("Delete this oil completely?")) {
              await deleteInspiredOil(oil.id);
              onClose();
            }
          }}>Delete</Button>
        </div>
      </div>

      <div className="p-6 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 max-w-[1400px] mx-auto w-full">
        
        {/* LEFT PANEL */}
        <div className="space-y-6">
          <Panel title="Bottling Production Formula">
            <div className="space-y-4 p-1">
              <div className="text-xs text-mute leading-relaxed mb-4">
                Costing dashboard for perfumers: batch size, concentrate load, ingredient costs, packaging, overhead, and target margin.
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Total Volume (ML)</label>
                  <input type="number" value={targetVolume} onChange={e => setTargetVolume(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Concentrate (%)</label>
                  <input type="number" value={concentratePercent} onChange={e => setConcentratePercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Bottle + Cap ({SYMBOL})</label>
                  <input type="number" step="0.01" value={bottleCost} onChange={e => setBottleCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Box + Label ({SYMBOL})</label>
                  <input type="number" step="0.01" value={boxCost} onChange={e => setBoxCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Labor ({SYMBOL})</label>
                  <input type="number" step="0.01" value={laborCost} onChange={e => setLaborCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-mute mb-1 block">Overhead (%)</label>
                  <input type="number" value={overheadPercent} onChange={e => setOverheadPercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div className="col-span-2">
                  <label className="text-[10px] uppercase text-mute mb-1 block text-gold">Target Margin (%)</label>
                  <input type="number" value={targetMargin} onChange={e => setTargetMargin(Number(e.target.value))} className="w-full bg-ink-900 border border-gold/30 rounded p-2 text-gold text-sm" />
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* RIGHT PANEL */}
        <div className="space-y-6">
          <Panel title="Material Cost Table">
            <div className="space-y-6 p-1">
              <div className="text-sm text-mute">
                Edit cost per ml for each neat material, dilution, or working stock used in production.
              </div>

              {/* Additive Selector */}
              <div className="flex gap-2 items-end border-b border-ink-800 pb-6">
                <div className="flex-1">
                  <label className="text-[10px] uppercase text-mute mb-1 block">Additive library:</label>
                  <select value={selectedAdditiveId} onChange={e => setSelectedAdditiveId(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm">
                    <option value="">Select additive...</option>
                    {ingredients.map((i: any) => (
                      <option key={i.id} value={i.id}>{i.name} — {SYMBOL}{money(i.pricePerG)}/g</option>
                    ))}
                  </select>
                </div>
                <div className="w-24">
                  <label className="text-[10px] uppercase text-mute mb-1 block">Dose (%)</label>
                  <input type="number" step="0.01" value={additiveDose} onChange={e => setAdditiveDose(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" placeholder="1.50" />
                </div>
                <Button variant="primary" onClick={handleAddAdditive}>Add Additive</Button>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[10px] uppercase text-mute font-semibold mb-1">MATERIAL COST</div>
                  <div className="text-xl text-bright font-medium">{SYMBOL} {money(coreMaterialCost)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[10px] uppercase text-mute font-semibold mb-1">OVERHEAD</div>
                  <div className="text-xl text-bright font-medium">{SYMBOL} {money(overheadCost)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[10px] uppercase text-mute font-semibold mb-1">TOTAL BOTTLE COST</div>
                  <div className="text-xl text-bright font-medium">{SYMBOL} {money(totalBottleCost)}</div>
                </div>
                <div className="bg-ink-900 border border-gold/30 rounded p-4">
                  <div className="text-[10px] uppercase text-gold font-semibold mb-1">TARGET SELL PRICE</div>
                  <div className="text-xl text-gold font-medium">{SYMBOL} {money(targetSellPrice)}</div>
                </div>
              </div>

              <div className="text-[10px] text-mute uppercase tracking-wide">
                Fixed additives: {money(totalAdditivePercent)}% • Alcohol: {money(alcoholPercent)}% • Ingredients shown: {2 + additives.length} • Estimated gross profit at target price: {SYMBOL} {money(targetSellPrice - totalBottleCost)}
              </div>

              {/* Table */}
              <TableWrap>
                <thead>
                  <tr>
                    <Th className="w-10"></Th>
                    <Th>INGREDIENT</Th>
                    <Th>CATEGORY</Th>
                    <Th align="right">%</Th>
                    <Th align="right">WEIGHT (ML)</Th>
                    <Th align="right">COST / ML</Th>
                    <Th align="right">LINE COST</Th>
                  </tr>
                </thead>
                <tbody>
                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Concentrated Oil ({oil.name})</Td>
                    <Td>Oil (Core)</Td>
                    <Td align="right">{money(concentratePercent)}</Td>
                    <Td align="right">{money(oilWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{money(oilCostPerMl)}</Td>
                    <Td align="right" className="text-bright">{SYMBOL} {money(oilLineCost)}</Td>
                  </Tr>
                  
                  {additiveRows.map((r) => (
                    <Tr key={r.index}>
                      <Td>
                        <button onClick={() => handleRemoveAdditive(r.index)} className="text-danger hover:text-red-400 font-bold">×</button>
                      </Td>
                      <Td className="font-medium text-bright">{r.ing?.name || "Unknown Material"}</Td>
                      <Td>{r.ing?.family || "Additive"}</Td>
                      <Td align="right">{money(r.percentage)}</Td>
                      <Td align="right">{money(r.weight)}</Td>
                      <Td align="right" className="bg-ink-900">{money(r.costPerG)}</Td>
                      <Td align="right" className="text-bright">{SYMBOL} {money(r.lineCost)}</Td>
                    </Tr>
                  ))}

                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Perfumers Alcohol</Td>
                    <Td>Solvent</Td>
                    <Td align="right">{money(alcoholPercent)}</Td>
                    <Td align="right">{money(alcoholWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{money(alcoholPrice)}</Td>
                    <Td align="right" className="text-bright">{SYMBOL} {money(alcoholLineCost)}</Td>
                  </Tr>
                </tbody>
              </TableWrap>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
