import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTranscriptChunks } from "../transcript.js";

test("preserves valid timestamped chunks", () => {
  const chunks = normalizeTranscriptChunks([
    { timestamp: [2, 4], text: "Hello there" },
    { timestamp: [4, 7], text: "This is another sentence" }
  ], "", 20);
  assert.deepEqual(chunks.map(x => [x.start, x.end]), [[2, 4], [4, 7]]);
});

test("estimates a missing final chunk end and clamps to source duration", () => {
  const chunks = normalizeTranscriptChunks([
    { timestamp: [8, null], text: "A final spoken sentence with several words" }
  ], "", 10);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].start, 8);
  assert.equal(chunks[0].end, 10);
});

test("uses previous end when a chunk start is missing", () => {
  const chunks = normalizeTranscriptChunks([
    { timestamp: [1, 3], text: "First spoken phrase" },
    { timestamp: [null, null], text: "Second spoken phrase follows" }
  ], "", 20);
  assert.equal(chunks[1].start, 3);
  assert.ok(chunks[1].end > chunks[1].start);
});

test("falls back to full transcript when chunk timestamps are absent", () => {
  const chunks = normalizeTranscriptChunks([], "Transcript without chunk timestamps", 18);
  assert.deepEqual(chunks, [{ start: 0, end: 18, text: "Transcript without chunk timestamps" }]);
});

test("ignores empty chunks and empty transcripts", () => {
  assert.deepEqual(normalizeTranscriptChunks([{ timestamp: [0, 1], text: " " }], "", 10), []);
  assert.deepEqual(normalizeTranscriptChunks([], "", 10), []);
});

test("splits un-timestamped full transcripts into bounded speech windows", () => {
  const words = Array.from({ length: 45 }, (_, i) => "word" + i).join(" ");
  const chunks = normalizeTranscriptChunks([], words, 90);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].start, 0);
  assert.equal(chunks.at(-1).end, 90);
  assert.ok(chunks.every(x => x.end > x.start && x.end - x.start <= 40));
});

test("falls back when every Whisper chunk is missing timestamps", () => {
  const chunks = normalizeTranscriptChunks([
    { timestamp: [null, null], text: "First untimed segment" },
    { timestamp: [null, null], text: "Second untimed segment" }
  ], "First untimed segment. Second untimed segment.", 24);
  assert.ok(chunks.length > 0);
  assert.equal(chunks[0].start, 0);
  assert.equal(chunks.at(-1).end, 24);
});
