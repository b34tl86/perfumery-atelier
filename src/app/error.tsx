"use client";

import { Button } from "@/components/ui";

/**
 * What a page shows when it fails to render, most often because the database
 * could not be reached. The raw error is never printed: it can carry SQL or
 * connection details. The digest is, so the matching server log can be found.
 */
export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <section role="alert" className="ov-card mx-auto mt-10 max-w-lg space-y-3 p-6">
      <h1 className="font-display text-[20px] font-semibold text-bright">Something went wrong loading this page.</h1>
      <p className="text-dim">The data could not be read. It may be a brief connection problem.</p>
      <div className="flex items-center gap-3 pt-1">
        <Button variant="primary" size="md" onClick={() => retry()}>
          Try again
        </Button>
        {error.digest && <span className="num text-[11px] text-mute">Reference {error.digest}</span>}
      </div>
    </section>
  );
}
