import assert from "node:assert/strict";
import test from "node:test";
import { KINDS, advanceRound, withAbilities } from "../src/lib/abilities.js";
import { MISSIONS, SETS, cleanDone, finishedSets, listMissions, openMissions, readTick, setOf, stepMissions, wishesOf } from "../src/lib/missions.js";
import { createInitialGameState, queueDirection, runGame } from "../src/lib/snakeGame.js";
import { REWARDS, FIELDS, SNAKES, opened } from "../src/lib/wardrobe.js";

const BOARD = { columns: 12, rows: 12 };
const startRound = (changes = {}) => ({ ...withAbilities(runGame(createInitialGameState({ ...BOARD, randomValue: 0 }))), ...changes });
const line = (length, x = 10, y = 6) => Array.from({ length }, (_, i) => ({ x: x - i, y }));
const idOf = (text) => {
  const id = MISSIONS.findIndex((mission) => mission.text === text);
  assert.ok(id >= 0, text);
  return id;
};

// Plays real ticks and returns how far one mission got. A step is a turn, or a change of the state before the tick.
function play(text, steps, changes) {
  const id = idOf(text);
  let state = startRound(changes);
  let missions = { ...openMissions([]), set: Math.floor(id / 3) };
  missions = { ...missions, counters: [0, 1, 2].map((i) => MISSIONS[missions.set * 3 + i].start) };
  for (const step of steps) {
    const before = typeof step === "string" ? queueDirection(state, step) : { ...state, ...step };
    state = advanceRound(before, { random: () => 0 });
    assert.equal(state.status, "running", `${text}: the snake died at ${JSON.stringify(before.snake[0])}`);
    missions = stepMissions(missions, readTick(before, state));
  }
  return listMissions(missions, state)[id % 3];
}
const repeat = (times, step) => Array.from({ length: times }, () => step);
// Eats a fruit in every tick, going back and forth on the free rows from (1,1) on.
function meals(number) {
  const steps = [];
  let [x, y, way] = [1, 1, 1];
  for (let i = 0; i < number; i += 1) {
    const isEnd = x + way < 1 || x + way > 10;
    const from = [x, y];
    if (isEnd) y += 1;
    else x += way;
    steps.push({ from, turn: isEnd ? "DOWN" : way > 0 ? "RIGHT" : "LEFT", food: { x, y } });
    if (isEnd) way = -way;
  }
  return steps.map(({ turn, food }) => ({ turns: [turn], food }));
}
const corner = { snake: [{ x: 1, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }], left: [{ x: 1, y: 4 }, { x: 1, y: 5 }], direction: "UP", untilSpecial: 99 };

test("there are 24 missions in eight sets, each with its own short sentence", () => {
  assert.equal(MISSIONS.length, 24);
  assert.equal(new Set(MISSIONS.map(({ text }) => text)).size, 24);
  assert.ok(MISSIONS.every(({ text }) => text.length <= 36));
  assert.ok(MISSIONS.every(({ needs }) => !needs || KINDS.includes(needs)));
});

test("fruits are counted, and the limit in seconds forgets the old ones", () => {
  assert.equal(play("Eat 5 fruits", meals(4), corner).count, 4);
  assert.ok(play("Eat 5 fruits", meals(5), corner).isDone);
  assert.ok(play("Eat 5 in 20 seconds", meals(5), corner).isDone);

  const wait = ["RIGHT", "DOWN", "LEFT", "UP"];
  const circles = Array.from({ length: 160 }, (_, i) => wait[i % 4]);
  const start = { food: { x: 11, y: 11 }, snake: line(3, 6), untilSpecial: 99 };
  const late = play("Eat 5 in 20 seconds", [{ food: { x: 7, y: 6 } }, { food: { x: 11, y: 11 } }, ...circles.map((turn) => turn)], start);
  assert.equal(late.count, 0);
});

