import { useEffect, useMemo, useState } from "react";
import { DEFAULT_GRID_SIZE, DEFAULT_SIMULATION_SETTINGS, MAX_GRID_SIZE, MIN_GRID_SIZE } from "../constants";
import { buildRoadNetwork, clampGridSize, generateRandomPotholes } from "../lib/grid";
import { createPlannedRides, runRideSimulation } from "../lib/simulation";
import type { GridCoord, RoadLayout, SimulationDataset, SimulationRunSummary, StatusMessage } from "../types";
import { ActionButton, MetricCard, Panel, RangeField, StatusBanner } from "./ui";
import { GridCanvas } from "./GridCanvas";

const BUTTON_GUIDE = [
  ["Build road network", "Generates one connected city-style road network with straight segments, intersections, and turning connectors."],
  ["Clear roads", "Removes roads, potholes, planned rides, playback traces, and the current save/export state."],
  ["Generate random potholes", "Drops random potholes on road cells only, with depths from -3 to 3."],
  ["Clear potholes", "Leaves the roads in place but removes all ground-truth pothole values."],
  ["Generate pickup/drop-off pairs", "Creates random ride requests on valid road cells and previews their planned routes."],
  ["Run simulation", "Generates ride telemetry, applies pothole avoidance, and injects noisy or faulty sensor readings."],
  ["Clear rides", "Clears planned pickups, simulated rides, and playback so you can start a new run."],
  ["Save simulation data", "Persists the current roads, potholes, rides, and samples to Bun SQLite."],
  ["Export ride CSV", "Downloads the saved ride telemetry for later reconstruction."],
  ["Export pothole CSV", "Downloads the saved ground-truth pothole map."],
  ["Reset simulation", "Clears the UI and wipes stored simulation data from SQLite."],
];

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

async function downloadFile(url: string, fileName: string): Promise<void> {
  const response = await fetch(url);

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Download failed.");
  }

  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(href);
}

