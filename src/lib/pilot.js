// Steers the snake on the start screen, where nobody plays yet. See demo.js.

import { isInsideItself } from "./abilities.js";
import { toCellKey } from "./snakeGame.js";

const DETOUR = 6; // a cell that it should avoid counts as so many more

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

// Takes the free cell that is nearest to the target, unless that leads into a pocket too small for the snake.
// It goes around the cells in `avoid` if there is a way.
export function chooseDirection(state) {
  const isGhost = [state.active?.kind, state.swallowed].includes("ghost");
  const target = chooseTarget(state, isGhost);
  const taken = new Set((isGhost ? [state.snake[1]] : state.snake.slice(0, -1)).map(toCellKey));
  const wayFrom = state.avoid?.length && target ? measureWays(target, state) : (cell) => distance(cell, target);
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

function distance(cell, food) {
  return food ? Math.abs(cell.x - food.x) + Math.abs(cell.y - food.y) : 0;
}

// The shortest way from every cell to the target, as if the snake itself weren't there. The first cell counts, too.
// `waiting` holds the cells by the length of their way, so that the nearest ones come first.
function measureWays(target, { columns, rows, avoid }) {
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
