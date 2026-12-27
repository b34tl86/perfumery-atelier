"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AuthError, AuthField, AuthLink, AuthShell, AuthSubmit } from "@/components/AuthShell";
import { Button } from "@/components/ui";
import type { LinkKind } from "@/lib/invites";
import { parseLinkHash } from "@/lib/linkHash";
import { acceptLink, openLink } from "./actions";
import type { LinkState } from "./state";

type Link = { kind: LinkKind; token: string };

const TITLES: Record<LinkKind, string> = { invite: "Create your account", reset: "Choose a new password" };

/** What is wrong, and the box it belongs to. */
const MISTAKES: Partial<Record<NonNullable<LinkState["error"]>, { box: string; text: string }>> = {
  name: { box: "name", text: "Enter your name." },
  short: { box: "password", text: "Use a password of at least 12 characters." },
  long: { box: "password", text: "Use a password of 128 characters or fewer." },
  same: { box: "password", text: "The password cannot be your email address." },
  mismatch: { box: "confirm", text: "The two passwords do not match." },
};

const onHashChange = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

let lastHash = "";
/** "Skip to content" changes the hash too; that must not close the form. */
const currentHash = () => {
  if (location.hash !== "#content") lastHash = location.hash;
  return lastHash;
};

export function LinkForm() {
  // Null on the server, which never sees the part after the #.
  const hash = useSyncExternalStore(onHashChange, currentHash, () => null);
  if (hash === null) return <AuthShell title="Your link">{null}</AuthShell>;
  const link = parseLinkHash(hash);
  // The key starts afresh when another link is pasted into the same tab.
  return link ? <OpenedLink key={hash} link={link} /> : <DeadLink />;
}

const focusOn = (element: HTMLElement | null) => element?.focus();

/** The end of the road for this link. Takes the focus, because the form that had it is gone. */
function Stopped({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <AuthShell title={title}>
      <div ref={focusOn} tabIndex={-1} className="flex flex-col gap-4 outline-none">
        {children}
      </div>
    </AuthShell>
  );
}

function DeadLink() {
  return (
    <Stopped title="This link does not work">
      <AuthError>This link has been used, cancelled or has expired. Ask for a new one.</AuthError>
      <AuthLink href="/login">Go to sign in</AuthLink>
    </Stopped>
  );
}

function OpenedLink({ link }: { link: Link }) {
  const [found, setFound] = useState<{ email: string } | "checking" | "dead" | "failed">("checking");

  useEffect(() => {
    let left = false;
    openLink(link.kind, link.token).then(
      (answer) => !left && setFound(answer ?? "dead"),
      () => !left && setFound("failed"),
    );
    return () => {
      left = true;
    };
  }, [link.kind, link.token]);

  if (found === "dead") return <DeadLink />;
  if (found === "failed") {
    return (
      <Stopped title="Your link">
        <AuthError>Something went wrong. Try again.</AuthError>
        <Button type="button" onClick={() => location.reload()} className="min-h-11">
          Try again
        </Button>
      </Stopped>
    );
  }
  if (found === "checking") {
    return (
      <AuthShell title="Your link">
        <p role="status" className="text-[13px] text-dim">
          Checking your link…
        </p>
      </AuthShell>
    );
  }
  return <PasswordForm link={link} email={found.email} />;
}

function PasswordForm({ link, email }: { link: Link; email: string }) {
  const [state, action, pending] = useActionState(acceptLink, {} as LinkState);
  const form = useRef<HTMLFormElement>(null);
  const mistake = state.error && MISTAKES[state.error];
  const invited = link.kind === "invite";

  useEffect(() => {
    if (!state.error) return;
    // Both passwords are empty again after a mistake, so typing starts at the first.
    const box = form.current?.elements.namedItem(state.error === "name" ? "name" : "password");
    if (box instanceof HTMLElement) box.focus();
  }, [state]);

  if (state.error === "dead") return <DeadLink />;
  if (state.error === "taken") {
    return (
      <Stopped title={TITLES.invite}>
        <AuthError>
          That email already has an account.{" "}
          <a href="/login" className="underline underline-offset-2">
            Sign in instead.
          </a>
        </AuthError>
      </Stopped>
    );
  }

  /** Ties a box to its hint and, when it is the one to correct, to the message. */
  const about = (box: string, hint?: string) => {
    const wrong = mistake?.box === box;
    const ids = [hint && `auth-${box}-hint`, wrong && "link-error"].filter(Boolean).join(" ");
    return { hint, "aria-invalid": wrong || undefined, "aria-describedby": ids || undefined };
  };

  return (
    <AuthShell title={TITLES[link.kind]} lede={invited ? undefined : "Your other devices will be signed out."}>
      <form ref={form} action={action} className="flex flex-col gap-4">
        <input type="hidden" name="kind" value={link.kind} />
        <input type="hidden" name="token" value={link.token} />
        {/* Tells a password manager whose password this is. It has no name, so it is not sent. */}
        <input type="email" autoComplete="username" value={email} readOnly hidden />
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-dim">Email</span>
          <span className="break-words text-[14px] text-bright">{email}</span>
        </div>
        {invited && (
          <AuthField
            key={`name-${state.name ?? ""}`}
            label="Name"
            type="text"
            name="name"
            required
            maxLength={120}
            autoComplete="name"
            autoFocus={!state.error}
            defaultValue={state.name}
            {...about("name")}
          />
        )}
        <AuthField
          label={invited ? "Password" : "New password"}
          type="password"
          name="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          autoFocus={!invited}
          {...about("password", "At least 12 characters. A few unrelated words work well.")}
        />
        <AuthField
          label={invited ? "Repeat password" : "Repeat new password"}
          type="password"
          name="confirm"
          required
          autoComplete="new-password"
          {...about("confirm")}
        />
        {mistake && <AuthError id="link-error">{mistake.text}</AuthError>}
        {state.error === "failed" && <AuthError>Something went wrong. Try again.</AuthError>}
        <AuthSubmit pending={pending} pendingLabel="Saving…">
          {invited ? "Create account" : "Set new password"}
        </AuthSubmit>
      </form>
    </AuthShell>
  );
}
