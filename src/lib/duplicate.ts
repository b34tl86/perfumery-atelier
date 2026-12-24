/** "Rose (copy)", then "Rose (copy 2)": the first name nothing else has. */
export function copyName(name: string, taken: readonly string[]): string {
  const base = name.replace(/ \(copy(?: \d+)?\)$/i, "");
  const used = new Set(taken.map((t) => t.toLowerCase()));
  for (let n = 1; ; n++) {
    const next = `${base} (copy${n > 1 ? ` ${n}` : ""})`;
    if (!used.has(next.toLowerCase())) return next;
  }
}

/** A separate formula or accord with the same composition: version 1 and concept, whatever the original had reached. */
export function copyOf<T extends { id: string; name: string; code?: string | null }>(src: T, id: string, taken: readonly string[], now: Date) {
  return {
    ...src,
    id,
    name: copyName(src.name, taken),
    ...("code" in src ? { code: null } : {}),
    version: 1,
    status: "concept",
    parentId: null,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}
