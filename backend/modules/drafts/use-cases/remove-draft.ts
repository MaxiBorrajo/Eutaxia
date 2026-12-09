import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";
import { getDraftRepository } from "../lib/draft-context.ts";

export async function handleRemoveDraft(
  kernel: EutaxiaMicrokernel,
  name: string,
  headers: Record<string, string>,
): Promise<Response> {
  const removed = await getDraftRepository(kernel).remove(name);
  return removed
    ? ResponseBuilder.success(undefined, { headers })
    : ResponseBuilder.error(["Draft not found"], undefined, {
        headers,
        status: 404,
      });
}
