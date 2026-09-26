export const metadata = { title: "Offline — Atelier" };

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-lg font-semibold">No connection</h1>
      <p className="mt-2 text-xs text-mute">
        Atelier reads formulas straight from the database, so it needs a
        connection to show current data. Reopen once you are back online.
      </p>
    </div>
  );
}
