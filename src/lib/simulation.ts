import type { GridCoord, PlannedRide, PotholeCell, RideSample, SimulatedRide, SimulationSettings } from "../types";
import { buildRoadLookup, clampDepth, coordKey, randomBetween, randomChoice, randomInt, roundTo } from "./grid";

function neighbours(coord: GridCoord, gridSize: number): GridCoord[] {
  return [
    { x: coord.x + 1, y: coord.y },
    { x: coord.x - 1, y: coord.y },
    { x: coord.x, y: coord.y + 1 },
    { x: coord.x, y: coord.y - 1 },
  ].filter(candidate => candidate.x >= 0 && candidate.y >= 0 && candidate.x < gridSize && candidate.y < gridSize);
}

function breadthFirstPath(start: GridCoord, end: GridCoord, roadLookup: Set<string>, gridSize: number): GridCoord[] {
  const startKey = coordKey(start);
  const endKey = coordKey(end);

  if (startKey === endKey) {
    return [start];
  }

  const queue: GridCoord[] = [start];
  const visited = new Set<string>([startKey]);
  const previous = new Map<string, string>();
  const points = new Map<string, GridCoord>([[startKey, start], [endKey, end]]);

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const next of neighbours(current, gridSize)) {
      const nextKey = coordKey(next);

      if (!roadLookup.has(nextKey) || visited.has(nextKey)) {
        continue;
      }

      visited.add(nextKey);
      previous.set(nextKey, coordKey(current));
      points.set(nextKey, next);

      if (nextKey === endKey) {
        const path: GridCoord[] = [end];
        let cursor = nextKey;

        while (cursor !== startKey) {
          const parent = previous.get(cursor);

          if (!parent) {
            return [];
          }

          const parentPoint = points.get(parent);

          if (!parentPoint) {
            return [];
          }

          path.push(parentPoint);
          cursor = parent;
        }

        return path.reverse();
      }

      queue.push(next);
    }
  }

  return [];
}

export function createPlannedRides(roadCells: GridCoord[], bikeCount: number, gridSize: number): PlannedRide[] {
  const roadLookup = buildRoadLookup(roadCells);
  const rides: PlannedRide[] = [];
  let attempts = 0;

  while (rides.length < bikeCount && attempts < bikeCount * 25) {
    attempts += 1;
    const pickup = randomChoice(roadCells);
    const dropoff = randomChoice(roadCells);

    if (coordKey(pickup) === coordKey(dropoff)) {
      continue;
    }

    const path = breadthFirstPath(pickup, dropoff, roadLookup, gridSize);

    if (path.length === 0) {
      continue;
    }

    const index = rides.length + 1;

    rides.push({
      rideId: `ride-${String(index).padStart(3, "0")}`,
      bikeId: `bike-${String(index).padStart(3, "0")}`,
      pickup,
      dropoff,
      path,
    });
  }

  return rides;
}

function buildPotholeMap(potholes: PotholeCell[]): Map<string, number> {
  return new Map(potholes.map(pothole => [coordKey(pothole), pothole.depth]));
}

function chooseAvoidancePoint(
  currentPoint: GridCoord,
  candidatePoint: GridCoord,
  nextBasePoint: GridCoord | undefined,
  roadLookup: Set<string>,
  potholeMap: Map<string, number>,
): GridCoord {
  const directionX = candidatePoint.x - currentPoint.x;
  const directionY = candidatePoint.y - currentPoint.y;

  const offsets =
    Math.abs(directionX) > 0
      ? [0, -1, 1, -2, 2].map(offset => ({ x: candidatePoint.x, y: candidatePoint.y + offset }))
      : [0, -1, 1, -2, 2].map(offset => ({ x: candidatePoint.x + offset, y: candidatePoint.y }));

  const candidates = offsets.filter(option => roadLookup.has(coordKey(option)));

  candidates.sort((left, right) => {
    const depthDelta = Math.abs(potholeMap.get(coordKey(left)) ?? 0) - Math.abs(potholeMap.get(coordKey(right)) ?? 0);

    if (depthDelta !== 0) {
      return depthDelta;
    }

    const nextDistanceLeft = nextBasePoint ? Math.abs(nextBasePoint.x - left.x) + Math.abs(nextBasePoint.y - left.y) : 0;
    const nextDistanceRight = nextBasePoint ? Math.abs(nextBasePoint.x - right.x) + Math.abs(nextBasePoint.y - right.y) : 0;

    return nextDistanceLeft - nextDistanceRight;
  });

  return candidates[0] ?? candidatePoint;
}

function applyAvoidance(path: GridCoord[], roadLookup: Set<string>, potholeMap: Map<string, number>, avoidanceLevel: number): GridCoord[] {
  if (avoidanceLevel <= 0 || path.length <= 1) {
    return path;
  }

  const adjusted: GridCoord[] = [path[0]!];

  // The rider keeps the same route, but this step lets the bike shift inside the
  // 4-cell road when a deep pothole is seen a few blocks ahead.
  for (let index = 1; index < path.length; index += 1) {
    const currentPoint = adjusted[adjusted.length - 1]!;
    const basePoint = path[index]!;
    const lookAhead = path.slice(index, index + 3);
    const seesHazard = lookAhead.some(point => Math.abs(potholeMap.get(coordKey(point)) ?? 0) >= 2);

    if (!seesHazard || Math.random() > avoidanceLevel) {
      adjusted.push(basePoint);
      continue;
    }

    adjusted.push(chooseAvoidancePoint(currentPoint, basePoint, path[index + 1], roadLookup, potholeMap));
  }

  return adjusted;
}

function buildSamples(path: GridCoord[], potholeMap: Map<string, number>, settings: SimulationSettings, hasNoisySensor: boolean, hasFaultySensor: boolean): RideSample[] {
  return path.map((point, index) => {
    const actualZ = potholeMap.get(coordKey(point)) ?? 0;
    const isNoisy = hasNoisySensor && Math.random() < 0.7;
    const isFaulty = hasFaultySensor && Math.random() < 0.18;

    let observedZ = actualZ;

    if (isNoisy) {
      observedZ += randomBetween(-settings.noiseMagnitude, settings.noiseMagnitude);
    }

    if (isFaulty) {
      observedZ = actualZ === 0 ? randomBetween(-3, 3) : -actualZ + randomBetween(-1, 1);
    }

    return {
      x: point.x,
      y: point.y,
      sampleIndex: index,
      actualZ: roundTo(actualZ, 2),
      observedZ: roundTo(clampDepth(observedZ), 2),
      isNoisy,
      isFaulty,
    };
  });
}

export function runRideSimulation(plannedRides: PlannedRide[], potholes: PotholeCell[], roadCells: GridCoord[], settings: SimulationSettings): SimulatedRide[] {
  const potholeMap = buildPotholeMap(potholes);
  const roadLookup = buildRoadLookup(roadCells);

  return plannedRides.map(ride => {
    const hasNoisySensor = Math.random() < settings.sensorNoiseRate;
    const hasFaultySensor = Math.random() < settings.faultySensorRate;
    const adjustedPath = applyAvoidance(ride.path, roadLookup, potholeMap, settings.avoidanceLevel);

    return {
      ...ride,
      samples: buildSamples(adjustedPath, potholeMap, settings, hasNoisySensor, hasFaultySensor),
      hasNoisySensor,
      hasFaultySensor,
    };
  });
}
