import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthField, AuthShell } from "../src/components/AuthShell";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const h = React.createElement;

describe("Sign-in page", () => {
  it("is one window over one faint chart, and says which step this is", () => {
    const html = renderToStaticMarkup(h(AuthShell, { title: "Sign in", step: 1, children: h("p", null, "form") }));
    assert.equal(html.match(/<h1/g)?.length, 1);
    assert.equal(html.match(/<svg/g)?.length, 1, "one chart, behind the window");
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.match(html, /aria-current="step"[^>]*>[^<]*(<[^>]+>)*1/);
    assert.ok(!renderToStaticMarkup(h(AuthShell, { title: "x", children: null })).includes('aria-current="step"'));
  });

  it("fields are 44px to tap and their hints are readable", () => {
    const box = renderToStaticMarkup(h(AuthField, { label: "Password", hint: "At least 12 characters.", name: "password" }));
    assert.ok(box.includes("min-h-11"), "44px to tap");
    assert.ok(box.includes("text-dim"));
  });

  it("a wrong password costs one field, not two, and the form says what it is doing", () => {
    const form = read("app", "login", "SignInForm.tsx");
    assert.ok(form.startsWith('"use client"'));
    assert.ok(form.includes("useActionState"), "the form keeps what the action returns");
    assert.ok(form.includes("defaultValue={state.email}"), "the email is put back after an error");
    assert.ok(form.includes("Signing in…"), "the button reports progress");
    assert.ok(form.includes("aria-pressed={shown}"), "show/hide password says which it is");
    assert.ok(form.includes('href="/reset"'), "a locked-out owner can reset the password");
    const proxy = read("proxy.ts");
    assert.ok(proxy.includes("reset$"), "the reset page is open to a signed-out visitor");
    const actions = read("app", "login", "actions.ts");
    assert.ok(!/redirect\(back\(/.test(actions), "a failed sign-in returns to the form, it does not navigate away");
    assert.ok(!/[?&]email=/.test(actions), "the email never goes into a URL");
  });
});
