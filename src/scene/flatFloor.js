// Draws the same game without a graphics card, on a normal canvas. The floor lies flat and the light is simpler.

import { FIELDS, SNAKES, toCss } from "../lib/wardrobe.js";
import { HALF_WIDTH, widthAt } from "./floor.js";
import { TILE_PARTS } from "./stage.js";

const FRUIT = [1, 0.29, 0.13];
const CREAM = [1, 0.9, 0.62];
const UNLIT = [0.16, 0.2, 0.196];
const BLACK = [0.02, 0.02, 0.025];

const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

// The skins in short: bands for the coral snake, pulses for the eel, points for the fireflies, ribs for the bones.
function skinAt(kind, along, share, time) {
  const { head, tail } = SNAKES[kind];
  const at = (along / 2.8) % 1;
  switch (SNAKES[kind].id) {
    case "coral":
      return Math.abs(at - 0.36) < 0.05 || at > 0.93 ? BLACK : at > 0.36 ? tail : head;
    case "eel":
      return mix(mix(head, tail, share), [0.8, 1, 1], (0.5 + 0.5 * Math.sin(along * 1.5 - time * 9)) ** 7);
    case "fireflies":
      return along % 0.75 < 0.25 && Math.sin(time * 2 + Math.floor(along / 0.75) * 2.4) > -0.4 ? head : tail;
    case "bones":
      return along % 0.5 < 0.28 ? head : mix(tail, BLACK, 0.7);
    default:
      return mix(head, tail, share);
  }
}

