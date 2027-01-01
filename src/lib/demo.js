// The snake on the start screen. It eats the fruit on the letters, and in between one special food after the other.

import { advanceRound, withAbilities } from "./abilities.js";
import { chooseDirection } from "./pilot.js";
import { createInitialGameState, queueDirection, runGame, sameCell, toCellKey } from "./snakeGame.js";

const LONGEST = 16;

// `letters` are the cells of the name, `menu` is the special food below it: { kind, x, y }. It can be empty.
export function createDemo({ columns, rows, letters, menu }, random = Math.random) {
  const state = withAbilities(runGame(createInitialGameState({ columns, rows })));
  return layFruit({ ...state, letters, menu, eaten: null, eatenAt: -1, untilSpecial: Infinity }, random);
}

// The kind that was eaten last comes back when the next one is eaten.
export const menuOf = ({ menu, eaten }) => menu.filter(({ kind }) => kind !== eaten);

export function stepDemo(demo, random = Math.random) {
  const direction = chooseDirection({ ...demo, special: nextOnMenu(demo) });
  let next = advanceRound(queueDirection(demo, direction), { random });
  if (next.status !== "running") {
    return createDemo(demo, random);
  }
  const met = menuOf(demo).find((food) => sameCell(food, next.snake[0]));
  if (met) {
    next = { ...next, swallowed: met.kind, eaten: met.kind, eatenAt: next.score };
  }
  return next.grew ? shorten(layFruit(next, random), demo) : next;
}

// There is a fruit between two kinds, and the last one has to be over.
function nextOnMenu({ menu, eaten, eatenAt, score, active }) {
  if (active || score === eatenAt) {
    return null;
  }
  return menu[(menu.findIndex(({ kind }) => kind === eaten) + 1) % menu.length] ?? null;
}

// The fruit lies on the letters, so that the light passes them.
function layFruit(demo, random) {
  const taken = new Set(demo.snake.map(toCellKey));
  const cells = demo.letters.filter((cell) => !taken.has(toCellKey(cell)));
  return cells.length ? { ...demo, food: cells[Math.floor(random() * cells.length)] } : demo;
}

function shorten(demo, before) {
  return demo.snake.length > LONGEST ? { ...demo, snake: demo.snake.slice(0, -1), left: [demo.snake.at(-1), before.left[0]], grew: false } : demo;
}
