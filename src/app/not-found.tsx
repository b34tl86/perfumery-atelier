import { LinkButton, PageHeader } from "@/components/ui";

/** An address that leads nowhere, or a record that no longer exists. */
export default function NotFound() {
  return (
    <div className="mx-auto mt-10 max-w-lg space-y-4">
      <PageHeader title="Not found" />
      <p className="text-dim">This page or record does not exist, or it was deleted.</p>
      <div className="flex gap-2">
        <LinkButton href="/" variant="primary">Back to the Bench</LinkButton>
        <LinkButton href="/deleted">Look in Deleted</LinkButton>
      </div>
    </div>
  );
}
