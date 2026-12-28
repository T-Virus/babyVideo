import test from "node:test";
import assert from "node:assert/strict";
import { assignBulkImportNumbers } from "../lib/bulk-import.ts";

test("批量导入缺省集数按列表顺序自增", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: null },
    { url: "b", no: null },
    { url: "c", no: null },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [1, 2, 3]);
});

test("批量导入已有明确集数时保留原值，后续缺省值接续其后", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: 41 },
    { url: "b", no: null },
    { url: "c", no: 43 },
    { url: "d", no: null },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [41, 42, 43, 44]);
});

test("导入已有合集时缺省集数从已有最大集数之后接续", () => {
  const rows = assignBulkImportNumbers(
    [
      { url: "a", no: null },
      { url: "b", no: null },
      { url: "c", no: 55 },
      { url: "d", no: null },
    ],
    51
  );
  assert.deepEqual(rows.map((r) => r.no), [52, 53, 55, 56]);
});

test("同批次不会分配重复集数", () => {
  const rows = assignBulkImportNumbers([
    { url: "a", no: 2 },
    { url: "b", no: null },
    { url: "c", no: null },
    { url: "d", no: 2 },
  ]);
  assert.deepEqual(rows.map((r) => r.no), [2, 3, 4, 2]);
  assert.equal(new Set(rows.slice(0, 3).map((r) => r.no)).size, 3);
});
