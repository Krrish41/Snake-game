// Runs the game: counts the ticks, moves the picture between them, and tells the page when something changed.

import { KINDS, advanceRound, tickLength, withAbilities } from "../lib/abilities.js";
import { createDemo, demoTick, goneFrom, makeWish, stepDemo } from "../lib/demo.js";
import { openMissions, readTick, stepMissions, wishesOf } from "../lib/missions.js";
import { TICK_MS, advanceGame, createInitialGameState, getNextDirection, pauseGame, placeFood, queueDirection, runGame, sameCell } from "../lib/snakeGame.js";
import { tracePath } from "../lib/snakePath.js";
import { canFit, layOutText } from "../lib/tileText.js";
import { REWARDS, SPECIALS } from "../lib/wardrobe.js";
import { createFlatFloor } from "./flatFloor.js";
import { createFloor } from "./floor.js";
import { createStage } from "./stage.js";

const TILES_ON_SHORT_SIDE = 15;
const TITLE_COLUMNS = 22; // the start screen needs so many for the name of the game
const MOST_COLUMNS = 30;
const MOST_ROWS = 26;
const MOST_ROWS_AT_START = 44;
const FEWEST = 10;
const BITE_AT = 0.5; // the part of a tick after which the mouth reaches the fruit
const MENU_STEP = 5; // columns between two kinds of special food on the start screen
const MENU_PX = 28; // their smallest size, small tiles on a phone would hide what they are
const LABEL_PX = 26;
const LIES_AT = 0.3; // how high the tile under special food stands
const MOST_RINGS = 8;
const RING_GAP = 0.45; // cells, on a short snake
const BREAKS_IN = 0.8; // seconds, for a tail that was thrown off
const WARNS_MS = 2000; // so long before it goes, special food begins to blink

const clamp = (value, least, most) => Math.min(most, Math.max(least, value));
// The part of a distance that is covered after `passed` seconds. It doesn't depend on the number of pictures.
const ease = (passed, speed) => 1 - Math.exp(-passed * speed);
const isSameSize = (a, b) => a.columns === b.columns && a.rows === b.rows;

