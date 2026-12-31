import { LinkButton, PageHeader } from "@/components/ui";
import { currentUser, permissionsOf } from "@/lib/auth";
import { allows } from "@/lib/permissions";

/** An address that leads nowhere, or a record that no longer exists. */
export default async function NotFound() {
  const user = await currentUser();
  const p = user && permissionsOf(user);
  return (
    <div className="mx-auto mt-10 max-w-lg space-y-4">
      <PageHeader big title="Not found" />
      <p className="text-dim">This page or record does not exist, or it was deleted.</p>
      <div className="flex gap-2">
        <LinkButton href="/" variant="primary">Back to the Bench</LinkButton>
        {p && (["materials", "formulas", "accords", "oils", "production"] as const).some((m) => allows(p, m, "view")) && <LinkButton href="/deleted">Look in Deleted</LinkButton>}
      </div>
    </div>
  );
}
