import { join } from "node:path";
import { appDir } from "../core/app-dir.ts";

/** Diagnostics for things only visible in the installed app. */
export function desktopLog(message: string): void {
  console.log(`[desktop] ${message}`);
  try {
    Deno.writeTextFileSync(join(appDir(), "desktop.log"), `${new Date().toISOString()} ${message}\n`, {
      append: true,
    });
  } catch {
    // diagnostics only
  }
}
