import type { Source } from "@/lib/materialLookup";

/** Where looked-up values came from, or a warning that no page was read. */
export function LookupSources({ sources, fromMemory }: { sources: Source[]; fromMemory: boolean }) {
  if (fromMemory) return <p className="text-[11px] text-warn">No web page was read, so this is from the AI’s memory. Check figures against a data sheet.</p>;
  if (!sources.length) return null;
  return (
    <p className="break-words text-[11px] text-mute">
      Sources:{" "}
      {sources.map((s, i) => (
        <span key={s.url}>
          {i > 0 && ", "}
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-jade underline-offset-2 hover:underline">
            {s.title}
          </a>
        </span>
      ))}
    </p>
  );
}
