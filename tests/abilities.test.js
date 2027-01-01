import assert from "node:assert/strict";
import test from "node:test";
import { KINDS, advanceRound, tickLength, withAbilities } from "../src/lib/abilities.js";
import { TICK_MS, createInitialGameState, queueDirection, runGame } from "../src/lib/snakeGame.js";

// On this 12x12 board the snake starts at (6,6), (5,6), (4,6) and moves right. The food lies in a corner.
function startRound(changes = {}) {
  return { ...withAbilities(runGame(createInitialGameState({ columns: 12, rows: 12, randomValue: 0 }))), ...changes };
}
const random = () => 0;
const advance = (state, turns = [null], options = {}) =>
  turns.reduce((now, turn) => advanceRound(turn ? queueDirection(now, turn) : now, { random, ...options }), state);
const line = (length, x = 10, y = 6) => Array.from({ length }, (_, i) => ({ x: x - i, y }));
const working = (kind, left = 5000) => ({ active: { kind, left, lasts: left } });

test("special food works from the tick after the head has reached it, and gives no point", () => {
  let state = startRound({ special: { kind: "slow", x: 7, y: 6, left: 5000 } });
  state = advance(state);
  assert.equal(state.special, null);
  assert.equal(state.active, null);
  assert.equal(state.score, 0);
  assert.equal(state.snake.length, 3);
  state = advance(state);
  assert.equal(state.active.kind, "slow");
});

test("slow time makes the ticks longer, and ends after eight seconds of play", () => {
  let state = advance(startRound({ swallowed: "slow" }));
  assert.ok(tickLength(state) > TICK_MS);
  let time = 0;
  while (state.active && time < 20000) {
    time += tickLength(state);
    state = advance(state, [{ RIGHT: "DOWN", DOWN: "LEFT", LEFT: "UP", UP: "RIGHT" }[state.direction]]);
  }
  assert.equal(tickLength(state), TICK_MS);
  assert.ok(Math.abs(time - 8000) < 300, `${time} ms`);
});

test("a ghost goes through itself once, and dies the second time", () => {
  const loop = ["UP", "LEFT", "DOWN"];
  const body = { snake: line(8), direction: "RIGHT" };
  assert.equal(advance(startRound(body), loop).outcome, "itself");

  let state = advance(startRound({ ...body, ...working("ghost", Infinity) }), loop);
  assert.equal(state.status, "running");
  assert.equal(state.passes, 0, "the head is still inside");
  state = advance(state);
  assert.equal(state.passes, 1);
  assert.equal(state.active, null);
  assert.equal(advance({ ...state, snake: line(8), direction: "RIGHT" }, loop).outcome, "itself");
});

test("a ghost doesn't go through the wall", () => {
  assert.equal(advance(startRound({ ...working("ghost", Infinity), snake: line(3, 11) })).outcome, "wall");
});

test("the magnet rolls the fruit to the head, never into the snake or into the special food", () => {
  let state = startRound({ ...working("magnet"), food: { x: 11, y: 0 } });
  const far = ({ food, snake: [head] }) => Math.hypot(food.x - head.x, food.y - head.y);
  let before = state;
  for (const turn of ["UP", "LEFT", null, null, null, "DOWN", null, null]) {
    state = advance(state, [turn]);
    const moved = Math.abs(state.food.x - before.food.x) + Math.abs(state.food.y - before.food.y);
    assert.ok(moved <= 1, "it rolls one cell at most");
    if (moved) assert.ok(far(state) < far({ food: before.food, snake: state.snake }));
    assert.ok(!state.snake.some(({ x, y }) => x === state.food.x && y === state.food.y));
    before = state;
  }
  assert.ok(state.food.rolled >= 3);
});

test("without the magnet the fruit stays where it is", () => {
  assert.deepEqual(advance(startRound(), [null, "UP", null, null]).food, { x: 0, y: 0 });
});

test("the cut takes a third of the snake, but never more than leaves three cells", () => {
  const long = advance(startRound({ snake: line(12, 9), swallowed: "cut" }));
  assert.equal(long.snake.length, 8);
  assert.equal(long.dropped.length, 4);
  assert.deepEqual(long.left[0], { x: 2, y: 6 }, "the tail goes on from where the cut was");
  assert.equal(advance(long).dropped.length, 0, "only in one tick");
  assert.equal(advance(startRound({ swallowed: "cut" })).snake.length, 3);
});

test("special food comes after two fruits, then after four, and leaves after ten seconds", () => {
  const eat = (state) => advance({ ...state, snake: line(4, 6), direction: "RIGHT", turns: [], food: { x: 7, y: 6 } });
  let state = eat(startRound());
  assert.equal(state.special, null);
  state = eat(state);
  assert.ok(KINDS.includes(state.special.kind));
  const { kind } = state.special;

  const round = ["DOWN", "LEFT", "UP", "RIGHT"];
  let ticks = 0;
  state = { ...state, snake: line(3, 7) }; // short enough to go in circles
  while (state.special && ticks < 200) {
    state = advance({ ...state, food: { x: 11, y: 11 } }, [round[ticks % 4]]);
    ticks += 1;
  }
  assert.ok(Math.abs(ticks * TICK_MS - 10000) < TICK_MS * 2);

  for (let i = 0; i < 3; i += 1) {
    state = eat(state);
    assert.equal(state.special, null);
  }
  state = eat(state);
  assert.notEqual(state.special.kind, kind, "never the same twice");
});

test("what an open mission needs comes first", () => {
  for (const kind of KINDS) {
    const state = startRound({ untilSpecial: 1, food: { x: 7, y: 6 } });
    assert.equal(advance(state, [null], { wanted: [kind] }).special.kind, kind);
  }
});

test("special food never lies on the snake, on the fruit, at the wall or right in front of the head", () => {
  for (let i = 0; i < 1; i += 0.05) {
    const { special, snake, food } = advance(startRound({ untilSpecial: 1, food: { x: 7, y: 6 } }), [null], { random: () => i });
    assert.ok(![...snake, food].some(({ x, y }) => x === special.x && y === special.y));
    assert.ok(special.x > 0 && special.y > 0 && special.x < 11 && special.y < 11);
    assert.ok(Math.abs(special.x - snake[0].x) + Math.abs(special.y - snake[0].y) >= 4);
  }
});

test("nothing counts on while the round is paused", () => {
  const paused = startRound({ ...working("slow"), status: "paused" });
  assert.equal(advance(paused, [null, null]), paused);
});
