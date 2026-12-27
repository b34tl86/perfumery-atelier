import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { MAX_ATTACHMENT_BYTES, ATTACHMENT_ACCEPT, attachmentMime, checkAttachment, safeFileName } from "../src/lib/attachmentRules";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
const file = (over: Partial<{ name: string; type: string; size: number; parentType: string; parentId: string }> = {}) => ({
  name: "sds.pdf", type: "application/pdf", size: 120_000, parentType: "formula", parentId: "f1", ...over,
});

test("the documents a bench keeps are accepted", () => {
  for (const [name, type] of [
    ["sds.pdf", "application/pdf"], ["Label.PNG", "image/png"], ["photo.jpeg", "image/jpeg"], ["gcms.csv", "text/csv"],
    ["notes.txt", "text/plain"], ["quote.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ["prices.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], ["coa.pdf", ""],
  ]) assert.deepEqual(checkAttachment(file({ name, type })), { ok: true }, name);
  assert.deepEqual(checkAttachment(file({ parentType: "ingredient" })), { ok: true });
  assert.deepEqual(checkAttachment(file({ parentType: "accord" })), { ok: true }, "an accord keeps documents like a formula");
});

test("a file that can run in a browser, or is not a document, is refused by its name whatever it claims to be", () => {
  for (const name of ["page.html", "drawing.svg", "run.exe", "macro.js", "noextension", "sds.pdf.html"]) {
    const r = checkAttachment(file({ name, type: "application/pdf" }));
    assert.equal(r.ok, false, name);
  }
});

test("a file is refused when it is empty, too large, or attached to nothing the app knows", () => {
  assert.equal(checkAttachment(file({ size: 0 })).ok, false);
  assert.equal(checkAttachment(file({ size: MAX_ATTACHMENT_BYTES + 1 })).ok, false);
  assert.deepEqual(checkAttachment(file({ size: MAX_ATTACHMENT_BYTES })), { ok: true });
  assert.equal(checkAttachment(file({ parentType: "settings" })).ok, false);
  assert.equal(checkAttachment(file({ parentId: "" })).ok, false);
  const big = checkAttachment(file({ size: 9_000_000 }));
  assert.ok(!big.ok && /4 MB/.test(big.error), "the message says the limit");
});

test("the limit fits inside what the server will accept in one request", () => {
  // Vercel refuses request bodies over 4.5 MB; next.config allows actions 5 MB.
  assert.ok(MAX_ATTACHMENT_BYTES <= 4 * 1024 * 1024);
  assert.ok(/bodySizeLimit: "5mb"/.test(read("next.config.ts")));
});

test("a stored file name cannot carry a path or control characters", () => {
  assert.equal(safeFileName("../../etc/passwd.pdf"), "passwd.pdf");
  assert.equal(safeFileName("C:\\Users\\me\\coa.pdf"), "coa.pdf");
  assert.equal(safeFileName("  my\u0000 sheet\n.pdf "), "my sheet.pdf");
  assert.equal(safeFileName("a".repeat(300) + ".pdf").length, 120);
  assert.ok(safeFileName("a".repeat(300) + ".pdf").endsWith(".pdf"));
});

test("the upload action and the panel both use the rules", () => {
  const action = read("src", "app", "actions", "attachments.ts");
  assert.ok(action.includes("checkAttachment(") && action.includes("safeFileName("), "the server checks, whatever the browser sent");
  assert.ok(!action.includes("15 * 1024 * 1024"), "the 15 MB limit that no request could reach is gone");
  for (const fn of ["uploadAttachment", "deleteAttachment", "listAttachments", "getAttachmentDownloadUrl"]) {
    const from = action.indexOf(`export async function ${fn}(`);
    assert.ok(from >= 0 && /await require(Access|Attachment)\(/.test(action.slice(from, from + 400)), `${fn} checks what the person may do`);
  }
  const panel = read("src", "components", "AttachmentPanel.tsx");
  assert.ok(panel.includes("accept={ATTACHMENT_ACCEPT}"), "the file chooser offers only what will be accepted");
  assert.ok(ATTACHMENT_ACCEPT.includes(".pdf") && !ATTACHMENT_ACCEPT.includes(".svg"));
  assert.ok(panel.includes("window.confirm("), "deleting a file asks first, because it cannot be undone");
  assert.ok(panel.includes("loadError"), "a list that failed to load says so instead of looking empty");
});

test("the table the feature needs is written down", () => {
  const sql = read("scripts", "create-attachments-table.sql");
  assert.ok(/CREATE TABLE IF NOT EXISTS "attachments"/.test(sql) && /CREATE INDEX IF NOT EXISTS "attachments_parent_idx"/.test(sql));
  for (const col of ["id", "parent_type", "parent_id", "file_name", "file_type", "file_size", "storage_key", "data_url", "label", "created_at"]) {
    assert.ok(sql.includes(`"${col}"`), `column ${col}`);
  }
});

test("the type kept with a file comes from its name, not from what the sender claimed", () => {
  assert.equal(attachmentMime("sds.PDF"), "application/pdf");
  assert.equal(attachmentMime("photo.jpg"), "image/jpeg");
  assert.equal(attachmentMime("gcms.csv"), "text/csv");
  assert.equal(attachmentMime("odd.bin"), "application/octet-stream");
  const action = read("src", "app", "actions", "attachments.ts");
  assert.ok(action.includes("attachmentMime(fileName)") && !action.includes("file.type"), "the action does not trust file.type");
});
