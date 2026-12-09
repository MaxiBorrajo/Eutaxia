import type { z } from "zod";
import type { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import type { PluginInfo } from "../../../../core/ai/visual-builder/types.ts";


export function describeActivePlugins(kernel: EutaxiaMicrokernel): PluginInfo[] {
  return kernel.getTools().map((tool) =>
    describePlugin(kernel, tool.name, tool.description)
  );
}

/** Every installed plugin, active or not. */
export function describeInstalledPlugins(kernel: EutaxiaMicrokernel): PluginInfo[] {
  return kernel.getRegisteredPlugins().map((plugin) =>
    describePlugin(kernel, plugin.name, plugin.description)
  );
}

function describePlugin(
  kernel: EutaxiaMicrokernel,
  name: string,
  description: string,
): PluginInfo {
  {
    const plugin = kernel.getPlugin(name);
    const shape = (plugin?.schema as { shape?: Record<string, z.ZodTypeAny> })
      ?.shape;

    const parameterKeys: string[] = [];
    const requiredKeys: string[] = [];
    const parameterDescriptions: string[] = [];

    for (const [key, field] of Object.entries(shape ?? {})) {
      const isOptional = field.safeParse(undefined).success;
      parameterKeys.push(key);
      if (!isOptional) requiredKeys.push(key);
      const detail = field.description ? `: ${field.description}` : "";
      parameterDescriptions.push(
        `${key} (${isOptional ? "optional" : "REQUIRED"}${detail})`,
      );
    }

    return {
      name,
      description,
      parametersDescription: parameterDescriptions.join("; "),
      parameterKeys,
      requiredKeys,
      parameterSchema: shape,
      returnDescription: (plugin as { returnDescription?: string } | undefined)
        ?.returnDescription,
    };
  }
}
