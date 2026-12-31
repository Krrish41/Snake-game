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

export const GRID_SIZE = 16;
export const TICK_MS = 140;
const MAX_QUEUED_TURNS = 2;

function clampRandom(randomValue) {
  return Math.max(0, Math.min(randomValue, 0.999999));
}

function buildSnake(gridSize) {
  const center = Math.floor(gridSize / 2);
  return [
    { x: center, y: center },
    { x: center - 1, y: center },
    { x: center - 2, y: center },
  ];
}

export function toCellKey(cell) {
  return `${cell.x}:${cell.y}`;
}

export function sameCell(a, b) {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

export function placeFood(gridSize, snake, randomValue = Math.random()) {
  const occupied = new Set(snake.map(toCellKey));
  const freeCells = [];

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const cell = { x, y };
      if (!occupied.has(toCellKey(cell))) {
        freeCells.push(cell);
      }
    }
  }

  if (!freeCells.length) {
    return null;
  }

  const index = Math.floor(clampRandom(randomValue) * freeCells.length);
  return freeCells[index];
}

export function createInitialGameState(options = {}) {
  const gridSize = options.gridSize ?? GRID_SIZE;
  const snake = buildSnake(gridSize);

  return {
    gridSize,
    snake,
    direction: "RIGHT",
    turns: [],
    food: placeFood(gridSize, snake, options.randomValue ?? Math.random()),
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

function isOutOfBounds(cell, gridSize) {
  return (
    cell.x < 0 ||
    cell.y < 0 ||
    cell.x >= gridSize ||
    cell.y >= gridSize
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

  if (isOutOfBounds(nextHead, state.gridSize)) {
    return {
      ...state,
      direction,
      turns: [],
      status: "gameover",
      outcome: "collision",
    };
  }

  const ateFood = sameCell(nextHead, state.food);
  const bodyToCheck = ateFood
    ? state.snake
    : state.snake.slice(0, state.snake.length - 1);
  const collidedWithBody = bodyToCheck.some((segment) => sameCell(segment, nextHead));

  if (collidedWithBody) {
    return {
      ...state,
      direction,
      turns: [],
      status: "gameover",
      outcome: "collision",
    };
  }

  const snake = [nextHead, ...state.snake];
  if (!ateFood) {
    snake.pop();
  }

  const food = ateFood ? placeFood(state.gridSize, snake, randomValue) : state.food;
  const clearedBoard = ateFood && !food;

  return {
    ...state,
    snake,
    direction,
    turns,
    food,
    score: ateFood ? state.score + 1 : state.score,
    status: clearedBoard ? "gameover" : "running",
    outcome: clearedBoard ? "cleared" : null,
  };
}
