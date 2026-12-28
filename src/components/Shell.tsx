"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "./nav-store";
import { ScrollJump } from "./ScrollJump";

/**
 * The app frame: sidebar (264px) or icon rail (76px) and page, together at most
 * 1760px wide and centred. `.app-frame` and `.app-side` in globals.css keep the
 * fixed sidebar on the frame's left edge.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return (
    <div
      className={`app-frame min-h-dvh p-2.5 transition-[padding] duration-200 ease-out min-[761px]:p-3.5 ${
        collapsed ? "min-[761px]:pl-[104px]" : "min-[761px]:pl-[292px]"
      }`}
    >
      <main
        id="content"
        className="m-stage-pane min-h-[calc(100dvh-28px)] px-4 pb-6 pt-[18px] min-[761px]:px-7 min-[761px]:pb-8 min-[761px]:pt-[26px]"
      >
        {children}
        <ScrollJump />
      </main>
    </div>
  );
}
