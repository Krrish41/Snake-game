import { listMissions } from "./lib/missions";

// The three open missions. Each has a lamp that goes on when the mission is done.
export function MissionList({ tasks, board, isIdle }) {
  return (
    <ul className="missions" aria-label="Missions">
      {listMissions(tasks, board).map(({ id, text, goal, count, isDone }) => (
        <li key={id} className={isDone ? "mission mission--done" : "mission"}>
          <span className="lamp" aria-hidden="true" />
          {text}
          {isDone ? <span className="unseen">, done</span> : null}
          {!isIdle && !isDone && goal > 1 ? (
            <span className="count">
              {count}/{goal}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
