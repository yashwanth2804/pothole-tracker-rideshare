export type AppTab = "simulation" | "reconstruction";
export type RoadLayout = "none" | "network";

export interface GridCoord {
  x: number;
  y: number;
}

export interface PotholeCell extends GridCoord {
  depth: number;
}

export interface RideSample extends GridCoord {
  sampleIndex: number;
  actualZ: number;
  observedZ: number;
  isNoisy: boolean;
  isFaulty: boolean;
}

export interface PlannedRide {
  rideId: string;
  bikeId: string;
  pickup: GridCoord;
  dropoff: GridCoord;
  path: GridCoord[];
}

export interface SimulatedRide extends PlannedRide {
  samples: RideSample[];
  hasNoisySensor: boolean;
  hasFaultySensor: boolean;
}

export interface SimulationSettings {
  bikeCount: number;
  potholeCount: number;
  sensorNoiseRate: number;
  noiseMagnitude: number;
  faultySensorRate: number;
  avoidanceLevel: number;
  playbackSpeed: number;
}

export interface SimulationDataset {
  gridSize: number;
  roadLayout: RoadLayout;
  roadCells: GridCoord[];
  potholes: PotholeCell[];
  plannedRides: PlannedRide[];
  rides: SimulatedRide[];
  settings: SimulationSettings;
  generatedAt: string;
}

export interface SimulationRunSummary {
  runId: number;
  savedAt: string;
  roadCellCount: number;
  potholeCount: number;
  rideCount: number;
  sampleCount: number;
}

export interface RideCsvRow {
  run_id: number | null;
  ride_id: string;
  bike_id: string;
  pickup_x: number;
  pickup_y: number;
  dropoff_x: number;
  dropoff_y: number;
  sample_index: number;
  x: number;
  y: number;
  actual_z: number;
  observed_z: number;
  is_noisy: number;
  is_faulty: number;
}

export interface PotholeCsvRow {
  run_id: number | null;
  x: number;
  y: number;
  depth: number;
}

export interface ReconstructionSettings {
  minSamplesPerCell: number;
  detectionThreshold: number;
  noisySampleWeight: number;
  faultySampleWeight: number;
}

export interface ReconstructedPothole extends PotholeCell {
  sampleCount: number;
  confidence: number;
}

export interface ReconstructionResult {
  reconstructedPotholes: ReconstructedPothole[];
  footprint: GridCoord[];
  similarityScore: number | null;
  comparedCellCount: number;
  meanAbsoluteDifference: number | null;
}

export interface StatusMessage {
  tone: "info" | "success" | "error";
  text: string;
}
