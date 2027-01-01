import { useEffect, useState } from "react";
import { FIELDS, SNAKES, opensAt, toCss } from "./lib/wardrobe";

const NAME_STAYS_MS = 2600; // after a tap
const brighter = (color) => color.map((part) => Math.min(1, part * 2));

const GROUPS = [
  { part: "snake", label: "Snake", looks: SNAKES },
  { part: "field", label: "Floor", looks: FIELDS },
];

// The colours of a look, or an empty socket if it isn't open yet. The class of the element around it gives the shape.
export function Swatch({ part, look, isOpen }) {
  const [first, second] = (part === "snake" ? [look.head, look.tail] : [brighter(look.bright), brighter(look.dark)]).map((color) => toCss(color));
  return <span style={isOpen ? { "--first": first, "--second": second } : undefined} />;
}

// Round sockets for the snakes and square ones for the floors. A dark one has to be opened first.
export function Wardrobe({ look, opened, onWear }) {
  const [named, setNamed] = useState(null); // { id, isTap }

  useEffect(() => {
    if (!named?.isTap) {
      return undefined;
    }
    const timer = setTimeout(() => setNamed(null), NAME_STAYS_MS);
    return () => clearTimeout(timer);
  }, [named]);

  return (
    <div className="wardrobe">
      {GROUPS.map(({ part, label, looks }) => (
        <div key={part} className="looks" role="group" aria-label={label}>
          {looks.map((each, i) => {
            const isOpen = opened[`${part}s`].includes(i);
            const name = isOpen ? each.name : `${each.name}, opens with ${opensAt(part, i)} missions`;
            return (
              <button
                key={each.id}
                type="button"
                className={`look look--${part} look--${each.id}`}
                aria-label={name}
                aria-pressed={look[part] === i}
                aria-disabled={!isOpen}
                onPointerEnter={(event) => event.pointerType === "mouse" && setNamed({ id: each.id })}
                onPointerLeave={(event) => event.pointerType === "mouse" && setNamed(null)}
                onFocus={() => setNamed((now) => (now?.id === each.id ? now : { id: each.id }))}
                onBlur={() => setNamed(null)}
                onPointerUp={(event) => event.pointerType !== "mouse" && setNamed({ id: each.id, isTap: true })}
                onClick={() => isOpen && onWear({ [part]: i })}
              >
                <Swatch part={part} look={each} isOpen={isOpen} />
                {named?.id === each.id ? <b aria-hidden="true">{name}</b> : null}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
