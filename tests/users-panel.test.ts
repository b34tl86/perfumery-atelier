import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PermissionGrid } from "../src/components/PermissionGrid";
import { parseLinkHash } from "../src/lib/linkHash";
import { ALL_FULL, INVITE_DEFAULT, accessOf, MODULES, parsePermissions, type Permissions } from "../src/lib/permissions";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8").replace(/\r\n/g, "\n");

/* ---- The grid */

const grid = (value: Permissions) => renderToStaticMarkup(React.createElement(PermissionGrid, { value, onChange: () => {} }));

test("the grid has a radio group for each module, named after it, with the saved level chosen", () => {
  const value = parsePermissions({ materials: "edit", production: "full", feeds: "view" });
  const rows = grid(value).split('role="radiogroup"').slice(1);
  assert.equal(rows.length, 12);
  const level = { none: "No access", view: "View", edit: "Edit", full: "Full" };
  rows.forEach((row, i) => {
    const { key, label } = MODULES[i];
    assert.equal(/^[^>]*aria-label="([^"]*)"/.exec(row)?.[1], label);
    const options = [...row.matchAll(/<label[^>]*>(<input[^>]*type="radio"[^>]*>)([^<]*)<\/label>/g)];
    assert.deepEqual(options.map((o) => o[2]), ["No access", "View", "Edit", "Full"], label);
    assert.deepEqual(options.filter((o) => o[1].includes("checked")).map((o) => o[2]), [level[value[key]]], label);
    assert.equal(new Set(options.map((o) => /name="([^"]*)"/.exec(o[1])?.[1])).size, 1, "arrow keys stay in the row");
  });
  const names = [...grid(value).matchAll(/type="radio"[^>]*name="([^"]*)"|name="([^"]*)"[^>]*type="radio"/g)].map((m) => m[1] ?? m[2]);
  assert.equal(new Set(names).size, 12, "each row has a name of its own");
});

test("under the grid it says what a level shows of other modules", () => {
  const says = (p: object) => grid(parsePermissions(p));
  assert.ok(says({ production: "view" }).includes("Production also shows formulas, accords, materials and oils, with quantities and costs."));
  assert.ok(says({ evaluations: "view" }).includes("Evaluations also shows the names of formulas and accords."));
  assert.ok(says({ settings: "view" }).includes("Settings also shows the names of materials and accords."));
  assert.ok(says({ shopping: "edit" }).includes("Shopping also shows materials, with their costs."));
  assert.ok(!says({ materials: "full", labels: "full", feeds: "full" }).includes("also shows"));
  assert.equal(grid(ALL_FULL).split("also shows").length - 1, 9);
  assert.ok(says({ orders: "view" }).includes("Orders also shows your customers&#x27; contact details, the names of formulas and oils, and what each bottle costs you."));
  assert.ok(says({ finance: "view" }).includes("Finance also shows your sales and profit"));
});

test("each person's permissions are said in the list and have a button of their own", () => {
  assert.equal(accessOf(parsePermissions({ materials: "edit", orders: "view", finance: "view" })), "View: Orders, Finance. Edit: Materials.");
  assert.equal(accessOf(ALL_FULL), "Full access to everything.");
  assert.equal(accessOf(parsePermissions({})), "No access yet.");
  const panel = read("components", "UsersPanel.tsx");
  assert.match(panel, />Edit permissions<\/Button>/);
  assert.equal(panel.match(/<PermissionGrid /g)?.length, 2, "in the invitation, and in one window");
});

/* ---- The actions, called with stand-ins for the request and the database. */

