import { Hono } from "hono";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { handleGetHardware } from "./use-cases/get-hardware.ts";

export const hardwareRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

hardwareRouter.get("/", (c) =>
  handleGetHardware(c.get("kernel"), { "content-type": "application/json" }));
