"use client";

import { useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./ui";
import { NOTES, STATUSES, labelize } from "@/lib/format";
import { familyNames, typeNames } from "@/lib/materialLists";
import { bulkEditIngredients } from "@/app/actions";

type BulkEditValue = string | number;
type BulkEditMap = Record<string, BulkEditValue>;
type BulkEditPayload = Record<string, BulkEditValue | boolean>;

export function BulkEditModal({
  ids,
  open,
  onClose,
  onComplete,
}: {
  ids: string[];
  open: boolean;
  onClose: () => void;
  onComplete: (updates?: BulkEditMap) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [updates, setUpdates] = useState<BulkEditMap>({});

  const handleUpdate = (key: string, val: string) => {
    setUpdates((prev: BulkEditMap) => {
      const next: BulkEditMap = { ...prev };
      if (val === "") delete next[key];
      else if (key === "dilution") next[key] = Number(val);
      else next[key] = val;
      return next;
    });
  };

  const ownedValue = typeof updates.owned === "boolean"
    ? updates.owned ? "1" : "0"
    : typeof updates.owned === "number"
      ? String(updates.owned)
      : updates.owned ?? "";

  const handleSave = async () => {
    setLoading(true);
    const finalUpdates: BulkEditMap = { ...updates };
    const payload: BulkEditPayload = { ...finalUpdates };

    if (payload.owned === "1") payload.owned = true;
    if (payload.owned === "0") payload.owned = false;
    if (payload.dilution !== undefined && payload.dilution !== "") {
      payload.dilution = Number(payload.dilution);
    }

    if (ids.length > 0) {
      await bulkEditIngredients(ids, payload);
    }
    setLoading(false);
    onComplete(finalUpdates);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk Edit Materials"
      subtitle={`Applying changes to ${ids.length} materials. Leave fields blank to keep their current values.`}
      footer={
        <div className="ml-auto flex gap-2">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={handleSave} disabled={loading || Object.keys(updates).length === 0}>
            {loading ? "Saving..." : "Apply Changes"}
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-4 p-4">
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-mute">Family</label>
          <select value={updates.family ?? ""} onChange={(e) => handleUpdate("family", e.target.value)}>
            <option value="">— Keep existing —</option>
            {familyNames().map(f => <option key={f} value={f}>{labelize(f)}</option>)}
          </select>
        </div>
        
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-mute">Note</label>
          <select value={updates.note ?? ""} onChange={(e) => handleUpdate("note", e.target.value)}>
            <option value="">— Keep existing —</option>
            {NOTES.map(n => <option key={n} value={n}>{labelize(n)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-mute">Type</label>
          <select value={updates.type ?? ""} onChange={(e) => handleUpdate("type", e.target.value)}>
            <option value="">— Keep existing —</option>
            {typeNames().map(t => <option key={t} value={t}>{labelize(t)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-mute">Status</label>
          <select value={updates.status ?? ""} onChange={(e) => handleUpdate("status", e.target.value)}>
            <option value="">— Keep existing —</option>
            {STATUSES.map(s => <option key={s} value={s}>{labelize(s)}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-mute">Dilution %</label>
          <input
            type="number"
            step="0.1"
            min="0.01"
            max="100"
            placeholder="— Keep existing —"
            value={updates.dilution ?? ""}
            onChange={(e) => handleUpdate("dilution", e.target.value)}
            className="rounded border border-ink-700 bg-ink-800 px-2.5 py-1 text-xs text-bright outline-none"
          />
        </div>

        <div className="flex flex-col gap-1 col-span-2">
          <label className="text-[11px] font-medium text-mute">Inventory Status</label>
          <select value={ownedValue} onChange={(e) => handleUpdate("owned", e.target.value)}>
            <option value="">— Keep existing —</option>
            <option value="1">Owned (In Lab)</option>
            <option value="0">Wishlist (Not bought yet)</option>
          </select>
        </div>
      </div>
    </Modal>
  );
}
