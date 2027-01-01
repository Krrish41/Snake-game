import assert from "node:assert/strict";
import test from "node:test";
import { chooseDirection } from "../src/lib/pilot.js";
import { advanceGame, createInitialGameState, queueDirection, runGame } from "../src/lib/snakeGame.js";
import { tracePath } from "../src/lib/snakePath.js";
import { layOutText } from "../src/lib/tileText.js";

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test("the drawn snake never jumps, also not in turns and when it grows", () => {
  let state = runGame(createInitialGameState({ columns: 12, rows: 12, randomValue: 0.4 }));
  let before = tracePath(state, 1);
  for (const turn of [null, "UP", "LEFT", "UP", "RIGHT", null, "DOWN", "RIGHT", "UP", null]) {
    const food = turn === "RIGHT" ? { x: state.snake[0].x + 1, y: state.snake[0].y } : { x: 0, y: 0 };
    state = advanceGame({ ...(turn ? queueDirection(state, turn) : state), food }, 0);
    assert.equal(state.status, "running");
    for (let progress = 0; progress <= 1; progress += 0.05) {
      const now = tracePath(state, progress);
      assert.ok(far(now[0], before[0]) < 0.08, `the head moved ${far(now[0], before[0])}`);
      assert.ok(far(now.at(-1), before.at(-1)) < 0.08, `the tail moved ${far(now.at(-1), before.at(-1))}`);
      now.slice(1).forEach((point, i) => assert.ok(far(point, now[i]) < 0.14, "the line has a gap"));
      before = now;
    }
  }
});

test("at the end of a tick the head and the tail are where the rules say", () => {
  const state = advanceGame(runGame(createInitialGameState({ columns: 12, rows: 12, randomValue: 0 })), 0);
  const points = tracePath(state, 1);

  assert.ok(far(points[0], state.snake[0]) < 1e-9);
  assert.ok(far(points.at(-1), state.snake.at(-1)) < 1e-9);
});

test("name and score fit on every board, or are left out", () => {
  for (const board of [{ columns: 26, rows: 15 }, { columns: 15, rows: 23 }, { columns: 10, rows: 10 }]) {
    for (const text of ["SNAKE", "0", "42", "137"]) {
      const cells = layOutText(text, board);
      assert.ok(cells.every(({ x, y }) => x >= 0 && y >= 0 && x < board.columns && y < board.rows));
      assert.equal(new Set(cells.map(({ x, y }) => `${x}:${y}`)).size, cells.length);
    }
  }
  assert.ok(layOutText("SNAKE", { columns: 26, rows: 15 }).length > 0);
  assert.ok(layOutText("SNAKE", { columns: 15, rows: 23 }).length > 0, "it stands upright on a phone");
  assert.ok(layOutText("137", { columns: 15, rows: 23 }).length > 0);
});

test("a snake as long as on the start screen finds fruit and stays alive", () => {
  for (let seed = 1; seed <= 6; seed += 1) {
    let random = seed;
    const nextRandom = () => (random = (random * 16807) % 2147483647) / 2147483647;
    let state = runGame(createInitialGameState({ columns: 26, rows: 15, randomValue: nextRandom() }));
    for (let tick = 0; tick < 1000; tick += 1) {
      state = advanceGame(queueDirection(state, chooseDirection(state)), nextRandom());
      state = { ...state, snake: state.snake.slice(0, 16) };
    }
    assert.equal(state.status, "running");
    assert.ok(state.score > 40, `only ${state.score} fruits`);
  }
});