test("every action on users starts with requireOwner", () => {
  const source = read("app", "actions", "users.ts");
  const starts = [...source.matchAll(/^export async function (\w+)\([\s\S]*?\{\n(.*)\n/gm)];
  assert.equal(starts.length, 10);
  assert.equal((source.match(/^export /gm) ?? []).length, 10, "nothing else can be called");
  for (const [, name, first] of starts) assert.match(first, /^  (const \w+ = )?await requireOwner\(\);$/, name);
});

const stub = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as NodeJS.Module;
};
const TOKEN = "a".repeat(43);
const people: Record<string, { id: string; email: string; name: string; role: string }> = {
  boss: { id: "boss", email: "boss@example.invalid", name: "Boss", role: "owner" },
  ann: { id: "ann", email: "ann@example.invalid", name: "Ann", role: "member" },
};
let calls: unknown[][] = [];
let waiting = false;
const done = (name: string, answer?: unknown) => async (...args: unknown[]) => {
  calls.push([name, ...args]);
  return answer;
};
stub("server-only", {});
stub("next/cache", { revalidatePath: () => {} });
stub("../src/lib/auth", { requireOwner: async () => ({ id: "boss" }), isOwner: (u: { role: string }) => u.role === "owner" });
stub("../src/lib/users", {
  Email: { safeParse: (v: string) => ({ success: /^[^@\s]+@[^@\s]+\.\w+$/.test(v) }) },
  normalEmail: (v: string) => v.trim().toLowerCase(),
  findUserById: async (id: string) => people[id] ?? null,
  findUserByEmail: async (email: string) => Object.values(people).find((u) => u.email === email) ?? null,
  setPermissions: done("setPermissions"), setDisabled: done("setDisabled"), clearTotp: done("clearTotp", 2), setTwoStepRequired: done("setTwoStepRequired"),
  endSessions: done("endSessions"), deleteUser: done("deleteUser"),
  updateUser: async (id: string, to: { email: string }) => (to.email === "boss@example.invalid" ? "taken" : (calls.push(["updateUser", id, to]), "ok")),
});
stub("../src/lib/invites", { createLink: done("createLink", TOKEN), hasOpenLink: async () => waiting, cancelInvite: async (id: string) => (calls.push(["cancelInvite", id]), id === "waiting") });
type Answer = { ok: boolean; message: string; hash?: string; replaced?: boolean };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const actions = require("../src/app/actions/users") as Record<string, (...args: unknown[]) => Promise<Answer>>;

/** Every action on a person, with arguments that would work. */
const ON_A_PERSON: Record<string, unknown[]> = {
  makeResetLink: [], savePermissions: [ALL_FULL], switchUser: [false], resetTwoStep: [], saveUser: [{ name: "New", email: "new@example.invalid" }],
  requireTwoStep: [false], signOutUser: [], removeUser: [],
};

test("no action touches the superadmin's own account, or one that is not there", async () => {
  assert.deepEqual([...Object.keys(ON_A_PERSON), "inviteUser", "cancelInvitation"].sort(), Object.keys(actions).sort());
  for (const [name, args] of Object.entries(ON_A_PERSON)) {
    for (const id of ["boss", "nobody", "", null, undefined, { id: "ann" }, ["ann"]]) {
      calls = [];
      const answer = await actions[name](id, ...args);
      assert.equal(answer.ok, false, `${name} ${String(id)}`);
      assert.ok(answer.message.length > 0 && !answer.hash);
      assert.deepEqual(calls, [], `${name} changed nothing`);
    }
    calls = [];
    assert.equal((await actions[name]("ann", ...args)).ok, true, name);
    assert.equal(calls.length, 1, name);
  }
});

test("an invitation stores permissions that were read, never what was sent", async () => {
  calls = [];
  waiting = false;
  const sent = { materials: "edit", shopping: "admin", extra: "full", settings: { full: true } };
  const answer = await actions.inviteUser("  New@Example.INVALID ", sent, "no");
  assert.deepEqual(answer, { ok: true, hash: `#invite.${TOKEN}`, replaced: false });
  assert.deepEqual(parseLinkHash(answer.hash!), { kind: "invite", token: TOKEN });
  assert.deepEqual(calls, [["createLink", { kind: "invite", email: "new@example.invalid", createdBy: "boss", permissions: JSON.stringify(parsePermissions({ materials: "edit" })), twoStepRequired: true }]]);
  waiting = true;
  assert.equal((await actions.inviteUser("new@example.invalid", INVITE_DEFAULT, false)).replaced, true, "an older link stopped working");
  assert.equal((calls[1][1] as { twoStepRequired: boolean }).twoStepRequired, false);

  calls = [];
  await actions.savePermissions("ann", sent);
  assert.deepEqual(calls, [["setPermissions", "ann", JSON.stringify(parsePermissions({ materials: "edit" }))]]);
});

test("a bad email, or one with an account, gets no link", async () => {
  calls = [];
  for (const email of ["", "nobody", "a b@example.invalid", null, { a: 1 }, "ann@example.invalid", " ANN@example.invalid", "boss@example.invalid"]) {
    const answer = await actions.inviteUser(email, INVITE_DEFAULT, true);
    assert.equal(answer.ok, false, String(email));
    assert.ok(answer.message);
  }
  assert.deepEqual(calls, []);
});

test("a reset link is made for the email the account has", async () => {
  calls = [];
  waiting = false;
  assert.equal((await actions.makeResetLink("ann")).hash, `#reset.${TOKEN}`);
  assert.deepEqual(calls, [["createLink", { kind: "reset", email: "ann@example.invalid", createdBy: "boss" }]]);
});

test("a name and email are checked before they are saved", async () => {
  calls = [];
  for (const to of [{ name: " ", email: "x@example.invalid" }, { name: "Ann", email: "x" }, { name: "Ann", email: "boss@example.invalid" }, { name: 1, email: 2 }, null, undefined])
    assert.equal((await actions.saveUser("ann", to)).ok, false, JSON.stringify(to));
  assert.deepEqual(calls, []);
  await actions.saveUser("ann", { name: ` ${"n".repeat(200)}`, email: " X@Example.invalid" });
  assert.deepEqual(calls, [["updateUser", "ann", { name: "n".repeat(120), email: "x@example.invalid" }]]);
});

test("anything but a clear yes switches a person off, and anything but a clear no requires two-step", async () => {
  calls = [];
  for (const on of [true, false, "true"]) await actions.switchUser("ann", on);
  for (const required of [true, false, "false"]) await actions.requireTwoStep("ann", required);
  assert.deepEqual(calls.map((c) => c[2]), [false, true, true, true, false, true]);
});

test("cancelling says so when there was nothing left to cancel", async () => {
  assert.equal((await actions.cancelInvitation("waiting")).ok, true);
  assert.equal((await actions.cancelInvitation("used")).ok, false);
  calls = [];
  assert.equal((await actions.cancelInvitation({ id: "waiting" })).ok, false);
  assert.deepEqual(calls, []);
});

/* ---- The screen */

test("the lists are read for the superadmin only, and carry nothing secret", () => {
  const page = read("app", "settings", "page.tsx");
  assert.match(page, /owner \? listUsers\(\) : \[\]/);
  assert.match(page, /owner \? listOpenInvites\(\) : \[\]/);
  assert.match(page, /invites\.map\(\(\{ id, email, expiresAt \}\) => \(\{ id, email, expiresAt \}\)\)/, "only what is shown");
  const users = read("lib", "users.ts");
  assert.doesNotMatch(/export type UserRow = \{[\s\S]*?\n\};/.exec(users)![0], /hash|secret|recovery/i);
  assert.match(read("components", "SettingsClient.tsx"), /\{ id: "account", label: "My account" \},\s*\.\.\.\(isOwner \? \[\{ id: "users", label: "Users" \}\] : \[\]\),\s*\];/, "last, and only for the superadmin");
});

