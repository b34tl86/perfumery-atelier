"use client";

import Link from "next/link";
import type { Formula } from "@/db/schema";
import { deleteFormula, saveFormulaMeta } from "@/app/actions";
import { Button, Panel } from "./ui";

export function FormulaMeta({
  formula,
  formulas,
}: {
  formula: Formula;
  formulas: Formula[];
}) {
  const parent = formulas.find((f) => f.id === formula.parentId);
  const children = formulas.filter((f) => f.parentId === formula.id);

  return (
    <Panel title="Brief & lineage">
      {/*
        Only the written fields are posted. Carrying components and
        concentration from this panel would overwrite whatever the bench has
        unsaved — the panel renders from the server's copy, not the bench's.
      */}
      <form action={saveFormulaMeta} className="space-y-2.5 p-3">
        <input type="hidden" name="id" value={formula.id} />
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label>Name</label>
            <input name="name" defaultValue={formula.name} required />
          </div>
          <div>
            <label>Code</label>
            <input name="code" defaultValue={formula.code ?? ""} />
          </div>
        </div>
        <div>
          <label>Brief</label>
          <textarea name="brief" defaultValue={formula.brief ?? ""} rows={3} />
        </div>
        <div>
          <label>Bench notes</label>
          <textarea name="notes" defaultValue={formula.notes ?? ""} rows={3} />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary">
            Save brief
          </Button>
          <span className="ml-auto">
            <Button type="submit" variant="danger" formAction={deleteFormula} formNoValidate>
              Delete formula
            </Button>
          </span>
        </div>
      </form>

      {(parent || children.length > 0) && (
        <div className="border-t border-ink-700 px-3 py-2 text-[11px]">
          {parent && (
            <div className="text-mute">
              Branched from{" "}
              <Link href={`/formulas/${parent.id}`} className="text-gold hover:underline">
                {parent.name} v{parent.version}
              </Link>{" "}
              <Link
                href={`/formulas/compare?a=${parent.id}&b=${formula.id}`}
                className="text-mute hover:text-gold"
              >
                (compare)
              </Link>
            </div>
          )}
          {children.length > 0 && (
            <div className="mt-1 text-mute">
              Branches:{" "}
              {children.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/formulas/${c.id}`} className="text-gold hover:underline">
                    v{c.version}
                  </Link>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
