import type { PotholeCsvRow, ReconstructedPothole, ReconstructionResult, ReconstructionSettings, RideCsvRow } from "../types";
import { clampDepth, coordKey, roundTo } from "./grid";
import { coordsFromRideRows } from "./csv";

export function reconstructPotholes(rows: RideCsvRow[], settings: ReconstructionSettings): ReconstructedPothole[] {
  const grouped = new Map<string, RideCsvRow[]>();

  for (const row of rows) {
    const key = `${row.x}:${row.y}`;
    const entries = grouped.get(key) ?? [];
    entries.push(row);
    grouped.set(key, entries);
  }

  const reconstructed: ReconstructedPothole[] = [];

  for (const [key, samples] of grouped.entries()) {
    if (samples.length < settings.minSamplesPerCell) {
      continue;
    }

    let weightedTotal = 0;
    let weightSum = 0;

    // The score intentionally down-weights noisy and faulty telemetry so a few
    // bad bikes do not dominate the cell estimate.
    for (const sample of samples) {
      let weight = 1;

      if (sample.is_noisy) {
        weight *= settings.noisySampleWeight;
      }

      if (sample.is_faulty) {
        weight *= settings.faultySampleWeight;
      }

      if (Math.abs(sample.observed_z) > 3.25) {
        weight *= 0.5;
      }

      weightedTotal += sample.observed_z * weight;
      weightSum += weight;
    }

    if (weightSum === 0) {
      continue;
    }

    const averageDepth = clampDepth(weightedTotal / weightSum);

    if (Math.abs(averageDepth) < settings.detectionThreshold) {
      continue;
    }

    const [xValue, yValue] = key.split(":");
    const x = Number(xValue);
    const y = Number(yValue);

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      continue;
    }

    reconstructed.push({
      x,
      y,
      depth: roundTo(averageDepth, 2),
      sampleCount: samples.length,
      confidence: roundTo(Math.min(1, weightSum / Math.max(settings.minSamplesPerCell, 1)), 2),
    });
  }

  return reconstructed.sort((left, right) => Math.abs(right.depth) - Math.abs(left.depth));
}

export function scoreMapSimilarity(rows: RideCsvRow[], actualPotholes: PotholeCsvRow[], reconstructedPotholes: ReconstructedPothole[]): ReconstructionResult {
  const footprint = coordsFromRideRows(rows);
  const actualMap = new Map(actualPotholes.map(pothole => [coordKey(pothole), pothole.depth]));
  const reconstructedMap = new Map(reconstructedPotholes.map(pothole => [coordKey(pothole), pothole.depth]));
  const comparisonKeys = new Set<string>([
    ...footprint.map(coordKey),
    ...actualPotholes.map(coordKey),
    ...reconstructedPotholes.map(coordKey),
  ]);

  if (comparisonKeys.size === 0) {
    return {
      reconstructedPotholes,
      footprint,
      similarityScore: null,
      comparedCellCount: 0,
      meanAbsoluteDifference: null,
    };
  }

  let totalDifference = 0;

  // Whole-map similarity compares the reconstructed surface and the ground-truth
  // surface across the same footprint, not only at detected pothole cells.
  for (const key of comparisonKeys) {
    const difference = Math.abs((actualMap.get(key) ?? 0) - (reconstructedMap.get(key) ?? 0));
    totalDifference += Math.min(difference / 6, 1);
  }

  const meanAbsoluteDifference = roundTo(totalDifference / comparisonKeys.size, 4);
  const similarityScore = roundTo((1 - meanAbsoluteDifference) * 100, 2);

  return {
    reconstructedPotholes,
    footprint,
    similarityScore,
    comparedCellCount: comparisonKeys.size,
    meanAbsoluteDifference,
  };
}
