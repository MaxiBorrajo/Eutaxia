import { Hono } from "hono";
import { AppError } from "../../core/api/errors.ts";
import { ResponseBuilder } from "../../core/api/response.ts";
import type { EutaxiaMicrokernel } from "../../core/microkernel/eutaxia-microkernel.ts";
import { isAutostartEnabled, setAutostart } from "./autostart.ts";
import { showAppWindow } from "./window-controls.ts";

export const appSettingsRouter = new Hono<{
  Variables: { kernel: EutaxiaMicrokernel };
}>();

async function snapshot(kernel: EutaxiaMicrokernel) {
  return {
    launchAtLogin: await isAutostartEnabled(),
    runInBackground: kernel.getConfig().get("runInBackground"),
  };
}

appSettingsRouter.get("/background", async (c) =>
  ResponseBuilder.success(await snapshot(c.get("kernel"))));

appSettingsRouter.put("/background", async (c) => {
  const kernel = c.get("kernel");
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.runInBackground === "boolean") {
    kernel.getConfig().set({ runInBackground: body.runInBackground });
  }
  if (typeof body.launchAtLogin === "boolean") {
    try {
      await setAutostart(body.launchAtLogin);
    } catch (error) {
      throw new AppError(
        error instanceof Error ? error.message : "Could not change startup.",
        422,
      );
    }
  }
  return ResponseBuilder.success(await snapshot(kernel));
});

/** Used by a second launch to bring this instance's window forward. */
appSettingsRouter.post("/show", () =>
  ResponseBuilder.success({ shown: showAppWindow() }));
