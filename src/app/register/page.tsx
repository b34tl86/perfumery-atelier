import { redirect } from "next/navigation";
import { hasSession } from "@/lib/auth";
import { authConfigured, setupCodeConfigured } from "@/lib/session";
import { countUsers } from "@/lib/users";
import { AuthError, AuthField, AuthNotice, AuthShell, AuthSubmit } from "@/components/AuthShell";
import { register } from "@/app/login/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create your account — Atelier" };

const MESSAGES: Record<string, string> = {
  code: "That setup code is not right.",
  email: "Enter a valid email address.",
  short: "Use a password of at least 12 characters.",
  long: "Use a password of 128 characters or fewer.",
  same: "The password cannot be your email address.",
  mismatch: "The two passwords do not match.",
  wait: "Too many attempts. Wait fifteen minutes and try again.",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  if (await hasSession()) redirect("/");

  if (!authConfigured() || !setupCodeConfigured()) {
    return (
      <AuthShell title="The bench is locked">
        <AuthNotice>
          Sign-up is not set up yet. Set AUTH_SECRET (32 characters or more) and ATELIER_SETUP_CODE (12
          characters or more) in the environment, then redeploy.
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
  // One account, ever. Once it exists this page has nothing to offer.
  if (accounts > 0) redirect("/login");

  return (
    <AuthShell
      title="Create your account"
      lede="This is the only account this bench will have. Once it exists, sign-up closes."
    >
      <form action={register} className="flex flex-col gap-4">
        <AuthField label="Name" type="text" name="name" autoComplete="name" maxLength={120} autoFocus />
        <AuthField label="Email" type="email" name="email" required autoComplete="username" />
        <AuthField
          label="Password"
          type="password"
          name="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          hint="At least 12 characters. A few unrelated words work well."
        />
        <AuthField
          label="Repeat password"
          type="password"
          name="confirm"
          required
          autoComplete="new-password"
        />
        <AuthField
          label="Setup code"
          type="password"
          name="setupCode"
          required
          autoComplete="off"
          hint="The value of ATELIER_SETUP_CODE in this deployment. It proves the bench is yours."
        />
        {error && MESSAGES[error] && <AuthError>{MESSAGES[error]}</AuthError>}
        <AuthSubmit>Create account</AuthSubmit>
      </form>
    </AuthShell>
  );
}
