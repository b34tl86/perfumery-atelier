"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { restoreItems } from "@/app/actions";
import { useCan } from "./bench-prefs";

/**
 * Puts a deleted material back in the library from wherever it is seen: a
 * formula line, or the material's own dialog. Deleting only ever hid it, so
 * nothing about it was lost; this undoes the hiding.
 */
export function PutBackButton({
  material,
  className = "",
}: {
  material: { id: string; name: string };
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const canPutBack = useCan()("materials", "full");
  if (!canPutBack) return null;

  return (
    <button
      type="button"
      disabled={pending}
      title={failed ? "It could not be put back. Try again." : `Put ${material.name} back in your library`}
      onClick={(e) => {
        // Inside a hover card or a table row, the click is for this button only.
        e.stopPropagation();
        setFailed(false);
        start(async () => {
          try {
            await restoreItems("ingredients", [material.id]);
            router.refresh();
          } catch {
            setFailed(true);
          }
        });
      }}
      className={`tap rounded border border-ink-600 bg-ink-800 px-1.5 py-0.5 text-[11px] text-dim transition-colors hover:border-jade-dim hover:text-jade disabled:opacity-60 ${
        failed ? "border-danger/40 text-danger" : ""
      } ${className}`}
    >
      {pending ? "Putting back…" : failed ? "Try again" : "Put back in library"}
    </button>
  );
}
