import Link from "next/link";
import type { Accord, Ingredient, FormulaSummary } from "@/db/schema";
import { Empty, NoteTag, Panel } from "./ui";
import { labelize } from "@/lib/format";

type Kind = "material" | "accord" | "formula";

const KIND_STYLE: Record<Kind, string> = {
  material: "border-ink-600 bg-ink-800 text-dim",
  accord: "border-jade-dim bg-jade-muted text-jade",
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
  formulas: FormulaSummary[];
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
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              <Link
                href={it.href}
                className="flex items-center gap-2 px-3 py-1.5 transition-colors hover:bg-ink-850"
              >
                <span
                  className={`shrink-0 rounded border px-1 py-px text-[11px] uppercase tracking-wide ${KIND_STYLE[it.kind]}`}
                >
                  {it.kind === "material" ? "mat" : it.kind === "accord" ? "acc" : "for"}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-bright">{it.name}</span>
                {it.note && <NoteTag note={it.note} />}
                <span className="hidden shrink-0 text-[11px] text-mute sm:inline">{it.sub}</span>
                <span className="num shrink-0 text-[11px] text-mute">{ago(it.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
