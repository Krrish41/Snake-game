import assert from "node:assert/strict";
import test from "node:test";
import { KINDS } from "../src/lib/abilities.js";
import { createDemo, menuOf, stepDemo } from "../src/lib/demo.js";
import { layOutText } from "../src/lib/tileText.js";

const BOARDS = [
  { columns: 30, rows: 15, row: 9 },
  { columns: 22, rows: 34, row: 20 },
];

function createRandom(seed) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function prepare({ columns, rows, row }, seed) {
  const random = createRandom(seed);
  const menu = KINDS.map((kind, i) => ({ kind, x: 3 + i * 5, y: row }));
  const letters = layOutText("SNAKE", { columns, rows }, rows - row);
  return { demo: createDemo({ columns, rows, letters, menu }, random), random };
}

test("the snake on the start screen shows all four kinds of special food", () => {
  for (const board of BOARDS) {
    let { demo, random } = prepare(board, 7);
    const shown = new Set();
    for (let step = 0; step < 900; step += 1) {
      demo = stepDemo(demo, random);
      if (demo.swallowed) {
        shown.add(demo.swallowed);
        assert.ok(!menuOf(demo).some(({ kind }) => kind === demo.swallowed), "what is eaten is gone");
      }
      assert.equal(menuOf(demo).length, demo.eaten ? 3 : 4);
      assert.ok(demo.snake.length <= 16);
    }
    assert.deepEqual([...shown].sort(), [...KINDS].sort(), `${board.columns} columns`);
  }
});

test("without a menu there is only fruit, as in the classic game", () => {
  const { demo: full, random } = prepare(BOARDS[0], 3);
  let demo = { ...full, menu: [] };
  for (let step = 0; step < 400; step += 1) {
    demo = stepDemo(demo, random);
    assert.equal(demo.active, null);
    assert.equal(demo.special, null);
  }
});
