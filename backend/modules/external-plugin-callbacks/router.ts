import { Hono } from "hono";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { handleExternalPluginRequestApproval } from "./use-cases/request-approval.ts";
import { handleExternalPluginReportStep } from "./use-cases/report-step.ts";
import { handleExternalPluginGetConfig } from "./use-cases/get-config.ts";
import { handleExternalPluginSearchKnowledge } from "./use-cases/search-knowledge.ts";

export const externalPluginCallbacksRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

externalPluginCallbacksRouter.post("/request-approval", (c) => {
  return handleExternalPluginRequestApproval(c.req.raw, {
    "content-type": "application/json",
  });
});

externalPluginCallbacksRouter.post("/report-step", (c) => {
  return handleExternalPluginReportStep(c.req.raw, {
    "content-type": "application/json",
  });
});

externalPluginCallbacksRouter.post("/get-config", (c) => {
  return handleExternalPluginGetConfig(c.req.raw, {
    "content-type": "application/json",
  });
});

externalPluginCallbacksRouter.post("/search-knowledge", (c) => {
  return handleExternalPluginSearchKnowledge(c.get("kernel"), c.req.raw, {
    "content-type": "application/json",
  });
});
