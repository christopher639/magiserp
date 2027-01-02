import test from "node:test";
import assert from "node:assert/strict";
import { formatCsv } from "./format.mjs";

test("formats CSV cells and neutralizes formula-like strings", () => {
  const csv = formatCsv([
    { name: "Student, One", note: '=HYPERLINK("x")', balance: "-20.50" },
  ]);
  assert.equal(csv, 'name,note,balance\r\n"Student, One","\'=HYPERLINK(""x"")",-20.50');
});

test("returns an empty CSV for no rows", () => {
  assert.equal(formatCsv([]), "");
});
