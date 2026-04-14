import { DEFAULT_GRID_SIZE, MAX_GRID_SIZE, MAX_POTHOLE_DEPTH, MIN_GRID_SIZE, MIN_POTHOLE_DEPTH, ROAD_WIDTH } from "../constants";
import type { GridCoord, PotholeCell } from "../types";

export const coordKey = ({ x, y }: GridCoord): string => `${x}:${y}`;

export function clampDepth(value: number): number {
  return Math.max(MIN_POTHOLE_DEPTH, Math.min(MAX_POTHOLE_DEPTH, value));
}

export function roundTo(value: number, decimals = 2): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

export function randomChoice<T>(items: T[]): T {
  return items[randomInt(0, items.length - 1)]!;
}

export function clampGridSize(value: number): number {
  return Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, Math.round(value)));
}

export function inferGridSize(coords: GridCoord[], fallback = DEFAULT_GRID_SIZE): number {
  if (coords.length === 0) {
    return fallback;
  }

  const maxCoordinate = coords.reduce((largest, coord) => Math.max(largest, coord.x, coord.y), 0);
  return clampGridSize(maxCoordinate + 1);
}

export function uniqueCoords(coords: GridCoord[]): GridCoord[] {
  const seen = new Set<string>();
  const unique: GridCoord[] = [];

  for (const coord of coords) {
    const key = coordKey(coord);

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(coord);
  }

  return unique;
}

function clampBandPosition(value: number, gridSize: number): number {
  return Math.max(0, Math.min(gridSize - ROAD_WIDTH, Math.round(value)));
}

function addHorizontalRoad(roadCells: GridCoord[], xStart: number, xEnd: number, yTop: number, gridSize: number): void {
  const fromX = clampBandPosition(Math.min(xStart, xEnd), gridSize);
  const toX = clampBandPosition(Math.max(xStart, xEnd), gridSize);
  const top = clampBandPosition(yTop, gridSize);

  for (let x = fromX; x < Math.min(gridSize, toX + ROAD_WIDTH); x += 1) {
    for (let y = top; y < top + ROAD_WIDTH; y += 1) {
      roadCells.push({ x, y });
    }
  }
}

function addVerticalRoad(roadCells: GridCoord[], yStart: number, yEnd: number, xLeft: number, gridSize: number): void {
  const fromY = clampBandPosition(Math.min(yStart, yEnd), gridSize);
  const toY = clampBandPosition(Math.max(yStart, yEnd), gridSize);
  const left = clampBandPosition(xLeft, gridSize);

  for (let y = fromY; y < Math.min(gridSize, toY + ROAD_WIDTH); y += 1) {
    for (let x = left; x < left + ROAD_WIDTH; x += 1) {
      roadCells.push({ x, y });
    }
  }
}

function generateBandPositions(count: number, gridSize: number): number[] {
  const usableExtent = gridSize - ROAD_WIDTH;
  const spacing = usableExtent / (count + 1);
  const minSpacing = Math.max(ROAD_WIDTH * 3, Math.floor(spacing * 0.65));
  const jitterRange = Math.max(1, Math.floor(spacing * 0.18));
  const positions: number[] = [];

  for (let index = 1; index <= count; index += 1) {
    const base = Math.round(index * spacing);
    const candidate = clampBandPosition(base + randomInt(-jitterRange, jitterRange), gridSize);
    const previous = positions[positions.length - 1];
    const adjusted = previous === undefined ? candidate : Math.max(candidate, previous + minSpacing);
    positions.push(clampBandPosition(adjusted, gridSize));
  }

  return positions;
}

function chooseHorizontalShiftTarget(index: number, horizontalBands: number[]): number | null {
  const targets = [horizontalBands[index - 1], horizontalBands[index + 1]].filter((value): value is number => value !== undefined);

  if (targets.length === 0 || Math.random() < 0.45) {
    return null;
  }

  return randomChoice(targets);
}

