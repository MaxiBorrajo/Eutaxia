import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { validateDraftPlugin } from "../lib/validate-draft.ts";
import { getDraftRepository } from "../lib/draft-context.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export async function handleValidateDraft(
  kernel: EutaxiaMicrokernel,
  name: string,
  headers: Record<string, string>,
): Promise<Response> {
  const record = await getDraftRepository(kernel).get(name);
  if (!record) {
    return ResponseBuilder.error(["Draft not found."], undefined, {
      status: 404,
      headers,
    });
  }

  const result = await validateDraftPlugin(kernel, record.dir);
  return ResponseBuilder.success(result, { headers });
}
