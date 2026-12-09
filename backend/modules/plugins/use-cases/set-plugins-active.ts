import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";
import { getPlugins } from "./get-plugins/get-plugins.ts";

export interface PluginActiveChange {
  name: string;
  active: boolean;
}

export async function setPluginsActive(
  kernel: EutaxiaMicrokernel,
  changes: PluginActiveChange[],
): Promise<{ ok: true } | { ok: false; failedPlugin: string }> {
  const applied: PluginActiveChange[] = [];

  for (const change of changes) {
    const success = change.active
      ? await kernel.activate(change.name)
      : await kernel.deactivate(change.name);

    if (!success) {
      for (const previous of applied.reverse()) {
        const wasActive = !previous.active;
        if (wasActive) {
          await kernel.activate(previous.name);
        } else {
          await kernel.deactivate(previous.name);
        }
      }
      return { ok: false, failedPlugin: change.name };
    }

    applied.push(change);
  }

  return { ok: true };
}

export async function handleSetPluginsActive(
  kernel: EutaxiaMicrokernel,
  request: Request,
  headers: Record<string, string>,
): Promise<Response> {
  const body = await request.json().catch(() => null);
  const changes = body?.changes as PluginActiveChange[] | undefined;

  if (!Array.isArray(changes) || changes.length === 0) {
    return ResponseBuilder.error(["No plugin changes provided."], undefined, {
      headers,
      status: 400,
    });
  }

  const result = await setPluginsActive(kernel, changes);

  if (!result.ok) {
    return ResponseBuilder.error(
      [
        `Failed to update plugin '${result.failedPlugin}'. No changes were applied.`,
      ],
      getPlugins(kernel),
      { headers, status: 409 },
    );
  }

  return ResponseBuilder.success(getPlugins(kernel), { headers });
}
