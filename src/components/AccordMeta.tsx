"use client";

import { useState } from "react";
import type { Accord } from "@/db/schema";
import { saveAccord, convertAccordToFormula } from "@/app/actions";
import { Button, Info, InfoGrid, Panel, Unset } from "./ui";
import { CLASSIFICATIONS, FAMILIES, labelize } from "@/lib/format";

export function AccordMeta({
  accord,
}: {
  accord: Accord;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <Panel
      title="Accord details"
      right={
        editing ? (
          <span className="rounded-full border border-jade-dim bg-jade-muted px-2 py-0.5 text-[11px] font-medium text-jade">
            Editing
          </span>
        ) : (
          <div className="flex items-center gap-2">
            <form action={convertAccordToFormula}>
              <input type="hidden" name="id" value={accord.id} />
              <Button type="submit" variant="default" title="Convert to Formula">
                <svg className="w-4 h-4 mr-1.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                To Formula
              </Button>
            </form>
            <Button
              onClick={(e) => {
                e.preventDefault();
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
        <div className="space-y-3 p-3">
          <InfoGrid cols={2}>
            <Info label="Name">
              <span className="text-bright font-medium">{accord.name}</span>
            </Info>
                        <Info label="Class">
              {accord.classification ? <span className="text-dim">{accord.classification}</span> : <Unset />}
            </Info>
            <Info label="Family">
              <span className="text-dim">{labelize(accord.family)}</span>
            </Info>
            {(accord.sourceName || accord.sourceUrl) && (
              <Info label="Source" span={2}>
                <div className="flex flex-col">
                  {accord.sourceName && <span>{accord.sourceName}</span>}
                  {accord.sourceUrl && (
                    <a
                      href={accord.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-jade hover:underline truncate"
                    >
                      {accord.sourceUrl}
                    </a>
                  )}
                </div>
              </Info>
            )}
          </InfoGrid>

          <div className="border-t border-ink-700/60 pt-3">
            <Info label="Notes">
              {accord.notes ? (
                <div className="mt-1 whitespace-pre-wrap rounded border border-ink-700/70 bg-ink-900/40 p-2.5 text-[12px] text-bright/90">
                  {accord.notes}
                </div>
              ) : (
                <Unset />
              )}
            </Info>
          </div>
        </div>
      )}

      {editing && (
        <form action={async (fd) => {
          fd.set("id", accord.id);
          fd.set("components", JSON.stringify(accord.components));
          await saveAccord(fd);
          setEditing(false);
        }} className="space-y-3 p-3">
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
                {FAMILIES.map((f) => (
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

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" variant="primary">
              Save details
            </Button>
            <Button type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
