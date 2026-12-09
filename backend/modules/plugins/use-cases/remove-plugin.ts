import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export async function handleRemovePlugin(
  kernel: EutaxiaMicrokernel,
  name: string,
  headers: Record<string, string>,
): Promise<Response> {
  if (!kernel.isExternalPlugin(name)) {
    return ResponseBuilder.error(
      [`'${name}' is not an imported (external) plugin, or is not registered.`],
      undefined,
      { status: 404, headers },
    );
  }

  const removed = await kernel.removeExternalPlugin(name);
  if (!removed) {
    return ResponseBuilder.error(
      [`Could not remove plugin '${name}'.`],
      undefined,
      { status: 404, headers },
    );
  }
  return ResponseBuilder.success(undefined, { headers });
}
