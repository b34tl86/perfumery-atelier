"use client";

import { useRef, useState, useTransition } from "react";
import {
  cancelInvitation, inviteUser, makeResetLink, removeUser, requireTwoStep, resetTwoStep, savePermissions, saveUser, signOutUser, switchUser,
} from "@/app/actions/users";
import { accessOf, INVITE_DEFAULT, MODULES, parsePermissions } from "@/lib/permissions";
import type { UserRow } from "@/lib/users";
import { Modal } from "./Modal";
import { Choice, PermissionGrid } from "./PermissionGrid";
import { Button, DeleteConfirmModal, Empty, Panel, Tag } from "./ui";

export type Invitation = { id: string; email: string; expiresAt: Date };
type Result = { ok: boolean; message: string };
/** A link just made. It lives in this page's memory only, and is gone once its window closes. */
type NewLink = { title: string; email: string; url: string; replaced: boolean };

const TWO_STEP = { required: "Required", optional: "Optional" } as const;
const box = "w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[13px] text-bright outline-none focus:border-jade pointer-coarse:min-h-11 pointer-coarse:text-[16px]";
const when = (date: Date) => new Date(date).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const linkFor = (hash: string) => window.location.origin + "/invite" + hash;

/** Every way of closing a window goes through this: it asks first when something would be lost. */
const closing = (loses: string | false, onClose: () => void) => () => {
  if (!loses || window.confirm(loses)) onClose();
};

/** Runs one action at a time and keeps its answer. */
function useRun() {
  const [busy, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const run = (work: () => Promise<Result | null>) => {
    setResult(null);
    start(async () => {
      setResult(await work().catch((): Result => ({ ok: false, message: "The app could not be reached. Try again." })));
    });
  };
  return { busy, result, run };
}

function Said({ result, className = "", ref }: { result: Result | null; className?: string; ref?: React.Ref<HTMLParagraphElement> }) {
  return <p ref={ref} role="status" tabIndex={ref ? -1 : undefined} className={`outline-none text-[12px] ${result?.ok ? "text-ok" : "text-warn"} ${className}`}>{result?.message}</p>;
}

/** Settings, Users: for the superadmin only. */
export function UsersPanel({ users, invites }: { users: UserRow[]; invites: Invitation[] }) {
  const [link, setLink] = useState<NewLink | null>(null);
  // The row as it was opened, for when the account is deleted in another tab meanwhile.
  const [managing, setManaging] = useState<UserRow | null>(null);
  const [permitting, setPermitting] = useState<UserRow | null>(null);
  const [deleted, setDeleted] = useState<Result | null>(null);
  const waiting = useRun();

  return (
    <div className="m-settings is-stack">
      <div>
        <InviteForm onLink={setLink} />

        <Panel title="Waiting">
          <div className="p-4">
            {invites.length === 0 && <Empty>No open invitations.</Empty>}
            <ul className="divide-y divide-ink-800">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1 basis-48 break-words text-[13px] text-bright">{i.email}</span>
                  <span className="text-[12px] text-dim">Expires {when(i.expiresAt)}</span>
                  <Button type="button" disabled={waiting.busy} aria-label={`Cancel the invitation for ${i.email}`} onClick={() => waiting.run(() => cancelInvitation(i.id))}>Cancel</Button>
                </li>
              ))}
            </ul>
            <Said result={waiting.result} />
          </div>
        </Panel>

        <Panel title="People">
          <div className="p-4">
            <ul className="divide-y divide-ink-800">
              {users.map((u) => (
                <li key={u.id} data-user={u.id} className="flex flex-wrap items-center gap-x-5 gap-y-1.5 py-3">
                  <div className="min-w-0 basis-full lg:flex-1 lg:basis-56">
                    <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-bright">
                      <span className="min-w-0 break-words">{u.name || u.email}</span>
                      {u.disabled && <Tag>Switched off</Tag>}
                    </p>
                    {u.name && <p className="break-words text-[12px] text-dim">{u.email}</p>}
                    {u.role !== "owner" && <p className="text-[12px] text-dim">{accessOf(parsePermissions(u.permissions))}</p>}
                  </div>
                  <span className="text-[12px] text-dim lg:w-24">{u.role === "owner" ? "Superadmin" : "User"}</span>
                  <span className="text-[12px] text-dim lg:w-36">Two-step: {u.twoStep ? "On" : u.twoStepRequired ? "Not set up" : "Optional"}</span>
                  <span className="text-[12px] text-dim lg:w-52">Last sign-in: {u.lastLoginAt ? when(u.lastLoginAt) : "Never"}</span>
                  <span className="flex flex-wrap gap-2 lg:w-52 lg:justify-end">
                    {u.role !== "owner" && <Button type="button" aria-label={`Edit permissions of ${u.name || u.email}`} onClick={() => { setDeleted(null); setPermitting(u); }}>Edit permissions</Button>}
                    {u.role !== "owner" && <Button type="button" aria-label={`Manage ${u.name || u.email}`} onClick={() => { setDeleted(null); setManaging(u); }}>Manage</Button>}
                  </span>
                </li>
              ))}
            </ul>
            {users.every((u) => u.role === "owner") && <p className="pt-3 text-[12px] text-dim">Nobody else has an account yet. Once somebody you invited has joined, Edit permissions is here next to their name.</p>}
            <Said result={deleted} />
          </div>
        </Panel>
      </div>

      {permitting && <PermissionsWindow key={permitting.id} user={users.find((u) => u.id === permitting.id) ?? permitting} onClose={() => setPermitting(null)} />}
      {managing && (
        <ManageWindow
          key={managing.id}
          user={users.find((u) => u.id === managing.id) ?? managing}
          onClose={() => setManaging(null)}
          onLink={(made) => { setManaging(null); setLink(made); }}
          onDeleted={(result) => { setManaging(null); setDeleted(result); }}
        />
      )}
      {link && <LinkWindow link={link} onClose={() => setLink(null)} />}
    </div>
  );
}

