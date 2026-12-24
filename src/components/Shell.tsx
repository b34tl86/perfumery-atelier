"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "./nav-store";

/**
 * Offsets the page by either the expanded floating sidebar (264px) or the
 * minimized anodized icon rail (72px). Both read the same collapse store.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <div
      className={`min-h-dvh p-2.5 transition-[padding] duration-200 ease-out lg:p-3 ${
        collapsed ? "lg:pl-[96px]" : "lg:pl-[288px]"
      }`}
    >
      <main
        id="content"
        className="m-stage-pane mx-auto min-h-[calc(100dvh-24px)] max-w-[1640px] px-4 py-5 lg:px-7 lg:py-6"
      >
        {children}
      </main>
    </div>
  );
}
