// Pure helpers for `pnpm backup` (scripts/backup.mjs). No I/O here, so they are unit tested.

/** Fixed names inside each backup folder (the folder carries the date, environment and commit). */
export const BACKUP_FILE = "backup.zip";
export const MANIFEST_FILE = "manifest.json";

const pad = (n) => String(n).padStart(2, "0");

/** "2026-12-22_23-40" in the machine's local time. */
export function timestampForName(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

/** Local ISO-like time with offset, e.g. "2026-12-22T23:40:05+03:00". */
export function localIso(date) {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const abs = Math.abs(offset);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Backup base name without extension: date_time_environment_commit. */
export function backupBaseName({ date, environment, commit }) {
  return `${timestampForName(date)}_${environment}_${commit || "nogit"}`;
}

/** First base name (base, base-2, base-3…) for which `exists(name)` is false. Never reuses a name. */
export function uniqueBaseName(base, exists) {
  let name = base;
  for (let i = 2; exists(name); i++) name = `${base}-${i}`;
  return name;
}

export function humanSize(bytes) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}

/**
 * Counts from the entry names of a Convex export ZIP and a way to count lines.
 * Tables are `<table>/documents.jsonl`; stored files are under `_storage/`
 * (their `<id>.<ext>` files, not the `_storage/documents.jsonl` metadata).
 * `lineCounts` maps a documents.jsonl entry name to its number of records.
 */
export function summarizeExport(entryNames, lineCounts) {
  const tables = {};
  for (const name of entryNames) {
    const match = /^([^/]+)\/documents\.jsonl$/.exec(name);
    if (!match || match[1].startsWith("_")) continue; // _storage, _tables: Convex system entries
    tables[match[1]] = lineCounts[name] ?? 0;
  }
  const storageFiles = entryNames.filter(
    (n) => n.startsWith("_storage/") && !n.endsWith("/") && n !== "_storage/documents.jsonl",
  ).length;
  const sorted = Object.fromEntries(Object.entries(tables).sort(([a], [b]) => a.localeCompare(b)));
  return {
    tables: sorted,
    tableCount: Object.keys(sorted).length,
    totalRecords: Object.values(sorted).reduce((a, b) => a + b, 0),
    storageFiles,
  };
}

export function buildManifest({ date, environment, deployment, branch, commit, dirty, folder, sizeBytes, counts }) {
  return {
    createdAt: date.toISOString(),
    createdAtLocal: localIso(date),
    environment,
    deployment: deployment ?? null,
    gitBranch: branch ?? null,
    gitCommit: commit ?? null,
    gitDirty: Boolean(dirty),
    folder,
    file: BACKUP_FILE,
    sizeBytes,
    size: humanSize(sizeBytes),
    includesFileStorage: true,
    tableCount: counts ? counts.tableCount : null,
    totalRecords: counts ? counts.totalRecords : null,
    storageFiles: counts ? counts.storageFiles : null,
    tables: counts ? counts.tables : null,
  };
}

/** Parses the CLI arguments. Returns { environment, yes, help } or { error }. */
export function parseArgs(argv) {
  const out = { environment: "prod", yes: false, help: false };
  for (const arg of argv) {
    if (arg === "--dev") out.environment = "dev";
    else if (arg === "--prod") out.environment = "prod";
    else if (arg === "--yes" || arg === "-y") out.yes = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
    else return { error: `Unknown option: ${arg}` };
  }
  return out;
}

/** Dev deployment name from the `.env.local` text ("dev:cheery-manatee-617 # …"). */
export function devDeploymentFromEnv(text) {
  const match = /^CONVEX_DEPLOYMENT=\s*(?:\w+:)?([a-z0-9-]+)/m.exec(text ?? "");
  return match ? match[1] : null;
}

/** Best-effort deployment name from the Convex CLI output (dashboard link or ".convex.cloud" URL). */
export function deploymentFromOutput(text) {
  const match =
    /dashboard\.convex\.dev\/d\/([a-z0-9-]+)/.exec(text ?? "") ?? /https:\/\/([a-z0-9-]+)\.convex\.(?:cloud|site)/.exec(text ?? "");
  return match ? match[1] : null;
}

/** Major version of a "v22.24.0" / "22.24.0" string. */
export function nodeMajor(version) {
  return Number.parseInt(String(version).replace(/^v/, ""), 10);
}