function chooseVerticalShiftTarget(index: number, verticalBands: number[]): number | null {
  const targets = [verticalBands[index - 1], verticalBands[index + 1]].filter((value): value is number => value !== undefined);

  if (targets.length === 0 || Math.random() < 0.45) {
    return null;
  }

  return randomChoice(targets);
}

function buildHorizontalCorridor(roadCells: GridCoord[], yTop: number, horizontalBands: number[], verticalBands: number[], index: number, gridSize: number): void {
  const targetY = chooseHorizontalShiftTarget(index, horizontalBands);
  const usableExtent = gridSize - ROAD_WIDTH;

  if (targetY === null) {
    addHorizontalRoad(roadCells, 0, usableExtent, yTop, gridSize);
    return;
  }

  const bendCandidates = verticalBands.filter(x => x > ROAD_WIDTH * 3 && x < usableExtent - ROAD_WIDTH * 3);
  const bendX = bendCandidates.length > 0 ? randomChoice(bendCandidates) : Math.floor(usableExtent / 2);

  // A bent corridor keeps the road width fixed at 4 cells while letting the
  // network feel less like a perfect grid and more like a real city street.
  addHorizontalRoad(roadCells, 0, bendX, yTop, gridSize);
  addVerticalRoad(roadCells, yTop, targetY, bendX, gridSize);
  addHorizontalRoad(roadCells, bendX, usableExtent, targetY, gridSize);
}

function buildVerticalCorridor(roadCells: GridCoord[], xLeft: number, horizontalBands: number[], verticalBands: number[], index: number, gridSize: number): void {
  const targetX = chooseVerticalShiftTarget(index, verticalBands);
  const usableExtent = gridSize - ROAD_WIDTH;

  if (targetX === null) {
    addVerticalRoad(roadCells, 0, usableExtent, xLeft, gridSize);
    return;
  }

  const bendCandidates = horizontalBands.filter(y => y > ROAD_WIDTH * 3 && y < usableExtent - ROAD_WIDTH * 3);
  const bendY = bendCandidates.length > 0 ? randomChoice(bendCandidates) : Math.floor(usableExtent / 2);

  addVerticalRoad(roadCells, 0, bendY, xLeft, gridSize);
  addHorizontalRoad(roadCells, xLeft, targetX, bendY, gridSize);
  addVerticalRoad(roadCells, bendY, usableExtent, targetX, gridSize);
}

export function buildRoadNetwork(gridSizeInput: number): GridCoord[] {
  const gridSize = clampGridSize(gridSizeInput);
  const roadCells: GridCoord[] = [];
  const horizontalCount = Math.max(2, Math.min(5, Math.round(gridSize / 120) + 1));
  const verticalCount = Math.max(2, Math.min(5, Math.round(gridSize / 120) + 1));
  const horizontalBands = generateBandPositions(horizontalCount, gridSize);
  const verticalBands = generateBandPositions(verticalCount, gridSize);

  for (const [index, yTop] of horizontalBands.entries()) {
    buildHorizontalCorridor(roadCells, yTop, horizontalBands, verticalBands, index, gridSize);
  }

  for (const [index, xLeft] of verticalBands.entries()) {
    buildVerticalCorridor(roadCells, xLeft, horizontalBands, verticalBands, index, gridSize);
  }

  return uniqueCoords(roadCells);
}

export function generateRandomPotholes(roadCells: GridCoord[], count: number): PotholeCell[] {
  const available = [...roadCells];
  const potholes: PotholeCell[] = [];
  const target = Math.min(count, available.length);

  for (let index = 0; index < target; index += 1) {
    const selectedIndex = randomInt(0, available.length - 1);
    const [coord] = available.splice(selectedIndex, 1);

    if (!coord) {
      break;
    }

    let depth = 0;

    while (depth === 0) {
      depth = randomInt(MIN_POTHOLE_DEPTH, MAX_POTHOLE_DEPTH);
    }

    potholes.push({ ...coord, depth });
  }

  return potholes;
}

export function buildRoadLookup(roadCells: GridCoord[]): Set<string> {
  return new Set(roadCells.map(coordKey));
}
