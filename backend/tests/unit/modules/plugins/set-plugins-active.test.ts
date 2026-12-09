import { assert, assertEquals, assertFalse } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import CounterPlugin from "../../../../plugins/counter/index.ts";
import { setPluginsActive } from "../../../../modules/plugins/use-cases/set-plugins-active.ts";

async function makeKernelWithTwoPlugins() {
  const tempDir = await Deno.makeTempDir();
  const kernel = new EutaxiaMicrokernel();
  kernel.configure({ dataDir: tempDir });
  await kernel.register(new CounterPlugin());

  const second = new CounterPlugin();
  second.name = "counter-2";
  await kernel.register(second);

  return { kernel, tempDir };
}

Deno.test("setPluginsActive rolls back already-applied changes when a later change fails", async () => {
  const { kernel, tempDir } = await makeKernelWithTwoPlugins();
  try {
    const result = await setPluginsActive(kernel, [
      { name: "counter", active: true },
      { name: "does-not-exist", active: true },
    ]);

    assertFalse(result.ok);
    if (!result.ok) {
      assertEquals(result.failedPlugin, "does-not-exist");
    }

    assertFalse(kernel.isActive("counter"));
    assertFalse(kernel.isActive("does-not-exist"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("setPluginsActive rolls back a deactivation followed by a failing activation", async () => {
  const { kernel, tempDir } = await makeKernelWithTwoPlugins();
  try {
    await kernel.activate("counter");

    const result = await setPluginsActive(kernel, [
      { name: "counter", active: false },
      { name: "does-not-exist", active: true },
    ]);

    assertFalse(result.ok);
    assert(kernel.isActive("counter"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("setPluginsActive applies all changes when every change succeeds", async () => {
  const { kernel, tempDir } = await makeKernelWithTwoPlugins();
  try {
    const result = await setPluginsActive(kernel, [
      { name: "counter", active: true },
      { name: "counter-2", active: true },
    ]);

    assert(result.ok);
    assert(kernel.isActive("counter"));
    assert(kernel.isActive("counter-2"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("setPluginsActive with an empty changes array applies nothing and reports success", async () => {
  const { kernel, tempDir } = await makeKernelWithTwoPlugins();
  try {
    const result = await setPluginsActive(kernel, []);

    assert(result.ok);
    assertFalse(kernel.isActive("counter"));
    assertFalse(kernel.isActive("counter-2"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});
