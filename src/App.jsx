import { useEffect, useRef, useState } from "react";
import { getNextDirection } from "./lib/snakeGame";
import { createPlay } from "./scene/play";

const MIN_SWIPE_PX = 24;
const HIGH_SCORE_KEY = "pastel-dream-snake-high-score"; // the old name, so that saved scores stay

const KEY_TO_DIRECTION = {
  arrowup: "UP",
  arrowdown: "DOWN",
  arrowleft: "LEFT",
  arrowright: "RIGHT",
  w: "UP",
  a: "LEFT",
  s: "DOWN",
  d: "RIGHT",
};

const ARROWS = [
  { direction: "UP", label: "Move up", turn: 0 },
  { direction: "LEFT", label: "Move left", turn: -90 },
  { direction: "DOWN", label: "Move down", turn: 180 },
  { direction: "RIGHT", label: "Move right", turn: 90 },
];

const TOGGLE_LABEL = { idle: "Start", running: "Pause", paused: "Resume", gameover: "Pause" };

function readHighScore() {
  try {
    return Math.max(0, Number.parseInt(localStorage.getItem(HIGH_SCORE_KEY) ?? "0", 10) || 0);
  } catch {
    return 0;
  }
}

function saveHighScore(score) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Some browsers forbid to save anything. The game works without it.
  }
}

function getHint({ status, outcome }) {
  if (status === "idle") {
    return "Arrow keys or WASD steer, the space bar or Esc pauses.";
  }
  if (status === "paused") {
    return "Paused.";
  }
  if (status === "gameover") {
    if (outcome === "cleared") return "You filled the whole board.";
    return outcome === "wall" ? "The snake hit the wall." : "The snake ran into itself.";
  }
  return "Eat the fruit. Don't hit the walls or yourself.";
}

function App() {
  const [game, setGame] = useState(null);
  const [highScore, setHighScore] = useState(readHighScore);
  const [scoreToBeat, setScoreToBeat] = useState(readHighScore);
  const holderRef = useRef(null);
  const boardRef = useRef(null);
  const playRef = useRef(null);
  const swipeStartRef = useRef(null);

  useEffect(() => {
    const play = createPlay({ holder: holderRef.current, board: boardRef.current, onChange: setGame });
    playRef.current = play;

    function handleKeyDown(event) {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // On a focused button the space bar presses that button.
      if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        if (!event.repeat) {
          play.toggle();
        }
        return;
      }
      if (event.key === "Escape" && !event.repeat) {
        play.pauseOrGoOn();
        return;
      }
      const direction = KEY_TO_DIRECTION[event.key.toLowerCase()];
      if (direction) {
        event.preventDefault();
        play.steer(direction);
      }
    }
    function pauseWhenHidden() {
      if (document.hidden) {
        play.pause();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      play.close();
    };
  }, []);

  const score = game?.score ?? 0;
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      saveHighScore(score);
    }
  }, [score, highScore]);

  function restart(event) {
    setScoreToBeat(highScore);
    // Otherwise the space bar would press the button again and not pause.
    event.currentTarget.blur();
    playRef.current.restart();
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
      playRef.current.steer(x > 0 ? "RIGHT" : "LEFT");
    } else {
      playRef.current.steer(y > 0 ? "DOWN" : "UP");
    }
    startSwipe(event);
  }

  function endSwipe() {
    swipeStartRef.current = null;
  }

  const status = game?.status ?? "idle";
  const isRecord = status === "gameover" && score > scoreToBeat;
  const toggle = (event) => {
    event.currentTarget.blur();
    playRef.current.toggle();
  };

  return (
    <>
      <div className="floor" ref={holderRef} />
      <main className="game" data-status={status}>
        <header className="top">
          <h1 className="unseen">Snake</h1>
          <p className="score">
            Score <strong>{score}</strong>
          </p>
          <p className="score score--best">
            Best <strong>{highScore}</strong>
          </p>
          <div className="actions">
            <button type="button" className="toggle" onClick={toggle} disabled={status === "gameover"}>
              {TOGGLE_LABEL[status]}
            </button>
            <button type="button" className="restart" onClick={restart}>
              Restart
            </button>
          </div>
        </header>

        <section
          className="board"
          ref={boardRef}
          aria-label="Board"
          onPointerDown={startSwipe}
          onPointerMove={continueSwipe}
          onPointerUp={endSwipe}
          onPointerCancel={endSwipe}
          onPointerLeave={endSwipe}
        >
          {status === "idle" ? (
            <button type="button" className="play" onClick={toggle}>
              Play
            </button>
          ) : null}
          {status === "gameover" ? (
            <div className="end">
              <h2>{isRecord ? "New best score!" : game.outcome === "cleared" ? "Board cleared!" : "Game over"}</h2>
              <p>
                You ate {score} {score === 1 ? "fruit" : "fruits"}. {isRecord ? "" : `Your best is ${highScore}.`}
              </p>
              <button type="button" autoFocus className="play" onClick={restart}>
                Play again
              </button>
            </div>
          ) : null}
        </section>

        <div className="arrows" role="group" aria-label="Steering">
          {ARROWS.map(({ direction, label, turn }) => (
            <button
              key={direction}
              type="button"
              className={`arrow arrow--${direction.toLowerCase()}`}
              aria-label={label}
              aria-pressed={status !== "gameover" && Boolean(game) && getNextDirection(game) === direction}
              onClick={() => playRef.current.steer(direction)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${turn}deg` }}>
                <path d="M5 14l7-7 7 7" />
              </svg>
            </button>
          ))}
        </div>

        <footer className="bottom">
          <p className="hint" role="status">
            {getHint({ status, outcome: game?.outcome })}
          </p>
          <p>
            Snake, <a href="https://github.com/Krrish41/Snake-game">code on GitHub</a>
          </p>
        </footer>
      </main>
    </>
  );
}

export default App;
