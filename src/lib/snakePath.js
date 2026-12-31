// Turns the cells of the snake into a smooth line. The rules move it one whole cell per tick,
// this works out where it is between two ticks.

const STEP = 0.125;
const ROUND = 0.5;

// `progress` runs from 0 to 1 between two ticks. The points go from the head to the tail,
// `along` is the distance from the head in cells.
export function tracePath({ snake, left, grew }, progress) {
  const cells = [...snake, ...left];
  const start = 1 - progress;
  const end = grew ? snake.length - 1 : snake.length - progress;

  const points = [];
  const count = Math.max(1, Math.ceil((end - start) / STEP));
  for (let i = 0; i <= count; i += 1) {
    const at = start + ((end - start) * i) / count;
    points.push({ ...pointAt(cells, at, start), along: at - start });
  }
  return points;
}

// Corners are round. The one right behind the head gets rounder while the head moves away from it,
// so that nothing jumps when the snake turns.
function pointAt(cells, at, start) {
  const corner = Math.round(at);
  const before = cells[corner - 1];
  const here = cells[corner];
  const after = cells[corner + 1];
  const radius = Math.min(ROUND, corner - start);

  if (before && after && Math.abs(at - corner) < radius) {
    const t = (at - corner + radius) / (2 * radius);
    const from = mix(here, before, radius);
    const to = mix(here, after, radius);
    return mix(mix(from, here, t), mix(here, to, t), t);
  }
  return at >= corner ? mix(here, after ?? here, at - corner) : mix(here, before ?? here, corner - at);
}

function mix(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