test("every way of closing a window asks when something would be lost", () => {
  const panel = read("components", "UsersPanel.tsx");
  assert.equal(panel.match(/onClose=\{close\}/g)?.length, 3);
  assert.equal(panel.match(/onClick=\{close\}/g)?.length, 3);
  assert.doesNotMatch(panel, /onClick=\{onClose\}|requireExplicitClose/);
  assert.match(panel, /closing\(!copied\?\.ok && "[^"]*link[^"]*lost/);
  assert.match(panel, /closing\(changed && "[^"]*not saved/);
});

test("a window takes the focus when it opens, never while somebody types in it", () => {
  const modal = read("components", "Modal.tsx");
  const [, deps] = /const onKeyDown = useCallback\([\s\S]*?\n    \[([^\]]*)\],\n  \);/.exec(modal)!;
  assert.equal(deps, "", "or a changed setting tears the focus down");
  assert.match(modal, /\}, \[open, onKeyDown\]\);/);
});

test("a question is drawn over any window, and gives the focus back", () => {
  const ui = read("components", "ui.tsx");
  const question = ui.slice(ui.indexOf("export function DeleteConfirmModal"));
  assert.match(question, /createPortal\([\s\S]*z-\[70\][\s\S]*document\.body,\n  \)/);
  assert.match(question, /opener\.current\?\.focus/);
  assert.match(question, /ref=\{hold\}[\s\S]{0,120}tabIndex=\{-1\}/, "a click on its words keeps the keys here");
  assert.match(question, /if \(open && loading\) box\.current\?\.focus\(\)/, "and so does a button that goes off");
});

test("requiring two-step ends the sessions of somebody without it, in the same statement", () => {
  const rule = /export async function setTwoStepRequired[\s\S]*?\n\}/.exec(read("lib", "users.ts"))![0];
  assert.match(rule, /twoStepRequired: true, sessionVersion: sql`case when \$\{users\.totpEnabledAt\} is null then \$\{users\.sessionVersion\} \+ 1/);
});

test("the link is told apart from the page's address, and deleting is told apart from the rest", () => {
  const panel = read("components", "UsersPanel.tsx");
  assert.match(panel, /window\.location\.origin \+ "\/invite" \+ /);
  for (const text of ["Works once, for 72 hours.", "Send it to them yourself. It is not shown again.", "Their work stays. This cannot be undone."]) assert.ok(panel.includes(text), text);
  assert.doesNotMatch(panel, /localStorage|sessionStorage|console\.|\?token|router\.push/);
});
