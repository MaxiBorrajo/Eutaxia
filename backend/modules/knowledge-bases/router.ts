import { Hono } from "hono";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { parseId } from "../../core/api/errors.ts";
import { ResponseBuilder } from "../../core/api/response.ts";
import { contentDisposition } from "../../core/api/content-disposition.ts";
import { getORM } from "../../infrastructure/db/orm.ts";
import { createKnowledgeBaseDeps } from "./lib/deps.ts";
import { createKnowledgeBase } from "./use-cases/create-knowledge-base.ts";
import { listKnowledgeBases } from "./use-cases/list-knowledge-bases.ts";
import { getKnowledgeBase } from "./use-cases/get-knowledge-base.ts";
import { updateKnowledgeBase } from "./use-cases/update-knowledge-base.ts";
import { deleteKnowledgeBase } from "./use-cases/delete-knowledge-base.ts";
import { addSource } from "./use-cases/add-source.ts";
import { updateSource } from "./use-cases/update-source.ts";
import { deleteSource } from "./use-cases/delete-source.ts";
import { uploadDocuments } from "./use-cases/upload-documents.ts";
import { deleteDocument } from "./use-cases/delete-document.ts";
import { downloadDocument } from "./use-cases/download-document.ts";
import { retryDocument } from "./use-cases/retry-document.ts";
import { getIndexingStatus } from "./use-cases/get-indexing-status.ts";
import { searchKnowledgeBase } from "./use-cases/search-knowledge-base.ts";
import { reindexKnowledgeBase } from "./use-cases/reindex-knowledge-base.ts";
import type { KnowledgeBaseDeps } from "./types.ts";

export const knowledgeBasesRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

function depsFor(kernel: EutaxiaMicrokernel): KnowledgeBaseDeps {
  return createKnowledgeBaseDeps(getORM(), kernel.getConfig().get("dataDir"));
}

const body = (req: { json: () => Promise<unknown> }) =>
  req.json().catch(() => ({})) as Promise<Record<string, unknown>>;

knowledgeBasesRouter.get("/", async (c) =>
  ResponseBuilder.success(await listKnowledgeBases(depsFor(c.get("kernel")))),
);

knowledgeBasesRouter.post("/", async (c) => {
  const created = await createKnowledgeBase(depsFor(c.get("kernel")), await body(c.req));
  return ResponseBuilder.success(created, { status: 201 });
});

knowledgeBasesRouter.patch("/sources/:id", async (c) =>
  ResponseBuilder.success(
    await updateSource(depsFor(c.get("kernel")), parseId(c.req.param("id")), await body(c.req)),
  ),
);

knowledgeBasesRouter.delete("/sources/:id", async (c) => {
  await deleteSource(depsFor(c.get("kernel")), parseId(c.req.param("id")));
  return ResponseBuilder.success();
});

knowledgeBasesRouter.post("/sources/:id/documents", async (c) => {
  const form = await c.req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const result = await uploadDocuments(
    depsFor(c.get("kernel")),
    parseId(c.req.param("id")),
    files,
  );
  return ResponseBuilder.success(result, { status: 201 });
});

knowledgeBasesRouter.get("/documents/:id/file", async (c) => {
  const { bytes, mimeType, fileName } = await downloadDocument(
    depsFor(c.get("kernel")),
    parseId(c.req.param("id")),
  );
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": contentDisposition(fileName, c.req.query("inline") === "1"),
    },
  });
});

knowledgeBasesRouter.post("/documents/:id/retry", async (c) =>
  ResponseBuilder.success(
    await retryDocument(depsFor(c.get("kernel")), parseId(c.req.param("id"))),
  ),
);

knowledgeBasesRouter.delete("/documents/:id", async (c) => {
  await deleteDocument(depsFor(c.get("kernel")), parseId(c.req.param("id")));
  return ResponseBuilder.success();
});

knowledgeBasesRouter.get("/:id", async (c) =>
  ResponseBuilder.success(
    await getKnowledgeBase(depsFor(c.get("kernel")), parseId(c.req.param("id"))),
  ),
);

knowledgeBasesRouter.patch("/:id", async (c) =>
  ResponseBuilder.success(
    await updateKnowledgeBase(
      depsFor(c.get("kernel")),
      parseId(c.req.param("id")),
      await body(c.req),
    ),
  ),
);

knowledgeBasesRouter.delete("/:id", async (c) => {
  await deleteKnowledgeBase(depsFor(c.get("kernel")), parseId(c.req.param("id")));
  return ResponseBuilder.success();
});

knowledgeBasesRouter.post("/:id/sources", async (c) => {
  const created = await addSource(
    depsFor(c.get("kernel")),
    parseId(c.req.param("id")),
    await body(c.req),
  );
  return ResponseBuilder.success(created, { status: 201 });
});

knowledgeBasesRouter.get("/:id/status", async (c) =>
  ResponseBuilder.success(
    await getIndexingStatus(depsFor(c.get("kernel")), parseId(c.req.param("id"))),
  ),
);

knowledgeBasesRouter.post("/:id/reindex", async (c) =>
  ResponseBuilder.success(
    await reindexKnowledgeBase(depsFor(c.get("kernel")), parseId(c.req.param("id"))),
  ),
);

knowledgeBasesRouter.post("/:id/search", async (c) =>
  ResponseBuilder.success(
    await searchKnowledgeBase(
      depsFor(c.get("kernel")),
      parseId(c.req.param("id")),
      await body(c.req),
    ),
  ),
);
