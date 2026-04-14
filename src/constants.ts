import type { ReconstructionSettings, SimulationSettings } from "./types";

export const DEFAULT_GRID_SIZE = 60;
export const MIN_GRID_SIZE = 10;
export const MAX_GRID_SIZE = 500;
export const ROAD_WIDTH = 4;
export const GRID_CANVAS_SIZE = 1000;
export const MIN_POTHOLE_DEPTH = -3;
export const MAX_POTHOLE_DEPTH = 3;

export const DEFAULT_SIMULATION_SETTINGS: SimulationSettings = {
  bikeCount: 18,
  potholeCount: 42,
  sensorNoiseRate: 0.28,
  noiseMagnitude: 0.9,
  faultySensorRate: 0.12,
  avoidanceLevel: 0.55,
  playbackSpeed: 28,
};

export const DEFAULT_RECONSTRUCTION_SETTINGS: ReconstructionSettings = {
  minSamplesPerCell: 2,
  detectionThreshold: 0.7,
  noisySampleWeight: 0.45,
  faultySampleWeight: 0.2,
};

export const POTHOLE_COLORS: Record<number, string> = {
  [-3]: "#7f1d1d",
  [-2]: "#b91c1c",
  [-1]: "#ef4444",
  0: "#0f172a",
  1: "#86efac",
  2: "#4ade80",
  3: "#166534",
};
