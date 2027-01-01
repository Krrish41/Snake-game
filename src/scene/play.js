// Runs the game: counts the ticks, moves the picture between them, and tells the page when something changed.

import { chooseDirection } from "../lib/pilot.js";
import { TICK_MS, advanceGame, createInitialGameState, getNextDirection, pauseGame, queueDirection, runGame } from "../lib/snakeGame.js";
import { tracePath } from "../lib/snakePath.js";
import { canFit } from "../lib/tileText.js";
import { createFlatFloor } from "./flatFloor.js";
import { createFloor } from "./floor.js";
import { createStage } from "./stage.js";

const TILES_ON_SHORT_SIDE = 15;
const BUTTON_ROWS = 4; // rows at the lower edge that the button on the start screen covers
const MOST_COLUMNS = 30;
const MOST_ROWS = 26;
const FEWEST = 10;
const BITE_AT = 0.5; // the part of a tick after which the mouth reaches the fruit
const DEMO_LENGTH = 16;
const clamp = (value, least, most) => Math.min(most, Math.max(least, value));

export function createPlay({ holder, board, onChange }) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let box;
  let stage;
  let game;
  let demo; // the snake on the start screen
  let floor = null;
  let canvas = null;
  let frameId = 0;
  let last = 0;
  let waited = 0; // ms since the last tick
  let bite = null; // the fruit that the head reaches in this tick
  let food = { key: "", born: 0 };
  let angle = 0;
  const look = { open: 0, tongue: 0, blink: 0, bob: 0 };
  const pointer = { x: 0, y: 0, moved: -1e9, light: 0 };
  const lean = { x: 0, y: 0 };

  // The board fills the free part of the window with square tiles.
  function chooseBoard() {
    const { width, height } = board.getBoundingClientRect();
    const cell = Math.min(width, height) / TILES_ON_SHORT_SIDE;
    return { columns: clamp(Math.floor(width / cell + 0.01), FEWEST, MOST_COLUMNS), rows: clamp(Math.floor(height / cell + 0.01), FEWEST, MOST_ROWS) };
  }

  function reset() {
    const size = chooseBoard();
    stage = createStage({ ...size, still });
    game = createInitialGameState(size);
    startDemo();
    showTitle();
    fit();
  }

  function startDemo() {
    demo = runGame(createInitialGameState(stage));
    demo.food = pickDemoFood();
    waited = 0;
    stage.revive();
    if (still) {
      for (let i = 0; i < 60; i += 1) {
        stepDemo();
      }
    }
  }

  function showTitle() {
    const hasRoom = canFit("SNAKE", stage, BUTTON_ROWS);
    board.toggleAttribute("data-crowded", !hasRoom);
    stage.write("SNAKE", "title", null, hasRoom ? BUTTON_ROWS : 0);
  }

  // On the start screen the fruit lies on the letters, so that the light passes them.
  function pickDemoFood() {
    const taken = new Set(demo.snake.map(({ x, y }) => `${x}:${y}`));
    const cells = [];
    for (let i = 0; i < stage.columns * stage.rows; i += 1) {
      const cell = { x: i % stage.columns, y: Math.floor(i / stage.columns) };
      if (stage.isLetter(cell) && !taken.has(`${cell.x}:${cell.y}`)) {
        cells.push(cell);
      }
    }
    return cells.length ? cells[Math.floor(Math.random() * cells.length)] : demo.food;
  }

  function stepDemo() {
    const before = demo;
    demo = advanceGame(queueDirection(demo, chooseDirection(demo)));
    if (demo.status !== "running") {
      startDemo();
    } else if (demo.grew) {
      demo = { ...demo, food: pickDemoFood() };
      if (demo.snake.length > DEMO_LENGTH) {
        demo = { ...demo, snake: demo.snake.slice(0, -1), left: [demo.snake.at(-1), before.left[0]], grew: false };
      }
    }
  }

  const isDemo = () => game.status === "idle";
  const shown = () => (isDemo() ? demo : game);

  // Every change of the game goes through here.
  function change(update) {
    const before = game;
    game = update(game);
    if (game === before) {
      return;
    }

    const head = game.snake[0];
    if (before.status === "idle" && game.status === "running") {
      stage.revive();
      waited = 0;
      bite = null;
      stage.write("0", "score", head);
      stage.addWave(head, { height: 0.4, speed: 15, heat: 0 });
    }
    if (game.status === "gameover" && before.status !== "gameover") {
      finishBite();
      stage.write(String(game.score), "result", head, stage.rows > stage.columns ? 9 : 4);
      stage.die(head);
    }
    onChange(game);
  }

  function finishBite() {
    if (!bite) {
      return;
    }
    stage.eat(bite);
    if (!isDemo()) {
      stage.write(String(game.score), "score", bite);
    }
    bite = null;
  }

  function tick() {
    finishBite();
    if (isDemo()) {
      stepDemo();
    } else {
      change(advanceGame);
    }
    const { grew, snake, status } = shown();
    if (grew && status === "running") {
      bite = snake[0];
    }
  }

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    // A covered window gets few frames. The snake then waits and doesn't run ahead unseen.
    const passed = last ? clamp(now - last, 0, TICK_MS) : 0;
    last = now;

    const running = isDemo() ? !still : game.status === "running";
    if (running) {
      waited += passed;
      if (waited >= TICK_MS) {
        waited -= TICK_MS;
        tick();
      }
    }
    const progress = game.status === "gameover" || (still && isDemo()) ? 1 : clamp(waited / TICK_MS, 0, 1);
    if (progress >= BITE_AT) {
      finishBite();
    }

    const view = createView(passed / 1000, progress, now);
    floor.draw(view);
  }

  function createView(passed, progress, now) {
    const state = shown();
    const points = tracePath(state, progress);
    stage.advance(passed, points, game.status === "paused" ? 0.4 : 1);

    const head = points[0];
    const neck = points[Math.min(2, points.length - 1)];
    const wanted = Math.atan2(head.y - neck.y, head.x - neck.x);
    const turn = Math.atan2(Math.sin(wanted - angle), Math.cos(wanted - angle));
    angle += turn * (still || !passed ? 1 : 1 - Math.exp(-passed * 26));

    const target = bite ?? state.food;
    const isGone = !target || state.status === "gameover";
    const key = target ? `${target.x}:${target.y}` : "";
    if (key !== food.key) {
      food = { key, born: stage.time };
    }
    const age = still ? 1 : Math.min(1, (stage.time - food.born) / 0.4);
    const grow = 1 + 2.4 * (age - 1) ** 3 + 1.4 * (age - 1) ** 2;

    const away = isGone ? 9 : Math.hypot(target.x - head.x, target.y - head.y);
    look.open += (clamp((2.1 - away) / 1.1, 0, 1) - look.open) * Math.min(1, passed * 18);
    look.tongue = still ? 0 : Math.max(0, Math.sin(stage.time * 2.1)) ** 24 * (1 - look.open);
    look.blink = still ? 0 : Math.max(0, Math.sin(stage.time * 1.37 + 1)) ** 90;
    look.bob = still ? 0 : Math.sin(stage.time * 3.2) * 0.06;

    // The pointer is a small lamp. It goes out while the keyboard steers.
    const lampOn = !still && now - pointer.moved < (isDemo() ? 6000 : 1500);
    pointer.light += ((lampOn ? 0.5 : 0) - pointer.light) * Math.min(1, passed * 4);
    const middle = [stage.columns / 2, stage.rows / 2];
    const at = [(pointer.x - box.left) / box.cell, (pointer.y - box.top) / box.cell];
    const toLean = pointer.moved > 0 && !still ? at.map((value, i) => clamp(value / middle[i] - 1, -1, 1)) : [0, 0];
    lean.x += (toLean[0] - lean.x) * Math.min(1, passed * 3);
    lean.y += (toLean[1] - lean.y) * Math.min(1, passed * 3);

    return {
      stage,
      points,
      look,
      box,
      eye: [middle[0] + lean.x * 2.2, middle[1] + lean.y * 2.2],
      forward: [Math.cos(angle), Math.sin(angle)],
      lamp: [...at, pointer.light],
      food: isGone ? null : { ...target, grow },
    };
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
    const size = chooseBoard();
    // A round that is running keeps its board, only the tiles get another size.
    if (isDemo() && (size.columns !== stage.columns || size.rows !== stage.rows)) {
      reset();
    }
    fit();
  }

  function openFloor(create) {
    canvas?.remove();
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    holder.append(canvas);
    canvas.width = Math.round(innerWidth * box.ratio);
    canvas.height = Math.round(innerHeight * box.ratio);
    floor = create(canvas);
  }

  function useFlatFloor(reason) {
    console.info("The floor is drawn flat:", reason);
    openFloor(createFlatFloor);
  }

  function movePointer(event) {
    if (event.pointerType === "mouse") {
      Object.assign(pointer, { x: event.clientX * box.ratio, y: event.clientY * box.ratio, moved: performance.now() });
    }
  }

  reset();
  try {
    openFloor((target) => createFloor(target, createView(0, 1, 0)));
    canvas.addEventListener("webglcontextlost", () => {
      if (frameId) {
        useFlatFloor("the graphics card is gone");
      }
    });
  } catch (error) {
    useFlatFloor(error.message);
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(board);
  addEventListener("resize", resize);
  addEventListener("pointermove", movePointer, { passive: true });
  frameId = requestAnimationFrame(frame);
  onChange(game);

  return {
    steer(direction) {
      change((current) => {
        const turned = queueDirection(current, direction);
        const isAccepted = turned !== current || direction === getNextDirection(current);
        return isAccepted && (current.status === "idle" || current.status === "paused") ? runGame(turned) : turned;
      });
    },
    toggle() {
      change((current) => (current.status === "running" ? pauseGame(current) : runGame(current)));
    },
    // Unlike toggle() it never starts a new game.
    pauseOrGoOn() {
      change((current) => (current.status === "paused" ? runGame(current) : pauseGame(current)));
    },
    pause() {
      change(pauseGame);
    },
    restart() {
      reset();
      change(runGame);
    },
    close() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      watcher.disconnect();
      removeEventListener("resize", resize);
      removeEventListener("pointermove", movePointer);
      canvas.remove();
    },
  };
}
