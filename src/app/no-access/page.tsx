import { requireSession } from "@/lib/auth";
import { RefreshLayout } from "@/components/RefreshLayout";
import { LinkButton, PageHeader } from "@/components/ui";

/** Where a refusal leads. Open to anybody signed in, whatever their permissions. */
export default async function NoAccessPage() {
  await requireSession();
  return (
    <div className="mx-auto mt-10 max-w-lg space-y-4">
      <RefreshLayout />
      <PageHeader big title="You do not have access" />
      <p className="text-dim">Ask the superadmin if you need this part of the bench.</p>
      <LinkButton href="/" variant="primary">Back to the Bench</LinkButton>
    </div>
  );
}
