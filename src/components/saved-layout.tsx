"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { LAYOUT_COOKIE, fromLayout, layoutText, type SavedLayout } from "@/lib/layoutCookie";

const LayoutContext = createContext<SavedLayout>({});

/** Copies the choices to the cookie. Called after each change, and once per visit for choices older than the cookie. */
export function copyLayout() {
  try {
    document.cookie = `${LAYOUT_COOKIE}=${layoutText(Object.entries(localStorage))}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* Storage is blocked: there is nothing to copy. */
  }
}

export function LayoutProvider({ value, children }: { value: SavedLayout; children: ReactNode }) {
  useEffect(copyLayout, []);
  return <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>;
}

/** What the server knew of a localStorage key, for the first render of a store. */
export const useFromLayout = (key: string) => fromLayout(useContext(LayoutContext), key);
