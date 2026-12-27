import { redirect } from "next/navigation";
import { pendingUser } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { CodeForm } from "../CodeForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Enter your code — Atelier" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await pendingUser();
  if (!user) redirect("/login");
  if (!user.totpEnabledAt) redirect("/login/setup");

  return (
    <AuthShell title="Enter your code" step={2}>
      <CodeForm next={typeof next === "string" ? next : ""} />
    </AuthShell>
  );
}
