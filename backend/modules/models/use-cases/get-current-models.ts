import { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";
import { CurrentModels } from "../types.ts";
import { resolveToolSupport } from "./resolve-tool-support.ts";
import { getCurrentModelRef } from "../../../core/ai/providers/current-model.ts";

export function fetchCurrentModels(kernel: EutaxiaMicrokernel): CurrentModels {
  const config = kernel.getConfig();

  return {
    model: config.get("model"),
    provider: config.get("modelProvider"),
    keyId: config.get("modelKeyId"),
  };
}

export async function fetchCurrentModelsWithSupport(
  kernel: EutaxiaMicrokernel,
): Promise<CurrentModels> {
  const current = fetchCurrentModels(kernel);
  if (!current.model) return current;
  const toolSupport = await resolveToolSupport(
    getCurrentModelRef(kernel.getConfig()),
  );
  return { ...current, toolSupport };
}

export async function getCurrentModels(
  kernel: EutaxiaMicrokernel,
  headers: Record<string, string>,
): Promise<Response> {
  return ResponseBuilder.success(await fetchCurrentModelsWithSupport(kernel), {
    headers,
  });
}
