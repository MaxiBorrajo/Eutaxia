import { assertEquals } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../../../core/microkernel/eutaxia-microkernel.ts";
import CounterPlugin from "../../../../../../plugins/counter/index.ts";
import { describeActivePlugins } from "../../../../../../modules/executions/use-cases/generate-execution/describe-plugins.ts";

async function withRegisteredCounter(
  pluginName: string,
  fn: (kernel: EutaxiaMicrokernel) => Promise<void> | void,
) {
  const kernel = EutaxiaMicrokernel.getInstance();
  const tempDir = await Deno.makeTempDir();
  kernel.configure({ dataDir: tempDir });

  const plugin = new CounterPlugin();
  plugin.name = pluginName;
  await kernel.register(plugin);
  await kernel.activate(pluginName);

  try {
    await fn(kernel);
  } finally {
    await kernel.unregister(pluginName);
  }
}

Deno.test("describeActivePlugins - returns an empty array when no plugins are active", async () => {
  const kernel = EutaxiaMicrokernel.getInstance();
  const tempDir = await Deno.makeTempDir();
  kernel.configure({ dataDir: tempDir });

  const plugin = new CounterPlugin();
  plugin.name = "describe-plugins-inactive";
  await kernel.register(plugin);

  try {
    const result = describeActivePlugins(kernel).filter(
      (p) => p.name === "describe-plugins-inactive",
    );
    assertEquals(result, []);
  } finally {
    await kernel.unregister("describe-plugins-inactive");
  }
});

Deno.test("describeActivePlugins - includes name, description and returnDescription from the active plugin", async () => {
  await withRegisteredCounter("describe-plugins-counter-1", async (kernel) => {
    const info = describeActivePlugins(kernel).find(
      (p) => p.name === "describe-plugins-counter-1",
    );
    assertEquals(info !== undefined, true);
    assertEquals(info!.description.includes("persistent named counters"), true);
    assertEquals(info!.returnDescription?.includes("plain-text confirmation"), true);
  });
});

Deno.test("describeActivePlugins - extracts every schema field as a parameterKey", async () => {
  await withRegisteredCounter("describe-plugins-counter-2", async (kernel) => {
    const info = describeActivePlugins(kernel).find(
      (p) => p.name === "describe-plugins-counter-2",
    );
    assertEquals(new Set(info!.parameterKeys), new Set(["name", "action", "amount"]));
  });
});

Deno.test("describeActivePlugins - requiredKeys only includes fields without a default/optional wrapper", async () => {
  await withRegisteredCounter("describe-plugins-counter-3", async (kernel) => {
    const info = describeActivePlugins(kernel).find(
      (p) => p.name === "describe-plugins-counter-3",
    );
    assertEquals(info!.requiredKeys, ["name"]);
  });
});

Deno.test("describeActivePlugins - parametersDescription marks each field REQUIRED or optional with its zod description", () => {
  return withRegisteredCounter("describe-plugins-counter-4", async (kernel) => {
    const info = describeActivePlugins(kernel).find(
      (p) => p.name === "describe-plugins-counter-4",
    );
    assertEquals(info!.parametersDescription?.includes("name (REQUIRED"), true);
    assertEquals(info!.parametersDescription?.includes("action (optional"), true);
  });
});

Deno.test("describeActivePlugins - parameterSchema exposes the raw zod shape for the plugin's fields", () => {
  return withRegisteredCounter("describe-plugins-counter-5", async (kernel) => {
    const info = describeActivePlugins(kernel).find(
      (p) => p.name === "describe-plugins-counter-5",
    );
    assertEquals(typeof info!.parameterSchema?.name?.safeParse, "function");
  });
});

Deno.test("describeActivePlugins - returns one entry per active plugin, matching getTools() count", () => {
  return withRegisteredCounter("describe-plugins-counter-6", async (kernel) => {
    const infos = describeActivePlugins(kernel);
    assertEquals(infos.length, kernel.getTools().length);
  });
});
