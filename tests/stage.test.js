import assert from "node:assert/strict";
import test from "node:test";
import { TILE_PARTS, createStage } from "../src/scene/stage.js";

// One second on the floor: the snake runs, eats, finishes a mission and puts on a new skin and a new floor.
function runSecond(rate) {
  const stage = createStage({ columns: 20, rows: 12, still: false, look: { snake: 0, field: 0 } });
  stage.write("12", "score", { x: 3, y: 5 });
  const events = [
    [0.2, () => stage.eat({ x: 5, y: 5 })],
    [0.4, () => stage.addWave({ x: 8, y: 5 }, { height: 0.5, speed: 14, heat: -1 })],
    [0.5, () => stage.wear({ snake: 1, field: 1 }, { x: 8, y: 5 })],
  ];
  for (let frame = 1; frame <= rate; frame += 1) {
    // At both rates the events happen at the same time of the floor.
    while (events.length && events[0][0] <= stage.time + 1e-9) {
      events.shift()[1]();
    }
    const x = 2 + (frame / rate) * 7;
    stage.advance(1 / rate, [{ x, y: 5 }, { x: x - 1, y: 5 }], 1);
  }
  return stage;
}

test("light, waves and skins move as far with 360 pictures a second as with 60", () => {
  const [slow, fast] = [60, 360].map(runSecond);

  assert.ok(Math.abs(slow.skin[2] - fast.skin[2]) < 0.2, `skin ${slow.skin[2]} and ${fast.skin[2]}`);
  assert.ok(Math.abs(slow.ground.kinds[2] - fast.ground.kinds[2]) < 0.3, "the new floor");
  assert.ok(Math.abs(slow.light - fast.light) < 0.03, "the light of the snake");
  assert.ok(Math.abs(slow.bulgeAt(8) - fast.bulgeAt(8)) < 0.2, "the meal");
  const limits = [0.08, 0.05, 0.05, 0.05]; // height, cream, afterglow, heat
  limits.forEach((limit, part) => {
    let most = 0;
    for (let at = part; at < slow.tiles.length; at += TILE_PARTS) {
      most = Math.max(most, Math.abs(slow.tiles[at] - fast.tiles[at]));
    }
    assert.ok(most < limit, `part ${part} differs by ${most}`);
  });
});

test("with reduced motion the floor has no waves and changes at once", () => {
  const stage = createStage({ columns: 12, rows: 12, still: true, look: { snake: 0, field: 0 } });
  stage.eat({ x: 5, y: 5 });
  stage.wear({ snake: 2, field: 3 }, { x: 5, y: 5 });
  stage.advance(1 / 60, [{ x: 5, y: 5 }], 1);

  assert.equal(stage.fieldAt(11, 11), 3);
  assert.ok(stage.skin[2] > 1000);
  for (let at = 3; at < stage.tiles.length; at += TILE_PARTS) {
    assert.equal(stage.tiles[at], 0);
  }
});
