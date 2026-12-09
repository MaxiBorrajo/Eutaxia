import { Hono } from "hono";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { handleDetail, handleSearch } from "./use-cases/model-discovery.ts";
import { handleSuggest } from "./use-cases/suggest-models.ts";

export const modelDiscoveryRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();
const json = { "content-type": "application/json" };

modelDiscoveryRouter.get("/search", (c) =>
  handleSearch(c.get("kernel"), c.req.query(), json));

modelDiscoveryRouter.get("/model", (c) =>
  handleDetail(c.get("kernel"), c.req.query("id"), c.req.query("source"), json));

modelDiscoveryRouter.post("/suggest", async (c) =>
  handleSuggest(c.get("kernel"), await c.req.json().catch(() => ({})), json));
