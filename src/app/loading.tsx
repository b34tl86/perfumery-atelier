/** Shown while a page's data is read: the page's rough shape, still. */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      {/* Without JavaScript this is as far as any page gets: a script puts the real one in place. */}
      <noscript>
        <p className="text-bright">This page needs JavaScript. Turn it on, then open the page again.</p>
      </noscript>
      <p className="text-dim">Loading…</p>
      <div className="ov-card h-14" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="ov-card h-80" />
        <div className="ov-card h-80" />
      </div>
    </div>
  );
}
