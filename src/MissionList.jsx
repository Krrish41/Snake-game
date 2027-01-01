import { listMissions } from "./lib/missions";

// The three open missions. Each has a lamp that goes on when the mission is done.
// On the start screen all of it is one button that opens the list of all missions.
export function MissionList({ tasks, board, isIdle, isBookOpen, onOpenBook }) {
  return (
    <div className="tasks">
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
      {isIdle ? <button type="button" className="all" aria-label="All missions" aria-expanded={isBookOpen} data-keeps-open onClick={onOpenBook} /> : null}
    </div>
  );
}
