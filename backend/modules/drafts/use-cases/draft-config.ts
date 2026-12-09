import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import type { PluginConfigField } from "../../../core/microkernel/bee-plugin.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";
import {
  handleDeletePluginConfig,
  handleGetPluginConfig,
  handleSetPluginConfig,
} from "../../plugin-config/router-handlers.ts";
import { getDraftRepository } from "../lib/draft-context.ts";

interface DraftConfigInfo {
  pluginName: string;
  fields: PluginConfigField[];
}

/**
 * Drafts are not registered in the kernel, so the plugin itself is loaded in a
 * throwaway subprocess just to read its name and config fields. Values land in
 * the same secret store the plugin reads at run time (`<plugin name>:<key>`),
 * so they carry over when the draft is published.
 */
async function inspectDraft(
  kernel: EutaxiaMicrokernel,
  draftName: string,
): Promise<DraftConfigInfo | undefined> {
  const record = await getDraftRepository(kernel).get(draftName);
  if (!record) return undefined;
  const handle = await kernel.probeExternalPlugin(record.dir);
  try {
    return {
      pluginName: handle.plugin.name,
      fields: handle.plugin.configFields ?? [],
    };
  } finally {
    await handle.stop();
  }
}

async function withDraft(
  kernel: EutaxiaMicrokernel,
  draftName: string,
  headers: Record<string, string>,
  run: (
    info: DraftConfigInfo,
    resolveFields: () => Promise<PluginConfigField[]>,
  ) => Promise<Response>,
): Promise<Response> {
  let info: DraftConfigInfo | undefined;
  try {
    info = await inspectDraft(kernel, draftName);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return ResponseBuilder.error(
      [`Could not load the plugin: ${detail}`],
      undefined,
      { status: 400, headers },
    );
  }
  if (!info) {
    return ResponseBuilder.error(["Draft not found."], undefined, {
      status: 404,
      headers,
    });
  }
  const loaded = info;
  return run(loaded, () => Promise.resolve(loaded.fields));
}

export function handleGetDraftConfig(
  kernel: EutaxiaMicrokernel,
  draftName: string,
  headers: Record<string, string>,
) {
  return withDraft(kernel, draftName, headers, (info, resolve) =>
    handleGetPluginConfig(kernel, info.pluginName, headers, resolve));
}

export function handleSetDraftConfig(
  kernel: EutaxiaMicrokernel,
  draftName: string,
  key: string,
  request: Request,
  headers: Record<string, string>,
) {
  return withDraft(kernel, draftName, headers, (info, resolve) =>
    handleSetPluginConfig(kernel, info.pluginName, key, request, headers, resolve));
}

export function handleDeleteDraftConfig(
  kernel: EutaxiaMicrokernel,
  draftName: string,
  key: string,
  headers: Record<string, string>,
) {
  return withDraft(kernel, draftName, headers, (info, resolve) =>
    handleDeletePluginConfig(kernel, info.pluginName, key, headers, resolve));
}
