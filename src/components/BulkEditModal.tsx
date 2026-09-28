"use client";

import { useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./ui";
import { FAMILIES, NOTES, TYPES, STATUSES, labelize } from "@/lib/format";
import { bulkEditIngredients } from "@/app/actions";

export function BulkEditModal({
  ids,
  open,
  onClose,
  onComplete,
}: {
  ids: string[];
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [updates, setUpdates] = useState<any>({});

  const handleUpdate = (key: string, val: string) => {
    setUpdates((prev: any) => {
      const next = { ...prev };
      if (val === "") delete next[key];
      else next[key] = val;
      return next;
    });
  };

  const handleSave = async () => {
    setLoading(true);
    // If owned is set, we must cast it to boolean
    const finalUpdates = { ...updates };
    if (finalUpdates.owned === "1") finalUpdates.owned = true;
    if (finalUpdates.owned === "0") finalUpdates.owned = false;

    await bulkEditIngredients(ids, finalUpdates);
    setLoading(false);
    onComplete();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk Edit Materials"
      subtitle={`Applying changes to \${ids.length} materials. Leave fields blank to keep their current values.`}
      footer={
        <div className="flex gap-2">
          <Button variant="primary" onClick={handleSave} disabled={loading || Object.keys(updates).length === 0}>
            {loading ? "Saving..." : "Apply Changes"}
          </Button>
          <Button variant="default" onClick={onClose}>Cancel</Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-4 p-4">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-dim uppercase">Family</label>
          <select value={updates.family ?? ""} onChange={(e) => handleUpdate("family", e.target.value)}>
            <option value="">— Keep existing —</option>
            {FAMILIES.map(f => <option key={f} value={f}>{labelize(f)}</option>)}
          </select>
        </div>
        
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-dim uppercase">Note</label>
          <select value={updates.note ?? ""} onChange={(e) => handleUpdate("note", e.target.value)}>
            <option value="">— Keep existing —</option>
            {NOTES.map(n => <option key={n} value={n}>{labelize(n)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-dim uppercase">Type</label>
          <select value={updates.type ?? ""} onChange={(e) => handleUpdate("type", e.target.value)}>
            <option value="">— Keep existing —</option>
            {TYPES.map(t => <option key={t} value={t}>{labelize(t)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-dim uppercase">Status</label>
          <select value={updates.status ?? ""} onChange={(e) => handleUpdate("status", e.target.value)}>
            <option value="">— Keep existing —</option>
            {STATUSES.map(s => <option key={s} value={s}>{labelize(s)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1 col-span-2">
          <label className="text-[10px] font-semibold text-dim uppercase">Inventory Status</label>
          <select value={updates.owned ?? ""} onChange={(e) => handleUpdate("owned", e.target.value)}>
            <option value="">— Keep existing —</option>
            <option value="1">Owned (In Lab)</option>
            <option value="0">Wishlist (Not bought yet)</option>
          </select>
        </div>
      </div>
    </Modal>
  );
}
