import { useEffect, useRef, useState } from "react";
import {
  GRID_SIZE,
  TICK_MS,
  advanceGame,
  createInitialGameState,
  getNextDirection,
  pauseGame,
  queueDirection,
  runGame,
} from "./lib/snakeGame";

const BOARD_SIZE = 560;
const FOOD_GULP_DURATION = 180;
const MIN_SWIPE_PX = 24;
const HIGH_SCORE_KEY = "pastel-dream-snake-high-score";

const KEY_TO_DIRECTION = {
  ArrowUp: "UP",
  ArrowDown: "DOWN",
  ArrowLeft: "LEFT",
  ArrowRight: "RIGHT",
  w: "UP",
  a: "LEFT",
  s: "DOWN",
  d: "RIGHT",
  W: "UP",
  A: "LEFT",
  S: "DOWN",
  D: "RIGHT",
};

const DIRECTION_META = {
  UP: { symbol: "\u2191", label: "Move up" },
  DOWN: { symbol: "\u2193", label: "Move down" },
  LEFT: { symbol: "\u2190", label: "Move left" },
  RIGHT: { symbol: "\u2192", label: "Move right" },
};

const CONTROL_ROWS = [["UP"], ["LEFT", "DOWN", "RIGHT"]];

const HEAD_COLOR = { r: 153, g: 240, b: 210 };
const TAIL_COLOR = { r: 113, g: 213, b: 218 };
const DIRECTION_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

function getStoredHighScore() {
  if (typeof window === "undefined") {
    return 0;
  }

  try {
    const storedValue = Number.parseInt(
      window.localStorage.getItem(HIGH_SCORE_KEY) ?? "0",
      10,
    );
    return Number.isFinite(storedValue) && storedValue > 0 ? storedValue : 0;
  } catch {
    return 0;
  }
}

function traceRoundedRect(context, x, y, width, height, radius) {
  const limitedRadius = Math.min(radius, width / 2, height / 2);

  context.beginPath();
  context.moveTo(x + limitedRadius, y);
  context.arcTo(x + width, y, x + width, y + height, limitedRadius);
  context.arcTo(x + width, y + height, x, y + height, limitedRadius);
  context.arcTo(x, y + height, x, y, limitedRadius);
  context.arcTo(x, y, x + width, y, limitedRadius);
  context.closePath();
}

function lerp(start, end, amount) {
  return start + (end - start) * amount;
}

function toRgb(color) {
  return `rgb(${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)})`;
}

function blendColor(start, end, amount) {
  return toRgb({
    r: lerp(start.r, end.r, amount),
    g: lerp(start.g, end.g, amount),
    b: lerp(start.b, end.b, amount),
  });
}

