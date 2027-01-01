import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FoodMenu } from "./FoodMenu";
import { MissionBook } from "./MissionBook";
import { MissionList } from "./MissionList";
import { Wardrobe } from "./Wardrobe";
import { MISSIONS, finishedSets } from "./lib/missions";
import { getNextDirection } from "./lib/snakeGame";
import { readBest, readProgress, saveBest, saveProgress } from "./lib/storage";
import { opened } from "./lib/wardrobe";
import { createPlay } from "./scene/play";

const MIN_SWIPE_PX = 24;
const BOOK = "book"; // the list of all missions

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

const MODES = [
  { mode: "missions", name: "Missions" },
  { mode: "classic", name: "Classic" },
];

function describe({ status, outcome }) {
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

function sumUp({ score, won, mode, isRecord, best }) {
  const fruits = `${score} ${score === 1 ? "fruit" : "fruits"}`;
  if (mode === "missions") {
    return won ? `You ate ${fruits} and finished ${won} ${won === 1 ? "mission" : "missions"}.` : `You ate ${fruits}.`;
  }
  return isRecord ? `You ate ${fruits}.` : `You ate ${fruits}. Your best is ${best}.`;
}

function App() {
  const [saved] = useState(readProgress);
  const [game, setGame] = useState(null);
  const [round, setRound] = useState({ ...saved, tasks: null, won: 0, menu: [], shownOff: null });
  const [best, setBest] = useState(readBest);
  const [scoreToBeat, setScoreToBeat] = useState(best);
  const [open, setOpen] = useState(null); // on the start screen: a kind of special food, or BOOK
  const holderRef = useRef(null);
  const boardRef = useRef(null);
  const playRef = useRef(null);
  const swipeStartRef = useRef(null);

  useEffect(() => {
    function update({ game: nextGame, ...nextRound }) {
      setGame(nextGame);
      setRound(nextRound);
    }
    const play = createPlay({
      holder: holderRef.current,
      board: boardRef.current,
      saved,
      onChange: (state, isNow) => (isNow ? flushSync(() => update(state)) : update(state)),
    });
    playRef.current = play;

    function handleKeyDown(event) {
      // In the list of all missions the arrow keys scroll.
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.(".book")) {
        return;
      }
      // On a focused button the space bar and Enter press that button.
      const isOnButton = event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement;
      if ((event.code === "Space" || event.key === "Enter") && !isOnButton) {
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
  }, [saved]);

  const { tasks, won, look, mode, menu, shownOff } = round;
  const done = tasks?.done ?? saved.done;
  const status = game?.status ?? "idle";
  const score = game?.score ?? 0;
  const isIdle = status === "idle";
  const isMissions = mode === "missions";
  const openKind = open === BOOK ? null : open;

  // A click beside it or Esc closes what is open.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function closeBeside(event) {
      if (!event.target.closest?.("[data-keeps-open]")) {
        setOpen(null);
      }
    }
    function closeWithEscape(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(null);
      }
    }
    window.addEventListener("pointerdown", closeBeside);
    window.addEventListener("keydown", closeWithEscape, true);
    return () => {
      window.removeEventListener("pointerdown", closeBeside);
      window.removeEventListener("keydown", closeWithEscape, true);
    };
  }, [open]);

  // The snake shows what the open card is about.
  useEffect(() => {
    playRef.current.show(openKind);
  }, [openKind]);

  useEffect(() => {
    setOpen(null);
  }, [isIdle, mode]);

  useEffect(() => {
    saveProgress({ done, look, mode });
  }, [done, look, mode]);

  useEffect(() => {
    if (!isMissions && score > best) {
      setBest(score);
      saveBest(score);
    }
  }, [isMissions, score, best]);

  useEffect(() => {
    if (isIdle) {
      setScoreToBeat(best);
    }
  }, [isIdle, best]);

  // A button that was pressed gives the focus back, otherwise the space bar would press it again and not pause.
  const press = (action) => (event) => {
    event.currentTarget.blur();
    action(playRef.current);
  };
  const begin = press((play) => {
    setScoreToBeat(best);
    play.begin();
  });
  const toggle = press((play) => play.toggle());
  const backToStart = press((play) => play.backToStart());

  const openBook = (event) => {
    event.currentTarget.blur();
    setOpen(open === BOOK ? null : BOOK);
  };

  function startSwipe(event) {
    // A click with the mouse that slips a little is no swipe.
    if (event.pointerType === "mouse" && event.target.closest("[data-keeps-open]")) {
      return;
    }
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

  const isRecord = !isMissions && status === "gameover" && score > scoreToBeat;
  const endTitle = isRecord ? "New best score!" : game?.outcome === "cleared" ? "Board cleared!" : "Game over";

  const missionCount = (
    <>
      Missions{" "}
      <strong>
        {done.length}/{MISSIONS.length}
      </strong>
    </>
  );

  return (
    <>
      <div className="floor" ref={holderRef} />
      <main className="game" data-status={status} data-mode={mode}>
        <header className="top">
          <h1 className="unseen">Snake</h1>
          {isIdle ? null : (
            <p className="score">
              Score <strong>{score}</strong>
            </p>
          )}
          {isMissions && isIdle ? (
            <button type="button" className="score score--missions" aria-expanded={open === BOOK} data-keeps-open onClick={openBook}>
              {missionCount}
            </button>
          ) : isMissions ? (
            <p className="score score--missions">{missionCount}</p>
          ) : (
            <p className="score score--best">
              Best <strong>{best}</strong>
            </p>
          )}
          {isIdle ? (
            <Wardrobe look={look} opened={opened(finishedSets(done))} onWear={(part) => playRef.current.wear(part)} />
          ) : (
            <div className="actions">
              <button type="button" className="toggle" onClick={toggle} disabled={status !== "running"}>
                Pause
              </button>
              <button type="button" className="restart" onClick={begin}>
                Restart
              </button>
            </div>
          )}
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
          {menu.length ? (
            <FoodMenu foods={menu} shownOff={shownOff} openKind={openKind} onOpen={setOpen} onTouch={(part) => playRef.current?.touch(part)} />
          ) : null}
          {isIdle ? (
            <div className="start" data-start data-covers>
              <div className="modes" role="group" aria-label="Game">
                {MODES.map(({ mode: each, name }) => (
                  <button key={each} type="button" className="tile mode" aria-pressed={mode === each} onClick={press((play) => play.choose(each))}>
                    {name}
                  </button>
                ))}
              </div>
              <button type="button" className="tile play" onClick={begin}>
                Play
              </button>
            </div>
          ) : null}
          {status === "paused" || status === "gameover" ? (
            <div className="end">
              <div>
                <h2>{status === "paused" ? "Paused" : endTitle}</h2>
                {status === "paused" ? null : <p>{sumUp({ score, won, mode, isRecord, best })}</p>}
              </div>
              <div className="choices">
                <button key={status} type="button" autoFocus className="tile tile--main" onClick={status === "paused" ? toggle : begin}>
                  {status === "paused" ? "Go on" : "Play again"}
                </button>
                <button type="button" className="tile" onClick={backToStart}>
                  Menu
                </button>
              </div>
            </div>
          ) : null}
          {isIdle && open === BOOK ? <MissionBook done={done} onClose={() => setOpen(null)} /> : null}
        </section>

        {isMissions && tasks && game ? (
          <MissionList tasks={tasks} board={game} isIdle={isIdle} isBookOpen={open === BOOK} onOpenBook={openBook} />
        ) : null}

        {isIdle ? null : (
          <div className="arrows" role="group" aria-label="Steering">
            {ARROWS.map(({ direction, label, turn }) => (
              <button
                key={direction}
                type="button"
                className={`arrow arrow--${direction.toLowerCase()}`}
                aria-label={label}
                aria-pressed={status !== "gameover" && getNextDirection(game) === direction}
                onClick={() => playRef.current.steer(direction)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${turn}deg` }}>
                  <path d="M5 14l7-7 7 7" />
                </svg>
              </button>
            ))}
          </div>
        )}

        <footer className="bottom">
          <p className={isMissions ? "unseen" : "hint"} role="status">
            {isMissions && status === "running" ? `${done.length} of ${MISSIONS.length} missions done.` : describe({ status, outcome: game?.outcome })}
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
