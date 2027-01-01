// What stays in the browser between two visits: the best score, and the progress with the look that was chosen last.

import { cleanDone, finishedSets } from "./missions.js";
import { opened } from "./wardrobe.js";

const BEST_KEY = "pastel-dream-snake-high-score"; // the old name, so that saved scores stay
const PROGRESS_KEY = "snake-progress";

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Some browsers forbid to save anything. The game works without it.
  }
}

export const readBest = () => Math.max(0, Number.parseInt(read(BEST_KEY) ?? "0", 10) || 0);
export const saveBest = (score) => save(BEST_KEY, String(score));
export const saveProgress = (progress) => save(PROGRESS_KEY, JSON.stringify(progress));
export const readProgress = () => cleanProgress(read(PROGRESS_KEY));

// Only what the finished missions have opened can be worn.
export function cleanProgress(text) {
  let value = null;
  try {
    value = JSON.parse(text);
  } catch {
    // It starts from the beginning.
  }
  const done = cleanDone(value?.done);
  const { snakes, fields } = opened(finishedSets(done));
  return {
    done,
    look: {
      snake: snakes.includes(value?.look?.snake) ? value.look.snake : 0,
      field: fields.includes(value?.look?.field) ? value.look.field : 0,
    },
    mode: value?.mode === "classic" ? "classic" : "missions",
  };
}
