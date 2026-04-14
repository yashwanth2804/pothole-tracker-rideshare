import { serve } from "bun";
import index from "./index.html";
import { clearSimulationData, exportPotholeCsv, exportRideCsv, getLatestRunSummary, saveSimulationRun } from "./server/database";
import type { SimulationDataset } from "./types";

function csvResponse(body: string, fileName: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}

function parseRunId(url: URL): number | undefined {
  const rawValue = url.searchParams.get("runId");

  if (!rawValue) {
    return undefined;
  }

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const requestedPort = Number(process.env.PORT ?? 3000);

const server = serve({
  port: Number.isFinite(requestedPort) ? requestedPort : 3000,
  routes: {
    "/api/simulation/latest": {
      GET() {
        return Response.json(getLatestRunSummary());
      },
    },

    "/api/simulation/save": {
      async POST(req) {
        const dataset = (await req.json()) as SimulationDataset;
        return Response.json(saveSimulationRun(dataset));
      },
    },

    "/api/simulation/clear": {
      DELETE() {
        clearSimulationData();
        return Response.json({ ok: true });
      },
    },

    "/api/export/rides.csv": {
      GET(req) {
        const runId = parseRunId(new URL(req.url));

        try {
          return csvResponse(exportRideCsv(runId), `${runId ? `run-${runId}` : "latest-run"}-rides.csv`);
        } catch (error) {
          return new Response(error instanceof Error ? error.message : "Could not export ride CSV.", { status: 404 });
        }
      },
    },

    "/api/export/potholes.csv": {
      GET(req) {
        const runId = parseRunId(new URL(req.url));

        try {
          return csvResponse(exportPotholeCsv(runId), `${runId ? `run-${runId}` : "latest-run"}-potholes.csv`);
        } catch (error) {
          return new Response(error instanceof Error ? error.message : "Could not export pothole CSV.", { status: 404 });
        }
      },
    },

    // Serve the SPA shell for all non-API requests.
    "/*": index,
  },

  development: process.env.NODE_ENV !== "production" && {
    hmr: true,
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
