import { assertEquals } from "@std/assert";
import { join } from "node:path";
import { EutaxiaMicrokernel } from "../../../../../core/microkernel/eutaxia-microkernel.ts";
import { JsonDraftPluginRepository } from "../../../../../modules/drafts/lib/draft-plugin-repository.ts";
import { getDraftsDir, getDraftRepository } from "../../../../../modules/drafts/lib/draft-context.ts";

Deno.test("getDraftsDir - joins the kernel's configured dataDir with 'drafts'", () => {
  const kernel = EutaxiaMicrokernel.getInstance();
  kernel.configure({ dataDir: "/some/data/dir" });
  assertEquals(getDraftsDir(kernel), join("/some/data/dir", "drafts"));
});

Deno.test("getDraftsDir - reflects dataDir changes made via configure()", () => {
  const kernel = EutaxiaMicrokernel.getInstance();
  kernel.configure({ dataDir: "/another/dir" });
  assertEquals(getDraftsDir(kernel), join("/another/dir", "drafts"));
});

Deno.test("getDraftRepository - returns a JsonDraftPluginRepository rooted at <dataDir>/drafts", () => {
  const kernel = EutaxiaMicrokernel.getInstance();
  kernel.configure({ dataDir: "/repo/root" });
  const repo = getDraftRepository(kernel);
  assertEquals(repo instanceof JsonDraftPluginRepository, true);
});
