import test from "node:test";
import assert from "node:assert/strict";
import { buildSrt, srtTime } from "../captions.js";

test("formats SRT timestamps with millisecond precision", () => {
  assert.equal(srtTime(65.25), "00:01:05,250");
});

test("clips caption times to the selected clip and preserves text", () => {
  const srt = buildSrt([
    { start: 9, end: 12, text: "lead in" },
    { start: 11, end: 15.5, text: "keep this moment" },
    { start: 30, end: 34, text: "outside" }
  ], 10, 20);
  assert.equal(srt, "1\n00:00:00,000 --> 00:00:02,000\nlead in\n\n2\n00:00:01,000 --> 00:00:05,500\nkeep this moment\n");
});

test("returns an empty string when no captions overlap", () => {
  assert.equal(buildSrt([{ start: 30, end: 35, text: "later" }], 0, 20), "");
});

test("sanitizes multiline text and SRT arrow tokens", () => {
  const srt = buildSrt([{ start: 0, end: 3, text: "first line\\nsecond --> line" }], 0, 5);
  assert.equal(srt, "1\\n00:00:00,000 --> 00:00:03,000\\nfirst line second → line\\n");
});
