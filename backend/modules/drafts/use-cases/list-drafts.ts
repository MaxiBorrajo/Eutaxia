import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { getDraftRepository } from "../lib/draft-context.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export async function handleListDrafts(
  kernel: EutaxiaMicrokernel,
  headers: Record<string, string>,
): Promise<Response> {
  const drafts = await getDraftRepository(kernel).list();
  return ResponseBuilder.success({ drafts }, { headers });
}
