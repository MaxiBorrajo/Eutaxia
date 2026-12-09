import { assert, assertEquals, assertFalse } from "@std/assert";
import { Hono } from "hono";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import CounterPlugin from "../../../../plugins/counter/index.ts";
import { pluginsRouter } from "../../../../modules/plugins/router.ts";

async function makeTestApp() {
  const tempDir = await Deno.makeTempDir();
  const kernel = new EutaxiaMicrokernel();
  kernel.configure({ dataDir: tempDir });
  await kernel.register(new CounterPlugin());

  const app = new Hono<{ Variables: { kernel: EutaxiaMicrokernel } }>();
  app.use("*", async (c, next) => {
    c.set("kernel", kernel);
    await next();
  });
  app.route("/api/plugins", pluginsRouter);

  return { app, kernel, tempDir };
}

Deno.test("POST /api/plugins/:name/deactivate deactivates an active plugin", async () => {
  const { app, kernel, tempDir } = await makeTestApp();
  try {
    await kernel.activate("counter");

    const res = await app.request("/api/plugins/counter/deactivate", {
      method: "POST",
    });
    assertEquals(res.status, 200);

    const body = await res.json();
    assert(body.success);
    assertFalse(kernel.isActive("counter"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("POST /api/plugins/:name/deactivate returns 404 for a plugin that was never active", async () => {
  const { app, tempDir } = await makeTestApp();
  try {
    const res = await app.request("/api/plugins/counter/deactivate", {
      method: "POST",
    });
    assertEquals(res.status, 404);

    const body = await res.json();
    assertFalse(body.success);
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("POST /api/plugins/:name/deactivate returns 404 for an unknown plugin", async () => {
  const { app, tempDir } = await makeTestApp();
  try {
    const res = await app.request("/api/plugins/does-not-exist/deactivate", {
      method: "POST",
    });
    assertEquals(res.status, 404);
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});
