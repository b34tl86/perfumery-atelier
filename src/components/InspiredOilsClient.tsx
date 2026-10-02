"use client";

import { useState } from "react";
import { saveInspiredOil, deleteInspiredOil, bulkDelete } from "@/app/actions";
import { Button, Panel, SearchInput, TableWrap, Th, Tr, Td } from "./ui";
import { SYMBOL, money } from "@/lib/currency";
import { n2 } from "@/lib/format";
import { calculateTargetSellPrice } from "@/lib/inspired-oil-costing";
import { Modal } from "./Modal";

type IngredientLike = {
  id: string;
  type?: string;
  name: string;
  family?: string;
  pricePerG?: number | null;
  supplier?: string | null;
};

type Additive = {
  ingredientId: string;
  percentage: number;
};

type InspiredOil = {
  id?: string;
  name: string;
  supplier?: string | null;
  description?: string | null;
  quantity: number;
  price: number;
  targetVolume?: number;
  concentratePercent?: number;
  bottleCost?: number;
  boxCost?: number;
  laborCost?: number;
  overheadPercent?: number;
  targetMargin?: number;
  additives?: Additive[];
};

export function InspiredOilsClient({
  oils,
  ingredients,
  settings,
}: {
  oils: InspiredOil[];
  ingredients: IngredientLike[];
  settings?: {
    tableRowsPerPage?: number;
    alcoholPricePerG?: number;
    customFixatives?: string;
    defaultTargetVolume?: number;
    defaultConcentratePercent?: number;
    defaultBottleCost?: number;
    defaultBoxCost?: number;
    defaultLaborCost?: number;
    defaultOverheadPercent?: number;
    defaultTargetMargin?: number;
    defaultAdditives?: string;
  };
}) {
  const [selectedOil, setSelectedOil] = useState<InspiredOil | null>(null);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const PAGE_SIZE = settings?.tableRowsPerPage || 25;

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (ids: string[]) => {
    setSelected(prev => {
      if (prev.size === ids.length) return new Set();
      return new Set(ids);
    });
  };

  const handleBulkDelete = async () => {
    if (selected.size === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selected.size} inspired oil(s)?`)) return;
    await bulkDelete("inspiredOils", Array.from(selected));
    setSelected(new Set());
    setSelecting(false);
  };

  const filtered = oils.filter((o) =>
    search
      ? o.name.toLowerCase().includes(search.toLowerCase()) ||
          (o.supplier || "").toLowerCase().includes(search.toLowerCase())
      : true,
  );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paginatedRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const alcohol = ingredients.find(
    (i) => i.type === "solvent" || i.name.toLowerCase().includes("alcohol"),
  );
  const alcoholPrice = alcohol ? alcohol.pricePerG ?? settings?.alcoholPricePerG ?? 0 : settings?.alcoholPricePerG ?? 0;

  return (
    <div className="flex h-screen bg-ink-950">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <Panel className="flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-ink-700 p-3 bg-ink-900/50">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <SearchInput
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                onClear={() => handleSearchChange("")}
                placeholder="Search inspired oils…"
                containerClassName="w-full sm:w-64"
              />
            </div>
            <div className="flex items-center gap-2">
              {selecting && (
                <span className="flex items-center gap-1.5 text-[10px] text-mute mr-2">
                  <span className="num text-jade">{selected.size}</span> selected
                </span>
              )}
              <Button variant="primary" onClick={() => setCreating(true)}>Add New Oil</Button>
            </div>
          </div>
          <TableWrap>
            <thead>
              <tr>
                {selecting && (
                  <Th className="w-10">
                    <input 
                      type="checkbox" 
                      className="rounded border-ink-600 bg-ink-900 text-jade focus:ring-jade/20"
                      checked={selected.size === paginatedRows.length && paginatedRows.length > 0}
                      onChange={() => toggleSelectAll(paginatedRows.map((o) => o.id as string))}
                    />
                  </Th>
                )}
                <Th>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelecting((v) => !v);
                        setSelected(new Set());
                      }}
                      disabled={filtered.length === 0}
                      title={selecting ? "Done selecting" : "Select rows"}
                      className={`flex h-5 w-5 items-center justify-center rounded transition-colors disabled:opacity-50 ${
                        selecting ? "bg-jade text-ink-950" : "text-mute hover:bg-ink-800 hover:text-bright"
                      }`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                      </svg>
                    </button>
                    OIL
                  </div>
                </Th>
                <Th align="right">SUPPLIER</Th>
                <Th align="right">BATCH SIZE</Th>
                <Th align="right">COST/ML</Th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((o) => (
                <Tr 
                  key={o.id} 
                  className={`group cursor-pointer hover:bg-ink-900/40 transition-colors ${selected.has(o.id as string) ? "bg-ink-900/30" : ""}`} 
                  onClick={(e) => {
                    // Prevent row click if clicking checkbox directly
                    if ((e.target as HTMLElement).tagName.toLowerCase() === 'input') return;
                    if (selecting) {
                      toggleSelect(o.id as string);
                    } else {
                      setSelectedOil(o);
                    }
                  }}
                >
                  {selecting && (
                    <Td onClick={(e) => e.stopPropagation()}>
                      <input 
                        type="checkbox" 
                        className="rounded border-ink-600 bg-ink-900 text-jade focus:ring-jade/20"
                        checked={selected.has(o.id as string)}
                        onChange={() => toggleSelect(o.id as string)}
                      />
                    </Td>
                  )}
                  <Td className="max-w-[320px]">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-bright group-hover:text-jade transition-colors truncate">
                          {o.name}
                        </span>
                        {o.description && <span className="text-mute truncate text-[11px] font-normal">— {o.description}</span>}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] text-mute">
                        Total paid: {SYMBOL} {money(o.price)}
                      </div>
                    </div>
                  </Td>
                  <Td align="right">
                    <span className="inline-flex items-center rounded-sm bg-ink-800 px-1.5 py-0.5 text-[10px] font-medium text-dim">
                      {o.supplier || "Unknown"}
                    </span>
                  </Td>
                  <Td align="right">
                    <div className="text-bright">{o.quantity} ml</div>
                  </Td>
                  <Td align="right" className="text-jade font-medium">
                    {money(o.quantity > 0 ? o.price / o.quantity : 0)}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-ink-700 px-3 py-2 text-xs bg-ink-900/30">
              <div className="text-mute">
                Showing {(page - 1) * PAGE_SIZE + 1} to {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
              </div>
              <div className="flex gap-1">
                <Button variant="default" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Prev</Button>
                <div className="px-2 py-1.5 text-bright">Page {page} of {totalPages}</div>
                <Button variant="default" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</Button>
              </div>
            </div>
          )}
        </Panel>

        {selecting && selected.size > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink-900 border border-ink-700 shadow-xl rounded-full px-6 py-3 flex items-center gap-6 z-50">
            <span className="text-sm font-medium text-bright">{selected.size} selected</span>
            <div className="flex gap-2">
              <Button variant="danger" onClick={handleBulkDelete}>Delete</Button>
              <Button variant="default" onClick={() => setSelected(new Set())}>Clear</Button>
            </div>
          </div>
        )}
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
                <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                <input name="name" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Baccarat Clone" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                <input name="supplier" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Luzi" />
              </div>
              <div>
                <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                <input name="description" className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" placeholder="e.g. Sweet, amber, floral..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Quantity (ml)</label>
                  <input name="quantity" type="number" step="0.01" required className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Price Paid ({SYMBOL})</label>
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
          settings={settings}
          onClose={() => setSelectedOil(null)} 
        />
      )}
    </div>
  );
}

function CostingDashboard({
  oil,
  ingredients,
  alcoholPrice,
  onClose,
  settings,
}: {
  oil: InspiredOil;
  ingredients: IngredientLike[];
  alcoholPrice?: number;
  onClose: () => void;
  settings?: {
    customFixatives?: string;
  };
}) {
  const [targetVolume, setTargetVolume] = useState(oil.targetVolume ?? settings?.defaultTargetVolume ?? 100);
  const [name, setName] = useState(oil.name);
  const [supplier, setSupplier] = useState(oil.supplier || "");
  const [description, setDescription] = useState(oil.description || "");
  const [quantity, setQuantity] = useState(oil.quantity);
  const [price, setPrice] = useState(oil.price);
  const [isEditingBase, setIsEditingBase] = useState(false);

  const [concentratePercent, setConcentratePercent] = useState(oil.concentratePercent ?? settings?.defaultConcentratePercent ?? 20);
  const [bottleCost, setBottleCost] = useState(oil.bottleCost ?? settings?.defaultBottleCost ?? 0);
  const [boxCost, setBoxCost] = useState(oil.boxCost ?? settings?.defaultBoxCost ?? 0);
  const [laborCost, setLaborCost] = useState(oil.laborCost ?? settings?.defaultLaborCost ?? 0);
  const [overheadPercent, setOverheadPercent] = useState(oil.overheadPercent ?? settings?.defaultOverheadPercent ?? 0);
  const [targetMargin, setTargetMargin] = useState(oil.targetMargin ?? settings?.defaultTargetMargin ?? 50);
  const [additives, setAdditives] = useState<Additive[]>(() => {
    if (oil.additives && oil.additives.length > 0) return oil.additives;
    if (settings?.defaultAdditives) {
      try {
        return JSON.parse(settings.defaultAdditives);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  const [selectedAdditiveId, setSelectedAdditiveId] = useState("");
  const [additiveDose, setAdditiveDose] = useState("");
  const [additiveSearch, setAdditiveSearch] = useState("");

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
    fd.append("id", oil.id ?? "");
    fd.append("name", name);
    fd.append("supplier", supplier ?? "");
    fd.append("description", description ?? "");
    fd.append("quantity", String(quantity));
    fd.append("price", String(price));
    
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
  const oilCostPerMl = quantity > 0 ? price / quantity : 0;
  const oilWeight = targetVolume * (concentratePercent / 100);
  const oilLineCost = oilWeight * oilCostPerMl;

  const additiveRows = additives.map((a, i) => {
    const ing = ingredients.find((ing) => ing.id === a.ingredientId);
    const pct = Number(a.percentage) || 0;
    const weight = targetVolume * (pct / 100);
    const costPerG = ing?.pricePerG || 0;
    const lineCost = weight * costPerG;
    return { ...a, percentage: pct, ing, weight, costPerG, lineCost, index: i };
  });

  const totalAdditivePercent = additiveRows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0);
  const additiveLineCost = additiveRows.reduce((sum, row) => sum + (row.lineCost || 0), 0);
  const safeAlcoholPrice = alcoholPrice ?? 0;

  const alcoholPercent = Math.max(0, 100 - concentratePercent - totalAdditivePercent);
  const alcoholWeight = targetVolume * (alcoholPercent / 100);
  const alcoholLineCost = alcoholWeight * safeAlcoholPrice;

  const coreMaterialCost = oilLineCost + additiveLineCost + alcoholLineCost;
  const packagingCost = bottleCost + boxCost + laborCost;
  const totalBottleCostRaw = coreMaterialCost + packagingCost;
  const overheadCost = totalBottleCostRaw * (overheadPercent / 100);
  const totalBottleCost = totalBottleCostRaw + overheadCost;
  const targetSellPrice = calculateTargetSellPrice(totalBottleCost, targetMargin);

  return (
    <Modal
      open={true}
      onClose={onClose}
      title={`COSTING — ${name}`}
      subtitle={`Batch Cost: ${money(price)} for ${quantity}ml (Concentrate mode: Auto-calculated)`}
      width="xl"
      maxHeight="max-h-[92vh]"
      footer={
        <div className="flex w-full justify-between">
          <Button variant="danger" onClick={async () => {
            if (confirm("Delete this oil completely?")) {
              await deleteInspiredOil(oil.id ?? "");
              onClose();
            }
          }}>Delete Oil</Button>
          <div className="flex gap-2">
            <Button variant="default" onClick={onClose}>Close</Button>
            <Button variant="primary" onClick={saveConfiguration}>Save Configuration</Button>
          </div>
        </div>
      }
    >
      <div className="p-4 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 w-full bg-ink-950">
        

        {/* LEFT PANEL */}
        <div className="space-y-6">
          <Panel 
            title="Base Oil Identity" 
            right={<button onClick={() => setIsEditingBase(!isEditingBase)} className="text-[11px] font-medium text-jade hover:text-bright transition-colors">{isEditingBase ? "Done" : "Edit"}</button>}
          >
            <div className="space-y-4 p-4">
              {!isEditingBase ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                    <div className="text-bright font-medium">{name}</div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                    <div className="text-bright">{supplier || <span className="text-dim">—</span>}</div>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                    <div className="text-bright">{description || <span className="text-dim">—</span>}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Vol (ML)</label>
                      <div className="text-bright">{n2(quantity)}</div>
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Cost</label>
                      <div className="text-bright">{SYMBOL} {money(price)}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Name</label>
                    <input value={name} onChange={e => setName(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Supplier</label>
                    <input value={supplier} onChange={e => setSupplier(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-mute mb-1 block">Description</label>
                    <input value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Vol (ML)</label>
                      <input type="number" step="0.01" value={quantity} onChange={e => setQuantity(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-mute mb-1 block">Batch Cost ({SYMBOL})</label>
                      <input type="number" step="0.01" value={price} onChange={e => setPrice(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                    </div>
                  </div>
                </>
              )}
            </div>
          </Panel>

          <Panel title="Bottling Production Formula">

            <div className="space-y-4 p-4">
              <div className="text-xs text-mute leading-relaxed mb-4">
                Costing dashboard for perfumers: batch size, concentrate load, ingredient costs, packaging, overhead, and target margin.
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Total Volume (ML)</label>
                  <input type="number" value={targetVolume} onChange={e => setTargetVolume(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Concentrate (%)</label>
                  <input type="number" value={concentratePercent} onChange={e => setConcentratePercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Bottle + Cap ({SYMBOL})</label>
                  <input type="number" step="0.01" value={bottleCost} onChange={e => setBottleCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Box + Label ({SYMBOL})</label>
                  <input type="number" step="0.01" value={boxCost} onChange={e => setBoxCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Labor ({SYMBOL})</label>
                  <input type="number" step="0.01" value={laborCost} onChange={e => setLaborCost(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-mute mb-1 block">Overhead (%)</label>
                  <input type="number" value={overheadPercent} onChange={e => setOverheadPercent(Number(e.target.value))} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" />
                </div>
                
                <div className="col-span-2">
                  <label className="text-[11px] font-medium text-mute mb-1 block text-jade">Target Gross Margin (%)</label>
                  <input type="number" min="0" max="99.9" step="0.1" value={targetMargin} onChange={e => setTargetMargin(Number(e.target.value))} className="w-full bg-ink-900 border border-jade/30 rounded p-2 text-jade text-sm" />
                  <p className="mt-1 text-[10px] text-mute">Profit as a percentage of sell price. Must be at least 0% and below 100%.</p>
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* RIGHT PANEL */}
        <div className="space-y-6">
          <Panel title="Material Cost Table">
            <div className="space-y-6 p-4">
              <div className="text-sm text-mute">
                Edit cost per ml for each neat material, dilution, or working stock used in production.
              </div>

              
              {/* Additive Selector */}
              <div className="space-y-3 border-b border-ink-800 pb-6">
                <div className="flex gap-2 items-start">
                  <div className="flex-1 relative">
                    <label className="text-[11px] font-medium text-mute mb-1 block">Search Additive:</label>
                    <SearchInput
                      value={selectedAdditiveId ? (ingredients.find((i) => i.id === selectedAdditiveId)?.name || "") : additiveSearch}
                      onChange={e => {
                        setSelectedAdditiveId("");
                        setAdditiveSearch(e.target.value);
                      }}
                      onClear={() => {
                        setSelectedAdditiveId("");
                        setAdditiveSearch("");
                      }}
                      placeholder="Type material name…"
                    />
                    
                    {!selectedAdditiveId && additiveSearch && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-ink-900 border border-ink-700 rounded shadow-xl z-20 max-h-48 overflow-y-auto">
                        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).slice(0, 10).map((i) => (
                          <div 
                            key={i.id} 
                            onClick={() => { setSelectedAdditiveId(i.id); setAdditiveSearch(""); }}
                            className="p-2 hover:bg-ink-800 cursor-pointer text-sm flex justify-between"
                          >
                            <span className="text-bright">{i.name}</span>
                            <span className="text-mute">{money(i.pricePerG ?? 0)}/g</span>
                          </div>
                        ))}
                        {ingredients.filter((i) => i.name.toLowerCase().includes(additiveSearch.toLowerCase())).length === 0 && (
                          <div className="p-2 text-sm text-dim">No materials found. Add to Library first.</div>
                        )}
                      </div>
                    )}
                  </div>
                  
                  <div className="w-24">
                    <label className="text-[11px] font-medium text-mute mb-1 block">Dose (%)</label>
                    <input type="number" step="0.01" value={additiveDose} onChange={e => setAdditiveDose(e.target.value)} className="w-full bg-ink-900 border border-ink-700 rounded p-2 text-bright text-sm" placeholder="1.50" />
                  </div>
                  <div className="pt-5">
                    <Button variant="primary" onClick={handleAddAdditive}>Add</Button>
                  </div>
                </div>
                
                {/* Quick Add Fixatives */}
                <div>
                  <div className="text-[11px] font-medium text-mute mb-1.5 font-medium">Quick Select Fixatives:</div>
                  <div className="flex flex-wrap gap-2">
                    {(settings?.customFixatives || "Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505").split(",").map((f: string) => f.trim()).filter(Boolean).map((f: string) => {
                      // Check if it exists in their library
                      const ing = ingredients.find((i) => i.name.toLowerCase() === f.toLowerCase() || i.name.toLowerCase().includes(f.toLowerCase()));
                      if (!ing) return null;
                      return (
                        <button 
                          key={f}
                          onClick={() => {
                            setSelectedAdditiveId(ing.id);
                            setAdditiveSearch("");
                          }}
                          className="px-2 py-1 text-[11px] rounded border border-ink-700 bg-ink-900 hover:bg-ink-800 text-dim hover:text-bright transition-colors"
                        >
                          {ing.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>


              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">MATERIAL COST</div>
                  <div className="text-xl text-bright font-medium">{money(coreMaterialCost)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">OVERHEAD</div>
                  <div className="text-xl text-bright font-medium">{money(overheadCost)}</div>
                </div>
                <div className="bg-ink-900 border border-ink-700 rounded p-4">
                  <div className="text-[11px] font-medium text-mute font-semibold mb-1">TOTAL BOTTLE COST</div>
                  <div className="text-xl text-bright font-medium">{money(totalBottleCost)}</div>
                </div>
                <div className="bg-ink-900 border border-jade/30 rounded p-4">
                  <div className="text-[11px] font-medium text-jade mb-1">TARGET SELL PRICE</div>
                  <div className="text-xl text-jade font-medium">
                    {targetSellPrice === null ? "—" : money(targetSellPrice)}
                  </div>
                </div>
              </div>

              <div className="text-[11px] font-medium text-mute">
                Fixed additives: {n2(totalAdditivePercent)}% • Alcohol: {n2(alcoholPercent)}% • Ingredients shown: {2 + additives.length} • {targetSellPrice === null ? "Enter a valid gross margin to calculate sell price." : `Estimated gross profit at target price: ${money(targetSellPrice - totalBottleCost)}`}
              </div>

              {/* Table */}
              <TableWrap>
                <thead>
                  <tr>
                    <Th className="w-10"></Th>
                    <Th>INGREDIENT</Th>
                    <Th>CATEGORY</Th>
                    <Th align="right">%</Th>
                    <Th align="right" className="text-jade font-bold text-[11px] bg-jade/10">WEIGHT (ML)</Th>
                    <Th align="right">COST / ML</Th>
                    <Th align="right">LINE COST</Th>
                  </tr>
                </thead>
                <tbody>
                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Concentrated Oil ({oil.name})</Td>
                    <Td>Oil (Core)</Td>
                    <Td align="right">{n2(concentratePercent)}</Td>
                    <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(oilWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{money(oilCostPerMl)}</Td>
                    <Td align="right" className="text-bright">{money(oilLineCost)}</Td>
                  </Tr>
                  
                  {additiveRows.map((r) => (
                    <Tr key={r.index}>
                      <Td>
                        <button onClick={() => handleRemoveAdditive(r.index)} className="text-danger hover:text-red-400 font-bold">×</button>
                      </Td>
                      <Td className="font-medium text-bright">{r.ing?.name || "Unknown Material"}</Td>
                      <Td>{r.ing?.family || "Additive"}</Td>
                      <Td align="right">{n2(r.percentage)}</Td>
                      <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(r.weight)}</Td>
                      <Td align="right" className="bg-ink-900">{money(r.costPerG)}</Td>
                      <Td align="right" className="text-bright">{money(r.lineCost)}</Td>
                    </Tr>
                  ))}

                  <Tr>
                    <Td><span className="text-mute">—</span></Td>
                    <Td className="font-medium text-bright">Perfumers Alcohol</Td>
                    <Td>Solvent</Td>
                    <Td align="right">{n2(alcoholPercent)}</Td>
                    <Td align="right" className="text-jade font-semibold bg-jade/5">{n2(alcoholWeight)}</Td>
                    <Td align="right" className="bg-ink-900">{money(safeAlcoholPrice)}</Td>
                    <Td align="right" className="text-bright">{money(alcoholLineCost)}</Td>
                  </Tr>
                </tbody>
              </TableWrap>
            </div>
          </Panel>
        </div>
      </div>
    </Modal>
  );
}