export function SimulationTab() {
  const [roadLayout, setRoadLayout] = useState<RoadLayout>("none");
  const [gridSize, setGridSize] = useState(DEFAULT_GRID_SIZE);
  const [roadCells, setRoadCells] = useState<GridCoord[]>([]);
  const [potholes, setPotholes] = useState<SimulationDataset["potholes"]>([]);
  const [plannedRides, setPlannedRides] = useState<SimulationDataset["plannedRides"]>([]);
  const [rides, setRides] = useState<SimulationDataset["rides"]>([]);
  const [settings, setSettings] = useState(DEFAULT_SIMULATION_SETTINGS);
  const [playbackStep, setPlaybackStep] = useState(0);
  const [savedRun, setSavedRun] = useState<SimulationRunSummary | null>(null);
  const [status, setStatus] = useState<StatusMessage | null>({
    tone: "info",
    text: "Build a road network first, then generate potholes and rides.",
  });

  const sampleCount = useMemo(() => rides.reduce((total, ride) => total + ride.samples.length, 0), [rides]);
  const maxPlaybackStep = useMemo(() => rides.reduce((max, ride) => Math.max(max, ride.samples.length - 1), 0), [rides]);

  useEffect(() => {
    if (rides.length === 0) {
      setPlaybackStep(0);
      return;
    }

    const intervalMs = Math.max(65, 1000 / Math.max(settings.playbackSpeed, 1));
    const timer = window.setInterval(() => {
      setPlaybackStep(current => (current >= maxPlaybackStep ? 0 : current + 1));
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [maxPlaybackStep, rides.length, settings.playbackSpeed]);

  const buildNetwork = () => {
    const nextRoads = buildRoadNetwork(gridSize);
    setRoadLayout("network");
    setRoadCells(nextRoads);
    setPotholes([]);
    setPlannedRides([]);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({
      tone: "success",
      text: `Connected road network generated on a ${gridSize}x${gridSize} grid. Generate potholes or pickup/drop-off pairs next.`,
    });
  };

  const handleGridSizeChange = (nextValue: number) => {
    const nextGridSize = clampGridSize(nextValue);
    setGridSize(nextGridSize);
    setRoadLayout("none");
    setRoadCells([]);
    setPotholes([]);
    setPlannedRides([]);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({
      tone: "info",
      text: `Grid size set to ${nextGridSize}x${nextGridSize}. Build a new road network to regenerate the map.`,
    });
  };

  const clearRoads = () => {
    setRoadLayout("none");
    setRoadCells([]);
    setPotholes([]);
    setPlannedRides([]);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({ tone: "info", text: "Road network cleared." });
  };

  const handleGeneratePotholes = () => {
    if (roadCells.length === 0) {
      setStatus({ tone: "error", text: "Build a road network before generating potholes." });
      return;
    }

    setPotholes(generateRandomPotholes(roadCells, settings.potholeCount));
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({ tone: "success", text: "Random potholes placed on valid road cells." });
  };

  const clearPotholes = () => {
    setPotholes([]);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({ tone: "info", text: "Potholes cleared. Re-run the simulation to regenerate telemetry." });
  };

  const handleGeneratePickupDropoffs = () => {
    if (roadCells.length === 0) {
      setStatus({ tone: "error", text: "Build a road network before generating pickup and drop-off pairs." });
      return;
    }

    const nextPlannedRides = createPlannedRides(roadCells, settings.bikeCount, gridSize);
    setPlannedRides(nextPlannedRides);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({ tone: "success", text: `${nextPlannedRides.length} ride requests generated.` });
  };

  const handleRunSimulation = () => {
    if (roadCells.length === 0) {
      setStatus({ tone: "error", text: "Build a road network before running the simulation." });
      return;
    }

    const nextPlans = plannedRides.length > 0 ? plannedRides : createPlannedRides(roadCells, settings.bikeCount, gridSize);

    if (nextPlans.length === 0) {
      setStatus({ tone: "error", text: "No ride routes could be created on the current road network." });
      return;
    }

    const nextRides = runRideSimulation(nextPlans, potholes, roadCells, settings);
    setPlannedRides(nextPlans);
    setRides(nextRides);
    setSavedRun(null);
    setPlaybackStep(0);
    const generatedSampleCount = nextRides.reduce((total, ride) => total + ride.samples.length, 0);
    setStatus({
      tone: "success",
      text: `Simulation complete for ${nextRides.length} rides with ${generatedSampleCount} telemetry samples.`,
    });
  };

  const clearRides = () => {
    setPlannedRides([]);
    setRides([]);
    setSavedRun(null);
    setPlaybackStep(0);
    setStatus({ tone: "info", text: "Ride requests and playback traces cleared." });
  };

  const saveSimulation = async () => {
    if (roadCells.length === 0) {
      setStatus({ tone: "error", text: "There is no simulation data to save yet." });
      return;
    }

    const dataset: SimulationDataset = {
      gridSize,
      roadLayout,
      roadCells,
      potholes,
      plannedRides,
      rides,
      settings,
      generatedAt: new Date().toISOString(),
    };

    try {
      const response = await fetch("/api/simulation/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dataset),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Could not save the simulation.");
      }

      const summary = (await response.json()) as SimulationRunSummary;
      setSavedRun(summary);
      setStatus({
        tone: "success",
        text: `Saved run #${summary.runId} with ${summary.rideCount} rides and ${summary.sampleCount} samples.`,
      });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not save the simulation.",
      });
    }
  };

  const exportCsv = async (kind: "rides" | "potholes") => {
    if (!savedRun) {
      setStatus({ tone: "error", text: "Save the simulation to SQLite before exporting CSV files." });
      return;
    }

    try {
      await downloadFile(`/api/export/${kind}.csv?runId=${savedRun.runId}`, `run-${savedRun.runId}-${kind}.csv`);
      setStatus({ tone: "success", text: `${kind === "rides" ? "Ride" : "Pothole"} CSV downloaded.` });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "CSV export failed.",
      });
    }
  };

  const resetSimulation = async () => {
    try {
      const response = await fetch("/api/simulation/clear", { method: "DELETE" });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || "Could not reset the stored simulation data.");
      }

      clearRoads();
      setStatus({ tone: "success", text: "Simulation reset in the UI and SQLite." });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not reset the simulation.",
      });
    }
  };

  return (
    <div className="animate-fade-in space-y-5">
      <StatusBanner message={status} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(280px,1fr)]">
        {/* Main: Canvas + metrics + legend */}
        <div className="space-y-0">
          <GridCanvas
            title="Simulation grid"
            subtitle={`${gridSize}\u00d7${gridSize} city map \u2014 road network, potholes, planned routes, and live bike playback`}
            gridSize={gridSize}
            roadCells={roadCells}
            potholes={potholes}
            plannedRides={rides.length === 0 ? plannedRides : []}
            rides={rides}
            playbackStep={playbackStep}
          />

          <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-5">
            <MetricCard label="Grid" value={`${gridSize}\u00d7${gridSize}`} hint="Map dimensions" />
            <MetricCard label="Network" value={roadLayout === "none" ? "\u2014" : "Connected"} hint="Road status" />
            <MetricCard label="Potholes" value={String(potholes.length)} hint="Ground truth count" />
            <MetricCard label="Rides" value={String(plannedRides.length)} hint="Planned routes" />
            <MetricCard label="Samples" value={String(sampleCount)} hint="Telemetry points" />
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-b-lg border border-t-0 border-border bg-card px-5 py-3 shadow-sm">
            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Legend</span>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#1e293b' }} />
              <span className="text-[10px] text-foreground">Road cell</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#fde047' }} />
              <span className="text-[10px] text-foreground">Bike / trail</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="flex gap-0.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#7f1d1d' }} />
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#ef4444' }} />
              </span>
              <span className="text-[10px] text-foreground">Troughs (-3 to -1)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="flex gap-0.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#86efac' }} />
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: '#166534' }} />
              </span>
              <span className="text-[10px] text-foreground">Crests (+1 to +3)</span>
            </div>
          </div>
        </div>

        {/* Sidebar: Controls */}
        <div className="space-y-4">
          <Panel title="Parameters" description="Tune grid, rides, sensor noise, and playback.">
            <div className="space-y-0">
              <RangeField
                label="Grid size"
                description="Controls the square city map size used for generation and playback."
                min={MIN_GRID_SIZE}
                max={MAX_GRID_SIZE}
                step={10}
                value={gridSize}
                onChange={event => handleGridSizeChange(Number(event.target.value))}
                formatValue={value => `${value} x ${value}`}
              />
              <RangeField
                label="Bike count"
                description="How many simulated rides to generate."
                min={1}
                max={80}
                step={1}
                value={settings.bikeCount}
                onChange={event => setSettings(current => ({ ...current, bikeCount: Number(event.target.value) }))}
              />
              <RangeField
                label="Pothole count"
                description="How many ground-truth potholes to place on road cells."
                min={0}
                max={120}
                step={1}
                value={settings.potholeCount}
                onChange={event => setSettings(current => ({ ...current, potholeCount: Number(event.target.value) }))}
              />
              <RangeField
                label="Sensor noise rate"
                description="Share of bikes that report noisy depth values."
                min={0}
                max={1}
                step={0.01}
                value={settings.sensorNoiseRate}
                onChange={event => setSettings(current => ({ ...current, sensorNoiseRate: Number(event.target.value) }))}
                formatValue={formatPercent}
              />
              <RangeField
                label="Noise magnitude"
                description="How strongly noisy bikes perturb accelerometer values."
                min={0}
                max={3}
                step={0.05}
                value={settings.noiseMagnitude}
                onChange={event => setSettings(current => ({ ...current, noiseMagnitude: Number(event.target.value) }))}
              />
              <RangeField
                label="Faulty sensor rate"
                description="Share of bikes that emit false or inverted samples."
                min={0}
                max={1}
                step={0.01}
                value={settings.faultySensorRate}
                onChange={event => setSettings(current => ({ ...current, faultySensorRate: Number(event.target.value) }))}
                formatValue={formatPercent}
              />
              <RangeField
                label="Pothole avoidance"
                description="0 = never avoid, 1 = strongly shift within the same 4-cell road."
                min={0}
                max={1}
                step={0.01}
                value={settings.avoidanceLevel}
                onChange={event => setSettings(current => ({ ...current, avoidanceLevel: Number(event.target.value) }))}
              />
              <RangeField
                label="Playback speed"
                description="Controls how quickly bike playback loops on the grid."
                min={1}
                max={60}
                step={1}
                value={settings.playbackSpeed}
                onChange={event => setSettings(current => ({ ...current, playbackSpeed: Number(event.target.value) }))}
              />
            </div>
          </Panel>

          <Panel title="Workflow" description="Step through the simulation pipeline.">
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                  1 &middot; Build
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <ActionButton variant="primary" onClick={buildNetwork}>Build road network</ActionButton>
                  <ActionButton variant="destructive" onClick={clearRoads}>Clear roads</ActionButton>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                  2 &middot; Populate
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <ActionButton onClick={handleGeneratePotholes}>Generate potholes</ActionButton>
                  <ActionButton variant="destructive" onClick={clearPotholes}>Clear potholes</ActionButton>
                  <ActionButton onClick={handleGeneratePickupDropoffs}>Generate pairs</ActionButton>
                  <ActionButton variant="destructive" onClick={clearRides}>Clear rides</ActionButton>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                  3 &middot; Simulate
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  <ActionButton variant="primary" onClick={handleRunSimulation}>Run simulation</ActionButton>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                  4 &middot; Export
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <ActionButton onClick={saveSimulation}>Save data</ActionButton>
                  <ActionButton disabled={!savedRun} onClick={() => exportCsv("rides")}>Export rides</ActionButton>
                  <ActionButton disabled={!savedRun} onClick={() => exportCsv("potholes")}>Export potholes</ActionButton>
                  <ActionButton variant="danger" onClick={resetSimulation}>Reset all</ActionButton>
                </div>
              </div>
            </div>
          </Panel>

          <Panel title="Latest run" description="CSV export uses saved run data.">
            {savedRun ? (
              <div className="grid grid-cols-2 gap-px bg-border">
                <MetricCard label="Run" value={`#${savedRun.runId}`} />
                <MetricCard label="Time" value={new Date(savedRun.savedAt).toLocaleTimeString()} />
                <MetricCard label="Rides" value={String(savedRun.rideCount)} />
                <MetricCard label="Samples" value={String(savedRun.sampleCount)} />
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                No saved run. Save a simulation to enable CSV export.
              </p>
            )}
          </Panel>
        </div>
      </div>

      {/* Command reference */}
      <Panel title="Command reference" description="What each action does.">
        <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-3">
          {BUTTON_GUIDE.map(([label, description]) => (
            <div key={label} className="bg-card px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-primary">
                {label}
              </div>
              <div className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                {description}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
