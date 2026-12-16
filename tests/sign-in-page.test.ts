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
  it("keeps its identity below desktop width: a compact chart, and a centred form", () => {
    const html = renderToStaticMarkup(h(AuthShell, { title: "Sign in to your bench", children: h("p", null, "form") }));
    const compact = html.match(/<svg[^>]*lg:hidden[^>]*>/);
    assert.ok(compact, "a chart is shown below lg");
    assert.ok(compact![0].includes('aria-hidden="true"'), "the compact chart is decoration: the full one carries the description");
    assert.ok(html.includes("mx-auto"), "the form column is centred on small screens");
    assert.equal(html.match(/<h1/g)?.length, 1);
  });

  it("field borders and hints are readable", () => {
    const html = renderToStaticMarkup(h(AuthField, { label: "Password", hint: "At least 12 characters.", name: "password" }));
    assert.ok(!html.includes("border-ink-600"), "the 1.7:1 border is gone");
    assert.ok(html.includes("text-[11px] leading-relaxed text-dim"), "hints are 11px in the secondary colour");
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
