export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export type VelhaCell = "X" | "O" | "";

export interface VelhaResult {
  winner: VelhaCell | null;
  line: number[] | null;
  draw: boolean;
}

export function checkVelha(board: VelhaCell[]): VelhaResult {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line, draw: false };
    }
  }
  return { winner: null, line: null, draw: board.every((cell) => cell !== "") };
}

export function botMove(board: VelhaCell[], bot: VelhaCell, smart = true): number {
  const empty = board
    .map((cell, index) => (cell === "" ? index : -1))
    .filter((index) => index >= 0);
  if (!empty.length) return -1;
  if (smart) {
    // Tenta vencer, depois bloquear.
    for (const symbol of [bot, bot === "X" ? "O" : "X"]) {
      for (const line of WIN_LINES) {
        const values = line.map((i) => board[i]);
        if (values.filter((v) => v === symbol).length === 2 && values.includes("")) {
          return line[values.indexOf("")];
        }
      }
    }
    // Centro e cantos.
    if (board[4] === "") return 4;
    const corners = [0, 2, 6, 8].filter((i) => board[i] === "");
    if (corners.length && Math.random() < 0.8) {
      return corners[Math.floor(Math.random() * corners.length)];
    }
  }
  return empty[Math.floor(Math.random() * empty.length)];
}
