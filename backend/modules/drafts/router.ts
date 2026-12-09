import { Hono } from "hono";
import { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { handleCreateDraft } from "./use-cases/create-draft.ts";
import { handleListDrafts } from "./use-cases/list-drafts.ts";
import { handleGetDraftFiles } from "./use-cases/get-draft-files.ts";
import { handleSaveDraftFile } from "./use-cases/save-draft-file.ts";
import { handleValidateDraft } from "./use-cases/validate-draft.ts";
import { handleImportDraft } from "./use-cases/import-draft.ts";
import { handleRemoveDraft } from "./use-cases/remove-draft.ts";
import { handleExportDraft } from "./use-cases/export-draft.ts";
import { handleChatEditDraft } from "./use-cases/chat-edit-draft.ts";
import {
  handleDeleteDraftConfig,
  handleGetDraftConfig,
  handleSetDraftConfig,
} from "./use-cases/draft-config.ts";
import { handlePluginTestChat } from "../plugin-test-chat/test-chat.ts";
import { getDraftRepository } from "./lib/draft-context.ts";
import { ResponseBuilder } from "../../core/api/response.ts";
import { requireModelsConfigured } from "../../core/api/guards.ts";
import { getCurrentModelRef } from "../../core/ai/providers/current-model.ts";

export const draftsRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

const JSON_HEADERS = { "content-type": "application/json" };

draftsRouter.get("/", (c) => handleListDrafts(c.get("kernel"), JSON_HEADERS));

draftsRouter.post("/", (c) =>
  handleCreateDraft(c.get("kernel"), c.req.raw, JSON_HEADERS),
);

draftsRouter.get("/:name/files", (c) =>
  handleGetDraftFiles(c.get("kernel"), c.req.param("name"), JSON_HEADERS),
);

draftsRouter.put("/:name/files", (c) =>
  handleSaveDraftFile(
    c.get("kernel"),
    c.req.param("name"),
    c.req.raw,
    JSON_HEADERS,
  ),
);

draftsRouter.post("/:name/validate", (c) =>
  handleValidateDraft(c.get("kernel"), c.req.param("name"), JSON_HEADERS),
);

draftsRouter.post("/:name/chat", async (c) => {
  const kernel = c.get("kernel");
  const guardError = requireModelsConfigured(kernel, JSON_HEADERS);
  if (guardError) return guardError;

  const body = await c.req.json().catch(() => ({}));
  const model = getCurrentModelRef(kernel.getConfig());
  return handleChatEditDraft(
    kernel,
    c.req.param("name"),
    model,
    body.content,
    JSON_HEADERS,
  );
});

draftsRouter.get("/:name/config", (c) =>
  handleGetDraftConfig(c.get("kernel"), c.req.param("name"), JSON_HEADERS),
);

draftsRouter.put("/:name/config/:key", (c) =>
  handleSetDraftConfig(
    c.get("kernel"),
    c.req.param("name"),
    c.req.param("key"),
    c.req.raw,
    JSON_HEADERS,
  ),
);

draftsRouter.delete("/:name/config/:key", (c) =>
  handleDeleteDraftConfig(
    c.get("kernel"),
    c.req.param("name"),
    c.req.param("key"),
    JSON_HEADERS,
  ),
);

draftsRouter.post("/:name/test-chat", async (c) => {
  const kernel = c.get("kernel");
  const guardError = requireModelsConfigured(kernel, JSON_HEADERS);
  if (guardError) return guardError;

  const record = await getDraftRepository(kernel).get(c.req.param("name"));
  if (!record) {
    return ResponseBuilder.error(["Draft not found."], undefined, {
      status: 404,
      headers: JSON_HEADERS,
    });
  }
  const body = await c.req.json().catch(() => ({}));
  return handlePluginTestChat(
    kernel,
    {
      dir: record.dir,
      model: getCurrentModelRef(kernel.getConfig()),
      message: body.message,
      history: body.history,
    },
    JSON_HEADERS,
  );
});

draftsRouter.post("/:name/import", (c) =>
  handleImportDraft(c.get("kernel"), c.req.param("name"), JSON_HEADERS),
);

draftsRouter.get("/:name/export", (c) =>
  handleExportDraft(c.get("kernel"), c.req.param("name"), {}),
);

draftsRouter.delete("/:name", (c) =>
  handleRemoveDraft(c.get("kernel"), c.req.param("name"), JSON_HEADERS),
);
