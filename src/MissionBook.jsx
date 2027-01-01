import { useEffect, useRef } from "react";
import { Swatch } from "./Wardrobe";
import { MISSIONS, SETS, finishedSets, setOf } from "./lib/missions";
import { FIELDS, REWARDS, SNAKES } from "./lib/wardrobe";

// All missions, three in a row, with the snake or the floor that they open.
export function MissionBook({ done, onClose }) {
  const ref = useRef(null);
  const finished = finishedSets(done);
  const openSet = setOf(done);

  useEffect(() => {
    ref.current.focus({ preventScroll: true });
  }, []);

  return (
    <section className="book" ref={ref} tabIndex={-1} aria-label="All missions" data-keeps-open>
      <header>
        <h2>All missions</h2>
        <button type="button" className="tile" onClick={onClose}>
          Close
        </button>
      </header>
      <ol>
        {Array.from({ length: SETS }, (_, set) => {
          const { snake, field } = REWARDS[set];
          const part = field === undefined ? "snake" : "field";
          const prize = part === "snake" ? SNAKES[snake] : FIELDS[field];
          const isFinished = finished.includes(set);
          return (
            <li key={prize.id} className={set === openSet ? "set set--open" : "set"}>
              <ul>
                {MISSIONS.slice(set * 3, set * 3 + 3).map(({ text }, i) => {
                  const isDone = done.includes(set * 3 + i);
                  return (
                    <li key={text} className={isDone ? "mission mission--done" : "mission"}>
                      <span className="lamp" aria-hidden="true" />
                      <span>
                        {text}
                        {isDone ? <span className="unseen">, done</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="prize">
                <span className={`look look--${part} look--${prize.id}`} aria-disabled={!isFinished} aria-hidden="true">
                  <Swatch part={part} look={prize} isOpen={isFinished} />
                </span>
                <span>
                  <small>{isFinished ? "Opened" : "Opens"}</small> {part === "snake" ? prize.name : `${prize.name} floor`}
                </span>
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
