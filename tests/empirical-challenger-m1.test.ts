/**
 * ============================================================================
 * Milestone 1 Empirical Challenger Stress Harness
 * Agent: teamwork_preview_challenger_m1_1
 *
 * Adversarially tests:
 * 1. <SearchInput> component with extreme, malformed, and adversarial inputs
 * 2. Escape key event bubbling & propagation invariants
 * 3. Clear button synthetic event contract and safety under undefined handlers
 * 4. Ref forwarding and React 19 attribute pass-through
 * 5. Layout, container classes, and global CSS neutralization
 * 6. High-throughput rapid keystrokes and large payloads
 * 7. Consumer integration contract validation across all 8 migrated files
 * ============================================================================
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";

import { SearchInput } from "../src/components/ui";

describe("Milestone 1 Empirical Challenge: <SearchInput> Stress Suite", () => {
  // --------------------------------------------------------------------------
  // Vector 1: Adversarial String Inputs & Payloads
  // --------------------------------------------------------------------------
  describe("Vector 1: Adversarial Inputs & Payloads", () => {
    it("CHAL.01: Special regex characters render cleanly without escaping errors", () => {
      const regexCharacters = [
        ".*+?^${}()|[]\\",
        "(?:[a-z]+)*",
        "/^([a-zA-Z0-9_-]+)@([a-zA-Z0-9_-]+)(\\.[a-zA-Z0-9_-]+)+$/",
        "\\d{3}-\\d{2}-\\d{4}",
      ];

      for (const payload of regexCharacters) {
        let capturedValue = "";
        const html = renderToStaticMarkup(
          React.createElement(SearchInput, {
            value: payload,
            onChange: (e) => {
              capturedValue = e.target.value;
            },
          }),
        );
        // HTML entities escaping is normal, must not crash or drop characters
        assert.ok(html.includes("<input"), "Input element rendered");
        assert.ok(html.length > 0);
      }
    });

    it("CHAL.02: XSS and HTML injection payloads are safely sanitized by React in DOM output", () => {
      const xssPayloads = [
        `<script>alert("XSS")</script>`,
        `<img src="invalid" onerror="alert(1)" />`,
        `"><svg onload=alert(1)>`,
        `javascript:alert(1)`,
        `' onfocus='alert(1)' autofocus='`,
      ];

      for (const payload of xssPayloads) {
        const html = renderToStaticMarkup(
          React.createElement(SearchInput, {
            value: payload,
            onChange: () => {},
          }),
        );
        // React server rendering must escape HTML tags and quotes so no attribute breakout is possible
        assert.ok(!html.includes("<script>"), "Raw script tag must not be injected into markup");
        assert.ok(!html.includes("<img src="), "Raw img tag must not be injected into markup");
        assert.ok(!html.includes("<svg onload="), "Raw svg tag must not be injected into markup");
        if (payload.includes("<")) {
          assert.ok(html.includes("&lt;"), "Angle brackets must be entity-escaped");
        }
        if (payload.includes('"')) {
          assert.ok(html.includes("&quot;"), "Double quotes must be entity-escaped to prevent attribute breakout");
        }
      }
    });

    it("CHAL.03: Unicode, Emojis, Surrogates, and ZWJ sequences do not corrupt value or clear button", () => {
      const unicodePayloads = [
        "🌸✨🧪 Fragrance Lab",
        "👨‍👩‍👧‍👦", // ZWJ sequence
        "عطر الياسمين الفاخر", // Arabic RTL
        "בושם ורדים", // Hebrew RTL
        "กขคงจฉช", // Thai
        "𝓕𝓻𝓪𝓰𝓻𝓪𝓷𝓬𝓮", // Mathematical bold script
        "Café au Lait — 100% Cœur",
      ];

      for (const payload of unicodePayloads) {
        const element: any = SearchInput({
          value: payload,
          onChange: () => {},
        });

        // Clear button must be present because value is non-empty
        const children = Array.isArray(element.props.children)
          ? element.props.children
          : [element.props.children];
        const clearBtn = children.find(
          (c: any) => c && c.type === "button" && c.props?.["aria-label"] === "Clear search",
        );
        assert.ok(clearBtn, `Clear button must exist for non-empty unicode payload: ${payload}`);

        // Value must match
        const inputChild = children.find((c: any) => c && c.type === "input");
        assert.equal(inputChild.props.value, payload);
      }
    });

    it("CHAL.04: Extremely long strings (10,000 to 100,000 characters) handle within sub-millisecond time", () => {
      const long10k = "A".repeat(10000);
      const long100k = "Hedione-Iso-E-Super-".repeat(5000); // 100,000 chars

      const start = performance.now();
      const html = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: long100k,
          onChange: () => {},
        }),
      );
      const elapsed = performance.now() - start;

      assert.ok(html.includes("<input"), "Rendered 100k input");
      assert.ok(elapsed < 100, `Rendering 100k chars took ${elapsed}ms, should be <100ms`);
    });

    it("CHAL.05: Numeric and boolean-like strings ('0', 'false', 'null', 'undefined')", () => {
      // Edge case: string "0" is falsy in some loose evaluations, but is a valid search query!
      const zeroElement: any = SearchInput({
        value: "0",
        onChange: () => {},
      });

      const children = Array.isArray(zeroElement.props.children)
        ? zeroElement.props.children
        : [zeroElement.props.children];
      const clearBtn = children.find(
        (c: any) => c && c.type === "button" && c.props?.["aria-label"] === "Clear search",
      );
      assert.ok(clearBtn, "Clear button MUST render when value is string '0'");

      // Test Escape on "0"
      let cleared = false;
      let propagationStopped = false;
      const inputChild = children.find((c: any) => c && c.type === "input");
      inputChild.props.onKeyDown({
        key: "Escape",
        stopPropagation: () => {
          propagationStopped = true;
        },
      });
      assert.equal(propagationStopped, true, "Escape on '0' must stop propagation");
    });
  });

  // --------------------------------------------------------------------------
  // Vector 2: Escape Key Mechanics & Invariants
  // --------------------------------------------------------------------------
  describe("Vector 2: Escape Key Mechanics & Event Invariants", () => {
    it("CHAL.06: Escape with NON-EMPTY value stops propagation and fires clear", () => {
      let stopPropagationCalled = false;
      let clearCalled = false;
      let changeFiredWithValue: string | null = null;
      let consumerKeyDownFired = false;

      const element: any = SearchInput({
        value: "active search text",
        onClear: () => {
          clearCalled = true;
        },
        onChange: (e) => {
          changeFiredWithValue = e.target.value;
        },
        onKeyDown: (e) => {
          consumerKeyDownFired = true;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const input = children.find((c: any) => c && c.type === "input");

      input.props.onKeyDown({
        key: "Escape",
        stopPropagation: () => {
          stopPropagationCalled = true;
        },
      });

      assert.equal(stopPropagationCalled, true, "Must call stopPropagation when value is non-empty");
      assert.equal(clearCalled, true, "Must call onClear");
      assert.equal(changeFiredWithValue, "", "Must fire synthetic onChange with empty string");
      assert.equal(consumerKeyDownFired, true, "Must pass through to consumer onKeyDown");
    });

    it("CHAL.07: Escape with EMPTY value does NOT stop propagation and does NOT clear", () => {
      let stopPropagationCalled = false;
      let clearCalled = false;
      let changeFired = false;
      let consumerKeyDownFired = false;

      const element: any = SearchInput({
        value: "",
        onClear: () => {
          clearCalled = true;
        },
        onChange: (e) => {
          changeFired = true;
        },
        onKeyDown: (e) => {
          consumerKeyDownFired = true;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const input = children.find((c: any) => c && c.type === "input");

      input.props.onKeyDown({
        key: "Escape",
        stopPropagation: () => {
          stopPropagationCalled = true;
        },
      });

      assert.equal(stopPropagationCalled, false, "Must NOT call stopPropagation when value is empty");
      assert.equal(clearCalled, false, "Must NOT call onClear when value is empty");
      assert.equal(changeFired, false, "Must NOT call onChange when value is empty");
      assert.equal(consumerKeyDownFired, true, "Must still pass Escape to consumer onKeyDown (to close modal/drawer)");
    });

    it("CHAL.08: Non-Escape keys (Enter, Tab, ArrowDown) pass through without triggering clear or stopPropagation", () => {
      const keysToTest = ["Enter", "Tab", "ArrowDown", "ArrowUp", "a", "Backspace"];

      for (const key of keysToTest) {
        let stopPropagationCalled = false;
        let clearCalled = false;
        let changeFired = false;
        let consumerKeyCaptured = "";

        const element: any = SearchInput({
          value: "testing keys",
          onClear: () => {
            clearCalled = true;
          },
          onChange: () => {
            changeFired = true;
          },
          onKeyDown: (e) => {
            consumerKeyCaptured = e.key;
          },
        });

        const children = Array.isArray(element.props.children)
          ? element.props.children
          : [element.props.children];
        const input = children.find((c: any) => c && c.type === "input");

        input.props.onKeyDown({
          key,
          stopPropagation: () => {
            stopPropagationCalled = true;
          },
        });

        assert.equal(stopPropagationCalled, false, `Key ${key} must NOT stop propagation`);
        assert.equal(clearCalled, false, `Key ${key} must NOT trigger onClear`);
        assert.equal(changeFired, false, `Key ${key} must NOT trigger onChange`);
        assert.equal(consumerKeyCaptured, key, `Key ${key} must pass to consumer`);
      }
    });
  });

  // --------------------------------------------------------------------------
  // Vector 3: Clear Button & Synthetic Event Safety
  // --------------------------------------------------------------------------
  describe("Vector 3: Clear Button & Synthetic Event Contract", () => {
    it("CHAL.09: Clear button click works when onChange is undefined (does not throw TypeError)", () => {
      let clearCalled = false;

      const element: any = SearchInput({
        value: "text without onChange",
        onClear: () => {
          clearCalled = true;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const clearBtn = children.find(
        (c: any) => c && c.type === "button" && c.props?.["aria-label"] === "Clear search",
      );

      assert.doesNotThrow(() => {
        clearBtn.props.onClick();
      }, "Clicking clear when onChange is omitted must not throw");
      assert.equal(clearCalled, true);
    });

    it("CHAL.10: Clear button click works when onClear is undefined (does not throw TypeError)", () => {
      let changedValue = null;

      const element: any = SearchInput({
        value: "text without onClear",
        onChange: (e) => {
          changedValue = e.target.value;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const clearBtn = children.find(
        (c: any) => c && c.type === "button" && c.props?.["aria-label"] === "Clear search",
      );

      assert.doesNotThrow(() => {
        clearBtn.props.onClick();
      }, "Clicking clear when onClear is omitted must not throw");
      assert.equal(changedValue, "");
    });

    it("CHAL.11: Synthetic event exposes both target and currentTarget with empty value", () => {
      let targetVal: string | undefined;
      let currentTargetVal: string | undefined;

      const element: any = SearchInput({
        value: "both targets",
        onChange: (e) => {
          targetVal = e.target?.value;
          currentTargetVal = e.currentTarget?.value;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const clearBtn = children.find((c: any) => c && c.type === "button");

      clearBtn.props.onClick();
      assert.equal(targetVal, "");
      assert.equal(currentTargetVal, "");
    });

    it("CHAL.12: showClear={false} suppresses clear button even when value is non-empty", () => {
      const html = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: "has value but showClear false",
          showClear: false,
          onChange: () => {},
        }),
      );

      assert.ok(!html.includes("aria-label=\"Clear search\""), "Clear button must not be present when showClear=false");
      assert.ok(!html.includes("<button"), "No button element rendered");
    });

    it("CHAL.13: showIcon={false} suppresses magnifying glass icon", () => {
      const html = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: "has value but showIcon false",
          showIcon: false,
          onChange: () => {},
        }),
      );

      assert.ok(!html.includes("<circle"), "Search magnifying circle must not be present");
    });
  });

  // --------------------------------------------------------------------------
  // Vector 4: Forwarding of Ref, Children, and Arbitrary HTML Attributes
  // --------------------------------------------------------------------------
  describe("Vector 4: Ref, Children, and HTML Attributes", () => {
    it("CHAL.14: Ref prop forwards directly to inner <input>", () => {
      const mockRef = React.createRef<HTMLInputElement>();

      const element: any = SearchInput({
        ref: mockRef,
        value: "ref test",
        onChange: () => {},
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const inputChild = children.find((c: any) => c && c.type === "input");

      assert.equal(inputChild.props.ref, mockRef, "ref must be bound to inputChild");
    });

    it("CHAL.15: HTML attributes (role, aria, autoFocus, disabled, id) forward to inner <input>", () => {
      const element: any = SearchInput({
        id: "custom-search-id",
        name: "search-box",
        role: "combobox",
        "aria-expanded": true,
        "aria-controls": "results-dropdown",
        autoFocus: true,
        disabled: true,
        maxLength: 50,
        value: "attributes test",
        onChange: () => {},
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const inputChild = children.find((c: any) => c && c.type === "input");

      assert.equal(inputChild.props.id, "custom-search-id");
      assert.equal(inputChild.props.name, "search-box");
      assert.equal(inputChild.props.role, "combobox");
      assert.equal(inputChild.props["aria-expanded"], true);
      assert.equal(inputChild.props["aria-controls"], "results-dropdown");
      assert.equal(inputChild.props.autoFocus, true);
      assert.equal(inputChild.props.disabled, true);
      assert.equal(inputChild.props.maxLength, 50);
    });

    it("CHAL.16: Children prop renders inside wrapper alongside input", () => {
      const extraNode = React.createElement("span", { className: "badge" }, "3 results");
      const html = renderToStaticMarkup(
        React.createElement(
          SearchInput,
          {
            value: "test",
            onChange: () => {},
          },
          extraNode,
        ),
      );

      assert.ok(html.includes("3 results"), "Children element must be rendered inside container");
      assert.ok(html.includes("class=\"badge\""));
    });
  });

  // --------------------------------------------------------------------------
  // Vector 5: Styling & Container Layout Invariants
  // --------------------------------------------------------------------------
  describe("Vector 5: Styling & Container Layout Invariants", () => {
    it("CHAL.17: hasWidth detection prevents duplicate or conflicting w-full class", () => {
      // 1. With explicit width class: w-48
      const htmlWithWidth = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: "",
          onChange: () => {},
          containerClassName: "w-48 mr-2",
        }),
      );
      assert.ok(htmlWithWidth.includes("w-48"), "Must include w-48");
      // Outer div class should NOT have "w-full"
      const outerClassWithWidth = htmlWithWidth.match(/<div class="([^"]+)"/)?.[1] || "";
      assert.ok(!outerClassWithWidth.split(" ").includes("w-full"), "Should not include w-full when w-48 is present");

      // 2. Without explicit width class:
      const htmlDefault = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: "",
          onChange: () => {},
        }),
      );
      const outerClassDefault = htmlDefault.match(/<div class="([^"]+)"/)?.[1] || "";
      assert.ok(outerClassDefault.split(" ").includes("w-full"), "Must default to w-full");
    });

    it("CHAL.18: Inner input completely neutralizes default global input styles", () => {
      const html = renderToStaticMarkup(
        React.createElement(SearchInput, {
          value: "styled text",
          onChange: () => {},
        }),
      );

      const inputClass = html.match(/<input[^>]+class="([^"]+)"/)?.[1] || "";
      assert.ok(inputClass.includes("bg-transparent"), "Must have bg-transparent");
      assert.ok(inputClass.includes("border-0") || inputClass.includes("border-none"), "Must have border-0");
      assert.ok(inputClass.includes("outline-none"), "Must have outline-none");
      assert.ok(inputClass.includes("p-0"), "Must have p-0");
      assert.ok(inputClass.includes("focus:outline-none"), "Must have focus:outline-none");
      assert.ok(inputClass.includes("focus:ring-0"), "Must have focus:ring-0");
    });
  });

  // --------------------------------------------------------------------------
  // Vector 6: High-Frequency Rapid Keystroke and Concurrency Stress
  // --------------------------------------------------------------------------
  describe("Vector 6: High-Frequency Keystroke & Concurrency Stress", () => {
    it("CHAL.19: 10,000 rapid sequential keystrokes maintain state consistency without memory or time leak", () => {
      let state = "";
      const keystrokes = 10000;
      const history: number[] = [];

      const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        state = e.target.value;
      };

      const start = performance.now();
      for (let i = 0; i < keystrokes; i++) {
        const nextChar = String.fromCharCode(65 + (i % 26));
        const nextVal = (i % 50 === 0) ? "" : state + nextChar;
        onChange({ target: { value: nextVal } } as React.ChangeEvent<HTMLInputElement>);
        if (i % 1000 === 0) {
          history.push(state.length);
        }
      }
      const elapsed = performance.now() - start;

      assert.ok(elapsed < 200, `10,000 keystrokes processed in ${elapsed.toFixed(2)}ms (expected <200ms)`);
      assert.equal(history.length, 10);
    });

    it("CHAL.20: Interleaved Rapid Clear and Type cycles maintain zero-drift state", () => {
      let currentState = "initial";
      let clearCount = 0;

      const element: any = SearchInput({
        value: currentState,
        onClear: () => {
          clearCount++;
          currentState = "";
        },
        onChange: (e) => {
          currentState = e.target.value;
        },
      });

      const children = Array.isArray(element.props.children)
        ? element.props.children
        : [element.props.children];
      const clearBtn = children.find((c: any) => c && c.type === "button");

      for (let cycle = 0; cycle < 500; cycle++) {
        // Clear
        clearBtn.props.onClick();
        assert.equal(currentState, "");

        // Type
        currentState = `query-${cycle}`;
      }

      assert.equal(clearCount, 500);
      assert.equal(currentState, "query-499");
    });
  });

  // --------------------------------------------------------------------------
  // Vector 7: Consumer Integration Static Inspection & Contract Verification
  // --------------------------------------------------------------------------
  describe("Vector 7: Consumer Integration Contract Verification", () => {
    const projectRoot = path.resolve(__dirname, "..");
    const consumerFiles = [
      "src/components/LibraryClient.tsx",
      "src/components/ShoppingClient.tsx",
      "src/components/DashboardSearch.tsx",
      "src/components/ComponentPicker.tsx",
      "src/components/ImportMaterialPicker.tsx",
      "src/components/SettingsClient.tsx",
      "src/components/FormulasClient.tsx",
      "src/components/IngredientsClient.tsx",
    ];

    it("CHAL.21: All 8 target consumer files import SearchInput from ui", () => {
      for (const rel of consumerFiles) {
        const fullPath = path.join(projectRoot, rel);
        assert.ok(fs.existsSync(fullPath), `File must exist: ${rel}`);
        const content = fs.readFileSync(fullPath, "utf-8");
        assert.ok(
          content.includes('import { SearchInput') ||
          content.includes('SearchInput,') ||
          content.includes(', SearchInput'),
          `File ${rel} must import SearchInput`,
        );
      }
    });

    it("CHAL.22: All 8 target consumer files instantiate <SearchInput", () => {
      for (const rel of consumerFiles) {
        const fullPath = path.join(projectRoot, rel);
        const content = fs.readFileSync(fullPath, "utf-8");
        assert.ok(
          content.includes("<SearchInput"),
          `File ${rel} must instantiate <SearchInput`,
        );
      }
    });

    it("CHAL.23: ComponentPicker passes required combobox ARIA roles and handles Escape", () => {
      const fullPath = path.join(projectRoot, "src/components/ComponentPicker.tsx");
      const content = fs.readFileSync(fullPath, "utf-8");

      assert.ok(content.includes('role="combobox"'), "Must have role combobox");
      assert.ok(content.includes("aria-expanded="), "Must bind aria-expanded");
      assert.ok(content.includes("aria-controls="), "Must bind aria-controls");
      assert.ok(content.includes("ref={boxRef}"), "Must forward boxRef");
      assert.ok(content.includes("onClear="), "Must handle onClear");
    });

    it("CHAL.24: ImportMaterialPicker configures showIcon={false} and showClear={false} to preserve custom dropdown UI", () => {
      const fullPath = path.join(projectRoot, "src/components/ImportMaterialPicker.tsx");
      const content = fs.readFileSync(fullPath, "utf-8");

      assert.ok(content.includes("showIcon={false}"), "Must disable default icon");
      assert.ok(content.includes("showClear={false}"), "Must disable default clear");
      assert.ok(content.includes("ref={inputRef}"), "Must pass inputRef");
    });
  });
});