test("crossing the field counts only without a turn, from wall to wall", () => {
  const atLeftWall = { snake: [{ x: 0, y: 5 }, { x: 0, y: 6 }, { x: 0, y: 7 }], direction: "UP", food: { x: 5, y: 11 } };
  assert.equal(play("Cross the field in one straight line", ["RIGHT", ...repeat(9, {})], atLeftWall).count, 0);
  assert.ok(play("Cross the field in one straight line", ["RIGHT", ...repeat(10, {})], atLeftWall).isDone);
  assert.equal(play("Cross the field in one straight line", ["RIGHT", ...repeat(4, {}), "DOWN", "RIGHT", ...repeat(5, {})], atLeftWall).count, 0);
});

test("the four corners count once each", () => {
  const start = { snake: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }], direction: "LEFT", food: { x: 5, y: 5 } };
  const sides = ["DOWN", "RIGHT", "UP"].flatMap((turn) => [turn, ...repeat(10, {})]);
  assert.equal(play("Touch all four corners", [{}], start).count, 1);
  assert.equal(play("Touch all four corners", [{}, ...sides.slice(0, 11)], start).count, 2);
  assert.ok(play("Touch all four corners", [{}, ...sides], start).isDone);
});

test("once around along the wall needs every cell of it in one go", () => {
  const start = { snake: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }], direction: "LEFT", food: { x: 5, y: 5 } };
  const around = [{}, ...["DOWN", "RIGHT", "UP", "LEFT"].flatMap((turn) => [turn, ...repeat(10, {})])];
  assert.equal(play("Go once around along the wall", around.slice(0, 43), start).count, 43);
  assert.ok(play("Go once around along the wall", around.slice(0, 44), start).isDone);
  assert.equal(play("Go once around along the wall", [...around.slice(0, 5), "RIGHT"], start).count, 0);
});

test("the wall breaks a row of fruits, and the fruit then stays away from it", () => {
  assert.equal(play("Eat 6 without touching the wall", meals(5), corner).count, 5);
  assert.ok(play("Eat 6 without touching the wall", meals(6), corner).isDone);
  const touch = [...meals(5), { turns: ["UP"], food: { x: 11, y: 11 } }];
  assert.equal(play("Eat 6 without touching the wall", touch, corner).count, 0);
  assert.equal(wishesOf({ done: [9, 11], set: 3 }).margin, 1);
});

test("slow time, magnet, ghost and cut count when they really do something", () => {
  assert.equal(play("Slow down time", [{ special: { kind: "slow", x: 7, y: 6, left: 9 } }], { food: { x: 0, y: 0 } }).count, 0);
  assert.ok(play("Slow down time", [{ swallowed: "slow" }]).isDone);
  assert.equal(play("Eat 4 fruits in slow time", [{ swallowed: "slow" }, ...[8, 9].map((x) => ({ food: { x, y: 6 } }))]).count, 2);
  assert.equal(play("Catch 3 rolling fruits", [{ food: { x: 7, y: 6 } }]).count, 0);
  assert.equal(play("Catch 3 rolling fruits", [{ food: { x: 7, y: 6, rolled: 2 } }]).count, 1);
  const through = ["UP", "LEFT", "DOWN", "DOWN"];
  assert.ok(play("Pass through yourself", through, { snake: line(8), swallowed: "ghost", food: { x: 0, y: 0 } }).isDone);
  assert.ok(play("Throw off your tail", [{ swallowed: "cut" }], { snake: line(6) }).isDone);
  assert.equal(play("Throw off 8 cells at once", [{ swallowed: "cut" }], { snake: line(9) }).count, 3);
});

test("chasing the tail counts the cells that it has just left", () => {
  const square = { snake: [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }], direction: "UP", food: { x: 0, y: 0 } };
  const circle = ["RIGHT", "DOWN", "LEFT", "UP", "RIGHT", "DOWN", "LEFT", "UP"];
  assert.ok(play("Chase your own tail for 8 steps", circle, square).isDone);
  assert.equal(play("Chase your own tail for 8 steps", [...circle.slice(0, 7), {}], square).count, 0);
});

