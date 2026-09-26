"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "./nav-store";

/**
 * Offsets the page by the sidebar's width. It reads the same store the sidebar
 * does, so collapsing moves both together without a layout provider.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <div className={collapsed ? "lg:pl-14" : "lg:pl-52"}>
      <main className="mx-auto max-w-[1600px] px-3 py-3">{children}</main>
    </div>
  );
}
