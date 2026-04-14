import { Database } from "bun:sqlite";
import { serializeCsv } from "../lib/csv";
import type { PotholeCsvRow, RideCsvRow, SimulationDataset, SimulationRunSummary } from "../types";

const db = new Database("pothole-tracker.sqlite", { create: true });

db.exec(`
  CREATE TABLE IF NOT EXISTS simulation_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    road_layout TEXT NOT NULL,
    grid_size INTEGER NOT NULL DEFAULT 500,
    settings_json TEXT NOT NULL,
    generated_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS road_cells (
    run_id INTEGER NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS potholes (
    run_id INTEGER NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    depth REAL NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rides (
    run_id INTEGER NOT NULL,
    ride_id TEXT NOT NULL,
    bike_id TEXT NOT NULL,
    pickup_x INTEGER NOT NULL,
    pickup_y INTEGER NOT NULL,
    dropoff_x INTEGER NOT NULL,
    dropoff_y INTEGER NOT NULL,
    has_noisy_sensor INTEGER NOT NULL,
    has_faulty_sensor INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ride_samples (
    run_id INTEGER NOT NULL,
    ride_id TEXT NOT NULL,
    sample_index INTEGER NOT NULL,
    x INTEGER NOT NULL,
    y INTEGER NOT NULL,
    actual_z REAL NOT NULL,
    observed_z REAL NOT NULL,
    is_noisy INTEGER NOT NULL,
    is_faulty INTEGER NOT NULL
  );
`);

const simulationRunColumns = db.query("PRAGMA table_info(simulation_runs)").all() as Array<{ name: string }>;

if (!simulationRunColumns.some(column => column.name === "grid_size")) {
  db.exec("ALTER TABLE simulation_runs ADD COLUMN grid_size INTEGER NOT NULL DEFAULT 500;");
}

const insertRunStatement = db.query(`
  INSERT INTO simulation_runs (road_layout, grid_size, settings_json, generated_at)
  VALUES (?, ?, ?, ?)
  RETURNING id, created_at
`);

const insertRoadStatement = db.query("INSERT INTO road_cells (run_id, x, y) VALUES (?, ?, ?)");
const insertPotholeStatement = db.query("INSERT INTO potholes (run_id, x, y, depth) VALUES (?, ?, ?, ?)");
const insertRideStatement = db.query(`
  INSERT INTO rides (
    run_id,
    ride_id,
    bike_id,
    pickup_x,
    pickup_y,
    dropoff_x,
    dropoff_y,
    has_noisy_sensor,
    has_faulty_sensor
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertRideSampleStatement = db.query(`
  INSERT INTO ride_samples (
    run_id,
    ride_id,
    sample_index,
    x,
    y,
    actual_z,
    observed_z,
    is_noisy,
    is_faulty
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function latestRunId(): number | null {
  const row = db.query("SELECT id FROM simulation_runs ORDER BY id DESC LIMIT 1").get() as { id: number } | null;
  return row?.id ?? null;
}

export function clearSimulationData(): void {
  db.exec(`
    DELETE FROM ride_samples;
    DELETE FROM rides;
    DELETE FROM potholes;
    DELETE FROM road_cells;
    DELETE FROM simulation_runs;
  `);
}

export const saveSimulationRun = db.transaction((dataset: SimulationDataset): SimulationRunSummary => {
  const insertedRun = insertRunStatement.get(dataset.roadLayout, dataset.gridSize, JSON.stringify(dataset.settings), dataset.generatedAt) as {
    id: number;
    created_at: string;
  };

  for (const roadCell of dataset.roadCells) {
    insertRoadStatement.run(insertedRun.id, roadCell.x, roadCell.y);
  }

  for (const pothole of dataset.potholes) {
    insertPotholeStatement.run(insertedRun.id, pothole.x, pothole.y, pothole.depth);
  }

  for (const ride of dataset.rides) {
    insertRideStatement.run(
      insertedRun.id,
      ride.rideId,
      ride.bikeId,
      ride.pickup.x,
      ride.pickup.y,
      ride.dropoff.x,
      ride.dropoff.y,
      ride.hasNoisySensor ? 1 : 0,
      ride.hasFaultySensor ? 1 : 0,
    );

    for (const sample of ride.samples) {
      insertRideSampleStatement.run(
        insertedRun.id,
        ride.rideId,
        sample.sampleIndex,
        sample.x,
        sample.y,
        sample.actualZ,
        sample.observedZ,
        sample.isNoisy ? 1 : 0,
        sample.isFaulty ? 1 : 0,
      );
    }
  }

  return {
    runId: insertedRun.id,
    savedAt: insertedRun.created_at,
    roadCellCount: dataset.roadCells.length,
    potholeCount: dataset.potholes.length,
    rideCount: dataset.rides.length,
    sampleCount: dataset.rides.reduce((total, ride) => total + ride.samples.length, 0),
  };
});

export function getLatestRunSummary(): SimulationRunSummary | null {
  const runId = latestRunId();

  if (runId === null) {
    return null;
  }

  return getRunSummary(runId);
}

function getRunSummary(runId: number): SimulationRunSummary | null {
  const row = db
    .query(`
      SELECT
        sr.id AS runId,
        sr.created_at AS savedAt,
        (SELECT COUNT(*) FROM road_cells WHERE run_id = sr.id) AS roadCellCount,
        (SELECT COUNT(*) FROM potholes WHERE run_id = sr.id) AS potholeCount,
        (SELECT COUNT(*) FROM rides WHERE run_id = sr.id) AS rideCount,
        (SELECT COUNT(*) FROM ride_samples WHERE run_id = sr.id) AS sampleCount
      FROM simulation_runs sr
      WHERE sr.id = ?
    `)
    .get(runId) as SimulationRunSummary | null;

  return row;
}

function resolveRunId(runId?: number): number {
  const resolved = runId ?? latestRunId();

  if (resolved === null) {
    throw new Error("No saved simulation run is available.");
  }

  return resolved;
}

export function exportRideCsv(runId?: number): string {
  const resolvedRunId = resolveRunId(runId);
  const rows = db
    .query(`
      SELECT
        rs.run_id,
        rs.ride_id,
        r.bike_id,
        r.pickup_x,
        r.pickup_y,
        r.dropoff_x,
        r.dropoff_y,
        rs.sample_index,
        rs.x,
        rs.y,
        rs.actual_z,
        rs.observed_z,
        rs.is_noisy,
        rs.is_faulty
      FROM ride_samples rs
      JOIN rides r
        ON r.run_id = rs.run_id
       AND r.ride_id = rs.ride_id
      WHERE rs.run_id = ?
      ORDER BY rs.ride_id, rs.sample_index
    `)
    .all(resolvedRunId) as RideCsvRow[];

  return serializeCsv(
    [
      "run_id",
      "ride_id",
      "bike_id",
      "pickup_x",
      "pickup_y",
      "dropoff_x",
      "dropoff_y",
      "sample_index",
      "x",
      "y",
      "actual_z",
      "observed_z",
      "is_noisy",
      "is_faulty",
    ],
    rows,
  );
}

export function exportPotholeCsv(runId?: number): string {
  const resolvedRunId = resolveRunId(runId);
  const rows = db
    .query(`
      SELECT run_id, x, y, depth
      FROM potholes
      WHERE run_id = ?
      ORDER BY ABS(depth) DESC, x, y
    `)
    .all(resolvedRunId) as PotholeCsvRow[];

  return serializeCsv(["run_id", "x", "y", "depth"], rows);
}