test("a square is full when the snake covers all of its 16 cells", () => {
  const coil = [];
  for (let y = 3; y < 7; y += 1) {
    const row = [3, 4, 5, 6].map((x) => ({ x, y }));
    coil.push(...(y % 2 ? row : row.reverse()));
  }
  // The last cell of the square is still free in front of the head.
  const [next, ...snake] = [...coil].reverse();
  const start = { snake: [...snake, { x: 3, y: 2 }], direction: "LEFT", food: { x: 0, y: 0 } };
  assert.deepEqual(next, { x: 3, y: 6 });
  assert.ok(play("Fill a 4 by 4 square with yourself", [{}], start).isDone);
  assert.ok(play("Fill a 4 by 4 square with yourself", [{}], { snake: line(8) }).count < 8);
});

test("a fruit with three turns breaks the row of short ways", () => {
  const start = { snake: line(3, 6), direction: "RIGHT", food: { x: 0, y: 0 }, untilSpecial: 99 };
  const short = [{ food: { x: 7, y: 6 } }, { turns: ["UP"], food: { x: 7, y: 5 } }];
  assert.equal(play("Eat 6, each with 2 turns or fewer", short, start).count, 2);
  const long = ["RIGHT", "UP", "RIGHT"].map((turn) => ({ turns: [turn], food: { x: 0, y: 0 } }));
  assert.equal(play("Eat 6, each with 2 turns or fewer", [...short, ...long, { turns: ["DOWN"], food: { x: 9, y: 5 } }], start).count, 0);
});

test("lighting up the floor counts every tile once, and the goal follows the board", () => {
  assert.equal(play("Light up half of the floor", repeat(4, {}), { food: { x: 0, y: 0 } }).count, 4);
  assert.equal(play("Light up half of the floor", [{}]).goal, 72);
  assert.equal(play("Light up every tile", [{}]).goal, 144);
});

test("the third mission opens something, and the next three follow a little later", () => {
  const tick = { passed: 140, time: 140, ...BOARD, head: { x: 5, y: 5 }, snake: line(3), length: 3, ate: false };
  let state = openMissions([0, 1]);
  state = stepMissions(state, { ...tick, started: "slow" });
  assert.deepEqual(state.news, [2]);
  assert.equal(state.reward, 0);
  assert.ok(listMissions(state, BOARD).every(({ isDone }) => isDone));

  state = stepMissions(state, tick);
  assert.equal(state.reward, null, "only once");
  assert.equal(state.set, 0);
  for (let i = 0; i < 20; i += 1) state = stepMissions(state, tick);
  assert.equal(state.set, 1);
  assert.ok(listMissions(state, BOARD).every(({ isDone }) => !isDone));
});

test("a finished mission stays finished in the next round, the counters begin again", () => {
  const list = listMissions(openMissions([1]), BOARD);
  assert.deepEqual(list.map(({ isDone }) => isDone), [false, true, false]);
  assert.equal(list[0].count, 0);
});

test("after the last mission all three lamps stay on", () => {
  const all = MISSIONS.map((_, id) => id);
  assert.equal(setOf(all), SETS - 1);
  const state = stepMissions(openMissions(all), { passed: 9999 });
  assert.ok(listMissions(state, BOARD).every(({ isDone }) => isDone));
  assert.deepEqual(wishesOf(state), { wanted: [], margin: 0, paints: null });
});

test("every set opens something, and after all of them everything is open", () => {
  assert.equal(REWARDS.length, SETS);
  assert.deepEqual(opened([]), { snakes: [0], fields: [0] });
  const all = opened(finishedSets(MISSIONS.map((_, id) => id)));
  assert.deepEqual(all.snakes, SNAKES.map((_, i) => i));
  assert.deepEqual(all.fields, FIELDS.map((_, i) => i));
});

test("broken or old data from the browser does no harm", () => {
  for (const value of [null, "3", {}, [NaN, -1, 24, 1.5, "1", null]]) assert.deepEqual(cleanDone(value), []);
  assert.deepEqual(cleanDone([2, 2, 5]), [2, 5]);
});
