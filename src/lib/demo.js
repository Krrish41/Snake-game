// The snake on the start screen. It eats the fruit on the letters, and in between one special food after the other.
// Who clicks on a food gets a `wish`: the snake hurries there and shows only this one, until the wish is over.

import { advanceRound, tickLength, withAbilities } from "./abilities.js";
import { chooseDirection } from "./pilot.js";
import { createInitialGameState, queueDirection, runGame, sameCell, toCellKey } from "./snakeGame.js";

const LONGEST = 16;
const GROWS_TO = 9; // without food, a shorter snake can hardly show the ghost and the scissors
const HURRY_MS = 60; // for one cell

// `letters` are the cells of the name, `menu` is the special food below it: { kind, x, y }. It can be empty.
// `hidden` are the cells under the buttons and the open card. The snake goes around them, because nobody would see it there.
export function createDemo({ columns, rows, letters, menu, wish = null, hidden = [] }, random = Math.random) {
  const state = withAbilities(runGame(createInitialGameState({ columns, rows })));
  return makeWish(layFruit({ ...state, letters, menu, hidden, eaten: null, eatenAt: -1, untilSpecial: Infinity }, random), wish);
}

// What worked until now is over at once. `kind` is null if there is no wish any more.
export function makeWish(demo, kind) {
  return kind ? { ...demo, wish: kind, hurries: true, active: null, swallowed: null, eatenAt: -1 } : { ...demo, wish: null, hurries: false };
}

// The kind whose tile is empty. It comes back when it no longer works and the snake has eaten the next fruit.
export const goneFrom = ({ eaten, eatenAt, active, swallowed, score }) => (active || swallowed || score === eatenAt ? eaten : null);

export const demoTick = (demo) => (demo.hurries ? HURRY_MS : tickLength(demo));

export function stepDemo(demo, random = Math.random) {
  const gone = goneFrom(demo);
  const there = demo.menu.filter(({ kind }) => kind !== gone);
  const others = demo.wish ? there.filter(({ kind }) => kind !== demo.wish) : [];
  const direction = chooseDirection({ ...demo, special: gone ? null : nextOnMenu(demo), avoid: [...others, ...demo.hidden] });
  let next = advanceRound(queueDirection(demo, direction), { random });
  if (next.status !== "running") {
    return createDemo(demo, random);
  }
  const met = there.find((food) => sameCell(food, next.snake[0]) && !others.includes(food));
  if (met) {
    next = { ...next, swallowed: met.kind, eaten: met.kind, eatenAt: next.score, hurries: false };
  }
  return next.grew ? shorten(layFruit(next, random), demo) : growBack(next, demo);
}

function nextOnMenu({ menu, eaten, wish }) {
  return menu.find(({ kind }) => kind === wish) ?? menu[(menu.findIndex(({ kind }) => kind === eaten) + 1) % menu.length] ?? null;
}

// The fruit lies on the letters, so that the light passes them.
function layFruit(demo, random) {
  const taken = new Set([...demo.snake, ...demo.menu, ...demo.hidden].map(toCellKey));
  const isFree = (cell) => !taken.has(toCellKey(cell));
  const all = Array.from({ length: demo.columns * demo.rows }, (_, i) => ({ x: i % demo.columns, y: Math.floor(i / demo.columns) }));
  const onLetters = demo.letters.filter(isFree);
  const cells = onLetters.length ? onLetters : all.filter(isFree);
  return cells.length ? { ...demo, food: cells[Math.floor(random() * cells.length)] } : demo;
}

function shorten(demo, before) {
  return demo.snake.length > LONGEST ? { ...demo, snake: demo.snake.slice(0, -1), left: [demo.snake.at(-1), before.left[0]], grew: false } : demo;
}

// The tail stays where it is for a tick. After the scissors it waits until the next fruit, so that one sees the cut.
function growBack(next, before) {
  if (next.snake.length >= GROWS_TO || next.dropped.length || next.swallowed || goneFrom(next) === "cut") {
    return next;
  }
  return { ...next, snake: [...next.snake, before.snake.at(-1)], left: before.left, grew: true };
}
