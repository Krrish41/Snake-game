// Draws the same game without a graphics card, on a normal canvas. The floor lies flat and the light is simpler.

import { HALF_WIDTH, widthAt } from "./floor.js";
import { FIELDS } from "./stage.js";

const HEAD = [219, 255, 41];
const TAIL = [5, 158, 92];
const FRUIT = [255, 74, 34];
const DARK = [40, 52, 50];

const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const css = (color, alpha = 1) => `rgb(${color.map(Math.round).join(" ")} / ${alpha})`;

export function createFlatFloor(canvas) {
  const pen = canvas.getContext("2d");

  function drawTiles({ stage, box }, head) {
    const { columns, rows, tiles } = stage;
    const { left, top, cell } = box;
    pen.fillStyle = "#0b1516";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = "#050b0b";
    pen.fillRect(left - 3, top - 3, columns * cell + 6, rows * cell + 6);

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        const at = (y * columns + x) * FIELDS;
        const [, cream, after, heat] = tiles.subarray(at, at + FIELDS);
        const near = Math.exp(-((x - head.x) ** 2 + (y - head.y) ** 2) / 14) * stage.light * (stage.dark ? 0 : 1);
        const shade = (((x * 7 + y * 13) % 5) - 2) * 1.6;
        let color = mix([16 + shade, 38 + shade, 38 + shade], [214, 202, 176], cream * 0.85);
        color = mix(color, HEAD, near * 0.3);
        color = mix(color, TAIL, after * after * 0.55);
        color = mix(color, FRUIT, Math.min(0.6, heat * 0.5));
        pen.fillStyle = css(color);
        pen.beginPath();
        pen.roundRect(left + x * cell + cell * 0.04, top + y * cell + cell * 0.04, cell * 0.92, cell * 0.92, cell * 0.14);
        pen.fill();
      }
    }
  }

  function drawSnake({ stage, box, points }) {
    const { left, top, cell } = box;
    const length = points.at(-1).along;
    const place = ({ x, y }) => [left + (x + 0.5) * cell, top + (y + 0.5) * cell];
    pen.lineCap = "round";
    for (let i = points.length - 1; i > 0; i -= 1) {
      const { along } = points[i];
      const meal = stage.bulgeAt(along);
      const color = stage.dark > along ? DARK : mix(mix(HEAD, TAIL, length ? along / length : 0), FRUIT, meal);
      pen.strokeStyle = css(color);
      pen.lineWidth = 2 * cell * (Math.min(widthAt(along, length), HALF_WIDTH) + meal * 0.12);
      pen.beginPath();
      pen.moveTo(...place(points[i]));
      pen.lineTo(...place(points[i - 1]));
      pen.stroke();
    }
  }

  function drawHead({ stage, box, points, forward, look }) {
    const { left, top, cell } = box;
    pen.save();
    pen.translate(left + (points[0].x + 0.5) * cell, top + (points[0].y + 0.5) * cell);
    pen.rotate(Math.atan2(forward[1], forward[0]));
    pen.scale(cell, cell);
    pen.fillStyle = css(stage.dark ? DARK : HEAD);
    pen.beginPath();
    pen.moveTo(0.1, 0);
    pen.ellipse(0.03, 0, 0.5, 0.4, 0, look.open * 0.6, 2 * Math.PI - look.open * 0.6);
    pen.fill();
    for (const side of [-1, 1]) {
      for (const [color, x, size] of [["#fcfae6", 0.1, 0.115], ["#04100f", 0.13, 0.07]]) {
        pen.fillStyle = color;
        pen.beginPath();
        pen.arc(x, side * 0.21, size, 0, 2 * Math.PI);
        pen.fill();
      }
    }
    pen.restore();
  }

  function drawFood({ box, food }) {
    if (!food) {
      return;
    }
    const { left, top, cell } = box;
    const [x, y] = [left + (food.x + 0.5) * cell, top + (food.y + 0.5) * cell];
    const glow = pen.createRadialGradient(x, y, 0, x, y, cell * 2.2);
    glow.addColorStop(0, css(FRUIT, 0.4 * food.grow));
    glow.addColorStop(1, css(FRUIT, 0));
    pen.fillStyle = glow;
    pen.fillRect(x - cell * 2.2, y - cell * 2.2, cell * 4.4, cell * 4.4);
    pen.fillStyle = css(FRUIT);
    pen.beginPath();
    pen.arc(x, y, cell * 0.34 * food.grow, 0, 2 * Math.PI);
    pen.fill();
    pen.fillStyle = "#ffd9c4";
    pen.beginPath();
    pen.arc(x - cell * 0.11, y - cell * 0.12, cell * 0.07 * food.grow, 0, 2 * Math.PI);
    pen.fill();
  }

  return {
    draw(view) {
      drawTiles(view, view.points[0]);
      drawFood(view);
      drawSnake(view);
      drawHead(view);
    },
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
    },
  };
}
