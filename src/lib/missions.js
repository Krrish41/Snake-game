// The 24 missions, three at a time. Each one is a counter that looks at every tick of a round.

import { sameCell, toCellKey } from "./snakeGame.js";

const NEXT_SET_AFTER_MS = 2200; // so that one sees the third lamp go on

// What happened in one tick, for the counters below.
export function readTick(before, after) {
  const head = after.snake[0];
  const { columns, rows } = after;
  const ate = after.score > before.score;
  return {
    passed: after.time - before.time,
    time: after.time,
    columns,
    rows,
    head,
    snake: after.snake,
    length: after.snake.length,
    ate,
    ateRolling: ate && before.food?.rolled > 0,
    ateSlowly: ate && before.active?.kind === "slow",
    turned: after.direction !== before.direction,
    atWall: head.x === 0 || head.y === 0 || head.x === columns - 1 || head.y === rows - 1,
    chased: !ate && !after.dropped.length && sameCell(head, before.snake.at(-1)),
    started: before.swallowed,
    dropped: after.dropped.length,
    wentThrough: after.passes > before.passes,
  };
}

const count = (happened) => ({ start: 0, step: (sum, tick) => sum + Number(happened(tick)) });

const countInRow = (happened, broken) => ({
  start: 0,
  step: (sum, tick) => (broken(tick) ? 0 : sum + Number(happened(tick))),
});

const most = (measure) => ({ start: 0, step: (sum, tick) => Math.max(sum, measure(tick)) });

const eatWithin = (seconds) => ({
  start: [],
  step: (times, { ate, time }) => [...times, ...(ate ? [time] : [])].filter((at) => time - at < seconds * 1000),
  read: (times) => times.length,
});

const visit = (isMeant) => ({
  start: new Set(),
  step: (seen, tick) => (isMeant(tick) && !seen.has(toCellKey(tick.head)) ? new Set([...seen, toCellKey(tick.head)]) : seen),
  read: (seen) => seen.size,
});

const isCorner = ({ head, columns, rows }) => (head.x === 0 || head.x === columns - 1) && (head.y === 0 || head.y === rows - 1);

// From one wall to the other without a turn. The run begins on the cell where the snake turned.
const crossField = {
  start: { run: 0, done: 0 },
  step: ({ run, done }, { turned, head, snake, columns, rows }) => {
    const now = turned ? 2 : run + 1;
    const isLevel = head.y === snake[1].y;
    return { run: now, done: Number(done || now >= (isLevel ? columns : rows)) };
  },
  read: ({ done }) => done,
};

// Cells in a row along the wall. It starts again when the snake leaves the wall or meets a cell for the second time.
const aroundTheWall = {
  start: [],
  step: (cells, { atWall, head }) => {
    if (!atWall) {
      return [];
    }
    const key = toCellKey(head);
    return [...cells.slice(cells.indexOf(key) + 1), key];
  },
  read: (cells) => cells.length,
};

const eatWithFewTurns = (limit) => ({
  start: { turns: 0, sum: 0 },
  step: ({ turns, sum }, { turned, ate }) => {
    const now = turns + Number(turned);
    return ate ? { turns: 0, sum: now <= limit ? sum + 1 : 0 } : { turns: now, sum };
  },
  read: ({ sum }) => sum,
});

// The most cells of any square of this size that the snake covers.
const fillSquare = (size) =>
  most(({ snake }) => {
    const cells = new Set(snake.map(toCellKey));
    let best = 0;
    const [head] = snake;
    for (let top = head.y - size + 1; top <= head.y; top += 1) {
      for (let left = head.x - size + 1; left <= head.x; left += 1) {
        let covered = 0;
        for (let i = 0; i < size * size; i += 1) {
          covered += Number(cells.has(`${left + (i % size)}:${top + Math.floor(i / size)}`));
        }
        best = Math.max(best, covered);
      }
    }
    return best;
  });

const eatAwayFromWall = { ...countInRow(({ ate }) => ate, ({ atWall }) => atWall), margin: 1 };
const lightUp = { ...visit(() => true), paints: true };
const length = most((tick) => tick.length);
const eat = count(({ ate }) => ate);

