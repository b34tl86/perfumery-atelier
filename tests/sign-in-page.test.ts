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
  it("is one window on the lamplit desk, and says which step this is", () => {
    const html = renderToStaticMarkup(h(AuthShell, { title: "Sign in", step: 1, sleeps: true, children: h("p", null, "form") }));
    assert.equal(html.match(/<h1/g)?.length, 1);
    assert.match(html, /<div class="lamp"[^>]*data-lamp="on"/, "the form shows unless a script hides it");
    assert.match(html, /role="switch" aria-checked="true" aria-label="Lamp"/);
    assert.ok(!html.includes('type="radio"'), "one white bulb, no choice of colour");
    for (const [, file] of html.matchAll(/"\/(lamp\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, "..", "public", file)), file);
    assert.match(html, /aria-current="step"[^>]*>[^<]*(<[^>]+>)*1/);
    assert.ok(!renderToStaticMarkup(h(AuthShell, { title: "x", children: null })).includes('aria-current="step"'));
  });

  it("the lamp can only be off where it is asked for: never while entering a code, a reset or an invitation", () => {
    const html = renderToStaticMarkup(h(AuthShell, { title: "x", children: null }));
    assert.ok(!html.includes('role="switch"') && !html.includes('dataset.lamp="off"'));
    for (const page of [["login", "verify", "page.tsx"], ["login", "setup", "page.tsx"], ["reset", "page.tsx"], ["register", "page.tsx"], ["invite", "LinkForm.tsx"]])
      assert.doesNotMatch(read("app", ...page), /sleeps/, page.join("/"));
  });

  it("the light's colour reads on the form and carries dark button text", () => {
    const css = read("app", "lamp.css");
    const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const card = [38, 28, 21];
    const g = css.match(/--g: (\d+) (\d+) (\d+);/)!.slice(1).map(Number);
    assert.ok(ratio(g, [0x17, 0x13, 0x0b]) >= 4.5 && ratio(g, card) >= 3);
    for (const name of ["bright", "dim", "mute"]) {
      const hex = css.match(new RegExp(`--color-${name}: #([0-9a-f]{6})`))![1];
      assert.ok(ratio([0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)), card) >= 4.5, name);
    }
  });

  it("fields are 44px to tap and their hints are readable", () => {
    const box = renderToStaticMarkup(h(AuthField, { label: "Password", hint: "At least 12 characters.", name: "password" }));
    assert.ok(box.includes("min-h-12"), "48px to tap");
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
