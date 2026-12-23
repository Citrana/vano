#!/usr/bin/env node
// `pnpm backup` — full Convex export (database + file storage) kept forever in
// ~/Documents/personal projects/vano-backup-history/<one folder per backup>/. See docs/backup.md.
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  BACKUP_FILE,
  MANIFEST_FILE,
  backupBaseName,
  buildManifest,
  deploymentFromOutput,
  devDeploymentFromEnv,
  humanSize,
  nodeMajor,
  parseArgs,
  summarizeExport,
  uniqueBaseName,
} from "./backup-lib.mjs";

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BACKUP_DIR = join(homedir(), "Documents", "personal projects", "vano-backup-history");
const MIN_NODE = 22;

const USAGE = `Usage: pnpm backup [--dev] [--yes]

  (no flag)  back up the PRODUCTION deployment (asks for confirmation)
  --dev      back up the dev deployment instead
  --yes, -y  skip the confirmation question
  --help     show this text

Saved in: ${BACKUP_DIR}`;

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

/** PATH that starts with a Node >= 22 (the Convex CLI needs it), or fails with a clear message. */
function convexEnv() {
  if (nodeMajor(process.version) >= MIN_NODE) return process.env;
  const dir = join(homedir(), ".nvm", "versions", "node");
  const best = existsSync(dir)
    ? readdirSync(dir)
        .filter((v) => nodeMajor(v) >= MIN_NODE)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]
    : undefined;
  if (!best) fail(`The Convex CLI needs Node ${MIN_NODE}+ (this is ${process.version}). Run: nvm install ${MIN_NODE}`);
  console.log(`ℹ Node ${process.version} is too old for Convex: using ${best} from nvm.`);
  return { ...process.env, PATH: `${join(dir, best, "bin")}:${process.env.PATH}` };
}

async function git(args) {
  try {
    return (await run("git", args, { cwd: ROOT })).stdout.trim();
  } catch {
    return null;
  }
}

async function confirm(question) {
  if (!process.stdin.isTTY) fail("Confirmation needs a terminal. Use --yes to skip it.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim().toLowerCase() === "yes";
}

/** Runs the Convex export, showing its output live and keeping a copy to read the deployment name. */
function exportTo(file, environment, env) {
  const args = ["convex", "export", "--include-file-storage", "--path", file];
  if (environment === "prod") args.push("--prod");
  return new Promise((resolve) => {
    let output = "";
    const child = spawn("npx", args, { cwd: ROOT, env, stdio: ["inherit", "pipe", "pipe"] });
    for (const [stream, sink] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on("data", (chunk) => {
        output += chunk;
        sink.write(chunk);
      });
    }
    child.on("error", (error) => resolve({ ok: false, output: String(error) }));
    child.on("close", (code) => resolve({ ok: code === 0, output }));
  });
}

/** Table / record / stored-file counts read from the ZIP with the system `unzip`; null if unavailable. */
async function countZip(file) {
  try {
    const listing = (await run("unzip", ["-Z1", file], { maxBuffer: 64 * 1024 * 1024 })).stdout;
    const names = listing.split("\n").filter(Boolean);
    const lineCounts = {};
    for (const name of names.filter((n) => /^[^/]+\/documents\.jsonl$/.test(n))) {
      const data = await new Promise((resolve, reject) => {
        const child = spawn("unzip", ["-p", file, name]);
        let lines = 0;
        let last = 0;
        child.stdout.on("data", (chunk) => {
          for (const byte of chunk) if (byte === 10) lines++;
          last = chunk[chunk.length - 1];
        });
        child.on("error", reject);
        child.on("close", () => resolve({ lines, last }));
      });
      // A final line without a trailing newline still counts.
      lineCounts[name] = data.lines + (data.last !== 10 && data.last !== 0 ? 1 : 0);
    }
    return summarizeExport(names, lineCounts);
  } catch {
    return null;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) {
    console.error(`${args.error}\n\n${USAGE}`);
    process.exit(1);
  }
  if (args.help) return console.log(USAGE);
  const { environment } = args;

  const env = convexEnv();
  const branch = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
  const commit = await git(["rev-parse", "--short", "HEAD"]);
  const dirty = Boolean(await git(["status", "--porcelain"]));
  let deployment = null;
  if (environment === "dev") {
    deployment = devDeploymentFromEnv(existsSync(join(ROOT, ".env.local")) ? readFileSync(join(ROOT, ".env.local"), "utf8") : "");
  }

  console.log(`\nBackup target: ${environment === "prod" ? "PRODUCTION" : "dev"}${deployment ? ` (${deployment})` : ""}`);
  console.log(`Git: ${branch ?? "?"} @ ${commit ?? "?"}${dirty ? " (uncommitted changes)" : ""}`);
  console.log(`Saving in: ${BACKUP_DIR}\n`);

  if (environment === "prod" && !args.yes) {
    if (!(await confirm("Back up the PRODUCTION deployment (database + file storage)? Type \"yes\" to continue: "))) {
      return console.log("Cancelled. Nothing was exported.");
    }
  }

  mkdirSync(BACKUP_DIR, { recursive: true });
  const date = new Date();
  const folderName = uniqueBaseName(backupBaseName({ date, environment, commit }), (name) => existsSync(join(BACKUP_DIR, name)));
  const folder = join(BACKUP_DIR, folderName);
  mkdirSync(folder); // not recursive: fails rather than reuse an existing backup folder
  const zip = join(folder, BACKUP_FILE);
  const partial = `${zip}.partial`;
  const manifestPath = join(folder, MANIFEST_FILE);

  console.log("Exporting (this can take a while)…\n");
  const result = await exportTo(partial, environment, env);
  if (!result.ok || !existsSync(partial)) {
    rmSync(partial, { force: true }); // only our own unfinished file
    try {
      rmdirSync(folder); // and the folder we just made, only if it is empty
    } catch {}
    fail("The export failed, so no backup was saved. See the Convex output above.");
  }
  renameSync(partial, zip);

  deployment ??= deploymentFromOutput(result.output);
  const sizeBytes = statSync(zip).size;
  const counts = await countZip(zip);
  const manifest = buildManifest({ date, environment, deployment, branch, commit, dirty, folder: folderName, sizeBytes, counts });
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  console.log(`\n✔ Backup saved`);
  console.log(`  Folder      ${folder}`);
  console.log(`  Backup      ${BACKUP_FILE}`);
  console.log(`  Manifest    ${MANIFEST_FILE}`);
  console.log(`  Size        ${humanSize(sizeBytes)}`);
  console.log(`  Environment ${environment}${deployment ? ` (${deployment})` : ""}`);
  console.log(`  Git         ${branch ?? "?"} @ ${commit ?? "?"}${dirty ? " (uncommitted changes)" : ""}`);
  console.log(
    counts
      ? `  Data        ${counts.totalRecords} records in ${counts.tableCount} tables, ${counts.storageFiles} stored files`
      : `  Data        counts unavailable (the system "unzip" could not read the file)`,
  );
  console.log(`\nRestore: npx convex import --replace-all "${zip}"${environment === "prod" ? " --prod" : ""}`);
  console.log(`See docs/backup.md before restoring.\n`);
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
