import { useMemo, useState } from "react";
import { DEFAULT_RECONSTRUCTION_SETTINGS } from "../constants";
import { coordsFromRideRows, parsePotholeCsv, parseRideCsv } from "../lib/csv";
import { inferGridSize } from "../lib/grid";
import { reconstructPotholes, scoreMapSimilarity } from "../lib/reconstruction";
import type { PotholeCsvRow, ReconstructionResult, StatusMessage } from "../types";
import { GridCanvas } from "./GridCanvas";
import { ActionButton, EmptyState, MetricCard, NumberField, Panel, StatusBanner } from "./ui";

async function readFileText(file: File | null): Promise<string> {
  return file ? file.text() : "";
}

export function ReconstructionTab() {
  const [rideRows, setRideRows] = useState<ReturnType<typeof parseRideCsv>>([]);
  const [actualPotholes, setActualPotholes] = useState<PotholeCsvRow[]>([]);
  const [result, setResult] = useState<ReconstructionResult | null>(null);
  const [settings, setSettings] = useState(DEFAULT_RECONSTRUCTION_SETTINGS);
  const [status, setStatus] = useState<StatusMessage | null>({
    tone: "info",
    text: "Upload ride telemetry CSV to reconstruct potholes from rider data.",
  });

  const reconstructedPotholes = result?.reconstructedPotholes ?? [];
  const roadCells = useMemo(() => coordsFromRideRows(rideRows), [rideRows]);
  const actualCells = useMemo(() => actualPotholes.map(pothole => ({ x: pothole.x, y: pothole.y, depth: pothole.depth })), [actualPotholes]);
  const inferredGridSize = useMemo(() => inferGridSize([...roadCells, ...actualCells, ...reconstructedPotholes]), [actualCells, reconstructedPotholes, roadCells]);

  const handleRideUpload = async (file: File | null) => {
    try {
      const text = await readFileText(file);
      const rows = parseRideCsv(text);
      setRideRows(rows);
      setResult(null);
      setStatus({ tone: "success", text: `Loaded ${rows.length} ride telemetry rows.` });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not read the ride CSV file.",
      });
    }
  };

  const handleActualUpload = async (file: File | null) => {
    try {
      const text = await readFileText(file);
      const rows = parsePotholeCsv(text);
      setActualPotholes(rows);
      setResult(null);
      setStatus({ tone: "success", text: `Loaded ${rows.length} actual pothole rows.` });
    } catch (error) {
      setStatus({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not read the pothole CSV file.",
      });
    }
  };

  const runReconstruction = () => {
    if (rideRows.length === 0) {
      setStatus({ tone: "error", text: "Upload ride telemetry CSV before running reconstruction." });
      return;
    }

    const reconstructed = reconstructPotholes(rideRows, settings);
    const nextResult = scoreMapSimilarity(rideRows, actualPotholes, reconstructed);
    setResult(nextResult);
    setStatus({
      tone: "success",
      text:
        nextResult.similarityScore === null
          ? `Reconstruction complete with ${reconstructed.length} detected pothole cells.`
          : `Reconstruction complete. Whole-map similarity is ${nextResult.similarityScore.toFixed(2)}%.`,
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      <StatusBanner message={status} />

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Config sidebar */}
        <div className="space-y-4">
          <Panel title="Data inputs" description="Upload CSVs to drive reconstruction.">
            <div className="space-y-3">
              <div className="file-upload border-b border-border pb-3">
                <div className="text-[11px] font-semibold text-card-foreground">
                  Ride telemetry CSV
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  Exported from Simulation tab or compatible feed.
                </div>
                <input
                  className="mt-2 block w-full"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={event => handleRideUpload(event.target.files?.[0] ?? null)}
                />
              </div>

              <div className="file-upload">
                <div className="text-[11px] font-semibold text-card-foreground">
                  Actual pothole CSV
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  Optional ground truth for similarity scoring.
                </div>
                <input
                  className="mt-2 block w-full"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={event => handleActualUpload(event.target.files?.[0] ?? null)}
                />
              </div>
            </div>
          </Panel>

          <Panel title="Algorithm controls" description="Tune noise-aware reconstruction parameters.">
            <div className="space-y-0">
              <NumberField
                label="Minimum samples per cell"
                description="A cell needs repeated evidence before it becomes a pothole candidate."
                min={1}
                max={20}
                step={1}
                value={settings.minSamplesPerCell}
                onChange={event => setSettings(current => ({ ...current, minSamplesPerCell: Number(event.target.value) }))}
              />
              <NumberField
                label="Detection threshold"
                description="Absolute weighted depth needed before a cell is marked as a pothole."
                min={0.1}
                max={3}
                step={0.05}
                value={settings.detectionThreshold}
                onChange={event => setSettings(current => ({ ...current, detectionThreshold: Number(event.target.value) }))}
              />
              <NumberField
                label="Noisy sample weight"
                description="How much confidence to keep when a telemetry row is marked noisy."
                min={0.05}
                max={1}
                step={0.05}
                value={settings.noisySampleWeight}
                onChange={event => setSettings(current => ({ ...current, noisySampleWeight: Number(event.target.value) }))}
              />
              <NumberField
                label="Faulty sample weight"
                description="How aggressively to down-weight rows marked as faulty."
                min={0.01}
                max={1}
                step={0.01}
                value={settings.faultySampleWeight}
                onChange={event => setSettings(current => ({ ...current, faultySampleWeight: Number(event.target.value) }))}
              />
            </div>

            <div className="mt-4">
              <ActionButton variant="primary" onClick={runReconstruction}>
                Run reconstruction
              </ActionButton>
            </div>
          </Panel>

          <Panel title="Algorithm" description="How reconstruction works.">
            <ol className="space-y-2">
              {[
                "Group all ride samples by grid cell.",
                "Down-weight noisy and faulty rows before averaging.",
                "Keep only cells with enough repeated evidence.",
                "Score against actual pothole grid for similarity.",
              ].map((text, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[10px] font-bold text-primary">
                    {i + 1}.
                  </span>
                  <span className="text-[11px] leading-relaxed text-foreground">
                    {text}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        {/* Results area */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-px bg-border xl:grid-cols-4">
            <MetricCard label="Ride rows" value={String(rideRows.length)} hint="Each row is one rider telemetry sample." />
            <MetricCard label="Actual potholes" value={String(actualPotholes.length)} hint="Ground truth is optional for scoring." />
            <MetricCard label="Reconstructed" value={String(reconstructedPotholes.length)} hint="Detected after filtering noisy data." />
            <MetricCard
              label="Similarity"
              value={result?.similarityScore !== null && result?.similarityScore !== undefined ? `${result.similarityScore.toFixed(2)}%` : "N/A"}
              hint="Whole-grid similarity against ground truth."
            />
          </div>

          {rideRows.length === 0 ? (
            <EmptyState
              title="Upload telemetry to start reconstruction"
              body="Once you import a ride CSV, this view will show the observed road footprint, reconstructed potholes, and the optional comparison with actual pothole data."
            />
          ) : (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                <GridCanvas
                  title="Reconstructed potholes"
                  subtitle="Derived from rider telemetry after weighting noisy and faulty samples."
                  gridSize={inferredGridSize}
                  roadCells={roadCells}
                  potholes={reconstructedPotholes}
                />
                <GridCanvas
                  title="Actual potholes"
                  subtitle="Ground-truth file used for the whole-map similarity score."
                  gridSize={inferredGridSize}
                  roadCells={roadCells}
                  potholes={actualCells}
                />
              </div>

              <Panel title="Reconstruction metrics" description="Whole-map scoring uses every compared cell, not only detected pothole cells.">
                <div className="grid grid-cols-2 gap-px bg-border">
                  <MetricCard label="Compared cells" value={String(result?.comparedCellCount ?? 0)} hint="Union of ride footprint, actual potholes, and reconstructed." />
                  <MetricCard
                    label="Mean normalized diff"
                    value={result?.meanAbsoluteDifference !== null && result?.meanAbsoluteDifference !== undefined ? result.meanAbsoluteDifference.toFixed(4) : "N/A"}
                    hint="0 is a perfect match, 1 means completely different."
                  />
                </div>

                <div className="mt-4 space-y-2">
                  {reconstructedPotholes.slice(0, 8).map(pothole => (
                    <div
                      key={`${pothole.x}:${pothole.y}`}
                      className="border-l-2 border-primary rounded-md bg-muted py-2 pl-3"
                    >
                      <div className="font-mono text-[11px] font-semibold text-card-foreground">
                        ({pothole.x}, {pothole.y}) depth {pothole.depth}
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        Samples: {pothole.sampleCount} &middot; confidence: {(pothole.confidence * 100).toFixed(0)}%
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
