import { assert, assertFalse, assertEquals } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import CounterPlugin from "../../../../plugins/counter/index.ts";
import { executeExecutionTest } from "../../../../modules/plugins/use-cases/test-plugin/test-plugin.ts";

async function makeKernelWithCounter() {
  const tempDir = await Deno.makeTempDir();
  const kernel = new EutaxiaMicrokernel();
  kernel.configure({ dataDir: tempDir });
  const plugin = new CounterPlugin();
  await kernel.register(plugin);
  await kernel.activate(plugin.name);
  return { kernel, plugin, tempDir };
}

Deno.test("executeExecutionTest reports success when the plugin output matches expect()", async () => {
  const { kernel, plugin, tempDir } = await makeKernelWithCounter();
  try {
    const testCase = plugin.executionTests.find(
      (t) => t.description === "Increment counter by 1",
    )!;

    const res = await executeExecutionTest(kernel, plugin, testCase);
    const body = await res.json();

    assert(body.success);
    assert(body.data.details.output.includes("was incremented by 1"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("executeExecutionTest reports failure with 'Logic Error' when output does not match expect()", async () => {
  const { kernel, plugin, tempDir } = await makeKernelWithCounter();
  try {
    const testCase = {
      description: "Deliberately wrong expectation",
      kind: "happy" as const,
      params: { name: "coffees", action: "increment" as const, amount: 1 },
      expect: (output: string) => output.includes("this text never appears"),
    };

    const res = await executeExecutionTest(kernel, plugin, testCase);
    const body = await res.json();

    assertFalse(body.success);
    assertEquals(body.data.failureCategory, "Logic Error");
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("executeExecutionTest reports failure with 'Logic Error' (not a raw exception) when the plugin itself throws, because kernel.execute() already catches it", async () => {
  const { kernel, plugin, tempDir } = await makeKernelWithCounter();
  try {
    const originalProcess = plugin.process.bind(plugin);
    plugin.process = () => {
      throw new Error("boom");
    };

    const testCase = {
      description: "Plugin throws internally",
      kind: "error" as const,
      params: { name: "coffees", action: "increment" as const, amount: 1 },
      expect: (output: string) => output.includes("this text never appears"),
    };
    const res = await executeExecutionTest(kernel, plugin, testCase);
    plugin.process = originalProcess;
    const body = await res.json();

    assertFalse(body.success);
    assertEquals(body.data.failureCategory, "Logic Error");
    assert(body.data.details.output.includes("boom"));
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("executeExecutionTest reports failure with 'Exception' when kernel.execute() itself throws", async () => {
  const { kernel, plugin, tempDir } = await makeKernelWithCounter();
  try {
    const originalExecute = kernel.execute.bind(kernel);
    kernel.execute = () => {
      throw new Error("kernel-level failure");
    };

    const testCase = plugin.executionTests[0];
    const res = await executeExecutionTest(kernel, plugin, testCase);
    kernel.execute = originalExecute;
    const body = await res.json();

    assertFalse(body.success);
    assertEquals(body.data.failureCategory, "Exception");
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("executeExecutionTest measures a non-negative duration", async () => {
  const { kernel, plugin, tempDir } = await makeKernelWithCounter();
  try {
    const testCase = plugin.executionTests[0];
    const res = await executeExecutionTest(kernel, plugin, testCase);
    const body = await res.json();

    assert(body.data.metrics.durationMs >= 0);
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});