// `goal` is a number, or depends on the board. `needs` is the special food that the mission is about.
// `margin` keeps the fruit off the wall, `paints` lets the tiles glow on where the snake has been.
export const MISSIONS = [
  { text: "Eat 5 fruits", goal: 5, ...eat },
  { text: "Cross the field in one straight line", goal: 1, ...crossField },
  { text: "Slow down time", goal: 1, needs: "slow", ...count(({ started }) => started === "slow") },

  { text: "Reach length 12", goal: 12, ...length },
  { text: "Touch all four corners", goal: 4, ...visit(isCorner) },
  { text: "Pass through yourself", goal: 1, needs: "ghost", ...count(({ wentThrough }) => wentThrough) },

  { text: "Eat 5 in 20 seconds", goal: 5, ...eatWithin(20) },
  { text: "Chase your own tail for 8 steps", goal: 8, ...countInRow(({ chased }) => chased, ({ chased }) => !chased) },
  { text: "Catch 3 rolling fruits", goal: 3, needs: "magnet", ...count(({ ateRolling }) => ateRolling) },

  { text: "Light up half of the floor", goal: ({ columns, rows }) => Math.ceil((columns * rows) / 2), ...lightUp },
  { text: "Eat 6 without touching the wall", goal: 6, ...eatAwayFromWall },
  { text: "Throw off your tail", goal: 1, needs: "cut", ...count(({ dropped }) => dropped > 0) },

  { text: "Go once around along the wall", goal: ({ columns, rows }) => 2 * (columns + rows) - 4, ...aroundTheWall },
  { text: "Reach length 20", goal: 20, ...length },
  { text: "Eat 4 fruits in slow time", goal: 4, needs: "slow", ...count(({ ateSlowly }) => ateSlowly) },

  { text: "Fill a 4 by 4 square with yourself", goal: 16, ...fillSquare(4) },
  { text: "Eat 8 in 30 seconds", goal: 8, ...eatWithin(30) },
  { text: "Pass through yourself 3 times", goal: 3, needs: "ghost", ...count(({ wentThrough }) => wentThrough) },

  { text: "Eat 6, each with 2 turns or fewer", goal: 6, ...eatWithFewTurns(2) },
  { text: "Eat 12 without touching the wall", goal: 12, ...eatAwayFromWall },
  { text: "Throw off 8 cells at once", goal: 8, needs: "cut", ...most(({ dropped }) => dropped) },

  { text: "Light up every tile", goal: ({ columns, rows }) => columns * rows, ...lightUp },
  { text: "Eat 10 in 30 seconds", goal: 10, ...eatWithin(30) },
  { text: "Reach length 45", goal: 45, ...length },
];

export const SETS = MISSIONS.length / 3;
const idsOf = (set) => [0, 1, 2].map((i) => set * 3 + i);

// The first set that isn't finished. After the last one it stays, with all three lamps on.
export function setOf(done) {
  for (let set = 0; set < SETS; set += 1) {
    if (!idsOf(set).every((id) => done.includes(id))) {
      return set;
    }
  }
  return SETS - 1;
}

export const finishedSets = (done) => Array.from({ length: SETS }, (_, set) => set).filter((set) => idsOf(set).every((id) => done.includes(id)));

// At the start of a round every counter begins again, what is finished stays finished.
export function openMissions(done) {
  const set = setOf(done);
  return { done, set, counters: idsOf(set).map((id) => MISSIONS[id].start), wait: 0, news: [], reward: null };
}

const goalOf = ({ goal }, board) => (typeof goal === "function" ? goal(board) : goal);
const read = ({ read: reader = Number }, counter) => reader(counter);

// The three missions as the page shows them.
export function listMissions({ done, set, counters }, board) {
  return idsOf(set).map((id, i) => {
    const goal = goalOf(MISSIONS[id], board);
    const isDone = done.includes(id);
    return { id, text: MISSIONS[id].text, goal, count: isDone ? goal : Math.min(goal, read(MISSIONS[id], counters[i])), isDone };
  });
}

// `news` are the missions that this tick finished, `reward` is the set if it was the last one of three.
export function stepMissions(state, tick) {
  const ids = idsOf(state.set);
  if (ids.every((id) => state.done.includes(id))) {
    const wait = state.wait - tick.passed;
    const isLast = state.set === SETS - 1;
    return wait > 0 || isLast ? { ...state, wait, news: [], reward: null } : openMissions(state.done);
  }

  const counters = ids.map((id, i) => MISSIONS[id].step(state.counters[i], tick));
  const news = ids.filter((id, i) => !state.done.includes(id) && read(MISSIONS[id], counters[i]) >= goalOf(MISSIONS[id], tick));
  const done = news.length ? [...state.done, ...news] : state.done;
  const isSetDone = ids.every((id) => done.includes(id));
  return { ...state, done, counters, news, reward: isSetDone ? state.set : null, wait: isSetDone ? NEXT_SET_AFTER_MS : 0 };
}

// What the open missions ask of the board. `paints` are the cells that have to glow on, or null.
export function wishesOf({ done, set, counters }) {
  const ids = idsOf(set).filter((id) => !done.includes(id));
  const open = ids.map((id) => MISSIONS[id]);
  const painter = ids.find((id) => MISSIONS[id].paints);
  return {
    wanted: [...new Set(open.map(({ needs }) => needs).filter(Boolean))],
    margin: Math.max(0, ...open.map(({ margin = 0 }) => margin)),
    paints: painter === undefined ? null : counters[painter % 3],
  };
}

// Reads what the browser saved. Anything that isn't a known mission is left out.
export function cleanDone(value) {
  return Array.isArray(value) ? [...new Set(value)].filter((id) => Number.isInteger(id) && id >= 0 && id < MISSIONS.length) : [];
}
