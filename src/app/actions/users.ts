"use server";

import { revalidatePath } from "next/cache";
import type { User } from "@/db/schema";
import { isOwner, requireOwner } from "@/lib/auth";
import { cancelInvite, createLink, hasOpenLink } from "@/lib/invites";
import { parsePermissions, type Permissions } from "@/lib/permissions";
import {
  Email,
  clearTotp,
  deleteUser,
  endSessions,
  findUserByEmail,
  findUserById,
  normalEmail,
  setDisabled,
  setPermissions,
  setTwoStepRequired,
  updateUser,
} from "@/lib/users";

/*
 * Settings, Users: the superadmin invites people and manages their accounts.
 * A link's token is in the answer to whoever asked for it and nowhere else.
 */

type Result = { ok: boolean; message: string };
/** `replaced`: an earlier link for the same email was still open, and has stopped working. */
type LinkResult = { ok: true; hash: string; replaced: boolean } | { ok: false; message: string };

const refuse = (message: string) => ({ ok: false as const, message });

/** Does the work on somebody else's account. The superadmin's own is managed in My account. */
async function onUser<T>(id: unknown, work: (user: User) => Promise<T>) {
  const user = typeof id === "string" && id ? await findUserById(id) : null;
  if (user && isOwner(user)) return refuse("The superadmin's account cannot be changed here.");
  const answer = user ? await work(user) : refuse("This user no longer exists.");
  revalidatePath("/settings");
  return answer;
}

const readEmail = (typed: unknown): string | null => {
  const email = typeof typed === "string" ? normalEmail(typed) : "";
  return Email.safeParse(email).success ? email : null;
};

const BAD_EMAIL = "That is not a full email address.";

export async function inviteUser(email: string, permissions: Permissions, twoStepRequired: boolean): Promise<LinkResult> {
  const owner = await requireOwner();
  const to = readEmail(email);
  if (!to) return refuse(BAD_EMAIL);
  if (await findUserByEmail(to)) return refuse("That email already has an account.");
  const replaced = await hasOpenLink("invite", to);
  const token = await createLink({
    kind: "invite",
    email: to,
    createdBy: owner.id,
    permissions: JSON.stringify(parsePermissions(permissions)),
    // Anything but a clear no asks for more, not less.
    twoStepRequired: twoStepRequired !== false,
  });
  revalidatePath("/settings");
  return { ok: true, hash: `#invite.${token}`, replaced };
}

export async function makeResetLink(userId: string): Promise<LinkResult> {
  const owner = await requireOwner();
  return onUser(userId, async ({ email }) => {
    const replaced = await hasOpenLink("reset", email);
    const token = await createLink({ kind: "reset", email, createdBy: owner.id });
    return { ok: true, hash: `#reset.${token}`, replaced };
  });
}

export async function cancelInvitation(id: string): Promise<Result> {
  await requireOwner();
  const cancelled = typeof id === "string" && (await cancelInvite(id));
  revalidatePath("/settings");
  return cancelled ? { ok: true, message: "Invitation cancelled. Its link no longer works." } : refuse("That invitation was already used, cancelled or has expired.");
}

export async function savePermissions(userId: string, permissions: Permissions): Promise<Result> {
  await requireOwner();
  return onUser(userId, async ({ id }) => {
    await setPermissions(id, JSON.stringify(parsePermissions(permissions)));
    return { ok: true, message: "Saved. It counts from their next click." };
  });
}

export async function switchUser(id: string, on: boolean): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    await setDisabled(user.id, on !== true);
    return { ok: true, message: on === true ? "Switched on. They can sign in again." : "Switched off. They are signed out and cannot sign in." };
  });
}

export async function resetTwoStep(id: string): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    await clearTotp(user.id);
    return { ok: true, message: user.twoStepRequired ? "Two-step was reset. They set it up again when they next sign in." : "Two-step was reset. Their password is enough until they turn it on again." };
  });
}

export async function saveUser(id: string, to: { name: string; email: string }): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    const name = typeof to?.name === "string" ? to.name.trim().slice(0, 120) : "";
    const email = readEmail(to?.email);
    if (!name) return refuse("Enter a name.");
    if (!email) return refuse(BAD_EMAIL);
    if ((await updateUser(user.id, { name, email })) === "taken") return refuse("Another account already uses that email.");
    return { ok: true, message: "Saved." };
  });
}

export async function requireTwoStep(id: string, required: boolean): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    await setTwoStepRequired(user.id, required !== false);
    return { ok: true, message: "Saved. It counts from their next click." };
  });
}

export async function signOutUser(id: string): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    await endSessions(user.id);
    return { ok: true, message: "Signed out everywhere." };
  });
}

export async function removeUser(id: string): Promise<Result> {
  await requireOwner();
  return onUser(id, async (user) => {
    await deleteUser(user.id);
    return { ok: true, message: `${user.name || user.email} was deleted.` };
  });
}
