import type { ReactNode } from "react";
import type { Perfume } from "@/lib/bottleLots";

/** Today where the person is, for a date box. */
export const localToday = () => new Date().toLocaleDateString("en-CA");

export function Field({ label, htmlFor, className = "", children }: { label: string; htmlFor: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

export const Refusal = ({ children }: { children: string }) => (children ? <p role="alert" className="rounded-[12px] border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">{children}</p> : null);

/** The perfumes to choose from, formulas and oils apart. `kept` is one that is on the order but not in the library any more. */
export function PerfumeOptions({ perfumes, kept }: { perfumes: Perfume[]; kept?: { value: string; label: string } }) {
  const group = (label: string, kind: Perfume["kind"]) => {
    const of = perfumes.filter((p) => p.kind === kind);
    return of.length > 0 && <optgroup label={label}>{of.map((p) => <option key={p.id} value={`${p.kind}:${p.id}`}>{p.title === p.name ? p.name : `${p.title} (${p.name})`}</option>)}</optgroup>;
  };
  return (
    <>
      <option value="">Choose…</option>
      {kept && !perfumes.some((p) => `${p.kind}:${p.id}` === kept.value) && <option value={kept.value}>{kept.label}</option>}
      {group("Formulas", "formula")}
      {group("Inspired oils", "oil")}
    </>
  );
}
