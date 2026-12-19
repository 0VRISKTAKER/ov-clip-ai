import test from "node:test";
import assert from "node:assert/strict";
import { getExportFormat } from "../formats.js";

test("builds vertical 9:16 export dimensions", () => {
  const format = getExportFormat("9:16");
  assert.deepEqual([format.width, format.height, format.label], [720, 1280, "vertical"]);
  assert.match(format.vf, /crop=720:1280/);
});

test("builds square 1:1 export dimensions", () => {
  const format = getExportFormat("1:1");
  assert.deepEqual([format.width, format.height, format.label], [1080, 1080, "square"]);
  assert.match(format.vf, /crop=1080:1080/);
});

test("pads landscape 16:9 without cropping", () => {
  const format = getExportFormat("16:9");
  assert.deepEqual([format.width, format.height, format.label], [1280, 720, "landscape"]);
  assert.match(format.vf, /pad=1280:720/);
});

test("falls back to vertical for unsupported values", () => {
  assert.equal(getExportFormat("4:3").ratio, "9:16");
});
