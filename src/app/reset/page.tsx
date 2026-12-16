import { redirect } from "next/navigation";
import { hasSession } from "@/lib/auth";
import { authConfigured, setupCodeConfigured } from "@/lib/session";
import { AuthError, AuthField, AuthNotice, AuthShell, AuthSubmit } from "@/components/AuthShell";
import { resetPassword } from "@/app/login/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reset password — Atelier" };

const MESSAGES: Record<string, string> = {
  code: "That setup code is not right.",
  email: "No account uses that email.",
  short: "Use a password of at least 12 characters.",
  long: "Use a password of 128 characters or fewer.",
  same: "The password cannot be your email address.",
  mismatch: "The two passwords do not match.",
  wait: "Too many attempts. Wait fifteen minutes and try again.",
};

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (await hasSession()) redirect("/");

  if (!authConfigured() || !setupCodeConfigured()) {
    return (
      <AuthShell title="Reset is not available">
        <AuthNotice>
          Resetting a password needs ATELIER_SETUP_CODE (12 characters or more) in the environment.
        </AuthNotice>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Reset your password" lede="The setup code proves the bench is yours. Other devices will be signed out.">
      <form action={resetPassword} className="flex flex-col gap-4">
        <AuthField label="Email" type="email" name="email" required autoComplete="username" autoFocus />
        <AuthField
          label="Setup code"
          type="password"
          name="setupCode"
          required
          autoComplete="off"
          hint="The value of ATELIER_SETUP_CODE in this deployment."
        />
        <AuthField
          label="New password"
          type="password"
          name="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          hint="At least 12 characters."
        />
        <AuthField label="Repeat new password" type="password" name="confirm" required autoComplete="new-password" />
        {error && MESSAGES[error] && <AuthError>{MESSAGES[error]}</AuthError>}
        <AuthSubmit>Set new password</AuthSubmit>
        <a href="/login" className="self-start text-[11px] text-dim underline hover:text-bright">
          Back to sign in
        </a>
      </form>
    </AuthShell>
  );
}
