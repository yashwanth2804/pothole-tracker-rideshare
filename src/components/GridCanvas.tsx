import { useEffect, useMemo, useRef } from "react";
import { GRID_CANVAS_SIZE, POTHOLE_COLORS } from "../constants";
import type { GridCoord, PlannedRide, PotholeCell, SimulatedRide } from "../types";
import { coordKey, inferGridSize } from "../lib/grid";

function drawGrid(ctx: CanvasRenderingContext2D, gridSize: number, cellSize: number, drawSize: number) {
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1;

  for (let index = 0; index <= gridSize; index += 1) {
    const offset = index * cellSize + 0.5;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, drawSize);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, offset);
    ctx.lineTo(drawSize, offset);
    ctx.stroke();
  }
}

function fillCell(ctx: CanvasRenderingContext2D, coord: GridCoord, color: string, cellSize: number, inset = 0) {
  ctx.fillStyle = color;
  ctx.fillRect(coord.x * cellSize + inset, coord.y * cellSize + inset, cellSize - inset * 2, cellSize - inset * 2);
}

function drawCircle(ctx: CanvasRenderingContext2D, coord: GridCoord, radius: number, color: string, cellSize: number) {
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(coord.x * cellSize + cellSize / 2, coord.y * cellSize + cellSize / 2, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function GridCanvas({
  title,
  subtitle,
  roadCells,
  potholes,
  plannedRides = [],
  rides = [],
  playbackStep = 0,
  gridSize,
}: {
  title: string;
  subtitle: string;
  roadCells: GridCoord[];
  potholes: PotholeCell[];
  plannedRides?: PlannedRide[];
  rides?: SimulatedRide[];
  playbackStep?: number;
  gridSize?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectiveGridSize = inferGridSize(
    [
      ...roadCells,
      ...potholes,
      ...plannedRides.flatMap(ride => [ride.pickup, ride.dropoff, ...ride.path]),
      ...rides.flatMap(ride => [ride.pickup, ride.dropoff, ...ride.samples]),
    ],
    gridSize,
  );
  const drawSize = useMemo(() => {
    const integerScale = Math.max(1, Math.floor(GRID_CANVAS_SIZE / effectiveGridSize));

    // Using an integer scale keeps every visual block the same width. Without
    // this, sizes like 60 would use 16.666... pixels per cell and create the
    // fake 1-2-1 road widths visible in the screenshot.
    return effectiveGridSize * integerScale;
  }, [effectiveGridSize]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    const cellSize = drawSize / effectiveGridSize;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, drawSize, drawSize);
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, drawSize, drawSize);

    drawGrid(ctx, effectiveGridSize, cellSize, drawSize);

    for (const roadCell of roadCells) {
      fillCell(ctx, roadCell, "#1e293b", cellSize);
    }

    for (const pothole of potholes) {
      const roundedDepth = Math.round(pothole.depth);
      fillCell(ctx, pothole, POTHOLE_COLORS[roundedDepth] ?? "#0f172a", cellSize, 0.15);
    }

    // Canvas keeps the board responsive even when the user pushes the grid size
    // toward 500, where a DOM cell per block would be too heavy.
    for (const ride of plannedRides) {
      for (const point of ride.path) {
        fillCell(ctx, point, "rgba(56, 189, 248, 0.22)", cellSize, 0.3);
      }

      drawCircle(ctx, ride.pickup, 2.6, "#67e8f9", cellSize);
      drawCircle(ctx, ride.dropoff, 2.6, "#f9a8d4", cellSize);
    }

    for (const ride of rides) {
      const activeSamples = ride.samples.slice(0, playbackStep + 1);

      for (const sample of activeSamples) {
        fillCell(ctx, sample, "rgba(250, 204, 21, 0.26)", cellSize, 0.25);
      }

      const currentSample = ride.samples[Math.min(playbackStep, ride.samples.length - 1)];

      if (currentSample) {
        drawCircle(ctx, currentSample, 3.2, "#fde047", cellSize);
      }
    }
  }, [drawSize, effectiveGridSize, plannedRides, playbackStep, potholes, rides, roadCells]);

  const potholeLookup = new Set(potholes.map(coordKey));
  const roadCoverage = roadCells.length ? ((roadCells.length / (effectiveGridSize * effectiveGridSize)) * 100).toFixed(2) : "0.00";

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h3 className="font-display  font-semibold text-card-foreground">
            {title}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-4">
          {[
            [`${effectiveGridSize}\u00d7${effectiveGridSize}`, 'Grid'],
            [String(roadCells.length), 'Roads'],
            [String(potholeLookup.size), 'Potholes'],
            [`${roadCoverage}%`, 'Coverage'],
          ].map(([val, label]) => (
            <div key={label} className="text-center">
              <div className="font-mono text-[11px] font-bold text-brass">{val}</div>
              <div className="text-[8px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={drawSize}
        height={drawSize}
        className="block aspect-square w-full"
        style={{ imageRendering: "pixelated" }}
      />
    </div>
  );
}
