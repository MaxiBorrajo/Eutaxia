import { join } from "node:path";
import type { EutaxiaMicrokernel } from "../core/microkernel/eutaxia-microkernel.ts";

// Every active tool is sent with each model request. These rarely matter
// (the date is already in the system prompt; counters are a demo) or do
// nothing until set up (knowledge search needs a base), so new installs start
// with them off. An explicit user choice, saved in the DB, always wins, so
// existing installs keep their current state.
export const OFF_BY_DEFAULT_PLUGINS: ReadonlySet<string> = new Set([
  "counter",
  "current_datetime",
  "knowledge_search",
]);

export function shouldActivateByDefault(
  name: string,
  persisted: boolean | undefined,
): boolean {
  if (persisted !== undefined) return persisted;
  return !OFF_BY_DEFAULT_PLUGINS.has(name);
}

export async function loadPlugins(
  kernel: EutaxiaMicrokernel,
  pluginsDir: string,
): Promise<void> {
  for await (const entry of Deno.readDir(pluginsDir)) {
    if (!entry.isDirectory) continue;
    try {
      await kernel.loadAndRegister(join(pluginsDir, entry.name));
    } catch (error) {
      console.error(`Failed to load bundled plugin '${entry.name}':`, error);
    }
  }

  for (const plugin of kernel.getRegisteredPlugins()) {
    const persisted = await kernel.getPersistedActiveState(plugin.name);
    if (shouldActivateByDefault(plugin.name, persisted)) {
      await kernel.activate(plugin.name);
    }
  }

  await kernel.loadPersistedExternalPlugins();

  await kernel.restorePersistedActiveStates();

  console.log(
    "Registered plugins:",
    kernel.getRegisteredPlugins().map((p) => p.name),
  );
}
