"use client";

import { useEffect, useRef, useState } from "react";
import { saveShoppingLines } from "@/app/actions/shopping";
import { applyChanges, joinChanges, type ShoppingChanges, type ShoppingList } from "./shoppingList";

/** Where marks were kept before the account held them. Read once, then emptied. */
const OLD_KEYS = { ordered: "perfumery_ordered_materials", removed: "perfumery_removed_materials" } as const;

/** The shopping list on this screen, saved to the account as it changes. Somebody who may only look changes their own screen. */
export function useShoppingList(start: () => ShoppingList, canSave: boolean) {
  const [list, setList] = useState(start);
  const unsaved = useRef<ShoppingChanges>({});
  const saving = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);
  /** One save at a time, in order. What is typed meanwhile goes in the next one. */
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    while (Object.keys(unsaved.current).length > 0) {
      const sending = unsaved.current;
      unsaved.current = {};
      const ok = await saveShoppingLines(sending).then((r) => r.ok, () => false);
      setSaveFailed(!ok);
      if (!ok) {
        unsaved.current = joinChanges(sending, unsaved.current);
        break;
      }
    }
    saving.current = false;
  };
  const change = (changes: ShoppingChanges) => {
    setList((prev) => applyChanges(prev, changes));
    if (!canSave) return;
    unsaved.current = joinChanges(unsaved.current, changes);
    void save();
  };

  // Marks this browser kept from before are added to the account once.
  useEffect(() => {
    if (!canSave) return;
    try {
      const changes: ShoppingChanges = {};
      for (const field of ["ordered", "removed"] as const) {
        const ids: unknown = JSON.parse(localStorage.getItem(OLD_KEYS[field]) ?? "[]");
        if (!Array.isArray(ids)) continue;
        for (const id of ids) if (typeof id === "string" && !list[id]?.[field]) changes[id] = { ...changes[id], [field]: true };
      }
      const forget = () => Object.values(OLD_KEYS).forEach((key) => localStorage.removeItem(key));
      if (Object.keys(changes).length === 0) return forget();
      saveShoppingLines(changes).then((r) => {
        if (!r.ok) return;
        forget();
        setList((prev) => applyChanges(prev, changes));
      }, () => {});
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saving.current || Object.keys(unsaved.current).length > 0) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return { list, change, saveFailed, retry: () => void save() };
}
