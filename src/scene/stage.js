// The state of every tile of the floor: how high it stands, how cream it is, how much light is left in it.
// Both ways to draw the game, floor.js and flatFloor.js, read it.

import { layOutText } from "../lib/tileText.js";

export const TILE_PARTS = 4; // height, cream, afterglow, heat (below zero it is the cream light of a finished mission)
const LETTER_HEIGHT = { title: 0.78, score: 0.16, result: 0.34 };
const MEAL_SPEED = 13; // cells per second that a fruit travels through the snake
const SHED_SPEED = 11; // cells per second that a new skin travels
const SPREAD_SPEED = 15; // cells per second that a new field spreads
const PAINTED = 0.52; // the afterglow of a tile that a mission keeps alight

const clamp = (value, least, most) => Math.min(most, Math.max(least, value));

// How each field moves, in cells of height. `press` is 1 under the snake, `own` is a fixed number of the tile.
const RELIEFS = [
  () => 0,
  ({ x, y, time }) => 0.15 * Math.sin(x * 0.62 + time * 1.25) * Math.cos(y * 0.5 - time * 0.9) + 0.06 * Math.sin((x + y) * 0.9 - time * 1.9),
  ({ press }) => -0.36 * press,
  ({ press, own, time }) => (own - 0.5) * 0.2 + 0.05 * Math.sin(time * 0.9 + own * 40) - 0.2 * press,
];

