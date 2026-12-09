import { existsSync } from "node:fs";
import { join } from "node:path";
import { homeDir } from "./env.ts";

const APP_DIR = ".eutaxia";
/** The folder used while the app was called HiveAI. */
export const LEGACY_APP_DIR = ".hiveai";

export function appDir(home: string = homeDir): string {
  return join(home, APP_DIR);
}

/**
 * For command line tools that may run before the app has moved the old folder:
 * creating the new one early would block that migration.
 */
export function currentAppDir(home: string = homeDir): string {
  const legacy = join(home, LEGACY_APP_DIR);
  return !existsSync(appDir(home)) && existsSync(legacy) ? legacy : appDir(home);
}
