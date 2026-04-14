import type { GridCoord, PotholeCsvRow, RideCsvRow } from "../types";

type CsvValue = string | number | boolean | null;

function escapeCsvValue(value: CsvValue): string {
  if (value === null) {
    return "";
  }

  const raw = String(value);

  if (/[",\n]/.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`;
  }

  return raw;
}

export function serializeCsv<Row extends object>(headers: string[], rows: Row[]): string {
  const headerLine = headers.join(",");
  const bodyLines = rows.map(row =>
    headers
      .map(header => escapeCsvValue(((row as Record<string, CsvValue | undefined>)[header] ?? "") as CsvValue))
      .join(","),
  );
  return [headerLine, ...bodyLines].join("\n");
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  // This light-weight parser is enough for exported telemetry files and still
  // handles quoted values safely, which makes ad-hoc CSV edits less brittle.
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }

      continue;
    }

    if (character === "," && !inQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += character;
  }

  values.push(current);
  return values;
}

export function parseCsvRecords(text: string): Array<Record<string, string>> {
  const normalized = text.replace(/^\uFEFF/, "").trim();

  if (!normalized) {
    return [];
  }

  const lines = normalized.split(/\r?\n/).filter(Boolean);

  if (lines.length === 0) {
    return [];
  }

  const headers = parseCsvLine(lines[0]!).map(header => header.trim());

  return lines.slice(1).map(line => {
    const values = parseCsvLine(line);

    return headers.reduce<Record<string, string>>((record, header, index) => {
      record[header] = values[index] ?? "";
      return record;
    }, {});
  });
}

function parseNumber(value: string | undefined, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseRideCsv(text: string): RideCsvRow[] {
  return parseCsvRecords(text).map(record => ({
    run_id: record.run_id ? parseNumber(record.run_id) : null,
    ride_id: record.ride_id ?? "",
    bike_id: record.bike_id ?? "",
    pickup_x: parseNumber(record.pickup_x),
    pickup_y: parseNumber(record.pickup_y),
    dropoff_x: parseNumber(record.dropoff_x),
    dropoff_y: parseNumber(record.dropoff_y),
    sample_index: parseNumber(record.sample_index),
    x: parseNumber(record.x),
    y: parseNumber(record.y),
    actual_z: parseNumber(record.actual_z),
    observed_z: parseNumber(record.observed_z),
    is_noisy: parseNumber(record.is_noisy),
    is_faulty: parseNumber(record.is_faulty),
  }));
}

export function parsePotholeCsv(text: string): PotholeCsvRow[] {
  return parseCsvRecords(text).map(record => ({
    run_id: record.run_id ? parseNumber(record.run_id) : null,
    x: parseNumber(record.x),
    y: parseNumber(record.y),
    depth: parseNumber(record.depth),
  }));
}

export function coordsFromRideRows(rows: RideCsvRow[]): GridCoord[] {
  const seen = new Set<string>();
  const coords: GridCoord[] = [];

  for (const row of rows) {
    const key = `${row.x}:${row.y}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    coords.push({ x: row.x, y: row.y });
  }

  return coords;
}
