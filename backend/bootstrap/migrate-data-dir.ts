import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { appDir, LEGACY_APP_DIR } from "../core/app-dir.ts";
import { isInstanceAlive } from "./single-instance.ts";

/**
 * Moves what the app saved under its old name (HiveAI). Safe to run on every
 * start, and an interrupted run is finished by the next one.
 *
 * Returns false when the old app is still running, because its files cannot be
 * moved from under it.
 */
export async function migrateLegacyDataDir(home: string): Promise<boolean> {
  const legacy = join(home, LEGACY_APP_DIR);
  const target = appDir(home);

  if (existsSync(legacy)) {
    if (existsSync(target)) {
      console.warn(`[migration] ${target} already exists; leaving ${legacy} untouched.`);
    } else {
      if (await isInstanceAlive(join(legacy, "storage"))) return false;
      renameSync(legacy, target);
      console.log(`[migration] Moved ${legacy} to ${target}`);
    }
  }
  if (!existsSync(target)) return true;

  renameDatabase(join(target, "storage", "memory"));
  rewriteManifestPaths(target, legacy);
  return true;
}

function renameDatabase(dir: string): void {
  if (!existsSync(join(dir, "hiveai.db")) || existsSync(join(dir, "eutaxia.db"))) return;
  // The main file goes last: until it moves, the next start retries the rest.
  for (const suffix of ["-wal", "-shm", "-journal", ""]) {
    const from = join(dir, `hiveai.db${suffix}`);
    if (existsSync(from)) renameSync(from, join(dir, `eutaxia.db${suffix}`));
  }
}

/** Drafts and imported plugins store the absolute path of their folder. */
function rewriteManifestPaths(root: string, legacyRoot: string): void {
  for (const area of ["storage", "tests"]) {
    const base = join(root, area);
    if (!existsSync(base)) continue;

    for (const entry of readdirSync(base, { withFileTypes: true })) {
      const path = join(base, entry.name, "manifest.json");
      if (!entry.isDirectory() || !existsSync(path)) continue;

      let manifest: Record<string, unknown>;
      try {
        manifest = JSON.parse(readFileSync(path, "utf8"));
      } catch (error) {
        console.warn(`[migration] Could not read ${path}:`, error);
        continue;
      }

      let changed = false;
      for (const records of Object.values(manifest)) {
        if (!Array.isArray(records)) continue;
        for (const record of records) {
          if (typeof record?.dir !== "string" || !record.dir.startsWith(legacyRoot + sep)) continue;
          record.dir = root + record.dir.slice(legacyRoot.length);
          changed = true;
        }
      }
      if (!changed) continue;

      writeFileSync(`${path}.tmp`, JSON.stringify(manifest, null, 2));
      renameSync(`${path}.tmp`, path);
    }
  }
}
