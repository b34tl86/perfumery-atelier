import Link from "next/link";
import type { Accord, Formula, Ingredient } from "@/db/schema";
import { Empty, NoteTag, Panel } from "./ui";
import { labelize } from "@/lib/format";
import { MaterialHover } from "./MaterialHover";

type Kind = "material" | "accord" | "formula";

const KIND_STYLE: Record<Kind, string> = {
  material: "border-ink-600 bg-ink-800 text-dim",
  accord: "border-gold-dim bg-gold/10 text-gold",
  formula: "border-top/30 bg-top/10 text-top",
};

/** Relative time, because "3d ago" reads faster than a date in a feed. */
function ago(iso: Date): string {
  const secs = Math.max(0, (Date.now() - iso.getTime()) / 1000);
  if (secs < 3600) return `${Math.round(secs / 60)}m`;
  if (secs < 86400) return `${Math.round(secs / 3600)}h`;
  if (secs < 2592000) return `${Math.round(secs / 86400)}d`;
  return `${Math.round(secs / 2592000)}mo`;
}

export function RecentlyAdded({
  ingredients,
  accords,
  formulas,
  limit = 5,
}: {
  ingredients: Ingredient[];
  accords: Accord[];
  formulas: Formula[];
  limit?: number;
}) {
  const items = [
    ...ingredients.map((i) => ({
      kind: "material" as Kind,
      id: i.id,
      name: i.name,
      href: `/ingredients?open=${i.id}`,
      sub: `${labelize(i.family)}`,
      note: i.note,
      at: i.createdAt,
    })),
    ...accords.map((a) => ({
      kind: "accord" as Kind,
      id: a.id,
      name: a.name,
      href: `/accords?open=${a.id}`,
      sub: `${a.components.length} materials`,
      note: null,
      at: a.createdAt,
    })),
    ...formulas.map((f) => ({
      kind: "formula" as Kind,
      id: f.id,
      name: `${f.name} v${f.version}`,
      href: `/formulas/${f.id}`,
      sub: f.status,
      note: null,
      at: f.createdAt,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);

  return (
    <Panel title={`Recently added — ${limit}`}>
      {items.length === 0 ? (
        <Empty>Nothing in the library yet.</Empty>
      ) : (
        <ul className="divide-y divide-ink-800">
          {items.map((it) => {
            const ing =
              it.kind === "material"
                ? ingredients.find((i) => i.id === it.id)
                : undefined;

            if (ing) {
              return (
                <li key={`${it.kind}-${it.id}`}>
                  <div className="flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-ink-850">
                    <span
                      className={`shrink-0 rounded border px-1 py-px text-[9px] uppercase tracking-wide ${KIND_STYLE[it.kind]}`}
                    >
                      mat
                    </span>
                    <div className="min-w-0 flex-1 truncate">
                      <MaterialHover material={ing} library={ingredients}>
                        <span className="cursor-pointer text-[12px] font-medium text-bright hover:text-gold">
                          {it.name}
                        </span>
                      </MaterialHover>
                    </div>
                    {it.note && <NoteTag note={it.note} />}
                    <span className="hidden shrink-0 text-[10px] text-mute sm:inline">
                      {it.sub}
                    </span>
                    <span className="num shrink-0 text-[10px] text-mute">
                      {ago(it.at)}
                    </span>
                  </div>
                </li>
              );
            }

            return (
              <li key={`${it.kind}-${it.id}`}>
                <Link
                  href={it.href}
                  className="flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-ink-850"
                >
                  <span
                    className={`shrink-0 rounded border px-1 py-px text-[9px] uppercase tracking-wide ${KIND_STYLE[it.kind]}`}
                  >
                    {it.kind === "accord" ? "acc" : "for"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-bright">
                    {it.name}
                  </span>
                  {it.note && <NoteTag note={it.note} />}
                  <span className="hidden shrink-0 text-[10px] text-mute sm:inline">
                    {it.sub}
                  </span>
                  <span className="num shrink-0 text-[10px] text-mute">
                    {ago(it.at)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
