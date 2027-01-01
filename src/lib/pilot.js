// Steers the snake on the start screen, where nobody plays yet. See demo.js.

import { isInsideItself } from "./abilities.js";
import { toCellKey } from "./snakeGame.js";

const DETOUR = 6; // a cell that it should avoid counts as so many more
const NECK = 6; // so many cells of its own it avoids, with more of them a long snake curls up and gets stuck

const WAYS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

// Special food comes first. A ghost goes straight through its own middle, to show that it can.
function chooseTarget(state, isGhost) {
  if (isGhost && !isInsideItself(state)) {
    return state.snake[Math.floor(state.snake.length / 2)];
  }
  return state.special ?? state.food;
}

// Takes the free cell from which the way to the target is shortest, unless that leads into a pocket too small for the snake.
// It goes around the cells in `avoid` if there is a way.
export function chooseDirection(state) {
  const isGhost = [state.active?.kind, state.swallowed].includes("ghost");
  const target = chooseTarget(state, isGhost);
  const body = isGhost ? [state.snake[1]] : state.snake.slice(0, -1);
  const taken = new Set(body.map(toCellKey));
  const wayFrom = target ? measureWays(target, state, [...body.slice(0, NECK), ...(state.avoid ?? [])]) : () => 0;
  const isFree = (cell) =>
    cell.x >= 0 && cell.y >= 0 && cell.x < state.columns && cell.y < state.rows && !taken.has(toCellKey(cell));

  const choices = Object.entries(WAYS)
    .map(([direction, way]) => ({ direction, cell: { x: state.snake[0].x + way.x, y: state.snake[0].y + way.y } }))
    .filter(({ cell }) => isFree(cell))
    .map((choice) => ({
      ...choice,
      room: Math.min(countRoom(choice.cell, isFree, state.snake.length), state.snake.length),
      way: wayFrom(choice.cell) + (choice.direction === state.direction ? 0 : 0.5),
    }))
    .sort((a, b) => b.room - a.room || a.way - b.way);

  return choices[0]?.direction ?? state.direction;
}

// The shortest way from every cell to the target. It can lead through the cells in `avoid`, among them the neck of
// the snake, because that moves on. But they count more, otherwise it would run on and hope to turn back through itself.
// `waiting` holds the cells by the length of their way, so that the nearest ones come first.
function measureWays(target, { columns, rows }, avoid) {
  const costs = new Array(columns * rows).fill(1);
  for (const { x, y } of avoid) {
    costs[y * columns + x] += DETOUR;
  }
  const ways = new Array(columns * rows).fill(Infinity);
  const start = target.y * columns + target.x;
  ways[start] = costs[start];
  const waiting = [];
  waiting[costs[start]] = [start];
  for (let length = 0; length < waiting.length; length += 1) {
    for (const cell of waiting[length] ?? []) {
      const column = cell % columns;
      const next = [column > 0 && cell - 1, column < columns - 1 && cell + 1, cell >= columns && cell - columns, cell + columns];
      for (const at of next) {
        if (at !== false && ways[cell] === length && length + costs[at] < ways[at]) {
          ways[at] = length + costs[at];
          (waiting[ways[at]] ??= []).push(at);
        }
      }
    }
  }
  return ({ x, y }) => ways[y * columns + x];
}

// How many cells can be reached from here. It stops counting when there is enough room.
function countRoom(start, isFree, enough) {
  const seen = new Set([toCellKey(start)]);
  const open = [start];
  while (open.length && seen.size < enough) {
    const cell = open.pop();
    for (const way of Object.values(WAYS)) {
      const next = { x: cell.x + way.x, y: cell.y + way.y };
      if (isFree(next) && !seen.has(toCellKey(next))) {
        seen.add(toCellKey(next));
        open.push(next);
      }
    }
  }
  return seen.size;
}
