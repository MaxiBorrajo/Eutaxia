import { z } from "zod";
import type {
  BeeContext,
  BeePlugin,
  ExecutionTestCase,
  PluginConfigField,
  SelectionTestCase,
} from "../bee-plugin.ts";
import { getCurrentCallId } from "../step-capture.ts";

import {
  parseHandshakeLine,
  resolveRunnerCommand,
  runnerEnv,
} from "./runner-launcher.ts";

const READY_TIMEOUT_MS = 15_000;

interface Manifest {
  name: string;
  description: string;
  schema: Record<string, unknown>;
  selectionTests: SelectionTestCase[];
  executionTests: Array<Omit<ExecutionTestCase, "expect">>;
  configFields?: PluginConfigField[];
}

export class ExternalPluginProcessError extends Error {}

/** Resolves with the port announced by the runner, skipping any banner lines before it. */
async function readHandshakePort(
  stream: ReadableStream<Uint8Array>,
): Promise<{ port: number | null; seen: string }> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let seen = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newlineIndex: number;
      while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        seen += `${line}\n`;
        const port = parseHandshakeLine(line);
        if (port !== null) return { port, seen };
      }
    }
    seen += buffer;
    return { port: parseHandshakeLine(buffer), seen };
  } finally {
    reader.releaseLock();
  }
}

/**
 * Schema the host exposes to the model for an external plugin. It must carry
 * the plugin's real `properties`: a bare record has none, and Ollama's
 * tool-parser generation rejects tools whose parameters lack a `properties`
 * object. Falls back to an open object (still with `properties: {}`) when the
 * reported JSON schema cannot be converted.
 */
function buildPassthroughSchema(
  jsonSchema?: Record<string, unknown>,
): z.ZodType {
  if (jsonSchema && typeof jsonSchema === "object") {
    try {
      return z.fromJSONSchema(jsonSchema as never) as z.ZodType;
    } catch {
      // fall through to the open schema
    }
  }
  return z.looseObject({});
}

export interface ExternalPluginHandle {
  plugin: BeePlugin;
  /** JSON schema of the plugin's input, as reported by its own zod schema. */
  jsonSchema: Record<string, unknown>;
  stop(): Promise<void>;
  runExecutionTest(
    index: number,
  ): Promise<{ success: boolean; output?: string; error?: string }>;
}

interface SharedHost {
  baseUrl: string;
  process: Deno.ChildProcess;
}

let sharedHost: SharedHost | null = null;
let sharedHostStarting: Promise<SharedHost> | null = null;

async function getOrStartSharedHost(
  callbackBaseUrl?: string,
): Promise<SharedHost> {
  if (sharedHost) return sharedHost;
  if (sharedHostStarting) return sharedHostStarting;

  sharedHostStarting = (async () => {
    const runner = await resolveRunnerCommand(callbackBaseUrl ?? "");
    const command = new Deno.Command(runner.command, {
      args: runner.args,
      clearEnv: true,
      env: runnerEnv(),
      stdout: "piped",
      stderr: "piped",
    });

    const process = command.spawn();

    process.stderr
      .pipeTo(
        new WritableStream({
          write(chunk) {
            console.error(
              `[external-plugin-host] ${new TextDecoder().decode(chunk)}`,
            );
          },
        }),
      )
      .catch(() => {});

    let timer: ReturnType<typeof setTimeout> | undefined;
    const handshake = await Promise.race([
      readHandshakePort(process.stdout),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new ExternalPluginProcessError(
                "Timed out waiting for the plugin host subprocess to start",
              ),
            ),
          READY_TIMEOUT_MS,
        );
      }),
    ]).catch((error) => {
      try {
        process.kill();
      } catch {}
      throw error;
    }).finally(() => clearTimeout(timer));

    const port = handshake.port;
    if (port === null) {
      try {
        process.kill();
      } catch {}
      throw new ExternalPluginProcessError(
        `Plugin host subprocess did not send a valid ready handshake: ${handshake.seen.trim()}`,
      );
    }

    const host: SharedHost = { baseUrl: `http://127.0.0.1:${port}`, process };
    sharedHost = host;
    return host;
  })();

  try {
    return await sharedHostStarting;
  } finally {
    sharedHostStarting = null;
  }
}

export function stopSharedHostIfIdle(hasActiveExternalPlugins: boolean): void {
  if (hasActiveExternalPlugins || !sharedHost) return;
  try {
    sharedHost.process.kill();
  } catch {}
  sharedHost = null;
}

export async function launchExternalPlugin(
  pluginName: string,
  pluginDir: string,
  callbackBaseUrl?: string,
): Promise<ExternalPluginHandle> {
  const host = await getOrStartSharedHost(callbackBaseUrl);

  const loadRes = await fetch(
    `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}/load`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dir: pluginDir }),
    },
  );
  if (!loadRes.ok) {
    const data = await loadRes.json().catch(() => ({}));
    throw new ExternalPluginProcessError(
      data.error ||
        `Failed to load plugin '${pluginName}' into the plugin host: ${loadRes.status}`,
    );
  }

  const manifestRes = await fetch(
    `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}/manifest`,
  );
  if (!manifestRes.ok) {
    throw new ExternalPluginProcessError(
      `Failed to fetch manifest for plugin '${pluginName}': ${manifestRes.status}`,
    );
  }
  const manifest: Manifest = await manifestRes.json();
  // The runner stores the plugin under the key used to load it, which is not
  // necessarily the class's own `name` (e.g. a draft folder with another name).

  const plugin: BeePlugin = {
    name: manifest.name,
    description: manifest.description,
    schema: buildPassthroughSchema(manifest.schema),
    selectionTests: manifest.selectionTests,
    executionTests: manifest.executionTests.map((t) => ({
      ...t,
      expect: () => true,
    })),
    configFields: manifest.configFields,
    initialize: (_context: BeeContext) => {},
    process: async (input: unknown) => {
      const callId = getCurrentCallId();
      const res = await fetch(
        `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}/process`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ input, callId }),
        },
      );
      const data = await res.json();
      if (data.error) return data.error;
      return data.result;
    },
    dispose: async () => {
      await fetch(
        `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}`,
        {
          method: "DELETE",
        },
      ).catch(() => {});
    },
  };

  return {
    plugin,
    jsonSchema: manifest.schema,
    stop: async () => {
      await fetch(
        `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}`,
        {
          method: "DELETE",
        },
      ).catch(() => {});
    },
    runExecutionTest: async (index: number) => {
      const res = await fetch(
        `${host.baseUrl}/plugins/${encodeURIComponent(pluginName)}/execution-test`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ index }),
        },
      );
      return await res.json();
    },
  };
}