// `saved` is what the page kept from the last visit: { done, look, mode }.
export function createPlay({ holder, board, saved, onChange }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let { look, mode } = saved;
  let tasks = openMissions(saved.done);
  let won = 0; // missions that this round finished
  let box;
  let stage;
  let game;
  let demo; // the snake on the start screen
  let places = []; // where the special food lies there
  let floor = null;
  let canvas = null;
  let frameId = 0;
  let closed = false;
  let last = 0;
  let waited = 0; // ms since the last tick
  let bite = null; // the fruit that the head reaches in this tick
  let specialBite = null;
  let lost = null; // the part of the tail that falls to pieces
  let fruit = { key: "", x: 0, y: 0, born: 0 };
  let births = new Map(); // since when each special food lies there
  let wish = null; // the special food that the page explains, and the snake shows
  const touched = { hovered: null, focused: null, pressed: null }; // kinds of special food on the start screen
  const glows = Object.fromEntries(KINDS.map((kind) => [kind, 1]));
  let shownOff = null; // the kind that works on the start screen
  let angle = 0;
  let pace = 1; // in slow time the whole picture slows down
  const charge = { color: [0, 0, 0], rings: 0, gap: 1, ghost: 0 };
  const face = { open: 0, tongue: 0, blink: 0, bob: 0 };
  const pointer = { x: 0, y: 0, moved: -1e9, light: 0 };
  const lean = { x: 0, y: 0 };

  const isIdle = () => game.status === "idle";
  const shown = () => (isIdle() ? demo : game);
  const tickNow = () => (isIdle() ? demoTick(demo) : tickLength(game));

  // With `isNow` the page is laid out before this returns.
  const tell = (isNow = false) => onChange({ game, tasks, won, look, mode, menu: placeLabels(), shownOff }, isNow);

  // The board fills the free part of the window with square tiles.
  function chooseBoard(isStart) {
    const { width, height } = board.getBoundingClientRect();
    const fitting = Math.min(width, height) / TILES_ON_SHORT_SIDE;
    const cell = isStart ? Math.min(fitting, width / TITLE_COLUMNS) : fitting;
    return {
      columns: clamp(Math.floor(width / cell + 0.01), FEWEST, MOST_COLUMNS),
      rows: clamp(Math.floor(height / cell + 0.01), FEWEST, isStart ? MOST_ROWS_AT_START : MOST_ROWS),
    };
  }

  // If the size stays, the floor stays, and the letters sink into it.
  function prepareStage(size) {
    if (!stage || !isSameSize(stage, size)) {
      stage = createStage({ ...size, still, look });
    }
    stage.revive();
    waited = 0;
    bite = null;
    specialBite = null;
    lost = null;
    fruit.key = "";
    births.clear();
    fit();
  }

  function showStart() {
    const size = chooseBoard(true);
    const from = stage && isSameSize(stage, size) ? { x: size.columns / 2, y: size.rows / 2 } : null;
    prepareStage(size);
    game = createInitialGameState(size);

    const start = layOutStart(size);
    places = start.places;
    stage.write("SNAKE", "title", from, start.free);
    demo = createDemo({ ...size, letters: layOutText("SNAKE", size, start.free), menu: mode === "missions" ? places : [], wish, hidden: findHidden() });
    if (still) {
      for (let i = 0; i < 60; i += 1) {
        demo = stepDemo(demo);
      }
    }
  }

  // The name stands above the special food, and that above the buttons. `free` rows at the lower edge are not for the name.
  function layOutStart(size) {
    const cell = box.cell / box.ratio;
    const buttons = board.querySelector("[data-start]").getBoundingClientRect();
    const covered = Math.ceil((box.top / box.ratio + cell * size.rows - buttons.top) / cell);
    const row = size.rows - covered - Math.ceil(LABEL_PX / cell) - 2;
    const first = Math.floor((size.columns - MENU_STEP * KINDS.length) / 2) + 2;
    const scale = clamp(MENU_PX / (cell * 0.8), 1, 2);
    if (canFit("SNAKE", size, size.rows - row + 1)) {
      return { places: KINDS.map((kind, i) => ({ kind, x: first + i * MENU_STEP, y: row, scale })), free: size.rows - row + 1 };
    }
    return { places: [], free: canFit("SNAKE", size, covered) ? covered : 0 };
  }

  // The cells under the buttons and the open card.
  function findHidden() {
    const covers = [...board.querySelectorAll("[data-covers]")].map((element) => element.getBoundingClientRect());
    const cells = [];
    for (let y = 0; y < stage.rows; y += 1) {
      for (let x = 0; x < stage.columns; x += 1) {
        const across = (box.left + (x + 0.5) * box.cell) / box.ratio;
        const down = (box.top + (y + 0.5) * box.cell) / box.ratio;
        if (covers.some(({ left, right, top, bottom }) => across > left && across < right && down > top && down < bottom)) {
          cells.push({ x, y });
        }
      }
    }
    return cells;
  }

  // Where the page has the buttons of the special food, in pixels on the board. `tile` is the size of the picture.
  function placeLabels() {
    if (!demo || !isIdle()) {
      return [];
    }
    const { left, top } = board.getBoundingClientRect();
    return demo.menu.map(({ kind, x, y, scale }) => ({
      kind,
      left: Math.round((box.left + (x + 0.5) * box.cell) / box.ratio - left),
      top: Math.round((box.top + (y + 0.5 - 0.5 * scale) * box.cell) / box.ratio - top),
      tile: Math.round((scale * box.cell) / box.ratio),
    }));
  }

  // The page makes room for the round first, then the board is measured.
  function begin(direction) {
    game = { ...game, status: "running", outcome: null };
    won = 0;
    wish = null;
    Object.assign(touched, { hovered: null, focused: null, pressed: null });
    tell(true);

    const size = chooseBoard(false);
    prepareStage(size);
    tasks = openMissions(tasks.done);
    game = runGame(createInitialGameState({ ...size, direction }));
    if (mode === "missions") {
      const { margin } = wishesOf(tasks);
      game = { ...withAbilities(game), margin };
      game.food = placeFood(game, game.snake);
    }
    const head = game.snake[0];
    stage.write("0", "score", head);
    stage.addWave(head, { height: 0.4, speed: 15, heat: 0 });
    tell();
  }

  function backToStart() {
    game = { ...game, status: "idle", outcome: null, score: 0 };
    won = 0;
    tasks = openMissions(tasks.done);
    tell(true);
    showStart();
    tell();
  }

  // Every change of a running round goes through here.
  function change(update) {
    const before = game;
    game = update(game);
    if (game === before) {
      return;
    }
    if (game.status === "gameover" && before.status !== "gameover") {
      finishBite();
      stage.write(String(game.score), "result", game.snake[0], stage.rows > stage.columns ? 9 : 4);
      stage.die(game.snake[0]);
    }
    tell();
  }

  function finishBite() {
    if (bite) {
      stage.eat(bite);
      if (!isIdle()) {
        stage.write(String(game.score), "score", bite);
      }
      fruit.key = "";
      bite = null;
    }
    if (specialBite) {
      stage.addWave(specialBite, { height: 0.6, speed: 13, heat: -0.4 });
      specialBite = null;
    }
  }

  function tick() {
    finishBite();
    const before = shown();
    if (isIdle()) {
      demo = stepDemo(demo);
    } else if (mode === "missions") {
      change((state) => countMissions(state, advanceRound(state, wishesOf(tasks))));
    } else {
      change((state) => advanceGame(state));
    }
    showTick(before, shown());
    showOff();
  }

  // On the start screen the name of what works is lit.
  function showOff() {
    const works = isIdle() ? (demo.active?.kind ?? (lost ? "cut" : null)) : null;
    if (works !== shownOff) {
      shownOff = works;
      tell();
    }
  }

  function countMissions(before, after) {
    if (after.status === "gameover" && after.outcome !== "cleared") {
      return after;
    }
    tasks = stepMissions(tasks, readTick(before, after));
    const head = after.snake[0];
    won += tasks.news.length;
    if (tasks.news.length) {
      stage.addWave(head, { height: 0.55, speed: 14, heat: -1.1 });
    }
    if (tasks.reward !== null) {
      look = { ...look, ...REWARDS[tasks.reward] };
      stage.wear(look, head);
    }
    const { margin, paints } = wishesOf(tasks);
    stage.paint(paints);
    return { ...after, margin };
  }

  // What the picture shows of a tick while the head moves to the next cell.
  function showTick(before, after) {
    if (after.score > before.score) {
      bite = before.food;
    }
    if (after.swallowed) {
      specialBite = before.special ?? before.menu.find(({ kind }) => kind === after.swallowed);
    }
    if (after.dropped?.length && !still) {
      const border = before.snake.length - after.dropped.length - 1;
      const points = tracePath(before, 1).filter(({ along }) => along >= border);
      lost = { points, length: before.snake.length - 1, start: stage.time };
      stage.addWave(points[0], { height: 0.5, speed: 10, heat: -0.3 });
    }
  }

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    // A covered window gets few frames. The snake then waits and doesn't run ahead unseen.
    const passed = last ? clamp(now - last, 0, TICK_MS) : 0;
    last = now;

    const running = isIdle() ? !still : game.status === "running";
    if (running) {
      waited += passed;
      const length = tickNow();
      if (waited >= length) {
        waited -= length;
        tick();
      }
    }
    const progress = game.status === "gameover" || (still && isIdle()) ? 1 : clamp(waited / tickNow(), 0, 1);
    if (progress >= BITE_AT) {
      finishBite();
    }
    floor.draw(createView(passed / 1000, progress, now));
  }

  function createView(passed, progress, now) {
    const state = shown();
    const points = tracePath(state, progress);
    const soon = still || !passed ? 1 : ease(passed, 12);
    pace += (Math.min(1, TICK_MS / tickNow()) - pace) * soon;
    stage.advance(passed * pace, points, game.status === "paused" ? 0.4 : 1);

    const head = points[0];
    const neck = points[Math.min(2, points.length - 1)];
    const wanted = Math.atan2(head.y - neck.y, head.x - neck.x);
    const turn = Math.atan2(Math.sin(wanted - angle), Math.cos(wanted - angle));
    angle += turn * (still || !passed ? 1 : ease(passed, 26));

    const foods = [...findFruit(state, soon), ...findSpecials(state, passed)];
    const away = Math.min(9, ...foods.filter(({ faint }) => !faint).map((food) => Math.hypot(food.x - head.x, food.y - head.y)));
    face.open += (clamp((2.1 - away) / 1.1, 0, 1) - face.open) * ease(passed, 18);
    face.tongue = still ? 0 : Math.max(0, Math.sin(stage.time * 2.1)) ** 24 * (1 - face.open);
    face.blink = still ? 0 : Math.max(0, Math.sin(stage.time * 1.37 + 1)) ** 90;
    face.bob = still ? 0 : Math.sin(stage.time * 3.2) * 0.06;

    // The pointer is a small lamp. It goes out while the keyboard steers.
    const lampOn = !still && now - pointer.moved < (isIdle() ? 6000 : 1500);
    pointer.light += ((lampOn ? 0.5 : 0) - pointer.light) * ease(passed, 4);
    const middle = [stage.columns / 2, stage.rows / 2];
    const at = [(pointer.x - box.left) / box.cell, (pointer.y - box.top) / box.cell];
    const toLean = pointer.moved > 0 && !still ? at.map((value, i) => clamp(value / middle[i] - 1, -1, 1)) : [0, 0];
    lean.x += (toLean[0] - lean.x) * ease(passed, 3);
    lean.y += (toLean[1] - lean.y) * ease(passed, 3);

    return {
      stage,
      points,
      foods,
      box,
      look: face,
      charge: chargeUp(state, points.at(-1).along, soon),
      lost: findLost(),
      eye: [middle[0] + lean.x * 2.2, middle[1] + lean.y * 2.2],
      forward: [Math.cos(angle), Math.sin(angle)],
      lamp: [...at, pointer.light],
    };
  }

  // New food grows a little too large and then to its size.
  function growSince(born) {
    const age = still ? 1 : Math.min(1, (stage.time - born) / 0.4);
    return 1 + 2.4 * (age - 1) ** 3 + 1.4 * (age - 1) ** 2;
  }

  // A fruit that rolls is still the same one, it only follows its cell.
  function findFruit(state, soon) {
    const target = bite ?? state.food;
    if (!target || state.status === "gameover") {
      return [];
    }
    const key = target.rolled && fruit.key ? fruit.key : `${target.x}:${target.y}`;
    if (key !== fruit.key) {
      fruit = { key, x: target.x, y: target.y, born: stage.time };
    }
    fruit.x += (target.x - fruit.x) * soon;
    fruit.y += (target.y - fruit.y) * soon;
    return [{ x: fruit.x, y: fruit.y, grow: growSince(fruit.born), size: 1, kind: 0, color: [0, 0, 0], glow: 1, faint: 0 }];
  }

  // On the start screen an empty tile keeps a faint outline of its food.
  function findSpecials(state, passed) {
    const gone = isIdle() ? goneFrom(state) : null;
    const lying = isIdle() ? state.menu : [state.special].filter(Boolean);
    const foods = lying.map((food) => ({ ...food, isGone: food.kind === gone })).filter(({ kind }) => kind !== specialBite?.kind);
    if (specialBite) {
      foods.push({ ...specialBite, left: Infinity, isGone: false });
    }
    const there = state.status === "gameover" ? [] : foods;
    stage.raise(there.map((food) => ({ ...food, lift: liftOf(food) })));
    const keyOf = ({ kind, x, y, isGone }) => `${kind} ${x}:${y} ${isGone}`;
    births = new Map(there.map((food) => [keyOf(food), births.get(keyOf(food)) ?? stage.time]));
    return there.map((food) => {
      const { kind, x, y, isGone, left = Infinity, scale = 1 } = food;
      const grow = growSince(births.get(keyOf(food))) * warn(left - waited) * scale;
      const bright = isNoticed(kind) ? (isGone ? 0.9 : 1.8) : isGone ? 0.3 : 1;
      glows[kind] += (bright - glows[kind]) * (still || !passed ? 1 : ease(passed, 14));
      return { x, y, grow, size: scale, kind: KINDS.indexOf(kind) + 1, color: SPECIALS[kind].color, glow: glows[kind], faint: Number(isGone) };
    });
  }

  const isNoticed = (kind) => isIdle() && [wish, touched.hovered, touched.focused, touched.pressed].includes(kind);

  function liftOf({ kind, isGone }) {
    if (isIdle() && touched.pressed === kind) {
      return -0.1;
    }
    return (isGone ? 0 : LIES_AT) + (isNoticed(kind) ? 0.3 : 0);
  }

  // Before it goes, special food blinks.
  function warn(left) {
    return left < WARNS_MS && !still ? (0.8 + 0.2 * Math.cos((left / WARNS_MS) * 8 * Math.PI)) * clamp(left / 250, 0, 1) : 1;
  }

  // The rings on the snake show how long the special food still works.
  function chargeUp({ active }, length, soon) {
    let part = 0;
    if (active) {
      part = active.left === Infinity ? 1 : clamp((active.left - waited) / active.lasts, 0, 1);
      charge.color = SPECIALS[active.kind].color;
    }
    const count = clamp(Math.floor((length - 0.6) / RING_GAP), 3, MOST_RINGS);
    charge.rings += (count * part - charge.rings) * soon;
    charge.ghost += (Number(active?.kind === "ghost") - charge.ghost) * soon;
    charge.gap = clamp((length - 0.8) / count, RING_GAP, 0.9);
    return charge;
  }

  function findLost() {
    const broken = lost ? (stage.time - lost.start) / BREAKS_IN : 1;
    lost = broken < 1 ? lost : null;
    return lost && { ...lost, broken };
  }

  // In pixels of the picture, not of the page.
  function fit() {
    const small = innerWidth < 700;
    const ratio = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.25);
    const { left, top, width, height } = board.getBoundingClientRect();
    const cell = Math.min(width / stage.columns, height / stage.rows);
    box = {
      left: (left + (width - cell * stage.columns) / 2) * ratio,
      top: (top + (height - cell * stage.rows) / 2) * ratio,
      cell: cell * ratio,
      ratio,
    };
    floor?.resize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio));
  }

  function resize() {
    // A round that is running keeps its board, only the tiles get another size.
    if (isIdle() && !isSameSize(chooseBoard(true), stage)) {
      showStart();
    }
    fit();
    if (isIdle()) {
      tell(); // the names of the special food move along
    }
  }

  async function openFloor(create) {
    canvas?.remove();
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    holder.append(canvas);
    canvas.width = Math.round(innerWidth * box.ratio);
    canvas.height = Math.round(innerHeight * box.ratio);
    floor = await create(canvas);
  }

  function useFlatFloor(reason) {
    console.info("The floor is drawn flat:", reason);
    return openFloor(createFlatFloor);
  }

  function movePointer(event) {
    if (event.pointerType === "mouse") {
      Object.assign(pointer, { x: event.clientX * box.ratio, y: event.clientY * box.ratio, moved: performance.now() });
    }
  }

  // The page already works while the floor is prepared.
  async function openFirstFloor() {
    try {
      await openFloor((target) => createFloor(target, createView(0, 1, 0)));
      canvas.addEventListener("webglcontextlost", () => {
        if (frameId) {
          useFlatFloor("the graphics card is gone");
        }
      });
    } catch (error) {
      if (!closed) {
        await useFlatFloor(error.message);
      }
    }
    if (!closed) {
      fit(); // the window may have another size by now
      frameId = requestAnimationFrame(frame);
    }
  }

  showStart();
  openFirstFloor();
  const watcher = new ResizeObserver(resize);
  watcher.observe(board);
  addEventListener("resize", resize);
  addEventListener("pointermove", movePointer, { passive: true });
  tell();

  return {
    // The first key of a round also says where the snake looks.
    steer(direction) {
      if (isIdle()) {
        begin(direction);
        return;
      }
      change((current) => {
        const turned = queueDirection(current, direction);
        const isAccepted = turned !== current || direction === getNextDirection(current);
        return isAccepted && current.status === "paused" ? runGame(turned) : turned;
      });
    },
    toggle() {
      if (isIdle() || game.status === "gameover") {
        begin();
      } else {
        change((current) => (current.status === "running" ? pauseGame(current) : runGame(current)));
      }
    },
    // Unlike toggle() it never starts a new round.
    pauseOrGoOn() {
      change((current) => (current.status === "paused" ? runGame(current) : pauseGame(current)));
    },
    pause() {
      change(pauseGame);
    },
    begin: () => begin(),
    backToStart,
    choose(next) {
      mode = next;
      demo = { ...demo, menu: mode === "missions" ? places : [], eaten: null, eatenAt: -1, swallowed: null, active: null };
      tell();
    },
    // The snake on the start screen comes and shows this special food, until another one or null is asked for.
    show(kind) {
      if (kind === wish || !isIdle()) {
        return;
      }
      wish = kind;
      const before = tickNow();
      demo = makeWish({ ...demo, hidden: findHidden() }, kind);
      waited *= tickNow() / before; // the snake stays where it is between two cells
      const place = demo.menu.find((food) => food.kind === kind);
      if (still) {
        const isShown = () => demo.eaten === kind && !demo.swallowed && !demo.hurries && (demo.active || kind === "cut");
        const isCovered = () => demo.snake.some((cell) => demo.hidden.some((other) => sameCell(cell, other)));
        for (let i = 0; i < 300 && place && !(isShown() && !isCovered()); i += 1) {
          demo = stepDemo(demo);
        }
      } else if (place) {
        stage.addWave(place, { height: 0.35, speed: 11, heat: -0.25 });
      }
      tell();
    },
    // What the mouse, the finger or the keyboard does with a special food: { hovered }, { focused } or { pressed }.
    touch(part) {
      Object.assign(touched, part);
    },
    // `part` is { snake } or { field }.
    wear(part) {
      look = { ...look, ...part };
      stage.wear(look, shown().snake[0]);
      tell();
    },
    close() {
      closed = true;
      cancelAnimationFrame(frameId);
      frameId = 0;
      watcher.disconnect();
      removeEventListener("resize", resize);
      removeEventListener("pointermove", movePointer);
      canvas.remove();
    },
  };
}
