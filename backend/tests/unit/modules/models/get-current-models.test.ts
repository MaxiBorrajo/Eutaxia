import { assertEquals } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import { fetchCurrentModels } from "../../../../modules/models/use-cases/get-current-models.ts";

Deno.test("fetchCurrentModels reflects whatever model is configured on the kernel", async () => {
  const tempDir = await Deno.makeTempDir();
  try {
    const kernel = new EutaxiaMicrokernel();
    kernel.configure({ dataDir: tempDir, model: "qwen3:8b" });

    assertEquals(fetchCurrentModels(kernel), { model: "qwen3:8b", provider: "ollama", keyId: "" });
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});

Deno.test("fetchCurrentModels reflects a model change via configure()", async () => {
  const tempDir = await Deno.makeTempDir();
  try {
    const kernel = new EutaxiaMicrokernel();
    kernel.configure({ dataDir: tempDir, model: "qwen3:8b" });
    kernel.configure({ model: "lfm2.5" });

    assertEquals(fetchCurrentModels(kernel), { model: "lfm2.5", provider: "ollama", keyId: "" });
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});
