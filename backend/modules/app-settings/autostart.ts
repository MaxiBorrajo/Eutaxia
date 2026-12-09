import { basename, join } from "node:path";
import { homeDir } from "../../core/env.ts";

/** Flag the OS launcher passes so the app starts in the tray. */
export const HIDDEN_FLAG = "--hidden";

const LINUX_ENTRY = "eutaxia.desktop";
const WINDOWS_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const WINDOWS_VALUE = "Eutaxia";
// Entries registered while the app was called HiveAI.
const LEGACY_LINUX_ENTRY = "hiveai.desktop";
const LEGACY_WINDOWS_VALUE = "HiveAI";

export interface AutostartEnv {
  os: typeof Deno.build.os;
  home: string;
  execPath: string;
  /** XDG_CONFIG_HOME, when set. */
  configHome?: string;
}

export function linuxEntryPath(env: AutostartEnv, entry = LINUX_ENTRY): string {
  return join(env.configHome || join(env.home, ".config"), "autostart", entry);
}

export function linuxEntryContents(execPath: string): string {
  // Exec values are space-split, so quote the path.
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Eutaxia",
    `Exec="${execPath}" ${HIDDEN_FLAG}`,
    "X-GNOME-Autostart-enabled=true",
    "Terminal=false",
    "",
  ].join("\n");
}

function defaultEnv(): AutostartEnv {
  return {
    os: Deno.build.os,
    home: homeDir,
    execPath: Deno.execPath(),
    configHome: Deno.env.get("XDG_CONFIG_HOME"),
  };
}

async function reg(args: string[]): Promise<{ ok: boolean; stdout: string }> {
  const out = await new Deno.Command("reg", { args, stdout: "piped", stderr: "piped" })
    .output();
  return { ok: out.success, stdout: new TextDecoder().decode(out.stdout) };
}

export async function isAutostartEnabled(
  env: AutostartEnv = defaultEnv(),
): Promise<boolean> {
  if (env.os === "linux") {
    try {
      await Deno.stat(linuxEntryPath(env));
      return true;
    } catch {
      return false;
    }
  }
  if (env.os === "windows") {
    return (await reg(["query", WINDOWS_KEY, "/v", WINDOWS_VALUE])).ok;
  }
  return false;
}

export async function setAutostart(
  enabled: boolean,
  env: AutostartEnv = defaultEnv(),
): Promise<void> {
  if (env.os === "linux") {
    const path = linuxEntryPath(env);
    if (!enabled) {
      await Deno.remove(path).catch((e) => {
        if (!(e instanceof Deno.errors.NotFound)) throw e;
      });
      return;
    }
    await Deno.mkdir(join(path, ".."), { recursive: true });
    await Deno.writeTextFile(path, linuxEntryContents(env.execPath));
    return;
  }
  if (env.os === "windows") {
    const result = enabled
      ? await reg([
        "add", WINDOWS_KEY, "/v", WINDOWS_VALUE, "/t", "REG_SZ", "/d",
        `"${env.execPath}" ${HIDDEN_FLAG}`, "/f",
      ])
      : await reg(["delete", WINDOWS_KEY, "/v", WINDOWS_VALUE, "/f"]);
    if (!result.ok && enabled) throw new Error("Could not update the Windows startup entry.");
    return;
  }
  throw new Error("Launching at login is not supported on this platform yet.");
}

/** Carries "open at login" over from the entry registered under the old name. */
export async function migrateLegacyAutostart(
  env: AutostartEnv = defaultEnv(),
): Promise<void> {
  // A development run would register the deno binary itself.
  if (/^deno(\.exe)?$/i.test(basename(env.execPath))) return;

  if (env.os === "linux") {
    const legacy = linuxEntryPath(env, LEGACY_LINUX_ENTRY);
    try {
      await Deno.stat(legacy);
    } catch {
      return;
    }
    await setAutostart(true, env);
    await Deno.remove(legacy);
  } else if (env.os === "windows") {
    if (!(await reg(["query", WINDOWS_KEY, "/v", LEGACY_WINDOWS_VALUE])).ok) return;
    await setAutostart(true, env);
    await reg(["delete", WINDOWS_KEY, "/v", LEGACY_WINDOWS_VALUE, "/f"]);
  }
}
