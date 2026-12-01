import type { Ship } from "./types";

export const BOARD_SIZE = 10;
export const FLEET_SIZES = [5, 4, 3, 3, 2];

export interface Cell {
  r: number;
  c: number;
}

export interface ShotResult {
  hit: boolean;
  sunk: boolean;
  shipId: string | null;
}

export function keyOf(r: number, c: number): string {
  return `${r}-${c}`;
}

export function makeShips(): Ship[] {
  return FLEET_SIZES.map((size, index) => ({
    id: `ship-${index}-${Math.random().toString(36).slice(2, 7)}`,
    size,
    cells: [],
    hits: 0,
    sunk: false,
  }));
}

export function canPlace(
  ships: Ship[],
  size: number,
  r: number,
  c: number,
  horizontal: boolean,
): boolean {
  if (r < 0 || c < 0) return false;
  const endR = r + (horizontal ? 0 : size - 1);
  const endC = c + (horizontal ? size - 1 : 0);
  if (endR >= BOARD_SIZE || endC >= BOARD_SIZE) return false;
  const occupied = new Set<string>();
  ships.forEach((ship) => ship.cells.forEach((cell) => occupied.add(keyOf(cell.r, cell.c))));
  for (let i = 0; i < size; i++) {
    const rr = r + (horizontal ? 0 : i);
    const cc = c + (horizontal ? i : 0);
    if (occupied.has(keyOf(rr, cc))) return false;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (occupied.has(keyOf(rr + dr, cc + dc))) return false;
      }
    }
  }
  return true;
}

export function placeShip(
  ships: Ship[],
  shipIndex: number,
  r: number,
  c: number,
  horizontal: boolean,
): boolean {
  const ship = ships[shipIndex];
  if (!ship || ship.cells.length > 0) return false;
  if (!canPlace(ships, ship.size, r, c, horizontal)) return false;
  ship.cells = Array.from({ length: ship.size }, (_, i) => ({
    r: r + (horizontal ? 0 : i),
    c: c + (horizontal ? i : 0),
  }));
  return true;
}

export function randomFleet(): Ship[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const ships = makeShips();
    let placed = 0;
    for (let i = 0; i < ships.length; i++) {
      let ok = false;
      for (let tries = 0; tries < 200 && !ok; tries++) {
        const horizontal = Math.random() < 0.5;
        const r = Math.floor(Math.random() * BOARD_SIZE);
        const c = Math.floor(Math.random() * BOARD_SIZE);
        if (placeShip(ships, i, r, c, horizontal)) {
          ok = true;
          placed++;
        }
      }
      if (!ok) break;
    }
    if (placed === ships.length) return ships;
  }
  // Fallback determinista (praticamente inalcançável).
  const ships = makeShips();
  const positions = [
    [0, 0, true],
    [2, 0, true],
    [4, 0, true],
    [6, 0, true],
    [8, 0, true],
  ] as const;
  ships.forEach((ship, i) => {
    const [r, c, h] = positions[i];
    ship.cells = Array.from({ length: ship.size }, (_, k) => ({
      r: r + (h ? 0 : k),
      c: c + (h ? k : 0),
    }));
  });
  return ships;
}

export function shipAt(ships: Ship[], r: number, c: number): Ship | null {
  return ships.find((ship) => ship.cells.some((cell) => cell.r === r && cell.c === c)) ?? null;
}

export function applyShot(ships: Ship[], r: number, c: number): ShotResult {
  const ship = shipAt(ships, r, c);
  if (!ship) return { hit: false, sunk: false, shipId: null };
  if (ship.cells.some((cell) => cell.r === r && cell.c === c)) {
    ship.hits += 1;
    if (ship.hits >= ship.size) {
      ship.sunk = true;
      return { hit: true, sunk: true, shipId: ship.id };
    }
    return { hit: true, sunk: false, shipId: ship.id };
  }
  return { hit: false, sunk: false, shipId: null };
}

export function fleetSunk(ships: Ship[]): boolean {
  return ships.every((ship) => ship.sunk);
}

export function fleetReady(ships: Ship[]): boolean {
  return ships.length === FLEET_SIZES.length && ships.every((ship) => ship.cells.length === ship.size);
}

export function allShipCells(ships: Ship[]): Cell[] {
  return ships.flatMap((ship) => ship.cells);
}

export function shotKey(shot: { r: number; c: number }): string {
  return `${shot.r}-${shot.c}`;
}

export function uniqueShots(shots: { r: number; c: number }[]): { r: number; c: number }[] {
  const seen = new Set<string>();
  const result: { r: number; c: number }[] = [];
  for (const shot of shots) {
    const key = shotKey(shot);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(shot);
    }
  }
  return result;
}

export function randomShot(
  ships: Ship[],
  shots: { r: number; c: number }[],
): { r: number; c: number } | null {
  const used = new Set(shots.map(shotKey));
  const options: { r: number; c: number }[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!used.has(keyOf(r, c))) options.push({ r, c });
    }
  }
  if (!options.length) return null;
  return options[Math.floor(Math.random() * options.length)];
}

export function aiTargetShot(
  ships: Ship[],
  shots: { r: number; c: number }[],
  hits: { r: number; c: number }[],
): { r: number; c: number } | null {
  const used = new Set(shots.map(shotKey));
  const candidates: { r: number; c: number }[] = [];
  for (const hit of hits) {
    const neighbors = [
      { r: hit.r - 1, c: hit.c },
      { r: hit.r + 1, c: hit.c },
      { r: hit.r, c: hit.c - 1 },
      { r: hit.r, c: hit.c + 1 },
    ];
    for (const n of neighbors) {
      if (n.r < 0 || n.c < 0 || n.r >= BOARD_SIZE || n.c >= BOARD_SIZE) continue;
      if (used.has(keyOf(n.r, n.c))) continue;
      candidates.push(n);
    }
  }
  if (candidates.length) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  return randomShot(ships, shots);
}

export function fleetCellsSet(ships: Ship[]): Set<string> {
  return new Set(allShipCells(ships).map((cell) => keyOf(cell.r, cell.c)));
}