function InviteForm({ onLink }: { onLink: (link: NewLink) => void }) {
  const [email, setEmail] = useState("");
  const [permissions, setPermissions] = useState(INVITE_DEFAULT);
  const [twoStep, setTwoStep] = useState<keyof typeof TWO_STEP>("required");
  const { busy, result, run } = useRun();

  const create = () =>
    run(async () => {
      const made = await inviteUser(email, permissions, twoStep === "required");
      if (!made.ok) return made;
      onLink({ title: "Invitation link", email: email.trim().toLowerCase(), url: linkFor(made.hash), replaced: made.replaced });
      setEmail("");
      setPermissions(INVITE_DEFAULT);
      setTwoStep("required");
      return null;
    });

  return (
    <Panel title="Invite someone">
      <form noValidate className="flex flex-col gap-5 p-4" onSubmit={(e) => { e.preventDefault(); create(); }}>
        <label className="mb-0 flex max-w-md flex-col gap-1.5 text-[12px] font-medium text-dim">
          Email
          <input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={box} />
        </label>
        <PermissionGrid value={permissions} onChange={setPermissions} />
        <div className="max-w-md">
          <Choice label="Two-step sign-in" options={TWO_STEP} value={twoStep} onChange={setTwoStep} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-800 pt-4">
          <Said result={result} className="min-w-0 flex-1 basis-48" />
          <Button type="submit" variant="primary" disabled={busy || !email.trim()}>{busy ? "Working…" : "Create link"}</Button>
        </div>
      </form>
    </Panel>
  );
}

/** Shows a link once. Until it is copied, closing the window asks first. */
function LinkWindow({ link, onClose }: { link: NewLink; onClose: () => void }) {
  const [copied, setCopied] = useState<Result | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      // Missing altogether when the page is not on https.
      await navigator.clipboard.writeText(link.url);
      setCopied({ ok: true, message: "Copied." });
    } catch {
      field.current?.select();
      setCopied({ ok: false, message: "Could not copy. The link is selected: copy it by hand." });
    }
  };
  const close = closing(!copied?.ok && "The link was not copied. Close, and it is lost: it cannot be shown again.", onClose);
  return (
    <Modal
      open
      onClose={close}
      title={link.title}
      subtitle={<span className="break-words">For {link.email}</span>}
      width="card"
      footer={<Button type="button" className="ml-auto" onClick={close}>Done</Button>}
    >
      <div className="flex flex-col gap-3 px-4 pb-5 pt-2 sm:px-6">
        <div className="flex flex-wrap gap-2">
          <input ref={field} readOnly aria-label="Link" value={link.url} onFocus={(e) => e.target.select()} className={`${box} num min-w-0 flex-1 basis-56`} />
          <Button type="button" variant="primary" onClick={copy}>{copied?.ok ? "Copied" : "Copy link"}</Button>
        </div>
        <Said result={copied} />
        <div className="space-y-1 text-[13px] leading-relaxed text-dim">
          <p>Works once, for 72 hours.</p>
          <p>Send it to them yourself. It is not shown again.</p>
          {link.replaced && <p className="text-warn">The link you made for them before no longer works.</p>}
        </div>
      </div>
    </Modal>
  );
}

type Question = { title: string; text: string; button: string; danger?: boolean; work: () => Promise<Result | null> };