export function createStage({ columns, rows, still, look }) {
  const count = columns * rows;
  const tiles = new Float32Array(count * TILE_PARTS);
  const letters = new Float32Array(count);
  const starts = new Float32Array(count);
  const press = new Float32Array(count);
  const painted = new Uint8Array(count);
  let letterHeight = 0;
  let shown = "";
  let waves = [];
  let meals = [];
  let death = null;
  let light = still ? 1 : 0;
  let time = 0;
  let lifted = new Map(); // how high the tiles under the special food stand
  const snake = { from: look.snake, to: look.snake, start: -1e9 };
  const field = { from: look.field, to: look.field, start: -1e9, x: 0, y: 0 };

  const indexOf = (x, y) => y * columns + x;
  const ownOf = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;

  // The new text spreads from the place where something happened.
  function write(text, kind, from, free = 0) {
    const key = `${text} ${kind} ${free}`;
    if (key === shown) {
      return;
    }
    shown = key;
    letterHeight = LETTER_HEIGHT[kind];
    letters.fill(0);
    for (const { x, y } of layOutText(text, { columns, rows }, free)) {
      letters[indexOf(x, y)] = 1;
    }
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        starts[indexOf(x, y)] = still || !from ? 0 : time + Math.hypot(x - from.x, y - from.y) * 0.035;
      }
    }
  }

  function addWave(from, { height, speed, heat }) {
    if (!still) {
      waves.push({ ...from, height, speed, heat, start: time });
    }
  }

  function eat(at) {
    meals.push(time);
    addWave(at, { height: 0.5, speed: 13, heat: 1 });
  }

  function die(at) {
    death = time;
    addWave(at, { height: -0.55, speed: 17, heat: 0.7 });
  }

  function revive() {
    meals = [];
    death = null;
    light = still ? 1 : 0.5;
    painted.fill(0);
  }

  // The snake sheds its skin from the head on, and a new field spreads from there.
  function wear(next, from) {
    if (next.snake !== snake.to) {
      Object.assign(snake, { from: snake.to, to: next.snake, start: still ? -1e9 : time });
    }
    if (next.field !== field.to) {
      Object.assign(field, { from: field.to, to: next.field, start: still ? -1e9 : time, x: from.x, y: from.y });
      addWave(from, { height: 0.5, speed: SPREAD_SPEED, heat: -0.5 });
    }
  }

  // `cells` are keys like "3:4", or null if no mission asks for it.
  function paint(cells) {
    painted.fill(0);
    for (const key of cells ?? []) {
      const [x, y] = key.split(":").map(Number);
      painted[indexOf(x, y)] = 1;
    }
  }

  const spreadNow = () => (time - field.start) * SPREAD_SPEED;
  const fieldAt = (x, y) => (Math.hypot(x - field.x, y - field.y) < spreadNow() ? field.to : field.from);

  function pressTiles(points, passed) {
    const speed = still ? 1 : 1 - Math.exp(-passed * 15);
    const under = new Map();
    const push = (x, y, weight) => {
      if (x >= 0 && y >= 0 && x < columns && y < rows) {
        const at = indexOf(x, y);
        under.set(at, Math.max(weight, under.get(at) ?? 0));
      }
    };
    if (field.to || field.from) {
      for (const point of points) {
        const [x, y] = [Math.round(point.x), Math.round(point.y)];
        push(x, y, 1);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          push(x + dx, y + dy, 0.4);
        }
      }
    }
    for (let i = 0; i < count; i += 1) {
      press[i] += ((under.get(i) ?? 0) - press[i]) * speed;
    }
  }

  function advance(passed, points, brightness) {
    time += passed;
    light += clamp(brightness - light, -passed * 3, passed * 1.6);
    waves = waves.filter((wave) => time - wave.start < 2.4);
    pressTiles(points, passed);

    const settle = still ? 1 : 1 - Math.exp(-passed * 9);
    const fade = Math.exp(-passed / 0.75);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const i = indexOf(x, y);
        const at = i * TILE_PARTS;
        let height = letters[i] * letterHeight + RELIEFS[fieldAt(x, y)]({ x, y, time: still ? 0 : time, press: press[i], own: ownOf(x, y) });
        let heat = 0;
        height += lifted.get(i) ?? 0;
        for (const wave of waves) {
          const age = time - wave.start;
          const behind = (Math.hypot(x - wave.x, y - wave.y) - age * wave.speed) / 1.5;
          const part = Math.exp(-behind * behind) * Math.exp(-age * 1.9);
          height += part * wave.height;
          heat += part * wave.heat;
        }
        if (time >= starts[i]) {
          tiles[at] += (height - tiles[at]) * settle;
          tiles[at + 1] += (letters[i] - tiles[at + 1]) * settle;
        }
        tiles[at + 2] = Math.max(tiles[at + 2] * fade, painted[i] * PAINTED);
        tiles[at + 3] = heat;
      }
    }

    if (death === null) {
      for (const { x, y } of points) {
        const tile = indexOf(Math.round(x), Math.round(y)) * TILE_PARTS;
        tiles[tile + 2] = 1;
      }
    }
  }

  // The height under a point, without steps, so that the snake climbs over the letters.
  function heightAt(x, y) {
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const tile = (cx, cy) => (cx < 0 || cy < 0 || cx >= columns || cy >= rows ? 0 : tiles[indexOf(cx, cy) * TILE_PARTS]);
    const [a, b] = [x - left, y - top];
    return (
      (tile(left, top) * (1 - a) + tile(left + 1, top) * a) * (1 - b) +
      (tile(left, top + 1) * (1 - a) + tile(left + 1, top + 1) * a) * b
    );
  }

  // How far a meal bulges the snake at this distance from the head.
  function bulgeAt(along) {
    let most = 0;
    for (const start of meals) {
      const away = (along - (time - start) * MEAL_SPEED) / 0.62;
      most = Math.max(most, Math.exp(-away * away));
    }
    return most;
  }

  return {
    columns,
    rows,
    tiles,
    write,
    eat,
    die,
    revive,
    addWave,
    wear,
    paint,
    advance,
    heightAt,
    bulgeAt,
    fieldAt,
    raise(cells) {
      lifted = new Map(cells.map(({ x, y, lift }) => [indexOf(x, y), lift]));
    },
    get time() {
      return time;
    },
    get light() {
      return light;
    },
    // After the end the light goes out from the head to the tail.
    get dark() {
      return death === null ? 0 : still ? 1e6 : (time - death) * 11;
    },
    // The old skin, the new one, and how many cells behind the head the border between them is.
    get skin() {
      return [snake.from, snake.to, Math.min(1e4, (time - snake.start) * SHED_SPEED)];
    },
    // The old field, the new one, and how far it has spread from `origin`.
    get ground() {
      return { kinds: [field.from, field.to, Math.min(1e4, spreadNow())], origin: [field.x, field.y] };
    },
  };
}
