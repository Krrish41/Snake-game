const DIRECTIONS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const OPPOSITES = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};

export const DEFAULT_BOARD = { columns: 16, rows: 16 };
export const TICK_MS = 140;
const MAX_QUEUED_TURNS = 2;

function clampRandom(randomValue) {
  return Math.max(0, Math.min(randomValue, 0.999999));
}

// The snake in the middle of the board, and the two cells behind it.
function buildSnake({ columns, rows, direction }) {
  const way = DIRECTIONS[direction];
  const x = Math.floor(columns / 2);
  const y = Math.floor(rows / 2);
  return [0, 1, 2, 3, 4].map((behind) => ({ x: x - behind * way.x, y: y - behind * way.y }));
}

export function toCellKey(cell) {
  return `${cell.x}:${cell.y}`;
}

export function sameCell(a, b) {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

// `margin` keeps the food away from the walls, as long as there is room. `special` is a cell that is taken, too.
export function placeFood(board, snake, randomValue = Math.random()) {
  const { columns, rows, margin = 0, special = null } = board;
  const occupied = new Set([...snake, ...(special ? [special] : [])].map(toCellKey));
  const freeCells = [];

  for (let y = margin; y < rows - margin; y += 1) {
    for (let x = margin; x < columns - margin; x += 1) {
      const cell = { x, y };
      if (!occupied.has(toCellKey(cell))) {
        freeCells.push(cell);
      }
    }
  }

  if (!freeCells.length) {
    return margin || special ? placeFood({ columns, rows }, snake, randomValue) : null;
  }

  const index = Math.floor(clampRandom(randomValue) * freeCells.length);
  return freeCells[index];
}

export function createInitialGameState(options = {}) {
  const { columns, rows, direction = "RIGHT" } = { ...DEFAULT_BOARD, ...options };
  const cells = buildSnake({ columns, rows, direction });
  const snake = cells.slice(0, 3);

  return {
    columns,
    rows,
    snake,
    // The cells that the tail left last, newest first. The picture needs them to move the tail smoothly.
    left: cells.slice(3),
    grew: false,
    direction,
    turns: [],
    food: placeFood({ columns, rows }, snake, options.randomValue ?? Math.random()),
    score: 0,
    status: "idle",
    outcome: null,
  };
}

export function queueDirection(state, nextDirection) {
  if (!DIRECTIONS[nextDirection] || state.status === "gameover") {
    return state;
  }

  // Turns wait in line, one per tick. With a single slot, "up, left" while moving
  // right kept only "left" and sent the snake into its own neck.
  const lastDirection = getNextDirection(state);
  if (
    state.turns.length >= MAX_QUEUED_TURNS ||
    lastDirection === nextDirection ||
    OPPOSITES[lastDirection] === nextDirection
  ) {
    return state;
  }

  return {
    ...state,
    turns: [...state.turns, nextDirection],
  };
}

export function getNextDirection(state) {
  return state.turns.at(-1) ?? state.direction;
}

export function runGame(state) {
  if (state.status === "gameover") {
    return state;
  }

  return {
    ...state,
    status: "running",
  };
}

export function pauseGame(state) {
  if (state.status !== "running") {
    return state;
  }

  return {
    ...state,
    status: "paused",
  };
}

function isOutOfBounds(cell, { columns, rows }) {
  return (
    cell.x < 0 ||
    cell.y < 0 ||
    cell.x >= columns ||
    cell.y >= rows
  );
}

function moveHead(head, direction) {
  const offset = DIRECTIONS[direction];
  return {
    x: head.x + offset.x,
    y: head.y + offset.y,
  };
}

export function advanceGame(state, randomValue = Math.random()) {
  if (state.status !== "running") {
    return state;
  }

  const [direction = state.direction, ...turns] = state.turns;
  const nextHead = moveHead(state.snake[0], direction);

  if (isOutOfBounds(nextHead, state)) {
    return {
      ...state,
      direction,
      turns: [],
      status: "gameover",
      outcome: "wall",
    };
  }

  const ateFood = sameCell(nextHead, state.food);
  const bodyToCheck = ateFood
    ? state.snake
    : state.snake.slice(0, state.snake.length - 1);
  const isGhost = state.active?.kind === "ghost"; // see abilities.js
  const collidedWithBody = !isGhost && bodyToCheck.some((segment) => sameCell(segment, nextHead));

  if (collidedWithBody) {
    return {
      ...state,
      direction,
      turns: [],
      status: "gameover",
      outcome: "itself",
    };
  }

  const snake = [nextHead, ...state.snake];
  const left = ateFood ? state.left : [snake.pop(), ...state.left].slice(0, 2);

  const food = ateFood ? placeFood(state, snake, randomValue) : state.food;
  const clearedBoard = ateFood && !food;

  return {
    ...state,
    snake,
    left,
    grew: ateFood,
    direction,
    turns,
    food,
    score: ateFood ? state.score + 1 : state.score,
    status: clearedBoard ? "gameover" : "running",
    outcome: clearedBoard ? "cleared" : null,
  };
}
