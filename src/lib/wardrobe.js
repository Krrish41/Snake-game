// The looks of the snake and of the field. The shaders, the flat floor and the page all take their colours from here.
// Colours are red, green and blue from 0 to 1. `trail` is the light that stays behind, if it isn't the one of the tail.

export const SNAKES = [
  { id: "lime", name: "Lime", head: [0.86, 1, 0.16], tail: [0.02, 0.62, 0.36] },
  { id: "coral", name: "Coral", head: [1, 0.88, 0.62], tail: [1, 0.33, 0.24] },
  { id: "eel", name: "Electric eel", head: [0.3, 0.95, 1], tail: [0.02, 0.2, 0.9] },
  { id: "gold", name: "Gold", head: [1, 0.78, 0.26], tail: [0.72, 0.34, 0.05] },
  { id: "fireflies", name: "Fireflies", head: [1, 0.84, 0.34], tail: [0.1, 0.17, 0.11], trail: [0.5, 0.34, 0.06] },
  { id: "bones", name: "Bones", head: [1, 0.96, 0.84], tail: [0.62, 0.68, 0.6], trail: [0.42, 0.48, 0.42] },
];

// `dark` and `bright` are the two ends of the glaze, `letter` is the colour of the raised tiles.
export const FIELDS = [
  { id: "tiles", name: "Tiles", dark: [0.035, 0.15, 0.155], bright: [0.075, 0.27, 0.235], letter: [0.96, 0.9, 0.78], wall: [0.045, 0.085, 0.088] },
  { id: "sea", name: "Sea", dark: [0.01, 0.075, 0.2], bright: [0.03, 0.2, 0.38], letter: [0.84, 0.95, 1], wall: [0.03, 0.065, 0.11] },
  { id: "copper", name: "Copper", dark: [0.36, 0.125, 0.05], bright: [0.72, 0.3, 0.12], letter: [1, 0.87, 0.62], wall: [0.095, 0.05, 0.034] },
  { id: "ice", name: "Ice", dark: [0.13, 0.215, 0.26], bright: [0.23, 0.36, 0.41], letter: [1, 0.98, 0.94], wall: [0.06, 0.09, 0.11] },
];

// One for each finished set of three missions.
export const REWARDS = [
  { snake: 1 },
  { field: 1 },
  { snake: 2 },
  { field: 2 },
  { snake: 3 },
  { field: 3 },
  { snake: 4 },
  { snake: 5 },
];

export function opened(sets) {
  const won = sets.map((set) => REWARDS[set]);
  return {
    snakes: [0, ...won.filter(({ snake }) => snake).map(({ snake }) => snake)],
    fields: [0, ...won.filter(({ field }) => field).map(({ field }) => field)],
  };
}

// So many missions have to be done for a look. `part` is "snake" or "field".
export const opensAt = (part, look) => (REWARDS.findIndex((reward) => reward[part] === look) + 1) * 3;

// The special food. The rings on the snake have the same colour while it works.
export const SPECIALS = {
  slow: { name: "Slow time", color: [0.2, 0.62, 1] },
  ghost: { name: "Ghost", color: [0.82, 0.94, 1] },
  magnet: { name: "Magnet", color: [1, 0.74, 0.12] },
  cut: { name: "Short tail", color: [1, 0.3, 0.6] },
};

export const toCss = (color, alpha = 1) => `rgb(${color.map((part) => Math.round(part * 255)).join(" ")} / ${alpha})`;
