import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchInput } from "../src/components/ui";

describe("SearchInput Component & Styling Unification", () => {
  it("renders with dark mode IDE theme tokens and structure", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "Rose",
        onChange: () => {},
        placeholder: "Search components…",
      }),
    );

    // Container tokens
    assert.ok(html.includes("border-ink-700"), "Container must have border-ink-700");
    assert.ok(html.includes("bg-ink-900"), "Container must have bg-ink-900");
    assert.ok(html.includes("focus-within:border-jade"), "Container must highlight with focus-within:border-jade");
    assert.ok(html.includes("hover:border-ink-600"), "Container must have hover:border-ink-600");
    assert.ok(html.includes("rounded"), "Container must have standard rounded 4px border radius");

    // Input neutralizes global CSS
    assert.ok(html.includes("bg-transparent"), "Inner input must have bg-transparent");
    assert.ok(html.includes("border-0"), "Inner input must have border-0");
    assert.ok(html.includes("outline-none"), "Inner input must have outline-none");
    assert.ok(html.includes("p-0"), "Inner input must strip default padding");
    assert.ok(html.includes("text-xs"), "Inner input must be text-xs");
    assert.ok(html.includes("text-bright"), "Inner input must have text-bright");

    // Search SVG icon
    assert.ok(html.includes("<svg"), "Must render magnifying glass SVG");
    assert.ok(html.includes('aria-hidden="true"'), "SVG must be aria-hidden");

    // Clear button
    assert.ok(html.includes("×"), "Must render clear button when value is non-empty");
    assert.ok(html.includes('aria-label="Clear search"'), "Clear button must have accessible label");
  });

  it("does not render clear button when value is empty", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
      }),
    );
    assert.ok(!html.includes("×"), "Clear button must not render when query is empty");
  });

  it("forwards ref to inner input element", () => {
    const ref = React.createRef<HTMLInputElement>();
    const element = React.createElement(SearchInput, {
      ref,
      value: "test",
      onChange: () => {},
    });
    // In React 19, ref is directly forwarded as prop
    assert.equal(element.props.ref, ref);
  });

  it("all designated consumer client components use SearchInput", () => {
    const targets = [
      "src/components/LibraryClient.tsx",
      "src/components/IngredientsClient.tsx",
      "src/components/FormulasClient.tsx",
      "src/components/DashboardSearch.tsx",
      "src/components/ShoppingClient.tsx",
      "src/components/ComponentPicker.tsx",
      "src/components/SettingsClient.tsx",
      "src/components/InspiredOilsClient.tsx",
    ];

    const missing = targets.filter((relPath) => {
      const fullPath = path.resolve(__dirname, "..", relPath);
      const code = fs.readFileSync(fullPath, "utf-8");
      return !code.includes("<SearchInput") || !code.includes("SearchInput");
    });

    assert.deepEqual(
      missing,
      [],
      `All 8 consumer components must use SearchInput. Missing: ${missing.join(", ")}`,
    );
  });

  it("InspiredOilsClient no longer uses non-standard rounded-full pill for search", () => {
    const filePath = path.resolve(__dirname, "../src/components/InspiredOilsClient.tsx");
    const code = fs.readFileSync(filePath, "utf-8");
    assert.ok(
      !code.includes("rounded-full px-3 pr-3 py-1.5 text-xs text-bright"),
      "InspiredOilsClient must not use rounded-full for search",
    );
  });
});
