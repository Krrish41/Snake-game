// Writes the name of the game and the score with the tiles of the floor.

const GLYPHS = {
  0: ["111", "101", "101", "101", "111"],
  1: ["010", "110", "010", "010", "111"],
  2: ["111", "001", "111", "100", "111"],
  3: ["111", "001", "111", "001", "111"],
  4: ["101", "101", "111", "001", "001"],
  5: ["111", "100", "111", "001", "111"],
  6: ["111", "100", "111", "101", "111"],
  7: ["111", "001", "001", "010", "010"],
  8: ["111", "101", "111", "101", "111"],
  9: ["111", "101", "111", "001", "111"],
  S: ["111", "100", "111", "001", "111"],
  N: ["1001", "1101", "1011", "1001", "1001"],
  A: ["111", "101", "111", "101", "101"],
  K: ["101", "101", "110", "101", "101"],
  E: ["111", "100", "111", "100", "111"],
};
const HEIGHT = 5;

// All set cells of the text at the given size, from the upper left corner, with one free cell between letters.
function cellsOf(text, scale) {
  const cells = [];
  let start = 0;
  for (const letter of text) {
    const glyph = GLYPHS[letter];
    for (let y = 0; y < HEIGHT * scale; y += 1) {
      for (let x = 0; x < glyph[0].length * scale; x += 1) {
        if (glyph[Math.floor(y / scale)][Math.floor(x / scale)] === "1") {
          cells.push({ x: start + x, y });
        }
      }
    }
    start += glyph[0].length * scale + 1;
  }
  return { cells, width: start - 1, height: HEIGHT * scale };
}

function turn({ cells, width, height }) {
  return {
    cells: cells.map(({ x, y }) => ({ x: height - 1 - y, y: x })),
    width: height,
    height: width,
  };
}

// The cells of the board that show the text: as large as possible, standing upright on a narrow board
// only if it doesn't fit otherwise. `free` rows at the lower edge stay empty.
export function layOutText(text, { columns, rows }, free = 0) {
  const sizes = [cellsOf(text, 2), cellsOf(text, 1), turn(cellsOf(text, 1))];
  const size = sizes.find(({ width, height }) => width <= columns - 2 && height <= rows - free);
  if (!size) {
    return [];
  }

  const left = Math.floor((columns - size.width) / 2);
  const top = Math.floor((rows - free - size.height) / 2);
  return size.cells.map(({ x, y }) => ({ x: x + left, y: y + top }));
}

export const canFit = (text, board, free) => layOutText(text, board, free).length > 0;
