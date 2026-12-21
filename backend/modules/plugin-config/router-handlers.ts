import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { AppError } from "../../core/api/errors.ts";
import { ResponseBuilder } from "../../core/api/response.ts";
import { getSecretStore } from "../../core/secrets/index.ts";
import { getORM } from "../../infrastructure/db/orm.ts";
import { PluginConfigRepository } from "../../infrastructure/db/repositories/plugin-config-repository.ts";
import { getPluginConfig } from "./use-cases/get-plugin-config.ts";
import { setPluginConfig } from "./use-cases/set-plugin-config.ts";
import { deletePluginConfig } from "./use-cases/delete-plugin-config.ts";
import type { PluginConfigDeps } from "./types.ts";
import { createOptionLister } from "./option-sources.ts";

function depsFor(
  kernel: EutaxiaMicrokernel,
  resolveFields?: PluginConfigDeps["resolveFields"],
): PluginConfigDeps {
  return {
    repo: new PluginConfigRepository(getORM()),
    secrets: getSecretStore(),
    kernel,
    resolveFields,
    listOptions: createOptionLister(getORM()),
  };
}

function handleAppError(error: unknown, headers: Record<string, string>) {
  if (error instanceof AppError) {
    return ResponseBuilder.error([error.message], undefined, {
      status: error.status,
      headers,
    });
  }
  throw error;
}

export async function handleGetPluginConfig(
  kernel: EutaxiaMicrokernel,
  name: string,
  headers: Record<string, string>,
  resolveFields?: PluginConfigDeps["resolveFields"],
): Promise<Response> {
  try {
    const fields = await getPluginConfig(depsFor(kernel, resolveFields), name);
    return ResponseBuilder.success(fields, { headers });
  } catch (error) {
    return handleAppError(error, headers);
  }
}

export async function handleSetPluginConfig(
  kernel: EutaxiaMicrokernel,
  name: string,
  key: string,
  request: Request,
  headers: Record<string, string>,
  resolveFields?: PluginConfigDeps["resolveFields"],
): Promise<Response> {
  try {
    const body = await request.json().catch(() => ({}));
    await setPluginConfig(depsFor(kernel, resolveFields), name, key, body.value);
    return ResponseBuilder.success(undefined, { headers });
  } catch (error) {
    return handleAppError(error, headers);
  }
}

export async function handleDeletePluginConfig(
  kernel: EutaxiaMicrokernel,
  name: string,
  key: string,
  headers: Record<string, string>,
  resolveFields?: PluginConfigDeps["resolveFields"],
): Promise<Response> {
  try {
    await deletePluginConfig(depsFor(kernel, resolveFields), name, key);
    return ResponseBuilder.success(undefined, { headers });
  } catch (error) {
    return handleAppError(error, headers);
  }
}
