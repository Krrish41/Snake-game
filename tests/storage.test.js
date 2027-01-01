import assert from "node:assert/strict";
import test from "node:test";
import { MISSIONS, SETS, finishedSets } from "../src/lib/missions.js";
import { cleanProgress } from "../src/lib/storage.js";
import { FIELDS, REWARDS, SNAKES, opened } from "../src/lib/wardrobe.js";

const fresh = { done: [], look: { snake: 0, field: 0 }, mode: "missions" };

test("a first visit and broken progress both start from the beginning", () => {
  for (const text of [null, "", "{", "null", "7", '"x"', '{"done":{},"look":null,"mode":5}', '{"done":[99,-1,0.5,"1"]}']) {
    assert.deepEqual(cleanProgress(text), fresh, String(text));
  }
});

test("progress comes back as it was saved", () => {
  const progress = { done: [0, 1, 2, 4], look: { snake: 1, field: 0 }, mode: "classic" };
  assert.deepEqual(cleanProgress(JSON.stringify(progress)), progress);
});

test("only what the missions have opened can be worn", () => {
  const cheated = { done: [0, 1], look: { snake: 5, field: 3 }, mode: "missions" };
  assert.deepEqual(cleanProgress(JSON.stringify(cheated)).look, { snake: 0, field: 0 });
});

test("every set opens something, and all sets together open everything", () => {
  assert.equal(REWARDS.length, SETS);
  const all = opened(finishedSets(MISSIONS.map((_, id) => id)));
  assert.deepEqual(all.snakes, SNAKES.map((_, i) => i));
  assert.deepEqual(all.fields, FIELDS.map((_, i) => i));
});
