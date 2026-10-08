import { redirect } from "next/navigation";
import { hasSession } from "@/lib/auth";
import { authConfigured } from "@/lib/session";
import { countUsers } from "@/lib/users";
import { AuthError, AuthField, AuthNotice, AuthShell, AuthSubmit } from "@/components/AuthShell";
import { signIn } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Atelier" };

const MESSAGES: Record<string, string> = {
  wrong: "That email and password do not match an account.",
  wait: "Too many attempts. Wait fifteen minutes and try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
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
      <form action={signIn} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
        <AuthField label="Email" type="email" name="email" required autoFocus autoComplete="username" />
        <AuthField label="Password" type="password" name="password" required autoComplete="current-password" />
        {error && MESSAGES[error] && <AuthError>{MESSAGES[error]}</AuthError>}
        <AuthSubmit>Sign in</AuthSubmit>
      </form>
    </AuthShell>
  );
}
