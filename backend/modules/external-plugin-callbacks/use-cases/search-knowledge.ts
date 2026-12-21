import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { AppError } from "../../../core/api/errors.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";
import { parseJsonBody } from "../../../core/api/request.ts";

interface SearchKnowledgeBody {
  kbId?: unknown;
  query?: unknown;
  limit?: unknown;
}

export async function handleExternalPluginSearchKnowledge(
  kernel: EutaxiaMicrokernel,
  req: Request,
  headers: Record<string, string>,
): Promise<Response> {
  const parsed = await parseJsonBody<SearchKnowledgeBody>(req, headers);
  if ("errorResponse" in parsed) return parsed.errorResponse;
  const { kbId, query, limit } = parsed.body;

  if (typeof kbId !== "string" || typeof query !== "string") {
    return ResponseBuilder.error(
      ["'kbId' and 'query' are required and must be strings."],
      undefined,
      { status: 400, headers },
    );
  }

  try {
    const result = await kernel.searchKnowledge(kbId, query, {
      limit: typeof limit === "number" ? limit : undefined,
    });
    return ResponseBuilder.success(result, { headers });
  } catch (error) {
    // The plugin shows the reason to the model, so pass it on as it is.
    const message = error instanceof Error ? error.message : String(error);
    const status = error instanceof AppError ? error.status : 500;
    return ResponseBuilder.error([message], undefined, { status, headers });
  }
}
