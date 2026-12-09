import { Hono } from "hono";
import { handleGetPlugins } from "./use-cases/get-plugins/get-plugins.ts";
import { handleActivatePlugin } from "./use-cases/activate-plugin.ts";
import { handleDeactivatePlugin } from "./use-cases/deactivate-plugin.ts";
import { handleSetPluginsActive } from "./use-cases/set-plugins-active.ts";
import { handleTest } from "./use-cases/test-plugin/test-plugin.ts";
import { handleImportPlugin } from "./use-cases/import-plugin.ts";
import { handleRemovePlugin } from "./use-cases/remove-plugin.ts";
import { handleExportPlugin } from "./use-cases/export-plugin.ts";
import { handleEditPlugin } from "./use-cases/edit-plugin.ts";
import { handleGetPluginFiles } from "./use-cases/get-plugin-files.ts";
import { handlePluginTestChat } from "../plugin-test-chat/test-chat.ts";
import { ResponseBuilder } from "../../core/api/response.ts";
import { handleSaveTestResults } from "./use-cases/save-test-results.ts";
import { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { requireModelsConfigured } from "../../core/api/guards.ts";
import { getCurrentModelRef } from "../../core/ai/providers/current-model.ts";
import {
  handleGetPluginConfig,
  handleSetPluginConfig,
  handleDeletePluginConfig,
} from "../plugin-config/router-handlers.ts";

export const pluginsRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

pluginsRouter.get("/", (c) => {
  return handleGetPlugins(c.get("kernel"), {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/:name/activate", (c) => {
  const name = c.req.param("name");
  return handleActivatePlugin(c.get("kernel"), name, {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/:name/deactivate", (c) => {
  const name = c.req.param("name");
  return handleDeactivatePlugin(c.get("kernel"), name, {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/batch-active", (c) => {
  return handleSetPluginsActive(c.get("kernel"), c.req.raw, {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/import", (c) => {
  return handleImportPlugin(c.get("kernel"), c.req.raw, {
    "content-type": "application/json",
  });
});

pluginsRouter.get("/:name/export", (c) => {
  const name = c.req.param("name");
  return handleExportPlugin(c.get("kernel"), name, {});
});

pluginsRouter.get("/:name/files", (c) =>
  handleGetPluginFiles(c.get("kernel"), c.req.param("name"), {
    "content-type": "application/json",
  }),
);

pluginsRouter.post("/:name/test-chat", async (c) => {
  const kernel = c.get("kernel");
  const headers = { "content-type": "application/json" };
  const guardError = requireModelsConfigured(kernel, headers);
  if (guardError) return guardError;

  const dir = await kernel.getExternalPluginDir(c.req.param("name"));
  if (!dir) {
    return ResponseBuilder.error(
      ["Plugin not found or not an imported (external) plugin."],
      undefined,
      { status: 404, headers },
    );
  }
  const body = await c.req.json().catch(() => ({}));
  return handlePluginTestChat(
    kernel,
    {
      dir,
      model: getCurrentModelRef(kernel.getConfig()),
      message: body.message,
      history: body.history,
    },
    headers,
  );
});

pluginsRouter.post("/:name/edit", (c) => {
  const name = c.req.param("name");
  return handleEditPlugin(c.get("kernel"), name, {
    "content-type": "application/json",
  });
});

pluginsRouter.get("/:name/config", (c) => {
  const name = c.req.param("name");
  return handleGetPluginConfig(c.get("kernel"), name, {
    "content-type": "application/json",
  });
});

pluginsRouter.put("/:name/config/:key", (c) => {
  const name = c.req.param("name");
  const key = c.req.param("key");
  return handleSetPluginConfig(c.get("kernel"), name, key, c.req.raw, {
    "content-type": "application/json",
  });
});

pluginsRouter.delete("/:name/config/:key", (c) => {
  const name = c.req.param("name");
  const key = c.req.param("key");
  return handleDeletePluginConfig(c.get("kernel"), name, key, {
    "content-type": "application/json",
  });
});

pluginsRouter.delete("/:name", (c) => {
  const name = c.req.param("name");
  return handleRemovePlugin(c.get("kernel"), name, {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/test-results", async (c) => {
  return handleSaveTestResults(c.req.raw, {
    "content-type": "application/json",
  });
});

pluginsRouter.post("/:name/test/:type/:index", async (c) => {
  const headers = { "content-type": "application/json" };
  const kernel = c.get("kernel");

  const guardError = requireModelsConfigured(kernel, headers);
  if (guardError) return guardError;

  const name = c.req.param("name");
  const type = c.req.param("type") as "selection" | "execution";
  const index = parseInt(c.req.param("index"), 10);
  return handleTest(
    kernel,
    getCurrentModelRef(kernel.getConfig()),
    name,
    index,
    type,
    c.req.raw,
    headers,
  );
});
