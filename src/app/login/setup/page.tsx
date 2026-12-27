import { redirect } from "next/navigation";
import { pendingUser } from "@/lib/auth";
import { qrSvg } from "@/lib/qr";
import { otpauthUri, recoveryCodes } from "@/lib/totp";
import { ensureTotpSecret } from "@/lib/users";
import { AuthNotice, AuthShell } from "@/components/AuthShell";
import { CodeForm, CopyCodes } from "../CodeForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your code — Atelier" };

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[14px] font-medium text-bright">{title}</h2>
      {children}
    </section>
  );
}

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await pendingUser();
  if (!user) redirect("/login");
  if (user.totpEnabledAt) redirect("/login/verify");

  const secret = await ensureTotpSecret(user.id);
  const codes = recoveryCodes(secret);

  return (
    <AuthShell
      title="Set up your code"
      step={2}
      lede="From now on you sign in with your password and a code from an authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password."
    >
      <div className="flex flex-col gap-7">
        <Part title="1. Scan this with the app">
          <div
            role="img"
            aria-label="QR code for your authenticator app"
            className="size-48 self-center overflow-hidden rounded-md in-data-[scheme=atlas]:rounded-[2px]"
            // Drawn here from squares only; none of the text is in it.
            dangerouslySetInnerHTML={{ __html: qrSvg(otpauthUri(secret, user.email)) }}
          />
          <AuthNotice>Cannot scan it? Type this key into the app instead.</AuthNotice>
          <p className="num select-all break-words text-[13px] leading-relaxed text-bright">
            {secret.match(/.{1,4}/g)?.join(" ")}
          </p>
        </Part>
        <Part title="2. Save your recovery codes">
          <AuthNotice>If you lose your phone, each of these signs you in once. Keep them somewhere safe.</AuthNotice>
          <ul className="num grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] text-bright">
            {codes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
          <CopyCodes codes={codes} />
        </Part>
        <Part title="3. Finish">
          <CodeForm setup next={typeof next === "string" ? next : ""} />
        </Part>
      </div>
    </AuthShell>
  );
}
