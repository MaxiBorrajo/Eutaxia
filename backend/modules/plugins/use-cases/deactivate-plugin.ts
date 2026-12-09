import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export function deactivatePlugin(
  kernel: EutaxiaMicrokernel,
  pluginName: string,
): Promise<boolean> {
  return kernel.deactivate(pluginName);
}

export async function handleDeactivatePlugin(
  kernel: EutaxiaMicrokernel,
  pluginName: string,
  headers: Record<string, string>,
): Promise<Response> {
  const ok = await deactivatePlugin(kernel, pluginName);
  if (ok) {
    return ResponseBuilder.success(undefined, { headers });
  } else {
    return ResponseBuilder.error(
      [`Plugin ${pluginName} not found or could not be deactivated`],
      undefined,
      { headers, status: 404 },
    );
  }
}
