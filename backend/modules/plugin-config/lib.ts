import { AppError } from "../../core/api/errors.ts";
import type {
  PluginConfigField,
  PluginConfigOption,
} from "../../core/microkernel/bee-plugin.ts";
import type { PluginConfigDeps } from "./types.ts";

/** The declared config fields of a plugin, or a 404 if it does not exist. */
export async function loadConfigFields(
  deps: PluginConfigDeps,
  pluginName: string,
): Promise<PluginConfigField[]> {
  const fields = deps.resolveFields
    ? await deps.resolveFields(pluginName)
    : deps.kernel.getPlugin(pluginName)?.configFields ?? (
      deps.kernel.getPlugin(pluginName) ? [] : undefined
    );
  if (!fields) throw new AppError("Plugin not found.", 404);
  return fields;
}

/** The choices of a field picked from a list, or undefined when it is typed. */
export async function loadFieldOptions(
  deps: PluginConfigDeps,
  field: PluginConfigField,
): Promise<PluginConfigOption[] | undefined> {
  if (field.optionsFrom) return await deps.listOptions?.(field.optionsFrom) ?? [];
  return field.options;
}
