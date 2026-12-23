import { describe, expect, it } from "vitest";
import {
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

describe("backup naming", () => {
  it("builds date_time_env_commit in local time", () => {
    const date = new Date(2026, 11, 22, 23, 40, 5);
    expect(backupBaseName({ date, environment: "prod", commit: "ab12cd3" })).toBe("2026-12-22_23-40_prod_ab12cd3");
  });
  it("falls back when there is no git commit", () => {
    expect(backupBaseName({ date: new Date(2026, 0, 2, 3, 4), environment: "dev", commit: null })).toBe("2026-01-02_03-04_dev_nogit");
  });
  it("never reuses an existing name", () => {
    const taken = new Set(["a", "a-2"]);
    expect(uniqueBaseName("a", (n: string) => taken.has(n))).toBe("a-3");
    expect(uniqueBaseName("b", (n: string) => taken.has(n))).toBe("b");
  });
});

describe("summarizeExport", () => {
  it("counts tables, records and stored files", () => {
    const names = ["_tables/documents.jsonl", "shops/documents.jsonl", "users/documents.jsonl", "_storage/documents.jsonl", "_storage/abc.png", "_storage/def.jpg", "shops/generated_schema.jsonl"];
    const s = summarizeExport(names, { "shops/documents.jsonl": 3, "users/documents.jsonl": 5, "_storage/documents.jsonl": 2 });
    expect(s).toEqual({ tables: { shops: 3, users: 5 }, tableCount: 2, totalRecords: 8, storageFiles: 2 });
  });
});

describe("manifest", () => {
  it("has the fields the docs promise, with null counts when unavailable", () => {
    const m = buildManifest({ date: new Date(0), environment: "dev", deployment: "x-1", branch: "main", commit: "abc", dirty: false, folder: "2026-01-01_00-00_dev_abc", sizeBytes: 2048, counts: null });
    expect(m).toMatchObject({ environment: "dev", deployment: "x-1", gitBranch: "main", gitCommit: "abc", folder: "2026-01-01_00-00_dev_abc", file: "backup.zip", sizeBytes: 2048, size: "2.0 KB", totalRecords: null });
  });
});

describe("helpers", () => {
  it("parses arguments", () => {
    expect(parseArgs([])).toMatchObject({ environment: "prod", yes: false });
    expect(parseArgs(["--dev", "-y"])).toMatchObject({ environment: "dev", yes: true });
    expect(parseArgs(["--nope"])).toEqual({ error: "Unknown option: --nope" });
  });
  it("formats sizes", () => {
    expect(humanSize(500)).toBe("500 B");
    expect(humanSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });
  it("reads deployment names", () => {
    expect(devDeploymentFromEnv("CONVEX_DEPLOYMENT=dev:cheery-manatee-617 # team")).toBe("cheery-manatee-617");
    expect(deploymentFromOutput("see https://happy-otter-1.convex.cloud/x")).toBe("happy-otter-1");
    expect(deploymentFromOutput("↗ https://dashboard.convex.dev/d/calm-fox-9/settings/snapshots")).toBe("calm-fox-9");
    expect(deploymentFromOutput("nothing")).toBeNull();
  });
  it("reads node majors", () => {
    expect(nodeMajor("v22.24.0")).toBe(22);
  });
});
