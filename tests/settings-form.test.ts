import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "src", ...p), "utf8");
const form = () => read("components", "SettingsClient.tsx");
/** Everything in src except the form, the save action, the schema and the defaults. */
function usedElsewhere(field: string): boolean {
  const skip = new Set(["components/SettingsClient.tsx", "db/schema.ts"]);
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
    );
  const root = path.join(__dirname, "..", "src");
  return walk(root).some((file) => {
    const rel = path.relative(root, file);
    if (skip.has(rel)) return false;
    return fs
      .readFileSync(file, "utf8")
      .split("\n")
      .some((line) => {
        if (!new RegExp(`\\b${field}\\b`).test(line)) return false;
        if (rel === "db/queries.ts" && new RegExp(`^\\s*${field}: `).test(line)) return false; // DEFAULT_SETTINGS
        if (rel === "app/actions/index.ts" && line.includes(`${field}: formData.has(`)) return false; // saveSettings
        return true;
      });
  });
}

const REMOVED = ["ifraAmendment", "ifraDefaultCategory", "allergenThreshold", "benchDisplayMode", "odorPaletteScheme", "profileName", "profileEmail", "profilePhone", "profileAvatar", "profileLanguage", "profileTimezone"];
const WIRED = ["lowStockThresholdGrams", "retestAlertIntervalDays", "maturationDays", "balancePrecision", "defaultTrialBatchSize", "defaultCarrierSolvent", "houseName"];

test("the settings form no longer offers fields that nothing reads", () => {
  for (const field of REMOVED) assert.ok(!form().includes(`name="${field}"`), `${field} is not on the form`);
  assert.ok(!form().includes('activeTab === "profile"'), "the Profile tab is gone; the Account panel is where the owner is shown");
});

test("every field still on the form is read by something", () => {
  const names = [...form().matchAll(/name="([a-zA-Z]+)"/g)].map((m) => m[1]);
  const settingsFields = names.filter((n) => !["currentPassword", "newPassword", "confirmPassword", "clearGoogleApiKey", "clearOpenaiApiKey", "clearAnthropicApiKey", "code", "aedPerUnit", "googleApiKey", "openaiApiKey", "anthropicApiKey"].includes(n));
  const dead = [...new Set(settingsFields)].filter((n) => !usedElsewhere(n));
  assert.deepEqual(dead, [], "fields on the form that no other code reads");
});

test("the fields kept for wiring are on the form", () => {
  for (const field of WIRED) assert.ok(form().includes(`name="${field}"`), `${field} is on the form`);
});

test("AI and backups are for the superadmin, and My account is open to everybody", () => {
  const tab = form().slice(form().indexOf('activeTab === "intelligence"'));
  const order = ['title="Olfactory AI Intelligence"', "<BackupPanel />", 'title="System Status & Infrastructure"', 'title="Security & Confidentiality"', 'title="Account"'];
  const at = order.map((part) => tab.indexOf(part));
  assert.ok(at.every((i) => i > 0), "every card is still there");
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(form(), /isOwner && activeTab === "intelligence"/);
  const account = tab.slice(tab.indexOf('activeTab === "account"'));
  assert.ok(account.includes('title="Security & Confidentiality"') && account.includes('title="Account"') && !account.includes("<BackupPanel />"));
  assert.match(tab, /role="switch"\s+aria-checked=\{privacy\}/, "privacy is announced as a switch");
});

test("the Anthropic key can be saved, and never reaches the browser or a backup", () => {
  assert.ok(form().includes('name="anthropicApiKey"') && form().includes('name="clearAnthropicApiKey"'));
  assert.match(read("app", "actions", "index.ts"), /anthropicApiKey: providerKey\("anthropicApiKey", "clearAnthropicApiKey"\)/);
  assert.match(read("db", "queries.ts"), /return \{ \.\.\.row,[^}]*anthropicApiKey: ""/);
  assert.match(read("lib", "backup.ts"), /SECRET_COLUMNS[^\n]*"anthropicApiKey"/);
});
