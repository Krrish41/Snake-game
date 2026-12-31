// The state of every tile of the floor: how high it stands, how cream it is, how much light is left in it.
// Both ways to draw the game, floor.js and flatFloor.js, read it.

import { layOutText } from "../lib/tileText.js";

export const FIELDS = 4; // height, cream, afterglow, heat
const LETTER_HEIGHT = { title: 0.55, score: 0.16, result: 0.34 };
const MEAL_SPEED = 13; // cells per second that a fruit travels through the snake

const clamp = (value, least, most) => Math.min(most, Math.max(least, value));

export function createStage({ columns, rows, still }) {
  const count = columns * rows;
  const tiles = new Float32Array(count * FIELDS);
  const letters = new Float32Array(count);
  const starts = new Float32Array(count);
  let letterHeight = 0;
  let shown = "";
  let waves = [];
  let meals = [];
  let death = null;
  let light = still ? 1 : 0;
  let time = 0;

  const indexOf = (x, y) => y * columns + x;

  // The new text spreads from the place where something happened.
  function write(text, kind, from, free = 0) {
    const key = `${text} ${kind}`;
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
  }

  function advance(passed, points, brightness) {
    time += passed;
    light += clamp(brightness - light, -passed * 3, passed * 1.6);
    waves = waves.filter((wave) => time - wave.start < 2.4);

    const settle = still ? 1 : 1 - Math.exp(-passed * 9);
    const fade = Math.exp(-passed / 0.75);
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const i = indexOf(x, y);
        const at = i * FIELDS;
        let height = letters[i] * letterHeight;
        let heat = 0;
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
        tiles[at + 2] *= fade;
        tiles[at + 3] = heat;
      }
    }

    if (death === null) {
      for (const { x, y } of points) {
        const tile = indexOf(Math.round(x), Math.round(y)) * FIELDS;
        tiles[tile + 2] = 1;
      }
    }
  }

  // The height under a point, without steps, so that the snake climbs over the letters.
  function heightAt(x, y) {
    const [left, top] = [Math.floor(x), Math.floor(y)];
    const tile = (cx, cy) => (cx < 0 || cy < 0 || cx >= columns || cy >= rows ? 0 : tiles[indexOf(cx, cy) * FIELDS]);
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
    advance,
    heightAt,
    bulgeAt,
    isLetter: ({ x, y }) => letters[indexOf(x, y)] === 1,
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
  };
}