function drawBoardBackground(context, game) {
  const size = BOARD_SIZE;
  const cellSize = size / game.gridSize;

  const backgroundGradient = context.createLinearGradient(0, 0, size, size);
  backgroundGradient.addColorStop(0, "#fff8ff");
  backgroundGradient.addColorStop(0.5, "#fff6ef");
  backgroundGradient.addColorStop(1, "#f5efff");
  context.fillStyle = backgroundGradient;
  context.fillRect(0, 0, size, size);

  for (let y = 0; y < game.gridSize; y += 1) {
    for (let x = 0; x < game.gridSize; x += 1) {
      const cellX = x * cellSize;
      const cellY = y * cellSize;
      const squareGradient = context.createLinearGradient(
        cellX,
        cellY,
        cellX + cellSize,
        cellY + cellSize,
      );
      const isWarmSquare = (x + y) % 2 === 0;

      if (isWarmSquare) {
        squareGradient.addColorStop(0, "#fff5e8");
        squareGradient.addColorStop(1, "#ffe9dc");
      } else {
        squareGradient.addColorStop(0, "#efe7ff");
        squareGradient.addColorStop(1, "#f7e8f5");
      }

      context.fillStyle = squareGradient;
      traceRoundedRect(
        context,
        cellX + 2,
        cellY + 2,
        cellSize - 4,
        cellSize - 4,
        cellSize * 0.24,
      );
      context.fill();

      context.strokeStyle = isWarmSquare
        ? "rgba(220, 176, 164, 0.22)"
        : "rgba(171, 158, 215, 0.28)";
      context.lineWidth = 1.1;
      traceRoundedRect(
        context,
        cellX + 3.2,
        cellY + 3.2,
        cellSize - 6.4,
        cellSize - 6.4,
        cellSize * 0.2,
      );
      context.stroke();

      context.fillStyle = isWarmSquare
        ? "rgba(233, 188, 176, 0.24)"
        : "rgba(170, 162, 212, 0.22)";
      context.beginPath();
      context.arc(cellX + cellSize / 2, cellY + cellSize / 2, 1.35, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.save();
  context.strokeStyle = "rgba(165, 154, 207, 0.14)";
  context.lineWidth = 1;
  for (let index = 1; index < game.gridSize; index += 1) {
    const position = index * cellSize + 0.5;
    context.beginPath();
    context.moveTo(position, 0);
    context.lineTo(position, size);
    context.stroke();

    context.beginPath();
    context.moveTo(0, position);
    context.lineTo(size, position);
    context.stroke();
  }
  context.restore();
}

function drawFood(context, food, cellSize, time) {
  if (!food) {
    return;
  }

  const centerX = food.x * cellSize + cellSize / 2;
  const centerY = food.y * cellSize + cellSize / 2;
  const pulse = 1 + Math.sin(time / 260) * 0.08;
  const radius = cellSize * 0.23 * pulse;

  context.save();
  context.shadowBlur = 26;
  context.shadowColor = "rgba(255, 146, 171, 0.55)";

  const foodGradient = context.createRadialGradient(
    centerX - radius * 0.35,
    centerY - radius * 0.35,
    radius * 0.2,
    centerX,
    centerY,
    radius * 1.35,
  );
  foodGradient.addColorStop(0, "#ffd7c9");
  foodGradient.addColorStop(0.55, "#ffb49a");
  foodGradient.addColorStop(1, "#ff8a8a");

  context.fillStyle = foodGradient;
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 0;
  context.fillStyle = "rgba(255, 255, 255, 0.82)";
  context.beginPath();
  context.arc(centerX - radius * 0.32, centerY - radius * 0.34, radius * 0.22, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawHeadFace(context, head, direction, cellSize) {
  const directionVector = DIRECTION_VECTORS[direction] ?? DIRECTION_VECTORS.RIGHT;
  const perpendicular = { x: -directionVector.y, y: directionVector.x };
  const centerX = head.x * cellSize + cellSize / 2;
  const centerY = head.y * cellSize + cellSize / 2;
  const forwardOffset = cellSize * 0.12;
  const spread = cellSize * 0.14;
  const eyeRadius = cellSize * 0.065;

  const leftEye = {
    x: centerX + directionVector.x * forwardOffset + perpendicular.x * spread,
    y: centerY + directionVector.y * forwardOffset + perpendicular.y * spread,
  };
  const rightEye = {
    x: centerX + directionVector.x * forwardOffset - perpendicular.x * spread,
    y: centerY + directionVector.y * forwardOffset - perpendicular.y * spread,
  };

  [leftEye, rightEye].forEach((eye) => {
    context.fillStyle = "rgba(255, 255, 255, 0.96)";
    context.beginPath();
    context.arc(eye.x, eye.y, eyeRadius, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#475569";
    context.beginPath();
    context.arc(
      eye.x + directionVector.x * eyeRadius * 0.16,
      eye.y + directionVector.y * eyeRadius * 0.16,
      eyeRadius * 0.48,
      0,
      Math.PI * 2,
    );
    context.fill();
  });
}

function drawSnake(context, snake, direction, cellSize, headScale) {
  for (let index = snake.length - 1; index >= 0; index -= 1) {
    const segment = snake[index];
    const amount = snake.length === 1 ? 0 : index / (snake.length - 1);
    const color = blendColor(HEAD_COLOR, TAIL_COLOR, amount);
    const isHead = index === 0;
    const inset = isHead ? cellSize * 0.12 : cellSize * 0.13;
    const baseSize = cellSize - inset * 2;
    const drawSize = isHead ? baseSize * headScale : baseSize;
    const drawX = segment.x * cellSize + (cellSize - drawSize) / 2;
    const drawY = segment.y * cellSize + (cellSize - drawSize) / 2;

    context.save();
    context.shadowBlur = isHead ? 22 : 10;
    context.shadowColor = isHead ? "rgba(150, 222, 210, 0.42)" : "rgba(113, 213, 218, 0.18)";
    context.fillStyle = color;
    traceRoundedRect(context, drawX, drawY, drawSize, drawSize, drawSize * 0.34);
    context.fill();

    context.shadowBlur = 0;
    context.fillStyle = "rgba(255, 255, 255, 0.18)";
    traceRoundedRect(
      context,
      drawX + drawSize * 0.12,
      drawY + drawSize * 0.08,
      drawSize * 0.42,
      drawSize * 0.22,
      drawSize * 0.12,
    );
    context.fill();
    context.restore();
  }

  drawHeadFace(context, snake[0], direction, cellSize);
}

function renderBoard(context, game, time, gulpUntil) {
  const cellSize = BOARD_SIZE / game.gridSize;
  const remainingGulpTime = Math.max(0, gulpUntil - time);
  const gulpProgress = remainingGulpTime / FOOD_GULP_DURATION;
  const headScale = 1 + gulpProgress * 0.14;
  context.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
  drawBoardBackground(context, game);
  drawFood(context, game.food, cellSize, time);
  drawSnake(context, game.snake, game.direction, cellSize, headScale);
}

function getStatusText(game) {
  if (game.status === "idle") {
    return "Press Start, an arrow key or WASD, or swipe on the board.";
  }

  if (game.status === "paused") {
    return "Paused.";
  }

  if (game.status === "gameover" && game.outcome === "cleared") {
    return "You filled the whole board.";
  }

  if (game.status === "gameover") {
    return "The snake hit a wall or itself.";
  }

  return "Eat the fruit. Don't hit the walls or yourself.";
}

function getStateLabel(game) {
  if (game.status === "idle") {
    return "Ready";
  }

  if (game.status === "paused") {
    return "Paused";
  }

  if (game.status === "gameover" && game.outcome === "cleared") {
    return "Cleared";
  }

  if (game.status === "gameover") {
    return "Game Over";
  }

  return "Live";
}

function getToggleLabel(status) {
  if (status === "running") {
    return "Pause";
  }

  if (status === "paused") {
    return "Resume";
  }

  return "Start";
}

function applyDirection(current, direction) {
  const queuedState = queueDirection(current, direction);
  const canStartFromInput =
    queuedState !== current || direction === current.direction;

  if (!canStartFromInput) {
    return current;
  }

  return current.status === "idle" || current.status === "paused"
    ? runGame(queuedState)
    : queuedState;
}

function App() {
  const [game, setGame] = useState(() =>
    createInitialGameState({ gridSize: GRID_SIZE }),
  );
  const [highScore, setHighScore] = useState(() => getStoredHighScore());
  const canvasRef = useRef(null);
  const gameRef = useRef(game);
  const previousScoreRef = useRef(game.score);
  const gulpUntilRef = useRef(0);
  const swipeStartRef = useRef(null);
  const roundScoreToBeatRef = useRef(getStoredHighScore());

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    if (game.score > previousScoreRef.current) {
      gulpUntilRef.current = performance.now() + FOOD_GULP_DURATION;
      setHighScore((current) => (game.score > current ? game.score : current));
    }

    previousScoreRef.current = game.score;
  }, [game.score]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    } catch {
      // Ignore localStorage write errors in restricted environments.
    }
  }, [highScore]);

  useEffect(() => {
    if (game.status !== "running") {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setGame((current) => advanceGame(current));
    }, TICK_MS);

    return () => window.clearInterval(intervalId);
  }, [game.status]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      // On a focused button the space bar presses that button.
      if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        setGame((current) =>
          current.status === "running" ? pauseGame(current) : runGame(current),
        );
        return;
      }

      const nextDirection = KEY_TO_DIRECTION[event.key];
      if (!nextDirection) {
        return;
      }

      event.preventDefault();
      setGame((current) => applyDirection(current, nextDirection));
    }

    function pauseWhenHidden() {
      if (document.hidden) {
        setGame(pauseGame);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) {
      return undefined;
    }

    let frameId = 0;
    let devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    function syncCanvasScale() {
      devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = BOARD_SIZE * devicePixelRatio;
      canvas.height = BOARD_SIZE * devicePixelRatio;
    }

    function paint(time) {
      context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      renderBoard(context, gameRef.current, time, gulpUntilRef.current);
      frameId = window.requestAnimationFrame(paint);
    }

    syncCanvasScale();
    frameId = window.requestAnimationFrame(paint);
    window.addEventListener("resize", syncCanvasScale);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", syncCanvasScale);
    };
  }, []);

  const activeDirection = getNextDirection(game);
  const hasNewHighScore =
    game.status === "gameover" && game.score > roundScoreToBeatRef.current;
  const overlayTitle = hasNewHighScore
    ? "New High Score!"
    : game.outcome === "cleared"
      ? "Board Cleared!"
      : "Game Over!";

  function handleToggle() {
    setGame((current) =>
      current.status === "running" ? pauseGame(current) : runGame(current),
    );
  }

  function handleRestart() {
    roundScoreToBeatRef.current = highScore;
    previousScoreRef.current = 0;
    gulpUntilRef.current = 0;
    setGame(createInitialGameState({ gridSize: GRID_SIZE }));
  }

  function handleDirection(direction) {
    setGame((current) => applyDirection(current, direction));
  }

  function startSwipe(event) {
    swipeStartRef.current = { x: event.clientX, y: event.clientY };
  }

  // Turns while the finger is still moving, so one long swipe can turn twice.
  function continueSwipe(event) {
    const start = swipeStartRef.current;
    if (!start) {
      return;
    }

    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (Math.max(Math.abs(x), Math.abs(y)) < MIN_SWIPE_PX) {
      return;
    }

    if (Math.abs(x) > Math.abs(y)) {
      handleDirection(x > 0 ? "RIGHT" : "LEFT");
    } else {
      handleDirection(y > 0 ? "DOWN" : "UP");
    }
    startSwipe(event);
  }

  function endSwipe() {
    swipeStartRef.current = null;
  }

  return (
    <main className="app">
      <section className="snake-shell">
        <header className="snake-header">
          <div className="snake-header__copy">
            <h1>Snake</h1>
          </div>

          <div className="header-badges">
            <div className="score-pill" aria-live="polite">
              <span>Score</span>
              <strong>{game.score}</strong>
            </div>
            <div className="score-pill score-pill--best" aria-live="polite">
              <span>Best</span>
              <strong>{highScore}</strong>
            </div>
            <div className={`state-pill state-pill--${game.status}`}>
              <span>Status</span>
              <strong>{getStateLabel(game)}</strong>
            </div>
          </div>
        </header>

        <div className="game-layout">
          <section className="board-panel">
            <div className="board-panel__topline">
              <span className="board-panel__dot board-panel__dot--lavender" />
              <span className="board-panel__dot board-panel__dot--blue" />
              <span className="board-panel__dot board-panel__dot--pink" />
            </div>

            <div className="board-frame">
              <canvas
                ref={canvasRef}
                className="board-canvas"
                role="img"
                aria-label="Snake game board"
                onPointerDown={startSwipe}
                onPointerMove={continueSwipe}
                onPointerUp={endSwipe}
                onPointerCancel={endSwipe}
                onPointerLeave={endSwipe}
              />

              {game.status === "gameover" ? (
                <div className="board-overlay">
                  <div className="board-overlay__card">
                    <h2
                      className={[
                        "board-overlay__title",
                        hasNewHighScore ? "board-overlay__title--celebrate" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {overlayTitle}
                    </h2>
                    <p className="board-overlay__copy">
                      {hasNewHighScore
                        ? `You ate ${game.score} fruits.`
                        : game.outcome === "cleared"
                        ? "There is no free cell left."
                        : `Score ${game.score}, best ${highScore}.`}
                    </p>
                    <button
                      type="button"
                      autoFocus
                      className="button button--play"
                      onClick={handleRestart}
                    >
                      Play Again
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <p className="status-text">{getStatusText(game)}</p>
          </section>

          <aside className="control-panel">
            <div className="glass-card">
              <div className="action-buttons">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={handleToggle}
                  disabled={game.status === "gameover"}
                >
                  {getToggleLabel(game.status)}
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={handleRestart}
                >
                  Restart
                </button>
              </div>
            </div>

            <div className="glass-card glass-card--dpad">
              <div className="dpad" role="group" aria-label="On-screen controls">
                {CONTROL_ROWS.map((row) => (
                  <div key={row.join("-")} className="dpad__row">
                    {row.map((direction) => (
                      <button
                        key={direction}
                        type="button"
                        className={[
                          "dpad-button",
                          activeDirection === direction && game.status !== "gameover"
                            ? "dpad-button--active"
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        aria-label={DIRECTION_META[direction].label}
                        onClick={() => handleDirection(direction)}
                      >
                        <span aria-hidden="true">{DIRECTION_META[direction].symbol}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card glass-card--tips">
              <div className="tip-list">
                <p>Arrow keys or WASD steer, the space bar pauses.</p>
                <p>Each fruit gives a point and makes the snake longer.</p>
                <p>The snake can't turn straight back.</p>
              </div>
            </div>
          </aside>
        </div>

        <footer className="signature">
          Snake, <a href="https://github.com/Krrish41/Snake-game">code on GitHub</a>
        </footer>
      </section>
    </main>
  );
}

export default App;
