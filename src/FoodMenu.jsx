import { LASTS_MS, NEXT_AFTER } from "./lib/abilities";
import { SPECIALS, toCss } from "./lib/wardrobe";

const inSeconds = (ms) => `${ms / 1000} seconds`;

const WHAT_IT_DOES = {
  slow: `The snake moves slower for ${inSeconds(LASTS_MS.slow)}.`,
  ghost: "The snake can go through itself once.",
  magnet: `The fruit rolls to the snake for ${inSeconds(LASTS_MS.magnet)}.`,
  cut: "The last third of the snake falls off.",
};
const WHEN_IT_COMES = `One of the four comes about every ${NEXT_AFTER} fruits.`;

// The special food on the start screen. The floor draws it, and here are the buttons over it with a card for the open one.
// `onTouch` tells the floor which tile rises or goes down.
export function FoodMenu({ foods, shownOff, openKind, onOpen, onTouch }) {
  return (
    <ul className="menu" aria-label="Special food">
      {foods.map(({ kind, left, top, tile }) => {
        const { name, color } = SPECIALS[kind];
        const isOpen = kind === openKind;
        const press = () => onTouch({ pressed: kind });
        const release = () => onTouch({ pressed: null });
        const isPressKey = ({ key }) => key === "Enter" || key === " ";
        return (
          <li key={kind} style={{ "--x": `${left}px`, "--top": `${top}px`, "--picture": `${tile}px`, "--light": toCss(color) }}>
            <button
              type="button"
              className={shownOff === kind ? "food is-on" : "food"}
              aria-expanded={isOpen}
              data-keeps-open
              onClick={(event) => {
                // After a click the space bar starts the game again, and doesn't press this button.
                if (event.detail) {
                  event.currentTarget.blur();
                }
                onOpen(isOpen ? null : kind);
              }}
              onPointerEnter={(event) => event.pointerType === "mouse" && onTouch({ hovered: kind })}
              onPointerLeave={() => onTouch({ hovered: null, pressed: null })}
              onPointerDown={press}
              onPointerUp={release}
              onPointerCancel={release}
              onFocus={() => onTouch({ focused: kind })}
              onBlur={() => onTouch({ focused: null, pressed: null })}
              onKeyDown={(event) => isPressKey(event) && press()}
              onKeyUp={(event) => isPressKey(event) && release()}
            >
              {name}
            </button>
            {isOpen ? (
              <>
                <div className="card" role="status" data-keeps-open data-covers>
                  <h2>{name}</h2>
                  <p>{WHAT_IT_DOES[kind]}</p>
                  <p className="aside">{WHEN_IT_COMES}</p>
                </div>
                <i className="notch" />
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
