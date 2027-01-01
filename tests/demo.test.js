import assert from "node:assert/strict";
import test from "node:test";
import { KINDS, tickLength } from "../src/lib/abilities.js";
import { createDemo, demoTick, goneFrom, makeWish, stepDemo } from "../src/lib/demo.js";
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

test("the snake on the start screen shows the four kinds of special food one after the other", () => {
  for (const board of BOARDS) {
    let { demo, random } = prepare(board, 7);
    const shown = [];
    for (let step = 0; step < 900; step += 1) {
      demo = stepDemo(demo, random);
      if (demo.swallowed) {
        shown.push(demo.swallowed);
      }
      if (demo.swallowed || demo.active) {
        assert.equal(goneFrom(demo), demo.swallowed ?? demo.active.kind, "what is eaten is gone while it works");
      }
      assert.ok(demo.snake.length <= 16);
    }
    assert.ok(shown.length >= 5, `${shown.length} in 900 steps`);
    assert.deepEqual(shown, shown.map((_, i) => KINDS[i % KINDS.length]), `${board.columns} columns`);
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

test("after a click the snake shows this food and no other, whatever it was doing", () => {
  for (const board of BOARDS) {
    for (const kind of KINDS) {
      for (let seed = 1; seed <= 3; seed += 1) {
        let { demo, random } = prepare(board, seed);
        for (let step = 0; step < 20 + seed * 92; step += 1) {
          demo = stepDemo(demo, random);
        }
        demo = makeWish(demo, kind);
        assert.equal(goneFrom(demo), null, "its tile is full again at once");

        let wait = 0;
        let times = 0;
        for (let step = 0; step < 400; step += 1) {
          wait += times ? 0 : demoTick(demo);
          demo = stepDemo(demo, random);
          assert.equal(demo.wish, kind, "a new snake keeps the wish");
          if (demo.swallowed) {
            assert.equal(demo.swallowed, kind);
            times += 1;
          }
        }
        assert.ok(wait <= 3600, `${kind} comes after ${wait} ms`);
        assert.ok(times >= 2, `${kind} is shown ${times} times`);
      }
    }
  }
});

test("the snake goes around what the page covers, and the fruit never lies there", () => {
  const rectangle = (left, top, columns, rows) =>
    Array.from({ length: columns * rows }, (_, i) => ({ x: left + (i % columns), y: top + Math.floor(i / columns) }));
  for (const { columns, rows, row } of BOARDS) {
    for (const [i, kind] of KINDS.entries()) {
      // The card above the food, and the buttons below all four. On a phone both are nearly as wide as the board.
      const isPhone = rows > columns;
      const card = isPhone ? rectangle(1, row - 8, 20, 6) : rectangle(i * 5, row - 4, 7, 3);
      const hidden = [...card, ...(isPhone ? rectangle(1, row + 4, 20, 8) : rectangle(4, row + 3, 14, 2))];
      const keys = new Set(hidden.map(({ x, y }) => `${x}:${y}`));
      let steps = 0;
      let covered = 0;
      for (let seed = 1; seed <= 2; seed += 1) {
        let { demo, random } = prepare({ columns, rows, row }, seed);
        demo = makeWish({ ...demo, hidden }, kind);
        let wait = 0;
        let times = 0;
        for (let step = 0; step < 400; step += 1) {
          wait += demo.hurries ? demoTick(demo) : 0;
          const before = demo.score;
          demo = stepDemo(demo, random);
          steps += 1;
          times += Number(Boolean(demo.swallowed));
          covered += Number(keys.has(`${demo.snake[0].x}:${demo.snake[0].y}`));
          assert.ok(demo.score === before || !keys.has(`${demo.food.x}:${demo.food.y}`), "a new fruit lies under the page");
        }
        assert.ok(wait <= 3600, `${kind} comes after ${wait} ms`);
        assert.ok(times >= 2, `${kind} is shown ${times} times`);
      }
      assert.ok(covered / steps < 0.06, `${kind}: ${covered} of ${steps} steps under the page`);
    }
  }
});

test("the snake hurries only on the way to the food", () => {
  let { demo, random } = prepare(BOARDS[0], 5);
  demo = makeWish(demo, "slow");
  assert.ok(demoTick(demo) < tickLength(demo));
  while (!demo.swallowed) {
    demo = stepDemo(demo, random);
  }
  assert.equal(demoTick(demo), tickLength(demo));
  demo = makeWish(demo, null);
  assert.equal(demo.wish, null);
  assert.equal(demoTick(demo), tickLength(demo));
});

test("the snake turns at once if the food lies behind it", () => {
  for (const { columns, rows, row } of BOARDS) {
    let { demo, random } = prepare({ columns, rows, row }, 4);
    const snake = Array.from({ length: 6 }, (_, i) => ({ x: 10 - i, y: row - 2 }));
    demo = makeWish({ ...demo, snake, direction: "RIGHT" }, "slow");
    let steps = 0;
    while (!demo.swallowed) {
      demo = stepDemo(demo, random);
      steps += 1;
    }
    // Seven cells to the left and two down, and up to four for the turn.
    assert.ok(steps <= 13, `${steps} steps`);
  }
});

test("the scissors always have a tail to cut", () => {
  let { demo, random } = prepare(BOARDS[1], 9);
  demo = makeWish(demo, "cut");
  const cuts = [];
  for (let step = 0; step < 900; step += 1) {
    demo = stepDemo(demo, random);
    if (demo.dropped.length) {
      cuts.push(demo.dropped.length);
    }
  }
  assert.ok(cuts.length >= 3, `${cuts.length} cuts`);
  assert.ok(cuts.slice(1).every((length) => length >= 3), `cells: ${cuts}`);
});
