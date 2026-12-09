import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export function activatePlugin(
  kernel: EutaxiaMicrokernel,
  pluginName: string,
): Promise<boolean> {
  return kernel.activate(pluginName);
}

export async function handleActivatePlugin(
  kernel: EutaxiaMicrokernel,
  pluginName: string,
  headers: Record<string, string>,
): Promise<Response> {
  const ok = await activatePlugin(kernel, pluginName);
  if (ok) {
    return ResponseBuilder.success("Plugin activated", { headers });
  } else {
    return ResponseBuilder.error(
      [`Plugin ${pluginName} not found or could not be activated`],
      undefined,
      { headers, status: 404 },
    );
  }
}
