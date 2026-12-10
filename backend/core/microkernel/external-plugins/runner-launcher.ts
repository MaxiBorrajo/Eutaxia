import { basename, join } from "node:path";
import { appDir } from "../../app-dir.ts";

const RUNNER_SOURCE_URL = new URL("./plugin-runner.ts", import.meta.url);
/** Self-contained bundle of the runner, produced at build time (see build-desktop.sh). */
const RUNNER_BUNDLE_URL = new URL(
  "../../../generated/plugin-runner.js",
  import.meta.url,
);

const RUNNER_FLAGS = ["--allow-read", "--allow-net", "--allow-env"];

export interface RunnerCommand {
  command: string;
  args: string[];
}

/** True when this process is the `deno` CLI itself (development, tests), not a packaged app. */
function runsOnDenoCli(): boolean {
  const name = basename(Deno.execPath()).toLowerCase().replace(/\.exe$/, "");
  return name === "deno";
}

/**
 * Packaged builds ship their own Deno runtime but no `deno` executable, and the
 * runner source only exists inside the app's virtual file system. The bundle is
 * therefore copied to a real file once, and the app itself runs it: the
 * packaged binary executes `run <script>` like the Deno CLI does.
 */
async function extractBundledRunner(): Promise<string> {
  const bundle = await Deno.readTextFile(RUNNER_BUNDLE_URL);
  const dir = join(appDir(), "runtime");
  const target = join(dir, "plugin-runner.js");

  const current = await Deno.readTextFile(target).catch(() => null);
  if (current !== bundle) {
    await Deno.mkdir(dir, { recursive: true });
    // Write-then-rename so a runner that is starting never reads a half-written file.
    const temp = `${target}.${Deno.pid}.tmp`;
    await Deno.writeTextFile(temp, bundle);
    await Deno.rename(temp, target);
  }
  return target;
}

export async function resolveRunnerCommand(
  callbackBaseUrl: string,
): Promise<RunnerCommand> {
  const override = Deno.env.get("EUTAXIA_DENO_BIN");
  if (override || runsOnDenoCli()) {
    return {
      command: override || "deno",
      args: ["run", ...RUNNER_FLAGS, RUNNER_SOURCE_URL.href, callbackBaseUrl],
    };
  }
  const script = await extractBundledRunner();
  return {
    command: Deno.execPath(),
    args: ["run", ...RUNNER_FLAGS, script, callbackBaseUrl],
  };
}

/**
 * The packaged runtime prints its own banner lines before the script runs, so
 * the handshake is the first line that parses as `{ "port": <number> }`.
 */
export function parseHandshakeLine(line: string): number | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const port = JSON.parse(trimmed).port;
    return Number.isInteger(port) && port > 0 ? port : null;
  } catch {
    return null;
  }
}
