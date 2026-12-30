"use client";

import { useState } from "react";
import { Button } from "./ui";

type SaveResult = { ok: true } | { ok: false; error: string };

/**
 * The perfume's internal name, saved where its labels read it, from inside a
 * label dialog: Production saves it on the batch's oil, Inspired Oils on the oil.
 */
export function InternalNameField({
  saved,
  save,
  onSaved,
  hint,
}: {
  saved: string;
  save: (name: string) => Promise<SaveResult>;
  onSaved?: (name: string) => void;
  /** Where it is saved, shown under the field until a save. */
  hint: string;
}) {
  const [value, setValue] = useState(saved);
  const [current, setCurrent] = useState(saved);
  const [state, setState] = useState<"saving" | "saved" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setState("saving");
    setError(null);
    const res = await save(value).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    if (!res.ok) {
      setState(null);
      setError(res.error);
      return;
    }
    const name = value.trim();
    setCurrent(name);
    setState("saved");
    onSaved?.(name);
  };

  return (
    <div>
      <span className="mb-1 block text-[12px] text-dim">Internal name</span>
      <div className="flex gap-2">
        <input
          aria-label="Internal name"
          value={value}
          maxLength={120}
          onChange={(e) => {
            setValue(e.target.value);
            setState(null);
          }}
          placeholder="Your name for this perfume"
          className="min-w-0 flex-1 border border-ink-700 bg-ink-950 px-3 py-2 text-bright outline-none focus:border-jade"
        />
        <Button type="button" onClick={submit} disabled={state === "saving" || value.trim() === current.trim()}>
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save"}
        </Button>
      </div>
      <span className="mt-1 block text-[11px] text-mute" role="status">
        {error ? <span className="text-danger">{error}</span> : state === "saved" ? "Saved: labels print it from now on." : hint}
      </span>
    </div>
  );
}