export function createFlatFloor(canvas) {
  const pen = canvas.getContext("2d");

  function drawTiles({ stage, box }, head) {
    const { columns, rows, tiles, skin } = stage;
    const { left, top, cell } = box;
    const snake = SNAKES[skin[1]];
    pen.fillStyle = toCss(FIELDS[stage.fieldAt(0, 0)].wall);
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#050b0b";
    pen.fillRect(left - 3, top - 3, columns * cell + 6, rows * cell + 6);

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const at = (y * columns + x) * TILE_PARTS;
        const [height, cream, after, heat] = tiles.subarray(at, at + TILE_PARTS);
        const { dark, bright, letter } = FIELDS[stage.fieldAt(x, y)];
        const near = Math.exp(-((x - head.x) ** 2 + (y - head.y) ** 2) / 14) * stage.light * (stage.dark ? 0 : 1);
        const own = ((x * 7 + y * 13) % 5) / 4;
        let color = mix(mix(dark, bright, 0.2 + own * 0.25 + height * 0.5), letter, cream * 0.82);
        color = mix(color, snake.head, near * 0.3);
        color = mix(color, snake.trail ?? snake.tail, after * after * 0.55);
        color = mix(color, heat > 0 ? FRUIT : CREAM, Math.min(0.6, Math.abs(heat) * 0.5));
        pen.fillStyle = toCss(color);
        pen.beginPath();
        pen.roundRect(left + x * cell + cell * 0.04, top + y * cell + cell * 0.04, cell * 0.92, cell * 0.92, cell * 0.14);
        pen.fill();
      }
    }
  }

  function drawBody({ stage, box }, points, length, { rings = 0, gap = 1, color: ringColor, ghost = 0 }, broken = 0) {
    const { left, top, cell } = box;
    const [before, now, border] = stage.skin;
    const place = ({ x, y }) => [left + (x + 0.5) * cell, top + (y + 0.5) * cell];
    pen.lineCap = broken || ghost > 0.5 ? "butt" : "round";
    pen.globalAlpha = (1 - 0.55 * ghost) * (1 - broken);
    for (let i = points.length - 1; i > 0; i -= 1) {
      const { along } = points[i];
      const meal = stage.bulgeAt(along);
      const slot = (along - 0.62) / gap;
      const isRing = slot > 0 && slot < rings && Math.abs((slot % 1) - 0.5) < 0.34;
      const skin = mix(skinAt(along < border ? now : before, along, length ? along / length : 0, stage.time), FRUIT, meal);
      pen.strokeStyle = toCss(stage.dark > along ? UNLIT : isRing ? ringColor : skin);
      pen.lineWidth = 2 * cell * (Math.min(widthAt(along, length), HALF_WIDTH) + meal * 0.12) * (1 - broken);
      pen.beginPath();
      pen.moveTo(...place(points[i]));
      pen.lineTo(...place(points[i - 1]));
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  function drawHead({ stage, box, points, forward, look }) {
    const { left, top, cell } = box;
    const { id, head } = SNAKES[stage.skin[1]];
    pen.save();
    pen.translate(left + (points[0].x + 0.5) * cell, top + (points[0].y + 0.5) * cell);
    pen.rotate(Math.atan2(forward[1], forward[0]));
    pen.scale(cell, cell);
    pen.fillStyle = toCss(stage.dark ? UNLIT : id === "fireflies" ? mix(head, BLACK, 0.75) : head);
    pen.beginPath();
    pen.moveTo(0.1, 0);
    pen.ellipse(0.03, 0, 0.5, 0.4, 0, look.open * 0.6, 2 * Math.PI - look.open * 0.6);
    pen.fill();
    const eyes = id === "bones" ? ["#04100f", "#ff8026"] : ["#fcfae6", "#04100f"];
    for (const side of [-1, 1]) {
      for (const [color, x, size] of [[eyes[0], 0.1, 0.115], [eyes[1], 0.13, id === "bones" ? 0.04 : 0.07]]) {
        pen.fillStyle = color;
        pen.beginPath();
        pen.arc(x, side * 0.21, size, 0, 2 * Math.PI);
        pen.fill();
      }
    }
    pen.restore();
  }

  function drawFruit() {
    pen.fillStyle = toCss(FRUIT);
    pen.beginPath();
    pen.arc(0, 0, 0.34, 0, 2 * Math.PI);
    pen.fill();
    pen.fillStyle = "#ffd9c4";
    pen.beginPath();
    pen.arc(-0.11, -0.12, 0.07, 0, 2 * Math.PI);
    pen.fill();
  }

  // The same four shapes as in shaders.js.
  const specials = {
    1: (color, time) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(0, 0, 0.38, 0, 2 * Math.PI);
      pen.fill();
      pen.strokeStyle = "#e6f6ff";
      pen.lineWidth = 0.06;
      pen.beginPath();
      for (let turn = 0.6; turn < 14; turn += 0.3) {
        pen.lineTo(Math.cos(turn + time) * turn * 0.023, Math.sin(turn + time) * turn * 0.023);
      }
      pen.stroke();
    },
    2: (color) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(0, -0.06, 0.31, Math.PI, 0);
      for (const [x, y] of [[0.31, 0.36], [0.16, 0.26], [0, 0.36], [-0.16, 0.26], [-0.31, 0.36]]) {
        pen.lineTo(x, y);
      }
      pen.fill();
      pen.fillStyle = "#08101a";
      for (const x of [-0.115, 0.115]) {
        pen.beginPath();
        pen.ellipse(x, -0.07, 0.062, 0.085, 0, 0, 2 * Math.PI);
        pen.fill();
      }
    },
    3: (color) => {
      for (const [tone, from, to] of [[color, -0.05, 0.33], ["#f2f6ff", 0.18, 0.33]]) {
        pen.strokeStyle = tone;
        pen.lineWidth = 0.2;
        pen.beginPath();
        for (const x of [-0.235, 0.235]) {
          pen.moveTo(x, from);
          pen.lineTo(x, to);
        }
        if (tone === color) {
          pen.moveTo(-0.235, -0.05);
          pen.arc(0, -0.05, 0.235, Math.PI, 0);
        }
        pen.stroke();
      }
    },
    4: (color, time) => {
      pen.scale(1.25, 1.25);
      const open = 0.3 + 0.24 * Math.abs(Math.sin(time * 4));
      for (const way of [-1, 1]) {
        pen.save();
        pen.rotate(open * way);
        pen.strokeStyle = "#f6f2ff";
        pen.lineWidth = 0.1;
        pen.beginPath();
        pen.moveTo(0, 0.08);
        pen.lineTo(0, -0.4);
        pen.stroke();
        pen.strokeStyle = color;
        pen.lineWidth = 0.08;
        pen.beginPath();
        pen.arc(0, 0.25, 0.1, 0, 2 * Math.PI);
        pen.stroke();
        pen.restore();
      }
    },
  };

  function drawFood({ box, stage }, { x, y, grow, kind, color, glow: strength, faint }) {
    const { left, top, cell } = box;
    const tone = kind ? color : FRUIT;
    pen.save();
    pen.translate(left + (x + 0.5) * cell, top + (y + 0.5) * cell);
    pen.scale(cell, cell);
    const glow = pen.createRadialGradient(0, 0, 0, 0, 0, 2.2);
    glow.addColorStop(0, toCss(tone, Math.min(0.8, 0.4 * grow * strength)));
    glow.addColorStop(1, toCss(tone, 0));
    pen.fillStyle = glow;
    pen.fillRect(-2.2, -2.2, 4.4, 4.4);
    pen.scale(Math.max(0.01, grow), Math.max(0.01, grow));
    pen.globalAlpha = faint ? 0.3 : 1;
    if (kind) {
      specials[kind](toCss(color), stage.time);
    } else {
      drawFruit();
    }
    pen.restore();
  }

  return {
    draw(view) {
      const { foods, points, charge, lost } = view;
      drawTiles(view, points[0]);
      foods.forEach((food) => drawFood(view, food));
      if (lost) {
        drawBody(view, lost.points, lost.length, {}, lost.broken);
      }
      drawBody(view, points, points.at(-1).along, charge);
      drawHead(view);
    },
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
    },
  };
}
