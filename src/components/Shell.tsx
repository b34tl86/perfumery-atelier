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
    <div className={collapsed ? "lg:pl-[56px]" : "lg:pl-[200px]"}>
      {/* The faint scent glow behind every page's glass. */}
      <div aria-hidden className="ov-backdrop" />
      <main id="content" className="mx-auto max-w-[1600px] px-4 py-5 lg:px-6">{children}</main>
    </div>
  );
}