/** What one person may do, module by module. */
function PermissionsWindow({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const saved = parsePermissions(user.permissions);
  const [permissions, setPermissions] = useState(saved);
  const { busy, result, run } = useRun();
  const changed = MODULES.some(({ key }) => permissions[key] !== saved[key]);
  const close = closing(changed && "Your changes are not saved. Close without saving?", onClose);
  return (
    <Modal
      open
      onClose={close}
      title={`Permissions of ${user.name || user.email}`}
      subtitle="View: may look. Edit: may also add and change. Full: may also delete."
      width="md"
      steady
      footer={
        <>
          <Said result={result} className="min-w-0 flex-1 basis-40" />
          <Button type="button" onClick={close}>Close</Button>
          <Button type="button" variant="primary" disabled={busy || !changed} onClick={() => run(() => savePermissions(user.id, permissions))}>{busy ? "Working…" : "Save"}</Button>
        </>
      }
    >
      <div className="px-4 pb-5 pt-1"><PermissionGrid value={permissions} onChange={setPermissions} /></div>
    </Modal>
  );
}

function ManageWindow({ user, onClose, onLink, onDeleted }: {
  user: UserRow;
  onClose: () => void;
  onLink: (link: NewLink) => void;
  onDeleted: (result: Result) => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [twoStep, setTwoStep] = useState<keyof typeof TWO_STEP>(user.twoStepRequired ? "required" : "optional");
  const [question, setQuestion] = useState<Question | null>(null);
  const { busy, result, run } = useRun();
  /** Where the keyboard goes after a yes: the button that asked is off while it works. */
  const said = useRef<HTMLParagraphElement>(null);

  const who = user.name || user.email;
  const required = twoStep === "required";
  const newDetails = name.trim() !== user.name || email.trim().toLowerCase() !== user.email;
  const newRule = required !== user.twoStepRequired;
  const changed = newDetails || newRule;
  const close = closing(changed && "Your changes are not saved. Close without saving?", onClose);

  /** Saves what was changed, and stops at the first thing refused. What was typed stays. */
  const save = () =>
    run(async () => {
      let answer: Result = { ok: true, message: "Saved." };
      if (newDetails) answer = await saveUser(user.id, { name, email });
      if (answer.ok && newRule) answer = await requireTwoStep(user.id, required);
      return answer;
    });

  const questions: Question[] = [
    {
      title: `Make a reset link for ${who}?`,
      text: "They use it to choose a new password. The old password works until then.",
      button: "Reset link",
      work: async () => {
        const made = await makeResetLink(user.id);
        if (!made.ok) return made;
        onLink({ title: "Password reset link", email: user.email, url: linkFor(made.hash), replaced: made.replaced });
        return null;
      },
    },
    {
      title: `Reset two-step for ${who}?`,
      text: user.twoStepRequired ? "They are signed out, and set it up again when they next sign in." : "They are signed out. Their password is enough until they turn it on again.",
      button: "Reset two-step",
      work: () => resetTwoStep(user.id),
    },
    { title: `Sign ${who} out everywhere?`, text: "Every device they use is signed out. They can sign in again.", button: "Sign out everywhere", work: () => signOutUser(user.id) },
    user.disabled
      ? { title: `Switch ${who} on?`, text: "They can sign in again, with the same password.", button: "Switch on", work: () => switchUser(user.id, true) }
      : { title: `Switch ${who} off?`, text: "They are signed out, and cannot sign in until you switch them on.", button: "Switch off", work: () => switchUser(user.id, false) },
  ];
  const remove: Question = {
    title: `Delete ${who}?`,
    text: "Their work stays. This cannot be undone.",
    button: "Delete user",
    danger: true,
    work: async () => {
      const answer = await removeUser(user.id);
      if (answer.ok) onDeleted(answer);
      return answer;
    },
  };

  return (
    <Modal
      open
      onClose={close}
      title={who}
      subtitle={user.disabled ? "Switched off" : undefined}
      width="md"
      steady
      footer={
        <>
          <Said ref={said} result={result} className="min-w-0 flex-1 basis-40" />
          <Button type="button" onClick={close}>Close</Button>
          <Button type="submit" form="manage-user" variant="primary" disabled={busy || !changed}>{busy ? "Working…" : "Save"}</Button>
        </>
      }
    >
      <form id="manage-user" noValidate className="flex flex-col gap-5 px-4 pb-5 pt-1" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="mb-0 flex flex-col gap-1.5 text-[12px] font-medium text-dim">
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" className={box} />
          </label>
          <label className="mb-0 flex flex-col gap-1.5 text-[12px] font-medium text-dim">
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} className={box} />
          </label>
        </div>
        <div>
          <Choice label="Two-step sign-in" options={TWO_STEP} value={twoStep} onChange={setTwoStep} />
          {newRule && required && !user.twoStep && (
            <p className="text-[12px] leading-relaxed text-warn">They have not set it up. Once you save, their next click signs them out, and they set it up when they sign in.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-ink-800 pt-4">
          {questions.map((q) => (
            <Button key={q.button} type="button" disabled={busy || (q.button === "Reset two-step" && !user.twoStep) || (q.button === "Reset link" && changed)} onClick={() => setQuestion(q)}>{q.button}</Button>
          ))}
          {changed && <p className="basis-full text-[12px] text-dim">Save your changes before making a reset link.</p>}
        </div>
        <div className="border-t border-ink-800 pt-4">
          <Button type="button" variant="danger" disabled={busy} onClick={() => setQuestion(remove)}>{remove.button}</Button>
        </div>
      </form>

      <DeleteConfirmModal
        open={question !== null}
        title={question?.title}
        subtitle={question?.text}
        confirmLabel={question?.button}
        danger={question?.danger ?? false}
        count={1}
        loading={busy}
        onCancel={() => setQuestion(null)}
        onConfirm={() => {
          if (!question) return;
          setQuestion(null);
          said.current?.focus();
          run(question.work);
        }}
      />
    </Modal>
  );
}
