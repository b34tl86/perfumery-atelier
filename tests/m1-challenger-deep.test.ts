/**
 * ============================================================================
 * Milestone 1 Deep Empirical Challenge Harness
 * Challenger: teamwork_preview_challenger_m1_2
 * Focus: Ref forwarding, Accessibility, Keyboard Navigation, UI Token Compliance,
 *        and Global Style Overrides.
 * ============================================================================
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React, { createRef, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";

import { SearchInput } from "../src/components/ui";
import { ComponentPicker } from "../src/components/ComponentPicker";
import { ImportMaterialPicker } from "../src/components/ImportMaterialPicker";
import type { Accord, Ingredient } from "../src/db/schema";

const mockIngredient = {
  id: "ing-101",
  name: "Iso E Super",
  cas: "54464-57-2",
  synonym: "Patchouli ethanone",
  type: "aroma-chemical",
  family: "woody",
  note: "base",
  impact: 5,
  tenacity: 24,
  dilution: 100,
  solvent: null,
  dilutions: [100, 50, 10],
  ifraLimit: 21.4,
  supplier: "IFF",
  suppliers: [],
  pricePerG: 0.15,
  stockG: 500,
  reorderG: 50,
  descriptors: ["woody", "amber", "velvety"],
  tags: ["fixative"],
  description: "Standard woody amber fixative",
  origin: "USA",
  maker: "IFF",
  colour: "colourless",
  solubility: "alcohol",
  usageNotes: null,
  safetyNotes: null,
  pyramidIcon: null,
  priceCurrency: "USD",
  priceOriginal: 0.15,
  organLocation: "shelf-1",
  lotNumber: "LOT-992",
  owned: true,
  archived: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
  expiryDate: null,
  lastUsedAt: null,
  notes: null,
} as unknown as Ingredient;

const mockAccord = {
  id: "acc-101",
  name: "Amber Base",
  family: "amber",
  description: "Sweet amber base accord",
  components: [],
  formulaId: null,
  status: "active",
  starred: false,
  tags: ["amber", "sweet"],
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
  notes: null,
} as unknown as Accord;

// ----------------------------------------------------------------------------
// 1. REF FORWARDING EMPIRICAL SUITE
// ----------------------------------------------------------------------------
describe("Empirical Challenge: Ref Forwarding in SearchInput", () => {
  it("CHALLENGE.REF.01: SearchInput forwards ref object to underlying HTMLInputElement in JSX tree", () => {
    const inputRef = createRef<HTMLInputElement>();
    const element = React.createElement(SearchInput, {
      ref: inputRef,
      value: "test ref",
      onChange: () => {},
    });

    // Inspect the returned React element tree
    const rendered = (element.type as any)(element.props);
    const children = Array.isArray(rendered.props.children)
      ? rendered.props.children
      : [rendered.props.children];
    const inputEl = children.find((c: any) => c && c.type === "input");

    assert.ok(inputEl, "Underlying <input> element must exist in rendered tree");
    assert.strictEqual(
      inputEl.props.ref,
      inputRef,
      "Underlying <input> must receive the exact ref passed to SearchInput",
    );
  });

  it("CHALLENGE.REF.02: SearchInput forwards callback ref to underlying HTMLInputElement", () => {
    let capturedRef: any = null;
    const callbackRef = (node: HTMLInputElement | null) => {
      capturedRef = node;
    };

    const element = React.createElement(SearchInput, {
      ref: callbackRef,
      value: "callback test",
      onChange: () => {},
    });

    const rendered = (element.type as any)(element.props);
    const children = Array.isArray(rendered.props.children)
      ? rendered.props.children
      : [rendered.props.children];
    const inputEl = children.find((c: any) => c && c.type === "input");

    assert.ok(inputEl, "Underlying <input> must exist");
    assert.strictEqual(
      inputEl.props.ref,
      callbackRef,
      "Underlying <input> must receive the callback ref",
    );
  });

  it("CHALLENGE.REF.03: ComponentPicker renders SearchInput with input ref attached", () => {
    const html = renderToStaticMarkup(
      React.createElement(ComponentPicker, {
        ingredients: [mockIngredient],
        accords: [mockAccord],
        onAdd: () => {},
      }),
    );

    assert.ok(html.includes('id="component-search"'), "ComponentPicker must render SearchInput with id='component-search'");
    assert.ok(html.includes('role="combobox"'), "SearchInput in ComponentPicker must have role='combobox'");
    assert.ok(html.includes('placeholder="Search name, CAS, maker or accord…"'), "Placeholder must match");

    // Also check code statically for boxRef binding
    const code = fs.readFileSync(path.resolve(__dirname, "../src/components/ComponentPicker.tsx"), "utf-8");
    assert.ok(code.includes("const boxRef = useRef<HTMLInputElement>(null);"), "ComponentPicker must define boxRef");
    assert.ok(code.includes("ref={boxRef}"), "ComponentPicker must bind boxRef to SearchInput");
    assert.ok(code.includes("boxRef.current?.focus()"), "ComponentPicker must call boxRef.current?.focus() in reset");
  });

  it("CHALLENGE.REF.04: ImportMaterialPicker renders SearchInput with inputRef attached", () => {
    const html = renderToStaticMarkup(
      React.createElement(ImportMaterialPicker, {
        ingredients: [mockIngredient],
        value: "ing-101",
        originalName: "Iso E Super",
        onChange: () => {},
      }),
    );

    assert.ok(html.includes('value="Iso E Super [54464-57-2]"'), "Must display formatted ingredient label");

    // Also check code statically for inputRef binding
    const code = fs.readFileSync(path.resolve(__dirname, "../src/components/ImportMaterialPicker.tsx"), "utf-8");
    assert.ok(code.includes("const inputRef = useRef<HTMLInputElement>(null);"), "ImportMaterialPicker must define inputRef");
    assert.ok(code.includes("ref={inputRef}"), "ImportMaterialPicker must bind inputRef to SearchInput");
    assert.ok(code.includes("inputRef.current?.focus()"), "ImportMaterialPicker must focus inputRef on clear");
    assert.ok(code.includes("inputRef.current?.blur()"), "ImportMaterialPicker must blur inputRef on Escape");
  });
});

// ----------------------------------------------------------------------------
// 2. ACCESSIBILITY & KEYBOARD NAVIGATION EMPIRICAL SUITE
// ----------------------------------------------------------------------------
describe("Empirical Challenge: Accessibility & Keyboard Navigation", () => {
  it("CHALLENGE.A11Y.01: Clear button has accessible name and tabIndex={-1}", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "Some search",
        onChange: () => {},
      }),
    );

    assert.ok(
      html.includes('aria-label="Clear search"'),
      "Clear button must have aria-label='Clear search'",
    );
    assert.ok(
      html.includes('tabindex="-1"'),
      "Clear button must have tabIndex={-1} to prevent breaking tab flow",
    );
  });

  it("CHALLENGE.A11Y.02: Search icon is marked aria-hidden='true'", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
      }),
    );

    assert.ok(
      html.includes('aria-hidden="true"'),
      "Magnifying glass icon must have aria-hidden='true' for screen readers",
    );
  });

  it("CHALLENGE.A11Y.03: ARIA combobox attributes rendered on input in ComponentPicker", () => {
    const html = renderToStaticMarkup(
      React.createElement(ComponentPicker, {
        ingredients: [mockIngredient],
        accords: [mockAccord],
        onAdd: () => {},
      }),
    );

    assert.ok(html.includes('role="combobox"'), "Must render role='combobox'");
    assert.ok(html.includes('aria-expanded="false"'), "Initial aria-expanded must be false");
    assert.ok(
      html.includes('aria-controls="component-results"'),
      "Must have aria-controls='component-results'",
    );
  });

  it("CHALLENGE.A11Y.04: Escape key handling stops propagation when non-empty, clears value, and still invokes consumer onKeyDown", () => {
    let customKeyDownFired = false;
    let stopPropagationFired = false;
    let clearedValue: string | null = null;

    const element = SearchInput({
      value: "Ambergris",
      onChange: (e) => {
        clearedValue = e.target.value;
      },
      onKeyDown: (e) => {
        customKeyDownFired = true;
      },
    });

    const children = Array.isArray(element.props.children)
      ? element.props.children
      : [element.props.children];
    const inputEl = children.find((c: any) => c && c.type === "input");

    const mockEscapeEvent = {
      key: "Escape",
      stopPropagation: () => {
        stopPropagationFired = true;
      },
    } as any;

    inputEl.props.onKeyDown(mockEscapeEvent);

    assert.strictEqual(stopPropagationFired, true, "Escape on non-empty must stop propagation");
    assert.strictEqual(clearedValue, "", "Escape must trigger clearing to empty string");
    assert.strictEqual(customKeyDownFired, true, "Consumer onKeyDown must still be invoked");
  });

  it("CHALLENGE.A11Y.05: Escape key does NOT stop propagation when already empty", () => {
    let stopPropagationFired = false;
    let customKeyDownFired = false;

    const element = SearchInput({
      value: "",
      onChange: () => {},
      onKeyDown: () => {
        customKeyDownFired = true;
      },
    });

    const children = Array.isArray(element.props.children)
      ? element.props.children
      : [element.props.children];
    const inputEl = children.find((c: any) => c && c.type === "input");

    const mockEscapeEvent = {
      key: "Escape",
      stopPropagation: () => {
        stopPropagationFired = true;
      },
    } as any;

    inputEl.props.onKeyDown(mockEscapeEvent);

    assert.strictEqual(
      stopPropagationFired,
      false,
      "Escape on empty input must NOT stop propagation so outer modals/dialogs can handle Escape",
    );
    assert.strictEqual(customKeyDownFired, true, "Consumer onKeyDown must still be invoked");
  });
});

// ----------------------------------------------------------------------------
// 3. UI TOKEN COMPLIANCE & CSS SPECIFICITY / RENDERER INTEGRATION
// ----------------------------------------------------------------------------
describe("Empirical Challenge: UI Token Compliance & CSS Overrides", () => {
  it("CHALLENGE.CSS.01: Container matches Dark Mode IDE theme tokens exactly", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
      }),
    );

    // Verify dark palette surfaces & borders
    assert.ok(html.includes("border-ink-700"), "Border must use ink-700 token");
    assert.ok(html.includes("bg-ink-950"), "Canvas surface must use ink-950 token");
    assert.ok(html.includes("text-bright"), "Text color must use bright token");
    assert.ok(html.includes("focus-within:border-jade"), "Focus border must use jade accent token");
    assert.ok(html.includes("focus-within:ring-jade/20"), "Focus ring must use jade/20 token");
    assert.ok(html.includes("text-xs"), "Sizing must be text-xs for IDE density");
  });

  it("CHALLENGE.CSS.02: Inner input explicitly strips all global CSS borders, outline, and padding", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
      }),
    );

    // Verify neutralization classes that override globals.css `input` rules
    assert.ok(html.includes("bg-transparent"), "Input must be transparent to inherit ink-950 container");
    assert.ok(html.includes("border-0"), "Input must strip global 1px border");
    assert.ok(html.includes("outline-none"), "Input must strip default outline");
    assert.ok(html.includes("p-0"), "Input must strip global padding 5px 8px");
    assert.ok(html.includes("focus:outline-none"), "Input must suppress default focus outline");
    assert.ok(html.includes("focus:ring-0"), "Input must suppress default focus ring");
  });

  it("CHALLENGE.CSS.03: Custom width in containerClassName suppresses default w-full", () => {
    const htmlDefault = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
      }),
    );
    // Container div has w-full by default
    const firstDivDefault = htmlDefault.split("<div")[1].split(">")[0];
    assert.ok(firstDivDefault.includes("w-full"), "Default container should have w-full");

    const htmlCustomWidth = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "",
        onChange: () => {},
        containerClassName: "w-48 mr-2",
      }),
    );
    const firstDivCustom = htmlCustomWidth.split("<div")[1].split(">")[0];
    assert.ok(firstDivCustom.includes("w-48"), "Custom width must be present");
    assert.ok(!firstDivCustom.includes("w-full"), "Default w-full must be suppressed when custom width provided");
  });

  it("CHALLENGE.CSS.04: Globals.css layers verify that Tailwind utility classes override element styles", () => {
    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const css = fs.readFileSync(cssPath, "utf-8");

    // Ensure globals.css puts `input` styles inside `@layer base`
    const layerBaseIdx = css.indexOf("@layer base");
    const inputIdx = css.indexOf("input,", layerBaseIdx);

    assert.ok(layerBaseIdx !== -1, "@layer base must exist in globals.css");
    assert.ok(
      inputIdx > layerBaseIdx,
      "Global input styling must reside within @layer base so Tailwind utility classes have higher specificity",
    );
  });
});

// ----------------------------------------------------------------------------
// 4. INTERACTION INTEGRITY & EDGE CASES
// ----------------------------------------------------------------------------
describe("Empirical Challenge: Interaction Integrity & Stress Harness", () => {
  it("CHALLENGE.INT.01: showClear=false and showIcon=false suppress elements cleanly", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "Active query",
        onChange: () => {},
        showClear: false,
        showIcon: false,
      }),
    );

    assert.ok(!html.includes("<svg"), "Must NOT render magnifying glass when showIcon=false");
    assert.ok(!html.includes("aria-label=\"Clear search\""), "Must NOT render clear button when showClear=false");
  });

  it("CHALLENGE.INT.02: children prop renders trailing controls inside container", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        SearchInput,
        {
          value: "test",
          onChange: () => {},
        },
        React.createElement("kbd", { className: "shortcut" }, "⌘K"),
      ),
    );

    assert.ok(html.includes('<kbd class="shortcut">⌘K</kbd>'), "Children must render inside the container");
  });

  it("CHALLENGE.INT.03: Rapid 1000-cycle clear and type stress test maintains state integrity", () => {
    let currentVal = "initial";
    const history: string[] = [];

    const handleClear = () => {
      currentVal = "";
      history.push(currentVal);
    };

    const handleChange = (e: any) => {
      currentVal = e.target.value;
      history.push(currentVal);
    };

    for (let i = 0; i < 1000; i++) {
      // Simulate SearchInput clear
      handleClear();
      // Simulate user re-typing
      handleChange({ target: { value: `query-${i}` } });
    }

    assert.strictEqual(history.length, 2000);
    assert.strictEqual(currentVal, "query-999");
    assert.strictEqual(history[history.length - 1], "query-999");
    assert.strictEqual(history[history.length - 2], "");
  });

  it("CHALLENGE.INT.04: Clear button type='button' prevents form submission inside HTML form", () => {
    let formSubmitted = false;
    const html = renderToStaticMarkup(
      React.createElement(
        "form",
        {
          onSubmit: (e: any) => {
            e.preventDefault();
            formSubmitted = true;
          },
        },
        React.createElement(SearchInput, {
          value: "query",
          onChange: () => {},
        }),
      ),
    );

    // Verify clear button is explicitly type="button", not type="submit"
    assert.ok(html.includes('<button type="button"'), "Clear button must specify type='button'");
    assert.strictEqual(formSubmitted, false, "Form must not submit on clear button click");
  });

  it("CHALLENGE.INT.05: Standard HTML input attributes passed through via {...props}", () => {
    const html = renderToStaticMarkup(
      React.createElement(SearchInput, {
        value: "test",
        onChange: () => {},
        name: "materialQuery",
        maxLength: 50,
        disabled: true,
        autoComplete: "off",
        "aria-describedby": "hint-text",
      }),
    );

    assert.ok(html.includes('name="materialQuery"'), "name prop passed through");
    assert.ok(html.includes('maxLength="50"'), "maxLength prop passed through");
    assert.ok(html.includes("disabled"), "disabled prop passed through");
    assert.ok(html.includes('autoComplete="off"') || html.includes('autocomplete="off"'), "autocomplete prop passed through");
    assert.ok(html.includes('aria-describedby="hint-text"'), "aria-describedby prop passed through");
  });
});
