// Steers the snake on the start screen, where nobody plays yet. See demo.js.

import { isInsideItself } from "./abilities.js";
import { toCellKey } from "./snakeGame.js";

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
export function chooseDirection(state) {
  const isGhost = [state.active?.kind, state.swallowed].includes("ghost");
  const target = chooseTarget(state, isGhost);
  const taken = new Set((isGhost ? [state.snake[1]] : state.snake.slice(0, -1)).map(toCellKey));
  const isFree = (cell) =>
    cell.x >= 0 && cell.y >= 0 && cell.x < state.columns && cell.y < state.rows && !taken.has(toCellKey(cell));

  const choices = Object.entries(WAYS)
    .map(([direction, way]) => ({ direction, cell: { x: state.snake[0].x + way.x, y: state.snake[0].y + way.y } }))
    .filter(({ cell }) => isFree(cell))
    .map((choice) => ({
      ...choice,
      room: Math.min(countRoom(choice.cell, isFree, state.snake.length), state.snake.length),
      way: distance(choice.cell, target) + (choice.direction === state.direction ? 0 : 0.5),
    }))
    .sort((a, b) => b.room - a.room || a.way - b.way);

  return choices[0]?.direction ?? state.direction;
}

function distance(cell, food) {
  return food ? Math.abs(cell.x - food.x) + Math.abs(cell.y - food.y) : 0;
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
