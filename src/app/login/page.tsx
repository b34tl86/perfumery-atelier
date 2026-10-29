import { redirect } from "next/navigation";
import { hasSession } from "@/lib/auth";
import { authConfigured, devLoginEnabled } from "@/lib/session";
import { devSignIn } from "./actions";
import { countUsers } from "@/lib/users";
import { AuthNotice, AuthShell } from "@/components/AuthShell";
import { SignInForm } from "./SignInForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Atelier" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  if (await hasSession()) redirect("/");

  if (!authConfigured()) {
    return (
      <AuthShell title="The bench is locked">
        <AuthNotice>
          Sign-in is not set up yet. Set AUTH_SECRET (32 characters or more) in the environment, then
          redeploy.
        </AuthNotice>
      </AuthShell>
    );
  }

  if (devLoginEnabled()) {
    return (
      <AuthShell title="Local development">
        <form action={devSignIn} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
          <p className="text-sm text-dim">Running under npm run dev with ATELIER_DEV_LOGIN=1. Nothing is stored.</p>
          <button type="submit" className="min-h-11 rounded-lg bg-jade px-4 font-medium text-ink-950 hover:opacity-90">
            Continue as local dev
          </button>
        </form>
      </AuthShell>
    );
  }

  const accounts = await countUsers();
  if (accounts === null) {
    return (
      <AuthShell title="The bench is locked">
        <AuthNotice>
          The accounts table does not exist yet. Run scripts/create-users-table.sql against the database,
          then reload this page.
        </AuthNotice>
      </AuthShell>
    );
  }
  if (accounts === 0) redirect("/register");

  return (
    <AuthShell title="Sign in to your bench">
      <SignInForm next={typeof next === "string" ? next : ""} />
    </AuthShell>
  );
}
