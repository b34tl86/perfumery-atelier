"use client";

import { startTransition, useState } from "react";
import type { Accord } from "@/db/schema";
import { saveAccord, convertAccordToFormula } from "@/app/actions";
import { Button, Panel } from "./ui";
import { CLASSIFICATIONS, labelize } from "@/lib/format";
import { familyNames } from "@/lib/materialLists";
import { useCan } from "./bench-prefs";
import { useOpenedVersion } from "./useOpenedVersion";

export function AccordMeta({
  accord,
}: {
  accord: Accord;
}) {
  const canEdit = useCan()("accords", "edit");
  const [editing, setEditing] = useState(false);
  const { rev, startFrom } = useOpenedVersion(accord, ["name", "classification", "family", "sourceName", "sourceUrl", "notes"]);
  const [refused, setRefused] = useState("");

  return (
    <Panel
      title="Details & notes"
      className="flex h-full flex-col"
      right={
        editing ? (
          <span className="rounded-full border border-jade-dim bg-jade-muted px-2 py-0.5 text-[11px] font-medium text-jade">
            Editing
          </span>
        ) : canEdit && (
          <div className="flex items-center gap-2">
            <Button
              onClick={(e) => {
                e.preventDefault();
                startFrom(accord);
                setRefused("");
                setEditing(true);
              }}
            >
              Edit details
            </Button>
          </div>
        )
      }
    >
      {!editing && (
        /* Laid out like the formula's brief: the name, what it is, then its notes, scrolling within the card. */
        <div className="custom-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5">
          <h3 className="text-[18px] font-medium leading-snug text-bright">{accord.name}</h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-dim">
              {accord.classification || "Original"}
            </span>
            <span className="rounded border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-dim">
              {labelize(accord.family)}
            </span>
            {accord.sourceName && <span className="text-mute">from <span className="text-bright">{accord.sourceName}</span></span>}
          </div>
          {accord.notes ? (
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-dim">{accord.notes}</p>
          ) : (
            <p className="text-[11px] text-mute">No notes yet.{canEdit && " Use Edit details to describe this accord."}</p>
          )}
          {accord.sourceUrl && (
            <a href={accord.sourceUrl} target="_blank" rel="noreferrer" className="block truncate text-[11px] text-jade hover:underline">
              {accord.sourceUrl}
            </a>
          )}
        </div>
      )}

      {editing && (
        <form action={async (fd) => {
          fd.set("id", accord.id);
          fd.set("rev", rev);
          fd.set("components", JSON.stringify(accord.components));
          const res = await saveAccord(fd);
          // Closes when the page shows what was saved, so the next save starts from it.
          if (res.ok) startTransition(() => setEditing(false));
          else setRefused(res.error);
        }} // After an action React puts a form back as it was. A refused save keeps what was typed.
        onReset={(e) => e.preventDefault()} className="custom-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label>Name</label>
              <input name="name" defaultValue={accord.name} required />
            </div>
                        <div>
              <label>Class</label>
              <select name="classification" defaultValue={accord.classification ?? "Original"}>
                {CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Family</label>
              <select name="family" defaultValue={accord.family ?? "woody"}>
                {familyNames().map((f) => (
                  <option key={f} value={f}>
                    {labelize(f)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label>Source name</label>
              <input name="sourceName" defaultValue={accord.sourceName ?? ""} placeholder="e.g. Perfumer's Apprentice" />
            </div>
            <div>
              <label>Source URL</label>
              <input name="sourceUrl" defaultValue={accord.sourceUrl ?? ""} placeholder="https://..." />
            </div>
          </div>
          <div>
            <label>Notes</label>
            <textarea name="notes" defaultValue={accord.notes ?? ""} rows={3} />
          </div>

          {refused && <p role="alert" className="text-[12px] text-danger">{refused}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="button" className="ml-auto" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md">
              Save details
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
