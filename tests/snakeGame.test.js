import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceGame,
  createInitialGameState,
  pauseGame,
  placeFood,
  queueDirection,
  runGame,
} from "../src/lib/snakeGame.js";

// On this 8x8 board the snake starts at (4,4), (3,4), (2,4) and moves right.
// The food lies in the corner (0,0), out of the way.
function startGame(changes = {}) {
  return { ...runGame(createInitialGameState({ columns: 8, rows: 8, randomValue: 0 })), ...changes };
}

function advance(state, ticks) {
  let next = state;
  for (let tick = 0; tick < ticks; tick += 1) {
    next = advanceGame(next, 0);
  }
  return next;
}

test("the snake moves one cell per tick and keeps its length", () => {
  assert.deepEqual(advance(startGame(), 1).snake, [
    { x: 5, y: 4 },
    { x: 4, y: 4 },
    { x: 3, y: 4 },
  ]);
});

test("a round can begin in every direction, from the middle of the board", () => {
  for (const [direction, x, y] of [["RIGHT", 5, 4], ["LEFT", 3, 4], ["UP", 4, 3], ["DOWN", 4, 5]]) {
    const state = runGame(createInitialGameState({ columns: 8, rows: 8, randomValue: 0, direction }));
    const next = advance(state, 1);

    assert.equal(next.status, "running");
    assert.deepEqual(next.snake.slice(0, 2), [{ x, y }, { x: 4, y: 4 }]);
  }
});

test("a turn straight back is ignored", () => {
  const state = queueDirection(startGame(), "LEFT");

  assert.deepEqual(advance(state, 1).snake[0], { x: 5, y: 4 });
});

test("two quick turns within one tick are done one after the other", () => {
  let state = queueDirection(startGame(), "UP");
  state = queueDirection(state, "LEFT");

  state = advance(state, 1);
  assert.deepEqual(state.snake[0], { x: 4, y: 3 });
  state = advance(state, 1);
  assert.deepEqual(state.snake[0], { x: 3, y: 3 });
  assert.equal(state.status, "running");
});

test("food adds a point and one cell, and new food lies on a free cell", () => {
  const state = advance(startGame({ food: { x: 5, y: 4 } }), 1);

  assert.equal(state.score, 1);
  assert.equal(state.snake.length, 4);
  assert.deepEqual(state.food, { x: 0, y: 0 });
});

test("the wall ends the game", () => {
  assert.equal(advance(startGame(), 3).status, "running");
  assert.equal(advance(startGame(), 4).status, "gameover");
  assert.equal(advance(startGame(), 4).outcome, "wall");
});

test("a wide board has its walls where its edges are", () => {
  const start = runGame(createInitialGameState({ columns: 12, rows: 4, randomValue: 0 }));

  assert.deepEqual(start.snake[0], { x: 6, y: 2 });
  assert.equal(advance(start, 5).status, "running");
  assert.equal(advance(start, 6).status, "gameover");
  assert.equal(advance(queueDirection(start, "DOWN"), 1).status, "running");
  assert.equal(advance(queueDirection(start, "DOWN"), 2).status, "gameover");
});

test("the snake dies when it runs into itself", () => {
  const snake = [
    { x: 3, y: 3 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 3 },
    { x: 4, y: 2 },
  ];

  assert.equal(advance(startGame({ snake, direction: "UP" }), 1).status, "running");
  const end = advance(queueDirection(startGame({ snake, direction: "UP" }), "RIGHT"), 1);
  assert.equal(end.status, "gameover");
  assert.equal(end.outcome, "itself");
});

test("the snake may move to the cell that its tail leaves in the same tick", () => {
  const snake = [
    { x: 3, y: 3 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 3 },
  ];

  assert.equal(advance(queueDirection(startGame({ snake, direction: "UP" }), "RIGHT"), 1).status, "running");
});

test("eating the last food on a full board wins", () => {
  const snake = [
    { x: 0, y: 1 },
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];
  const state = advance(startGame({ columns: 2, rows: 2, snake, direction: "RIGHT", food: { x: 1, y: 1 } }), 1);

  assert.equal(state.outcome, "cleared");
  assert.equal(state.score, 1);
});

test("nothing moves while the game is paused", () => {
  const paused = pauseGame(startGame());

  assert.deepEqual(advance(paused, 5), paused);
});

test("food is never placed on the snake", () => {
  const snake = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];

  assert.deepEqual(placeFood({ columns: 2, rows: 2 }, snake, 0), { x: 0, y: 1 });
  assert.deepEqual(placeFood({ columns: 2, rows: 2 }, snake, 1), { x: 1, y: 1 });
});