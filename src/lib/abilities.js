// The special food of the missions. It gives no point, but it changes the snake or the time for a while.

import { TICK_MS, advanceGame, sameCell, toCellKey } from "./snakeGame.js";

const SLOW_TICK_MS = 240;
const SPECIAL_STAYS_MS = 10000;
const FIRST_AFTER = 2; // fruits
export const NEXT_AFTER = 4;
const SHORTEST = 3;
const AWAY_FROM_HEAD = 4; // cells

// How long it works. The ghost waits until the snake has gone through itself, the cut is done at once.
export const LASTS_MS = { slow: 8000, ghost: Infinity, magnet: 9000, cut: 0 };
export const KINDS = Object.keys(LASTS_MS);

const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function withAbilities(state) {
  return {
    ...state,
    time: 0, // ms of play
    special: null, // { kind, x, y, left } on the board
    swallowed: null, // works from the next tick on, when the head has arrived
    active: null, // { kind, left, lasts }
    passes: 0, // how often the snake went through itself
    dropped: [], // the cells that the cut took away in this tick
    untilSpecial: FIRST_AFTER,
    lastKind: null,
  };
}

export const tickLength = (state) => (state.active?.kind === "slow" ? SLOW_TICK_MS : TICK_MS);

// One tick of a round with abilities. `wanted` are the kinds that an open mission needs.
export function advanceRound(state, { random = Math.random, wanted = [] } = {}) {
  if (state.status !== "running") {
    return state;
  }
  const passed = tickLength(state);
  const before = swallow(state);
  let next = { ...advanceGame(before, random()), time: state.time + passed };
  if (next.status === "gameover") {
    return next;
  }
  next = endPass(before, next);
  next = countDown(next, passed);
  next = meetSpecial(next, passed);
  next = rollFood(next);
  return offerSpecial(next, before, { random, wanted });
}

function swallow(state) {
  const kind = state.swallowed;
  const clean = { ...state, swallowed: null, dropped: [] };
  if (!kind) {
    return clean;
  }
  if (kind === "cut") {
    const length = Math.max(SHORTEST, state.snake.length - Math.ceil(state.snake.length / 3));
    const dropped = state.snake.slice(length);
    return { ...clean, snake: state.snake.slice(0, length), left: [...dropped, ...state.left].slice(0, 2), dropped };
  }
  return { ...clean, active: { kind, left: LASTS_MS[kind], lasts: LASTS_MS[kind] } };
}

export function isInsideItself({ snake: [head, ...body] }) {
  return body.some((cell) => sameCell(cell, head));
}

// The ghost is used up when the head comes out on the other side.
function endPass(before, next) {
  if (next.active?.kind === "ghost" && isInsideItself(before) && !isInsideItself(next)) {
    return { ...next, active: null, passes: next.passes + 1 };
  }
  return next;
}

function countDown(state, passed) {
  if (!state.active) {
    return state;
  }
  const left = state.active.left - passed;
  return { ...state, active: left > 0 ? { ...state.active, left } : null };
}

function meetSpecial(state, passed) {
  const { special } = state;
  if (!special) {
    return state;
  }
  if (sameCell(special, state.snake[0])) {
    return { ...state, special: null, swallowed: special.kind };
  }
  const left = special.left - passed;
  return { ...state, special: left > 0 ? { ...special, left } : null };
}

// With the magnet the fruit rolls one cell towards the head in every second tick, but never into it.
function rollFood(state) {
  if (state.active?.kind !== "magnet" || !state.food || state.grew || Math.floor(state.active.left / TICK_MS) % 2) {
    return state;
  }
  const { food, special, columns, rows } = state;
  const [head] = state.snake;
  const taken = new Set([...state.snake, ...(special ? [special] : [])].map(toCellKey));
  const away = (cell) => Math.hypot(cell.x - head.x, cell.y - head.y);
  const next = WAYS.map(([x, y]) => ({ x: food.x + x, y: food.y + y }))
    .filter((cell) => cell.x >= 0 && cell.y >= 0 && cell.x < columns && cell.y < rows && !taken.has(toCellKey(cell)))
    .filter((cell) => away(cell) < away(food))
    .sort((a, b) => away(a) - away(b))[0];
  return next ? { ...state, food: { ...next, rolled: (food.rolled ?? 0) + 1 } } : state;
}

function offerSpecial(state, before, { random, wanted }) {
  if (!state.grew || state.special || state.swallowed) {
    return state;
  }
  const untilSpecial = state.untilSpecial - 1;
  if (untilSpecial > 0) {
    return { ...state, untilSpecial };
  }
  const cell = chooseCell(state, random());
  if (!cell) {
    return state;
  }
  const kind = chooseKind(state, wanted, random());
  return { ...state, special: { kind, ...cell, left: SPECIAL_STAYS_MS }, untilSpecial: NEXT_AFTER, lastKind: kind };
}

// What a mission needs comes at every second turn at least. Otherwise it is never the same twice.
function chooseKind({ lastKind }, wanted, randomValue) {
  const needed = wanted.filter((kind) => kind !== lastKind);
  const others = KINDS.filter((kind) => kind !== lastKind);
  const kinds = needed.length ? needed : others;
  return kinds[Math.min(kinds.length - 1, Math.floor(randomValue * kinds.length))];
}

function chooseCell(state, randomValue) {
  const taken = new Set([...state.snake, state.food].filter(Boolean).map(toCellKey));
  const [head] = state.snake;
  const cells = [];
  for (let y = 1; y < state.rows - 1; y += 1) {
    for (let x = 1; x < state.columns - 1; x += 1) {
      if (!taken.has(toCellKey({ x, y })) && Math.abs(x - head.x) + Math.abs(y - head.y) >= AWAY_FROM_HEAD) {
        cells.push({ x, y });
      }
    }
  }
  return cells[Math.min(cells.length - 1, Math.floor(randomValue * cells.length))] ?? null;
}
